# Dial-In Coach Logic Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix four logic bugs in the deterministic Dial-In Coach (`src/utils/dialInCoach.ts`) so yield recommendations respect prior same-grind taste brackets, pre-infusion advice never emits no-op or wrong-direction changes, dark/Robusta beans do not overshoot into astringency, fast bitter shots never advise grinding finer, and multi-yield grind bisection normalizes shot times.

**Architecture:** Extract pure internal helpers inside `src/utils/dialInCoach.ts` for (1) guarded pre-infusion clause formatting, (2) history-aware yield bracket resolution over same-grind comparable shots, and (3) per-shot normalized time error in `solveNextGrind`. Add a zero-dependency unit test suite in `tests/dialInCoach.test.ts` runnable via Node 26's native `node --test`, pinned against the real Blackcap and Andraschko shot sequences plus edge cases.

**Tech Stack:** TypeScript (strict), Node.js v26 (`node:test` + `node:assert/strict`), Vite 6 + `tsc -b`.

**Spec:** Root-cause analysis of user's Blackcap & Andraschko logs (Dec 8–11, 2026) against `src/utils/dialInCoach.ts`.

## Global Constraints

- **Bilingual Parity (`en` & `tr`):** Every modified or added coach headline/suggestion in `src/utils/dialInCoach.ts` MUST return localized copy for both `en` and `tr` (`AGENTS.md`).
- **Offline & Zero Dependencies:** No external APIs and no new npm packages; unit tests use Node.js built-in `node:test` and `node:assert/strict`.
- **Strict TypeScript:** Zero warnings/errors under `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` (`tsconfig.app.json`); `make check` (`npx tsc -b --noEmit && npm run build`) must pass.
- **Causal History Preservation:** Only strictly prior same-bean shots (`new Date(s.timestamp).getTime() < shotTimeMs`) may influence advice.
- **Public Signature Stability:** `getDialInAdvice(shot, bean, equipment, lang, beanHistory?)` and `CoachAdvice` retain their exact exported signatures.

## Review Focus

- **PI below clamp floor:** `preInfusionS = 2` on `balanced + astringent` (floor `4s`) or `preInfusionS = 2` on dark `bitter` (floor `3s`) must omit the PI drop clause rather than telling the user to "drop" to a higher number.
- **Sour shot already above max target ratio:** `18g → 48g` (`1:2.67`, `sour`) must NOT compute a shorter `longerYield` (`47g`) and say "pull longer"; it must omit the yield push and recommend grinding finer (and extending PI if `< maxPi`).
- **Narrow taste bracket (`< 2g` gap):** Same-grind `36g sour` followed by `37g balanced + astringent` leaves no safe yield gap; coach must diagnose micro-channeling / puck-prep variance instead of chasing a 0.5g yield change.
- **Fast + bitter contradiction:** `22s` (`timeError <= -8`) with `tasteBalance === 'bitter'` (with or without `astringent`) must NEVER advise grinding finer or extending PI.
- **Mixed-yield Tier A/B grind bisection:** A historical `46g / 30s` shot (`target = 32s`, `err = -2s`) compared against a current `36g / 25s` shot (`target = 24s`, `err = +1s`) must NOT treat the `46g` shot as "slow" simply because `30 > 24 + 2`.

---

### Task 1: Zero-Dependency Unit Test Harness

**Files:**
- Modify: `src/utils/dialInCoach.ts:1-2` (append `.ts` extension on relative value import `./coffeeMath.ts` — already enabled by `allowImportingTsExtensions: true` in `tsconfig.app.json`)
- Create: `tests/dialInCoach.test.ts`

**Interfaces:**
- Consumes: `getDialInAdvice` from `../src/utils/dialInCoach.ts`; domain types from `../src/types.ts`
- Produces: Reusable test fixtures (`EQUIPMENT_BAMBINO_DF54`, `BEAN_BLACKCAP`, `BEAN_ANDRASCHKO`, `makeShot(overrides)`) in `tests/dialInCoach.test.ts`

- [ ] **Step 1: Verify relative `.ts` import compatibility**

