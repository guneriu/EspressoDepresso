import type { Bean, EquipmentSetup, Shot } from '../types';
import { loadAllData, replaceAllData } from './indexedDb';

const SYNC_URL = './api/local-sync';
const LAST_SYNC_KEY = 'puckyeah-local-sync-ts';

interface LocalSyncPayload {
  version?: number;
  updatedAt: string;
  equipment: EquipmentSetup | null;
  beans: Bean[];
  shots: Shot[];
  empty?: boolean;
}

function getLocalSyncTs(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

function setLocalSyncTs(ts: string) {
  try {
    localStorage.setItem(LAST_SYNC_KEY, ts);
  } catch {
    // ignore
  }
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 1500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    return res;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function pushCurrentDataToLocalSync(): Promise<boolean> {
  const local = await loadAllData();
  const updatedAt = new Date().toISOString();
  const res = await fetchWithTimeout(SYNC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: 1,
      updatedAt,
      equipment: local.equipment,
      beans: local.beans,
      shots: local.shots,
    }),
  });
  if (!res) return false;
  setLocalSyncTs(updatedAt);
  return true;
}

/**
 * Pulls newer state from the Mac's Vite local LAN sync file into IndexedDB.
 * If the LAN file does not exist yet and local IndexedDB already has data,
 * seeds the LAN file from local IndexedDB so the phone immediately receives it.
 * Returns true if IndexedDB was updated from the server.
 */
export async function syncWithLocalServer(): Promise<boolean> {
  const res = await fetchWithTimeout(SYNC_URL, { method: 'GET' });
  if (!res) return false;

  let remote: LocalSyncPayload;
  try {
    remote = (await res.json()) as LocalSyncPayload;
  } catch {
    return false;
  }

  const local = await loadAllData();
  const hasLocalData =
    Boolean(local.equipment?.onboardingCompleted) ||
    local.beans.length > 0 ||
    local.shots.length > 0;

  // First run on Mac: local DB has data, LAN file is empty -> push local DB to LAN file
  if (remote.empty) {
    if (hasLocalData) {
      await pushCurrentDataToLocalSync();
    }
    return false;
  }

  if (!Array.isArray(remote.beans) || !Array.isArray(remote.shots)) {
    return false;
  }

  const localTs = getLocalSyncTs();
  const remoteTs = remote.updatedAt ?? '';
  const remoteIsNewer = !localTs || (remoteTs && remoteTs > localTs);

  if (remoteIsNewer || !hasLocalData) {
    await replaceAllData({
      equipment: remote.equipment ?? null,
      beans: remote.beans,
      shots: remote.shots,
    });
    if (remoteTs) setLocalSyncTs(remoteTs);
    return true;
  }

  return false;
}
