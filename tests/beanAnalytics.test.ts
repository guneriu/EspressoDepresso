import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EPS,
  computeGrindAxis,
  computeRatioAxis,
  computeTimeAxis,
  floorWithEps,
  getAdaptiveRatioBand,
  getBestMetricsSummary,
  getRoastRatioProfile,
  getShotRoastAgeDays,
  getSweetSpotShot,
  hasRobustaBlend,
  round1,
  round2,
} from '../src/utils/coffeeMath.ts';
import {
  compute16WeekHeatmap,
  computeCaffeineSnapshot,
} from '../src/utils/caffeineMath.ts';
import type { Bean, RoastLevel, Shot } from '../src/types.ts';

function makeBean(overrides: Partial<Bean> = {}): Bean {
  return {
    id: 'bean-1',
    name: 'Blackcap Espresso',
    roaster: 'Flying Roasters',
    roastLevel: 'medium-dark',
    isDecaf: false,
    blendNote: '80/20',
    flavorNotes: 'Chocolate',
    bagWeightG: 250,
    remainingG: 150,
    dateType: 'roast',
    roastOrMhdDate: '2026-12-10',
    mhdShelfLifeMonths: 12,
    archived: false,
    createdAt: '2026-12-10T09:00:00.000Z',
    ...overrides,
  };
}

function makeShot(overrides: Partial<Shot> = {}): Shot {
  return {
    id: `shot-${Math.random().toString(36).slice(2, 7)}`,
    beanId: 'bean-1',
    timestamp: '2026-12-14T09:00:00.000Z',
    machineId: 'bambino-plus',
    grinderId: 'df54',
    grindSetting: 15.3,
    doseG: 18,
    yieldG: 36,
    basket: '2-cup',
    pullMode: 'manual',
    preInfusionS: 6,
    firstDripS: 9,
    totalTimeS: 28,
    tasteBalance: 'balanced',
    tags: [],
    rating: 9,
    notes: '',
    ...overrides,
  };
}

