import type { Bean, Shot } from '../types';

export const CAFFEINE_HALF_LIFE_HOURS = 5;
export const CAFFEINE_SLEEP_SAFE_MG = 50;
export const CAFFEINE_DAILY_LIMIT_MG = 400;

/**
 * Estimates caffeine (mg) for a single espresso shot using bean Decaf flag,
 * Arabica/Robusta ratio (parsed from blendNote), and dose in grams.
 * - 100% Arabica espresso: ~7.5 mg per g dose (18g -> 135 mg)
 * - Robusta: ~14.0 mg per g dose (~1.9x Arabica)
 * - Decaf: ~0.4 mg per g dose (18g -> ~7 mg)
 */
export function estimateShotCaffeineMg(shot: Shot, bean: Bean | undefined): number {
  if (!shot.doseG || shot.doseG <= 0) return 0;
  if (bean?.isDecaf) {
    return Math.round(shot.doseG * 0.4);
  }

  let robustaFraction = 0;
  if (bean?.blendNote) {
    const robustaPct = bean.blendNote.match(/(\d{1,3})\s*%?\s*robusta/i);
    if (robustaPct) {
      robustaFraction = Math.min(1, Math.max(0, parseInt(robustaPct[1], 10) / 100));
    } else if (/robusta/i.test(bean.blendNote)) {
      robustaFraction = 0.25;
    }
  }

  const mgPerGram = (1 - robustaFraction) * 7.5 + robustaFraction * 14.0;
  return Math.round(shot.doseG * mgPerGram);
}

/**
 * Computes active caffeine contribution of a single shot at `targetTimeMs`.
 * Models ~25 min absorption ramp followed by 5-hour exponential half-life decay.
 */
function shotActiveMgAt(shotMg: number, shotTimeMs: number, targetTimeMs: number): number {
  const elapsedMin = (targetTimeMs - shotTimeMs) / 60000;
  if (elapsedMin < 0 || shotMg <= 0) return 0;

  // Immediate baseline on log + smooth absorption ramp peaking over ~20 minutes
  const absorption = 0.25 + 0.75 * (1 - Math.exp(-elapsedMin / 8));
  const elapsedHours = elapsedMin / 60;
  const decay = Math.pow(0.5, elapsedHours / CAFFEINE_HALF_LIFE_HOURS);
  return shotMg * absorption * decay;
}

export interface CaffeineCurvePoint {
  timeMs: number;
  mg: number;
}

export interface CaffeineSnapshot {
  currentMg: number;
  todayTotalMg: number;
  todayShotsCount: number;
  peakMg: number;
  sleepSafeTimeMs: number | null; // null if already under 50mg
  status: 'clear' | 'warming' | 'zone' | 'caffeinated' | 'high';
  curve: CaffeineCurvePoint[];
  windowStartMs: number;
  windowEndMs: number;
}

export function computeCaffeineSnapshot(
  shots: Shot[],
  beans: Bean[],
  nowMs: number = Date.now(),
): CaffeineSnapshot {
  const beanMap = new Map(beans.map((b) => [b.id, b]));
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTodayMs = startOfToday.getTime();

  // Only personal shots (exclude shots pulled for a friend) in the last 24 hours contribute active caffeine
  const cutoffMs = nowMs - 24 * 60 * 60 * 1000;
  const recentWeighted = shots
    .filter((s) => !s.forFriend)
    .map((s) => ({
      shot: s,
      timeMs: new Date(s.timestamp).getTime(),
      mg: estimateShotCaffeineMg(s, beanMap.get(s.beanId)),
    }))
    .filter((x) => !Number.isNaN(x.timeMs) && x.timeMs >= cutoffMs && x.timeMs <= nowMs + 60000)
    .sort((a, b) => a.timeMs - b.timeMs);

  const todayShots = recentWeighted.filter((x) => x.timeMs >= startOfTodayMs);
  const todayTotalMg = todayShots.reduce((sum, x) => sum + x.mg, 0);
  const todayShotsCount = todayShots.length;

  const activeAt = (tMs: number) =>
    recentWeighted.reduce((sum, x) => sum + shotActiveMgAt(x.mg, x.timeMs, tMs), 0);

  const rawCurrentMg = Math.round(activeAt(nowMs));
  // If no shots were logged today and only trace overnight residue (< 25mg) remains, treat as clear 0mg
  const isTraceOnly = todayShotsCount === 0 && rawCurrentMg < 25;
  const currentMg = isTraceOnly ? 0 : rawCurrentMg;

  // Find when active caffeine drops under CAFFEINE_SLEEP_SAFE_MG (search up to +24h in 5-min steps)
  let sleepSafeTimeMs: number | null = null;
  if (currentMg >= CAFFEINE_SLEEP_SAFE_MG) {
    for (let m = 5; m <= 24 * 60; m += 5) {
      const t = nowMs + m * 60000;
      if (activeAt(t) < CAFFEINE_SLEEP_SAFE_MG) {
        sleepSafeTimeMs = t;
        break;
      }
    }
  }

  // Build curve window: from 30 min before first today shot, or now - 2h when no shots today
  const firstRelevantMs =
    todayShots.length > 0 ? todayShots[0].timeMs - 30 * 60000 : nowMs - 2 * 60 * 60000;

  const windowStartMs = Math.min(firstRelevantMs, nowMs - 30 * 60000);
  const targetEndMs = sleepSafeTimeMs
    ? Math.max(sleepSafeTimeMs + 60 * 60000, nowMs + 4 * 60 * 60000)
    : nowMs + 6 * 60 * 60000;
  // Cap curve width at 18h so x-axis stays legible
  const windowEndMs = Math.min(windowStartMs + 18 * 60 * 60000, targetEndMs);

  const steps = 72;
  const curve: CaffeineCurvePoint[] = [];
  let peakMg = 0;

  for (let i = 0; i <= steps; i++) {
    const t = windowStartMs + ((windowEndMs - windowStartMs) * i) / steps;
    const mg = isTraceOnly ? 0 : activeAt(t);
    if (mg > peakMg) peakMg = mg;
    curve.push({ timeMs: t, mg });
  }

  peakMg = isTraceOnly ? 0 : Math.round(Math.max(peakMg, currentMg));

  let status: CaffeineSnapshot['status'] = 'clear';
  if (todayTotalMg >= CAFFEINE_DAILY_LIMIT_MG || currentMg >= 250) {
    status = 'high';
  } else if (currentMg >= 100) {
    status = 'caffeinated';
  } else if (currentMg >= 50) {
    status = 'zone';
  } else if (todayTotalMg > 0) {
    status = 'warming';
  }

  return {
    currentMg,
    todayTotalMg,
    todayShotsCount,
    peakMg,
    sleepSafeTimeMs,
    status,
    curve,
    windowStartMs,
    windowEndMs,
  };
}

