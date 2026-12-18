import type { Bean, EquipmentSetup, Language, Shot } from '../types';
import {
  calcRatioNumber,
  getAdaptiveRatioBand,
  hasDefectTag,
} from './coffeeMath.ts';
import type { AdaptiveRatioBand } from './coffeeMath.ts';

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

function computeTargetTotalTime(shot: Shot, bean: Bean | undefined): number {
  const ratio = calcRatioNumber(shot.doseG, shot.yieldG) || 2.0;
  const isDark = bean?.roastLevel === 'dark' || bean?.roastLevel === 'medium-dark';
  const isLight = bean?.roastLevel === 'light';
  const hasRobusta = Boolean(bean?.blendNote && /robusta/i.test(bean.blendNote));

  const targetPressMid = isDark || hasRobusta ? 20 : isLight ? 23 : 22;
  const expectedYieldFactor = clamp(ratio / 2.0, 0.7, 1.4);
  return shot.preInfusionS + targetPressMid * expectedYieldFactor;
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
    globalPriorBand: AdaptiveRatioBand;
    globalBandBacked: boolean;
    doseRelativeYieldFloor: number;
    isDark: boolean;
    isLight: boolean;
    hasRobusta: boolean;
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

  // Tier 1: Exact same-grind over-extracted ceiling
  const overCandidates = sameGrindComparable.filter((s) => {
    if (!(s.tasteBalance === 'bitter' || s.tags.includes('astringent')) || s.yieldG <= shot.yieldG) {
      return false;
    }
    const sTime = new Date(s.timestamp).getTime();
    return !cleanBalancedShots.some(
      (b) => b.yieldG >= s.yieldG && new Date(b.timestamp).getTime() > sTime,
    );
  });
  const lowestOver = overCandidates.sort((a, b) => a.yieldG - b.yieldG)[0];
  const cleanBalanced = pickBestCleanBalanced(shot.yieldG, lowestOver?.yieldG ?? Infinity);

  if (lowestOver) {
    if (lowestOver.yieldG - shot.yieldG < 2) {
      return {
        kind: 'narrow-bracket',
        overCeilingG: lowestOver.yieldG,
        cleanBalancedG: cleanBalanced?.yieldG,
      };
    }
    const targetYieldG = Math.round((shot.yieldG + lowestOver.yieldG) / 2);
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
    const targetYieldG = Math.round((shot.yieldG + projectedOverG) / 2);
    return {
      kind: 'bisect',
      targetYieldG,
      overCeilingRatio,
      cleanBalancedG: cleanBalanced?.yieldG,
    };
  }

  const ratio = rCur;
  const { maxR, stepR, minR } =
    opts.isDark || opts.hasRobusta
      ? { maxR: 2.3, stepR: 0.15, minR: 2.1 }
      : opts.isLight
        ? { maxR: 2.7, stepR: 0.3, minR: 2.2 }
        : { maxR: 2.5, stepR: 0.25, minR: 2.15 };

  const effectiveMaxR = opts.globalBandBacked
    ? Math.max(maxR, opts.globalPriorBand.maxRatio)
    : maxR;

  if (ratio >= effectiveMaxR - 0.02) {
    return { kind: 'at-limit', cleanBalancedG: cleanBalanced?.yieldG };
  }
  const targetYieldG = Math.round(shot.doseG * clamp(ratio + stepR, minR, effectiveMaxR));
  if (targetYieldG <= Math.round(shot.yieldG)) {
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
  const hasRobusta = Boolean(bean?.blendNote && /robusta/i.test(bean.blendNote));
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

  const doseRelativeYieldFloor = Math.max(12, Math.round(shot.doseG * 1.4));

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
      Math.abs(s.doseG - shot.doseG) <= 0.3 &&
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
      Math.abs(s.doseG - shot.doseG) <= 1.0 &&
      Math.abs(s.preInfusionS - shot.preInfusionS) <= 2 &&
      (Math.abs(s.grindSetting - shot.grindSetting) / step) * micronsPerStep <= 25 + 1e-6 &&
      !isSuspectedChannel(s, computeTargetTotalTime(s, bean)),
  );

  const coachBand = getAdaptiveRatioBand(bean, ratioComparableShots);
  const globalPriorBand = getAdaptiveRatioBand(bean, priorSameBean);
  const coachBandBacked = !coachBand.isProvisional && coachBand.evidence >= 2;
  const globalBandBacked = !globalPriorBand.isProvisional && globalPriorBand.evidence >= 2;

  const yieldBaseOpts = {
    bean,
    ratioComparableShots,
    coachBand,
    coachBandBacked,
    globalPriorBand,
    globalBandBacked,
    doseRelativeYieldFloor,
    isDark,
    isLight,
    hasRobusta,
  };

  // Step 1: Dual-wall pressurized basket gate
  if (shot.basket === 'dual-wall') {
    if (timeError >= 8 || shot.tags.includes('choked')) {
      const nextG = moveGrind(2);
      const delta = nextG - shot.grindSetting;
      return lang === 'tr'
        ? {
            headline: `Basınçlı sepette yavaş akış (${shot.totalTimeS} sn)`,
            suggestion: `${grinderName} ayarını ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırın. Taze çekirdek için tek duvarlı (2-Cup) sepete geçmek çok daha tutarlı sonuç verir.`,
            severity: 'adjust',
          }
        : {
            headline: `Slow flow in dual-wall basket (${shot.totalTimeS} s)`,
            suggestion: `Coarsen to ${grinderName} ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}). For fresh beans, switching to a single-wall (2-Cup) basket gives much cleaner dial-in control.`,
            severity: 'adjust',
          };
    }
    if (timeError <= -6 || shot.tags.includes('gushed')) {
      const nextG = moveGrind(-2);
      const delta = nextG - shot.grindSetting;
      return lang === 'tr'
        ? {
            headline: `Basınçlı sepette hızlı akış (${shot.totalTimeS} sn)`,
            suggestion: `${grinderName} ayarını ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}) inceltin veya tek duvarlı sepete geçin.`,
            severity: 'adjust',
          }
        : {
            headline: `Fast flow in dual-wall basket (${shot.totalTimeS} s)`,
            suggestion: `Grind finer to ${grinderName} ${formatGrind(nextG, step)} (${formatDeltaGrind(delta, step)}), or switch to a single-wall basket.`,
            severity: 'adjust',
          };
    }
  }

  // Step 2: Channeling & Monotonicity Inversion Gate (before grind math!)
  const prevComparable = comparableShots[0];
  const isInversion =
    Boolean(prevComparable) &&
    prevComparable.grindSetting > shot.grindSetting &&
    shot.totalTimeS <= prevComparable.totalTimeS - 5 &&
    (shot.tasteBalance === 'sour' || shot.tags.includes('astringent'));

  if (isInversion && prevComparable) {
    const revertG = snapToGrinder(prevComparable.grindSetting);
    return lang === 'tr'
      ? {
          headline: `Kanallanma şüphesi — daha ince öğütüm süreyi kısalttı (${shot.totalTimeS} sn)`,
          suggestion: `Daha ince öğütmek puck’ı çatlatıp akışı hızlandırmış görünüyor (önceki: ${formatGrind(prevComparable.grindSetting, step)} → ${prevComparable.totalTimeS} sn). Daha fazla inceltmeyin; ${grinderName} ${formatGrind(revertG, step)} ayarına dönüp WDT ve düz tamp ile tekrar deneyin.`,
          severity: 'warning',
        }
      : {
          headline: `Channeling suspected — grinding finer ran faster (${shot.totalTimeS} s)`,
          suggestion: `Going finer likely fractured the puck (prior: ${formatGrind(prevComparable.grindSetting, step)} → ${prevComparable.totalTimeS} s). Do NOT grind finer — step back toward ${grinderName} ${formatGrind(revertG, step)} and focus on WDT & level tamping.`,
          severity: 'warning',
        };
  }

  if (isSuspectedChannel(shot, targetTotalMid)) {
    const isChokedChannel = timeError >= 10;
    const coarserG = moveGrind(2);
    const delta = coarserG - shot.grindSetting;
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
            ? `Süre uzun ama tat ekşi/buruk — puck içinde kanal açılmış olabilir. ${grinderName} ayarını ${formatGrind(coarserG, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırıp WDT + düz tamp yapın.${headroomTipTr}`
            : `Öğütümü hemen değiştirmeden önce WDT ve düz tamp ile puck hazırlığını iyileştirin; ilk damla ${shot.firstDripS} sn’de geldi.${headroomTipTr}`,
          severity: 'warning',
        }
      : {
          headline: isChokedChannel
            ? `Choked-channeling detected (${shot.totalTimeS} s)`
            : `Early first drip (${shot.firstDripS} s) — channeling suspected`,
          suggestion: isChokedChannel
            ? `Long time with sour/astringent taste points to puck fracture. Coarsen to ${grinderName} ${formatGrind(coarserG, step)} (${formatDeltaGrind(delta, step)}) and tighten WDT + level tamping.${headroomTipEn}`
            : `Focus on WDT & level tamping before chasing grind — first drip appeared early at ${shot.firstDripS} s.${headroomTipEn}`,
          severity: 'warning',
        };
  }

  // Step 3: 3-Tier Bounded Grind Solver (Tier A Bracket -> Tier B Empirical -> Tier C Nonlinear Physics)
  const solveNextGrind = (): { nextGrind: number; method: 'bracket' | 'empirical' | 'physics' } => {
    const allClean = [shot, ...comparableShots];
    const errOf = (s: Shot) => s.totalTimeS - computeTargetTotalTime(s, bean);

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
        let next = snapToGrinder(rawTarget);

        // Enforce movement in correct direction & within maxSafeSteps from current shot
        const desiredSign = Math.sign(timeError);
        const rawDeltaSteps = Math.round((next - shot.grindSetting) / step);
        if (desiredSign !== 0 && Math.sign(rawDeltaSteps) !== desiredSign) {
          next = moveGrind(desiredSign);
        } else if (Math.abs(rawDeltaSteps) > maxSafeSteps) {
          next = moveGrind(desiredSign * maxSafeSteps);
        }
        return { nextGrind: next, method: 'bracket' };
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
        const effError = compressTimeError(timeError);
        const stepsNeeded = Math.round(effError / secPerStep);
        const signedSteps =
          stepsNeeded === 0 ? Math.sign(timeError) : clamp(stepsNeeded, -maxSafeSteps, maxSafeSteps);
        return { nextGrind: moveGrind(signedSteps), method: 'empirical' };
      }
    }

    // Tier C: Nonlinear Micron-Aware Physics Prior
    const effError = compressTimeError(timeError);
    const umPerSec = timeError > 0 ? 3.2 : 2.8;
    const rawSteps = Math.round((Math.abs(effError) * umPerSec) / micronsPerStep);
    const stepsDelta = Math.sign(timeError) * clamp(rawSteps, 1, maxSafeSteps);
    return { nextGrind: moveGrind(stepsDelta), method: 'physics' };
  };

  // Step 4: Same-Grind Drift Annotation (strictly guarded)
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

  // Step 5: Taste-over-Stopwatch — Balanced + 8-10/10 + no defect tags always wins over time warnings
  if (shot.tasteBalance === 'balanced' && shot.rating >= 8 && !hasDefectTag(shot)) {
    const allowTighter18 = !(coachBandBacked && coachBand.minRatio > 1.85);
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
        ? ` (Fast turbo-style pull at ${shot.totalTimeS} s — if you want thicker body, try ${formatGrind(moveGrind(-1), step)}${
            allowTighter18 ? ' or a shorter 1:1.8 yield' : ''
          }.)`
        : '';
    const turboNoteTr =
      timeError <= -5
        ? ` (${shot.totalTimeS} sn ile hızlı/turbo tarzı akış — daha yoğun gövde istersen ${formatGrind(moveGrind(-1), step)}${
            allowTighter18 ? ' veya 1:1.8 oranı' : ''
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
    const { nextGrind, method } = solveNextGrind();
    const delta = nextGrind - shot.grindSetting;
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
          suggestion: `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırın${methodBadgeTr}.${overfillNoteTr}`,
          severity: 'warning',
        }
      : {
          headline: `Choked / too slow (${shot.totalTimeS} s · target ~${targetRounded} s)`,
          suggestion: `Jump coarser to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)})${methodBadgeEn}.${overfillNoteEn}`,
          severity: 'warning',
        };
  }

  // Step 6: Gushed / Severely Fast Shot
  if (shot.tags.includes('gushed') || timeError <= -8) {
    if (shot.tasteBalance === 'bitter') {
      const yieldRes =
        ratio > 1.95
          ? resolveYieldTarget(shot, 'shorten', sameGrindComparable, {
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
            suggestion: `Hızlı akışa rağmen acılık kanallanma veya yüksek oranda fazla ekstraksiyon işaretidir — daha ince öğütmeyin ve ön demlemeyi uzatmayın. WDT ve düz tamp ile puck hazırlığına odaklanın${yieldClauseTr}.${driftNote}`,
            severity: 'warning',
          }
        : {
            headline: `Ran fast yet tasted bitter (${shot.totalTimeS} s · target ~${targetRounded} s)`,
            suggestion: `Fast flow with bitter taste points to channeling or high-ratio over-extraction — do NOT grind finer or extend pre-infusion. Focus on WDT and level tamping${yieldClauseEn}.${driftNote}`,
            severity: 'warning',
          };
    }

    const { nextGrind, method } = solveNextGrind();
    const delta = nextGrind - shot.grindSetting;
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
          suggestion: `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) inceltin${methodBadgeTr}${
            isDecaf ? ' (kafeinsiz çekirdekler genelde daha ince öğütüm ister)' : ''
          }${suggestedPi !== null ? ` ve ön demlemeyi ${suggestedPi} sn yapmayı deneyin` : ''}.${driftNote}`,
          severity: 'warning',
        }
      : {
          headline: `Shot ran very fast (${shot.totalTimeS} s · target ~${targetRounded} s)`,
          suggestion: `Grind finer to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)})${methodBadgeEn}${
            isDecaf ? ' (decaf typically needs a finer grind)' : ''
          }${suggestedPi !== null ? ` and try ${suggestedPi} s pre-infusion` : ''}.${driftNote}`,
          severity: 'warning',
        };
  }

  // Step 7: Balanced with defect tags or <= 7/10 — targeted polish
  if (shot.tasteBalance === 'balanced') {
    if (shot.tags.includes('astringent')) {
      // Proven sweet-spot guard: repeated clean balanced pulls at this ratio -> micro-channeling, NOT over-long ratio
      const nearbyCleanCount = ratioComparableShots.filter(
        (s) =>
          s.tasteBalance === 'balanced' &&
          !hasDefectTag(s) &&
          s.doseG > 0 &&
          s.yieldG > 0 &&
          Math.abs(calcRatioNumber(s.doseG, s.yieldG) - ratio) <= 0.08 + 1e-6,
      ).length;

      if (coachBandBacked && ratio <= coachBand.targetRatio + 0.06 && nearbyCleanCount >= 2) {
        const ratioText = `1:${ratio.toFixed(1)}`;
        if (timeError >= 4) {
          const coarse1 = moveGrind(1);
          const delta1 = coarse1 - shot.grindSetting;
          return lang === 'tr'
            ? {
                headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
                suggestion: `${ratioText} oranı bu çekirdekte daha önce dengeli sonuç verdi — çıktıyı kısaltmayın; ${grinderName} ayarını ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) kalınlaştırıp WDT ve düz tamp ile mikro kanallanmayı önleyin.${driftNote}`,
                severity: 'adjust',
              }
            : {
                headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
                suggestion: `${ratioText} has repeatedly tasted balanced on this bean — keep your yield steady; coarsen ${grinderName} to ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) and tighten WDT + level tamping.${driftNote}`,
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

      const yieldRes = resolveYieldTarget(shot, 'shorten', sameGrindComparable, {
        ...yieldBaseOpts,
        stepMode: 'gentle',
      });
      const shorterPi = computeShortenedPi(shot.preInfusionS, 2, 4);
      const piTr = shorterPi !== null ? ` ve ön demlemeyi ${shorterPi} sn’ye düşürün` : '';
      const piEn = shorterPi !== null ? ` and drop pre-infusion to ${shorterPi} s` : '';

      if (yieldRes.kind === 'narrow-bracket') {
        const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
        const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');
        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `Çıktı aralığı çok dar${floorNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın${piTr}.${driftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `Yield window is very tight${floorNoteEn} — focus on WDT and level tamping to eliminate micro-channeling${piEn}.${driftNote}`,
              severity: 'adjust',
            };
      }

      if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
        const piAtLimitEn = shorterPi !== null ? `; also drop pre-infusion to ${shorterPi} s` : '';
        return lang === 'tr'
          ? {
              headline: `Dengeli ama burukluk (astringent) var (${shot.totalTimeS} sn)`,
              suggestion: `Çıktıyı daha fazla kısaltmak yerine mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın${piTr}.${driftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
              suggestion: `Focus on WDT and level tamping to fix micro-channeling rather than cutting yield further${piAtLimitEn}.${driftNote}`,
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
            suggestion: `Burukluk hafif fazla ekstraksiyon veya mikro kanallanma işaretidir — çıktıyı uzatmayın; ${targetYield} g’a (${ratioLabel}) kısaltın${bracketNoteTr}${piTr}.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Balanced but astringent finish (${shot.totalTimeS} s)`,
            suggestion: `Astringency points to slight over-extraction or micro-channeling — do NOT pull longer; shorten yield to ${targetYield} g (${ratioLabel})${bracketNoteEn}${piEn}.${driftNote}`,
            severity: 'adjust',
          };
    }

    if (shot.tags.includes('thin')) {
      const fine1 = moveGrind(-1);
      const delta1 = fine1 - shot.grindSetting;
      return lang === 'tr'
        ? {
            headline: `Dengeli ama gövde ince (${shot.totalTimeS} sn)`,
            suggestion: `Daha yoğun/şurupsu gövde için ${grinderName} ayarını ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) inceltin veya çıktıyı 2–3 g kısaltın.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Balanced but thin body (${shot.totalTimeS} s)`,
            suggestion: `For heavier, syrupy body, nudge ${grinderName} finer to ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) or trim yield by 2–3 g.${driftNote}`,
            severity: 'adjust',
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
    if (timeError <= -3) {
      const { nextGrind } = solveNextGrind();
      const delta = nextGrind - shot.grindSetting;
      const nextPi = computeExtendedPi(shot.preInfusionS, 2, maxPi);
      return lang === 'tr'
        ? {
            headline: `Hızlı (${shot.totalTimeS} sn) ve ekşi`,
            suggestion: `${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) deneyin${
              nextPi !== null ? ` veya ön demlemeyi ${nextPi} sn’ye uzatın` : ''
            }.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Fast (${shot.totalTimeS} s) & sour`,
            suggestion: `Grind finer to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)})${
              nextPi !== null ? ` or extend pre-infusion to ${nextPi} s` : ''
            }.${driftNote}`,
            severity: 'adjust',
          };
    }

    const yieldRes = resolveYieldTarget(shot, 'extend', sameGrindComparable, yieldBaseOpts);
    const nextPi = computeExtendedPi(shot.preInfusionS, 2, maxPi);
    const fine1 = moveGrind(-1);
    const delta1 = fine1 - shot.grindSetting;

    if (yieldRes.kind === 'narrow-bracket') {
      const ceilNoteTr = formatOverCeilingNote(yieldRes, 'tr', true);
      const ceilNoteEn = formatOverCeilingNote(yieldRes, 'en', true);
      return lang === 'tr'
        ? {
            headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
            suggestion: `Çıktı aralığı çok dar${ceilNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın${
              nextPi !== null ? ` veya ön demlemeyi ${nextPi} sn yapın` : ''
            }.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `On-time (${shot.totalTimeS} s) but sour`,
            suggestion: `Yield window is very tight${ceilNoteEn} — focus on WDT and level tamping to fix micro-channeling${
              nextPi !== null ? ` or extend pre-infusion to ${nextPi} s` : ''
            }.${driftNote}`,
            severity: 'adjust',
          };
    }

    if (isLight && fixedTemp) {
      if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
        return lang === 'tr'
          ? {
              headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
              suggestion: `Çıktı üst sınırda — sabit ~${brewTemp} °C sıcaklıkta ${grinderName} ayarını ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) inceltin${
                nextPi !== null ? ` ve ön demlemeyi ${nextPi} sn yapın` : ''
              }.${driftNote}`,
              severity: 'adjust',
            }
          : {
              headline: `On-time (${shot.totalTimeS} s) but sour`,
              suggestion: `Already at max yield — with fixed ~${brewTemp} °C, grind finer to ${grinderName} ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)})${
                nextPi !== null ? ` and extend pre-infusion to ${nextPi} s` : ''
              }.${driftNote}`,
              severity: 'adjust',
            };
      }

      const longerYield = yieldRes.targetYieldG;
      const bracketNoteTr = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'tr', false) : '';
      const bracketNoteEn = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'en', false) : '';

      return lang === 'tr'
        ? {
            headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
            suggestion: `Sabit ~${brewTemp} °C sıcaklıkta açık kavrum için çıktıyı ${longerYield} g’a (1:${(longerYield / shot.doseG).toFixed(1)}) uzatın${bracketNoteTr}${
              nextPi !== null ? ` ve ön demlemeyi ${nextPi} sn yapın` : ''
            }.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `On-time (${shot.totalTimeS} s) but sour`,
            suggestion: `With fixed ~${brewTemp} °C on a light roast, push yield to ${longerYield} g (1:${(longerYield / shot.doseG).toFixed(1)})${bracketNoteEn}${
              nextPi !== null ? ` and extend pre-infusion to ${nextPi} s` : ''
            }.${driftNote}`,
            severity: 'adjust',
          };
    }

    if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
      return lang === 'tr'
        ? {
            headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
            suggestion: `${grinderName} ayarını ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) inceltin${
              nextPi !== null ? ` veya ön demlemeyi ${nextPi} sn yapın` : ''
            }.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `On-time (${shot.totalTimeS} s) but sour`,
            suggestion: `Nudge finer to ${grinderName} ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)})${
              nextPi !== null ? ` or extend pre-infusion to ${nextPi} s` : ''
            }.${driftNote}`,
            severity: 'adjust',
          };
    }

    const longerYield = yieldRes.targetYieldG;
    const bracketNoteTr = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'tr', false) : '';
    const bracketNoteEn = yieldRes.kind === 'bisect' ? formatOverCeilingNote(yieldRes, 'en', false) : '';

    return lang === 'tr'
      ? {
          headline: `Süre hedefte (${shot.totalTimeS} sn) ama ekşi`,
          suggestion: `${grinderName} ayarını ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) inceltin veya çıktıyı ${longerYield} g’a uzatarak ekstraksiyonu artırın${bracketNoteTr}.${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `On-time (${shot.totalTimeS} s) but sour`,
          suggestion: `Nudge finer to ${grinderName} ${formatGrind(fine1, step)} (${formatDeltaGrind(delta1, step)}) or pull longer to ${longerYield} g to boost extraction${bracketNoteEn}.${driftNote}`,
          severity: 'adjust',
        };
  }

  // Step 9: Bitter / Over-extracted
  if ((isDark || hasRobusta) && (withMilk || timeError <= 4) && ratio > 1.85) {
    const yieldRes = resolveYieldTarget(shot, 'shorten', sameGrindComparable, {
      ...yieldBaseOpts,
      stepMode: 'standard',
    });
    const shorterPi = computeShortenedPi(shot.preInfusionS, 1, 3);
    const canCoarsenDark = timeError > -3;
    const coarseHint = timeError > 3 ? moveGrind(1) : null;

    if (yieldRes.kind === 'narrow-bracket') {
      const piTr = shorterPi !== null ? ` ve ön demlemeyi ${shorterPi} sn’ye düşürün` : '';
      const piEn = shorterPi !== null ? ` and drop pre-infusion to ${shorterPi} s` : '';
      const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
      const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');

      return lang === 'tr'
        ? {
            headline: `Koyu kavrum ${shot.totalTimeS} sn’de acı geldi`,
            suggestion: `Çıktı aralığı çok dar${floorNoteTr} — ${
              coarseHint
                ? `${grinderName} ${formatGrind(coarseHint, step)} (+${formatGrind(step, step)}) deneyip `
                : ''
            }WDT ve düz tamp ile puck hazırlığına odaklanın${piTr}.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
            suggestion: `Yield window is very tight${floorNoteEn} — ${
              coarseHint
                ? `try ${grinderName} ${formatGrind(coarseHint, step)} (+${formatGrind(step, step)}) and `
                : ''
            }focus on WDT and level tamping${piEn}.${driftNote}`,
            severity: 'adjust',
          };
    }

    if (yieldRes.kind === 'at-limit' || yieldRes.targetYieldG === undefined) {
      const effectiveCoarse = canCoarsenDark
        ? (coarseHint ?? (shorterPi === null ? moveGrind(1) : null))
        : null;
      const trAction = effectiveCoarse
        ? `${grinderName} ${formatGrind(effectiveCoarse, step)} (+${formatGrind(step, step)}) kalınlaştırın${
            shorterPi !== null ? ` ve ön demlemeyi ${shorterPi} sn’ye düşürün` : ''
          }`
        : shorterPi !== null
          ? `Ön demlemeyi ${shorterPi} sn’ye düşürün ve WDT ile kanallanmayı önleyin`
          : `Öğütümü kalınlaştırmadan önce WDT ve düz tamp ile kanallanmayı önleyin`;
      const enAction = effectiveCoarse
        ? `Coarsen to ${grinderName} ${formatGrind(effectiveCoarse, step)} (+${formatGrind(step, step)})${
            shorterPi !== null ? ` and drop pre-infusion to ${shorterPi} s` : ''
          }`
        : shorterPi !== null
          ? `Drop pre-infusion to ${shorterPi} s and tighten WDT to stop channeling`
          : `Focus on WDT and level tamping to stop channeling rather than coarsening`;

      return lang === 'tr'
        ? {
            headline: `Koyu kavrum ${shot.totalTimeS} sn’de acı geldi`,
            suggestion: `${trAction}.${driftNote}`,
            severity: 'adjust',
          }
        : {
            headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
            suggestion: `${enAction}.${driftNote}`,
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
          suggestion: `${
            coarseHint
              ? `${grinderName} ${formatGrind(coarseHint, step)} (+${formatGrind(step, step)}) deneyin, `
              : 'Öğütümü koruyup '
          }çıktıyı ${shorterYield} g’a (${ratioLabel}) kısaltın${bracketNoteTr}${
            shorterPi !== null ? ` ve ön demlemeyi ${shorterPi} sn’ye düşürün` : ''
          }${
            withMilk ? ' — sütlü içecekte çok daha tatlı ve yoğun olur' : ''
          }.${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Dark roast tasted bitter at ${shot.totalTimeS} s`,
          suggestion: `${
            coarseHint
              ? `Try ${grinderName} ${formatGrind(coarseHint, step)} (+${formatGrind(step, step)}), `
              : 'Keep grind, '
          }shorten yield to ${shorterYield} g (${ratioLabel})${bracketNoteEn}${
            shorterPi !== null ? ` and drop pre-infusion to ${shorterPi} s` : ''
          }${
            withMilk ? ' for sweeter, punchier milk drinks' : ''
          }.${driftNote}`,
          severity: 'adjust',
        };
  }

  if (timeError >= 4) {
    const { nextGrind } = solveNextGrind();
    const delta = nextGrind - shot.grindSetting;
    return lang === 'tr'
      ? {
          headline: `Uzun (${shot.totalTimeS} sn) ve acı`,
          suggestion: `${grinderName} ayarını ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) kalınlaştırarak ~${targetRounded} sn hedefleyin.${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Long (${shot.totalTimeS} s) & bitter`,
          suggestion: `Coarsen to ${grinderName} ${formatGrind(nextGrind, step)} (${formatDeltaGrind(delta, step)}) to bring shot time near ~${targetRounded} s.${driftNote}`,
          severity: 'adjust',
        };
  }

  const yieldRes = resolveYieldTarget(shot, 'shorten', sameGrindComparable, {
    ...yieldBaseOpts,
    stepMode: 'gentle',
  });
  const canCoarsen = timeError > -3;
  const coarse1 = moveGrind(1);
  const delta1 = coarse1 - shot.grindSetting;

  if (yieldRes.kind === 'narrow-bracket') {
    const floorNoteTr = formatNarrowSourNote(yieldRes, 'tr');
    const floorNoteEn = formatNarrowSourNote(yieldRes, 'en');
    return lang === 'tr'
      ? {
          headline: `Acı / fazla demlenmiş (${shot.totalTimeS} sn)`,
          suggestion: `Çıktı aralığı çok dar${floorNoteTr} — mikro kanallanmayı önlemek için WDT ve düz tamp ile puck hazırlığına odaklanın${
            canCoarsen
              ? ` veya ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) deneyin`
              : ''
          }.${driftNote}`,
          severity: 'adjust',
        }
      : {
          headline: `Bitter / over-extracted (${shot.totalTimeS} s)`,
          suggestion: `Yield window is very tight${floorNoteEn} — focus on WDT and level tamping to fix micro-channeling${
            canCoarsen
              ? ` or coarsen to ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)})`
              : ''
          }.${driftNote}`,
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
        suggestion: `Çıktıyı ${trimmedYield} g’a (1:${(trimmedYield / shot.doseG).toFixed(1)}) kısaltın${bracketNoteTr}${
          canCoarsen
            ? ` veya ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)}) deneyin`
            : ' ve WDT ile kanallanmayı önleyin'
        }.${driftNote}`,
        severity: 'adjust',
      }
    : {
        headline: `Bitter / over-extracted (${shot.totalTimeS} s)`,
        suggestion: `Shorten yield to ${trimmedYield} g (1:${(trimmedYield / shot.doseG).toFixed(1)})${bracketNoteEn}${
          canCoarsen
            ? ` or coarsen to ${grinderName} ${formatGrind(coarse1, step)} (${formatDeltaGrind(delta1, step)})`
            : ' and tighten WDT to prevent channeling'
        }.${driftNote}`,
        severity: 'adjust',
      };
}