describe('getAdaptiveRatioBand', () => {
  it('anchors on pinnedShotId when pinned shot exists', () => {
    const pinned = makeShot({ id: 'pinned-1', doseG: 18, yieldG: 45, rating: 9 });
    const other = makeShot({ id: 'shot-2', doseG: 18, yieldG: 36, rating: 9 });
    const bean = makeBean({ pinnedShotId: 'pinned-1' });

    const band = getAdaptiveRatioBand(bean, [other, pinned]);
    assert.equal(band.isProvisional, false);
    assert.equal(band.targetRatio, 2.5);
    assert.equal(band.minRatio, 2.36);
    assert.equal(band.maxRatio, 2.64);
  });

  it('uses rating-weighted median of clean balanced shots (excludes choked/gushed)', () => {
    const bean = makeBean();
    const shots = [
      makeShot({ doseG: 18, yieldG: 31, tasteBalance: 'sour', rating: 6 }),
      makeShot({ doseG: 18, yieldG: 27, tasteBalance: 'balanced', tags: ['choked'], rating: 8 }),
      makeShot({ doseG: 18, yieldG: 36, tasteBalance: 'balanced', rating: 9 }),
      makeShot({ doseG: 18, yieldG: 36, tasteBalance: 'balanced', rating: 9 }),
      makeShot({ doseG: 18, yieldG: 38, tasteBalance: 'balanced', rating: 8 }),
    ];

    const band = getAdaptiveRatioBand(bean, shots);
    assert.equal(band.isProvisional, false);
    assert.equal(band.targetRatio, 2.0);
  });

  it('excludes divergent with-milk shots in mixed bags without breaking 100% milk bags', () => {
    const bean = makeBean();
    const mixedShots = [
      makeShot({ doseG: 18, yieldG: 45, tasteBalance: 'balanced', rating: 9 }), // 2.5 non-milk
      makeShot({ doseG: 18, yieldG: 45, tasteBalance: 'balanced', rating: 9 }), // 2.5 non-milk
      makeShot({ doseG: 18, yieldG: 30, tasteBalance: 'balanced', tags: ['with-milk'], rating: 9 }), // 1.67 milk
      makeShot({ doseG: 18, yieldG: 30, tasteBalance: 'balanced', tags: ['with-milk'], rating: 9 }), // 1.67 milk
    ];
    const mixedBand = getAdaptiveRatioBand(bean, mixedShots);
    assert.equal(mixedBand.isProvisional, false);
    assert.equal(mixedBand.targetRatio, 2.5);

    const allMilkShots = [
      makeShot({ doseG: 18, yieldG: 32, tasteBalance: 'balanced', tags: ['with-milk'], rating: 9 }),
      makeShot({ doseG: 18, yieldG: 32, tasteBalance: 'balanced', tags: ['with-milk'], rating: 9 }),
    ];
    const milkBand = getAdaptiveRatioBand(bean, allMilkShots);
    assert.equal(milkBand.isProvisional, false);
    assert.equal(milkBand.targetRatio, 1.78);
  });

  it('returns provisional guide when no balanced shot exists yet', () => {
    const medBean = makeBean({ roastLevel: 'medium' });
    const lightBean = makeBean({ roastLevel: 'light' });
    const sourShots = [
      makeShot({ doseG: 18, yieldG: 30, tasteBalance: 'sour', rating: 6 }),
      makeShot({ doseG: 18, yieldG: 42, tasteBalance: 'bitter', rating: 6 }),
    ];

    const medBand = getAdaptiveRatioBand(medBean, sourShots);
    assert.equal(medBand.isProvisional, true);
    assert.equal(medBand.targetRatio, 2.0);

    const lightBand = getAdaptiveRatioBand(lightBean, sourShots);
    assert.equal(lightBand.isProvisional, true);
    assert.equal(lightBand.targetRatio, 2.2);
    assert.equal(lightBand.evidence, 0);
  });

  it('derives evidence-backed band from default 7/10 clean balanced shots while excluding astringent and dual-wall', () => {
    const bean = makeBean();
    const shots = [
      makeShot({ id: 's1', doseG: 18, yieldG: 36, tasteBalance: 'sour', rating: 6 }),
      makeShot({ id: 's2', doseG: 17.2, yieldG: 37.8, tasteBalance: 'balanced', rating: 7 }),
      makeShot({ id: 's3', doseG: 17.2, yieldG: 37.8, tasteBalance: 'balanced', rating: 7 }),
      makeShot({ id: 's4', doseG: 17.2, yieldG: 37.8, tasteBalance: 'balanced', rating: 7 }),
      makeShot({ id: 's5', doseG: 17.2, yieldG: 46, tasteBalance: 'balanced', basket: 'dual-wall', rating: 7 }),
      makeShot({ id: 's6', doseG: 17.2, yieldG: 43, tasteBalance: 'balanced', tags: ['astringent'], rating: 7 }),
    ];

    const band = getAdaptiveRatioBand(bean, shots);
    assert.equal(band.isProvisional, false);
    assert.equal(band.evidence, 3);
    assert.equal(band.targetRatio, 2.2);
  });

  it('getSweetSpotShot excludes astringent shots in favor of clean balanced pulls at equal rating', () => {
    const bean = makeBean();
    const clean = makeShot({
      id: 'clean-10',
      timestamp: '2026-12-17T09:00:00.000Z',
      tasteBalance: 'balanced',
      tags: [],
      rating: 7,
    });
    const astringentNewer = makeShot({
      id: 'astringent-11',
      timestamp: '2026-12-18T09:00:00.000Z',
      tasteBalance: 'balanced',
      tags: ['astringent'],
      rating: 7,
    });

    const sweet = getSweetSpotShot(bean, [astringentNewer, clean]);
    assert.equal(sweet?.id, 'clean-10');
  });
});

