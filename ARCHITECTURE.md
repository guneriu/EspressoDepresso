# Architecture

**EspressoDepresso** is a client-only, offline-first Progressive Web App built with **React 19 + TypeScript + Vite + Tailwind CSS v4 + IndexedDB (`idb`) + `vite-plugin-pwa`**.

## 1. High-Level Structure

```text
puckyeah/
├── public/                     # Static PWA SVG icons (favicon, apple-touch, 192, 512)
├── src/
│   ├── components/
│   │   ├── ShotLoggerView.tsx  # Fast logger, 3-stage live timer, post-save coach
│   │   ├── BeansView.tsx       # Bean library + per-bean Dial-In Dashboard & modal
│   │   ├── HistoryView.tsx     # Filterable recent shots feed with 1-tap Repeat
│   │   ├── GearView.tsx        # Fuzzy equipment autocomplete & editable specs
│   │   ├── OnboardingView.tsx  # 2-tap Bambino Plus + DF54 quick setup & seed toggle
│   │   ├── SettingsView.tsx    # EN/TR switch, System/Light/Dark, JSON/CSV backup
│   │   ├── StepperField.tsx    # Thumb-friendly +/- numeric stepper control
│   │   ├── TrendMiniChart.tsx  # Lightweight SVG dual-series (Grind + Time) plot
│   │   └── ModalDialog.tsx     # Accessible native <dialog> wrapper
│   ├── data/
│   │   ├── equipmentCatalog.ts # Curated 24 machines & 22 grinders with specs
│   │   └── seedData.ts         # Optional sample setup, 4 beans & dial-in history
│   ├── db/
│   │   └── indexedDb.ts        # IndexedDB stores, CRUD, JSON backup & CSV export
│   ├── i18n/
│   │   └── translations.ts     # Typed English (en) & Turkish (tr) dictionaries
│   ├── utils/
│   │   ├── coffeeMath.ts       # Ratio, flow rate, deltas, MHD roast-age, fuzzy search
│   │   └── dialInCoach.ts      # Deterministic on-device next-shot advice engine
│   ├── types.ts                # Core domain TypeScript interfaces
│   ├── index.css               # Tailwind v4 + light-dark() tokens + table/dialog CSS
│   ├── App.tsx                 # Root state, IndexedDB hydration, bottom nav shell
│   └── main.tsx                # React entry point
├── tests/
│   └── dialInCoach.test.ts     # Node 26 native unit tests for Dial-In Coach
├── index.html                  # FOUC-free color-scheme bootstrap & PWA meta tags
├── vite.config.ts              # Vite + Tailwind + Workbox PWA precaching config
├── wrangler.jsonc              # Cloudflare Workers Static Assets config (SPA fallback)
└── Makefile                    # Common developer & preview commands
```

## 2. Data Model & Persistence (`IndexedDB`)

Database name: `puckyeah-db` (version `1`), managed via `idb` in `src/db/indexedDb.ts`.

| Object Store | Key Path | Indexes | Purpose |
| --- | --- | --- | --- |
| `equipment` | `id` (`'default'`) | — | Active machine & grinder specs + onboarding flag |
| `beans` | `id` | — | Bean metadata, roast/MHD date, weight, remaining grams, pinned shot ID, archive flag |
| `shots` | `id` | `by-bean`, `by-timestamp` | Full extraction logs (grind, dose, yield, PI, first drip, total time, taste, tags, rating, notes) |

### Local Preferences (`localStorage`)
- `puckyeah-lang`: `'en' | 'tr'` (defaults from `navigator.language`).
- `puckyeah-color-scheme`: `'light' | 'dark'` (absent means follow system preference).

### Backup & Portability
- **JSON Backup/Restore:** Full atomic transaction (`replaceAllData`) exporting/importing `{ version: 1, exportedAt, equipment, beans, shots }`.
- **CSV Export:** RFC-4180 escaped flat export of all shots joined with bean metadata.

## 3. Core Flows