Update `src/utils/dialInCoach.ts:2` from `import { calcRatioNumber } from './coffeeMath';` to `import { calcRatioNumber } from './coffeeMath.ts';` so Node 26 native TypeScript execution resolves ESM imports without extra loaders while Vite/`tsc -b` remain happy (`allowImportingTsExtensions: true`).

- [ ] **Step 2: Create `tests/dialInCoach.test.ts` with baseline fixtures and smoke test**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getDialInAdvice } from '../src/utils/dialInCoach.ts';
import type { Bean, EquipmentSetup, Shot } from '../src/types.ts';
```

Include fixtures matching the user's exact setup (`Sage / Breville Bambino Plus` 54mm fixed 93°C maxPI 10s, `Turin DF54` step `0.5` `12 µm/step`), `BEAN_BLACKCAP` (`medium-dark`, `80% Arabica / 20% Robusta`), `BEAN_ANDRASCHKO` (`dark`, `70% Arabica / 30% Robusta`), a `BEAN_LIGHT` (`light`, `100% Arabica`), and `makeShot(overrides)`. Add a smoke test verifying `balanced` + `rating: 9` + no defect tags returns `severity: 'good'` in both `tr` and `en`.

- [ ] **Step 3: Run test runner & typecheck**

Run: `node --test tests/dialInCoach.test.ts && npx tsc -b --noEmit`
Expected: 1 test passes, zero TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add src/utils/dialInCoach.ts tests/dialInCoach.test.ts
git commit -m "test: add native Node unit test harness for dialInCoach"
```

---

### Task 2: Guarded Pre-Infusion Clause Helpers (Eliminate No-Op & Wrong-Direction PI Advice)

**Files:**
- Modify: `src/utils/dialInCoach.ts:382-539`
- Test: `tests/dialInCoach.test.ts`

**Interfaces:**
- Consumes: `Language` from `../src/types.ts`
- Produces:
  - `computeShortenedPi(currentPi: number, delta: number, floor: number): number | null` — returns target PI only when `target < currentPi`, otherwise `null`.
  - `computeExtendedPi(currentPi: number, delta: number, maxPi: number, minTarget?: number): number | null` — returns target PI only when `target > currentPi`, otherwise `null`.

- [ ] **Step 1: Write failing tests for all PI boundary cases**

Add tests in `tests/dialInCoach.test.ts`:
- `balanced + astringent` with `preInfusionS: 4` (both `tr` and `en`): suggestion does NOT mention `4 sn` / `4 s` pre-infusion.
- `balanced + astringent` with `preInfusionS: 2` (below floor `4`): suggestion does NOT mention `4 sn` / `4 s` or dropping pre-infusion.
- `balanced + astringent` with `preInfusionS: 7`: suggestion recommends dropping pre-infusion to `5 sn` / `5 s`.
- `dark + bitter` with `preInfusionS: 3` or `2`: suggestion omits PI drop clause.
- `gushed` / `fast & sour` / `light + fixedTemp + sour` with `preInfusionS: 10` (`=== maxPi`): suggestion omits PI extend clause.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/dialInCoach.test.ts`
Expected: FAIL — current code emits `"ön demlemeyi 4 sn’ye düşürün"` when `preInfusionS === 4` or `2`, and `"10 sn"` when already at `maxPi`.

- [ ] **Step 3: Implement `computeShortenedPi` and `computeExtendedPi` and wire into all 5 PI sites**

In `src/utils/dialInCoach.ts`:
- Implement `computeShortenedPi(currentPi, delta, floor)`: `const target = Math.max(floor, currentPi - delta); return target < currentPi ? target : null;`
- Implement `computeExtendedPi(currentPi, delta, maxPi, minTarget = 0)`: `const target = Math.min(maxPi, Math.max(currentPi + delta, minTarget)); return target > currentPi ? target : null;`
- Update all 5 sites (`Step 6 gushed`, `Step 7 balanced+astringent`, `Step 8 fast&sour`, `Step 8 light+fixedTemp sour`, `Step 9 dark bitter`) so the PI clause is conditionally appended only when non-`null`, preserving natural grammar and punctuation in both `tr` and `en`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/dialInCoach.test.ts`
Expected: PASS for all PI boundary tests in both `tr` and `en`.

