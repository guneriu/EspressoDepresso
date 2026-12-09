import type { Bean, EquipmentSetup, Shot } from '../types';
import { loadAllData, replaceAllData } from './indexedDb';

const SYNC_URL = './api/local-sync';
const LAST_SYNC_KEY = 'puckyeah-local-sync-ts';
const LOCAL_DIRTY_KEY = 'puckyeah-local-sync-dirty';

function isLocalLanHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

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

function isLocalDirty(): boolean {
  try {
    return localStorage.getItem(LOCAL_DIRTY_KEY) === '1';
  } catch {
    return false;
  }
}

function setLocalDirty(dirty: boolean) {
  try {
    if (dirty) localStorage.setItem(LOCAL_DIRTY_KEY, '1');
    else localStorage.removeItem(LOCAL_DIRTY_KEY);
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
  if (!isLocalLanHost()) return false;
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
  if (!res) {
    // Mark dirty so offline shots are merged & pushed on next reconnect
    setLocalDirty(true);
    return false;
  }
  setLocalSyncTs(updatedAt);
  setLocalDirty(false);
  return true;
}

/**
 * Syncs IndexedDB with the Mac's Vite local LAN sync file.
 * - If offline mutations occurred locally, merges unseen local shots into remote
 *   and pushes the union back so offline phone shots are never lost.
 * - Otherwise pulls newer remote state into IndexedDB.
 * Returns true if IndexedDB was updated.
 */
export async function syncWithLocalServer(): Promise<boolean> {
  if (!isLocalLanHost()) return false;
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

  if (remote.empty) {
    if (hasLocalData) {
      await pushCurrentDataToLocalSync();
    }
    return false;
  }

  if (!Array.isArray(remote.beans) || !Array.isArray(remote.shots)) {
    return false;
  }

  // Detect shots logged locally (e.g. offline on phone) that remote doesn't have yet
  const remoteShotIds = new Set(remote.shots.map((s) => s.id));
  const unseenLocalShots = local.shots.filter((s) => !remoteShotIds.has(s.id));
  const localHasUnpushed = isLocalDirty() || unseenLocalShots.length > 0;

  if (localHasUnpushed && unseenLocalShots.length > 0) {
    const mergedShots = [...unseenLocalShots, ...remote.shots].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    const beanMap = new Map<string, Bean>();
    for (const b of remote.beans) beanMap.set(b.id, b);
    for (const b of local.beans) {
      const existing = beanMap.get(b.id);
      if (!existing) {
        beanMap.set(b.id, b);
      } else {
        beanMap.set(b.id, {
          ...existing,
          ...b,
          remainingG: Math.min(existing.remainingG, b.remainingG),
        });
      }
    }
    const mergedBeans = Array.from(beanMap.values());
    await replaceAllData({
      equipment: local.equipment ?? remote.equipment ?? null,
      beans: mergedBeans,
      shots: mergedShots,
    });
    await pushCurrentDataToLocalSync();
    return true;
  }

  if (isLocalDirty()) {
    await pushCurrentDataToLocalSync();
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
