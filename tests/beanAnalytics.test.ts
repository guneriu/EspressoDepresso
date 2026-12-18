import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGrindAxis,
  computeRatioAxis,
  computeTimeAxis,
  getAdaptiveRatioBand,
  getBestMetricsSummary,
  getSweetSpotShot,
} from '../src/utils/coffeeMath.ts';
import type { Bean, Shot } from '../src/types.ts';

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
