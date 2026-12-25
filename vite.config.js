import { createHash } from "node:crypto";
import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const PRODUCTION_API = "https://api.mobilens.tech";
const STAGING_API = "https://api-staging.mobilens.tech";

// Backend the dev server proxies to; e.g. API_TARGET=http://localhost:3000 for a local one. Staging, because
// production refuses sign-in from any other address than https://mobilens.tech.
const API_TARGET = process.env.API_TARGET || STAGING_API;

// Backend the built app talks to; set VITE_API_URL to "" when the API is on the same origin.
const apiUrl = (mode) => process.env.VITE_API_URL ?? (mode === "staging" ? STAGING_API : PRODUCTION_API);

// The site is plain static files, so the built page carries its Content-Security-Policy in a meta
// tag: only our own scripts run, and the app only talks to the API. (Not in dev: Vite's hot reload
// needs inline scripts.) Review and brand pictures may come from any https address.
function contentSecurityPolicy(url) {
  const api = url ? ` ${new URL(url).origin}` : "";

  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        // Inline scripts are allowed by their hash; browsers read CRLF line ends as LF.
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, code]) => `'sha256-${createHash("sha256").update(code.replace(/\r\n/g, "\n")).digest("base64")}'`,
        );
        const policy = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(" ")}`,
          "style-src 'self'",
          "img-src 'self' https: data: blob:",
          `media-src 'self' blob:${api}`,
          `connect-src 'self'${api}`,
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join("; ");

        return html.replace('<meta charset="UTF-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}

// Staging (`npm run build:staging`) has an unlisted address. Its `_headers` file, read by Cloudflare, keeps it out
// of search results and out of the Referer sent to other sites (pictures may come from any address).
function stagingBuild(url) {
  return {
    name: "staging-build",
    apply: (config, { command, mode }) => command === "build" && mode === "staging",
    transformIndexHtml: (html) => html.replace(`href="${PRODUCTION_API}"`, `href="${url || "/"}"`),
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: "/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: same-origin\n",
      });
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), contentSecurityPolicy(apiUrl(mode)), stagingBuild(apiUrl(mode))],

  // VITE_API_URL is read in src/api/client.js. Not in dev: there the app calls its own origin and the proxy below.
  // VITE_APP_VERSION goes into bug reports: stack traces are minified, and building the same commit makes them readable.
  define: command === "build" ? {
    "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl(mode)),
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(process.env.WORKERS_CI_COMMIT_SHA ?? "dev"),
  } : {},

  // "/" for the custom domain; set BASE_PATH=/<repo>/ if served from <user>.github.io/<repo>/.
  base: process.env.BASE_PATH || "/",

  server: {
    proxy: {
      "/api": {
        target: API_TARGET,
        changeOrigin: true,
        secure: false,
      },

      "/media": {
        target: API_TARGET,
        changeOrigin: true,
        secure: false,
      },
    },
  },
}));
