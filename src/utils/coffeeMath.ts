import type { Bean, Language, RoastLevel, Shot } from '../types';

export const EPS = 1e-6;

export function round1(n: number): number {
  return Math.round((n + Math.sign(n) * EPS) * 10) / 10 || 0;
}

export function round2(n: number): number {
  return Math.round((n + Math.sign(n) * EPS) * 100) / 100 || 0;
}

export function floorWithEps(n: number): number {
  return Math.floor(n + EPS);
}

export function hasRobustaBlend(blendNote: string | undefined): boolean {
  if (!blendNote) return false;
  return /\brobusta\b/i.test(blendNote) && !/\b0\s*%?\s*robusta\b/i.test(blendNote);
}

export interface RoastRatioProfile {
  safeMin: number;
  safeMax: number;
  maxSafeRatio: number;
  riskRatio: number;
  defaultStepR: number;
  minExtendRatio: number;
  unmilkedMaxSafeRatio: number;
}

export const ROAST_RATIO_PROFILES: Record<RoastLevel, RoastRatioProfile> = {
  dark: {
    safeMin: 1.8,
    safeMax: 2.1,
    maxSafeRatio: 2.15,
    riskRatio: 2.15,
    defaultStepR: 0.15,
    minExtendRatio: 1.95,
    unmilkedMaxSafeRatio: 2.15,
  },
  'medium-dark': {
    safeMin: 2.0,
    safeMax: 2.35,
    maxSafeRatio: 2.35,
    riskRatio: 2.4,
    defaultStepR: 0.18,
    minExtendRatio: 2.05,
    unmilkedMaxSafeRatio: 2.35,
  },
  medium: {
    safeMin: 2.1,
    safeMax: 2.45,
    maxSafeRatio: 2.5,
    riskRatio: 2.55,
    defaultStepR: 0.22,
    minExtendRatio: 2.1,
    unmilkedMaxSafeRatio: 2.5,
  },
  omni: {
    safeMin: 2.2,
    safeMax: 2.55,
    maxSafeRatio: 2.6,
    riskRatio: 2.65,
    defaultStepR: 0.22,
    minExtendRatio: 2.15,
    unmilkedMaxSafeRatio: 2.6,
  },
  light: {
    safeMin: 2.4,
    safeMax: 3.0,
    maxSafeRatio: 3.0,
    riskRatio: 3.1,
    defaultStepR: 0.28,
    minExtendRatio: 2.2,
    unmilkedMaxSafeRatio: 3.0,
  },
};

export function assertRoastProfileInvariants(p: RoastRatioProfile): RoastRatioProfile {
  if (!(p.safeMin < p.safeMax - EPS)) {
    throw new Error(
      `Invalid RoastRatioProfile: safeMin (${p.safeMin}) must be < safeMax (${p.safeMax})`,
    );
  }
  if (!(p.safeMax <= p.maxSafeRatio + EPS)) {
    throw new Error(
      `Invalid RoastRatioProfile: safeMax (${p.safeMax}) must be <= maxSafeRatio (${p.maxSafeRatio})`,
    );
  }
  if (!(p.maxSafeRatio <= p.riskRatio + EPS)) {
    throw new Error(
      `Invalid RoastRatioProfile: maxSafeRatio (${p.maxSafeRatio}) must be <= riskRatio (${p.riskRatio})`,
    );
  }
  if (!(p.maxSafeRatio >= 1.95 - EPS)) {
    throw new Error(
      `Invalid RoastRatioProfile: maxSafeRatio (${p.maxSafeRatio}) must be >= 1.95`,
    );
  }
  if (!(p.minExtendRatio <= p.maxSafeRatio + EPS)) {
    throw new Error(
      `Invalid RoastRatioProfile: minExtendRatio (${p.minExtendRatio}) must be <= maxSafeRatio (${p.maxSafeRatio})`,
    );
  }
  return p;
}

