import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { BUILTIN_BEAN_GUIDES, LEGACY_TEST_SHOT_IDS } from '../data/seedData';
import type { BackupPayload, Bean, EquipmentSetup, Shot } from '../types';

interface PuckYeahDB extends DBSchema {
  equipment: {
    key: string;
    value: EquipmentSetup;
  };
  beans: {
    key: string;
    value: Bean;
  };
  shots: {
    key: string;
    value: Shot;
    indexes: { 'by-bean': string; 'by-timestamp': string };
  };
}

const DB_NAME = 'puckyeah-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PuckYeahDB>> | null = null;

function getDb(): Promise<IDBPDatabase<PuckYeahDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PuckYeahDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('equipment')) {
          db.createObjectStore('equipment', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('beans')) {
          db.createObjectStore('beans', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shots')) {
          const shotStore = db.createObjectStore('shots', { keyPath: 'id' });
          shotStore.createIndex('by-bean', 'beanId');
          shotStore.createIndex('by-timestamp', 'timestamp');
        }
      },
    });
  }
  return dbPromise;
}

const CLEANUP_FLAG = 'puckyeah-cleaned-test-data-v1';
const RATING_MIGRATION_FLAG = 'puckyeah-rating-scale-10-v1';

export async function loadAllData(): Promise<{
  equipment: EquipmentSetup | null;
  beans: Bean[];
  shots: Shot[];
}> {
  const db = await getDb();

  // One-time non-destructive cleanup of old fake test shots + attach built-in brew guides
  let alreadyCleaned = false;
  try {
    alreadyCleaned = localStorage.getItem(CLEANUP_FLAG) === '1';
  } catch {
    alreadyCleaned = false;
  }

  if (!alreadyCleaned) {
    const [existingBeans, existingShots] = await Promise.all([
      db.getAll('beans'),
      db.getAll('shots'),
    ]);

    const tx = db.transaction(['beans', 'shots'], 'readwrite');

    for (const shot of existingShots) {
      if (LEGACY_TEST_SHOT_IDS.has(shot.id)) {
        await tx.objectStore('shots').delete(shot.id);
      }
    }

    for (const bean of existingBeans) {
      let changed = false;
      const updated = { ...bean };

      if (updated.pinnedShotId && LEGACY_TEST_SHOT_IDS.has(updated.pinnedShotId)) {
        updated.pinnedShotId = undefined;
        changed = true;
      }
      if (updated.id === 'bean-andraschko' && updated.archived && updated.remainingG === 0) {
        updated.archived = false;
        updated.remainingG = updated.bagWeightG;
        changed = true;
      }
      const builtinGuide = BUILTIN_BEAN_GUIDES[updated.id];
      if (builtinGuide && !updated.guideImage) {
        updated.guideImage = builtinGuide;
        changed = true;
      }

      if (changed) {
        await tx.objectStore('beans').put(updated);
      }
    }

    await tx.done;
    try {
      localStorage.setItem(CLEANUP_FLAG, '1');
    } catch {
      // ignore
    }
  }

  // One-time migration from 1-5 rating scale to 1-10 scale (only if all existing shots are <= 5)
  let ratingMigrated = false;
  try {
    ratingMigrated = localStorage.getItem(RATING_MIGRATION_FLAG) === '1';
  } catch {
    ratingMigrated = false;
  }

  if (!ratingMigrated) {
    const existingShots = await db.getAll('shots');
    const needsScaleUp =
      existingShots.length > 0 && existingShots.every((s) => s.rating >= 1 && s.rating <= 5);
    if (needsScaleUp) {
      const tx = db.transaction('shots', 'readwrite');
      for (const shot of existingShots) {
        await tx.objectStore('shots').put({
          ...shot,
          rating: Math.min(10, Math.max(1, Math.round(shot.rating * 2))),
        });
      }
      await tx.done;
    }
    try {
      localStorage.setItem(RATING_MIGRATION_FLAG, '1');
    } catch {
      // ignore
    }
  }

  const [equipment, beans, shots] = await Promise.all([
    db.get('equipment', 'default'),
    db.getAll('beans'),
    db.getAll('shots'),
  ]);

  const sortedBeans = beans.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const sortedShots = shots.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return {
    equipment: equipment ?? null,
    beans: sortedBeans,
    shots: sortedShots,
  };
}

export async function saveEquipment(setup: EquipmentSetup): Promise<void> {
  const db = await getDb();
  await db.put('equipment', setup);
}

export async function saveBean(bean: Bean): Promise<void> {
  const db = await getDb();
  await db.put('beans', bean);
}

export async function deleteBeanAndShots(beanId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['beans', 'shots'], 'readwrite');
  await tx.objectStore('beans').delete(beanId);
  const beanShots = await tx.objectStore('shots').index('by-bean').getAllKeys(beanId);
  for (const key of beanShots) {
    await tx.objectStore('shots').delete(key);
  }
  await tx.done;
}

export async function saveShot(shot: Shot): Promise<void> {
  const db = await getDb();
  await db.put('shots', shot);
}

export async function deleteShot(shotId: string): Promise<void> {
  const db = await getDb();
  await db.delete('shots', shotId);
}

export async function replaceAllData(payload: {
  equipment: EquipmentSetup | null;
  beans: Bean[];
  shots: Shot[];
}): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['equipment', 'beans', 'shots'], 'readwrite');
  await Promise.all([
    tx.objectStore('equipment').clear(),
    tx.objectStore('beans').clear(),
    tx.objectStore('shots').clear(),
  ]);
  if (payload.equipment) {
    await tx.objectStore('equipment').put(payload.equipment);
  }
  for (const bean of payload.beans) {
    await tx.objectStore('beans').put(bean);
  }
  for (const shot of payload.shots) {
    await tx.objectStore('shots').put(shot);
  }
  await tx.done;
}

export async function exportJsonBackup(): Promise<BackupPayload> {
  const data = await loadAllData();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
}

export function buildShotsCsv(shots: Shot[], beans: Bean[]): string {
  const beanMap = new Map(beans.map((b) => [b.id, b]));
  const headers = [
    'Timestamp',
    'Bean',
    'Roaster',
    'RoastLevel',
    'Decaf',
    'GrindSetting',
    'DoseG',
    'YieldG',
    'Ratio',
    'Basket',
    'PullMode',
    'PreInfusionS',
    'FirstDripS',
    'TotalTimeS',
    'TasteBalance',
    'Tags',
    'Rating',
    'ForFriend',
    'Notes',
  ];

  const escapeCsv = (val: string | number | boolean) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = shots.map((shot) => {
    const bean = beanMap.get(shot.beanId);
    const ratio = shot.doseG > 0 ? `1:${(shot.yieldG / shot.doseG).toFixed(2)}` : '';
    return [
      shot.timestamp,
      bean?.name ?? 'Unknown',
      bean?.roaster ?? '',
      bean?.roastLevel ?? '',
      bean?.isDecaf ? 'Yes' : 'No',
      shot.grindSetting,
      shot.doseG,
      shot.yieldG,
      ratio,
      shot.basket,
      shot.pullMode,
      shot.preInfusionS,
      shot.firstDripS,
      shot.totalTimeS,
      shot.tasteBalance,
      shot.tags.join('; '),
      shot.rating,
      shot.forFriend ? 'Yes' : 'No',
      shot.notes,
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
