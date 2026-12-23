// `npm run deploy:staging`: publishes dist/ (built by `npm run build:staging`) as a separate Worker with a random name,
// so its workers.dev address can't be guessed. The name lives only in .env.staging.local, which git ignores: this
// repository is public. For the same reason Cloudflare's Git builds don't deploy staging: they show the Worker's name
// on every commit on GitHub. Extra arguments go to Wrangler, e.g. `npm run deploy:staging -- --dry-run`.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(import.meta.dirname, "..");
const NAME_FILE = path.join(ROOT, ".env.staging.local");

if (!existsSync(NAME_FILE)) {
  writeFileSync(NAME_FILE, `STAGING_WORKER_NAME=mobilens-${randomBytes(12).toString("hex")}\n`);
  console.log("Created .env.staging.local with a new random name. Keep it: another name means another address.");
}

const name = /^STAGING_WORKER_NAME=(\S+)\s*$/m.exec(readFileSync(NAME_FILE, "utf8"))?.[1];
// Also keeps the shell below safe, and never touches the production Worker.
if (!name || !/^[a-z0-9][a-z0-9-]{15,62}$/.test(name)) {
  throw new Error("STAGING_WORKER_NAME in .env.staging.local must be 16-63 characters: a-z, 0-9 and -");
}

// _headers is written only by the staging build, so a production build can't end up here.
if (!existsSync(path.join(ROOT, "dist/_headers"))) throw new Error("dist/ is not a staging build: run `npm run build:staging`");

const args = ["--yes", "wrangler@4", "deploy", "--env", "staging", "--name", name, ...process.argv.slice(2)];
// npx is a .cmd file on Windows, which only a shell can start.
const { status, error } = spawnSync("npx", args, { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
if (error) throw error;
process.exitCode = status ?? 1;