export function getRoastRatioProfile(
  bean: Bean | undefined,
  opts?: { withMilk?: boolean },
): RoastRatioProfile {
  const roast: RoastLevel = bean?.roastLevel ?? 'medium';
  const base = ROAST_RATIO_PROFILES[roast];

  let safeMin = base.safeMin;
  let safeMax = base.safeMax;
  let maxSafeRatio = base.maxSafeRatio;
  let riskRatio = base.riskRatio;
  const defaultStepR = base.defaultStepR;
  let minExtendRatio = base.minExtendRatio;

  // 1. Robusta modifier on medium / omni / light ONLY
  if (
    hasRobustaBlend(bean?.blendNote) &&
    (roast === 'medium' || roast === 'omni' || roast === 'light')
  ) {
    maxSafeRatio -= 0.15;
    safeMax -= 0.15;
    riskRatio -= 0.15;
  }

  // 2. Decaf modifier
  if (bean?.isDecaf) {
    maxSafeRatio -= 0.15;
    safeMax -= 0.15;
    riskRatio -= 0.15;
  }

  // 3. Floor & clamp
  maxSafeRatio = Math.max(1.95, round2(maxSafeRatio));
  safeMax = Math.min(round2(safeMax), maxSafeRatio);
  riskRatio = Math.max(maxSafeRatio, round2(riskRatio));
  const unmilkedMaxSafeRatio = maxSafeRatio;

  // 4. Milk modifier
  if (opts?.withMilk) {
    maxSafeRatio = Math.min(maxSafeRatio, 2.1);
    safeMax = Math.min(safeMax, maxSafeRatio);
  }

  // 5. Interval safety clamp
  safeMin = Math.min(safeMin, round2(safeMax - 0.25));
  minExtendRatio = Math.min(minExtendRatio, maxSafeRatio);

  // 6. Assert invariants
  return assertRoastProfileInvariants({
    safeMin,
    safeMax,
    maxSafeRatio,
    riskRatio,
    defaultStepR,
    minExtendRatio,
    unmilkedMaxSafeRatio,
  });
}

export function getShotRoastAgeDays(
  bean: Bean | undefined,
  shotTimestampIso: string,
): number | null {
  if (!bean || bean.dateType !== 'roast' || !bean.roastOrMhdDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bean.roastOrMhdDate.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const roastUtc = Date.UTC(y, m - 1, d);
  const roastCheck = new Date(roastUtc);
  if (
    roastCheck.getUTCFullYear() !== y ||
    roastCheck.getUTCMonth() !== m - 1 ||
    roastCheck.getUTCDate() !== d
  ) {
    return null;
  }
  const shotDate = new Date(shotTimestampIso);
  if (Number.isNaN(shotDate.getTime())) return null;
  const shotUtc = Date.UTC(
    shotDate.getUTCFullYear(),
    shotDate.getUTCMonth(),
    shotDate.getUTCDate(),
  );
  const diffDays = Math.floor((shotUtc - roastUtc) / 86_400_000);
  if (Number.isNaN(diffDays) || diffDays < 0) return null;
  return diffDays;
}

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

export function hasDefectTag(shot: Shot): boolean {
  return (
    shot.tags.includes('astringent') ||
    shot.tags.includes('choked') ||
    shot.tags.includes('gushed')
  );
}

export function getSweetSpotShot(bean: Bean, beanShots: Shot[]): Shot | null {
  if (beanShots.length === 0) return null;
  if (bean.pinnedShotId) {
    const pinned = beanShots.find((s) => s.id === bean.pinnedShotId);
    if (pinned) return pinned;
  }
  // Prefer balanced taste with no defect tags, then highest rating, then most recent
  return [...beanShots].sort((a, b) => {
    const aCleanBal = a.tasteBalance === 'balanced' && !hasDefectTag(a) ? 1 : 0;
    const bCleanBal = b.tasteBalance === 'balanced' && !hasDefectTag(b) ? 1 : 0;
    if (bCleanBal !== aCleanBal) return bCleanBal - aCleanBal;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  })[0];
}

export interface AdaptiveRatioBand {
  targetRatio: number;
  minRatio: number;
  maxRatio: number;
  halfWidth: number;
  isProvisional: boolean;
  evidence: number;
}

export interface BestMetricStat {
  label: string;
  avgRating: number;
  count: number;
}

export interface BestMetricsSummary {
  bestRatio: BestMetricStat | null;
  bestGrind: BestMetricStat | null;
  bestTime: BestMetricStat | null;
}

export interface AxisScale {
  min: number;
  max: number;
  ticks: number[];
}

function weightedMedian(entries: { value: number; weight: number }[]): number {
  const sorted = [...entries].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight <= 0) return sorted[0]?.value ?? 2.0;
  let acc = 0;
  const half = totalWeight / 2;
  for (const entry of sorted) {
    acc += entry.weight;
    if (acc >= half) return entry.value;
  }
  return sorted[sorted.length - 1].value;
}

