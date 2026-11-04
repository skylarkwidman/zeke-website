// Site content. Replace names, titles and image paths with real work.
// A gallery is either a list of images ({ src, caption }) shown directly,
// or a list of projects ({ title, images }) shown as thumbnails that open into their images.
const SITE = {
  name: "Ezekiel Cambey",

  nav: [
    { label: "Selected Works", href: "./" },
    { label: "Large Paintings", href: "large-paintings.html" },
    { label: "Small Paintings", href: "small-paintings.html" },
    { label: "Works on Paper", href: "works-on-paper.html" },
    { label: "Booklets", href: "booklets.html" },
    { label: "Ceramics", href: "ceramics.html" },
    { label: "Installations", href: "installations.html" },
    { label: "CV", href: "cv.html" },
  ],

  galleries: {},
};

// Placeholder generator: fills each gallery with sample work until real images are added.
(function buildPlaceholders() {
  const shapes = ["wide", "tall", "square"];
  let n = 0;
  const img = (title, medium) => {
    n++;
    return {
      src: `images/placeholder-${shapes[n % 3]}-${(n % 6) + 1}.svg`,
      caption: `${title}, ${medium}`,
    };
  };
  const images = (count, medium) =>
    Array.from({ length: count }, (_, i) => img(`Untitled ${i + 1}`, medium));
  const years = (from, to, medium) =>
    Array.from({ length: from - to + 1 }, (_, i) => ({
      title: String(from - i),
      images: images(6, medium),
    }));

  SITE.galleries = {
    "selected-works": images(12, "oil on canvas"),
    "large-paintings": years(2025, 2020, "oil on canvas"),
    "small-paintings": years(2025, 2022, "oil on panel"),
    "works-on-paper": years(2025, 2021, "gouache on paper"),
    ceramics: years(2025, 2023, "glazed stoneware"),
    installations: [
      { title: "Installation Title, 2025", images: images(6, "installation view") },
      { title: "Installation Title, 2024", images: images(5, "installation view") },
    ],
  };
})();
