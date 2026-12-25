# Mobilens – web frontend

React + Vite client for Mobilens, a catalogue of smartphone cameras: specs, sample photos,
comparisons and reviews. Live at <https://mobilens.tech/>.

## Running locally

```sh
npm install
npm run dev
```

The dev server proxies `/api` and `/media` to the staging backend, which accepts sign-in from
`http://localhost:5173` only (production accepts just `https://mobilens.tech`). Staging has its own accounts
and data. To use a local
[backend-api](https://github.com/Mobilens/backend-api) instead:

```sh
API_TARGET=http://localhost:3000 npm run dev
```

Other scripts: `npm run build`, `npm run preview`, `npm run lint`, `npm test` (unit tests of the pure
spec rules, Node's built-in test runner, no extra packages).

## Configuration

| Variable | Used by | Purpose |
| --- | --- | --- |
| `API_TARGET` | dev server | Backend the `/api` and `/media` proxy points to (default `https://api-staging.mobilens.tech`) |
| `VITE_API_URL` | build | Backend origin (default `https://api.mobilens.tech`, in `build:staging` `https://api-staging.mobilens.tech`; empty = same origin) |
| `BASE_PATH` | build | Path the app is served from, `/` on the custom domain, `/<repo>/` on a plain GitHub Pages URL |

## Features

- **Catalogue** (`/browse`): search and the filters of the mobile apps (brands, required lenses, options per
  lens, any rear lens, every rear lens, front camera), with a live result count. Filters live in the URL.
- **Phone page** (`/phone/:id`): a tab per lens with specs grouped as in the mobile apps, sample photos, favourites.
  Photos and the phone itself can be reported, and a photo's uploader blocked.
- **Compare** (`/compare`): 2–4 phones side by side (kept in the browser), lenses matched by role. The best
  value is judged on the 35 mm equivalent aperture and the max usable resolution.
- **Reviews** (`/phone/:id/reviews`, `/review/:id`): likes and comments.
  Both can be reported and their authors blocked.
- **Account** (`/account`): username, e-mail, password, blocked users, reviewer invitation, data export, deletion.
  Password reset at `/forgot-password` and `/reset-password`.
- **Notifications** (`/notifications`): decisions about reviews, cameras and photos with the moderator's reason, comments,
  reviewer invitations and role changes. The navbar shows how many are unread.
- **Terms, privacy policy and account deletion** (`/terms`, `/privacy`, `/delete-account`, for the mobile apps and stores too): in English, or in
  Polish with `?lang=pl`. The texts are the Markdown files in `src/legal/`. While one has a
  [placeholder] or a draft note, `LEGAL_DRAFT` has to be true, which hides them from search engines (tests check this).
- **Report a bug** (`/report-bug`, linked in the footer and on a crashed page): also without an account, with up to 3 screenshots.
  It sends the site's version (the commit, from Cloudflare's `WORKERS_CI_COMMIT_SHA`), the browser and the page's path.
- **Theme**: auto, light or dark, stored in the browser.
- **Admin panel** (`/admin_panel`, moderators and admins):
  - Overview: what is waiting in each queue (reports, bugs, reviews, cameras, gallery photos, phones), for how long, and its next
    items; recent decisions of the staff; for admins also bans that end soon and hidden reviews. Visits are in Cloudflare.
  - Reports from users: open, resolved and dismissed ones; delete the reported comment or photo.
  - Bugs: problems reported from the website and the apps, with screenshots, error details and the camera report of a phone whose
    specs an app read wrongly; admins turn them into GitHub issues.
  - Reviews: publish or return pending reviews; admins restore or delete hidden ones.
    Admins hide published reviews and moderators delete comments from the review page.
  - Camera submissions, grouped by phone: approve all, approve (optionally with corrections) or reject one,
    and correct the phone itself.
  - Photos: verify, delete or correct the details of uploaded samples.
  - Phones: add, edit and verify phones, upload images with their source, author and licence, add/edit/delete cameras and video
    modes, merge duplicates; admins delete phones.
  - Model codes: recently added ones, to remove those on a wrong phone.
  - Brands: add and edit; admins delete empty brands.
  - Users: offer the reviewer role; admins change roles, ban/unban and delete accounts,
    and see bans, reviewer offers and the role change log.

## Styling and branding

Colours live in `src/styles/theme.css` (light and dark), taken from the
[brand-assets](https://github.com/Mobilens/brand-assets) palette: black and white, with red only
for errors and destructive actions. Shared buttons, inputs and cards are in `src/styles/shared.css`.
Text is set in Inter (`--font-sans`). Headings, phone names and large spec values use Archivo, slightly widened to go
with the logo (`--font-title`); `src/styles/titles.css` lists everything that does. Both fonts are served by the site itself.
The logo (`src/assets/brand/`), favicons, app icons and web manifest (`public/`) are copied from
brand-assets. The backend's e-mails load `public/email-logo.png`, so keep its address.

## Deployment

Cloudflare builds every push (Worker `frontend-web`, settings in `wrangler.jsonc`). **A push to `main` publishes
the site right away**; other branches set up there get a preview address. Previews can't load data, because the
API accepts requests only from `https://mobilens.tech`.

**Staging**: `npm run deploy:staging` builds the current files against the staging API and publishes them as a separate
Worker with a random name, so its `workers.dev` address can't be guessed (first run `npx wrangler login`). The name is
created on the first run and kept in `.env.staging.local`, which git ignores; copy that file to deploy from another
computer. This repository is public: never commit the address, and don't connect the staging Worker to Git builds,
which show its name on GitHub. The staging API has to list the address in its secret `EXTRA_ORIGINS`
(`DEPLOY.md` in `backend-api`). Search engines are told
not to index the site, but it is only unlisted: anyone who has the address can open it.

Cloudflare runs only `npm run build`, without `npm run prerender` (see below).

## SEO and security

- Titles, descriptions and structured data are defined in `src/seo/meta.js`.
- After the build, `npm run prerender` (needs `dist/` and the public API) writes an HTML file per public
  page, phone and published review, plus `sitemap.xml`, so those addresses answer 200 instead of the
  404 fallback. It fails if the API can't be reached, which keeps the previous deployment live.
- The build adds a Content-Security-Policy to the page (`vite.config.js`). A new external script, font or
  API host has to be allowed there.
