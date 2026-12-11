# AGENTS.md

Guidelines for AI coding agents and human contributors working on **EspressoDepresso**.

## Project Snapshot
- **Stack:** React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, `idb` (IndexedDB), `lucide-react`, `vite-plugin-pwa`.
- **Target:** Mobile-first offline PWA (primary viewport `390×844` Android Chrome + desktop preview). Zero backend, zero authentication.

## Standard Commands
Always prefer the `Makefile` targets or npm scripts:
- `make install` / `npm install` — install dependencies
- `make dev` / `npm run dev` — start Vite dev server (`--host`)
- `make typecheck` — run `npx tsc -b --noEmit`
- `make build` / `npm run build` — strict TypeScript check + production PWA build
- `make preview` / `npm run preview` — preview production PWA build (`--host`)
- `node --test tests/dialInCoach.test.ts` — run Dial-In Coach unit tests (Node 26 native TS)

## Deployment (Cloudflare Workers)
- **Worker & Hosting:** Deployed as a Cloudflare Worker (`espressodepresso`, Worker ID / script tag: `aa216cc5950e4983be810acebb5f4a36`) serving `./dist` as Static Assets with SPA fallback (`wrangler.jsonc`).
- **Live URL:** `https://espressodepresso.guneriu.workers.dev`
- **Auto-Deploy on Push:** Cloudflare Workers Builds is connected to GitHub `guneriu/EspressoDepresso` (`main` branch). Every `git push origin main` automatically triggers `npm run build` followed by `npx wrangler deploy`. Local commits are **not** deployed until pushed to `origin/main` (`.github/workflows/ci.yml` only runs `tsc -b --noEmit` and `npm run build`).
- **Cloudflare CLI (`cf`):** The installed CLI on this machine is `cf` (aliased as `cloudflare`), not global `wrangler`:
  - Check live deployments: `cf workers deployments list --worker espressodepresso --per-page 5`
  - Check Git-triggered builds: `cf builds list --worker aa216cc5950e4983be810acebb5f4a36 --per-page 5` — **must pass the Worker ID UUID (`aa216cc5950e4983be810acebb5f4a36`), not the name `espressodepresso`**, or the API returns `[]`.

## Non-Negotiable Conventions

1. **Bilingual Parity (`en` & `tr`):**
   - Every user-facing string MUST live in `src/i18n/translations.ts` and be implemented in **both** `en` and `tr`.
   - Never hardcode English-only UI copy in components.
   - Any new Dial-In Coach rule in `src/utils/dialInCoach.ts` must return localized copy for both `en` and `tr`.

2. **Offline-First & Local Persistence:**
   - Do not introduce required network calls, external CDNs, or backend dependencies.
   - Keep `vite.config.ts` configured with `base: './'` so static hosting works from any subpath.
   - If modifying IndexedDB stores or indexes in `src/db/indexedDb.ts`, increment `DB_VERSION` and write a clean non-destructive `upgrade()` migration. Keep JSON backup/restore backward compatible with `version: 1`.

3. **Mobile-First & One-Handed Ergonomics:**
   - Keep primary controls thumb-sized (`>= 44px` tap targets) and avoid cramped layouts on `390px` width.
   - Use `tabular-nums` on all numeric readouts (timer, grind, dose, yield, ratio, deltas).
   - Preserve the sub-10-second repeat logging flow: never add unnecessary confirmation steps or extra navigation hops to log a shot.

4. **Theming & Modern Web Standards:**
   - Use CSS custom properties defined with `light-dark()` in `src/index.css` (`var(--bg)`, `var(--surface)`, `var(--accent)`, etc.) instead of hardcoded light/dark hex values in components.
   - Use `ModalDialog` (native `<dialog>`) for modals — do not build custom `div` overlay focus traps.
   - Keep tables semantic (`<table>`, `<thead>`, `<tbody>`, `<th>`) inside a scrollable `role="region"` wrapper.

5. **Code Quality & Verification:**
   - TypeScript `strict`, `noUnusedLocals`, and `noUnusedParameters` are enabled — keep zero warnings/errors.
   - Before finishing any change, run `make check` (`tsc -b` + `vite build`) and verify the built bundle succeeds cleanly.
