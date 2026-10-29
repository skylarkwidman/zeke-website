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

    function renderIndex() {
      main.innerHTML = `<div class="thumbs">${projects
        .map(
          (p) => `
          <a class="project" href="#${slug(p.title)}">
            <div class="project-image"><img src="${p.images[0].src}" alt="${p.title}" loading="lazy"></div>
            <h2 class="project-title">${p.title}</h2>
            <div class="project-count">${p.images.length} ${p.images.length === 1 ? "work" : "works"}</div>
          </a>`
        )
        .join("")}</div>`;
    }

    function route() {
      if (flat) return renderImages(projects);
      const p = projects.find((p) => slug(p.title) === location.hash.slice(1));
      p ? renderImages(p.images, p.title) : renderIndex();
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
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") lb.classList.remove("open");
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });

    window.addEventListener("hashchange", route);
    route();
  }
})();