export function getAdaptiveRatioBand(
  bean: Bean | undefined,
  beanShots: Shot[],
): AdaptiveRatioBand {
  const halfWidth = 0.14;
  const makeBand = (
    target: number,
    isProvisional: boolean,
    evidence: number,
  ): AdaptiveRatioBand => {
    const targetRatio = Number(target.toFixed(2));
    return {
      targetRatio,
      minRatio: Number((targetRatio - halfWidth).toFixed(2)),
      maxRatio: Number((targetRatio + halfWidth).toFixed(2)),
      halfWidth,
      isProvisional,
      evidence,
    };
  };

  if (bean?.pinnedShotId) {
    const pinned = beanShots.find((s) => s.id === bean.pinnedShotId);
    if (pinned && pinned.doseG > 0 && pinned.yieldG > 0) {
      return makeBand(calcRatioNumber(pinned.doseG, pinned.yieldG), false, 99);
    }
  }

  const cleanBalanced = beanShots.filter(
    (s) =>
      s.basket !== 'dual-wall' &&
      s.tasteBalance === 'balanced' &&
      !hasDefectTag(s) &&
      s.doseG > 0 &&
      s.yieldG > 0,
  );

  if (cleanBalanced.length > 0) {
    const maxRating = Math.max(...cleanBalanced.map((s) => s.rating));
    const theta = Math.min(8, Math.max(6, maxRating - 1));
    const ratedPool = cleanBalanced.filter((s) => s.rating >= theta);

    if (ratedPool.length > 0) {
      const nonMilk = ratedPool.filter((s) => !s.tags.includes('with-milk'));
      const withMilk = ratedPool.filter((s) => s.tags.includes('with-milk'));

      let eligible = ratedPool;
      if (nonMilk.length >= 2 && withMilk.length >= 1) {
        const medNonMilk = weightedMedian(
          nonMilk.map((s) => ({ value: calcRatioNumber(s.doseG, s.yieldG), weight: 1 })),
        );
        const medMilk = weightedMedian(
          withMilk.map((s) => ({ value: calcRatioNumber(s.doseG, s.yieldG), weight: 1 })),
        );
        if (Math.abs(medNonMilk - medMilk) >= 0.2) {
          eligible = nonMilk;
        }
      }

      const target = weightedMedian(
        eligible.map((s) => ({
          value: calcRatioNumber(s.doseG, s.yieldG),
          weight: Math.max(1, s.rating - theta + 1),
        })),
      );
      return makeBand(target, false, eligible.length);
    }
  }

  return makeBand(bean?.roastLevel === 'light' ? 2.2 : 2.0, true, 0);
}

function pickBestBucket(
  shots: Shot[],
  keyFn: (shot: Shot) => string | null,
): BestMetricStat | null {
  const buckets = new Map<string, Shot[]>();
  for (const shot of shots) {
    const key = keyFn(shot);
    if (!key) continue;
    const list = buckets.get(key);
    if (list) list.push(shot);
    else buckets.set(key, [shot]);
  }

  let best: {
    label: string;
    avgRating: number;
    count: number;
    balancedCount: number;
    latestMs: number;
  } | null = null;

  for (const [label, arr] of buckets.entries()) {
    const avgRating = arr.reduce((sum, s) => sum + s.rating, 0) / arr.length;
    const balancedCount = arr.filter((s) => s.tasteBalance === 'balanced').length;
    const latestMs = Math.max(...arr.map((s) => new Date(s.timestamp).getTime() || 0));

    const isBetter =
      !best ||
      avgRating > best.avgRating + 0.001 ||
      (Math.abs(avgRating - best.avgRating) <= 0.001 && arr.length > best.count) ||
      (Math.abs(avgRating - best.avgRating) <= 0.001 &&
        arr.length === best.count &&
        balancedCount > best.balancedCount) ||
      (Math.abs(avgRating - best.avgRating) <= 0.001 &&
        arr.length === best.count &&
        balancedCount === best.balancedCount &&
        latestMs > best.latestMs);

    if (isBetter) {
      best = { label, avgRating, count: arr.length, balancedCount, latestMs };
    }
  }

  return best
    ? {
        label: best.label,
        avgRating: Number(best.avgRating.toFixed(1)),
        count: best.count,
      }
    : null;
}

