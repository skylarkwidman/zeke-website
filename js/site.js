// Renders the shared header, gallery grids, project views and the lightbox.
(function () {
  const page = document.body.dataset.page;
  // The homepage is linked as "./" so the URL stays at the site root instead of /index.html.
  // Vercel serves pages without ".html" (cleanUrls in vercel.json), so it's ignored when matching.
  const bare = (href) => href.replace(/\.html$/, "").replace(/^index$/, "") || "./";
  const here = bare(location.pathname.split("/").pop());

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
              `<li class="${bare(item.href) === here ? "active-link" : ""}"><a href="${item.href}">${item.label}</a></li>`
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

  // Closeup rows name their painting's path in closeup_of; they show in its lightbox, not the grid
  const closeups = new Map();

  const toImage = (r) => ({
    src: r.path,
    title: r.title,
    medium: r.medium,
    year: r.year,
    caption: [r.title, r.medium, r.year].filter(Boolean).join(", "),
    closeups: closeups.get(r.path) || [],
  });

  // Rows sharing a series become one project; rows without a series stand alone
  function groupBySeries(rows) {
    const groups = new Map();
    rows.forEach((r) => {
      const key = r.series || r.title;
      if (!groups.has(key)) groups.set(key, { title: key, images: [], description: "" });
      const g = groups.get(key);
      g.images.push(toImage(r));
      // A row's description (e.g. a show's write-up) is shown under its series title
      if (r.description && !g.description) g.description = r.description;
    });
    return [...groups.values()];
  }

  // Images listed in images/images.csv replace the placeholders for their category
  fetch("images/images.csv")
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "")
    .then((text) => {
      const all = text ? parseCsv(text) : [];
      all.forEach((r) => {
        if (!r.closeup_of) return;
        if (!closeups.has(r.closeup_of)) closeups.set(r.closeup_of, []);
        closeups.get(r.closeup_of).push(r.path);
      });
      const rows = all.filter((r) => r.category === page && !r.closeup_of);
      // These pages show every work in one grid that opens straight into the lightbox,
      // even when the CSV groups them into a series
      const flatPages = ["installations"];
      if (rows.length)
        SITE.galleries[page] =
          rows.some((r) => r.series) && !flatPages.includes(page) ? groupBySeries(rows) : rows.map(toImage);      init();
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

    // Grids and the closeup strip show the small copies made by scripts/make-thumbs.sh
    // (falling back to the original if one is missing); opening a work shows the original.
    // The first row loads straight away, the rest only as they scroll near.
    const thumb = (src) => (/\.jpe?g$/i.test(src) ? src.replace(/^images\//, "images/thumbs/") : src);
    function thumbImg(src, alt, i) {
      const priority = i < 6 ? `loading="eager" fetchpriority="high"` : `loading="lazy"`;
      return `<img src="${thumb(src)}" alt="${alt}" ${priority} onerror="this.onerror=null;this.src='${src}'">`;
    }

    function captionHtml(im) {
      if (!im.title) return `<div class="image-caption">${im.caption}</div>`;
      return `
        <div class="image-caption">
          <span class="image-title">${im.title}</span>
          ${im.medium ? `<span>${im.medium}</span>` : ""}
          ${im.year ? `<span>${im.year}</span>` : ""}
        </div>`;
    }

    function renderImages(images, title, description) {
      main.innerHTML = `
        <div class="project-page">
          ${title ? `<h2>${title}</h2>` : ""}
          ${description ? `<p class="project-description">${description}</p>` : ""}
          <div class="thumbs">${images
            .map(
              (im, i) => `
              <a class="project" href="#" data-index="${i}">
                <div class="project-image">${thumbImg(im.src, im.caption, i)}</div>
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
          (p, i) => `
          <a class="project" href="#${slug(p.title)}">
            <div class="project-image">${thumbImg(p.images[0].src, p.title, i)}</div>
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
      else renderImages(p.images, p.title, p.description);
      window.scrollTo(0, 0);
    }

    // Lightbox
    const lb = document.createElement("div");
    lb.className = "lightbox";
    lb.innerHTML = `
      <button class="lb-close" aria-label="Close">×</button>
      <button class="lb-prev" aria-label="Previous work">‹</button>
      <img class="lb-main" alt="">
      <div class="caption"></div>
      <div class="lb-closeups">
        <button class="lb-cu-prev" aria-label="Previous closeup">←</button>
        <div class="lb-strip"></div>
        <button class="lb-cu-next" aria-label="Next closeup">→</button>
      </div>
      <button class="lb-next" aria-label="Next work">›</button>`;
    document.body.appendChild(lb);
    const strip = lb.querySelector(".lb-strip");
    let current = [], idx = 0, views = [], view = 0;

    // The big side arrows move between works; the small arrows under the image move between
    // a work's views (the full painting first, then its closeups)
    function show() {
      const im = current[idx];
      views = [im.src, ...(im.closeups || [])];
      view = 0;
      lb.querySelector(".caption").textContent = im.caption;
      lb.classList.toggle("has-closeups", views.length > 1);
      strip.innerHTML = views
        .map((src, i) => `<img src="${thumb(src)}" data-view="${i}" alt="${i ? `Closeup ${i}` : "Full view"}" onerror="this.onerror=null;this.src='${src}'">`)
        .join("");
      showView(0);
    }
    // Full-size originals are fetched once and kept, so stepping back and forth is instant
    const originals = new Map();
    function loadOriginal(src) {
      if (!originals.has(src))
        originals.set(src, new Promise((done) => {
          const img = new Image();
          img.onload = img.onerror = () => done();
          img.src = src;
        }));
      return originals.get(src);
    }
    // The thumbnail (already loaded by the grid) shows at once; the original replaces it when
    // ready, then the neighbouring works and the next closeup are fetched ahead of time
    let showing = 0;
    function showView(v) {
      view = (v + views.length) % views.length;
      const src = views[view], main = lb.querySelector(".lb-main"), ticket = ++showing;
      main.onerror = () => { main.onerror = null; main.src = src; };
      main.src = thumb(src);
      strip.querySelectorAll("img").forEach((t, i) => t.classList.toggle("active", i === view));
      loadOriginal(src).then(() => {
        if (ticket !== showing) return;
        main.onerror = null;
        main.src = src;
        const n = current.length;
        [current[(idx + 1) % n], current[(idx - 1 + n) % n]].forEach((im) => loadOriginal(im.src));
        if (views[view + 1]) loadOriginal(views[view + 1]);
      });
    }
    // While a work is open the page behind it is pinned in place (so only the lightbox scrolls),
    // then put back at the same scroll position on close. Pinning the body with position: fixed
    // is what iOS Safari respects; overflow: hidden alone still lets the page scroll there.
    let pageScroll = 0;
    function lockPage() {
      pageScroll = window.scrollY;
      Object.assign(document.body.style, { position: "fixed", top: `-${pageScroll}px`, left: "0", right: "0" });
    }
    function unlockPage() {
      Object.assign(document.body.style, { position: "", top: "", left: "", right: "" });
      window.scrollTo(0, pageScroll);
    }
    function openLightbox(images, i) {
      current = images;
      idx = i;
      show();
      if (!lb.classList.contains("open")) lockPage();
      lb.classList.add("open");
      lb.scrollTop = 0;
    }
    function closeLightbox() {
      if (!lb.classList.contains("open")) return;
      lb.classList.remove("open");
      unlockPage();
    }
    function step(d) {
      idx = (idx + d + current.length) % current.length;
      show();
      lb.scrollTop = 0;
    }
    lb.querySelector(".lb-close").onclick = closeLightbox;
    lb.querySelector(".lb-prev").onclick = () => step(-1);
    lb.querySelector(".lb-next").onclick = () => step(1);
    lb.querySelector(".lb-cu-prev").onclick = () => showView(view - 1);
    lb.querySelector(".lb-cu-next").onclick = () => showView(view + 1);
    strip.onclick = (e) => e.target.dataset.view && showView(+e.target.dataset.view);
    lb.addEventListener("click", (e) => e.target === lb && closeLightbox());
    // Swiping sideways moves between works; the closeup strip keeps its own scrolling
    let touch = null;
    lb.addEventListener("touchstart", (e) => {
      touch = e.target.closest(".lb-closeups") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    lb.addEventListener("touchend", (e) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      touch = null;
    });
    document.addEventListener("keydown", (e) => {
      if (reader && (e.key === "ArrowLeft" || e.key === "ArrowRight"))
        return reader.step(e.key === "ArrowLeft" ? -1 : 1);
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
      if (views.length > 1 && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        showView(view + (e.key === "ArrowUp" ? -1 : 1));
      }
    });

    window.addEventListener("hashchange", route);
    route();
  }
})();
