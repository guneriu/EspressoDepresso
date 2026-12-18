import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getDialInAdvice } from '../src/utils/dialInCoach.ts';
import type { Bean, EquipmentSetup, Shot } from '../src/types.ts';

const EQUIPMENT_BAMBINO_DF54: EquipmentSetup = {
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

const BEAN_BLACKCAP: Bean = {
  id: 'bean-blackcap',
  name: 'Blackcap Espresso',
  roaster: 'Blackcap',
  roastLevel: 'medium-dark',
  isDecaf: false,
  blendNote: '80% Arabica / 20% Robusta',
  flavorNotes: 'Chocolate, hazelnut',
  bagWeightG: 500,
  remainingG: 400,
  dateType: 'roast',
  roastOrMhdDate: '2026-12-01',
  mhdShelfLifeMonths: 12,
  archived: false,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const BEAN_ANDRASCHKO: Bean = {
  id: 'bean-andraschko',
  name: 'Andraschko Bar Italia',
  roaster: 'Andraschko',
  roastLevel: 'dark',
  isDecaf: false,
  blendNote: '70% Arabica / 30% Robusta',
  flavorNotes: 'Dark chocolate, spice',
  bagWeightG: 500,
  remainingG: 350,
  dateType: 'roast',
  roastOrMhdDate: '2026-11-25',
  mhdShelfLifeMonths: 12,
  archived: false,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const BEAN_LIGHT: Bean = {
  id: 'bean-light',
  name: 'Ethiopia Guji',
  roaster: 'Nordic Roaster',
  roastLevel: 'light',
  isDecaf: false,
  blendNote: '100% Arabica',
  flavorNotes: 'Bergamot, peach',
  bagWeightG: 250,
  remainingG: 200,
  dateType: 'roast',
  roastOrMhdDate: '2026-12-01',
  mhdShelfLifeMonths: 12,
  archived: false,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const BEAN_MEDIUM: Bean = {
  id: 'bean-medium',
  name: 'Colombia Huila',
  roaster: 'Local Roaster',
  roastLevel: 'medium',
  isDecaf: false,
  blendNote: '100% Arabica',
  flavorNotes: 'Caramel, plum',
  bagWeightG: 250,
  remainingG: 200,
  dateType: 'roast',
  roastOrMhdDate: '2026-12-01',
  mhdShelfLifeMonths: 12,
  archived: false,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const BEAN_MEDIUM_ROBUSTA: Bean = {
  id: 'bean-medium-robusta',
  name: 'Classic Crema',
  roaster: 'Roaster',
  roastLevel: 'medium',
  isDecaf: false,
  blendNote: '80% Arabica / 20% Robusta',
  flavorNotes: 'Cocoa, nutty',
  bagWeightG: 500,
  remainingG: 400,
  dateType: 'roast',
  roastOrMhdDate: '2026-12-01',
  mhdShelfLifeMonths: 12,
  archived: false,
  createdAt: '2026-12-01T10:00:00.000Z',
};

let shotSeq = 1;
function makeShot(overrides: Partial<Shot> = {}): Shot {
  const idx = shotSeq++;
  return {
    id: `shot-${idx}`,
    beanId: BEAN_BLACKCAP.id,
    timestamp: new Date(Date.UTC(2026, 11, 10, 8, idx, 0)).toISOString(),
    machineId: EQUIPMENT_BAMBINO_DF54.machine.id,
    grinderId: EQUIPMENT_BAMBINO_DF54.grinder.id,
    grindSetting: 25,
    doseG: 18,
    yieldG: 36,
    basket: '2-cup',
    pullMode: 'manual',
    preInfusionS: 4,
    firstDripS: 0,
    totalTimeS: 25,
    tasteBalance: 'balanced',
    tags: [],
    rating: 7,
    notes: '',
    ...overrides,
  };
}

describe('dialInCoach', () => {
  it('smoke: returns good severity for balanced 9/10 shot without defect tags in tr and en', () => {
    const shot = makeShot({ tasteBalance: 'balanced', rating: 9, tags: [] });
    const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
    const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);

    assert.equal(tr.severity, 'good');
    assert.equal(en.severity, 'good');
    assert.ok(tr.headline.length > 0 && tr.suggestion.length > 0);
    assert.ok(en.headline.length > 0 && en.suggestion.length > 0);
  });

  // Reference fixtures kept ready for upcoming regression suites
  it('exposes bean fixtures cleanly', () => {
    assert.equal(BEAN_ANDRASCHKO.roastLevel, 'dark');
    assert.equal(BEAN_LIGHT.roastLevel, 'light');
    assert.equal(BEAN_MEDIUM.roastLevel, 'medium');
    assert.equal(BEAN_MEDIUM_ROBUSTA.roastLevel, 'medium');
  });

  describe('Step 2: Pre-infusion boundary guards', () => {
    it('omits PI drop clause for balanced + astringent when PI is at floor (4s) or below floor (2s)', () => {
      for (const pi of [4, 2]) {
        const shot = makeShot({
          tasteBalance: 'balanced',
          tags: ['astringent'],
          preInfusionS: pi,
          totalTimeS: 25,
          yieldG: 40,
        });
        const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.doesNotMatch(tr.suggestion, /ön demleme|4 sn/i);
        assert.doesNotMatch(en.suggestion, /pre-infusion|4 s\b/i);
      }
    });

    it('recommends dropping PI to 5s for balanced + astringent when PI is 7s', () => {
      const shot = makeShot({
        tasteBalance: 'balanced',
        tags: ['astringent'],
        preInfusionS: 7,
        totalTimeS: 28,
        yieldG: 40,
      });
      const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /ön demlemeyi 5 sn/i);
      assert.match(en.suggestion, /pre-infusion to 5 s/i);
    });

    it('omits PI drop clause for dark bitter when PI is at floor (3s) or below floor (2s)', () => {
      for (const pi of [3, 2]) {
        const shot = makeShot({
          tasteBalance: 'bitter',
          preInfusionS: pi,
          totalTimeS: 25,
          yieldG: 38,
        });
        const tr = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.doesNotMatch(tr.suggestion, /ön demleme|3 sn/i);
        assert.doesNotMatch(en.suggestion, /pre-infusion|3 s\b/i);
      }
    });

    it('omits PI extend clause when PI is already at maxPi (10s) for gushed, fast&sour, and light+fixedTemp sour', () => {
      const gushed = makeShot({
        tasteBalance: 'sour',
        tags: ['gushed'],
        preInfusionS: 10,
        totalTimeS: 18,
      });
      const fastSour = makeShot({
        tasteBalance: 'sour',
        preInfusionS: 10,
        totalTimeS: 25, // target = 10 + 20 = 30 -> timeError = -5 <= -3
      });
      const lightSour = makeShot({
        beanId: BEAN_LIGHT.id,
        tasteBalance: 'sour',
        preInfusionS: 10,
        totalTimeS: 33, // target = 10 + 23 = 33 -> timeError = 0
      });

      for (const [shot, bean] of [
        [gushed, BEAN_BLACKCAP],
        [fastSour, BEAN_BLACKCAP],
        [lightSour, BEAN_LIGHT],
      ] as const) {
        const tr = getDialInAdvice(shot, bean, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(shot, bean, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.doesNotMatch(tr.suggestion, /ön demleme|10 sn/i);
        assert.doesNotMatch(en.suggestion, /pre-infusion|10 s\b/i);
      }
    });
  });

  describe('Step 3: History-aware yield bracketing & roast-aware stepping', () => {
    it('Blackcap Shot #5: bisects 42.3g astringent between 36g sour floor and 42.3g -> 39g without 4s PI drop', () => {
      const priorSour = makeShot({
        id: 'bc-4',
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'sour',
        tags: [],
        rating: 6,
      });
      const priorBalanced = makeShot({
        id: 'bc-3',
        timestamp: '2026-12-10T09:05:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 38.1,
        preInfusionS: 4,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: [],
        rating: 8,
      });
      const shot5 = makeShot({
        id: 'bc-5',
        timestamp: '2026-12-10T09:10:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 42.3,
        preInfusionS: 4,
        totalTimeS: 26,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 7,
      });

      const history = [priorSour, priorBalanced];
      const tr = getDialInAdvice(shot5, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(shot5, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);

      for (const res of [tr, en]) {
        assert.equal(res.severity, 'adjust');
        assert.match(res.suggestion, /\b39 g\b/);
        assert.doesNotMatch(res.suggestion, /\b32 g\b/);
        assert.match(res.suggestion, /\b36 g\b/);
        assert.match(res.suggestion, /\b38\.1 g\b/);
      }
      assert.doesNotMatch(tr.suggestion, /ön demleme|4 sn/i);
      assert.doesNotMatch(en.suggestion, /pre-infusion|4 s\b/i);
    });

    it('Blackcap Shot #4 vs Light roast: gentler 39g yield push on medium-dark Robusta, 41g on light', () => {
      const darkSour = makeShot({
        beanId: BEAN_BLACKCAP.id,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'sour',
      });
      const trDark = getDialInAdvice(darkSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enDark = getDialInAdvice(darkSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trDark.suggestion, /\b39 g\b/);
      assert.doesNotMatch(trDark.suggestion, /\b41 g\b/);
      assert.match(enDark.suggestion, /\b39 g\b/);
      assert.doesNotMatch(enDark.suggestion, /\b41 g\b/);

      const lightSour = makeShot({
        beanId: BEAN_LIGHT.id,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
      });
      const trLight = getDialInAdvice(lightSour, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enLight = getDialInAdvice(lightSour, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trLight.suggestion, /\b41 g\b/);
      assert.match(enLight.suggestion, /\b41 g\b/);
    });

    it('reverse bracket: 36g sour after prior 40g bitter bisects to 38g and never >= 40g', () => {
      const priorBitter = makeShot({
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 40,
        totalTimeS: 26,
        tasteBalance: 'bitter',
      });
      const currentSour = makeShot({
        timestamp: '2026-12-10T08:10:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        totalTimeS: 24,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(currentSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', [priorBitter]);
      const en = getDialInAdvice(currentSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', [priorBitter]);
      assert.match(tr.suggestion, /\b38 g\b/);
      assert.doesNotMatch(tr.suggestion, /4[0-9] g’a/);
      assert.match(en.suggestion, /\b38 g\b/);
      assert.doesNotMatch(en.suggestion, /to 4[0-9] g\b/);
    });

    it('dark roast bitter (42.3g) with prior 36g sour bisects to 39g with dynamic ratio (1:2.2)', () => {
      const priorSour = makeShot({
        beanId: BEAN_ANDRASCHKO.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        totalTimeS: 24,
        tasteBalance: 'sour',
      });
      const currentBitter = makeShot({
        beanId: BEAN_ANDRASCHKO.id,
        timestamp: '2026-12-10T08:10:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 42.3,
        totalTimeS: 27,
        tasteBalance: 'bitter',
      });

      const tr = getDialInAdvice(currentBitter, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', [priorSour]);
      const en = getDialInAdvice(currentBitter, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', [priorSour]);
      for (const res of [tr, en]) {
        assert.match(res.suggestion, /\b39 g\b/);
        assert.match(res.suggestion, /1:2\.2/);
        assert.doesNotMatch(res.suggestion, /\b32 g\b|1:1\.8/);
      }
    });

    it('dark roast bitter (46g) with no prior sour steps down gradually to 41g (1:2.3)', () => {
      const shot = makeShot({
        beanId: BEAN_ANDRASCHKO.id,
        doseG: 18,
        yieldG: 46,
        totalTimeS: 29,
        tasteBalance: 'bitter',
      });

      const tr = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', []);
      for (const res of [tr, en]) {
        assert.match(res.suggestion, /\b41 g\b/);
        assert.match(res.suggestion, /1:2\.3/);
        assert.doesNotMatch(res.suggestion, /\b32 g\b|1:1\.8/);
      }
    });

    it('balanced + astringent (42.3g) with no prior sour uses gentle trim to 39g', () => {
      const shot = makeShot({
        doseG: 18,
        yieldG: 42.3,
        totalTimeS: 26,
        tasteBalance: 'balanced',
        tags: ['astringent'],
      });

      const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /\b39 g\b/);
      assert.doesNotMatch(tr.suggestion, /\b32 g\b/);
      assert.match(en.suggestion, /\b39 g\b/);
      assert.doesNotMatch(en.suggestion, /\b32 g\b/);
    });

    it('narrow bracket (< 2g gap) diagnoses micro-channeling and puck prep instead of 0.5g yield tweak', () => {
      const priorSour = makeShot({
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        totalTimeS: 24,
        tasteBalance: 'sour',
      });
      const currentAstringent = makeShot({
        timestamp: '2026-12-10T08:10:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 37,
        totalTimeS: 24,
        tasteBalance: 'balanced',
        tags: ['astringent'],
      });

      const tr = getDialInAdvice(currentAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', [priorSour]);
      const en = getDialInAdvice(currentAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', [priorSour]);
      assert.match(tr.suggestion, /WDT|puck/i);
      assert.match(en.suggestion, /WDT|puck/i);
      assert.doesNotMatch(tr.suggestion, /\b36\.5 g\b|\b37 g’a\b/);
      assert.doesNotMatch(en.suggestion, /\b36\.5 g\b/);
    });

    it('sour shot already above max target ratio (18g -> 48g, medium) omits yield push and advises finer grind', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 48,
        totalTimeS: 33, // target = 4 + 22 * 1.333 = 33.3
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(tr.suggestion, /\b4[567] g\b|uzat/i);
      assert.match(en.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(en.suggestion, /\b4[567] g\b|pull longer/i);
    });

    it('light + fixedTemp sour at max ratio (18g -> 49g) and max PI (10s) falls back to grinding finer', () => {
      const shot = makeShot({
        beanId: BEAN_LIGHT.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 49,
        preInfusionS: 10,
        totalTimeS: 41, // target = 10 + 23 * 1.36 = 41.3
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /24\.5 \(-0\.5\)/);
      assert.match(en.suggestion, /24\.5 \(-0\.5\)/);
    });

    it('ignores older sour shot superseded by a newer clean balanced pull at <= that yield', () => {
      const oldSour = makeShot({
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 38,
        totalTimeS: 25,
        tasteBalance: 'sour',
      });
      const newerBalanced = makeShot({
        timestamp: '2026-12-10T08:10:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 38,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: [],
        rating: 9,
      });
      const currentAstringent = makeShot({
        timestamp: '2026-12-10T08:20:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 42,
        totalTimeS: 26,
        tasteBalance: 'balanced',
        tags: ['astringent'],
      });

      const history = [oldSour, newerBalanced];
      const tr = getDialInAdvice(currentAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(currentAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);
      assert.match(tr.suggestion, /\b39 g\b/);
      assert.doesNotMatch(tr.suggestion, /38 g ekşi/i);
      assert.match(en.suggestion, /\b39 g\b/);
      assert.doesNotMatch(en.suggestion, /38 g sour/i);
    });

    it('medium-roast Robusta bitter enters dark/Robusta block cleanly', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM_ROBUSTA.id,
        doseG: 18,
        yieldG: 42,
        preInfusionS: 5,
        totalTimeS: 26,
        tasteBalance: 'bitter',
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM_ROBUSTA, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM_ROBUSTA, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /ön demlemeyi 4 sn/i);
      assert.match(en.suggestion, /pre-infusion to 4 s/i);
    });

    it('moderately fast bitter on medium bean (timeError = -5) does NOT advise coarsening', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 42,
        preInfusionS: 4,
        totalTimeS: 24, // target = 4 + 22 * (42/36) = 29.67 -> timeError = -5.67
        tasteBalance: 'bitter',
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.doesNotMatch(tr.suggestion, /25\.5|\+0\.5/);
      assert.doesNotMatch(en.suggestion, /25\.5|\+0\.5|coarsen/i);
    });
  });

  describe('Step 4: Fast+bitter guard & normalized Tier A/B grind bisection', () => {
    it('Andraschko Dec 8 fast+bitter shot never advises grinding finer or extending PI to 9s', () => {
      const shot = makeShot({
        beanId: BEAN_ANDRASCHKO.id,
        grindSetting: 31,
        doseG: 16.7,
        yieldG: 39.4,
        preInfusionS: 7,
        firstDripS: 7,
        totalTimeS: 22, // target = 7 + 20 * (39.4 / 33.4) = 30.59 -> timeError = -8.59 <= -8
        tasteBalance: 'bitter',
        tags: ['astringent'],
        rating: 4,
      });

      const tr = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', []);

      for (const res of [tr, en]) {
        assert.equal(res.severity, 'warning');
        assert.doesNotMatch(res.suggestion, /29\.5|30\.0|30\.5|9 sn|9 s\b/i);
        assert.match(res.suggestion, /WDT/i);
        assert.match(res.suggestion, /\b34 g\b/);
      }
    });

    it('fast+sour (22s, sour, timeError <= -8) still hits Step 6 Gushed and advises grinding finer', () => {
      const shot = makeShot({
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 28,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        firstDripS: 5,
        totalTimeS: 15, // target = 4 + 20 = 24 -> timeError = -9 <= -8
        tasteBalance: 'sour',
        tags: [],
      });

      const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);

      assert.equal(tr.severity, 'warning');
      assert.equal(en.severity, 'warning');
      assert.match(tr.suggestion, /inceltin/i);
      assert.match(en.suggestion, /Grind finer/i);
    });

    it('mixed-yield Tier A/B bisection normalizes per-shot timeError (46g/30s vs 36g/16s)', () => {
      // BEAN_BLACKCAP (targetPressMid = 20):
      // prior: 18g -> 46g, PI 4s, 30s -> target = 4 + 20 * (46/36) = 29.56s -> err = +0.44s (NOT slow > +2)
      // current: 18g -> 36g, PI 4s, 16s -> target = 24s -> err = -8s
      const prior46g = makeShot({
        id: 'prior-46g',
        timestamp: '2026-12-10T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 18,
        yieldG: 46,
        preInfusionS: 4,
        firstDripS: 5,
        totalTimeS: 30,
        tasteBalance: 'balanced',
      });
      const current36g = makeShot({
        id: 'current-36g',
        timestamp: '2026-12-10T08:10:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 27.5,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        firstDripS: 5,
        totalTimeS: 16,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(current36g, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', [prior46g]);
      const en = getDialInAdvice(current36g, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', [prior46g]);

      for (const res of [tr, en]) {
        assert.match(res.suggestion, /26\.5/);
        assert.doesNotMatch(res.suggestion, /27\.0/);
      }
    });
  });

  describe('Step 5: Ratio-band alignment, cross-grind sour floor & proven-ratio astringency guard', () => {
    const buildFlyingRoastersHistory = () => [
      makeShot({
        id: 'fr-1',
        timestamp: '2026-12-12T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 27.0,
        doseG: 17.2,
        yieldG: 37.8,
        preInfusionS: 5,
        firstDripS: 8,
        totalTimeS: 25,
        tasteBalance: 'sour',
        rating: 6,
      }),
      makeShot({
        id: 'fr-2',
        timestamp: '2026-12-12T09:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 17.2,
        yieldG: 46.4,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 30,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-3',
        timestamp: '2026-12-13T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 17.2,
        yieldG: 36.1,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 28,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-4',
        timestamp: '2026-12-13T09:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 17.2,
        yieldG: 34.4,
        preInfusionS: 5,
        firstDripS: 8,
        totalTimeS: 25,
        tasteBalance: 'sour',
        rating: 6,
      }),
      makeShot({
        id: 'fr-5',
        timestamp: '2026-12-14T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 17.2,
        yieldG: 39.6,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 27,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-6',
        timestamp: '2026-12-14T09:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.5,
        doseG: 17.2,
        yieldG: 34.4,
        preInfusionS: 5,
        firstDripS: 8,
        totalTimeS: 27,
        tasteBalance: 'sour',
        rating: 6,
      }),
      makeShot({
        id: 'fr-7',
        timestamp: '2026-12-15T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 39.6,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 29,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-8',
        timestamp: '2026-12-16T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 37.8,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 26,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-9',
        timestamp: '2026-12-17T08:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 37.8,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 27,
        tasteBalance: 'balanced',
        rating: 7,
      }),
      makeShot({
        id: 'fr-10',
        timestamp: '2026-12-17T09:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 37.8,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 24,
        tasteBalance: 'balanced',
        rating: 7,
      }),
    ];

    it('Flying Roasters #11 regression: keeps proven 1:2.2 ratio & advises WDT/tamp instead of 34 g (1:2.0)', () => {
      const history = buildFlyingRoastersHistory();
      const shot11 = makeShot({
        id: 'fr-11',
        timestamp: '2026-12-18T09:11:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 37.5,
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 24,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 7,
      });

      const tr = getDialInAdvice(shot11, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(shot11, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);

      assert.equal(tr.severity, 'adjust');
      assert.equal(en.severity, 'adjust');
      assert.doesNotMatch(tr.suggestion, /34 g|1:2\.0|4 sn/);
      assert.doesNotMatch(en.suggestion, /34 g|1:2\.0|4 s/);
      assert.match(tr.suggestion, /1:2\.2/);
      assert.match(tr.suggestion, /WDT/i);
      assert.match(en.suggestion, /1:2\.2/);
      assert.match(en.suggestion, /WDT/i);
    });

    it('astringent above proven sweet spot (1:2.5 on 1:2.2 bean) bisects against cross-grind 1:2.0 sour floor cleanly', () => {
      const history = buildFlyingRoastersHistory();
      const longAstringent = makeShot({
        id: 'fr-12-long',
        timestamp: '2026-12-18T10:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 43.0, // 1:2.5
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 30,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 7,
      });

      const tr = getDialInAdvice(longAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(longAstringent, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);

      // Midpoint between projected 34.4g (1:2.0) and 43.0g -> 39g (1:2.3), citing 1:2.0 sour floor (never synthetic 34.4 g)
      assert.match(tr.suggestion, /39 g/);
      assert.match(tr.suggestion, /1:2\.0 ekşi alt sınırı/);
      assert.doesNotMatch(tr.suggestion, /34\.4 g/);
      assert.match(en.suggestion, /39 g/);
      assert.match(en.suggestion, /1:2\.0 sour floor/);
      assert.doesNotMatch(en.suggestion, /34\.4 g/);
    });

    it('Step 9 dark bitter at band floor never advises coarsening when already running fast (timeError <= -3)', () => {
      const history = buildFlyingRoastersHistory().map((s) => ({ ...s, preInfusionS: 3 }));
      // targetTotalMid = 3 + 20 * (35.5 / 34.4) ~= 23.6s -> 19s gives timeError = -4.6s (<= -3)
      const fastBitterAtFloor = makeShot({
        id: 'fr-fast-bitter',
        timestamp: '2026-12-18T10:30:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 35.5, // ~2.06 -> at coachBand.minRatio floor
        preInfusionS: 3, // already at dark PI floor (3s)
        firstDripS: 5,
        totalTimeS: 19,
        tasteBalance: 'bitter',
        rating: 5,
      });

      const tr = getDialInAdvice(fastBitterAtFloor, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(fastBitterAtFloor, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);

      assert.doesNotMatch(tr.suggestion, /26\.5|kalınlaştırın/i);
      assert.match(tr.suggestion, /WDT/i);
      assert.doesNotMatch(en.suggestion, /26\.5|Coarsen to/i);
      assert.match(en.suggestion, /WDT/i);
    });

    it('Step 5 suppresses hardcoded 1:1.8 milk/turbo hint when bean sweet-spot minRatio > 1.85', () => {
      const history = buildFlyingRoastersHistory();
      const fastSweet = makeShot({
        id: 'fr-sweet',
        timestamp: '2026-12-18T11:00:00.000Z',
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 26.0,
        doseG: 17.2,
        yieldG: 37.8, // 1:2.2
        preInfusionS: 5,
        firstDripS: 8,
        totalTimeS: 20, // fast turbo-style balanced pull
        tasteBalance: 'balanced',
        tags: ['with-milk'],
        rating: 8,
      });

      const tr = getDialInAdvice(fastSweet, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', history);
      const en = getDialInAdvice(fastSweet, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', history);

      assert.equal(tr.severity, 'good');
      assert.equal(en.severity, 'good');
      assert.doesNotMatch(tr.suggestion, /1:1\.8/);
      assert.doesNotMatch(en.suggestion, /1:1\.8/);
    });
  });
});