export function getBestMetricsSummary(beanShots: Shot[]): BestMetricsSummary {
  if (beanShots.length === 0) {
    return { bestRatio: null, bestGrind: null, bestTime: null };
  }

  const bestRatio = pickBestBucket(beanShots, (s) =>
    s.doseG > 0 && s.yieldG > 0 ? `1:${calcRatioNumber(s.doseG, s.yieldG).toFixed(1)}` : null,
  );

  const bestGrind = pickBestBucket(beanShots, (s) =>
    Number.isFinite(s.grindSetting) ? s.grindSetting.toFixed(1) : null,
  );

  const bestTime = pickBestBucket(beanShots, (s) => {
    if (!Number.isFinite(s.totalTimeS) || s.totalTimeS <= 0) return null;
    if (s.totalTimeS < 25) return '<25s';
    if (s.totalTimeS <= 30) return '25–30s';
    if (s.totalTimeS <= 35) return '31–35s';
    return '36s+';
  });

  return { bestRatio, bestGrind, bestTime };
}

export function computeRatioAxis(ratios: number[], targetRatio: number): AxisScale {
  const center = Number(targetRatio.toFixed(1));
  const valid = ratios.filter((r) => Number.isFinite(r) && r > 0);
  const dataMin = valid.length ? Math.min(...valid) : center - 0.3;
  const dataMax = valid.length ? Math.max(...valid) : center + 0.3;
  const maxDelta = Math.max(0.3, center - dataMin, dataMax - center);
  const step =
    maxDelta <= 0.42
      ? 0.3
      : maxDelta <= 0.65
        ? 0.4
        : Math.ceil((maxDelta / 1.05) * 10) / 10;

  const loTick = Number(Math.max(0.5, center - step).toFixed(1));
  const hiTick = Number((center + step).toFixed(1));
  const ticks = [loTick, center, hiTick];
  const min = Number((Math.min(loTick, dataMin) - 0.14).toFixed(2));
  const max = Number((Math.max(hiTick, dataMax) + 0.14).toFixed(2));
  return { min, max, ticks };
}

export function computeGrindAxis(grinds: number[], stepSize = 0.5): AxisScale {
  const valid = grinds.filter((g) => Number.isFinite(g));
  if (valid.length === 0) {
    return { min: 14, max: 16, ticks: [14, 15, 16] };
  }

  const rawMin = Math.min(...valid);
  const rawMax = Math.max(...valid);

  if (rawMax - rawMin < 0.05) {
    const pad = Number(Math.max(0.2, Math.min(1, stepSize || 0.5)).toFixed(1));
    const mid = Number(rawMin.toFixed(1));
    const lo = Number((mid - pad).toFixed(1));
    const hi = Number((mid + pad).toFixed(1));
    return {
      min: Number((lo - pad * 0.2).toFixed(2)),
      max: Number((hi + pad * 0.2).toFixed(2)),
      ticks: [lo, mid, hi],
    };
  }

  const pad = Math.max(0.1, (rawMax - rawMin) * 0.15);
  const lo = Math.floor((rawMin - pad) * 10) / 10;
  const hi = Math.ceil((rawMax + pad) * 10) / 10;
  const mid = Number(((lo + hi) / 2).toFixed(1));
  const span = hi - lo;
  return {
    min: Number((lo - span * 0.08).toFixed(2)),
    max: Number((hi + span * 0.08).toFixed(2)),
    ticks: [lo, mid, hi],
  };
}

export function computeTimeAxis(times: number[]): AxisScale {
  const valid = times.filter((t) => Number.isFinite(t) && t > 0);
  const rawMin = valid.length ? Math.min(...valid) : 20;
  const rawMax = valid.length ? Math.max(...valid) : 40;

  if (rawMin >= 15 && rawMax <= 44) {
    return { min: 12, max: 46, ticks: [20, 30, 40] };
  }

  const lo = rawMin < 15 ? 0 : 15;
  const hi = Math.max(40, Math.ceil((rawMax + 2) / 10) * 10);
  const mid = Math.round((lo + hi) / 2);
  return {
    min: lo === 0 ? 0 : lo - 5,
    max: hi + 5,
    ticks: [lo, mid, hi],
  };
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
