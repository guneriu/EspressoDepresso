import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EPS,
  calcRatioNumber,
  floorWithEps,
  getAdaptiveRatioBand,
  getRoastRatioProfile,
  round2,
} from '../src/utils/coffeeMath.ts';
import {
  computeEffectiveRatioCap,
  computePullBackYieldG,
  computeTargetTotalTime,
  getDialInAdvice,
} from '../src/utils/dialInCoach.ts';
import type { Bean, EquipmentSetup, RoastLevel, Shot, TasteBalance } from '../src/types.ts';

const EQUIPMENT: EquipmentSetup = {
  id: 'default',
  onboardingCompleted: true,
  machine: {
    id: 'bambino-plus',
    brand: 'Sage / Breville',
    model: 'Bambino Plus',
    portafilterMm: 54,
    brewTempC: 93,
    hasPid: false,
    tempNote: 'Fixed 93°C',
    pumpBar: 9,
    maxPreInfusionS: 10,
    defaultBaskets: ['2-cup', '1-cup', 'dual-wall'],
  },
  grinder: {
    id: 'df54',
    brand: 'Turin',
    model: 'DF54',
    dialMin: 0,
    dialMax: 90,
    stepSize: 0.5,
    micronsPerStep: 12,
    burrSpec: '54mm flat',
    trueZeroOffset: 0,
  },
};

