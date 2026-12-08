import { DEFAULT_GRINDER, DEFAULT_MACHINE } from './equipmentCatalog';
import type { Bean, EquipmentSetup, Shot } from '../types';

export const LEGACY_TEST_SHOT_IDS = new Set([
  'shot-n-1',
  'shot-n-2',
  'shot-n-3',
  'shot-n-4',
  'shot-b-1',
  'shot-b-2',
  'shot-d-1',
  'shot-a-1',
  'shot-a-2',
]);

export const BUILTIN_BEAN_GUIDES: Record<string, string> = {
  'bean-blackcap': './guides/blackcap-demleme-rehberi.png',
  'bean-andraschko': './guides/andraschko-miscela-italia-demleme-rehberi.png',
};

export function createSeedData(): {
  equipment: EquipmentSetup;
  beans: Bean[];
  shots: Shot[];
} {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const isoDaysAgo = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();
  const ymdDaysAgo = (daysAgo: number) => new Date(now - daysAgo * day).toISOString().slice(0, 10);
  const ymdMonthsFromNow = (months: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().slice(0, 10);
  };

  const equipment: EquipmentSetup = {
    id: 'default',
    machine: { ...DEFAULT_MACHINE },
    grinder: { ...DEFAULT_GRINDER },
    onboardingCompleted: true,
  };

  const beans: Bean[] = [
    {
      id: 'bean-nightingale',
      name: 'Nightingale',
      roaster: 'Flying Roasters',
      roastLevel: 'medium',
      isDecaf: false,
      blendNote: '100% Arabica (Peru / Ethiopia)',
      flavorNotes: 'Dark chocolate, hazelnut, sweet berry',
      bagWeightG: 500,
      remainingG: 500,
      dateType: 'roast',
      roastOrMhdDate: ymdDaysAgo(14),
      mhdShelfLifeMonths: 12,
      archived: false,
      createdAt: isoDaysAgo(4),
    },
    {
      id: 'bean-blackcap',
      name: 'Blackcap Espresso',
      roaster: 'Flying Roasters',
      roastLevel: 'medium-dark',
      isDecaf: false,
      blendNote: '80% Arabica / 20% Robusta',
      flavorNotes: 'Cocoa nibs, walnut, syrupy crema',
      bagWeightG: 500,
      remainingG: 500,
      dateType: 'roast',
      roastOrMhdDate: ymdDaysAgo(18),
      mhdShelfLifeMonths: 12,
      archived: false,
      guideImage: BUILTIN_BEAN_GUIDES['bean-blackcap'],
      createdAt: isoDaysAgo(3),
    },
    {
      id: 'bean-sleepy-finch',
      name: 'Sleepy Finch Decaf',
      roaster: 'Flying Roasters',
      roastLevel: 'medium',
      isDecaf: true,
      blendNote: '100% Arabica (CO₂ Decaf Peru)',
      flavorNotes: 'Milk chocolate, caramel, roasted almond',
      bagWeightG: 250,
      remainingG: 250,
      dateType: 'roast',
      roastOrMhdDate: ymdDaysAgo(14),
      mhdShelfLifeMonths: 12,
      archived: false,
      createdAt: isoDaysAgo(2),
    },
    {
      id: 'bean-andraschko',
      name: 'Miscela Italia',
      roaster: 'Andraschko',
      roastLevel: 'dark',
      isDecaf: false,
      blendNote: '70% Arabica / 30% Robusta',
      flavorNotes: 'Bittersweet chocolate, toasted spice, heavy body',
      bagWeightG: 250,
      remainingG: 250,
      dateType: 'mhd',
      roastOrMhdDate: ymdMonthsFromNow(10),
      mhdShelfLifeMonths: 12,
      archived: false,
      guideImage: BUILTIN_BEAN_GUIDES['bean-andraschko'],
      createdAt: isoDaysAgo(1),
    },
  ];

  // Clean slate: no fake test shots
  return { equipment, beans, shots: [] };
}