- [ ] **Step 5: Commit**

```bash
git add src/utils/dialInCoach.ts tests/dialInCoach.test.ts
git commit -m "fix(coach): omit pre-infusion advice when already at boundary"
```

---

### Task 3: History-Aware Yield Bracket Solver & Roast-Aware Stepping

**Files:**
- Modify: `src/utils/dialInCoach.ts:119-130, 417-570`
- Test: `tests/dialInCoach.test.ts`

**Interfaces:**
- Consumes: `comparableShots`, `step`, `doseRelativeYieldFloor`, `isDark`, `isLight`, `hasRobusta`, `computeShortenedPi`, `computeExtendedPi`
- Produces:
  ```ts
  interface YieldBracketResult {
    kind: 'bisect' | 'step' | 'narrow-bracket' | 'at-limit';
    targetYieldG?: number;
    sourFloorG?: number;
    overCeilingG?: number;
    cleanBalancedG?: number;
  }
  function resolveYieldTarget(
    shot: Shot,
    direction: 'shorten' | 'extend',
    sameGrindComparable: Shot[],
    opts: {
      doseRelativeYieldFloor: number;
      isDark: boolean;
      isLight: boolean;
      hasRobusta: boolean;
      stepMode: 'gentle' | 'standard';
    },
  ): YieldBracketResult
  ```

- [ ] **Step 1: Write failing tests for history bracketing, roast-aware stepping, narrow brackets, and ratio limits**

Add tests in `tests/dialInCoach.test.ts`:
1. **User's exact Blackcap Shot #5 regression (`balanced + astringent` at `42.3g` after `36g sour` and `38.1g balanced`):**
   - `suggestion` recommends `39 g` (`Math.round((36 + 42.3) / 2)`), does NOT recommend `32 g`, mentions the `36 g` sour floor (and/or `38.1 g` clean balanced shot), and does NOT say drop PI to `4 sn`. Test both `tr` and `en`.
2. **User's exact Blackcap Shot #4 regression (`sour` at `18g → 36g`, medium-dark 20% Robusta, no higher astringent/bitter prior):**
   - `suggestion` recommends a gentler dark/Robusta yield push `39 g` (`ratio + 0.15` clamped `[2.1, 2.3]` → `18 * 2.15 = 38.7 → 39g`), NOT `41 g`.
   - Contrast test with `BEAN_LIGHT` at `18g → 36g` `sour`: still pushes to `41 g` (`ratio + 0.3` clamped `[2.2, 2.7]`).
3. **Reverse bracket (`sour` at `36g` AFTER prior `40g bitter` on same grind):**
   - Bisects to `38 g`, never recommends `>= 40 g`.
4. **Dark roast `bitter` (`42.3g`) with prior `36g sour` on same grind:**
   - Step 9 bisects to `39 g`, does NOT slam to `32 g` (`1:1.8`).
5. **Dark roast `bitter` (`46g`) with NO prior sour shot:**
   - Step 9 steps down gradually (`Math.max(dose * 1.8, yield - dose * 0.3)` → `41 g`), not an extreme `-14g` jump to `32 g`.
6. **`balanced + astringent` (`42.3g`) with NO prior sour shot:**
   - Uses `gentle` trim (`-Math.max(3, dose * 0.18)` → `39 g`), NOT `32 g`.
7. **Narrow bracket (`36g sour` then `37g balanced + astringent`, gap `< 2g`):**
   - Returns `narrow-bracket` guidance focusing on WDT / level tamp / puck prep (micro-channeling), not a useless 0.5g yield tweak.