describe('getBestMetricsSummary', () => {
  it('picks highest average rating buckets for ratio, grind, and time', () => {
    const shots = [
      makeShot({ grindSetting: 15.8, doseG: 18, yieldG: 31, totalTimeS: 22, tasteBalance: 'sour', rating: 6 }),
      makeShot({ grindSetting: 15.0, doseG: 18, yieldG: 41, totalTimeS: 37, tasteBalance: 'bitter', rating: 6 }),
      makeShot({ grindSetting: 15.3, doseG: 18, yieldG: 36, totalTimeS: 28, tasteBalance: 'balanced', rating: 9 }),
      makeShot({ grindSetting: 15.3, doseG: 18, yieldG: 36, totalTimeS: 40, tasteBalance: 'balanced', rating: 8 }),
      makeShot({ grindSetting: 15.3, doseG: 18, yieldG: 36, totalTimeS: 26, tasteBalance: 'balanced', rating: 9 }),
    ];

    const summary = getBestMetricsSummary(shots);
    assert.deepEqual(summary.bestRatio, { label: '1:2.0', avgRating: 8.7, count: 3 });
    assert.deepEqual(summary.bestGrind, { label: '15.3', avgRating: 8.7, count: 3 });
    assert.deepEqual(summary.bestTime, { label: '25–30s', avgRating: 9.0, count: 2 });
  });

  it('breaks equal rating ties by higher shot count', () => {
    const shots = [
      makeShot({ grindSetting: 15.1, doseG: 18, yieldG: 38, totalTimeS: 32, rating: 9 }),
      makeShot({ grindSetting: 15.3, doseG: 18, yieldG: 36, totalTimeS: 28, rating: 9 }),
      makeShot({ grindSetting: 15.3, doseG: 18, yieldG: 36, totalTimeS: 29, rating: 9 }),
    ];

    const summary = getBestMetricsSummary(shots);
    assert.equal(summary.bestRatio?.label, '1:2.0');
    assert.equal(summary.bestGrind?.label, '15.3');
    assert.equal(summary.bestTime?.label, '25–30s');
  });

  it('handles empty and zero-dose inputs safely', () => {
    assert.deepEqual(getBestMetricsSummary([]), {
      bestRatio: null,
      bestGrind: null,
      bestTime: null,
    });

    const invalid = [makeShot({ doseG: 0, yieldG: 36, totalTimeS: 0, grindSetting: 15 })];
    const summary = getBestMetricsSummary(invalid);
    assert.equal(summary.bestRatio, null);
    assert.equal(summary.bestGrind?.label, '15.0');
    assert.equal(summary.bestTime, null);
  });
});

describe('axis scale helpers', () => {
  it('frames ratio axis adaptively for both 1:2.0 and 1:2.5 beans', () => {
    const a = computeRatioAxis([1.7, 2.0, 2.3], 2.0);
    assert.deepEqual(a.ticks, [1.7, 2.0, 2.3]);
    assert.ok(a.min < 1.7 && a.max > 2.3);

    const b = computeRatioAxis([2.2, 2.5, 2.8], 2.5);
    assert.deepEqual(b.ticks, [2.2, 2.5, 2.8]);
    assert.ok(b.min < 2.2 && b.max > 2.8);
  });

  it('pads constant grind safely with 3 distinct ticks', () => {
    const axis = computeGrindAxis([15.3, 15.3, 15.3], 0.5);
    assert.equal(axis.ticks.length, 3);
    assert.ok(axis.ticks[0] < 15.3 && axis.ticks[1] === 15.3 && axis.ticks[2] > 15.3);
    assert.ok(axis.max > axis.min);
  });

  it('uses default 20/30/40s time ticks and expands for choked 52s shots', () => {
    const normal = computeTimeAxis([22, 28, 40]);
    assert.deepEqual(normal.ticks, [20, 30, 40]);

    const choked = computeTimeAxis([24, 52]);
    assert.ok(choked.max >= 55);
    assert.ok(choked.ticks[2] >= 50);
  });
});

