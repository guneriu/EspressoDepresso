import type { Bean, EquipmentSetup, Language, Shot } from '../types';
import {
  EPS,
  calcRatioNumber,
  floorWithEps,
  getAdaptiveRatioBand,
  getRoastRatioProfile,
  getShotRoastAgeDays,
  hasDefectTag,
  hasRobustaBlend,
  round2,
} from './coffeeMath.ts';
import type { AdaptiveRatioBand, RoastRatioProfile } from './coffeeMath.ts';

export interface CoachAdvice {
  headline: string;
  suggestion: string;
  severity: 'good' | 'adjust' | 'warning';
}

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

function formatGrind(val: number, stepSize: number): string {
  const decimals = stepSize < 0.2 ? 2 : stepSize < 1 ? 1 : 0;
  return val.toFixed(decimals);
}

function formatDeltaGrind(delta: number, stepSize: number): string {
  const decimals = stepSize < 0.2 ? 2 : stepSize < 1 ? 1 : 0;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(decimals)}`;
}

function daysBetween(olderIso: string, newerIso: string): number {
  const a = new Date(olderIso).getTime();
  const b = new Date(newerIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.floor((b - a) / (1000 * 60 * 60 * 24)));
}

export function computeTargetTotalTime(shot: Shot, bean: Bean | undefined): number {
  const ratio = calcRatioNumber(shot.doseG, shot.yieldG) || 2.0;
  const isDark = bean?.roastLevel === 'dark' || bean?.roastLevel === 'medium-dark';
  const isLight = bean?.roastLevel === 'light';
  const hasRobusta = hasRobustaBlend(bean?.blendNote);

  const targetPressMid = isDark || hasRobusta ? 20 : isLight ? 23 : 22;
  const expectedYieldFactor = clamp(ratio / 2.0, 0.7, 1.4);
  return shot.preInfusionS + targetPressMid * expectedYieldFactor;
}

export interface EffectiveRatioCapResult {
  profile: RoastRatioProfile;
  effectiveCap: number;
  flexCap: number;
  downwardCap: number | null;
  provenOverCeilingRatio: number | null;
}

export function computeEffectiveRatioCap(
  bean: Bean | undefined,
  withMilk: boolean,
  priorSameBean: Shot[],
  ratioComparableShots: Shot[],
  coachBand: AdaptiveRatioBand,
  coachBandBacked: boolean,
): EffectiveRatioCapResult {
  const profile = getRoastRatioProfile(bean, { withMilk });

  // 1. Milk-matched upward flex (NEVER band.maxRatio)
  const milkMatchedPrior = priorSameBean.filter(
    (s) => s.tags.includes('with-milk') === withMilk,
  );
  const milkMatchedBand = getAdaptiveRatioBand(bean, milkMatchedPrior);
  const flexCap =
    !milkMatchedBand.isProvisional &&
    milkMatchedBand.evidence >= 2 &&
    milkMatchedBand.targetRatio > profile.maxSafeRatio
      ? Math.min(
          round2(profile.maxSafeRatio + 0.15),
          round2(milkMatchedBand.targetRatio + 0.05),
        )
      : profile.maxSafeRatio;

  // 2. Downward personal cap from proven over-extracted pulls
  const errOf = (s: Shot) => s.totalTimeS - computeTargetTotalTime(s, bean);
  const rOf = (s: Shot) => calcRatioNumber(s.doseG, s.yieldG);
  const cleanBalancedRatio = ratioComparableShots.filter(
    (s) =>
      s.tasteBalance === 'balanced' &&
      !hasDefectTag(s) &&
      s.doseG > 0 &&
      s.yieldG > 0,
  );

  const overCandidates = ratioComparableShots.filter((s) => {
    if (!(s.tasteBalance === 'bitter' || s.tags.includes('astringent'))) return false;
    if (s.doseG <= 0 || s.yieldG <= 0) return false;
    if (s.tags.includes('with-milk') !== withMilk) return false;
    if (s.tags.includes('gushed')) return false;
    if (Math.abs(errOf(s)) > 3) return false;
    const sr = rOf(s);
    // Low-ratio non-bitter astringency indicates channeling, not an over-extraction ratio ceiling
    if (sr < profile.safeMin && s.tasteBalance !== 'bitter') return false;
    const sTime = new Date(s.timestamp).getTime();
    const superseded = cleanBalancedRatio.some(
      (b) => rOf(b) >= sr - 0.02 && new Date(b.timestamp).getTime() > sTime,
    );
    if (superseded) return false;
    const nearbyCleanCount = cleanBalancedRatio.filter(
      (b) => Math.abs(rOf(b) - sr) <= 0.08 + EPS,
    ).length;
    if (coachBandBacked && sr <= coachBand.targetRatio + 0.06 && nearbyCleanCount >= 2) {
      return false;
    }
    return true;
  });

  let provenOverCeilingRatio: number | null = null;
  let downwardCap: number | null = null;
  if (overCandidates.length > 0) {
    const lowestSr = Math.min(...overCandidates.map(rOf));
    provenOverCeilingRatio = round2(lowestSr);
    downwardCap = Math.max(round2(profile.safeMin + 0.05), round2(lowestSr - 0.02));
  }

  const effectiveCap = downwardCap !== null ? Math.min(flexCap, downwardCap) : flexCap;
  return { profile, effectiveCap, flexCap, downwardCap, provenOverCeilingRatio };
}

export function computePullBackYieldG(
  shot: Shot,
  profile: RoastRatioProfile,
  doseRelativeYieldFloor: number,
  effectiveCap: number = profile.maxSafeRatio,
): number {
  const ceiling = Math.max(doseRelativeYieldFloor, Math.floor(shot.yieldG - 1 + EPS));
  const maxPullBack = Math.min(
    ceiling,
    Math.max(doseRelativeYieldFloor, Math.round(shot.yieldG - 2)),
  );
  const minPullBack = Math.min(
    maxPullBack,
    Math.max(doseRelativeYieldFloor, Math.round(shot.yieldG - 4)),
  );
  const targetRatioCap = Math.min(profile.safeMax, effectiveCap);
  const safeTarget = floorWithEps(shot.doseG * targetRatioCap);
  const clamped = clamp(safeTarget, minPullBack, maxPullBack);
  return shot.yieldG > doseRelativeYieldFloor + EPS
    ? Math.min(clamped, Math.max(doseRelativeYieldFloor, Math.round(shot.yieldG - 1)))
    : clamped;
}

function buildDoseDriftNote(
  shot: Shot,
  bean: Bean | undefined,
  priorSameBean: Shot[],
  opts: {
    step: number;
    withMilk: boolean;
    effectiveCap: number;
    ratio: number;
    lang: Language;
  },
): string {
  if (shot.tasteBalance === 'balanced' && !hasDefectTag(shot)) return '';
  const recent = priorSameBean.slice(0, 2);
  const ref = recent.find((s) => {
    if (s.machineId !== shot.machineId) return false;
    if (s.grinderId !== shot.grinderId) return false;
    if (s.basket !== shot.basket || s.basket === 'dual-wall') return false;
    if (Math.abs(s.grindSetting - shot.grindSetting) >= opts.step * 0.5) return false;
    if (s.tags.includes('with-milk') !== opts.withMilk) return false;
    if (Math.abs(s.preInfusionS - shot.preInfusionS) > 1) return false;
    if (daysBetween(s.timestamp, shot.timestamp) > 3) return false;
    const refTarget = computeTargetTotalTime(s, bean);
    if (isSuspectedChannel(s, refTarget)) return false;
    if (Math.abs(s.totalTimeS - refTarget) > 3) return false;
    if (s.tasteBalance !== 'balanced' || hasDefectTag(s) || s.rating < 7) return false;

    const doseDelta = shot.doseG - s.doseG;
    if (doseDelta < -0.6 - EPS || doseDelta > -0.2 + EPS) return false;
    const yieldDelta = shot.yieldG - s.yieldG;
    if (yieldDelta < -EPS) return false;
    const refRatio = calcRatioNumber(s.doseG, s.yieldG);
    if (refRatio >= opts.effectiveCap) return false;
    if (!(opts.ratio >= opts.effectiveCap - 0.02 || opts.ratio - refRatio >= 0.12 - EPS)) {
      return false;
    }
    return true;
  });

  if (!ref) return '';
  const dropStr = Math.abs(shot.doseG - ref.doseG).toFixed(1);
  const yieldDelta = shot.yieldG - ref.yieldG;
  const refDoseStr = Number(ref.doseG.toFixed(1));
  const refYieldStr = Number(ref.yieldG.toFixed(1));

  if (yieldDelta > EPS) {
    const plusYieldStr = Number(yieldDelta.toFixed(1));
    return opts.lang === 'tr'
      ? ` (Doz sapması: önceki dengeli shota göre (${refDoseStr} g → ${refYieldStr} g) dozun ${dropStr} g düşmüş ve çıktın +${plusYieldStr} g uzamış — öğütümü değiştirmeden o reçeteye dön.)`
      : ` (Dose drift: compared to your recent balanced pull (${refDoseStr} g → ${refYieldStr} g), dose dropped by ${dropStr} g and yield ran +${plusYieldStr} g longer — return to that working recipe before touching grind.)`;
  }
  return opts.lang === 'tr'
    ? ` (Doz sapması: önceki dengeli shota göre (${refDoseStr} g → ${refYieldStr} g) dozun ${dropStr} g düşerek oranı yükseltti — öğütümü değiştirmeden o reçeteye dön.)`
    : ` (Dose drift: compared to your recent balanced pull (${refDoseStr} g → ${refYieldStr} g), dose dropped by ${dropStr} g, pushing ratio up — return to that working recipe before touching grind.)`;
}

function isSuspectedChannel(shot: Shot, targetTotalMid: number): boolean {
  const validDrip = shot.firstDripS > 0 && shot.firstDripS <= shot.totalTimeS;
  const earlyDrip =
    validDrip &&
    (shot.firstDripS <= 4 || (shot.preInfusionS >= 4 && shot.firstDripS < shot.preInfusionS));
  const earlyDripChannel =
    earlyDrip &&
    (shot.totalTimeS >= targetTotalMid - 3 || shot.tags.includes('astringent')) &&
    (shot.tasteBalance !== 'balanced' || shot.tags.includes('astringent'));

  const timeError = shot.totalTimeS - targetTotalMid;
  const chokedChannel =
    timeError >= 10 &&
    shot.tasteBalance === 'sour' &&
    (shot.tags.includes('astringent') || shot.tags.includes('thin'));

  return earlyDripChannel || chokedChannel;
}

function compressTimeError(timeError: number): number {
  const absE = Math.abs(timeError);
  const eff = absE <= 10 ? absE : 10 + 2.8 * Math.sqrt(absE - 10);
  return Math.sign(timeError) * eff;
}

function computeShortenedPi(currentPi: number, delta: number, floor: number): number | null {
  const target = Math.max(floor, currentPi - delta);
  return target < currentPi ? target : null;
}

function computeExtendedPi(
  currentPi: number,
  delta: number,
  maxPi: number,
  minTarget = 0,
): number | null {
  const target = Math.min(maxPi, Math.max(currentPi + delta, minTarget));
  return target > currentPi ? target : null;
}

interface YieldBracketResult {
  kind: 'bisect' | 'step' | 'narrow-bracket' | 'at-limit';
  targetYieldG?: number;
  sourFloorG?: number;
  sourFloorRatio?: number;
  overCeilingG?: number;
  overCeilingRatio?: number;
  cleanBalancedG?: number;
}

function formatSourFloorNote(res: YieldBracketResult, lang: Language): string {
  if (res.sourFloorG !== undefined) {
    if (lang === 'tr') {
      return res.cleanBalancedG !== undefined
        ? ` (${res.sourFloorG} g ekşi, ${res.cleanBalancedG} g dengeli)`
        : ` (${res.sourFloorG} g ekşi alt sınırı)`;
    }
    return res.cleanBalancedG !== undefined
      ? ` (${res.sourFloorG} g sour, ${res.cleanBalancedG} g balanced)`
      : ` (${res.sourFloorG} g sour floor)`;
  }
  if (res.sourFloorRatio !== undefined) {
    const rLbl = `1:${res.sourFloorRatio.toFixed(1)}`;
    return lang === 'tr' ? ` (${rLbl} ekşi alt sınırı)` : ` (${rLbl} sour floor)`;
  }
  return '';
}

function formatNarrowSourNote(res: YieldBracketResult, lang: Language): string {
  if (res.sourFloorG !== undefined) {
    return lang === 'tr'
      ? ` (${res.sourFloorG} g ekşi kaldığı için)`
      : ` (since ${res.sourFloorG} g ran sour)`;
  }
  if (res.sourFloorRatio !== undefined) {
    const rLbl = `1:${res.sourFloorRatio.toFixed(1)}`;
    return lang === 'tr'
      ? ` (${rLbl} ekşi kaldığı için)`
      : ` (since ${rLbl} ran sour)`;
  }
  return '';
}

function formatOverCeilingNote(res: YieldBracketResult, lang: Language, narrow: boolean): string {
  if (res.overCeilingG !== undefined) {
    if (narrow) {
      return lang === 'tr'
        ? ` (${res.overCeilingG} g fazla ekstre olduğu için)`
        : ` (since ${res.overCeilingG} g over-extracted)`;
    }
    return lang === 'tr'
      ? ` (${res.overCeilingG} g sınırının altında)`
      : ` (below ${res.overCeilingG} g ceiling)`;
  }
  if (res.overCeilingRatio !== undefined) {
    const rLbl = `1:${res.overCeilingRatio.toFixed(1)}`;
    if (narrow) {
      return lang === 'tr'
        ? ` (${rLbl} fazla ekstre olduğu için)`
        : ` (since ${rLbl} over-extracted)`;
    }
    return lang === 'tr'
      ? ` (${rLbl} sınırının altında)`
      : ` (below ${rLbl} ceiling)`;
  }
  return '';
}

function resolveYieldTarget(
  shot: Shot,
  direction: 'shorten' | 'extend',
  sameGrindComparable: Shot[],
  opts: {
    bean: Bean | undefined;
    ratioComparableShots: Shot[];
    coachBand: AdaptiveRatioBand;
    coachBandBacked: boolean;
    doseRelativeYieldFloor: number;
    effectiveCap: number;
    safeMin: number;
    stepR: number;
    minExtendR: number;
    stepMode?: 'gentle' | 'standard';
  },
): YieldBracketResult {
  const cleanBalancedShots = sameGrindComparable.filter(
    (s) => s.tasteBalance === 'balanced' && !hasDefectTag(s),
  );
  const pickBestCleanBalanced = (minExclusive: number, maxExclusive: number): Shot | undefined =>
    cleanBalancedShots
      .filter((s) => s.yieldG > minExclusive && s.yieldG < maxExclusive)
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      })[0];

  const errOf = (s: Shot) => s.totalTimeS - computeTargetTotalTime(s, opts.bean);
  const rOf = (s: Shot) => calcRatioNumber(s.doseG, s.yieldG);
  const rCur = calcRatioNumber(shot.doseG, shot.yieldG) || 2.0;
  const cleanBalancedRatio = opts.ratioComparableShots.filter(
    (s) => s.tasteBalance === 'balanced' && !hasDefectTag(s) && s.doseG > 0 && s.yieldG > 0,
  );

  const applyBackedFloor = (rawYieldG: number): number | null => {
    const bandFloorG = opts.coachBandBacked ? Math.ceil(shot.doseG * opts.coachBand.minRatio) : 0;
    const effectiveFloor = Math.max(opts.doseRelativeYieldFloor, bandFloorG);
    if (opts.coachBandBacked && bandFloorG >= Math.round(shot.yieldG) - 1) {
      return null;
    }
    const clamped = Math.max(effectiveFloor, rawYieldG);
    if (clamped >= Math.round(shot.yieldG)) {
      return null;
    }
    return clamped;
  };

  if (direction === 'shorten') {
    // Tier 1: Exact same-grind sour floor
    const sourCandidates = sameGrindComparable.filter((s) => {
      if (s.tasteBalance !== 'sour' || s.yieldG >= shot.yieldG) return false;
      const sTime = new Date(s.timestamp).getTime();
      return !cleanBalancedShots.some(
        (b) => b.yieldG <= s.yieldG && new Date(b.timestamp).getTime() > sTime,
      );
    });
    const highestSour = sourCandidates.sort((a, b) => b.yieldG - a.yieldG)[0];
    const cleanBalanced = pickBestCleanBalanced(highestSour?.yieldG ?? -Infinity, shot.yieldG);

    if (highestSour) {
      if (shot.yieldG - highestSour.yieldG < 2) {
        return {
          kind: 'narrow-bracket',
          sourFloorG: highestSour.yieldG,
          cleanBalancedG: cleanBalanced?.yieldG,
        };
      }
      const mid = Math.round((highestSour.yieldG + shot.yieldG) / 2);
      const targetYieldG = applyBackedFloor(mid);
      if (targetYieldG === null) {
        return {
          kind: 'at-limit',
          sourFloorG: highestSour.yieldG,
          cleanBalancedG: cleanBalanced?.yieldG,
        };
      }
      return {
        kind: 'bisect',
        targetYieldG,
        sourFloorG: highestSour.yieldG,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }

    // Tier 2: Cross-grind ratio-normalized sour floor (within <= 25µm & on-time flow)
    const sourRatioCandidates = opts.ratioComparableShots.filter((s) => {
      if (s.tasteBalance !== 'sour' || s.doseG <= 0 || s.yieldG <= 0) return false;
      const sr = rOf(s);
      if (sr >= rCur - 0.04) return false;
      if (Math.abs(errOf(s)) > 3) return false;
      const sTime = new Date(s.timestamp).getTime();
      return !cleanBalancedRatio.some(
        (b) => rOf(b) <= sr + 0.02 && new Date(b.timestamp).getTime() > sTime,
      );
    });
    const highestSourRatioShot = sourRatioCandidates.sort((a, b) => rOf(b) - rOf(a))[0];

    if (highestSourRatioShot) {
      const sourFloorRatio = rOf(highestSourRatioShot);
      const projectedSourG = Number((sourFloorRatio * shot.doseG).toFixed(1));
      if (shot.yieldG - projectedSourG < 2) {
        return {
          kind: 'narrow-bracket',
          sourFloorRatio,
          cleanBalancedG: cleanBalanced?.yieldG,
        };
      }
      const mid = Math.round((projectedSourG + shot.yieldG) / 2);
      const targetYieldG = applyBackedFloor(mid);
      if (targetYieldG === null) {
        return {
          kind: 'at-limit',
          sourFloorRatio,
          cleanBalancedG: cleanBalanced?.yieldG,
        };
      }
      return {
        kind: 'bisect',
        targetYieldG,
        sourFloorRatio,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }

    const mode = opts.stepMode ?? 'standard';
    const raw =
      mode === 'gentle'
        ? shot.yieldG - Math.max(3, shot.doseG * 0.18)
        : Math.max(shot.doseG * 1.8, shot.yieldG - shot.doseG * 0.3);
    const targetYieldG = applyBackedFloor(Math.round(raw));
    if (targetYieldG === null) {
      return { kind: 'at-limit', cleanBalancedG: cleanBalanced?.yieldG };
    }
    return { kind: 'step', targetYieldG, cleanBalancedG: cleanBalanced?.yieldG };
  }

  const maxAllowedYieldG = floorWithEps(shot.doseG * opts.effectiveCap);
  const roundedYieldG = Math.round(shot.yieldG);
  const headroomG = maxAllowedYieldG - roundedYieldG;

  // Tier 1: Exact same-grind over-extracted ceiling
  const overCandidates = sameGrindComparable.filter((s) => {
    if (!(s.tasteBalance === 'bitter' || s.tags.includes('astringent')) || s.yieldG <= shot.yieldG) {
      return false;
    }
    if (rOf(s) < opts.safeMin && s.tasteBalance !== 'bitter') {
      return false;
    }
    const sTime = new Date(s.timestamp).getTime();
    return !cleanBalancedShots.some(
      (b) => b.yieldG >= s.yieldG && new Date(b.timestamp).getTime() > sTime,
    );
  });
  const lowestOver = overCandidates.sort((a, b) => a.yieldG - b.yieldG)[0];
  const cleanBalanced = pickBestCleanBalanced(shot.yieldG, lowestOver?.yieldG ?? Infinity);

  if (rCur >= opts.effectiveCap - 0.02) {
    return { kind: 'at-limit', cleanBalancedG: cleanBalanced?.yieldG };
  }

  if (lowestOver) {
    if (lowestOver.yieldG - shot.yieldG < 2) {
      return {
        kind: 'narrow-bracket',
        overCeilingG: lowestOver.yieldG,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    const rawMid = Math.round((shot.yieldG + lowestOver.yieldG) / 2);
    if (rawMid < roundedYieldG + 2) {
      return {
        kind: 'narrow-bracket',
        overCeilingG: lowestOver.yieldG,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    const targetYieldG = Math.min(rawMid, maxAllowedYieldG);
    if (targetYieldG < roundedYieldG + 2) {
      return {
        kind: 'at-limit',
        overCeilingG: lowestOver.yieldG,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    return {
      kind: 'bisect',
      targetYieldG,
      overCeilingG: lowestOver.yieldG,
      cleanBalancedG: cleanBalanced?.yieldG,
    };
  }

  // Tier 2: Cross-grind ratio-normalized over-extracted ceiling
  const overRatioCandidates = opts.ratioComparableShots.filter((s) => {
    if (!(s.tasteBalance === 'bitter' || s.tags.includes('astringent')) || s.doseG <= 0 || s.yieldG <= 0) {
      return false;
    }
    const sr = rOf(s);
    if (sr < opts.safeMin && s.tasteBalance !== 'bitter') return false;
    if (sr <= rCur + 0.04) return false;
    if (Math.abs(errOf(s)) > 3) return false;
    const sTime = new Date(s.timestamp).getTime();
    return !cleanBalancedRatio.some(
      (b) => rOf(b) >= sr - 0.02 && new Date(b.timestamp).getTime() > sTime,
    );
  });
  const lowestOverRatioShot = overRatioCandidates.sort((a, b) => rOf(a) - rOf(b))[0];

  if (lowestOverRatioShot) {
    const overCeilingRatio = rOf(lowestOverRatioShot);
    const projectedOverG = Number((overCeilingRatio * shot.doseG).toFixed(1));
    if (projectedOverG - shot.yieldG < 2) {
      return {
        kind: 'narrow-bracket',
        overCeilingRatio,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    const rawMid = Math.round((shot.yieldG + projectedOverG) / 2);
    if (rawMid < roundedYieldG + 2) {
      return {
        kind: 'narrow-bracket',
        overCeilingRatio,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    const targetYieldG = Math.min(rawMid, maxAllowedYieldG);
    if (targetYieldG < roundedYieldG + 2) {
      return {
        kind: 'at-limit',
        overCeilingRatio,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    return {
      kind: 'bisect',
      targetYieldG,
      overCeilingRatio,
      cleanBalancedG: cleanBalanced?.yieldG,
    };
  }

  if (headroomG < 2) {
    return { kind: 'at-limit', cleanBalancedG: cleanBalanced?.yieldG };
  }

  const maxSingleExtendG = Math.min(maxAllowedYieldG, roundedYieldG + 5);
  const computed = Math.round(shot.doseG * clamp(rCur + opts.stepR, opts.minExtendR, opts.effectiveCap));
  const targetYieldG = Math.min(computed, maxSingleExtendG);
  if (targetYieldG < roundedYieldG + 2) {
    return { kind: 'at-limit', cleanBalancedG: cleanBalanced?.yieldG };
  }
  return { kind: 'step', targetYieldG, cleanBalancedG: cleanBalanced?.yieldG };
}

export function getDialInAdvice(
  shot: Shot,
  bean: Bean | undefined,
  equipment: EquipmentSetup | null,
  lang: Language,
  beanHistory: Shot[] = [],
): CoachAdvice {
  const grinderName = equipment?.grinder.model ?? 'Grinder';
  const dialMin = equipment?.grinder.dialMin ?? 0;
  const dialMax = equipment?.grinder.dialMax ?? 100;
  const step = Math.max(0.05, equipment?.grinder.stepSize ?? 0.5);
  const micronsPerStep = Math.max(2, equipment?.grinder.micronsPerStep ?? 12);
  const maxSafeSteps = clamp(Math.round(72 / micronsPerStep), 2, micronsPerStep <= 8 ? 8 : 6);

  const portafilterMm = equipment?.machine.portafilterMm ?? 58;
  const maxPi = equipment?.machine.maxPreInfusionS ?? 10;
  const fixedTemp = equipment ? !equipment.machine.hasPid : false;
  const brewTemp = equipment?.machine.brewTempC ?? 93;

  const ratio = calcRatioNumber(shot.doseG, shot.yieldG) || 2.0;
  const isDark = bean?.roastLevel === 'dark' || bean?.roastLevel === 'medium-dark';
  const isLight = bean?.roastLevel === 'light';
  const hasRobusta = hasRobustaBlend(bean?.blendNote);
  const isDecaf = Boolean(bean?.isDecaf);
  const withMilk = shot.tags.includes('with-milk');

  const snapToGrinder = (val: number) => {
    const stepsFromMin = Math.round((val - dialMin) / step);
    const snapped = dialMin + stepsFromMin * step;
    return clamp(Number(snapped.toFixed(3)), dialMin, dialMax);
  };

  const moveGrind = (stepsDelta: number) => {
    const capped = clamp(stepsDelta, -maxSafeSteps, maxSafeSteps);
    return snapToGrinder(shot.grindSetting + capped * step);
  };

  const doseRelativeYieldFloor = Math.max(8, Math.round(shot.doseG * 1.4));
  const finer1 = moveGrind(-1);
  const coarser1 = moveGrind(1);
  const canGrindFiner = finer1 < shot.grindSetting - EPS;
  const canGrindCoarser = coarser1 > shot.grindSetting + EPS;
  const finerLimitMsgTr = `Öğütücü en ince sınırda (${formatGrind(shot.grindSetting, step)}) — dozu 0.5 g artırmayı veya öğütücü kalibrasyonunu (true zero) kontrol etmeyi deneyin.`;
  const finerLimitMsgEn = `Grinder is at its finest limit (${formatGrind(shot.grindSetting, step)}) — bump dose by 0.5 g or check burr calibration (true zero).`;
  const coarserLimitMsgTr = `Öğütücü en kalın sınırda (${formatGrind(shot.grindSetting, step)}) — dozu 0.5 g düşürmeyi veya öğütücü kalibrasyonunu (true zero) kontrol etmeyi deneyin.`;
  const coarserLimitMsgEn = `Grinder is at its coarsest limit (${formatGrind(shot.grindSetting, step)}) — drop dose by 0.5 g or check burr calibration (true zero).`;

  // Step 0: Strict causal history (only strictly earlier pulls of the same bean)
  const shotTimeMs = new Date(shot.timestamp).getTime();
  const priorSameBean = beanHistory
    .filter(
      (s) =>
        s.id !== shot.id &&
        s.beanId === shot.beanId &&
        new Date(s.timestamp).getTime() < shotTimeMs,
    )
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const targetTotalMid = computeTargetTotalTime(shot, bean);
  const timeError = shot.totalTimeS - targetTotalMid; // + too slow, - too fast
  const targetRounded = Math.round(targetTotalMid);

  // Strict ceteris paribus comparable history
  const comparableShots = priorSameBean.filter(
    (s) =>
      s.machineId === shot.machineId &&
      s.grinderId === shot.grinderId &&
      s.basket === shot.basket &&
      s.basket !== 'dual-wall' &&
      Math.abs(s.doseG - shot.doseG) <= 0.3 + EPS &&
      Math.abs(s.preInfusionS - shot.preInfusionS) <= 2 &&
      !isSuspectedChannel(s, computeTargetTotalTime(s, bean)),
  );
  const sameGrindComparable = comparableShots.filter(
    (s) => Math.abs(s.grindSetting - shot.grindSetting) < step * 0.5,
  );

  // Wider grind-local pool for ratio-normalized sweet-spot & sour/over bracketing (<= 25µm)
  const ratioComparableShots = priorSameBean.filter(
    (s) =>
      s.machineId === shot.machineId &&
      s.grinderId === shot.grinderId &&
      s.basket === shot.basket &&
      s.basket !== 'dual-wall' &&
      Math.abs(s.doseG - shot.doseG) <= 1.0 + EPS &&
      Math.abs(s.preInfusionS - shot.preInfusionS) <= 2 &&
      (Math.abs(s.grindSetting - shot.grindSetting) / step) * micronsPerStep <= 25 + 1e-6 &&
      !isSuspectedChannel(s, computeTargetTotalTime(s, bean)),
  );

  // Isolate taste-comparable history by milk context so milk shots never leak into straight-espresso bands/ceilings and vice versa
  const tasteSameGrindComparable = sameGrindComparable.filter(
    (s) => s.tags.includes('with-milk') === withMilk,
  );
  const tasteRatioComparableShots = ratioComparableShots.filter(
    (s) => s.tags.includes('with-milk') === withMilk,
  );

  const beanCoachBand = getAdaptiveRatioBand(bean, ratioComparableShots);
  const beanCoachBandBacked = !beanCoachBand.isProvisional && beanCoachBand.evidence >= 2;
  const coachBand = getAdaptiveRatioBand(bean, tasteRatioComparableShots);
  const coachBandBacked = !coachBand.isProvisional && coachBand.evidence >= 2;
  const { profile, effectiveCap, flexCap, downwardCap, provenOverCeilingRatio } =
    computeEffectiveRatioCap(
      bean,
      withMilk,
      priorSameBean,
      tasteRatioComparableShots,
      coachBand,
      coachBandBacked,
    );

  const yieldBaseOpts = {
    bean,
    ratioComparableShots: tasteRatioComparableShots,
    coachBand,
    coachBandBacked,
    doseRelativeYieldFloor,
    effectiveCap,
    safeMin: profile.safeMin,
    stepR: profile.defaultStepR,
    minExtendR: profile.minExtendRatio,
  };

  // Same-grind speed drift, dose drift & fresh-roast context notes (computed early for channeling/sour/shorten paths)
  const sameGrindPrev = comparableShots.find(
    (s) =>
      Math.abs(s.grindSetting - shot.grindSetting) < step * 0.5 &&
      Math.abs(s.yieldG - shot.yieldG) <= 3 &&
      shot.totalTimeS <= s.totalTimeS - 5,
  );
  let driftNote = '';
  if (sameGrindPrev) {
    const gapDays = daysBetween(sameGrindPrev.timestamp, shot.timestamp);
    if (gapDays >= 3) {
      driftNote =
        lang === 'tr'
          ? ` (Aynı öğütümde ${gapDays} gün sonra ${sameGrindPrev.totalTimeS - shot.totalTimeS} sn hızlandı — çekirdek gaz salımı nedeniyle 1 adım inceltebilirsiniz.)`
          : ` (Ran ${sameGrindPrev.totalTimeS - shot.totalTimeS} s faster at the same grind after ${gapDays}d — normal degassing; nudge 1 step finer.)`;
    } else {
      driftNote =
        lang === 'tr'
          ? ` (Aynı öğütümde önceki shottan ${sameGrindPrev.totalTimeS - shot.totalTimeS} sn daha hızlı — puck dağıtımını kontrol edin.)`
          : ` (Ran ${sameGrindPrev.totalTimeS - shot.totalTimeS} s faster than your recent pull at the same grind — check distribution/tamp consistency.)`;
    }
  }

  const doseDriftNote = buildDoseDriftNote(shot, bean, priorSameBean, {
    step,
    withMilk,
    effectiveCap,
    ratio,
    lang,
  });

  const roastAgeDays = getShotRoastAgeDays(bean, shot.timestamp);
  const freshRoastNote =
    roastAgeDays !== null && roastAgeDays <= 6 && !driftNote && !doseDriftNote
      ? lang === 'tr'
        ? ` (Not: çekirdek henüz ${roastAgeDays} günlük — taze kavrumdaki yoğun CO₂ eşit ıslanmayı zorlaştırıp ekşilik/kanallanma yaratabilir.)`
        : ` (Note: beans are only ${roastAgeDays}d off roast — heavy CO₂ can cause uneven extraction and channeling.)`
      : '';

  // Step 1: Dual-wall pressurized basket gate
  if (shot.basket === 'dual-wall') {
    if (timeError >= 8 || shot.tags.includes('choked')) {
      const nextG = moveGrind(2);
      const delta = nextG - shot.grindSetting;
      const canCoarsenDw = delta > EPS;
      return lang === 'tr'
        ? {
            headline: `Basınçlı sepette yavaş akış (${shot.totalTimeS} sn)`,
            suggestion: canCoarsenDw
              ? `${grinderName} ayarını ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırın. Taze çekirdek için tek duvarlı (2-Cup) sepete geçmek çok daha tutarlı sonuç verir.`
              : `${coarserLimitMsgTr} Taze çekirdek için tek duvarlı (2-Cup) sepete geçmek çok daha tutarlı sonuç verir.`,
            severity: 'adjust',
          }
        : {
            headline: `Slow flow in dual-wall basket (${shot.totalTimeS} s)`,
            suggestion: canCoarsenDw
              ? `Coarsen to ${grinderName} ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}). For fresh beans, switching to a single-wall (2-Cup) basket gives much cleaner dial-in control.`
              : `${coarserLimitMsgEn} For fresh beans, switching to a single-wall (2-Cup) basket gives much cleaner dial-in control.`,
            severity: 'adjust',
          };
    }
    if (timeError <= -6 || shot.tags.includes('gushed')) {
      const nextG = moveGrind(-2);
      const delta = nextG - shot.grindSetting;
      const canFinerDw = delta < -EPS;
      return lang === 'tr'
        ? {
            headline: `Basınçlı sepette hızlı akış (${shot.totalTimeS} sn)`,
            suggestion: canFinerDw
              ? `${grinderName} ayarını ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}) inceltin veya tek duvarlı sepete geçin.`
              : `${finerLimitMsgTr} Alternatif olarak tek duvarlı sepete geçin.`,
            severity: 'adjust',
          }
        : {
            headline: `Fast flow in dual-wall basket (${shot.totalTimeS} s)`,
            suggestion: canFinerDw
              ? `Grind finer to ${grinderName} ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}), or switch to a single-wall basket.`
              : `${finerLimitMsgEn} Or switch to a single-wall basket.`,
            severity: 'adjust',
          };
    }
  }

  // Step 2: Channeling & Monotonicity Inversion Gate (before grind math!)
  const prevComparable = comparableShots[0];
  const prevTimeError = prevComparable
    ? prevComparable.totalTimeS - computeTargetTotalTime(prevComparable, bean)
    : 0;
  const isInversion =
    Boolean(prevComparable) &&
    prevComparable.grindSetting > shot.grindSetting &&
    timeError <= prevTimeError - 5 &&
    (shot.tasteBalance === 'sour' || shot.tags.includes('astringent'));

  if (isInversion && prevComparable) {
    const revertG = snapToGrinder(prevComparable.grindSetting);
      return lang === 'tr'
        ? {
            headline: `Kanallanma şüphesi — daha ince öğütüm süreyi kısalttı (${shot.totalTimeS} sn)`,
            suggestion: `Daha ince öğütmek puck’ı çatlatıp akışı hızlandırmış görünüyor (önceki: ${formatGrind(prevComparable.grindSetting, step)} → ${prevComparable.totalTimeS} sn). Daha fazla inceltmeyin; ${grinderName} ${formatGrind(revertG, step)} ayarına dönüp WDT ve düz tamp ile tekrar deneyin.${freshRoastNote}`,
            severity: 'warning',
          }
        : {
            headline: `Channeling suspected — grinding finer ran faster (${shot.totalTimeS} s)`,
            suggestion: `Going finer likely fractured the puck (prior: ${formatGrind(prevComparable.grindSetting, step)} → ${prevComparable.totalTimeS} s). Do NOT grind finer — step back toward ${grinderName} ${formatGrind(revertG, step)} and focus on WDT & level tamping.${freshRoastNote}`,
            severity: 'warning',
          };
  }

  if (isSuspectedChannel(shot, targetTotalMid)) {
    const isChokedChannel = timeError >= 10;
    const coarserG = moveGrind(2);
    const delta = coarserG - shot.grindSetting;
    const canCoarsenChannel = delta > EPS;
    const headroomTipEn =
      portafilterMm <= 54 && shot.basket === '2-cup' && shot.doseG >= 18
        ? ' Also check 54mm basket headspace (try 17.0 g).'
        : '';
    const headroomTipTr =
      portafilterMm <= 54 && shot.basket === '2-cup' && shot.doseG >= 18
        ? ' 54mm sepette duş başlığı boşluğunu da kontrol edin (17.0 g deneyin).'
        : '';

    return lang === 'tr'
      ? {
          headline: isChokedChannel
            ? `Tıkanma + kanallanma belirtisi (${shot.totalTimeS} sn)`
            : `Erken ilk damla (${shot.firstDripS} sn) — kanallanma şüphesi`,
          suggestion: isChokedChannel
            ? canCoarsenChannel
              ? `Süre uzun ama tat ekşi/buruk — puck içinde kanal açılmış olabilir. ${grinderName} ayarını ${formatGrind(coarserG, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırıp WDT + düz tamp yapın.${headroomTipTr}${freshRoastNote}`
              : `Süre uzun ama tat ekşi/buruk — puck içinde kanal açılmış olabilir. ${coarserLimitMsgTr} WDT + düz tamp yapın.${headroomTipTr}${freshRoastNote}`
            : `Öğütümü hemen değiştirmeden önce WDT ve düz tamp ile puck hazırlığını iyileştirin; ilk damla ${shot.firstDripS} sn’de geldi.${headroomTipTr}${freshRoastNote}`,
          severity: 'warning',
        }
      : {
          headline: isChokedChannel
            ? `Choked-channeling detected (${shot.totalTimeS} s)`
            : `Early first drip (${shot.firstDripS} s) — channeling suspected`,
          suggestion: isChokedChannel
            ? canCoarsenChannel
              ? `Long time with sour/astringent taste points to puck fracture. Coarsen to ${grinderName} ${formatGrind(coarserG, step)} (${formatDeltaGrind(delta, step)}) and tighten WDT + level tamping.${headroomTipEn}${freshRoastNote}`
              : `Long time with sour/astringent taste points to puck fracture. ${coarserLimitMsgEn} Tighten WDT + level tamping.${headroomTipEn}${freshRoastNote}`
            : `Focus on WDT & level tamping before chasing grind — first drip appeared early at ${shot.firstDripS} s.${headroomTipEn}${freshRoastNote}`,
          severity: 'warning',
        };
  }

  // Step 3: 3-Tier Bounded Grind Solver (Tier A Bracket -> Tier B Empirical -> Tier C Nonlinear Physics)
  const solveNextGrind = (
    forcedDirection?: -1 | 1,
  ): { nextGrind: number; method: 'bracket' | 'empirical' | 'physics' } => {
    const errOf = (s: Shot) => s.totalTimeS - computeTargetTotalTime(s, bean);
    const desiredSign = forcedDirection ?? Math.sign(timeError);
    const tagConflictsTime =
      desiredSign !== 0 && Math.sign(timeError) !== 0 && Math.sign(timeError) !== desiredSign;
    const alignedError = tagConflictsTime ? 0 : timeError;
    const allClean = tagConflictsTime ? [...comparableShots] : [shot, ...comparableShots];

    const enforceDirection = (candidate: number): { next: number; overridden: boolean } => {
      if (desiredSign === 0) return { next: candidate, overridden: false };
      const rawDeltaSteps = Math.round((candidate - shot.grindSetting) / step);
      if (Math.sign(rawDeltaSteps) !== desiredSign) {
        return { next: moveGrind(desiredSign), overridden: true };
      }
      if (Math.abs(rawDeltaSteps) > maxSafeSteps) {
        return { next: moveGrind(desiredSign * maxSafeSteps), overridden: false };
      }
      return { next: candidate, overridden: false };
    };

    // Tier A: Damped Secant Bracket Bisection (tightest slow & fast pulls around target)
    const slowCandidates = allClean.filter((s) => errOf(s) > 2);
    const fastCandidates = allClean.filter((s) => errOf(s) < -2);

    if (slowCandidates.length > 0 && fastCandidates.length > 0) {
      // Highest grind (coarsest) among slow shots, lowest grind (finest) among fast shots
      const bestSlow = [...slowCandidates].sort((a, b) => b.grindSetting - a.grindSetting)[0];
      const bestFast = [...fastCandidates].sort((a, b) => a.grindSetting - b.grindSetting)[0];

      const gSpan = bestFast.grindSetting - bestSlow.grindSetting;
      const tSpan = errOf(bestSlow) - errOf(bestFast);

      if (gSpan > step * 0.5 && tSpan >= 5 && gSpan / step <= maxSafeSteps * 2.5) {
        const w = clamp((0 - errOf(bestFast)) / tSpan, 0.25, 0.75);
        const rawTarget = bestFast.grindSetting - w * gSpan;
        const { next, overridden } = enforceDirection(snapToGrinder(rawTarget));
        return { nextGrind: next, method: overridden ? 'physics' : 'bracket' };
      }
    }

    // Tier B: Clamped Empirical Sensitivity (2+ comparable shots spanning >= 2 steps)
    const minSpan = Math.max(step * 2, (18 / micronsPerStep) * step);
    if (allClean.length >= 2) {
      const sortedByGrind = [...allClean].sort((a, b) => a.grindSetting - b.grindSetting);
      const finest = sortedByGrind[0];
      const coarsest = sortedByGrind[sortedByGrind.length - 1];
      const gSpan = coarsest.grindSetting - finest.grindSetting;
      const tSpan = errOf(finest) - errOf(coarsest);

      if (gSpan >= minSpan && tSpan >= 3) {
        const rawSecPerStep = tSpan / (gSpan / step);
        const secPerStep = clamp(rawSecPerStep, 0.15 * micronsPerStep, 0.65 * micronsPerStep);
        const effError = compressTimeError(alignedError);
        const stepsNeeded = Math.round(effError / secPerStep);
        const signedSteps =
          stepsNeeded === 0 ? desiredSign : clamp(stepsNeeded, -maxSafeSteps, maxSafeSteps);
        const { next, overridden } = enforceDirection(moveGrind(signedSteps));
        return { nextGrind: next, method: overridden ? 'physics' : 'empirical' };
      }
    }

    // Tier C: Nonlinear Micron-Aware Physics Prior
    const effError = compressTimeError(alignedError);
    const umPerSec = desiredSign > 0 ? 3.2 : 2.8;
    const rawSteps = Math.round((Math.abs(effError) * umPerSec) / micronsPerStep);
    const stepsDelta = desiredSign * clamp(rawSteps, 1, maxSafeSteps);
    return { nextGrind: moveGrind(stepsDelta), method: 'physics' };
  };

  // Step 5: Taste-over-Stopwatch — Balanced + 8-10/10 + no defect tags always wins over time warnings
  if (shot.tasteBalance === 'balanced' && shot.rating >= 8 && !hasDefectTag(shot)) {
    const allowTighter18 = !(beanCoachBandBacked && beanCoachBand.minRatio > 1.85);
    const milkPolishEn =
      allowTighter18 && isDark && withMilk && ratio > 2.15 && shot.rating <= 8
        ? ` For extra punch in milk, you could also test a tighter 1:1.8 (${Math.max(doseRelativeYieldFloor, Math.round(shot.doseG * 1.8))} g).`
        : '';
    const milkPolishTr =
      allowTighter18 && isDark && withMilk && ratio > 2.15 && shot.rating <= 8
        ? ` Sütlü içecekte daha yoğun gövde için 1:1.8 (${Math.max(doseRelativeYieldFloor, Math.round(shot.doseG * 1.8))} g) de deneyebilirsin.`
        : '';

    const turboNoteEn =
      timeError <= -5
        ? ` (Fast turbo-style pull at ${shot.totalTimeS} s — if you want thicker body, try ${
            canGrindFiner
              ? `${formatGrind(finer1, step)}${allowTighter18 ? ' or a shorter 1:1.8 yield' : ''}`
              : allowTighter18
                ? 'a shorter 1:1.8 yield'
                : 'bumping dose by 0.5 g'
          }.)`
        : '';
    const turboNoteTr =
      timeError <= -5
        ? ` (${shot.totalTimeS} sn ile hızlı/turbo tarzı akış — daha yoğun gövde istersen ${
            canGrindFiner
              ? `${formatGrind(finer1, step)}${allowTighter18 ? ' veya 1:1.8 oranı' : ''}`
              : allowTighter18
                ? '1:1.8 oranı'
                : 'dozu 0.5 g artırmayı'
          } deneyebilirsin.)`
        : '';

    return lang === 'tr'
      ? {
          headline: 'Tatlı noktaya ulaştın!',
          suggestion: `Bu reçeteyi (${grinderName} ${formatGrind(shot.grindSetting, step)} · ${shot.doseG}g→${shot.yieldG}g · ${shot.preInfusionS}sn ÖD · ${shot.totalTimeS}sn) çekirdek tablosunda sabitleyip tek dokunuşla tekrarlayabilirsin.${turboNoteTr}${milkPolishTr}${driftNote}`,
          severity: 'good',
        }
      : {
          headline: 'Dialed in — Sweet Spot!',
          suggestion: `Pin this recipe (${grinderName} ${formatGrind(shot.grindSetting, step)} · ${shot.doseG}g→${shot.yieldG}g · ${shot.preInfusionS}s PI · ${shot.totalTimeS}s) in the bean table and use 1-tap Repeat.${turboNoteEn}${milkPolishEn}${driftNote}`,
          severity: 'good',
        };
  }

  // Step 6: Choked / Severely Slow Shot
  if (shot.tags.includes('choked') || timeError >= 12) {
    const { nextGrind, method } = solveNextGrind(1);
    const delta = nextGrind - shot.grindSetting;
    const canCoarsenChoked = delta > EPS;
    const is54mmDarkOverfill =
      portafilterMm <= 54 && shot.basket === '2-cup' && shot.doseG >= 18 && isDark;
    const overfillNoteEn = is54mmDarkOverfill
      ? ` With dark roast in a ${portafilterMm}mm basket, ${shot.doseG} g can press against the shower screen — also try dropping dose to ${Math.max(15, Number((shot.doseG - 1).toFixed(1)))} g.`
      : '';
    const overfillNoteTr = is54mmDarkOverfill
      ? ` ${portafilterMm}mm sepette koyu kavrum ${shot.doseG} g duş başlığına değebilir — dozu ${Math.max(15, Number((shot.doseG - 1).toFixed(1)))} g’a düşürmeyi de deneyin.`
      : '';
    const methodBadgeEn =
      method === 'bracket'
        ? ' (interpolated from your recent pulls)'
        : method === 'empirical'
          ? ' (calibrated from this bean’s history)'
          : '';
    const methodBadgeTr =
      method === 'bracket'
        ? ' (önceki shot aralığınızdan hesaplandı)'
        : method === 'empirical'
          ? ' (bu çekirdeğin geçmişine göre kalibre edildi)'
          : '';

    return lang === 'tr'
      ? {
          headline: `Çok yavaş / tıkandı (${shot.totalTimeS} sn · hedef ~${targetRounded} sn)`,
          suggestion: canCoarsenChoked
            ? `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırın${methodBadgeTr}.${overfillNoteTr}`
            : `${coarserLimitMsgTr}${overfillNoteTr}`,
          severity: 'warning',
        }
      : {
          headline: `Choked / too slow (${shot.totalTimeS} s · target ~${targetRounded} s)`,
          suggestion: canCoarsenChoked
            ? `Jump coarser to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)})${methodBadgeEn}.${overfillNoteEn}`
            : `${coarserLimitMsgEn}${overfillNoteEn}`,
          severity: 'warning',
        };
  }

  // Step 6: Gushed / Severely Fast Shot
  if (shot.tags.includes('gushed') || timeError <= -8) {
    if (shot.tasteBalance === 'bitter') {
      const yieldRes =
        ratio > 1.95
          ? resolveYieldTarget(shot, 'shorten', tasteSameGrindComparable, {
              ...yieldBaseOpts,
              stepMode: 'standard',
            })
          : null;

      const yieldClauseTr =
        yieldRes &&
        (yieldRes.kind === 'bisect' || yieldRes.kind === 'step') &&
        yieldRes.targetYieldG !== undefined
          ? ` ve çıktıyı ${yieldRes.targetYieldG} g’a (1:${(yieldRes.targetYieldG / shot.doseG).toFixed(1)}) kısaltın${
              yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'tr') : ''
            }`
          : '';
      const yieldClauseEn =
        yieldRes &&
        (yieldRes.kind === 'bisect' || yieldRes.kind === 'step') &&
        yieldRes.targetYieldG !== undefined
          ? ` and shorten yield to ${yieldRes.targetYieldG} g (1:${(yieldRes.targetYieldG / shot.doseG).toFixed(1)})${
              yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'en') : ''
            }`
          : '';

      return lang === 'tr'
        ? {
            headline: `Hızlı aktı ama acı/buruk (${shot.totalTimeS} sn · hedef ~${targetRounded} sn)`,
            suggestion: `Hızlı akışa rağmen acılık kanallanma veya yüksek oranda fazla ekstraksiyon işaretidir — daha ince öğütmeyin ya da ön demlemeyi uzatmayın. WDT ve düz tamp ile puck hazırlığına odaklanın${yieldClauseTr}.${driftNote}${doseDriftNote}`,
            severity: 'warning',
          }
        : {
            headline: `Ran fast yet tasted bitter (${shot.totalTimeS} s · target ~${targetRounded} s)`,
            suggestion: `Fast flow with bitter taste points to channeling or high-ratio over-extraction — do NOT grind finer or extend pre-infusion. Focus on WDT and level tamping${yieldClauseEn}.${driftNote}${doseDriftNote}`,
            severity: 'warning',
          };
    }

    const { nextGrind, method } = solveNextGrind(-1);
    const delta = nextGrind - shot.grindSetting;
    const canFinerGushed = delta < -EPS;
    const suggestedPi = computeExtendedPi(shot.preInfusionS, 2, maxPi, 7);
    const methodBadgeEn =
      method === 'bracket'
        ? ' (interpolated from your recent pulls)'
        : method === 'empirical'
          ? ' (calibrated from this bean’s history)'
          : '';
    const methodBadgeTr =
      method === 'bracket'
        ? ' (önceki shot aralığınızdan hesaplandı)'
        : method === 'empirical'
          ? ' (bu çekirdeğin geçmişine göre kalibre edildi)'
          : '';

    return lang === 'tr'
      ? {
          headline: `Çok hızlı aktı (${shot.totalTimeS} sn · hedef ~${targetRounded} sn)`,
          suggestion: canFinerGushed
            ? `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) inceltin${methodBadgeTr}${
                isDecaf ? ' (kafeinsiz çekirdekler genelde daha ince öğütüm ister)' : ''
              }.${suggestedPi !== null ? ` (Sonraki shotta hâlâ hızlıysa ön demlemeyi ${suggestedPi} sn deneyin.)` : ''}${driftNote}${freshRoastNote}`
            : `${finerLimitMsgTr}${suggestedPi !== null ? ` (Sonraki shotta hâlâ hızlıysa ön demlemeyi ${suggestedPi} sn deneyin.)` : ''}${driftNote}${freshRoastNote}`,
          severity: 'warning',
        }
      : {
          headline: `Shot ran very fast (${shot.totalTimeS} s · target ~${targetRounded} s)`,
          suggestion: canFinerGushed
            ? `Grind finer to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)})${methodBadgeEn}${
                isDecaf ? ' (decaf typically needs a finer grind)' : ''
              }.${suggestedPi !== null ? ` (If still fast next pull, then try ${suggestedPi} s pre-infusion.)` : ''}${driftNote}${freshRoastNote}`
            : `${finerLimitMsgEn}${suggestedPi !== null ? ` (If still fast next pull, then try ${suggestedPi} s pre-infusion.)` : ''}${driftNote}${freshRoastNote}`,
          severity: 'warning',
        };
  }

  // Step 7: Balanced with defect tags or <= 7/10 — targeted polish
  if (shot.tasteBalance === 'balanced') {
    if (shot.tags.includes('astringent')) {
      // Proven sweet-spot guard: repeated clean balanced pulls at this ratio -> micro-channeling, NOT over-long ratio
      const nearbyCleanCount = tasteRatioComparableShots.filter(
        (s) =>
          s.tasteBalance === 'balanced' &&
          !hasDefectTag(s) &&
          s.doseG > 0 &&
          s.yieldG > 0 &&
          Math.abs(calcRatioNumber(s.doseG, s.yieldG) - ratio) <= 0.08 + 1e-6,
      ).length;

      if (coachBandBacked && ratio <= coachBand.targetRatio + 0.06 && nearbyCleanCount >= 2) {
        const ratioText = `1:${ratio.toFixed(1)}`;
        if (timeError >= 4 && canGrindCoarser) {
          const delta1 = coarser1 - shot.grindSetting;
          return lang === 'tr'
            ? {
                headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
                suggestion: `${ratioText} oranı bu çekirdekte daha önce dengeli sonuç verdi — çıktıyı kısaltmayın; ${grinderName} ayarını ${formatGrind(coarser1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırıp WDT ve düz tamp ile mikro kanallanmayı önleyin.${driftNote}`,
                severity: 'adjust',
              }
            : {
                headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
                suggestion: `${ratioText} has repeatedly tasted balanced on this bean — keep your yield steady; coarsen ${grinderName} to ${formatGrind(coarser1, step)} (${formatDeltaGrind(delta1, step)}) and tighten WDT + level tamping.${driftNote}`,
                severity: 'adjust',
              };
        }

        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `${ratioText} oranı bu çekirdekte daha önce dengeli sonuç verdi — çıktıyı kısaltmayın; mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın.${driftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `${ratioText} has repeatedly tasted balanced on this bean — keep your yield steady and focus on WDT and level tamping to eliminate micro-channeling.${driftNote}`,
              severity: 'adjust',
            };
      }

      // Low-ratio astringency guard: never shorten yield when already below roast safeMin
      if (
        ratio < profile.safeMin &&
        (provenOverCeilingRatio === null || ratio < provenOverCeilingRatio - 0.02)
      ) {
        const ratio2 = ratio.toFixed(2);
        if (timeError >= 4 && canGrindCoarser) {
          const delta1 = coarser1 - shot.grindSetting;
          return lang === 'tr'
            ? {
                headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
                suggestion: `Oran henüz düşük (1:${ratio2}) — çıktıyı kısaltmayın. ${grinderName} ayarını ${formatGrind(coarser1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırıp WDT ve düz tamp ile kanallanmayı önleyin.${driftNote}`,
                severity: 'adjust',
              }
            : {
                headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
                suggestion: `Ratio is still low (1:${ratio2}) — do NOT shorten yield. Coarsen ${grinderName} to ${formatGrind(coarser1, step)} (${formatDeltaGrind(delta1, step)}) and tighten WDT + level tamping to eliminate channeling.${driftNote}`,
                severity: 'adjust',
              };
        }

        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `Oran henüz düşük (1:${ratio2}) — çıktıyı kısaltmayın. WDT ve düz tamp ile puck hazırlığına odaklanarak kanallanmayı önleyin.${driftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `Ratio is still low (1:${ratio2}) — do NOT shorten yield. Focus on WDT and level tamping to eliminate channeling.${driftNote}`,
              severity: 'adjust',
            };
      }

      const yieldRes = resolveYieldTarget(shot, 'shorten', tasteSameGrindComparable, {
        ...yieldBaseOpts,
        stepMode: 'gentle',
      });
      const shorterPi = computeShortenedPi(shot.preInfusionS, 2, 4);
      const piTr =
        shorterPi !== null
          ? ` (Sonraki shotta hâlâ buruksa ön demlemeyi ${shorterPi} sn’ye düşürün.)`
          : '';
      const piEn =
        shorterPi !== null
          ? ` (If still astringent next pull, then drop pre-infusion to ${shorterPi} s.)`
          : '';

      if (yieldRes.kind === 'narrow-bracket') {
        const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
        const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');
        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `Çıktı aralığı çok dar${floorNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın.${piTr}${driftNote}${doseDriftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `Yield window is very tight${floorNoteEn} — focus on WDT and level tamping to eliminate micro-channeling.${piEn}${driftNote}${doseDriftNote}`,
              severity: 'adjust',
            };
      }

      if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `Çıktıyı daha fazla kısaltmak yerine mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın.${piTr}${driftNote}${doseDriftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `Focus on WDT and level tamping to fix micro-channeling rather than cutting yield further.${piEn}${driftNote}${doseDriftNote}`,
              severity: 'adjust',
            };
      }

      const targetYield = yieldRes.targetYieldG;
      const ratioLabel = `1:${(targetYield / shot.doseG).toFixed(1)}`;
      const bracketNoteTr = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'tr') : '';
      const bracketNoteEn = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'en') : '';

      return lang === 'tr'
        ? {
            headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
            suggestion: `Burukluk hafif fazla ekstraksiyon veya mikro kanallanma işaretidir — çıktıyı uzatmayın; dozu sabit tutup ${targetYield} g’a (${ratioLabel}) kısaltın${bracketNoteTr}.${piTr}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
            suggestion: `Astringency points to slight over-extraction or micro-channeling — do NOT pull longer; keep dose steady and shorten yield to ${targetYield} g (${ratioLabel})${bracketNoteEn}.${piEn}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          };
    }

    if (shot.tags.includes('thin')) {
      const delta1 = finer1 - shot.grindSetting;
      return lang === 'tr'
        ? {
            headline: `Dengeli ama gövde ince (${shot.totalTimeS} sn)`,
            suggestion: canGrindFiner
              ? `Daha yoğun/şurupsu gövde için ${grinderName} ayarını ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}) inceltin veya çıktıyı 2–3 g kısaltın.${driftNote}`
              : `Daha yoğun/şurupsu gövde için çıktıyı 2–3 g kısaltın. ${finerLimitMsgTr}${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Balanced but thin body (${shot.totalTimeS} s)`,
            suggestion: canGrindFiner
              ? `For heavier, syrupy body, nudge ${grinderName} finer to ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}) or trim yield by 2–3 g.${driftNote}`
              : `For heavier, syrupy body, trim yield by 2–3 g. ${finerLimitMsgEn}${driftNote}`,
            severity: 'adjust',
          };
    }

    const nearCap = ratio >= effectiveCap - 0.05;
    const nearFloor = ratio <= profile.safeMin + 0.05;
    if (nearCap && !nearFloor) {
      return lang === 'tr'
        ? {
            headline: 'Dengeli — ufak ince ayar yapılabilir',
            suggestion: `Oran bu kavrumun üst sınırına yakın — daha yoğun gövde ve tatlılık için çıktıyı 2 g kısaltabilirsin.${driftNote}`,
            severity: 'good',
          }
        : {
            headline: 'Balanced — room to polish',
            suggestion: `Ratio is near the cap for this roast — keep grind steady and trim yield by 2 g for richer body and sweetness.${driftNote}`,
            severity: 'good',
          };
    }
    if (nearFloor && !nearCap) {
      return lang === 'tr'
        ? {
            headline: 'Dengeli — ufak ince ayar yapılabilir',
            suggestion: `Oran alt sınırda — daha açık ve tatlı profil için çıktıyı 2 g uzatabilirsin.${driftNote}`,
            severity: 'good',
          }
        : {
            headline: 'Balanced — room to polish',
            suggestion: `Ratio is near the lower band — keep grind steady and add 2 g for extra clarity and sweetness.${driftNote}`,
            severity: 'good',
          };
    }
    if (nearCap && nearFloor) {
      return lang === 'tr'
        ? {
            headline: 'Dengeli — ufak ince ayar yapılabilir',
            suggestion: `Oran güvenli bandın içinde — reçeteyi koruyup puck hazırlığında tutarlılığa odaklanabilirsin.${driftNote}`,
            severity: 'good',
          }
        : {
            headline: 'Balanced — room to polish',
            suggestion: `Ratio is right inside the safe band — keep the recipe steady and focus on repeatable puck prep.${driftNote}`,
            severity: 'good',
          };
    }

    return lang === 'tr'
      ? {
          headline: 'Dengeli — ufak ince ayar yapılabilir',
          suggestion: `Daha yoğun gövde için çıktıyı 2 g kısaltabilir, daha açık/tatlı profil için 2 g uzatabilirsin.${driftNote}`,
          severity: 'good',
        }
      : {
          headline: 'Balanced — room to polish',
          suggestion: `Keep grind steady: trim yield by 2 g for richer body, or add 2 g for extra clarity.${driftNote}`,
          severity: 'good',
        };
  }

  // Step 8: Sour / Under-extracted (in-band or moderately fast)
  if (shot.tasteBalance === 'sour') {
    // 1. Fast guard (PI- and ratio-normalized timeError <= -3)
    if (timeError <= -3) {
      const { nextGrind } = solveNextGrind(-1);
      const delta = nextGrind - shot.grindSetting;
      const canFinerSour = delta < -EPS;
      const nextPi = computeExtendedPi(shot.preInfusionS, 2, maxPi);
      return lang === 'tr'
        ? {
            headline: `Hızlı (${shot.totalTimeS} sn) ve ekşi`,
            suggestion: `${
              canFinerSour
                ? `${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) deneyin.`
                : finerLimitMsgTr
            }${
              nextPi !== null
                ? ` (Sonraki shotta hâlâ ekşiyse ön demlemeyi ${nextPi} sn’ye artırın.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Fast (${shot.totalTimeS} s) & sour`,
            suggestion: `${
              canFinerSour
                ? `Grind finer to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}).`
                : finerLimitMsgEn
            }${
              nextPi !== null
                ? ` (If still sour next pull, then extend pre-infusion to ${nextPi} s.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          };
    }

    const isSourAstringent = shot.tags.includes('astringent');
    const nextPi = computeExtendedPi(shot.preInfusionS, 2, maxPi);
    const delta1 = finer1 - shot.grindSetting;

    // 2. Sour + Astringent tag: NEVER extend!
    if (isSourAstringent && ratio < profile.safeMin) {
      const ratio2 = ratio.toFixed(2);
      return lang === 'tr'
        ? {
            headline: `Ekşi ve buruk (${shot.totalTimeS} sn) — kanallanma şüphesi`,
            suggestion: `Oran henüz düşük (1:${ratio2}) olmasına rağmen burukluk var — çıktıyı artırmayın. WDT ve düz tamp ile puck hazırlığına odaklanın.${driftNote}${freshRoastNote}`,
            severity: 'warning',
          }
        : {
            headline: `Sour & astringent (${shot.totalTimeS} s) — channeling suspected`,
            suggestion: `Astringency at a low ratio (1:${ratio2}) points to channeling — do NOT extend yield. Focus on WDT and level tamping.${driftNote}${freshRoastNote}`,
            severity: 'warning',
          };
    }

    const yieldRes = resolveYieldTarget(shot, 'extend', tasteSameGrindComparable, yieldBaseOpts);

    // 3. Cap Guard (sour + astringent at/above safeMin, ratio near/over cap, or < 2g headroom)
    if (isSourAstringent || ratio >= effectiveCap - 0.02 || yieldRes.kind === 'at-limit') {
      const pullBackG = computePullBackYieldG(
        shot,
        profile,
        doseRelativeYieldFloor,
        effectiveCap,
      );
      const canPullBack = pullBackG < shot.yieldG - EPS;
      const pullBackRatio = (pullBackG / shot.doseG).toFixed(2);
      const ratio2 = ratio.toFixed(2);
      const cap2 = effectiveCap.toFixed(2);
      const personalCapActive =
        provenOverCeilingRatio !== null &&
        downwardCap !== null &&
        downwardCap <= flexCap + EPS;
      const capRefNoteTr = personalCapActive
        ? ` (kişisel tavan: 1:${provenOverCeilingRatio.toFixed(2)} acı/buruk)`
        : '';
      const capRefNoteEn = personalCapActive
        ? ` (personal ceiling: 1:${provenOverCeilingRatio.toFixed(2)} bitter/astringent)`
        : '';

      // 3a. Milk soft cap: keep milk ratio punchy without false tannin warning
      if (
        withMilk &&
        !isSourAstringent &&
        !personalCapActive &&
        ratio < profile.unmilkedMaxSafeRatio
      ) {
        return lang === 'tr'
          ? {
              headline: `Sütlü oran sınırında (1:${ratio2} / ≤1:${cap2})`,
              suggestion: canGrindFiner
                ? `Süt dengesini korumak için hedef oranı 1:${cap2} altında tutuyoruz — öğütümü inceltin: ${grinderName} ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}).${driftNote}${freshRoastNote}`
                : `Süt dengesini korumak için hedef oranı 1:${cap2} altında tutuyoruz. ${finerLimitMsgTr}${driftNote}${freshRoastNote}`,
              severity: 'adjust',
            }
          : {
              headline: `At milk ratio cap (1:${ratio2} / ≤1:${cap2})`,
              suggestion: canGrindFiner
                ? `Keeping milk ratio at or under 1:${cap2} for balance — grind finer to ${grinderName} ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}).${driftNote}${freshRoastNote}`
                : `Keeping milk ratio at or under 1:${cap2} for balance. ${finerLimitMsgEn}${driftNote}${freshRoastNote}`,
              severity: 'adjust',
            };
      }

      // Guard low-dose tight-headroom shots below cap or yields already at floor (never falsely claim "At ratio cap" or pull back upward)
      const belowCapSmallDose =
        !isSourAstringent &&
        ratio < effectiveCap - 0.05 &&
        yieldRes.kind === 'at-limit';
      if (belowCapSmallDose || !canPullBack) {
        if (isSourAstringent) {
          return lang === 'tr'
            ? {
                headline: `Ekşi ve buruk (${shot.totalTimeS} sn) — kanallanma şüphesi`,
                suggestion: `Oran zaten düşük (1:${ratio2}) — çıktıyı değiştirmeden WDT ve düz tamp ile puck hazırlığına odaklanın.${driftNote}${freshRoastNote}`,
                severity: 'warning',
              }
            : {
                headline: `Sour & astringent (${shot.totalTimeS} s) — channeling suspected`,
                suggestion: `Yield is already at the lower limit (1:${ratio2}) — keep yield steady and focus on WDT and level tamping.${driftNote}${freshRoastNote}`,
                severity: 'warning',
              };
        }
        return lang === 'tr'
          ? {
              headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
              suggestion: canGrindFiner
                ? `Bu dozda tam gram uzatma payı kalmadı (1:${ratio2} / maks 1:${cap2}) — çıktıyı sabit tutup ${grinderName} ayarını ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}) inceltin.${driftNote}${freshRoastNote}`
                : `Bu dozda tam gram uzatma payı kalmadı (1:${ratio2} / maks 1:${cap2}) — çıktıyı sabit tutun. ${finerLimitMsgTr}${driftNote}${freshRoastNote}`,
              severity: 'adjust',
            }
          : {
              headline: `On-time (${shot.totalTimeS} s) but sour`,
              suggestion: canGrindFiner
                ? `Less than 2 g headroom remains at this dose (1:${ratio2} / max 1:${cap2}) — keep yield steady and nudge ${grinderName} finer to ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}).${driftNote}${freshRoastNote}`
                : `Less than 2 g headroom remains at this dose (1:${ratio2} / max 1:${cap2}) — keep yield steady. ${finerLimitMsgEn}${driftNote}${freshRoastNote}`,
              severity: 'adjust',
            };
      }

      // 3b. Decaf cap warning
      if (isDecaf) {
        return lang === 'tr'
          ? {
              headline: `Decaf oran tavanında (1:${ratio2} / maks 1:${cap2})`,
              suggestion: `Kafeinsiz çekirdek daha gözenekli olduğu ve fazla ince toz (fines) ürettiği için kanallanma riski yüksektir${capRefNoteTr}. WDT ve düz tamp uygulayıp çıktıyı ${pullBackG} g’a (1:${pullBackRatio}) geri çekin.${driftNote}${doseDriftNote}${freshRoastNote}`,
              severity: 'warning',
            }
          : {
              headline: `At decaf ratio cap (1:${ratio2} / max 1:${cap2})`,
              suggestion: `Decaf beans are more porous and produce more fines, raising channeling and over-extraction risk${capRefNoteEn}. Tighten WDT + level tamping and pull back yield to ${pullBackG} g (1:${pullBackRatio}).${driftNote}${doseDriftNote}${freshRoastNote}`,
              severity: 'warning',
            };
      }

      // 3c. Standard Roast / Personal Cap (Apas disambiguation) or sour+astringent below cap
      const belowRoastCap =
        isSourAstringent && ratio < effectiveCap - 0.02 && yieldRes.kind !== 'at-limit';
      const capSeverity: CoachAdvice['severity'] =
        ratio >= profile.riskRatio ? 'warning' : 'adjust';

      const lemonyAltTr = canGrindFiner
        ? `Eğer gerçekten limonumsu ekşilikse, güvenli bant çıktısında ${grinderName} ayarını ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}) inceltin${
            nextPi !== null
              ? ` veya portafiltre ön ısıtmasını / ön demlemeyi ${nextPi} sn’ye artırın`
              : ' veya portafiltre ön ısıtmasını artırın'
          }.`
        : `Eğer gerçekten limonumsu ekşilikse, ${finerLimitMsgTr} Ayrıca portafiltre ön ısıtmasını artırabilirsiniz.`;
      const lemonyAltEn = canGrindFiner
        ? `If truly lemony sour, nudge ${grinderName} finer to ${formatGrind(finer1, step)} (${formatDeltaGrind(delta1, step)}) at the safe-band yield${
            nextPi !== null
              ? ` or boost pre-heat / pre-infusion to ${nextPi} s`
              : ' or boost portafilter pre-heat'
          }.`
        : `If truly lemony sour, ${finerLimitMsgEn} You can also boost portafilter pre-heat.`;

      return lang === 'tr'
        ? {
            headline: belowRoastCap
              ? `Ekşi ve buruk (1:${ratio2}) — ekşi mi, kuru mu?`
              : `Oran tavanında (1:${ratio2} / maks 1:${cap2}) — ekşi mi, buruk mu?`,
            suggestion: `${
              belowRoastCap
                ? `Kavrum tavanının altında olsanız da (1:${ratio2} vs 1:${cap2})${capRefNoteTr} burukluk işaretlendiği için çıktıyı artırmayın.`
                : `Bu kavrum için oran tavanındasınız (1:${ratio2} vs 1:${cap2})${capRefNoteTr}.`
            } Hissedilen tat dil yanlarında limonumsu bir ekşilik mi, yoksa dil üstünde kuru/buruk (çay gibi) bir his mi? Varsayılan olarak öğütümü sabit tutup çıktıyı ${pullBackG} g’a (1:${pullBackRatio}) geri çekin. ${lemonyAltTr}${driftNote}${doseDriftNote}${freshRoastNote}`,
            severity: capSeverity,
          }
        : {
            headline: belowRoastCap
              ? `Sour & astringent (1:${ratio2}) — sour or dry?`
              : `At ratio cap (1:${ratio2} / max 1:${cap2}) — sour or astringent?`,
            suggestion: `${
              belowRoastCap
                ? `Astringency was tagged even below the roast cap (1:${ratio2} vs 1:${cap2})${capRefNoteEn}, so do NOT extend yield.`
                : `You are at the ratio cap for this roast (1:${ratio2} vs 1:${cap2})${capRefNoteEn}.`
            } Is the taste lemony sour on the sides of your tongue, or dry/tea-like astringent across the surface? Default: keep grind steady and pull back yield to ${pullBackG} g (1:${pullBackRatio}). ${lemonyAltEn}${driftNote}${doseDriftNote}${freshRoastNote}`,
            severity: capSeverity,
          };
    }

    // 4. Narrow bracket
    if (yieldRes.kind === 'narrow-bracket') {
      const ceilNoteTr = formatOverCeilingNote(yieldRes, 'tr', true);
      const ceilNoteEn = formatOverCeilingNote(yieldRes, 'en', true);
      return lang === 'tr'
        ? {
            headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
            suggestion: `Çıktı aralığı çok dar${ceilNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın.${
              nextPi !== null
                ? ` (Sonraki shotta hâlâ ekşiyse ön demlemeyi ${nextPi} sn’ye artırın.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          }
        : {
            headline: `On-time (${shot.totalTimeS} s) but sour`,
            suggestion: `Yield window is very tight${ceilNoteEn} — focus on WDT and level tamping to fix micro-channeling.${
              nextPi !== null
                ? ` (If still sour next pull, then extend pre-infusion to ${nextPi} s.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          };
    }

    const longerYield = yieldRes.targetYieldG!;
    const bracketNoteTr = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'tr', false) : '';
    const bracketNoteEn = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'en', false) : '';

    // 5. Safe Yield Extension (Light + Fixed Temp & Standard)
    if (isLight && fixedTemp) {
      return lang === 'tr'
        ? {
            headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
            suggestion: `Sabit ~${brewTemp} °C sıcaklıkta açık kavrum için öğütümü koruyup çıktıyı ${longerYield} g’a (1:${(longerYield / shot.doseG).toFixed(1)}) uzatın${bracketNoteTr}.${
              nextPi !== null
                ? ` (Sonraki shotta hâlâ ekşiyse ön demlemeyi ${nextPi} sn’ye artırın.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          }
        : {
            headline: `On-time (${shot.totalTimeS} s) but sour`,
            suggestion: `With fixed ~${brewTemp} °C on a light roast, keep grind steady and push yield to ${longerYield} g (1:${(longerYield / shot.doseG).toFixed(1)})${bracketNoteEn}.${
              nextPi !== null
                ? ` (If still sour next pull, then extend pre-infusion to ${nextPi} s.)`
                : ''
            }${driftNote}${freshRoastNote}`,
            severity: 'adjust',
          };
    }

    return lang === 'tr'
      ? {
          headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
          suggestion: `Öğütümü koruyup çıktıyı ${longerYield} g’a (1:${(longerYield / shot.doseG).toFixed(1)}) uzatarak ekstraksiyonu artırın${bracketNoteTr}.${driftNote}${freshRoastNote}`,
          severity: 'adjust',
        }
      : {
          headline: `On-time (${shot.totalTimeS} s) but sour`,
          suggestion: `Keep grind steady and pull longer to ${longerYield} g (1:${(longerYield / shot.doseG).toFixed(1)}) to boost extraction${bracketNoteEn}.${driftNote}${freshRoastNote}`,
          severity: 'adjust',
        };
  }

  // Step 9: Bitter / Over-extracted
  if ((isDark || hasRobusta) && timeError < 4 && ratio > 1.85) {
    const stepMode = ratio <= profile.safeMax + 0.25 ? 'gentle' : 'standard';
    const yieldRes = resolveYieldTarget(shot, 'shorten', tasteSameGrindComparable, {
      ...yieldBaseOpts,
      stepMode,
    });
    const shorterPi = computeShortenedPi(shot.preInfusionS, 1, 3);
    const canCoarsenDark = timeError > -3;
    const piTr =
      shorterPi !== null
        ? ` (Sonraki shotta hâlâ acıysa ön demlemeyi ${shorterPi} sn’ye düşürün.)`
        : '';
    const piEn =
      shorterPi !== null
        ? ` (If still bitter next pull, then drop pre-infusion to ${shorterPi} s.)`
        : '';

    if (yieldRes.kind === 'narrow-bracket') {
      const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
      const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');

      return lang === 'tr'
        ? {
            headline: `Koyu kavrum ${shot.totalTimeS} sn’de acı geldi`,
            suggestion: `Çıktı aralığı çok dar${floorNoteTr} — WDT ve düz tamp ile puck hazırlığına odaklanın.${piTr}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
            suggestion: `Yield window is very tight${floorNoteEn} — focus on WDT and level tamping.${piEn}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          };
    }

    if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
      const coarseDelta = coarser1 - shot.grindSetting;
      const trAction = canCoarsenDark
        ? canGrindCoarser
          ? `${grinderName} ${formatGrind(coarser1, step)} (${formatDeltaGrind(coarseDelta, step)}) kalınlaştırın.`
          : coarserLimitMsgTr
        : `Öğütümü kalınlaştırmadan önce WDT ve düz tamp ile kanallanmayı önleyin.`;
      const enAction = canCoarsenDark
        ? canGrindCoarser
          ? `Coarsen to ${grinderName} ${formatGrind(coarser1, step)} (${formatDeltaGrind(coarseDelta, step)}).`
          : coarserLimitMsgEn
        : `Focus on WDT and level tamping to stop channeling rather than coarsening.`;

      return lang === 'tr'
        ? {
            headline: `Koyu kavrum ${shot.totalTimeS} sn’de acı geldi`,
            suggestion: `${trAction}${piTr}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
            suggestion: `${enAction}${piEn}${driftNote}${doseDriftNote}`,
            severity: 'adjust',
          };
    }

    const shorterYield = yieldRes.targetYieldG;
    const ratioLabel = `1:${(shorterYield / shot.doseG).toFixed(1)}`;
    const bracketNoteTr = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'tr') : '';
    const bracketNoteEn = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'en') : '';

    return lang === 'tr'
      ? {
          headline: `Koyu kavrum ${shot.totalTimeS} sn’de acı geldi`,
          suggestion: `Öğütümü koruyup çıktıyı ${shorterYield} g’a (${ratioLabel}) kısaltın${bracketNoteTr}${
            withMilk ? ' — sütlü içecekte çok daha tatlı ve yoğun olur' : ''
          }.${piTr}${driftNote}${doseDriftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
          suggestion: `Keep grind steady and shorten yield to ${shorterYield} g (${ratioLabel})${bracketNoteEn}${
            withMilk ? ' for sweeter, punchier milk drinks' : ''
          }.${piEn}${driftNote}${doseDriftNote}`,
          severity: 'adjust',
        };
  }

  if (timeError >= 4) {
    const { nextGrind } = solveNextGrind(1);
    const delta = nextGrind - shot.grindSetting;
    const canCoarsenSlow = delta > EPS;
    return lang === 'tr'
      ? {
          headline: `Uzun (${shot.totalTimeS} sn) ve acı`,
          suggestion: canCoarsenSlow
            ? `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırarak ~${targetRounded} sn hedefleyin.${driftNote}`
            : `${coarserLimitMsgTr}${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Long (${shot.totalTimeS} s) & bitter`,
          suggestion: canCoarsenSlow
            ? `Coarsen to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) to bring shot time near ~${targetRounded} s.${driftNote}`
            : `${coarserLimitMsgEn}${driftNote}`,
          severity: 'adjust',
        };
  }

  const yieldRes = resolveYieldTarget(shot, 'shorten', tasteSameGrindComparable, {
    ...yieldBaseOpts,
    stepMode: 'gentle',
  });
  const canCoarsen = timeError > -3 && canGrindCoarser;
  const coarse1 = coarser1;
  const delta1 = coarse1 - shot.grindSetting;

  if (yieldRes.kind === 'narrow-bracket') {
    const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
    const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');
    return lang === 'tr'
      ? {
          headline: `Acı / fazla demlenmiş (${shot.totalTimeS} sn)`,
          suggestion: `Çıktı aralığı çok dar${floorNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın.${
            canCoarsen
              ? ` (Sonraki shotta hâlâ acıysa ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırın.)`
              : ''
          }${driftNote}${doseDriftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Bitter / over-extracted (${shot.totalTimeS} s)`,
          suggestion: `Yield window is very tight${floorNoteEn} — focus on WDT and level tamping to fix micro-channeling.${
            canCoarsen
              ? ` (If still bitter next pull, then coarsen to ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}).)`
              : ''
          }${driftNote}${doseDriftNote}`,
          severity: 'adjust',
        };
  }

  if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
    return lang === 'tr'
      ? {
          headline: `Acı / fazla demlenmiş (${shot.totalTimeS} sn)`,
          suggestion: canCoarsen
            ? `${grinderName} ayarını ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırın.${driftNote}`
            : `Öğütümü kalınlaştırmadan önce WDT ve düz tamp ile kanallanmayı önleyin.${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Bitter / over-extracted (${shot.totalTimeS} s)`,
          suggestion: canCoarsen
            ? `Coarsen to ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}).${driftNote}`
            : `Focus on WDT and level tamping to stop channeling rather than coarsening.${driftNote}`,
          severity: 'adjust',
        };
  }

  const trimmedYield = yieldRes.targetYieldG;
  const bracketNoteTr = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'tr') : '';
  const bracketNoteEn = yieldRes.kind === 'bisect' ? formatSourFloorNote(yieldRes, 'en') : '';

  return lang === 'tr'
    ? {
        headline: `Acı / fazla demlenmiş (${shot.totalTimeS} sn)`,
        suggestion: `Öğütümü koruyup çıktıyı ${trimmedYield} g’a (1:${(trimmedYield / shot.doseG).toFixed(1)}) kısaltın${bracketNoteTr}.${
          canCoarsen
            ? ` (Sonraki shotta hâlâ acıysa ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırın.)`
            : ' (WDT ve düz tamp ile kanallanmayı önleyin.)'
        }${driftNote}${doseDriftNote}`,
        severity: 'adjust',
      }
    : {
        headline: `Bitter / over-extracted (${shot.totalTimeS} s)`,
        suggestion: `Keep grind steady and shorten yield to ${trimmedYield} g (1:${(trimmedYield / shot.doseG).toFixed(1)})${bracketNoteEn}.${
          canCoarsen
            ? ` (If still bitter next pull, then coarsen to ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}).)`
            : ' (Tighten WDT and level tamping to prevent channeling.)'
        }${driftNote}${doseDriftNote}`,
        severity: 'adjust',
      };
}