export interface DailyCaffeineDay {
  dateKey: string; // YYYY-MM-DD
  date: Date;
  totalMg: number;
  shotsCount: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function compute16WeekHeatmap(
  shots: Shot[],
  beans: Bean[],
  nowMs: number = Date.now(),
): {
  weeks: DailyCaffeineDay[][];
  todayMg: number;
  avgPerDayMg: number;
  peakDayMg: number;
} {
  const beanMap = new Map(beans.map((b) => [b.id, b]));
  const byDay = new Map<string, { mg: number; count: number }>();

  const toKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  for (const s of shots) {
    if (s.forFriend) continue;
    const d = new Date(s.timestamp);
    if (Number.isNaN(d.getTime())) continue;
    const key = toKey(d);
    const prev = byDay.get(key) ?? { mg: 0, count: 0 };
    byDay.set(key, {
      mg: prev.mg + estimateShotCaffeineMg(s, beanMap.get(s.beanId)),
      count: prev.count + 1,
    });
  }

  // Align end of grid to Sunday of current week (Mon = 0 .. Sun = 6)
  const today = new Date(nowMs);
  today.setHours(0, 0, 0, 0);
  const todayKey = toKey(today);
  const dowMon0 = (today.getDay() + 6) % 7; // Mon=0, Sun=6
  const endSunday = new Date(today);
  endSunday.setDate(today.getDate() + (6 - dowMon0));

  const totalWeeks = 16;
  const startMonday = new Date(endSunday);
  startMonday.setDate(endSunday.getDate() - (totalWeeks * 7 - 1));

  const weeks: DailyCaffeineDay[][] = [];
  let sumMg = 0;
  let elapsedDays = 0;
  let peakDayMg = 0;

  for (let w = 0; w < totalWeeks; w++) {
    const col: DailyCaffeineDay[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startMonday);
      cellDate.setDate(startMonday.getDate() + w * 7 + d);
      const key = toKey(cellDate);
      const isFuture = cellDate.getTime() > today.getTime();
      const entry = !isFuture ? byDay.get(key) : undefined;
      const totalMg = entry?.mg ?? 0;
      const shotsCount = entry?.count ?? 0;

      if (!isFuture) {
        sumMg += totalMg;
        elapsedDays += 1;
        if (totalMg > peakDayMg) peakDayMg = totalMg;
      }

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (totalMg >= 350) level = 4;
      else if (totalMg >= 220) level = 3;
      else if (totalMg >= 100) level = 2;
      else if (totalMg > 0) level = 1;

      col.push({ dateKey: key, date: cellDate, totalMg, shotsCount, level });
    }
    weeks.push(col);
  }

  const todayMg = byDay.get(todayKey)?.mg ?? 0;
  const avgPerDayMg = elapsedDays > 0 ? Math.round(sumMg / elapsedDays) : 0;

  return { weeks, todayMg, avgPerDayMg, peakDayMg };
}
