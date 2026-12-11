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
});
