# EspressoDepresso — Espresso Shot Logger & Dial-In Journal PWA

A minimalist, mobile-first, 100% offline **Espresso Shot Logger & Dial-In Journal PWA** built for one-handed speed at the espresso bar — with full **English (`en`)** and **Turkish (`tr`)** language support.

## Highlights

- **Under-10-Second Repeat Logging:** Auto pre-fill from the last shot of any bean + 1-tap **Repeat** from history or per-bean reference tables.
- **3-Stage Live Shot Timer:** Start at button press (`0:00`), record **End Pre-Infusion** and **First Drip** splits while running, and tap **Stop** to fill total time (manual stepper entry always supported).
- **Dedicated Extraction Metrics:** Grind setting (`±step`), Dose (`±0.1 g`), Yield (`±1 g`), live **Brew Ratio** & **Flow Rate (`g/s`)**, Basket (`2-Cup` / `1-Cup`), Mode (`Manual` / `Auto Preset`), Pre-Infusion, First Drip, and Total Time.
- **Searchable Equipment Database:** Built-in fuzzy autocomplete catalog of 24+ espresso machines and 22+ grinders (including **Sage / Breville Bambino Plus** and **Turin / MiiCoffee DF54** 2-tap quick setup) with editable hardware specs and custom gear support.
- **Per-Bean Dial-In Dashboard:** Pinned **Sweet Spot** recipe card, Grind & Shot Time trend mini-chart, and a compact reference table showing exact shot-to-shot deltas (`-0.5`, `+2g`).
- **European-Friendly Bean Library:** Supports Roast Date **or** Best-Before (**MHD / TETT**) date with shelf-life roast-age estimation, Decaf flag, remaining-grams auto-deduction, and Active / Finished tabs.
- **On-Device Dial-In Coach:** Deterministic, zero-API next-shot suggestions aware of your shot metrics, taste balance, roast level, decaf status, and equipment specs.
- **100% Offline & Private:** Stored locally in **IndexedDB** with 1-tap **JSON Backup/Restore** and **CSV Export**.
- **Bilingual UI (EN / TR) & Themeable:** Instant `EN / TR` switcher and `System / Light / Dark` appearance.

## Quickstart

Using `make` (recommended):

```bash
make install   # Install dependencies
make dev       # Start Vite dev server bound to --host (LAN accessible)
```

Or directly with `npm`:

```bash
npm install
npm run dev
```

## Testing on Android Chrome (Same Wi-Fi)

1. Run `make dev` (or `make preview` for the full offline PWA service worker).
2. Open the printed `Network` URL (e.g., `http://<your-mac-ip>:5173`) in Android Chrome.
3. Tap **⋮ → Add to Home Screen** (when served over HTTPS in production, Chrome installs it as a standalone offline PWA).

## Makefile Commands

Run `make help` to see all available commands:

| Command | Description |
| --- | --- |
| `make install` | Install npm dependencies |
| `make dev` | Run Vite dev server on `0.0.0.0:5173` (LAN + localhost) |
| `make build` | Type-check (`tsc -b`) and build production PWA bundle (`dist/`) |
| `make preview` | Build and serve production PWA preview on `0.0.0.0:4173` |
| `make typecheck` | Run TypeScript type check without emitting files |
| `make check` | Run type-check + production build verification |
| `make clean` | Remove `dist/` and TypeScript build info |

## Cloudflare Pages Deployment (Free HTTPS PWA)

`vite.config.ts` uses `base: './'` and `public/_redirects` handles SPA routing, so you can deploy to **Cloudflare Pages** in either of two ways:

1. **Direct Git Integration (Easiest — 0 secrets needed):**
   - In Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → select `guneriu/EspressoDepresso`.
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
2. **GitHub Actions CI/CD (`.github/workflows/deploy-cloudflare.yml`):**
   - Create a Pages project named `espressodepresso` in Cloudflare.
   - Add two GitHub Repository Secrets under **Settings → Secrets and variables → Actions**:
     - `CLOUDFLARE_API_TOKEN` (Cloudflare API token with *Cloudflare Pages: Edit* permission)
     - `CLOUDFLARE_ACCOUNT_ID` (from your Cloudflare dashboard URL / sidebar)
   - Every push to `main` will type-check, build, and deploy automatically.

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, data model, IndexedDB schema, and UI patterns.
- [AGENTS.md](./AGENTS.md) — Contributor & AI agent guidelines.