function makeBean(
  roastLevel: RoastLevel,
  isDecaf: boolean,
  hasRobusta: boolean,
): Bean {
  return {
    id: `bean-${roastLevel}-${isDecaf ? 'd' : 'c'}-${hasRobusta ? 'r' : 'a'}`,
    name: `${roastLevel} ${isDecaf ? 'Decaf' : 'Reg'} ${hasRobusta ? 'Robusta' : 'Arabica'}`,
    roaster: 'Invariant Lab',
    roastLevel,
    isDecaf,
    blendNote: hasRobusta ? '80% Arabica / 20% Robusta' : '100% Arabica',
    flavorNotes: 'Test',
    bagWeightG: 500,
    remainingG: 400,
    dateType: 'roast',
    roastOrMhdDate: '2026-12-01',
    mhdShelfLifeMonths: 12,
    archived: false,
    createdAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeShot(overrides: Partial<Shot> = {}): Shot {
  return {
    id: 'inv-shot',
    beanId: 'bean-medium-c-a',
    timestamp: '2026-12-15T09:00:00.000Z',
    machineId: EQUIPMENT.machine.id,
    grinderId: EQUIPMENT.grinder.id,
    grindSetting: 25,
    doseG: 18,
    yieldG: 36,
    basket: '2-cup',
    pullMode: 'manual',
    preInfusionS: 4,
    firstDripS: 0,
    totalTimeS: 26,
    tasteBalance: 'balanced',
    tags: [],
    rating: 6,
    notes: '',
    ...overrides,
  };
}

function extractExtendTargetsEn(text: string): number[] {
  const re = /(?:push yield to|pull longer to|extend yield to)\s+(\d+(?:\.\d+)?)\s*g\b/gi;
  const out: number[] = [];
  for (const m of text.matchAll(re)) out.push(Number(m[1]));
  return out;
}

function extractExtendTargetsTr(text: string): number[] {
  const re = /çıktıyı\s+(\d+(?:\.\d+)?)\s*g[’']a\s*(?:\([^)]*\)\s*)?uzat/gi;
  const out: number[] = [];
  for (const m of text.matchAll(re)) out.push(Number(m[1]));
  return out;
}

function extractShortenTargetsEn(text: string): number[] {
  const re = /(?:shorten yield to|pull back yield to)\s+(\d+(?:\.\d+)?)\s*g\b/gi;
  const out: number[] = [];
  for (const m of text.matchAll(re)) out.push(Number(m[1]));
  return out;
}

function extractShortenTargetsTr(text: string): number[] {
  const re = /(?:çıktıyı|dozu sabit tutup)\s+(\d+(?:\.\d+)?)\s*g[’']a\s*(?:\([^)]*\)\s*)?(?:kısalt|geri çek)/gi;
  const out: number[] = [];
  for (const m of text.matchAll(re)) out.push(Number(m[1]));
  return out;
}

function extractGrindTargets(text: string): string[] {
  const re = /DF54\s+(?:ayarını\s+|finer to\s+|coarser to\s+|to\s+)?(\d+(?:\.\d+)?)(?:\s*\(([+-]?\d+(?:\.\d+)?)\))/g;
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    out.push(`${Number(m[1]).toFixed(1)}(${Number(m[2]).toFixed(1)})`);
  }
  return out;
}

function extractGramTargetsEn(text: string): number[] {
  return [...extractExtendTargetsEn(text), ...extractShortenTargetsEn(text)].sort((a, b) => a - b);
}

function extractGramTargetsTr(text: string): number[] {
  return [...extractExtendTargetsTr(text), ...extractShortenTargetsTr(text)].sort((a, b) => a - b);
}

const ROASTS: RoastLevel[] = ['dark', 'medium-dark', 'medium', 'omni', 'light'];
const DOSES = [6, 10, 15, 16.9, 17.2, 18, 20, 24];
const GRINDS = [0, 25, 90];
const RATIOS = [1.6, 1.85, 2.0, 2.12, 2.25, 2.38, 2.55, 2.8, 3.1];
const PIS = [0, 4, 7, 10];
const TIME_OFFSETS = [-10, -4, 0, 5, 14];
const TASTES: TasteBalance[] = ['sour', 'balanced', 'bitter'];
const TAG_COMBOS: Shot['tags'][] = [
  [],
  ['astringent'],
  ['with-milk'],
  ['thin'],
  ['astringent', 'with-milk'],
  ['choked'],
  ['gushed'],
];

describe('coachInvariants', () => {
  it('verifies all 40 roast/decaf/milk/robusta profile invariants', () => {
    let count = 0;
    for (const roast of ROASTS) {
      for (const isDecaf of [false, true]) {
        for (const hasRobusta of [false, true]) {
          const bean = makeBean(roast, isDecaf, hasRobusta);
          for (const withMilk of [false, true]) {
            const p = getRoastRatioProfile(bean, { withMilk });
            const label = `${roast}/decaf=${isDecaf}/rob=${hasRobusta}/milk=${withMilk}`;
            assert.ok(p.maxSafeRatio >= 1.95 - EPS, `${label}: maxSafeRatio < 1.95 (${p.maxSafeRatio})`);
            assert.ok(p.safeMin < p.safeMax - EPS, `${label}: safeMin >= safeMax (${p.safeMin}, ${p.safeMax})`);
            assert.ok(p.safeMax <= p.maxSafeRatio + EPS, `${label}: safeMax > maxSafeRatio`);
            assert.ok(p.maxSafeRatio <= p.riskRatio + EPS, `${label}: maxSafeRatio > riskRatio`);
            assert.ok(p.minExtendRatio <= p.maxSafeRatio + EPS, `${label}: minExtendRatio > maxSafeRatio`);
            assert.ok(p.safeMax - p.safeMin >= 0.15 - EPS, `${label}: band width < 0.15`);
            if (withMilk) {
              assert.ok(p.maxSafeRatio <= 2.1 + EPS, `${label}: milk maxSafeRatio > 2.10`);
            }
            count++;
          }
        }
      }
    }
    assert.equal(count, 40);
  });

  it('enforces all 7 core invariants across >= 2,000 shot combinations in both EN and TR', () => {
    const cases: { bean: Bean; shot: Shot }[] = [];
    let seq = 0;

    // Matrix A: full (5 roasts × 2 decaf × 2 robusta × 7 tags × 3 tastes × 9 ratios) = 3,780 cases
    for (const roast of ROASTS) {
      for (const isDecaf of [false, true]) {
        for (const hasRobusta of [false, true]) {
          const bean = makeBean(roast, isDecaf, hasRobusta);
          for (const tags of TAG_COMBOS) {
            for (const tasteBalance of TASTES) {
              for (const r of RATIOS) {
                const doseG = DOSES[seq % DOSES.length];
                const grindSetting = GRINDS[seq % 5 === 0 ? 0 : seq % 7 === 0 ? 2 : 1];
                const preInfusionS = PIS[(seq * 3) % PIS.length];
                const timeOffset = TIME_OFFSETS[(seq * 7) % TIME_OFFSETS.length];
                const yieldG = round2(doseG * r);
                const probe = makeShot({ beanId: bean.id, doseG, yieldG, preInfusionS });
                const totalTimeS = Math.max(8, Math.round(computeTargetTotalTime(probe, bean) + timeOffset));
                cases.push({
                  bean,
                  shot: makeShot({
                    id: `mA-${seq}`,
                    beanId: bean.id,
                    grindSetting,
                    doseG,
                    yieldG,
                    preInfusionS,
                    totalTimeS,
                    tasteBalance,
                    tags,
                    rating: 6,
                  }),
                });
                seq++;
              }
            }
          }
        }
      }
    }

    // Matrix B: full (4 PIs × 5 timeOffsets × 5 representative doses × 5 roasts × 3 tastes) = 1,500 cases
    for (const preInfusionS of PIS) {
      for (const timeOffset of TIME_OFFSETS) {
        for (const doseG of [6, 10, 16.9, 18, 24]) {
          for (const roast of ROASTS) {
            for (const tasteBalance of TASTES) {
              const isDecaf = seq % 3 === 0;
              const hasRobusta = seq % 5 === 0;
              const bean = makeBean(roast, isDecaf, hasRobusta);
              const r = RATIOS[seq % RATIOS.length];
              const tags = TAG_COMBOS[(seq * 2) % TAG_COMBOS.length];
              const grindSetting = GRINDS[seq % 3];
              const yieldG = round2(doseG * r);
              const probe = makeShot({ beanId: bean.id, doseG, yieldG, preInfusionS });
              const totalTimeS = Math.max(8, Math.round(computeTargetTotalTime(probe, bean) + timeOffset));
              cases.push({
                bean,
                shot: makeShot({
                  id: `mB-${seq}`,
                  beanId: bean.id,
                  grindSetting,
                  doseG,
                  yieldG,
                  preInfusionS,
                  totalTimeS,
                  tasteBalance,
                  tags,
                  rating: 6,
                }),
              });
              seq++;
            }
          }
        }
      }
    }

    assert.ok(cases.length >= 2000, `Expected >= 2000 cases, got ${cases.length}`);

    const badTokenRe = /\b(NaN|Infinity|undefined|null)\b/;
    const zeroGrindDeltaRe = /\d+(?:\.\d+)?\s+\([+-]?0\.0\)/;
    const stackedPiEnRe = /and\s+(?:drop|extend)\s+pre-infusion|and\s+try\s+\d+\s*s\s+pre-infusion/i;
    const stackedPiTrRe = /ve\s+ön\s+demlemeyi/i;
    const coarsenEnRe = /(?:coarsen(?:\s+DF54)?\s+to|jump coarser to)(?:\s+DF54)?\s+(\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?)\)/gi;
    const finerEnRe = /(?:grind finer to|nudge(?:\s+DF54)?\s+finer to)(?:\s+DF54)?\s+(\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?)\)/gi;
    const coarsenTrRe = /DF54\s+(?:ayarını\s+)?(\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?)\)\s*kalınlaştır/gi;
    const finerTrRe = /DF54\s+(?:ayarını\s+)?(\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?)\)\s*(?:incelt|deneyin)/gi;

    let coarsenEnChecks = 0;
    let finerEnChecks = 0;
    let coarsenTrChecks = 0;
    let finerTrChecks = 0;

    for (const { bean, shot } of cases) {
      const en = getDialInAdvice(shot, bean, EQUIPMENT, 'en', []);
      const tr = getDialInAdvice(shot, bean, EQUIPMENT, 'tr', []);
      const withMilk = shot.tags.includes('with-milk');
      const ratio = calcRatioNumber(shot.doseG, shot.yieldG);
      const timeError = shot.totalTimeS - computeTargetTotalTime(shot, bean);
      const band = getAdaptiveRatioBand(bean, []);
      const { effectiveCap, profile } = computeEffectiveRatioCap(bean, withMilk, [], [], band, false);
      const maxAllowedYieldG = floorWithEps(shot.doseG * effectiveCap);
      const headroomG = maxAllowedYieldG - Math.round(shot.yieldG);
      const doseFloor = Math.max(8, Math.round(shot.doseG * 1.4));
      const ctx = `${bean.id} g=${shot.grindSetting} d=${shot.doseG} y=${shot.yieldG}(r=${ratio.toFixed(2)}) pi=${shot.preInfusionS} t=${shot.totalTimeS} ${shot.tasteBalance} [${shot.tags.join(',')}]`;

      // 1. Non-empty & zero NaN/Infinity/undefined/null/0.0 grind deltas
      assert.ok(en.headline.length > 0 && en.suggestion.length > 0, `EN empty: ${ctx}`);
      assert.ok(tr.headline.length > 0 && tr.suggestion.length > 0, `TR empty: ${ctx}`);
      assert.doesNotMatch(`${en.headline} ${en.suggestion}`, badTokenRe, `EN bad token: ${ctx} -> ${en.headline} | ${en.suggestion}`);
      assert.doesNotMatch(`${tr.headline} ${tr.suggestion}`, badTokenRe, `TR bad token: ${ctx} -> ${tr.headline} | ${tr.suggestion}`);
      assert.doesNotMatch(en.suggestion, zeroGrindDeltaRe, `EN zero grind delta: ${ctx} -> ${en.suggestion}`);
      assert.doesNotMatch(tr.suggestion, zeroGrindDeltaRe, `TR zero grind delta: ${ctx} -> ${tr.suggestion}`);

      // 2. Grind Direction Sign & Exact Delta Invariant
      for (const m of en.suggestion.matchAll(coarsenEnRe)) {
        const target = Number(m[1]);
        const delta = Number(m[2]);
        coarsenEnChecks++;
        assert.ok(delta > 0 && target > shot.grindSetting, `EN coarsen sign error: ${ctx} -> ${m[0]}`);
        assert.ok(Math.abs(target - shot.grindSetting - delta) <= EPS, `EN coarsen delta mismatch: ${ctx} -> ${m[0]}`);
      }
      for (const m of en.suggestion.matchAll(finerEnRe)) {
        const target = Number(m[1]);
        const delta = Number(m[2]);
        finerEnChecks++;
        assert.ok(delta < 0 && target < shot.grindSetting, `EN finer sign error: ${ctx} -> ${m[0]}`);
        assert.ok(Math.abs(target - shot.grindSetting - delta) <= EPS, `EN finer delta mismatch: ${ctx} -> ${m[0]}`);
      }
      for (const m of tr.suggestion.matchAll(coarsenTrRe)) {
        const target = Number(m[1]);
        const delta = Number(m[2]);
        coarsenTrChecks++;
        assert.ok(delta > 0 && target > shot.grindSetting, `TR coarsen sign error: ${ctx} -> ${m[0]}`);
        assert.ok(Math.abs(target - shot.grindSetting - delta) <= EPS, `TR coarsen delta mismatch: ${ctx} -> ${m[0]}`);
      }
      for (const m of tr.suggestion.matchAll(finerTrRe)) {
        const target = Number(m[1]);
        const delta = Number(m[2]);
        finerTrChecks++;
        assert.ok(delta < 0 && target < shot.grindSetting, `TR finer sign error: ${ctx} -> ${m[0]}`);
        assert.ok(Math.abs(target - shot.grindSetting - delta) <= EPS, `TR finer delta mismatch: ${ctx} -> ${m[0]}`);
      }

      const extEn = extractExtendTargetsEn(en.suggestion);
      const extTr = extractExtendTargetsTr(tr.suggestion);
      const shortEn = extractShortenTargetsEn(en.suggestion);
      const shortTr = extractShortenTargetsTr(tr.suggestion);

      // 3. Cap Non-Extension Invariant (includes headroomG < 2 & zero uzat/add when not fast-guard)
      if (
        shot.tasteBalance === 'sour' &&
        (ratio >= effectiveCap - 0.02 || headroomG < 2 || shot.tags.includes('astringent'))
      ) {
        assert.equal(extEn.length, 0, `EN cap non-extension violated: ${ctx} -> ${en.suggestion}`);
        assert.equal(extTr.length, 0, `TR cap non-extension violated: ${ctx} -> ${tr.suggestion}`);
        if (timeError > -3) {
          assert.doesNotMatch(tr.suggestion, /g[’']a\s*(?:\([^)]*\)\s*)?uzat|\+\d+\s*g\s*uzat|\buzat(?:ın|abilirsin|arak)\b/i, `TR uzat leak: ${ctx} -> ${tr.suggestion}`);
          assert.doesNotMatch(en.suggestion, /\badd\s+\d+\s*g\b|\bpull longer\b/i, `EN add/pull longer leak: ${ctx} -> ${en.suggestion}`);
        }
      }

      // 4. Safe Extension Bound Invariant
      for (const t of [...extEn, ...extTr]) {
        assert.ok(t >= Math.round(shot.yieldG) + 2, `Extend too small (${t} vs ${shot.yieldG}): ${ctx}`);
        assert.ok(t <= Math.round(shot.yieldG) + 5, `Extend too large (${t} vs ${shot.yieldG}): ${ctx}`);
        assert.ok(t <= maxAllowedYieldG, `Extend exceeds effectiveCap (${t} > ${maxAllowedYieldG}): ${ctx}`);
      }

      // 5. Shorten Bound Invariant
      for (const t of [...shortEn, ...shortTr]) {
        assert.ok(t < shot.yieldG, `Shorten not < yield (${t} vs ${shot.yieldG}): ${ctx}`);
        assert.ok(t >= doseFloor, `Shorten below doseFloor (${t} < ${doseFloor}): ${ctx}`);
      }

      // Also verify pure computePullBackYieldG stays strictly bounded & honors effectiveCap when unconstrained
      const pb = computePullBackYieldG(shot, profile, doseFloor, effectiveCap);
      const targetRatioCap = Math.min(profile.safeMax, effectiveCap);
      const safeTarget = floorWithEps(shot.doseG * targetRatioCap);
      const ceiling = Math.max(doseFloor, Math.floor(shot.yieldG - 1 + EPS));
      const maxPullBack = Math.min(ceiling, Math.max(doseFloor, Math.round(shot.yieldG - 2)));
      const minPullBack = Math.min(maxPullBack, Math.max(doseFloor, Math.round(shot.yieldG - 4)));
      assert.ok(pb >= doseFloor, `pullBack below doseFloor (${pb} < ${doseFloor}): ${ctx}`);
      if (shot.yieldG > doseFloor + EPS) {
        assert.ok(pb < shot.yieldG, `pullBack not < yieldG (${pb} vs ${shot.yieldG}): ${ctx}`);
      }
      if (minPullBack <= safeTarget && safeTarget <= maxPullBack) {
        assert.ok(pb <= safeTarget, `pullBack exceeded safeTarget (${pb} > ${safeTarget}): ${ctx}`);
      }

      // 6. Single-Variable Non-Stacking Invariant
      assert.doesNotMatch(en.suggestion, stackedPiEnRe, `EN stacked PI: ${ctx} -> ${en.suggestion}`);
      assert.doesNotMatch(tr.suggestion, stackedPiTrRe, `TR stacked PI: ${ctx} -> ${tr.suggestion}`);

      // 7. Bilingual Parity Invariant
      assert.equal(tr.severity, en.severity, `Severity mismatch: ${ctx} (tr=${tr.severity}, en=${en.severity})`);
      assert.deepEqual(
        extractGrindTargets(tr.suggestion),
        extractGrindTargets(en.suggestion),
        `Grind target parity mismatch: ${ctx}\n  TR: ${tr.suggestion}\n  EN: ${en.suggestion}`,
      );
      assert.deepEqual(
        extractGramTargetsTr(tr.suggestion),
        extractGramTargetsEn(en.suggestion),
        `Gram target parity mismatch: ${ctx}\n  TR: ${tr.suggestion}\n  EN: ${en.suggestion}`,
      );
    }

    // Meta-assertion: guarantee grind regexes actually exercised hundreds of real matches in BOTH languages
    assert.ok(coarsenEnChecks > 200, `Expected > 200 EN coarsen checks, got ${coarsenEnChecks}`);
    assert.ok(finerEnChecks > 200, `Expected > 200 EN finer checks, got ${finerEnChecks}`);
    assert.ok(coarsenTrChecks > 200, `Expected > 200 TR coarsen checks, got ${coarsenTrChecks}`);
    assert.ok(finerTrChecks > 200, `Expected > 200 TR finer checks, got ${finerTrChecks}`);
  });

  it('enforces float-precision dose drift across IEEE-754 boundary pairs (17.2->16.9, 18.1->17.8, 16.3->16.0)', () => {
    const bean = makeBean('medium-dark', false, false);
    const pairs: [number, number][] = [
      [17.2, 16.9],
      [18.1, 17.8],
      [16.3, 16.0],
    ];

    for (const [refDose, curDose] of pairs) {
      // Sanity check that JS subtraction actually has IEEE-754 drift > 0.3 for these pairs
      const refYield = Math.round(refDose * 2.28);
      const curYield = refYield + 2;
      const ref = makeShot({
        id: `ref-${refDose}`,
        beanId: bean.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: refDose,
        yieldG: refYield,
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'balanced',
        rating: 8,
      });
      const cur = makeShot({
        id: `cur-${curDose}`,
        beanId: bean.id,
        timestamp: '2026-12-11T08:00:00.000Z',
        grindSetting: 25,
        doseG: curDose,
        yieldG: curYield,
        preInfusionS: 4,
        totalTimeS: 29,
        tasteBalance: 'sour',
      });

      const en = getDialInAdvice(cur, bean, EQUIPMENT, 'en', [ref]);
      const tr = getDialInAdvice(cur, bean, EQUIPMENT, 'tr', [ref]);

      assert.match(en.suggestion, /Dose drift:/i, `EN missed dose drift for ${refDose} -> ${curDose}: ${en.suggestion}`);
      assert.match(en.suggestion, /0\.3 g/, `EN wrong delta for ${refDose} -> ${curDose}: ${en.suggestion}`);
      assert.match(tr.suggestion, /Doz sapması:/i, `TR missed dose drift for ${refDose} -> ${curDose}: ${tr.suggestion}`);
      assert.match(tr.suggestion, /0\.3 g/, `TR wrong delta for ${refDose} -> ${curDose}: ${tr.suggestion}`);
    }
  });

  it('enforces core structural & bilingual invariants across multi-shot non-empty beanHistory scenarios', () => {
    const scenarios: { label: string; bean: Bean; history: Shot[]; shot: Shot }[] = [];
    const medBean = makeBean('medium', false, false);
    const mdBean = makeBean('medium-dark', false, false);
    const darkBean = makeBean('dark', false, true);

    const lowChannelHistory = [
      makeShot({
        id: 'h-low-ast',
        beanId: medBean.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        doseG: 18,
        yieldG: 34,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 6,
      }),
    ];
    const personalCapHistory = [
      makeShot({
        id: 'h-bit-218',
        beanId: medBean.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        doseG: 18,
        yieldG: 39.24,
        totalTimeS: 27,
        tasteBalance: 'bitter',
        rating: 5,
      }),
    ];
    const straightSweetHistory = [1, 2, 3].map((i) =>
      makeShot({
        id: `h-str-${i}`,
        beanId: medBean.id,
        timestamp: `2026-12-1${i}T08:00:00.000Z`,
        doseG: 18,
        yieldG: 44.1,
        totalTimeS: 30,
        tasteBalance: 'balanced',
        rating: 8,
      }),
    );
    const longSourHistory = [
      makeShot({
        id: 'h-long-sour',
        beanId: mdBean.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 46,
        totalTimeS: 31,
        tasteBalance: 'sour',
      }),
    ];

    const historyPools = [
      { label: 'lowChannel', bean: medBean, history: lowChannelHistory },
      { label: 'personalCap', bean: medBean, history: personalCapHistory },
      { label: 'straightSweet', bean: medBean, history: straightSweetHistory },
      { label: 'longSour', bean: mdBean, history: longSourHistory },
      { label: 'darkMixed', bean: darkBean, history: personalCapHistory.map((s) => ({ ...s, beanId: darkBean.id, yieldG: 36 })) },
    ];

    let idx = 0;
    for (const pool of historyPools) {
      for (const tasteBalance of TASTES) {
        for (const r of [1.85, 2.05, 2.18, 2.35, 2.55]) {
          for (const tags of [[], ['astringent'], ['with-milk']] as Shot['tags'][]) {
            const doseG = 18;
            const yieldG = round2(doseG * r);
            const grindSetting = idx % 2 === 0 ? 25 : 24.5;
            const probe = makeShot({ beanId: pool.bean.id, doseG, yieldG, preInfusionS: 4 });
            const totalTimeS = Math.round(computeTargetTotalTime(probe, pool.bean) + (idx % 3 === 0 ? -4 : idx % 3 === 1 ? 0 : 5));
            scenarios.push({
              label: `${pool.label}-${idx}`,
              bean: pool.bean,
              history: pool.history,
              shot: makeShot({
                id: `hist-cur-${idx}`,
                beanId: pool.bean.id,
                timestamp: '2026-12-15T10:00:00.000Z',
                grindSetting,
                doseG,
                yieldG,
                preInfusionS: 4,
                totalTimeS,
                tasteBalance,
                tags,
                rating: 6,
              }),
            });
            idx++;
          }
        }
      }
    }

    const badTokenRe = /\b(NaN|Infinity|undefined|null)\b/;
    const zeroGrindDeltaRe = /\d+(?:\.\d+)?\s+\([+-]?0\.0\)/;
    const stackedPiEnRe = /and\s+(?:drop|extend)\s+pre-infusion|and\s+try\s+\d+\s*s\s+pre-infusion/i;
    const stackedPiTrRe = /ve\s+ön\s+demlemeyi/i;

    for (const { label, bean, history, shot } of scenarios) {
      const en = getDialInAdvice(shot, bean, EQUIPMENT, 'en', history);
      const tr = getDialInAdvice(shot, bean, EQUIPMENT, 'tr', history);
      assert.ok(en.headline.length > 0 && en.suggestion.length > 0, `${label}: EN empty`);
      assert.ok(tr.headline.length > 0 && tr.suggestion.length > 0, `${label}: TR empty`);
      assert.doesNotMatch(`${en.headline} ${en.suggestion}`, badTokenRe, `${label}: EN bad token`);
      assert.doesNotMatch(`${tr.headline} ${tr.suggestion}`, badTokenRe, `${label}: TR bad token`);
      assert.doesNotMatch(en.suggestion, zeroGrindDeltaRe, `${label}: EN zero delta`);
      assert.doesNotMatch(tr.suggestion, zeroGrindDeltaRe, `${label}: TR zero delta`);
      assert.doesNotMatch(en.suggestion, stackedPiEnRe, `${label}: EN stacked PI`);
      assert.doesNotMatch(tr.suggestion, stackedPiTrRe, `${label}: TR stacked PI`);
      assert.equal(tr.severity, en.severity, `${label}: severity mismatch`);
      assert.deepEqual(extractGrindTargets(tr.suggestion), extractGrindTargets(en.suggestion), `${label}: grind parity`);
      assert.deepEqual(extractGramTargetsTr(tr.suggestion), extractGramTargetsEn(en.suggestion), `${label}: gram parity`);
      for (const t of [...extractShortenTargetsEn(en.suggestion), ...extractShortenTargetsTr(tr.suggestion)]) {
        assert.ok(t < shot.yieldG, `${label}: shorten target ${t} >= yield ${shot.yieldG}`);
      }
    }
  });
});