describe('getRoastRatioProfile & precision helpers', () => {
  it('handles precision helpers cleanly against IEEE-754 drift', () => {
    assert.equal(EPS, 1e-6);
    assert.equal(round1(17.2 - 16.9), 0.3);
    assert.equal(round2(2.3500000000000005), 2.35);
    assert.equal(floorWithEps(18 * 2.5), 45);
    assert.equal(floorWithEps(17 * 2.2), 37);
    assert.equal(floorWithEps(16.9 * 2.35), 39);
    assert.equal(floorWithEps(19 * 2.1), 39);
    // 1.15 * 20 = 22.999999999999996 in IEEE-754 -> floorWithEps gives 23
    assert.equal(floorWithEps(1.15 * 20), 23);
  });

  it('detects Robusta blends while ignoring "0% Robusta"', () => {
    assert.equal(hasRobustaBlend('80% Arabica / 20% Robusta'), true);
    assert.equal(hasRobustaBlend('100% robusta'), true);
    assert.equal(hasRobustaBlend('0% Robusta'), false);
    assert.equal(hasRobustaBlend('0 % robusta / 100% Arabica'), false);
    assert.equal(hasRobustaBlend('100% Arabica'), false);
    assert.equal(hasRobustaBlend(undefined), false);
  });

  it('returns exact baseline profiles for all 5 roast levels', () => {
    const expected: Record<
      RoastLevel,
      {
        safeMin: number;
        safeMax: number;
        maxSafeRatio: number;
        riskRatio: number;
        defaultStepR: number;
        minExtendRatio: number;
      }
    > = {
      dark: { safeMin: 1.8, safeMax: 2.1, maxSafeRatio: 2.15, riskRatio: 2.15, defaultStepR: 0.15, minExtendRatio: 1.95 },
      'medium-dark': { safeMin: 2.0, safeMax: 2.35, maxSafeRatio: 2.35, riskRatio: 2.4, defaultStepR: 0.18, minExtendRatio: 2.05 },
      medium: { safeMin: 2.1, safeMax: 2.45, maxSafeRatio: 2.5, riskRatio: 2.55, defaultStepR: 0.22, minExtendRatio: 2.1 },
      omni: { safeMin: 2.2, safeMax: 2.55, maxSafeRatio: 2.6, riskRatio: 2.65, defaultStepR: 0.22, minExtendRatio: 2.15 },
      light: { safeMin: 2.4, safeMax: 3.0, maxSafeRatio: 3.0, riskRatio: 3.1, defaultStepR: 0.28, minExtendRatio: 2.2 },
    };

    for (const [roastLevel, exp] of Object.entries(expected) as [RoastLevel, typeof expected.dark][]) {
      const p = getRoastRatioProfile(makeBean({ roastLevel, isDecaf: false, blendNote: '100% Arabica' }));
      assert.equal(p.safeMin, exp.safeMin, `${roastLevel}.safeMin`);
      assert.equal(p.safeMax, exp.safeMax, `${roastLevel}.safeMax`);
      assert.equal(p.maxSafeRatio, exp.maxSafeRatio, `${roastLevel}.maxSafeRatio`);
      assert.equal(p.riskRatio, exp.riskRatio, `${roastLevel}.riskRatio`);
      assert.equal(p.defaultStepR, exp.defaultStepR, `${roastLevel}.defaultStepR`);
      assert.equal(p.minExtendRatio, exp.minExtendRatio, `${roastLevel}.minExtendRatio`);
      assert.equal(p.unmilkedMaxSafeRatio, exp.maxSafeRatio, `${roastLevel}.unmilkedMaxSafeRatio`);
    }
  });

  it('applies Robusta, Decaf, Milk modifiers in order with 1.95 floor and safeMin < safeMax invariant', () => {
    // Robusta reduces medium/omni/light by -0.15, leaves dark/medium-dark unchanged, ignores "0% Robusta"
    const medRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'medium', blendNote: '80/20 Robusta' }));
    assert.equal(medRobusta.maxSafeRatio, 2.35);
    assert.equal(medRobusta.safeMax, 2.3);
    assert.equal(medRobusta.riskRatio, 2.4);

    const medZeroRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'medium', blendNote: '100% Arabica, 0% Robusta' }));
    assert.equal(medZeroRobusta.maxSafeRatio, 2.5);
    assert.equal(medZeroRobusta.safeMax, 2.45);

    const darkRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'dark', blendNote: '70/30 Robusta' }));
    assert.equal(darkRobusta.maxSafeRatio, 2.15);

    const medDarkRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'medium-dark', blendNote: '80/20 Robusta' }));
    assert.equal(medDarkRobusta.maxSafeRatio, 2.35);

    const omniRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'omni', blendNote: '90/10 Robusta' }));
    assert.equal(omniRobusta.maxSafeRatio, 2.45);

    const lightRobusta = getRoastRatioProfile(makeBean({ roastLevel: 'light', blendNote: '90/10 Robusta' }));
    assert.equal(lightRobusta.maxSafeRatio, 2.85);

    // Decaf modifier (-0.15)
    const medDarkDecaf = getRoastRatioProfile(makeBean({ roastLevel: 'medium-dark', isDecaf: true, blendNote: '100% Arabica' }));
    assert.equal(medDarkDecaf.maxSafeRatio, 2.2);
    assert.equal(medDarkDecaf.safeMax, 2.2);
    assert.equal(medDarkDecaf.riskRatio, 2.25);

    // Dark + Decaf + Milk hits 1.95 floor cleanly without inverting safeMin/safeMax
    const darkDecafMilk = getRoastRatioProfile(
      makeBean({ roastLevel: 'dark', isDecaf: true, blendNote: '70/30 Robusta' }),
      { withMilk: true },
    );
    assert.equal(darkDecafMilk.maxSafeRatio, 2.0);
    assert.equal(darkDecafMilk.safeMax, 1.95);
    assert.equal(darkDecafMilk.riskRatio, 2.0);
    assert.equal(darkDecafMilk.unmilkedMaxSafeRatio, 2.0);
    assert.ok(darkDecafMilk.safeMin < darkDecafMilk.safeMax);
    assert.ok(darkDecafMilk.safeMax - darkDecafMilk.safeMin >= 0.25 - EPS);

    // Milk on light caps maxSafeRatio/safeMax at 2.10, preserves unmilkedMaxSafeRatio, clamps safeMin <= 1.85
    const lightMilk = getRoastRatioProfile(makeBean({ roastLevel: 'light', blendNote: '100% Arabica' }), { withMilk: true });
    assert.equal(lightMilk.maxSafeRatio, 2.1);
    assert.equal(lightMilk.safeMax, 2.1);
    assert.equal(lightMilk.unmilkedMaxSafeRatio, 3.0);
    assert.equal(lightMilk.safeMin, 1.85);
    assert.ok(lightMilk.minExtendRatio <= lightMilk.maxSafeRatio);

    // Sweep all 40 combinations
    const roasts: RoastLevel[] = ['dark', 'medium-dark', 'medium', 'omni', 'light'];
    for (const roastLevel of roasts) {
      for (const isDecaf of [false, true]) {
        for (const blendNote of ['100% Arabica', '80/20 Robusta']) {
          for (const withMilk of [false, true]) {
            const p = getRoastRatioProfile(makeBean({ roastLevel, isDecaf, blendNote }), { withMilk });
            assert.ok(p.maxSafeRatio >= 1.95 - EPS);
            assert.ok(p.safeMin < p.safeMax - EPS);
            assert.ok(p.safeMax <= p.maxSafeRatio + EPS);
            assert.ok(p.maxSafeRatio <= p.riskRatio + EPS);
            assert.ok(p.minExtendRatio <= p.maxSafeRatio + EPS);
            assert.ok(p.safeMax - p.safeMin >= 0.15 - EPS);
          }
        }
      }
    }
  });
});

