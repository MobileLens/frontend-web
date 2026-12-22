import { useEffect } from "react";
import { SITE_URL } from "./meta";

// Creates, updates or (value null) removes one tag in <head>.
function setTag(selector, create, attribute, value) {
  let element = document.head.querySelector(selector);
  if (value === null) {
    element?.remove();
    return;
  }
  if (!element) {
    element = create();
    document.head.append(element);
  }
  element.setAttribute(attribute, value);
}

function setMeta(key, name, content) {
  setTag(`meta[${key}="${name}"]`, () => {
    const meta = document.createElement("meta");
    meta.setAttribute(key, name);
    return meta;
  }, "content", content);
}

export function applyMeta({ path, title, description, image, noindex, jsonLd }) {
  const url = noindex ? null : SITE_URL + path;

  document.title = title;
  setMeta("name", "description", description);
  setMeta("name", "robots", noindex ? "noindex" : null);
  setMeta("property", "og:title", title);
  setMeta("property", "og:description", description);
  setMeta("property", "og:image", image);
  setMeta("property", "og:url", url);
  setMeta("name", "twitter:image", image);

  setTag('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), "href", url);

  document.getElementById("page-ld")?.remove();
  if (jsonLd) {
    const script = Object.assign(document.createElement("script"), { id: "page-ld", type: "application/ld+json" });
    script.textContent = JSON.stringify(jsonLd);
    document.head.append(script);
  }
}

// For pages described by their data; pass null while it loads.
export function useDocumentMeta(meta) {
  const json = meta ? JSON.stringify(meta) : "";
  useEffect(() => {
    if (json) applyMeta(JSON.parse(json));
  }, [json]);
}
