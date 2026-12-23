import { createHash } from "node:crypto";
import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Backend the dev server proxies to; e.g. API_TARGET=http://localhost:3000 for a local one. Staging, because
// production refuses sign-in from any other address than https://mobilens.tech.
const API_TARGET = process.env.API_TARGET || "https://api-staging.mobilens.tech";

// Backend the built app talks to; set VITE_API_URL to "" when the API is on the same origin.
const API_URL = process.env.VITE_API_URL ?? "https://api.mobilens.tech";

// The site is plain static files, so the built page carries its Content-Security-Policy in a meta
// tag: only our own scripts run, and the app only talks to the API. (Not in dev: Vite's hot reload
// needs inline scripts.) Review and brand pictures may come from any https address.
function contentSecurityPolicy() {
  const api = API_URL ? ` ${new URL(API_URL).origin}` : "";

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

export default defineConfig(({ command }) => ({
  plugins: [react(), contentSecurityPolicy()],

  // Read in src/api/client.js. Not in dev: there the app calls its own origin and the proxy below.
  define: command === "build" ? { "import.meta.env.VITE_API_URL": JSON.stringify(API_URL) } : {},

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
