# Handoff & Design Exploration: Bean Detail Page Chart Redesign

- **Date:** 2026-12-18
- **Status:** In Progress — Awaiting final design selection (Option C vs Option D, or hybrid)
- **Scope:** Replace/redesign `src/components/TrendMiniChart.tsx` (rendered inside `src/components/BeansView.tsx` on the individual bean dial-in dashboard)
- **Visual Mockups Saved:**
  - Round 1 (rejected/superseded): `.superpowers/brainstorm/22379-1797582142/content/chart-ideas.html`
  - Round 2 (current candidates): `.superpowers/brainstorm/22379-1797582142/content/chart-ideas-v2.html`

---

## 1. Problem Statement

On a bean's detail page (`BeansView.tsx`), EspressoDepresso currently renders `TrendMiniChart.tsx` once a bean has `>= 2` shots. The current chart has four UX problems reported by the user and verified in code:

1. **No left Y-axis scale values:** Both Grind (`--accent`) and Time (`--info`) are plotted in a `320×128` SVG with zero Y-axis tick labels. Only min–max ranges appear in the top legend (`Grind (15–17)`, `Time (22–34s)`).
2. **Uninformative bottom X-axis:** The bottom axis only shows bare shot numbers (`#1`, `#2`, `#3`…), not dates, ratios, or grind settings.
3. **Click-to-read burden:** Because neither axis is labeled and no values appear on the plot, the user *must* tap a point and read the inspector strip below just to know what any point's values are.
4. **Misleading dual-scale overlay:** Two unrelated units (grind dial numbers and seconds) are independently normalized onto the same invisible Y-axis, so visual line heights and crossings are arbitrary.

---

## 2. Key Domain Insights & User Feedback

During brainstorming, the user shared critical real-world espresso feedback that fundamentally shaped the Round 2 designs:

1. **Brew Ratio (`yieldG / doseG`) is the primary driver of taste—more than shot duration:**
   - Once the user hits a bean's target ratio, the espresso tastes balanced **even if the shot time runs long (`40s`) or short (`24–25s`)**.
   - Different beans have different sweet-spot ratios:
     - Example 1 (**Blackcap Espresso**): sweet spot is **`1:2.0`**; pulling well below or above `1:2.0` makes taste fall apart.
     - Example 2 (**Newer bean**): sweet spot is **`1:2.5`**; pulling well below or above `1:2.5` makes taste fall apart.
   - Therefore, any fixed universal target (like a hardcoded `25–30s` time band or hardcoded `1:2.0` ratio) is wrong—the chart must **adapt its sweet-spot band per bean**.
2. **Repeated pulls at the sweet spot must NOT overlap:**
   - Once a bean is dialed in, the user pulls many repeated shots around that same setting/zone. A 2D scatter plot causes dots to pile up and obscure each other.
3. **Single unified chart preferred:**
   - Two separate stacked charts (Round 1 Idea B) felt split and uncertain; the user wants **one cohesive chart**.
4. **Zero-click readability:**
   - Left axis and bottom axis values must be clearly visible, and key numbers should be readable at a glance without requiring taps (tapping can still optionally reveal full recipe details like dose→yield, pre-infusion, notes, rating).
5. **Note on second opinion:** The user also asked to get ideas from Claude Opus in a subagent. Because `invoke_subagent` in the previous session only exposed Gemini models (`pro`/`flash`), Round 2 ideas were co-designed with a Gemini Pro subagent. If resuming in a session with Claude Opus available, consider running a quick Opus review/ideation pass before locking in the final choice.

---

## 3. Explored & Rejected Approaches (Round 1 — Do Not Repeat)

Both Round 1 ideas are saved in `.superpowers/brainstorm/22379-1797582142/content/chart-ideas.html`:

- **Idea A — Dial-In Scatter Map (`Grind × Time`):**
  - *What it was:* X = Grind (`14.5–16.0`), Y = Time (`20s–35s`) with `25–30s` green target band and dashed chronological path.
  - *Why rejected:* Once dialed in, repeated shots cluster at the same coordinate and stack on top of each other; also centered on Time rather than Ratio.
- **Idea B — Stacked Dual-Track Timeline (`Time` panel above `Grind` panel, shared Date X-axis):**
  - *What it was:* Two vertically stacked synchronized charts with direct data labels and dates on X.
  - *Why set aside:* Felt like two separate charts rather than one unified visual, and still centered on Time + Grind instead of Ratio.

---

## 4. Candidate Designs (Round 2 — Current Proposals)