describe('getShotRoastAgeDays', () => {
  it('computes exact UTC calendar day differences across day boundaries', () => {
    const bean = makeBean({ dateType: 'roast', roastOrMhdDate: '2026-12-01' });
    assert.equal(getShotRoastAgeDays(bean, '2026-12-01T00:00:00.000Z'), 0);
    assert.equal(getShotRoastAgeDays(bean, '2026-12-01T23:59:59.999Z'), 0);
    assert.equal(getShotRoastAgeDays(bean, '2026-12-02T00:00:00.000Z'), 1);
    assert.equal(getShotRoastAgeDays(bean, '2026-12-07T23:59:59.999Z'), 6);
    assert.equal(getShotRoastAgeDays(bean, '2026-12-08T00:00:00.000Z'), 7);
    // Non-UTC timezone offset resolving to next UTC day
    assert.equal(getShotRoastAgeDays(bean, '2026-12-07T23:30:00-02:00'), 7); // 2026-12-08T01:30Z
    // Non-UTC timezone offset resolving to previous UTC day
    assert.equal(getShotRoastAgeDays(bean, '2026-12-08T00:30:00+02:00'), 6); // 2026-12-07T22:30Z
  });

  it('returns null for mhd dates, missing bean, future dates, or invalid dates', () => {
    const mhdBean = makeBean({ dateType: 'mhd', roastOrMhdDate: '2026-12-01' });
    assert.equal(getShotRoastAgeDays(mhdBean, '2026-12-05T10:00:00.000Z'), null);
    assert.equal(getShotRoastAgeDays(undefined, '2026-12-05T10:00:00.000Z'), null);

    const roastBean = makeBean({ dateType: 'roast', roastOrMhdDate: '2026-12-10' });
    assert.equal(getShotRoastAgeDays(roastBean, '2026-12-09T23:59:59.999Z'), null);

    const badDate1 = makeBean({ dateType: 'roast', roastOrMhdDate: '2026-02-30' });
    assert.equal(getShotRoastAgeDays(badDate1, '2026-03-05T10:00:00.000Z'), null);

    const badDate2 = makeBean({ dateType: 'roast', roastOrMhdDate: '01-12-2026' });
    assert.equal(getShotRoastAgeDays(badDate2, '2026-12-05T10:00:00.000Z'), null);

    const emptyDate = makeBean({ dateType: 'roast', roastOrMhdDate: '' });
    assert.equal(getShotRoastAgeDays(emptyDate, '2026-12-05T10:00:00.000Z'), null);

    assert.equal(getShotRoastAgeDays(roastBean, 'not-a-timestamp'), null);
  });
});

