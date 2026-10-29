// Renders the shared header, gallery grids, project views and the lightbox.
(function () {
  const page = document.body.dataset.page;
  // The homepage is linked as "./" so the URL stays at the site root instead of /index.html
  const here = location.pathname.split("/").pop().replace(/^index\.html$/, "") || "./";

  // Header
  const header = document.getElementById("header");
  header.innerHTML = `
    <h1 class="logo"><a href="./">${SITE.name}</a></h1>
    <button class="menu-toggle" aria-expanded="false">Menu</button>
    <nav class="main-nav">
      <ul>
        ${SITE.nav
          .map(
            (item) =>
              `<li class="${item.href === here ? "active-link" : ""}"><a href="${item.href}">${item.label}</a></li>`
          )
          .join("")}
      </ul>
    </nav>`;
  const nav = header.querySelector(".main-nav");
  const toggle = header.querySelector(".menu-toggle");
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open);
  });

  document.getElementById("footer").textContent = `© ${new Date().getFullYear()} ${SITE.name}`;
  document.title = document.title || SITE.name;

  // Painted background: stacked full-screen layers that crossfade from one painting
  // to the next as the page scrolls from top to bottom
  const BACKGROUNDS = [
    "images/selected-works/09-face-map.jpg",
    "images/selected-works/05-death-mask.jpg",
    "images/selected-works/07-worm.jpg",
  ];
  const bg = document.createElement("div");
  bg.className = "page-bg";
  bg.setAttribute("aria-hidden", "true");
  bg.innerHTML = BACKGROUNDS.map((src) => `<div style="background-image: url('${src}')"></div>`).join("");
  document.body.prepend(bg);
  const layers = [...bg.children];
  function fadeBackground() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const t = (max > 0 ? window.scrollY / max : 0) * (layers.length - 1);
    // Each layer fades in over the one beneath it during its stretch of the scroll
    layers.forEach((layer, i) => (layer.style.opacity = i ? Math.min(Math.max(t - (i - 1), 0), 1) : 1));
  }
  window.addEventListener("scroll", fadeBackground, { passive: true });
  window.addEventListener("resize", fadeBackground);
  fadeBackground();

  // Minimal CSV parser (handles quoted fields containing commas)
  function parseCsv(text) {
    const rows = [];
    let row = [], field = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") row.push(field), (field = "");
      else if (c === "\n") row.push(field), rows.push(row), (row = []), (field = "");
      else if (c !== "\r") field += c;
    }
    if (field || row.length) row.push(field), rows.push(row);
    const [head, ...body] = rows;
    return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
  }

  const toImage = (r) => ({
    src: r.path,
    title: r.title,
    medium: r.medium,
    year: r.year,
    caption: [r.title, r.medium, r.year].filter(Boolean).join(", "),
  });

  // Rows sharing a series become one project; rows without a series stand alone
  function groupBySeries(rows) {
    const groups = new Map();
    rows.forEach((r) => {
      const key = r.series || r.title;
      if (!groups.has(key)) groups.set(key, { title: key, images: [] });
      groups.get(key).images.push(toImage(r));
    });
    return [...groups.values()];
  }

  // Images listed in images/images.csv replace the placeholders for their category
  fetch("images/images.csv")
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "")
    .then((text) => {
      const rows = text ? parseCsv(text).filter((r) => r.category === page) : [];
      if (rows.length)
        SITE.galleries[page] = rows.some((r) => r.series) ? groupBySeries(rows) : rows.map(toImage);
      init();
    });

  function init() {
    // Gallery pages
    const projects = SITE.galleries[page];
    const main = document.getElementById("page");
    if (!projects) return;

    function slug(s) {
      return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    }

    // A flat list of images (no projects) renders as one grid that opens straight into the lightbox
    const flat = !projects[0].images;

    function captionHtml(im) {
      if (!im.title) return `<div class="image-caption">${im.caption}</div>`;
      return `
        <div class="image-caption">
          <span class="image-title">${im.title}</span>
          ${im.medium ? `<span>${im.medium}</span>` : ""}
          ${im.year ? `<span>${im.year}</span>` : ""}
        </div>`;
    }

    function renderImages(images, title) {
      main.innerHTML = `
        <div class="project-page">
          ${title ? `<h2>${title}</h2>` : ""}
          <div class="thumbs">${images
            .map(
              (im, i) => `
              <a class="project" href="#" data-index="${i}">
                <div class="project-image"><img src="${im.src}" alt="${im.caption}" loading="lazy"></div>
                ${captionHtml(im)}
              </a>`
            )
            .join("")}</div>
          ${title ? `<a class="back-link" href="#">← Back</a>` : ""}
        </div>`;
      main.querySelectorAll("[data-index]").forEach((el) =>
        el.addEventListener("click", (e) => {
          e.preventDefault();
          openLightbox(images, +el.dataset.index);
        })
      );
    }

    // Booklets open into a reader that turns one page at a time instead of a grid
    const isBooklets = page === "booklets";
    const unit = isBooklets ? ["page", "pages"] : ["work", "works"];

    function renderIndex() {
      main.innerHTML = `<div class="thumbs${isBooklets ? " booklet-covers" : ""}">${projects
        .map(
          (p) => `
          <a class="project" href="#${slug(p.title)}">
            <div class="project-image"><img src="${p.images[0].src}" alt="${p.title}" loading="lazy"></div>
            <h2 class="project-title">${p.title}</h2>
            <div class="project-count">${p.images.length} ${unit[p.images.length === 1 ? 0 : 1]}</div>
          </a>`
        )
        .join("")}</div>`;
    }

    let reader = null;

    function renderReader(p) {
      const pages = p.images;
      let at = 0;
      main.innerHTML = `
        <div class="reader">
          <h2>${p.title}</h2>
          <div class="reader-stage">
            <button class="reader-prev" aria-label="Previous page">‹</button>
            <img alt="">
            <button class="reader-next" aria-label="Next page">›</button>
          </div>
          <div class="reader-count"></div>
          <a class="back-link" href="#">← Back</a>
        </div>`;
      const img = main.querySelector(".reader-stage img");
      const prev = main.querySelector(".reader-prev");
      const next = main.querySelector(".reader-next");

      function turn(i) {
        if (i < 0 || i >= pages.length) return;
        at = i;
        img.classList.add("turning");
        img.onload = () => img.classList.remove("turning");
        img.src = pages[at].src;
        img.alt = `${p.title}, page ${at + 1}`;
        main.querySelector(".reader-count").textContent = `${at + 1} / ${pages.length}`;
        prev.disabled = at === 0;
        next.disabled = at === pages.length - 1;
        // Preload the neighbouring pages so turning feels instant
        [at - 1, at + 1].forEach((j) => pages[j] && (new Image().src = pages[j].src));
      }

      prev.onclick = () => turn(at - 1);
      next.onclick = () => turn(at + 1);
      // Clicking the left or right half of the page turns back or forward
      img.onclick = (e) => {
        const r = img.getBoundingClientRect();
        turn(e.clientX - r.left < r.width / 2 ? at - 1 : at + 1);
      };
      let touchX = null;
      img.addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
      img.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 40) turn(dx < 0 ? at + 1 : at - 1);
      });

      reader = { step: (d) => turn(at + d) };
      turn(0);
    }

    function route() {
      reader = null;
      if (flat) return renderImages(projects);
      const p = projects.find((p) => slug(p.title) === location.hash.slice(1));
      if (!p) renderIndex();
      else if (isBooklets) return renderReader(p), main.scrollIntoView();
      else renderImages(p.images, p.title);
      window.scrollTo(0, 0);
    }

    // Lightbox
    const lb = document.createElement("div");
    lb.className = "lightbox";
    lb.innerHTML = `
      <button class="lb-close" aria-label="Close">×</button>
      <button class="lb-prev" aria-label="Previous">‹</button>
      <img alt="">
      <div class="caption"></div>
      <button class="lb-next" aria-label="Next">›</button>`;
    document.body.appendChild(lb);
    let current = [], idx = 0;

    function show() {
      lb.querySelector("img").src = current[idx].src;
      lb.querySelector(".caption").textContent = current[idx].caption;
    }
    function openLightbox(images, i) {
      current = images;
      idx = i;
      show();
      lb.classList.add("open");
    }
    function step(d) {
      idx = (idx + d + current.length) % current.length;
      show();
    }
    lb.querySelector(".lb-close").onclick = () => lb.classList.remove("open");
    lb.querySelector(".lb-prev").onclick = () => step(-1);
    lb.querySelector(".lb-next").onclick = () => step(1);
    lb.addEventListener("click", (e) => e.target === lb && lb.classList.remove("open"));
    document.addEventListener("keydown", (e) => {
      if (reader && (e.key === "ArrowLeft" || e.key === "ArrowRight"))
        return reader.step(e.key === "ArrowLeft" ? -1 : 1);
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") lb.classList.remove("open");
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });

    window.addEventListener("hashchange", route);
    route();
  }
})();