Both Round 2 designs are implemented as interactive mobile (`360px`) Light + Dark prototypes in `.superpowers/brainstorm/22379-1797582142/content/chart-ideas-v2.html` with a live **Blackcap (`1:2.0`) ↔ New Bean (`1:2.5`)** toggle.

### 4.1 Shared Foundation: Adaptive Per-Bean Sweet-Spot Ratio Band

No new required user fields or IndexedDB migration are needed to ship v1—the band is derived cleanly from existing `Bean` and `Shot` fields (`src/types.ts`, `src/utils/coffeeMath.ts`):

1. **Anchor Ratio (`r*`):**
   - If `bean.pinnedShotId` exists → use `pinned.yieldG / pinned.doseG`.
   - Else filter clean balanced shots (`tasteBalance === 'balanced' && rating >= 8 && !tags.includes('choked') && !tags.includes('gushed')`):
     - If `>= 2` clean balanced shots → rating-weighted median ratio.
     - Else if `1` → `getSweetSpotShot(bean, beanShots)` ratio.
     - Else (no balanced shot logged yet) → omit the solid green band and show a subtle dashed provisional guide at `1:2.0`.
2. **Band Half-Width (`δ`):**
   - Default `δ = 0.14`–`0.15` (e.g., Blackcap `1:2.0` → `1:1.85–1:2.15`; a `1:2.5` bean → `1:2.35–1:2.65`).
   - With `>= 4` clean balanced shots, optionally self-calibrate `δ = clamp(max(0.12, p75 - p25), 0.10, 0.20)`.
3. **Adaptive Ratio Axis Range:**
   - Frame tightly around `min/max(shots, r* ± 0.30)` snapped to `0.1` steps so both `1:2.0` beans and `1:2.5` beans fill the plot honestly.

---

### 4.2 Option C — Dial-In Ratio Corridor (`Oran Koridoru`)

**Concept:** Single chronological chart where shots march left-to-right into the bean's adaptive horizontal green ratio corridor.

```text
ORAN
1:2.4 │                              ↑ Acı / Fazla
      ├ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ★ Bant 1:1.9–1:2.1
1:2.0 │           28s   40s   26s   25s   31s   29s
      │            ★─────●─────●─────●─────●─────●   [green band]
      ├ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
1:1.6 │  ○ 22s ──○ 24s               ↓ Ekşi / Az
      └──┬─────┬─────┬─────┬─────┬─────┬─────┬─────┬──
       08/12 09/12 11/12 12/12 14/12 15/12 17/12 18/12
ÖĞÜTÜM [15.8] [15.6] [──────── 15.3 ────────] [ 15.1 ]
```

- **Left Y-axis:** Honest Brew Ratio ticks (`1:1.6`, `1:1.8`, `1:2.0`, `1:2.2`, `1:2.4`), target tick highlighted in `--success`.
- **Bottom X-axis:** Short chronological dates (`08/12`, `09/12`…) + an integrated single-row **Grind Rail** directly beneath that groups consecutive equal grind settings into unified pills (`[ 15.3 ]`).
- **Marks & Zero-Overlap:**
  - Each shot gets its own horizontal column (last 10–12 shots on mobile), so repeated pulls at `1:2.0` march side-by-side and never collide.
  - Dot color = Taste (`--success` balanced, `--warning` sour, `--danger` bitter).
  - Dot style = Rating (`>= 8` solid filled dot; `<= 7` hollow ring); Sweet Spot gets outer accent dashed ring + `★`.
  - Direct shot duration labels (`28s`, `40s`, `25s`) placed alternating above/below adjacent dots to prevent horizontal collisions, directly showing that even a `40s` shot inside the green ratio corridor tastes balanced.
- **Tradeoffs:**
  - *Pros:* Preserves exact chronological dial-in story; single unified plot; shows grind shifts clearly via Grind Rail.
  - *Cons:* Limited to the latest ~10–12 shots on 360px mobile width; Grind Rail gets denser if grind changes on every single shot.

---

### 4.3 Option D — Sweet-Spot Ratio Stack (`Oran Kulesi / Puck Dağılımı`) *(Recommended)*

**Concept:** Single ratio-bucketed espresso-puck histogram where Brew Ratio IS the horizontal axis and repeated shots stack vertically into a clean green sweet-spot tower.

```text
ADET   ← Ekşi          ★ Tatlı Nokta 1:2.0          Acı →
 5 │
 4 │                        ┌─────┐
   │                        │ 29s │  (newest on top)
 3 │                        ├─────┤
   │                        │ 25s │
 2 │                        ├─────┤
   │                        │ 40s │  ← green even at 40s!
 1 │  ┌─────┐ ┌─────┐ ┌─────┐├─────┤┌─────┐       ┌─────┐
   │  │ 22s │ │ 24s │ │ 26s ││★28s││ 31s │       │ 36s │
 0 └──┴─────┴─┴─────┴─┴─────┴┴─────┴┴─────┴───·───┴─────┴──
ORAN   1:1.7   1:1.8   1:1.9  1:2.0  1:2.1  1:2.2  1:2.3
ÖĞT     15.8    15.6    15.3   15.3   15.1    ·     15.0
```