8. **Sour shot already above max target ratio (`18g → 48g`, `1:2.67`, `sour`, `BEAN_MEDIUM`):**
   - Returns `at-limit` — does NOT tell user to pull longer to a smaller number (`47g`); advises grinding finer (`-0.5`) / extending PI instead.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/dialInCoach.test.ts`
Expected: FAIL on all 8 new test cases.

- [ ] **Step 3: Implement `resolveYieldTarget` and integrate into Steps 7, 8, and 9**

In `src/utils/dialInCoach.ts`:
- Extract `hasRobusta = Boolean(bean?.blendNote && /robusta/i.test(bean.blendNote))` at top of `getDialInAdvice`.
- Compute `sameGrindComparable = comparableShots.filter((s) => Math.abs(s.grindSetting - shot.grindSetting) < step * 0.5)`.
- Implement `resolveYieldTarget`:
  - **For `'shorten'`:**
    - `highestSour`: max `yieldG` among `sameGrindComparable` with `tasteBalance === 'sour' && yieldG < shot.yieldG`.
    - `cleanBalanced`: best-rated (then newest) `sameGrindComparable` with `tasteBalance === 'balanced' && !hasDefectTag(s)` strictly inside `(highestSour?.yieldG ?? -Infinity, shot.yieldG)`.
    - If `highestSour`:
      - If `shot.yieldG - highestSour.yieldG < 2`: return `{ kind: 'narrow-bracket', sourFloorG: highestSour.yieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
      - Else: `targetYieldG = Math.round((highestSour.yieldG + shot.yieldG) / 2)` (guaranteed strictly inside `(highestSour.yieldG, shot.yieldG)`), return `{ kind: 'bisect', targetYieldG, sourFloorG: highestSour.yieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
    - Else (no sour floor):
      - `gentle` (Step 7 astringent): `raw = shot.yieldG - Math.max(3, shot.doseG * 0.18)`.
      - `standard` (Step 9 dark bitter): `raw = Math.max(shot.doseG * 1.8, shot.yieldG - shot.doseG * 0.3)`.
      - `targetYieldG = Math.max(doseRelativeYieldFloor, Math.round(raw))`.
      - If `targetYieldG >= Math.round(shot.yieldG)`: return `{ kind: 'at-limit' }`.
      - Return `{ kind: 'step', targetYieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
  - **For `'extend'`:**
    - `lowestOver`: min `yieldG` among `sameGrindComparable` with `(tasteBalance === 'bitter' || tags.includes('astringent')) && yieldG > shot.yieldG`.
    - `cleanBalanced`: best-rated (then newest) clean balanced shot strictly inside `(shot.yieldG, lowestOver?.yieldG ?? Infinity)`.
    - If `lowestOver`:
      - If `lowestOver.yieldG - shot.yieldG < 2`: return `{ kind: 'narrow-bracket', overCeilingG: lowestOver.yieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
      - Else: `targetYieldG = Math.round((shot.yieldG + lowestOver.yieldG) / 2)`, return `{ kind: 'bisect', targetYieldG, overCeilingG: lowestOver.yieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
    - Else (no over-extracted ceiling):
      - Ratio step & cap by roast:
        - `isDark || hasRobusta`: `maxR = 2.3`, `stepR = 0.15`, `minR = 2.1`
        - `isLight`: `maxR = 2.7`, `stepR = 0.3`, `minR = 2.2`
        - default (`medium` / `omni`): `maxR = 2.5`, `stepR = 0.25`, `minR = 2.15`
      - If `ratio >= maxR - 0.02`: return `{ kind: 'at-limit' }`.
      - `targetYieldG = Math.round(shot.doseG * clamp(ratio + stepR, minR, maxR))`.
      - If `targetYieldG <= Math.round(shot.yieldG)`: return `{ kind: 'at-limit' }`.
      - Return `{ kind: 'step', targetYieldG, cleanBalancedG: cleanBalanced?.yieldG }`.
- Wire `resolveYieldTarget` into:
  - **Step 7 (`balanced` + `astringent`, `stepMode: 'gentle'`)** with localized `tr`/`en` messages for `'bisect'`, `'step'`, `'narrow-bracket'`, and `'at-limit'`, including optional reference to `cleanBalancedG` when present.
  - **Step 8 (`sour`, `direction: 'extend'`)** with localized `tr`/`en` messages for all 4 kinds.
  - **Step 9 (`bitter`, `direction: 'shorten'`, `stepMode: 'standard'`)** for both the dark-roast block and the fallback bitter block.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/dialInCoach.test.ts`
Expected: All Task 1, 2, and 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/dialInCoach.ts tests/dialInCoach.test.ts
git commit -m "fix(coach): add history-aware yield bracketing and roast-aware ratio steps"
```

---

### Task 4: Fast+Bitter Taste-over-Stopwatch Guard & Normalized Tier A/B Grind Bisection

**Files:**
- Modify: `src/utils/dialInCoach.ts:222-274, 382-415`
- Test: `tests/dialInCoach.test.ts`

**Interfaces:**
- Consumes: `computeTargetTotalTime(shot, bean)`, `resolveYieldTarget`
- Produces:
  - Per-shot error helper `shotTimeError(s: Shot): number` inside `solveNextGrind`
  - Fast+bitter guard in Step 6 (`gushed || timeError <= -8`) preventing grind-finer / PI-extend on bitter pulls

- [ ] **Step 1: Write failing tests for fast+bitter and mixed-yield Tier A/B bisection**

Add tests in `tests/dialInCoach.test.ts`:
1. **User's exact Andraschko Dec 8 shot (`31`, `16.7g → 39.4g`, `PI 7s`, `22s`, `bitter` + `astringent`):**
   - `suggestion` does NOT advise grinding finer (`29.5` / `30.5`) or extending PI to `9 s`.
   - Diagnoses fast-channeling / dark-roast over-extraction and advises WDT/tamp + shorter yield (respecting any sour floor). Test both `tr` and `en`.
2. **Fast + sour (`22s`, `sour`, `timeError <= -8`):**
   - Still hits Step 6 Gushed and advises grinding finer (regression guard!).
3. **Mixed-yield Tier A bisection:**
   - History has `grind 26.5, 18g → 46g, PI 4s, 30s` (`target = 32s`, `err = -2s` — actually slightly FAST for 46g!) and current shot is `grind 27.5, 18g → 36g, PI 4s, 16s` (`target = 24s`, `err = -8s`).
   - Current buggy code classifies `46g/30s` as `slow` (`30 > 24 + 2`) and wrongly triggers Tier A bracket between `26.5` and `27.5` (suggesting `27.0` instead of `26.5` or finer).
   - Fixed code computes `errOf(46g/30s) = -2s` (not `> +2`), so Tier A does NOT falsely bracket; Tier B/C correctly steps finer than `26.5` or to `26.5`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/dialInCoach.test.ts`
Expected: FAIL on fast+bitter Andraschko test and mixed-yield Tier A test.

- [ ] **Step 3: Implement fast+bitter guard and normalized Tier A/B error**

In `src/utils/dialInCoach.ts`:
- **Step 6 Gushed guard (`L383`):**
  - If `(shot.tags.includes('gushed') || timeError <= -8) && shot.tasteBalance === 'bitter'`:
    - Return a dedicated `warning` / `adjust` recommendation (localized `tr` and `en`): explain that a fast pull tasting bitter/astringent points to channeling or dark-roast high-ratio extraction — do NOT grind finer or extend PI; focus on WDT + level tamp and (if `ratio > 1.95` and `resolveYieldTarget(..., 'shorten')` gives a target) shorten yield to `targetYieldG`.
  - Keep existing Step 6 Gushed behavior intact for `sour` and `balanced` shots.
- **Tier A & Tier B normalization (`solveNextGrind`):**
  - Define `const errOf = (s: Shot) => s.totalTimeS - computeTargetTotalTime(s, bean);`
  - Tier A:
    - `slowCandidates = allClean.filter((s) => errOf(s) > 2);`
    - `fastCandidates = allClean.filter((s) => errOf(s) < -2);`
    - `tSpan = errOf(bestSlow) - errOf(bestFast);`
    - `w = clamp((0 - errOf(bestFast)) / tSpan, 0.25, 0.75);`
  - Tier B:
    - `tSpan = errOf(finest) - errOf(coarsest);`

- [ ] **Step 4: Run full test suite + `make check` verification**

Run:
```bash
node --test tests/dialInCoach.test.ts
make check
```
Expected: All unit tests PASS, `tsc -b --noEmit` exits 0, `vite build` succeeds cleanly.

- [ ] **Step 5: Commit**

```bash
git add src/utils/dialInCoach.ts tests/dialInCoach.test.ts
git commit -m "fix(coach): guard fast-bitter shots and normalize Tier A/B time errors"
```