### Fast Shot Logging & 1-Tap Repeat
1. Selecting a bean in `ShotLoggerView` automatically pre-fills grind, dose, yield, basket, pull mode, pre-infusion, first drip, and total time from the bean's most recent shot.
2. Tapping **Repeat** on any row in `BeansView` or `HistoryView` sets `repeatSourceShot` in `App.tsx`, switches to the `Log` tab, and pre-fills the logger with that exact recipe.
3. Saving a shot writes to `shots`, deducts `doseG` from the bean's `remainingG` in `beans`, and computes immediate feedback via `getDialInAdvice()`.

### Deterministic History-Aware Dial-In Coach (`src/utils/dialInCoach.ts`)
Evaluates rules in priority order without external APIs using strictly prior comparable shots of the same bean (`timestamp < shot.timestamp`, matching machine, grinder, unpressurized basket, dose `±0.3g`, PI `±2s`):
1. **Physics-Normalized Target Time:** Separates `preInfusionS` from pressurized flow (`20s` dark/robusta, `22s` medium, `23s` light) scaled by yield ratio.
2. **Channeling & Inversion Gate:** Detects early first drip (`<= 4s` or `< PI`), choked-channeling, or monotonicity inversion (grinding finer ran faster) before any grind math.
3. **3-Tier Micron-Aware Bounded Grind Solver:**
   - **Tier A:** Damped secant bracket bisection (`25%–75%`) between tightest slow & fast pulls.
   - **Tier B:** Clamped empirical `s/step` calibration across `>= 2` monotonic pulls.
   - **Tier C:** Sublinear (`sqrt`) micron-aware physics prior capped at `~72 µm` per jump, plus a 54mm dark-roast headroom check.
4. **Same-Grind Drift & Taste/Milk Refinement:** Flags degassing (`>= 3d`) vs. prep variance (`< 3d`), light-roast fixed-temp ratio pushes, and dark-roast `1:1.8` milk tweaks with dose-relative yield floors.

## 4. Modern Web & Accessibility Patterns

- **Color Scheme & FOUC Prevention:** `<meta name="color-scheme" content="light dark">` is updated synchronously by a minimal inline script in `index.html` and mapped to `:root` via `:has()` so CSS `light-dark()` tokens adapt without JS-dependent `.dark` classes.
- **Native Modal Dialogs:** `ModalDialog` uses `<dialog>` with `showModal()`, `closedby="any"` (with a pointer-bounds light-dismiss fallback), `overscroll-behavior: contain`, and native focus management.
- **Responsive Reference Table:** Semantic `<table>` inside a `role="region"` + `tabindex="0"` container using `position: sticky` headers and `@container` queries (`src/index.css`) to remain compact and scannable on 390px viewports.
- **Offline PWA:** `vite-plugin-pwa` generates `manifest.webmanifest` and a Workbox service worker (`registerType: 'autoUpdate'`) precaching all JS, CSS, HTML, and SVG assets.

## 5. Hosting, Deployment & CI

- **Cloudflare Workers Static Assets:** Configured in `wrangler.jsonc` (`name: "espressodepresso"`, Worker ID `aa216cc5950e4983be810acebb5f4a36`) to serve `./dist` with `not_found_handling: "single-page-application"` at `https://espressodepresso.guneriu.workers.dev`.
- **Auto-Deploy Pipeline:** Cloudflare Workers Builds watches the `main` branch of `guneriu/EspressoDepresso` and runs `npm run build` + `npx wrangler deploy` on every push to `main`. GitHub Actions (`.github/workflows/ci.yml`) runs `npx tsc -b --noEmit` and `npm run build` on pushes and PRs to `main`.
- **Dynamic Coach Evaluation:** `CoachAdvice` is computed dynamically on render (`ShotLoggerView.tsx` on save, `HistoryView.tsx` on expand) rather than persisted in IndexedDB, so deploying updates to `dialInCoach.ts` retroactively updates coach advice for historical shots once the PWA service worker refreshes.