- **Left Y-axis:** Honest integer Shot Count (`0, 1, 2, 3, 4, 5…`).
- **Bottom X-axis:**
  - Row 1 (`ORAN`): Adaptive ratio buckets (`0.1` steps, e.g., `1:1.7`–`1:2.3` for Blackcap, shifting automatically to `1:2.2`–`1:2.8` for a `1:2.5` bean; auto-widens step to `0.15`/`0.2` if spread exceeds 1.0 so there are always 6–9 roomy columns).
  - Row 2 (`ÖĞT`): Median grind setting for shots in that ratio column.
- **Adaptive Sweet-Spot Band:** Full-height vertical tinted `--success-soft` zone with dashed rails spanning `[r* - δ, r* + δ]` and a top pill (`★ Tatlı Nokta 1:2.0`).
- **Marks & Zero-Overlap:**
  - Every shot is a rounded capsule ("puck") stacked bottom-to-top (oldest → newest) with a `2–3px` gap. Repeated pulls build a tall green tower instead of overlapping!
  - Puck fill = Taste (`--success` / `--warning` / `--danger`); `rating >= 8` gets full fill, `rating <= 7` gets translucent tint + colored outline; Sweet Spot puck gets `★` + accent border.
  - Direct shot duration (`28s`, `40s`, `25s`) rendered inside each puck (if a column exceeds ~8–9 shots, compress puck height cleanly and display duration on key pucks + min–max time summary above the tower).
- **Tradeoffs:**
  - *Pros:* Displays **all 20–30+ shots in a bag** with zero crowding; turns repeated sweet-spot pulls into the hero visual; makes cross-bean ratio signatures (`1:2.0` vs `1:2.5`) unmistakable; proves ratio-over-time at a glance.
  - *Cons:* Chronology is secondary (oldest-to-newest within each bucket rather than a linear timeline); per-shot grind changes inside the same ratio bucket are summarized as median grind.

---

## 5. Technical Constraints & Affected Files

Follow `AGENTS.md` conventions strictly when implementing:

- **Primary files to touch:**
  - `src/components/TrendMiniChart.tsx` (or rename/refactor while keeping clean prop API with `BeansView.tsx`)
  - `src/components/BeansView.tsx` (pass any needed bean/sweet-spot metadata)
  - `src/utils/coffeeMath.ts` (optional helper for adaptive sweet-spot ratio band calculation + unit test coverage)
  - `src/i18n/translations.ts` (**both `en` and `tr`** — zero hardcoded UI strings!)
- **Design & Accessibility guardrails:**
  - Mobile-first `390×844` viewport (`~330–360px` card inner width), tap targets `>= 44px` where interactive.
  - Use CSS custom properties from `src/index.css` (`--surface`, `--surface-2`, `--border`, `--text`, `--text-muted`, `--accent`, `--success`, `--warning`, `--danger`, `--info`, etc.)—no hardcoded hex colors.
  - Use `tabular-nums` on all numeric axes and readouts.
  - Keep functional HTML UI text `>= 11px` and WCAG AA contrast (`>= 4.5:1`) in both light and dark themes.
  - Zero external chart libraries or network dependencies (pure inline SVG, offline-first).
- **Verification before completion:**
  - `make check` (`tsc -b` + `vite build`) and `node --test tests/dialInCoach.test.ts` (plus unit tests for any new ratio-band helper).

---

## 6. Next Steps for the Resuming Session

1. **Optional Opus check:** If running in a session with Claude Opus available, share Section 2 + Section 4 for a quick second opinion if the user still wants one.
2. **Confirm direction with user:** Ask whether to go with **Option C (Ratio Corridor)**, **Option D (Ratio Puck Stack)**, a **compact view toggle between C & D**, or any tweak (e.g., manual target ratio override on `Bean` vs purely automatic).
3. **Preview if needed:** Re-open `.superpowers/brainstorm/22379-1797582142/content/chart-ideas-v2.html` in a fresh Visual Companion session if the user wants to view/iterate visually again.
4. **Plan & Build:** Once approved, finalize the design decision, write the implementation plan (`writing-plans`), implement, verify bilingual `en`/`tr` + Light/Dark mobile layout, and run `make check`.
