# AGENTS.md

Guidance for AI agents working in this repository: the website of Mobilens, a catalogue of phone cameras with photos and reviews.
It uses the REST API in the sibling repository `../backend-api`. The mobile apps are in `../android-app` and `../ios-app`.
Features, configuration and deployment are described in `README.md`.

## Workflow

- Commit, push and deploy only when the user asks. **A push to `main` publishes the site right away.**
- For new rules and bug fixes in pure code (`src/utils/`, `src/seo/`, helpers next to a page), write the failing test first, then the code.
  Don't change a test to fit the code. If a test is wrong, say why and change it as a separate step.
- Before you say it is done, run `npm run lint`, `npm test` and `npm run build`, and report failures with their output.
  For a visible change, also look at the page in light and dark theme and at phone width.
- When a feature, setting or script described in `README.md` changes, update it in the same change.
- This repository is public. Never commit secrets, `.env*.local` files or the address of the staging site.

## Commands

```bash
npm install
npm run dev                                   # http://localhost:5173, uses the staging API
API_TARGET=http://localhost:3000 npm run dev  # uses a local backend-api
npm run lint
npm test                                      # all unit tests (Node's test runner)
node --test src/utils/camera.test.js          # one test file
npm run build                                 # production build in dist/
```

In PowerShell, set the variable first: `$env:API_TARGET = "http://localhost:3000"; npm run dev`.

The dev server has to run on port 5173: the staging API accepts sign-in from no other local address.

## Architecture

React 19, React Router and Vite, in plain JavaScript (JSX, no TypeScript). Styling is plain CSS.

| In `src/` | What |
|---|---|
| `App.jsx` | all routes, the shared layout, lazy loading of pages |
| `pages/<Name>/` | a page with its CSS and the helpers only it uses |
| `components/<Name>/` | components shared by pages |
| `api/` | one file of endpoint functions per subject; `client.js` sends the requests, `cache.js` keeps read ones |
| `context/` | the signed-in user (`useAuth`) and the unread notifications (`useUnread`) |
| `utils/` | pure rules and shared hooks |
| `seo/` | titles, descriptions and structured data |
| `legal/` | terms, privacy policy and account deletion, as Markdown |
| `styles/` | colours, shared controls, titles |

### Requests

- Send API requests through `apiFetch` (`api/client.js`), from a function in `api/`, not from a page. It adds the token, signs out on a 401
  and throws errors with `status`, `code`, `data`, `retryAfter` and `network`.
- Every write empties the cache. Pass `keepCache: true` for a POST that changes nothing shown (a search, a counted view), and
  `anonymous: true` when signing in or resetting a password.
- Branch on an error's `code`, never on its text. Show errors with `errorText` or `loadError` (`utils/requestErrors.js`), which also
  explain rate limits and a lost connection.
- The API is described in `../backend-api/docs/MOBILENS_API_FOR_FRONTEND.md`. Its catalogue pages hold at most 50 phones.
- Hiding a button is not a permission check. The API decides who may do what.

### Pages

- A page that depends on a route parameter is keyed by it in `App.jsx`, so it doesn't keep the previous one's state.
- Large pages are lazy. `ReportBug` must not be: it has to open when a page's code can't be downloaded.
- A new public page needs its title and description in `seo/meta.js`. `scripts/prerender.js` also uses that file, so keep it free of React and the DOM.
- The build adds a Content-Security-Policy (`vite.config.js`). A new external script, font or API host has to be allowed there. It isn't
  active in the dev server, so check such changes with `npm run build` and `npm run preview`.

### Styling

- Use the variables in `styles/theme.css`, which cover both themes. The palette is black and white; red is only for errors and destructive actions.
- Class names are global, so give a page's own classes a prefix.
- Reuse the buttons, inputs and cards in `styles/shared.css`. Text that uses the title font is listed in `styles/titles.css`.
- The logo, favicons and app icons are copied from `../brand-assets`. Change them there, not here.

### Tests

- Tests are `*.test.js` files next to the code, using `node:test` and `node:assert/strict`. Node runs them without Vite, so a tested module
  can't contain JSX, and its relative imports need the `.js` extension.
- The legal texts have a test that ties `LEGAL_DRAFT` (`legal/legalDocument.js`) to unfinished [placeholders] and draft notes.
