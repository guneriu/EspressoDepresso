import type { Bean, Language, Shot } from '../types';

export function calcRatio(doseG: number, yieldG: number, decimals = 1): string {
  if (!doseG || doseG <= 0) return decimals === 2 ? '1:0.00' : '1:0.0';
  const ratio = yieldG / doseG;
  return `1:${ratio.toFixed(decimals)}`;
}

export function calcRatioNumber(doseG: number, yieldG: number): number {
  if (!doseG || doseG <= 0) return 0;
  return yieldG / doseG;
}

export function calcFlowRate(yieldG: number, totalTimeS: number): string {
  if (!totalTimeS || totalTimeS <= 0) return '0.0';
  return (yieldG / totalTimeS).toFixed(1);
}

export function formatDelta(value: number, suffix = ''): string {
  if (Math.abs(value) < 0.001) return '0';
  const rounded = Number(value.toFixed(1));
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}${suffix}`;
}

export function estimateRoastAgeDays(bean: Bean): { days: number; isEstimated: boolean } | null {
  if (!bean.roastOrMhdDate) return null;
  const parsed = new Date(`${bean.roastOrMhdDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;

  let roastDate = parsed;
  let isEstimated = false;

  if (bean.dateType === 'mhd') {
    roastDate = new Date(parsed);
    roastDate.setMonth(roastDate.getMonth() - bean.mhdShelfLifeMonths);
    isEstimated = true;
  }

  const now = new Date();
  const diffMs = now.getTime() - roastDate.getTime();
  const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  return { days, isEstimated };
}

export function formatShortDate(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatDateTime(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getSweetSpotShot(bean: Bean, beanShots: Shot[]): Shot | null {
  if (beanShots.length === 0) return null;
  if (bean.pinnedShotId) {
    const pinned = beanShots.find((s) => s.id === bean.pinnedShotId);
    if (pinned) return pinned;
  }
  // Prefer balanced taste with no defect tags, then highest rating, then most recent
  return [...beanShots].sort((a, b) => {
    const aCleanBal =
      a.tasteBalance === 'balanced' && !a.tags.includes('choked') && !a.tags.includes('gushed')
        ? 1
        : 0;
    const bCleanBal =
      b.tasteBalance === 'balanced' && !b.tags.includes('choked') && !b.tags.includes('gushed')
        ? 1
        : 0;
    if (bCleanBal !== aCleanBal) return bCleanBal - aCleanBal;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  })[0];
}

export function fuzzyScore(query: string, candidate: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const c = candidate.toLowerCase();
  if (c === q) return 100;
  if (c.startsWith(q)) return 80;
  if (c.includes(q)) return 60;

  // Token match
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.every((t) => c.includes(t))) return 50;

  // Subsequence fuzzy match
  let qi = 0;
  for (let i = 0; i < c.length && qi < q.length; i++) {
    if (c[i] === q[qi]) qi++;
  }
  return qi === q.length ? 25 : 0;
}
