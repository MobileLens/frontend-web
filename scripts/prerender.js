// Run after `vite build`. GitHub Pages answers unknown paths with 404.html and status 404, which
// search engines don't index, so this writes a real file for every public page, each with its own
// title, description and structured data, plus sitemap.xml. It reads the public API; if that fails
// the script fails, so a deploy never replaces the site with one missing its pages.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { phoneMeta, reviewMeta, routeMeta, SITE_URL, STATIC_PATHS } from "../src/seo/meta.js";

const API_URL = process.env.VITE_API_URL || "https://mobilelens.duckdns.org";
const DIST = path.resolve(import.meta.dirname, "../dist");
const ATTEMPTS = 3;

async function api(endpoint) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(API_URL + endpoint, {
        headers: { "Accept-Language": "en" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(`${response.status} from ${endpoint}`);
      return await response.json();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
}

async function allPhones() {
  const phones = [];
  for (let page = 1; ; page += 1) {
    const { data, total } = await api(`/api/smartphones?limit=50&page=${page}`);
    phones.push(...data);
    if (data.length === 0 || phones.length >= total) return phones;
  }
}

const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Replaces a tag of index.html; failing loudly beats silently publishing the wrong text.
function replace(html, pattern, tag) {
  if (!pattern.test(html)) throw new Error(`index.html has nothing matching ${pattern}`);
  return html.replace(pattern, () => tag);
}

function render(template, { path: pagePath, title, description, image, noindex, jsonLd }) {
  const meta = (key, name, content) => `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
  let html = replace(template, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);

  for (const [key, name, content] of [
    ["name", "description", description],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", image],
    ["name", "twitter:image", image],
  ]) {
    html = replace(html, new RegExp(`<meta ${key}="${name}" content="[^"]*" />`), meta(key, name, content));
  }

  // The declared size is that of the default picture only.
  if (image !== `${SITE_URL}/og-image.png`) {
    html = html.replace(/\s*<meta property="og:image:(width|height)" content="\d+" \/>/g, "");
  }

  const extra = noindex
    ? [meta("name", "robots", "noindex")]
    : [`<link rel="canonical" href="${escapeHtml(SITE_URL + pagePath)}" />`, meta("property", "og:url", SITE_URL + pagePath)];
  if (jsonLd) {
    // "<" escaped so no text can close the script element.
    extra.push(`<script id="page-ld" type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`);
  }

  return replace(html, /<\/head>/, `  ${extra.join("\n    ")}\n  </head>`);
}

// "/phone/x" -> dist/phone/x.html, which GitHub Pages serves at that address without redirecting.
async function write(template, meta) {
  const file = path.join(DIST, meta.path === "/" ? "index.html" : `${meta.path.slice(1)}.html`);
  if (!file.startsWith(DIST + path.sep)) throw new Error(`Refusing to write outside dist: ${meta.path}`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, render(template, meta));
}

const template = await readFile(path.join(DIST, "index.html"), "utf8");
if (template.includes('rel="canonical"')) throw new Error("dist is already prerendered: run `npm run build` first");

// Everything is fetched before anything is written, so a failure leaves dist untouched.
const pages = STATIC_PATHS.map((pagePath) => ({ meta: routeMeta(pagePath) }));
const reviewIds = new Set();

for (const { id } of await allPhones()) {
  const encoded = encodeURIComponent(id);
  pages.push({ meta: phoneMeta(await api(`/api/smartphones/${encoded}`)) });

  const reviews = await api(`/api/reviews?smartphone_id=${encoded}&summary=1`);
  for (const review of Array.isArray(reviews) ? reviews : reviews.data) reviewIds.add(review.id);
}

for (const id of reviewIds) {
  const review = await api(`/api/reviews/${encodeURIComponent(id)}`);
  pages.push({ meta: reviewMeta(review), lastmod: (review.updatedAt || review.createdAt)?.slice(0, 10) });
}

// Unknown addresses (phones added since the last deploy, review lists...) still load the app.
await writeFile(path.join(DIST, "404.html"), template);
for (const { meta } of pages) await write(template, meta);

const urls = pages
  .filter(({ meta }) => !meta.noindex)
  .map(({ meta, lastmod }) =>
    `  <url><loc>${escapeHtml(SITE_URL + meta.path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`);

await writeFile(
  path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
);

console.log(`Prerendered ${pages.length} pages, ${urls.length} of them in sitemap.xml`);
