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

    it('sequences PI drop to 5s as next-shot fallback for balanced + astringent when PI is 7s', () => {
      const shot = makeShot({
        tasteBalance: 'balanced',
        tags: ['astringent'],
        preInfusionS: 7,
        totalTimeS: 28,
        yieldG: 40,
      });
      const tr = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /sonraki.*ön demlemeyi 5 sn/i);
      assert.match(en.suggestion, /then drop pre-infusion to 5 s/i);
      assert.doesNotMatch(tr.suggestion, /ve ön demlemeyi/i);
      assert.doesNotMatch(en.suggestion, /and drop pre-infusion/i);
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

    it('sour shot already above max target ratio (18g -> 48g, medium) disambiguates cap, pulls back to 44g, and offers finer grind', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 48,
        preInfusionS: 4,
        totalTimeS: 33, // target = 4 + 22 * 1.333 = 33.3
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.suggestion, /ekşi|limonumsu/i);
      assert.match(tr.suggestion, /buruk|kuru/i);
      assert.match(tr.suggestion, /\b44 g\b/);
      assert.match(tr.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(tr.suggestion, /\b4[5679] g\b|\b5[0-9] g\b|uzat/i);
      assert.match(en.suggestion, /lemony sour/i);
      assert.match(en.suggestion, /astringent|dry/i);
      assert.match(en.suggestion, /\b44 g\b/);
      assert.match(en.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(en.suggestion, /\b4[5679] g\b|\b5[0-9] g\b|pull longer/i);
    });

    it('light + fixedTemp sour at 18g -> 49g (1:2.72) extends safely to 54g; at 18g -> 55g (1:3.06) triggers cap guard', () => {
      const safeLight = makeShot({
        beanId: BEAN_LIGHT.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 49,
        preInfusionS: 10,
        totalTimeS: 41, // target = 10 + 23 * 1.36 = 41.3
        tasteBalance: 'sour',
      });

      const trSafe = getDialInAdvice(safeLight, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enSafe = getDialInAdvice(safeLight, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trSafe.suggestion, /\b54 g\b/);
      assert.match(enSafe.suggestion, /\b54 g\b/);
      assert.doesNotMatch(trSafe.suggestion, /ön demleme/i);
      assert.doesNotMatch(enSafe.suggestion, /pre-infusion/i);

      const overCapLight = makeShot({
        beanId: BEAN_LIGHT.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 55, // 1:3.06 > 3.00 light cap
        preInfusionS: 10,
        totalTimeS: 42, // target = 10 + 23 * 1.4 = 42.2
        tasteBalance: 'sour',
      });

      const trCap = getDialInAdvice(overCapLight, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enCap = getDialInAdvice(overCapLight, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trCap.suggestion, /1:3\.06/);
      assert.match(trCap.suggestion, /1:3\.00/);
      assert.match(trCap.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(trCap.suggestion, /5[6-9] g|6[0-9] g|uzat/i);
      assert.match(enCap.suggestion, /1:3\.06/);
      assert.match(enCap.suggestion, /1:3\.00/);
      assert.match(enCap.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(enCap.suggestion, /5[6-9] g|6[0-9] g|pull longer/i);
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

    it('medium-roast Robusta bitter enters dark/Robusta block cleanly with sequenced next-shot PI', () => {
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
      assert.match(tr.suggestion, /sonraki.*ön demlemeyi 4 sn/i);
      assert.match(en.suggestion, /then drop pre-infusion to 4 s/i);
      assert.doesNotMatch(tr.suggestion, /ve ön demlemeyi/i);
      assert.doesNotMatch(en.suggestion, /and drop pre-infusion/i);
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

  describe('Step 6: Roast-aware yield ceiling, over-extraction guard & smart context', () => {
    const BEAN_APAS: Bean = {
      id: 'bean-apas',
      name: 'Apas Espresso',
      roaster: 'Roaster',
      roastLevel: 'medium-dark',
      isDecaf: false,
      blendNote: '100% Arabica',
      flavorNotes: 'Dark chocolate, nuts',
      bagWeightG: 250,
      remainingG: 180,
      dateType: 'roast',
      roastOrMhdDate: '2026-12-01',
      mhdShelfLifeMonths: 12,
      archived: false,
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    const BEAN_DECAF: Bean = {
      id: 'bean-decaf',
      name: 'Colombia Decaf',
      roaster: 'Roaster',
      roastLevel: 'medium-dark',
      isDecaf: true,
      blendNote: '100% Arabica',
      flavorNotes: 'Cocoa, caramel',
      bagWeightG: 250,
      remainingG: 200,
      dateType: 'roast',
      roastOrMhdDate: '2026-12-01',
      mhdShelfLifeMonths: 12,
      archived: false,
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    const BEAN_OMNI: Bean = {
      id: 'bean-omni',
      name: 'Kenya Omni',
      roaster: 'Roaster',
      roastLevel: 'omni',
      isDecaf: false,
      blendNote: '100% Arabica',
      flavorNotes: 'Currant, citrus',
      bagWeightG: 250,
      remainingG: 200,
      dateType: 'roast',
      roastOrMhdDate: '2026-12-01',
      mhdShelfLifeMonths: 12,
      archived: false,
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    it('Acceptance 1 (Safe Extension — Medium): 17.2g -> 35g (1:2.03), PI 4s, 28s, sour extends to 39g single-lever', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 35,
        preInfusionS: 4,
        totalTimeS: 28,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);

      assert.equal(tr.severity, 'adjust');
      assert.equal(en.severity, 'adjust');
      assert.match(tr.suggestion, /\b39 g\b/);
      assert.match(en.suggestion, /\b39 g\b/);
      assert.doesNotMatch(tr.suggestion, /24\.5|-0\.5|incelt/i);
      assert.doesNotMatch(en.suggestion, /24\.5|-0\.5|grind finer/i);
    });

    it('Acceptance 2 (Cap Guard — Apas Medium-Dark): 16.9g -> 42g (1:2.49), PI 4s, 29s, sour warns & disambiguates', () => {
      const shot = makeShot({
        beanId: BEAN_APAS.id,
        grindSetting: 25,
        doseG: 16.9,
        yieldG: 42,
        preInfusionS: 4,
        totalTimeS: 29,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'en', []);

      assert.equal(tr.severity, 'warning');
      assert.equal(en.severity, 'warning');
      for (const res of [tr, en]) {
        assert.match(res.suggestion, /1:2\.49/);
        assert.match(res.suggestion, /1:2\.35/);
        assert.match(res.suggestion, /\b39 g\b/);
        assert.match(res.suggestion, /24\.5 \(-0\.5\)/);
      }
      assert.match(tr.suggestion, /limonumsu/i);
      assert.match(tr.suggestion, /kuru\/buruk|çay gibi/i);
      assert.doesNotMatch(tr.suggestion, /4[3-9] g|uzat/i);
      assert.match(en.suggestion, /lemony sour/i);
      assert.match(en.suggestion, /dry\/tea-like astringent/i);
      assert.doesNotMatch(en.suggestion, /4[3-9] g|pull longer/i);
    });

    it('Acceptance 3 (Dark Roast Bitter Guard): 17.0g -> 37g (1:2.18), PI 4s, 27s, bitter & bitter+astringent trim to 34g without coarsening', () => {
      for (const tags of [[], ['astringent']] as Shot['tags'][]) {
        const shot = makeShot({
          beanId: BEAN_ANDRASCHKO.id,
          grindSetting: 25,
          doseG: 17.0,
          yieldG: 37,
          preInfusionS: 4,
          totalTimeS: 27,
          tasteBalance: 'bitter',
          tags,
        });

        const tr = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(shot, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', []);

        assert.match(tr.suggestion, /\b34 g\b/);
        assert.match(tr.suggestion, /1:2\.0/);
        assert.doesNotMatch(tr.suggestion, /25\.5|\+0\.5|kalınlaştır/i);
        assert.match(tr.suggestion, /sonraki.*ön demlemeyi 3 sn/i);
        assert.doesNotMatch(tr.suggestion, /ve ön demlemeyi/i);

        assert.match(en.suggestion, /\b34 g\b/);
        assert.match(en.suggestion, /1:2\.0/);
        assert.doesNotMatch(en.suggestion, /25\.5|\+0\.5|coarsen/i);
        assert.match(en.suggestion, /then drop pre-infusion to 3 s/i);
        assert.doesNotMatch(en.suggestion, /and drop pre-infusion/i);
      }
    });

    it('Acceptance 4 (Decaf Modifier): medium-dark decaf 17.0g -> 38.3g (1:2.25) warns on 1:2.20 cap & fines/channeling', () => {
      const shot = makeShot({
        beanId: BEAN_DECAF.id,
        grindSetting: 25,
        doseG: 17.0,
        yieldG: 38.3,
        preInfusionS: 4,
        totalTimeS: 28,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'en', []);

      assert.equal(tr.severity, 'warning');
      assert.equal(en.severity, 'warning');
      for (const res of [tr, en]) {
        assert.match(res.headline, /1:2\.25/);
        assert.match(res.headline, /1:2\.20/);
        assert.match(res.suggestion, /WDT/i);
      }
      assert.match(tr.suggestion, /fines|ince toz/i);
      assert.match(tr.suggestion, /kanallanma/i);
      assert.doesNotMatch(tr.suggestion, /39 g|4[0-9] g|uzat/i);
      assert.match(en.suggestion, /fines/i);
      assert.match(en.suggestion, /channeling/i);
      assert.doesNotMatch(en.suggestion, /39 g|4[0-9] g|pull longer/i);
    });

    it('Edge: sour + astringent below cap (medium 17.2g -> 36g and low-ratio 17.2g -> 32g) never extends', () => {
      const mid = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 36, // 1:2.09 < safeMin 2.10
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
        tags: ['astringent'],
      });
      const aboveSafeMin = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 38, // 1:2.21 >= safeMin 2.10, below cap 2.50
        preInfusionS: 4,
        totalTimeS: 28,
        tasteBalance: 'sour',
        tags: ['astringent'],
      });
      const low = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 32, // 1:1.86 < safeMin 2.10
        preInfusionS: 4,
        totalTimeS: 25,
        tasteBalance: 'sour',
        tags: ['astringent'],
      });

      for (const s of [low, mid]) {
        const tr = getDialInAdvice(s, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(s, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.equal(tr.severity, 'warning');
        assert.equal(en.severity, 'warning');
        assert.match(tr.suggestion, /WDT/i);
        assert.match(en.suggestion, /WDT/i);
        assert.match(tr.suggestion, /çıktıyı artırmayın/i);
        assert.doesNotMatch(tr.suggestion, /g’a\s*(?:\([^)]*\)\s*)?uzat/i);
        assert.match(en.suggestion, /do NOT extend yield/i);
        assert.doesNotMatch(en.suggestion, /(?:push yield to|pull longer to|extend yield to)\s+\d+/i);
      }

      const trAbove = getDialInAdvice(aboveSafeMin, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enAbove = getDialInAdvice(aboveSafeMin, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.doesNotMatch(trAbove.suggestion, /39 g|4[0-9] g|uzat/i);
      assert.match(enAbove.suggestion, /do NOT extend yield/i);
      assert.doesNotMatch(enAbove.suggestion, /39 g|4[0-9] g|pull longer|(?:push yield to|extend yield to)\s+\d+/i);
    });

    it('Edge: with-milk sour at 1:2.0 on light and medium triggers milk soft-cap finer grind, never tannin warning', () => {
      for (const bean of [BEAN_LIGHT, BEAN_MEDIUM]) {
        const shot = makeShot({
          beanId: bean.id,
          grindSetting: 25,
          doseG: 18,
          yieldG: 36, // 1:2.00; floor(18*2.10)=37 -> headroom 1g < 2g
          preInfusionS: 4,
          totalTimeS: bean.roastLevel === 'light' ? 27 : 26,
          tasteBalance: 'sour',
          tags: ['with-milk'],
        });

        const tr = getDialInAdvice(shot, bean, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(shot, bean, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.equal(tr.severity, 'adjust');
        assert.equal(en.severity, 'adjust');
        assert.match(tr.headline, /sütlü oran/i);
        assert.match(tr.suggestion, /24\.5 \(-0\.5\)/);
        assert.match(en.headline, /milk ratio cap/i);
        assert.match(en.suggestion, /24\.5 \(-0\.5\)/);
        assert.doesNotMatch(tr.suggestion, /buruk|uzat/i);
        assert.doesNotMatch(en.suggestion, /astringent|over-extract|pull longer/i);
      }
    });

    it('Edge: < 2g headroom (medium-dark 17.2g -> 40g, sour) routes to cap guard instead of +1g extension', () => {
      // maxAllowedYieldG = floor(17.2 * 2.35 + eps) = 40 -> headroom 0g
      const shot = makeShot({
        beanId: BEAN_APAS.id,
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 40,
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(shot, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr.headline, /oran tavanında/i);
      assert.match(en.headline, /At ratio cap/i);
      assert.doesNotMatch(tr.suggestion, /\b41 g\b|uzat/i);
      assert.doesNotMatch(en.suggestion, /\b41 g\b|pull longer/i);
    });

    it('Edge: omni roast cap (2.60) extends at 1:2.40 and guards at 1:2.65', () => {
      const belowCap = makeShot({
        beanId: BEAN_OMNI.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 43.2, // 1:2.40
        preInfusionS: 4,
        totalTimeS: 30,
        tasteBalance: 'sour',
      });
      const trBelow = getDialInAdvice(belowCap, BEAN_OMNI, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enBelow = getDialInAdvice(belowCap, BEAN_OMNI, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trBelow.suggestion, /\b46 g\b|\b47 g\b/);
      assert.match(enBelow.suggestion, /\b46 g\b|\b47 g\b/);

      const aboveCap = makeShot({
        beanId: BEAN_OMNI.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 47.7, // 1:2.65
        preInfusionS: 4,
        totalTimeS: 33,
        tasteBalance: 'sour',
      });
      const trAbove = getDialInAdvice(aboveCap, BEAN_OMNI, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enAbove = getDialInAdvice(aboveCap, BEAN_OMNI, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.equal(trAbove.severity, 'warning');
      assert.equal(enAbove.severity, 'warning');
      assert.match(trAbove.suggestion, /1:2\.65/);
      assert.match(trAbove.suggestion, /1:2\.60/);
      assert.doesNotMatch(trAbove.suggestion, /4[89] g|5[0-9] g|uzat/i);
      assert.match(enAbove.suggestion, /1:2\.65/);
      assert.match(enAbove.suggestion, /1:2\.60/);
      assert.doesNotMatch(enAbove.suggestion, /4[89] g|5[0-9] g|pull longer/i);
    });

    it('Edge: low-ratio balanced + astringent (medium 18g -> 34g = 1:1.89) advises WDT/channeling and never shortens yield', () => {
      const shot = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 34, // 1:1.89 < medium safeMin 2.10
        preInfusionS: 4,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 6,
      });

      const tr = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(shot, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.equal(tr.severity, 'adjust');
      assert.equal(en.severity, 'adjust');
      assert.match(tr.suggestion, /1:1\.89/);
      assert.match(tr.suggestion, /WDT/i);
      assert.doesNotMatch(tr.suggestion, /3[0-3] g/);
      assert.match(en.suggestion, /1:1\.89/);
      assert.match(en.suggestion, /WDT/i);
      assert.doesNotMatch(en.suggestion, /3[0-3] g/);
    });

    it('Edge: balanced <= 7/10 suppresses +2g at/above cap and suppresses -2g at/below safeMin', () => {
      const atCap = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 45, // 1:2.50 == cap
        preInfusionS: 4,
        totalTimeS: 31,
        tasteBalance: 'balanced',
        rating: 7,
      });
      const trCap = getDialInAdvice(atCap, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enCap = getDialInAdvice(atCap, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trCap.suggestion, /2 g kısalt/i);
      assert.doesNotMatch(trCap.suggestion, /2 g uzat/i);
      assert.match(enCap.suggestion, /trim yield by 2 g/i);
      assert.doesNotMatch(enCap.suggestion, /add 2 g/i);

      const atFloor = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 36, // 1:2.00 <= safeMin 2.10
        preInfusionS: 4,
        totalTimeS: 26,
        tasteBalance: 'balanced',
        rating: 7,
      });
      const trFloor = getDialInAdvice(atFloor, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enFloor = getDialInAdvice(atFloor, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trFloor.suggestion, /2 g uzat/i);
      assert.doesNotMatch(trFloor.suggestion, /2 g kısalt/i);
      assert.match(enFloor.suggestion, /add 2 g/i);
      assert.doesNotMatch(enFloor.suggestion, /trim yield by 2 g/i);
    });

    it('Edge: Dose Drift note triggers on Apas 17.2g -> 40g balanced then 16.9g -> 42g sour (float epsilon), NOT on -1g drop', () => {
      const refClean = makeShot({
        id: 'apas-ref',
        beanId: BEAN_APAS.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 17.2,
        yieldG: 40, // 1:2.33 < 2.35
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'balanced',
        rating: 8,
      });
      const drifted = makeShot({
        id: 'apas-drift',
        beanId: BEAN_APAS.id,
        timestamp: '2026-12-11T08:00:00.000Z',
        grindSetting: 25,
        doseG: 16.9, // 17.2 - 16.9 === 0.3000000000000007
        yieldG: 42, // 1:2.49
        preInfusionS: 4,
        totalTimeS: 29,
        tasteBalance: 'sour',
      });

      const trDrift = getDialInAdvice(drifted, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'tr', [refClean]);
      const enDrift = getDialInAdvice(drifted, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'en', [refClean]);
      for (const res of [trDrift, enDrift]) {
        assert.match(res.suggestion, /17\.2 g → 40 g/);
        assert.match(res.suggestion, /0\.3 g/);
        assert.match(res.suggestion, /\+2 g/);
      }
      assert.match(trDrift.suggestion, /limonumsu/i);
      assert.match(enDrift.suggestion, /lemony sour/i);

      // Deliberate -1g headspace drop (18g -> 17g) must NOT trigger dose drift
      const ref18 = makeShot({
        id: 'apas-ref-18',
        beanId: BEAN_APAS.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 40,
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'balanced',
        rating: 8,
      });
      const drop1g = makeShot({
        id: 'apas-drop-1g',
        beanId: BEAN_APAS.id,
        timestamp: '2026-12-11T08:00:00.000Z',
        grindSetting: 25,
        doseG: 17,
        yieldG: 42,
        preInfusionS: 4,
        totalTimeS: 29,
        tasteBalance: 'sour',
      });
      const trNoDrift = getDialInAdvice(drop1g, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'tr', [ref18]);
      const enNoDrift = getDialInAdvice(drop1g, BEAN_APAS, EQUIPMENT_BAMBINO_DF54, 'en', [ref18]);
      assert.doesNotMatch(trNoDrift.suggestion, /Doz sapması/i);
      assert.doesNotMatch(enNoDrift.suggestion, /Dose drift/i);
    });

    it('Edge: Adaptive Personal Cap tightens on prior 1:2.35 astringent, protects Flying Roasters proven band, and isolates milk cap', () => {
      // 1. Prior 1:2.35 astringent on Medium (roast cap 2.50) tightens effectiveCap to 2.33
      const priorAstringent = makeShot({
        id: 'med-ast',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 17,
        yieldG: 39.95, // 1:2.35
        preInfusionS: 4,
        totalTimeS: 30, // target = 4 + 22*(2.35/2) = 29.85 -> err +0.15
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 6,
      });
      const nextSour = makeShot({
        id: 'med-next-sour',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 17,
        yieldG: 42.33, // 1:2.49
        preInfusionS: 4,
        totalTimeS: 31,
        tasteBalance: 'sour',
      });
      const trTight = getDialInAdvice(nextSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [priorAstringent]);
      const enTight = getDialInAdvice(nextSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [priorAstringent]);
      assert.match(trTight.suggestion, /1:2\.33/);
      assert.match(trTight.suggestion, /1:2\.35/);
      assert.match(enTight.suggestion, /1:2\.33/);
      assert.match(enTight.suggestion, /1:2\.35/);

      // 2. Flying Roasters #11 astringent inside proven 1:2.2 band does NOT crush subsequent 1:2.2 sour
      const frHistory = [
        ...Array.from({ length: 4 }, (_, i) =>
          makeShot({
            id: `fr-bal-${i}`,
            beanId: BEAN_BLACKCAP.id,
            timestamp: `2026-12-1${i}T08:00:00.000Z`,
            grindSetting: 26,
            doseG: 17.2,
            yieldG: 37.8, // 1:2.20
            preInfusionS: 5,
            firstDripS: 9,
            totalTimeS: 27,
            tasteBalance: 'balanced',
            rating: 7,
          }),
        ),
        makeShot({
          id: 'fr-11-ast',
          beanId: BEAN_BLACKCAP.id,
          timestamp: '2026-12-15T08:00:00.000Z',
          grindSetting: 26,
          doseG: 17.2,
          yieldG: 37.8, // 1:2.20
          preInfusionS: 5,
          firstDripS: 9,
          totalTimeS: 27,
          tasteBalance: 'balanced',
          tags: ['astringent'],
          rating: 7,
        }),
      ];
      const frSour = makeShot({
        id: 'fr-12-sour',
        beanId: BEAN_BLACKCAP.id,
        timestamp: '2026-12-16T08:00:00.000Z',
        grindSetting: 26,
        doseG: 17.2,
        yieldG: 37.8, // 1:2.20 (well below 2.35 cap)
        preInfusionS: 5,
        firstDripS: 9,
        totalTimeS: 27,
        tasteBalance: 'sour',
      });
      const trFr = getDialInAdvice(frSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', frHistory);
      const enFr = getDialInAdvice(frSour, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', frHistory);
      assert.doesNotMatch(trFr.suggestion, /kişisel tavan/i);
      assert.doesNotMatch(enFr.suggestion, /personal ceiling/i);
      assert.match(trFr.suggestion, /\b40 g\b/);
      assert.match(enFr.suggestion, /\b40 g\b/);

      // 3. Non-milk balanced history at 1:2.45 does NOT lift with-milk 2.10 cap
      const nonMilkHistory = [0, 1, 2].map((i) =>
        makeShot({
          id: `nm-bal-${i}`,
          beanId: BEAN_MEDIUM.id,
          timestamp: `2026-12-1${i}T08:00:00.000Z`,
          grindSetting: 25,
          doseG: 18,
          yieldG: 44.1, // 1:2.45
          preInfusionS: 4,
          totalTimeS: 31,
          tasteBalance: 'balanced',
          tags: [],
          rating: 9,
        }),
      );
      const milkSour = makeShot({
        id: 'milk-sour',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-15T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 37.8, // 1:2.10
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
        tags: ['with-milk'],
      });
      const trMilk = getDialInAdvice(milkSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', nonMilkHistory);
      const enMilk = getDialInAdvice(milkSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', nonMilkHistory);
      assert.match(trMilk.headline, /sütlü oran sınırında/i);
      assert.match(trMilk.suggestion, /1:2\.10/);
      assert.match(enMilk.headline, /At milk ratio cap/i);
      assert.match(enMilk.suggestion, /1:2\.10/);
    });

    it('Edge: Fresh Roast < 7d UTC boundary (day 6 appends CO2 note, day 7 & MHD do not, suppressed by driftNote)', () => {
      const freshBean: Bean = {
        ...BEAN_MEDIUM,
        id: 'bean-fresh',
        dateType: 'roast',
        roastOrMhdDate: '2026-12-01',
      };
      const mhdBean: Bean = {
        ...BEAN_MEDIUM,
        id: 'bean-mhd',
        dateType: 'mhd',
        roastOrMhdDate: '2026-12-01',
      };

      const day6 = makeShot({
        beanId: freshBean.id,
        timestamp: '2026-12-07T23:59:00.000Z', // UTC day 6
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 26,
        tasteBalance: 'sour',
      });
      const tr6 = getDialInAdvice(day6, freshBean, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en6 = getDialInAdvice(day6, freshBean, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr6.suggestion, /6 günlük.*CO₂/i);
      assert.match(en6.suggestion, /6d off roast.*CO₂/i);
      assert.doesNotMatch(tr6.suggestion, /ön demleme/i);
      assert.doesNotMatch(en6.suggestion, /pre-infusion/i);

      const day7 = makeShot({ ...day6, timestamp: '2026-12-08T00:01:00.000Z' }); // UTC day 7
      const tr7 = getDialInAdvice(day7, freshBean, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en7 = getDialInAdvice(day7, freshBean, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.doesNotMatch(tr7.suggestion, /CO₂/);
      assert.doesNotMatch(en7.suggestion, /CO₂/);

      const mhdShot = makeShot({ ...day6, beanId: mhdBean.id });
      const trMhd = getDialInAdvice(mhdShot, mhdBean, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enMhd = getDialInAdvice(mhdShot, mhdBean, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.doesNotMatch(trMhd.suggestion, /CO₂/);
      assert.doesNotMatch(enMhd.suggestion, /CO₂/);

      // Suppressed when speed driftNote is active
      const fasterPrior = makeShot({
        beanId: freshBean.id,
        timestamp: '2026-12-06T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 32, // 6s slower -> triggers driftNote on day6 (26s)
        tasteBalance: 'balanced',
      });
      const trSuppressed = getDialInAdvice(day6, freshBean, EQUIPMENT_BAMBINO_DF54, 'tr', [fasterPrior]);
      const enSuppressed = getDialInAdvice(day6, freshBean, EQUIPMENT_BAMBINO_DF54, 'en', [fasterPrior]);
      assert.doesNotMatch(trSuppressed.suggestion, /CO₂/);
      assert.doesNotMatch(enSuppressed.suggestion, /CO₂/);
    });

    it('Edge: Timing guards use normalized timeError (23s Blackcap #4 extends; light PI 10s 35s bitter does not coarsen)', () => {
      const bc23 = makeShot({
        beanId: BEAN_BLACKCAP.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 23, // target = 24 -> err = -1 (NOT <= -3!)
        tasteBalance: 'sour',
      });
      const trBc = getDialInAdvice(bc23, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enBc = getDialInAdvice(bc23, BEAN_BLACKCAP, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trBc.suggestion, /\b39 g\b/);
      assert.match(enBc.suggestion, /\b39 g\b/);

      const lightLongPiBitter = makeShot({
        beanId: BEAN_LIGHT.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 40, // target = 10 + 23*(40/36) = 35.56 -> err = -0.56 (NOT >= 4!)
        preInfusionS: 10,
        totalTimeS: 35,
        tasteBalance: 'bitter',
      });
      const trLight = getDialInAdvice(lightLongPiBitter, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enLight = getDialInAdvice(lightLongPiBitter, BEAN_LIGHT, EQUIPMENT_BAMBINO_DF54, 'en', []);
      // Never sign-inverts to grinding finer (-0.5); primary recommendation is shortening yield, with coarsen only as next-shot fallback
      assert.doesNotMatch(trLight.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(enLight.suggestion, /24\.5 \(-0\.5\)/);
      assert.match(trLight.suggestion, /^Öğütümü koruyup çıktıyı \b3[67] g’a.*kısaltın/);
      assert.match(trLight.suggestion, /Sonraki shotta hâlâ acıysa.*25\.5 \(\+0\.5\)/);
      assert.match(enLight.suggestion, /^Keep grind steady and shorten yield to \b3[67] g\b/);
      assert.match(enLight.suggestion, /If still bitter next pull, then coarsen to DF54 25\.5 \(\+0\.5\)/);
    });

    it('Regression P1-1: low-dose 1-cup (6g -> 11g dark sour & 7g -> 12g decaf sour+astringent) never pulls back upward or falsely claims cap', () => {
      const dark6g = makeShot({
        beanId: BEAN_ANDRASCHKO.id,
        grindSetting: 25,
        doseG: 6,
        yieldG: 11, // 1:1.83, headroom 1g < 2g
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'sour',
      });
      const tr6 = getDialInAdvice(dark6g, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en6 = getDialInAdvice(dark6g, BEAN_ANDRASCHKO, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.doesNotMatch(tr6.headline, /oran tavanında/i);
      assert.doesNotMatch(tr6.suggestion, /\b12 g\b/);
      assert.match(tr6.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(en6.headline, /At ratio cap/i);
      assert.doesNotMatch(en6.suggestion, /\b12 g\b/);
      assert.match(en6.suggestion, /24\.5 \(-0\.5\)/);

      const decaf7g = makeShot({
        beanId: BEAN_DECAF.id,
        grindSetting: 25,
        doseG: 7,
        yieldG: 12, // 1:1.71 < safeMin 2.00 -> channeling WDT warning, never extends or pulls back upward
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'sour',
        tags: ['astringent'],
      });
      const tr7 = getDialInAdvice(decaf7g, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en7 = getDialInAdvice(decaf7g, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr7.suggestion, /WDT/i);
      assert.match(en7.suggestion, /WDT/i);
      assert.doesNotMatch(tr7.suggestion, /1[23] g’a/);
      assert.doesNotMatch(en7.suggestion, /to 1[23] g\b/);

      const decaf7gMid = makeShot({
        beanId: BEAN_DECAF.id,
        grindSetting: 25,
        doseG: 7,
        yieldG: 14, // 1:2.00 >= safeMin, floor = max(8, round(9.8)) = 10 -> trims to 12g
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'sour',
        tags: ['astringent'],
      });
      const tr7m = getDialInAdvice(decaf7gMid, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en7m = getDialInAdvice(decaf7gMid, BEAN_DECAF, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(tr7m.suggestion, /\b12 g\b/);
      assert.match(en7m.suggestion, /\b12 g\b/);
    });

    it('Regression P1-2: dialMin (0) and dialMax (90) never emit (0.0) or false (+0.5) deltas', () => {
      // dialMin = 0: fast sour & gushed & milk-cap
      const atMinShots = [
        makeShot({ beanId: BEAN_MEDIUM.id, grindSetting: 0, doseG: 18, yieldG: 36, preInfusionS: 4, totalTimeS: 18, tasteBalance: 'sour' }),
        makeShot({ beanId: BEAN_MEDIUM.id, grindSetting: 0, doseG: 18, yieldG: 36, preInfusionS: 4, totalTimeS: 14, tasteBalance: 'sour', tags: ['gushed'] }),
        makeShot({ beanId: BEAN_MEDIUM.id, grindSetting: 0, doseG: 18, yieldG: 36, preInfusionS: 4, totalTimeS: 26, tasteBalance: 'sour', tags: ['with-milk'] }),
      ];
      for (const s of atMinShots) {
        const tr = getDialInAdvice(s, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
        const en = getDialInAdvice(s, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
        assert.doesNotMatch(tr.suggestion, /\d+(?:\.\d+)?\s+\([+-]?0\.0\)|0\.0 \(-0\.5\)/);
        assert.doesNotMatch(en.suggestion, /\d+(?:\.\d+)?\s+\([+-]?0\.0\)|0\.0 \(-0\.5\)/);
        assert.match(tr.suggestion, /en ince sınırda/i);
        assert.match(en.suggestion, /finest limit/i);
      }

      // dialMax = 90: choked & dark bitter at-limit with backed band
      const backedBand = [0, 1, 2].map((i) =>
        makeShot({
          id: `band90-${i}`,
          beanId: BEAN_ANDRASCHKO.id,
          timestamp: `2026-12-1${i}T08:00:00.000Z`,
          grindSetting: 90,
          doseG: 18,
          yieldG: 37, // ~2.06
          preInfusionS: 3,
          totalTimeS: 24,
          tasteBalance: 'balanced',
          rating: 8,
        }),
      );
      const darkAtMax = makeShot({
        id: 'dark-90-bitter',
        beanId: BEAN_ANDRASCHKO.id,
        timestamp: '2026-12-15T08:00:00.000Z',
        grindSetting: 90,
        doseG: 18,
        yieldG: 34,
        preInfusionS: 3,
        totalTimeS: 24,
        tasteBalance: 'bitter',
      });
      const chokedAtMax = makeShot({
        id: 'choked-90',
        beanId: BEAN_MEDIUM.id,
        grindSetting: 90,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 45,
        tasteBalance: 'bitter',
        tags: ['choked'],
      });
      for (const [s, b, h] of [
        [darkAtMax, BEAN_ANDRASCHKO, backedBand],
        [chokedAtMax, BEAN_MEDIUM, []],
      ] as const) {
        const tr = getDialInAdvice(s, b, EQUIPMENT_BAMBINO_DF54, 'tr', [...h]);
        const en = getDialInAdvice(s, b, EQUIPMENT_BAMBINO_DF54, 'en', [...h]);
        assert.doesNotMatch(tr.suggestion, /90\.0 \(\+0\.5\)|\d+(?:\.\d+)?\s+\([+-]?0\.0\)/);
        assert.doesNotMatch(en.suggestion, /90\.0 \(\+0\.5\)|\d+(?:\.\d+)?\s+\([+-]?0\.0\)/);
        assert.match(tr.suggestion, /en kalın sınırda/i);
        assert.match(en.suggestion, /coarsest limit/i);
      }
    });

    it('Regression P1-3: conflicting choked/gushed tag vs timeError yields safe 1-step nudge without false calibration badge', () => {
      const chokedFast = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 16, // target 26 -> timeError -10 (conflicts with choked tag)
        tasteBalance: 'sour',
        tags: ['choked'],
      });
      const trC = getDialInAdvice(chokedFast, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enC = getDialInAdvice(chokedFast, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trC.suggestion, /25\.5 \(\+0\.5\)/);
      assert.match(enC.suggestion, /25\.5 \(\+0\.5\)/);
      assert.doesNotMatch(trC.suggestion, /hesaplandı|kalibre edildi/i);
      assert.doesNotMatch(enC.suggestion, /interpolated|calibrated/i);

      const gushedSlow = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 25,
        doseG: 18,
        yieldG: 36,
        preInfusionS: 4,
        totalTimeS: 34, // target 26 -> timeError +8 (conflicts with gushed tag)
        tasteBalance: 'sour',
        tags: ['gushed'],
      });
      const trG = getDialInAdvice(gushedSlow, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const enG = getDialInAdvice(gushedSlow, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.match(trG.suggestion, /24\.5 \(-0\.5\)/);
      assert.match(enG.suggestion, /24\.5 \(-0\.5\)/);
      assert.doesNotMatch(trG.suggestion, /hesaplandı|kalibre edildi/i);
      assert.doesNotMatch(enG.suggestion, /interpolated|calibrated/i);
    });

    it('Regression P1-4: tighter milk personal bitter/astringent ceiling (1:2.02) overrides Case 3a milkSoftCapped', () => {
      const priorMilkBitter = makeShot({
        id: 'milk-bitter-202',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 36.36, // 1:2.02
        preInfusionS: 4,
        totalTimeS: 26,
        tasteBalance: 'bitter',
        tags: ['with-milk'],
        rating: 5,
      });
      const currentMilkSour = makeShot({
        id: 'milk-sour-208',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 37.44, // 1:2.08
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
        tags: ['with-milk'],
      });

      const tr = getDialInAdvice(currentMilkSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [priorMilkBitter]);
      const en = getDialInAdvice(currentMilkSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [priorMilkBitter]);
      assert.match(tr.suggestion, /kişisel tavan: 1:2\.02/i);
      assert.match(tr.suggestion, /limonumsu/i);
      assert.match(en.suggestion, /personal ceiling: 1:2\.02/i);
      assert.match(en.suggestion, /lemony sour/i);
      assert.doesNotMatch(tr.headline, /sütlü oran sınırında/i);
      assert.doesNotMatch(en.headline, /At milk ratio cap/i);
    });

    it('Regression Audit-1: pull-back target respects tighter personal effectiveCap (1:2.18 bitter -> 38g, not 40g)', () => {
      const priorBitter = makeShot({
        id: 'med-bitter-218',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 39.24, // 1:2.18
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'bitter',
        rating: 5,
      });
      const curSour = makeShot({
        id: 'med-sour-233',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 42, // 1:2.33
        preInfusionS: 4,
        totalTimeS: 29,
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(curSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [priorBitter]);
      const en = getDialInAdvice(curSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [priorBitter]);
      assert.match(tr.suggestion, /\b38 g\b/);
      assert.match(tr.suggestion, /1:2\.11/);
      assert.doesNotMatch(tr.suggestion, /\b40 g\b|1:2\.22/);
      assert.match(en.suggestion, /\b38 g\b/);
      assert.match(en.suggestion, /1:2\.11/);
      assert.doesNotMatch(en.suggestion, /\b40 g\b|1:2\.22/);
    });

    it('Regression Audit-A: repeating low-ratio astringent channeling shot stays WDT/channeling and never poisons history', () => {
      const shot1 = makeShot({
        id: 'low-ast-1',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 34, // 1:1.89 < medium safeMin 2.10
        preInfusionS: 4,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 6,
      });
      const shot2 = makeShot({
        id: 'low-ast-2',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 34,
        preInfusionS: 4,
        totalTimeS: 25,
        tasteBalance: 'balanced',
        tags: ['astringent'],
        rating: 6,
      });

      const tr = getDialInAdvice(shot2, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [shot1]);
      const en = getDialInAdvice(shot2, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [shot1]);
      assert.match(tr.suggestion, /WDT/i);
      assert.match(en.suggestion, /WDT/i);
      assert.match(tr.suggestion, /çıktıyı kısaltmayın/i);
      assert.match(en.suggestion, /do NOT shorten yield/i);
      assert.doesNotMatch(tr.suggestion, /\b31 g\b|g’a.*kısalt/i);
      assert.doesNotMatch(en.suggestion, /\b31 g\b|shorten yield to/i);
    });

    it('Regression Audit-B: [2.0, 3.0)g extend bracket gap returns narrow-bracket WDT instead of <2g headroom or false cap pull-back', () => {
      const slowBitter = makeShot({
        id: 'slow-bit-39',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 39,
        preInfusionS: 4,
        totalTimeS: 34, // err > 3 so does not tighten personal cap
        tasteBalance: 'bitter',
      });
      const onTimeBitter = makeShot({
        ...slowBitter,
        id: 'ontime-bit-39',
        totalTimeS: 28, // err ~ 0 -> tightens personal cap to 2.15 (maxAllowed = 38g)
      });
      const curSour = makeShot({
        id: 'cur-sour-37',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 37, // 1:2.06, gap to 39g is 2.0g -> rawMid 38 < 39
        preInfusionS: 4,
        totalTimeS: 27,
        tasteBalance: 'sour',
      });

      for (const prior of [slowBitter, onTimeBitter]) {
        const tr = getDialInAdvice(curSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [prior]);
        const en = getDialInAdvice(curSour, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [prior]);
        assert.match(tr.suggestion, /aralığı çok dar/i);
        assert.match(tr.suggestion, /WDT/i);
        assert.doesNotMatch(tr.suggestion, /uzatma payı|35 g/i);
        assert.match(en.suggestion, /window is very tight/i);
        assert.match(en.suggestion, /WDT/i);
        assert.doesNotMatch(en.suggestion, /Less than 2 g headroom|35 g/i);
      }
    });

    it('Regression Audit-C: straight-espresso sweet spot does not block bitter with-milk shot from shortening', () => {
      const straightShots = [1, 2, 3].map((i) =>
        makeShot({
          id: `straight-${i}`,
          beanId: BEAN_MEDIUM.id,
          timestamp: `2026-12-1${i}T08:00:00.000Z`,
          grindSetting: 25,
          doseG: 18,
          yieldG: 44.1, // 1:2.45
          preInfusionS: 4,
          totalTimeS: 30,
          tasteBalance: 'balanced',
          rating: 8,
        }),
      );
      const bitterMilk = makeShot({
        id: 'bitter-milk-42',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-15T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 42, // 1:2.33
        preInfusionS: 4,
        totalTimeS: 28,
        tasteBalance: 'bitter',
        tags: ['with-milk'],
        rating: 5,
      });

      const tr = getDialInAdvice(bitterMilk, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', straightShots);
      const en = getDialInAdvice(bitterMilk, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', straightShots);
      assert.match(tr.suggestion, /\b39 g\b/);
      assert.match(en.suggestion, /\b39 g\b/);
      assert.doesNotMatch(tr.suggestion, /^DF54 25\.5/);
      assert.doesNotMatch(en.suggestion, /^Coarsen to DF54 25\.5/);
    });

    it('Regression Audit-D: grinding finer while cutting yield (50g/34s -> 38g/29s) does not trigger false inversion warning', () => {
      const priorLong = makeShot({
        id: 'prior-long-50',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T08:00:00.000Z',
        grindSetting: 25,
        doseG: 18,
        yieldG: 50,
        preInfusionS: 4,
        totalTimeS: 34, // target ~ 4 + 22*1.389 = 34.56 -> err = -0.56
        tasteBalance: 'sour',
      });
      const finerSafeBand = makeShot({
        id: 'finer-safe-38',
        beanId: BEAN_MEDIUM.id,
        timestamp: '2026-12-10T09:00:00.000Z',
        grindSetting: 24.5,
        doseG: 18,
        yieldG: 38,
        preInfusionS: 4,
        totalTimeS: 29, // target ~ 4 + 22*1.056 = 27.2 -> err = +1.8 (ran SLOWER per gram!)
        tasteBalance: 'sour',
      });

      const tr = getDialInAdvice(finerSafeBand, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', [priorLong]);
      const en = getDialInAdvice(finerSafeBand, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', [priorLong]);
      assert.doesNotMatch(tr.headline, /Kanallanma şüphesi/i);
      assert.doesNotMatch(en.headline, /Channeling suspected/i);
    });

    it('Intentional short milk ristretto (1:1.2, balanced, 8/10, with-milk) celebrates Sweet Spot cleanly', () => {
      const ristrettoMilk = makeShot({
        beanId: BEAN_MEDIUM.id,
        grindSetting: 24.5,
        doseG: 18,
        yieldG: 21.6, // 1:1.2
        preInfusionS: 4,
        totalTimeS: 24,
        tasteBalance: 'balanced',
        tags: ['with-milk', 'syrupy'],
        rating: 8,
      });

      const tr = getDialInAdvice(ristrettoMilk, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'tr', []);
      const en = getDialInAdvice(ristrettoMilk, BEAN_MEDIUM, EQUIPMENT_BAMBINO_DF54, 'en', []);
      assert.equal(tr.severity, 'good');
      assert.equal(en.severity, 'good');
      assert.match(tr.headline, /Tatlı nokta/i);
      assert.match(en.headline, /Sweet Spot/i);
    });
  });
});