describe('forFriend caffeine exclusion', () => {
  it('excludes forFriend shots from computeCaffeineSnapshot and compute16WeekHeatmap', () => {
    const bean = makeBean({ roastLevel: 'medium', isDecaf: false, blendNote: '100% Arabica' });
    const nowMs = new Date('2026-12-14T11:00:00.000Z').getTime();
    const personalShot = makeShot({
      id: 'personal-1',
      timestamp: '2026-12-14T09:00:00.000Z',
      doseG: 18,
    });
    const friendShot = makeShot({
      id: 'friend-1',
      timestamp: '2026-12-14T10:30:00.000Z',
      doseG: 18,
      forFriend: true,
    });

    const personalOnly = computeCaffeineSnapshot([personalShot], [bean], nowMs);
    const withFriend = computeCaffeineSnapshot([personalShot, friendShot], [bean], nowMs);
    assert.equal(withFriend.currentMg, personalOnly.currentMg);
    assert.equal(withFriend.todayTotalMg, personalOnly.todayTotalMg);
    assert.equal(withFriend.todayShotsCount, 1);

    const friendOnly = computeCaffeineSnapshot([friendShot], [bean], nowMs);
    assert.equal(friendOnly.currentMg, 0);
    assert.equal(friendOnly.todayTotalMg, 0);
    assert.equal(friendOnly.todayShotsCount, 0);
    assert.equal(friendOnly.status, 'clear');

    const heatmap = compute16WeekHeatmap([personalShot, friendShot], [bean], nowMs);
    const heatmapPersonalOnly = compute16WeekHeatmap([personalShot], [bean], nowMs);
    assert.equal(heatmap.todayMg, heatmapPersonalOnly.todayMg);
    assert.equal(heatmap.peakDayMg, heatmapPersonalOnly.peakDayMg);
  });
});
