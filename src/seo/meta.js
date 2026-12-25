// Titles, descriptions and structured data for every page. Used by the app (useDocumentMeta.js) and by
// scripts/prerender.js, which writes them into static HTML, so it stays free of React and the DOM.
import { LEGAL_DRAFT } from "../legal/legalDocument.js";
import { formatAperture, formatMegapixels, sortCameras } from "../utils/camera.js";
import { CAMERA_TYPE_LABELS } from "../utils/format.js";
import { splitCaptions } from "../utils/reviewCaptions.js";

export const SITE_URL = "https://mobilens.tech";
const SITE_NAME = "Mobilens";
const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;
const DESCRIPTION_MAX = 160;

const DEFAULT_DESCRIPTION =
  "Compare smartphone cameras: sensor sizes, apertures, focal lengths, video modes, sample photos and reviews.";

function page(path, title, { description = DEFAULT_DESCRIPTION, image = DEFAULT_IMAGE, noindex = false, jsonLd = null } = {}) {
  return { path, title, description, image, noindex, jsonLd };
}

const titled = (title) => `${title} | ${SITE_NAME}`;

function shorten(text, max = DESCRIPTION_MAX) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:.]+$/, "")}…`;
}

// Pages whose text doesn't depend on data. `noindex` ones are personal or useless as search results.
const STATIC_PAGES = {
  "/": {
    title: "Mobilens – smartphone camera specs and comparison",
    jsonLd: { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
  },
  "/browse": {
    title: titled("Phone camera catalogue"),
    description: "Search and filter smartphones by camera: sensor size, aperture, focal length, stabilisation, optical zoom and video modes.",
  },
  "/compare": {
    title: titled("Compare phone cameras"),
    description: "Compare the cameras of 2–4 smartphones side by side: sensors, apertures, focal lengths, video modes and sample photos.",
  },
  "/terms": {
    title: titled("Terms of Service"),
    description: "The rules of using Mobilens: accounts, reviews and photos, moderation, and use of the data and the API.",
    noindex: LEGAL_DRAFT,
  },
  "/privacy": {
    title: titled("Privacy Policy"),
    description: "What data Mobilens collects, why, how long it is kept, and how to delete your account.",
    noindex: LEGAL_DRAFT,
  },
  "/delete-account": {
    title: titled("Delete your account"),
    description: "How to delete your Mobilens account in the app, on the website or by e-mail, and what happens to your data.",
    noindex: LEGAL_DRAFT,
  },
  "/report-bug": { title: titled("Report a bug"), noindex: true },
  "/search": { title: titled("Search"), noindex: true },
  "/login": { title: titled("Log in"), noindex: true },
  "/register": { title: titled("Register"), noindex: true },
  "/forgot-password": { title: titled("Forgot password"), noindex: true },
  "/reset-password": { title: titled("Set a new password"), noindex: true },
  "/favorites": { title: titled("Favorites"), noindex: true },
  "/account": { title: titled("Account"), noindex: true },
  "/notifications": { title: titled("Notifications"), noindex: true },
  "/admin_panel": { title: titled("Admin panel"), noindex: true },
  "/review/new": { title: titled("Write a review"), noindex: true },
  "/reviews/mine": { title: titled("My reviews"), noindex: true },
};

export const STATIC_PATHS = Object.keys(STATIC_PAGES);

export const notFoundMeta = (path, title = "Page not found") => page(path, titled(title), { noindex: true });

// What an address says before (or without) any data about it.
export function routeMeta(pathname) {
  const path = pathname.replace(/(?!^)\/+$/, "");
  if (Object.hasOwn(STATIC_PAGES, path)) {
    const { title, ...rest } = STATIC_PAGES[path];
    return page(path, title, rest);
  }
  if (/^\/phone\/[^/]+$/.test(path)) return page(path, titled("Phone camera specs"));
  if (/^\/phone\/[^/]+\/reviews$/.test(path)) return page(path, titled("Phone camera reviews"));
  if (/^\/review\/[^/]+\/edit$/.test(path)) return page(path, titled("Edit review"), { noindex: true });
  if (/^\/review\/[^/]+$/.test(path)) return page(path, titled("Phone camera review"));
  return notFoundMeta(path);
}

// "Apple iPhone 16"; the brand isn't repeated when the model already starts with it.
function phoneName({ brandName, modelName }) {
  if (!brandName || modelName.toLowerCase().startsWith(brandName.toLowerCase())) return modelName;
  return `${brandName} ${modelName}`;
}

function breadcrumbs(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: SITE_URL + path,
    })),
  };
}

// "50.4 MP wide f/1.88"; unknown values are left out.
function lensSummary(camera) {
  const type = camera.facing === "front" ? "front" : (CAMERA_TYPE_LABELS[camera.type] || "camera").replace(" (main)", "").toLowerCase();
  const aperture = formatAperture(camera);
  return [camera.resolutionMp && formatMegapixels(camera.resolutionMp), type, aperture !== "—" && aperture]
    .filter(Boolean)
    .join(" ");
}

export function phoneMeta(phone) {
  const name = phoneName(phone);
  const path = `/phone/${phone.id}`;
  const lenses = sortCameras(phone.cameras || []).map(lensSummary).join(", ");
  const description = lenses
    ? `${name} cameras: ${lenses}. Sensor sizes, video modes and sample photos.`
    : `${name} camera specs, sample photos, reviews and comparisons on ${SITE_NAME}.`;

  return page(path, titled(`${name} camera specs`), {
    description: shorten(description),
    image: phone.imageMediumUrl || phone.imageUrl || DEFAULT_IMAGE,
    jsonLd: breadcrumbs([[SITE_NAME, "/"], ["Catalogue", "/browse"], [name, path]]),
  });
}

export function phoneReviewsMeta(phone) {
  const name = phoneName(phone);
  return page(`/phone/${phone.id}/reviews`, titled(`${name} camera reviews`), {
    description: shorten(`Camera reviews and comparisons of the ${name}, with sample photos from ${SITE_NAME} users.`),
    image: phone.imageMediumUrl || phone.imageUrl || DEFAULT_IMAGE,
  });
}

// The words of a Markdown text, for a description.
function plainText(markdown) {
  return splitCaptions(markdown).body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function reviewMeta(review) {
  const path = `/review/${review.id}`;
  // Drafts, pending and hidden reviews are only seen by their author and staff.
  if (review.status !== "published") return page(path, titled("Phone camera review"), { noindex: true });

  const phones = (review.phones || []).map(phoneName).join(" vs ");
  const photo = review.media?.[0];
  const image = photo?.mediumUrl || photo?.url || DEFAULT_IMAGE;
  const intro = `${review.isComparison ? "Camera comparison" : "Camera review"}${phones && ` of ${phones}`}.`;

  return page(path, titled(review.title), {
    description: shorten(`${intro} ${plainText(review.contentMarkdown || "")}`.trim()),
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: review.title.slice(0, 110),
      image,
      datePublished: review.createdAt,
      dateModified: review.updatedAt || review.createdAt,
      author: { "@type": "Person", name: review.authorName || "Deleted user" },
      publisher: { "@type": "Organization", name: SITE_NAME, url: `${SITE_URL}/` },
      mainEntityOfPage: SITE_URL + path,
    },
  });
}
