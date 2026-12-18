import { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import type { Bean, Language, Shot, TasteBalance } from '../types';
import type { Translations } from '../i18n/translations';
import {
  calcRatio,
  calcRatioNumber,
  computeGrindAxis,
  computeRatioAxis,
  computeTimeAxis,
  formatShortDate,
  getAdaptiveRatioBand,
  getBestMetricsSummary,
} from '../utils/coffeeMath';

interface TrendMiniChartProps {
  bean: Bean;
  shots: Shot[];
  sweetSpotId?: string;
  grinderStepSize?: number;
  t: Translations;
  lang: Language;
}

function getTasteColor(taste: TasteBalance): string {
  if (taste === 'balanced') return 'var(--success)';
  if (taste === 'sour') return 'var(--warning)';
  return 'var(--danger)';
}

function getTasteTextColor(taste: TasteBalance): string {
  if (taste === 'balanced') return 'var(--success-text)';
  if (taste === 'sour') return 'var(--warning-text)';
  return 'var(--danger-text)';
}

export function TrendMiniChart({
  bean,
  shots,
  sweetSpotId,
  grinderStepSize,
  t,
  lang,
}: TrendMiniChartProps) {
  // Chronological order (oldest -> newest), up to latest 12 shots
  const ordered = useMemo(
    () =>
      [...shots]
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
        .slice(-12),
    [shots],
  );

  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, ordered.length - 1));

  const band = useMemo(() => getAdaptiveRatioBand(bean, shots), [bean, shots]);
  const bestSummary = useMemo(() => getBestMetricsSummary(shots), [shots]);

  if (ordered.length < 2) {
    return null;
  }

  const safeIdx = Math.min(selectedIdx, ordered.length - 1);
  const selectedShot = ordered[safeIdx];
  const baseShotNumber = Math.max(1, shots.length - ordered.length + 1);

  // Shared horizontal layout so Chart 1 (Ratio) and Chart 2 (Grind & Time) align pixel-for-pixel
  const width = 336;
  const padL = 36;
  const padR = 32;
  const plotW = width - padL - padR;
  const colW = plotW / ordered.length;
  const xAt = (idx: number) => padL + colW * (idx + 0.5);

  // --- Chart 1: Ratio History geometry ---
  const h1 = 124;
  const p1T = 18;
  const p1B = 12;
  const plotH1 = h1 - p1T - p1B;
  const ratios = ordered.map((s) => calcRatioNumber(s.doseG, s.yieldG));
  const ratioAxis = computeRatioAxis(ratios, band.targetRatio);
  const ratioSpan = Math.max(0.2, ratioAxis.max - ratioAxis.min);
  const yRatio = (r: number) => {
    const clamped = Math.max(ratioAxis.min, Math.min(ratioAxis.max, r));
    return p1T + plotH1 - ((clamped - ratioAxis.min) / ratioSpan) * plotH1;
  };

  const bandTopY = yRatio(band.maxRatio);
  const bandBotY = yRatio(band.minRatio);
  const targetY = yRatio(band.targetRatio);
  const loBadge = `1:${Math.max(0.5, band.targetRatio - 0.1).toFixed(1)}`;
  const hiBadge = `1:${(band.targetRatio + 0.1).toFixed(1)}`;

  const ratioPath = ordered
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yRatio(calcRatioNumber(s.doseG, s.yieldG)).toFixed(1)}`)
    .join(' ');

  // --- Chart 2: Grind (Left Y) & Time (Right Y) geometry ---
  const h2 = 122;
  const p2T = 16;
  const p2B = 20;
  const plotH2 = h2 - p2T - p2B;
  const grinds = ordered.map((s) => s.grindSetting);
  const times = ordered.map((s) => s.totalTimeS);
  const grindAxis = computeGrindAxis(grinds, grinderStepSize);
  const timeAxis = computeTimeAxis(times);
  const grindSpan = Math.max(0.1, grindAxis.max - grindAxis.min);
  const timeSpan = Math.max(10, timeAxis.max - timeAxis.min);

  const yGrind = (g: number) => {
    const clamped = Math.max(grindAxis.min, Math.min(grindAxis.max, g));
    return p2T + plotH2 - ((clamped - grindAxis.min) / grindSpan) * plotH2;
  };
  const yTime = (sec: number) => {
    const clamped = Math.max(timeAxis.min, Math.min(timeAxis.max, sec));
    return p2T + plotH2 - ((clamped - timeAxis.min) / timeSpan) * plotH2;
  };

  const grindPath = ordered
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yGrind(s.grindSetting).toFixed(1)}`)
    .join(' ');

  const barW = Math.min(16, Math.max(10, colW - 8));

  // Pre-compute non-overlapping grind label flags (first shot, selected shot, grind changes with >= 22px spacing)
  const showGrindLabel: boolean[] = ordered.map(() => false);
  let lastGrindLblX = -999;
  ordered.forEach((s, i) => {
    const cx = xAt(i);
    const isSel = i === safeIdx;
    const changed = i === 0 || Math.abs(s.grindSetting - ordered[i - 1].grindSetting) >= 0.05;
    if (isSel || (changed && cx - lastGrindLblX >= 22)) {
      showGrindLabel[i] = true;
      lastGrindLblX = cx;
    }
  });
  // Ensure selected shot label never overlaps an adjacent neighbor label
  if (safeIdx > 0 && showGrindLabel[safeIdx - 1] && xAt(safeIdx) - xAt(safeIdx - 1) < 22) {
    showGrindLabel[safeIdx - 1] = false;
  }
  if (
    safeIdx < ordered.length - 1 &&
    showGrindLabel[safeIdx + 1] &&
    xAt(safeIdx + 1) - xAt(safeIdx) < 22
  ) {
    showGrindLabel[safeIdx + 1] = false;
  }

  const selectedTasteColor = getTasteColor(selectedShot.tasteBalance);
  const selectedIsSweet = selectedShot.id === sweetSpotId;

  const summaryItems = [
    { label: t.beans.chart.bestRatio, stat: bestSummary.bestRatio },
    { label: t.beans.chart.bestGrind, stat: bestSummary.bestGrind },
    { label: t.beans.chart.bestTime, stat: bestSummary.bestTime },
  ];

  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* ==================== CHART 1: RATIO HISTORY ==================== */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            className="text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t.beans.chart.ratioTitle}
          </span>
          <div className="flex items-center gap-2.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--success)' }} />
              {t.enums.taste.balanced.split(' ')[0]}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--warning)' }} />
              {t.enums.taste.sour.split(' ')[0]}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--danger)' }} />
              {t.enums.taste.bitter.split(' ')[0]}
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${h1}`}
          className="w-full h-auto block overflow-visible select-none tabular-nums"
          role="img"
          aria-label={t.beans.chart.ariaRatio}
        >
          {/* Adaptive sweet-spot band or provisional guide */}
          {!band.isProvisional ? (
            <>
              <rect
                x={padL}
                y={bandTopY}
                width={plotW}
                height={Math.max(6, bandBotY - bandTopY)}
                rx="5"
                fill="var(--success-soft)"
              />
              <line
                x1={padL}
                y1={targetY}
                x2={width - padR}
                y2={targetY}
                stroke="var(--success)"
                strokeWidth="1"
                strokeDasharray="4 3"
                opacity="0.6"
              />
              <text
                x={width - padR}
                y="11"
                textAnchor="end"
                fontSize="8.4"
                fontWeight="800"
                fill="var(--success)"
              >
                {t.beans.chart.targetBand(loBadge, hiBadge)}
              </text>
            </>
          ) : (
            <>
              <line
                x1={padL}
                y1={targetY}
                x2={width - padR}
                y2={targetY}
                stroke="var(--text-subtle)"
                strokeWidth="1.1"
                strokeDasharray="4 3"
                opacity="0.7"
              />
              <text
                x={width - padR}
                y="11"
                textAnchor="end"
                fontSize="8.4"
                fontWeight="700"
                fill="var(--text-muted)"
              >
                {t.beans.chart.dialingIn}
              </text>
            </>
          )}

          {/* Left Y-axis Ratio ticks & grid */}
          {ratioAxis.ticks.map((rv) => {
            const y = yRatio(rv);
            const isTarget = !band.isProvisional && Math.abs(rv - band.targetRatio) < 0.06;
            return (
              <g key={rv}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                  opacity="0.75"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="8.8"
                  fontWeight={isTarget ? '800' : '600'}
                  fill={isTarget ? 'var(--success)' : 'var(--text-muted)'}
                >
                  1:{rv.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Axis lines */}
          <line x1={padL} y1={p1T} x2={padL} y2={p1T + plotH1} stroke="var(--border)" strokeWidth="1.1" />
          <line
            x1={padL}
            y1={p1T + plotH1}
            x2={width - padR}
            y2={p1T + plotH1}
            stroke="var(--border)"
            strokeWidth="1.1"
          />

          {/* Synchronized selected shot vertical cursor */}
          <line
            x1={xAt(safeIdx)}
            y1={p1T}
            x2={xAt(safeIdx)}
            y2={p1T + plotH1}
            stroke="var(--accent)"
            strokeWidth="1.3"
            strokeDasharray="2.5 2.5"
            opacity="0.7"
          />

          {/* Ratio connecting path */}
          <path
            d={ratioPath}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Ratio dots + alternating direct value labels */}
          {ordered.map((shot, i) => {
            const cx = xAt(i);
            const rVal = calcRatioNumber(shot.doseG, shot.yieldG);
            const cy = yRatio(rVal);
            const isSel = i === safeIdx;
            const isSweet = shot.id === sweetSpotId;
            const col = getTasteColor(shot.tasteBalance);
            const putBelow = i % 2 === 1 && cy < p1T + plotH1 - 14;
            const labelY = putBelow ? cy + 13 : Math.max(p1T + 7, cy - 8);

            return (
              <g key={shot.id} onClick={() => setSelectedIdx(i)} className="cursor-pointer">
                <rect
                  x={cx - colW / 2}
                  y={p1T}
                  width={colW}
                  height={plotH1 + 10}
                  fill="transparent"
                />
                {isSel && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="7.5"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="1.6"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 5 : 4.2}
                  fill={col}
                  stroke="var(--surface)"
                  strokeWidth="1.4"
                />
                {isSweet && (
                  <text
                    x={cx}
                    y={cy + 2.5}
                    textAnchor="middle"
                    fontSize="6.8"
                    fontWeight="900"
                    fill={getTasteTextColor(shot.tasteBalance)}
                  >
                    ★
                  </text>
                )}
                <text
                  x={cx}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="7.8"
                  fontWeight="800"
                  fill={isSel ? 'var(--text)' : 'var(--text-muted)'}
                >
                  {rVal.toFixed(1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ==================== CHART 2: GRIND & TIME ==================== */}
      <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            className="text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t.beans.chart.grindTimeTitle}
          </span>
          <div className="flex items-center gap-2.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
              {t.beans.trendGrind}
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="w-2.5 h-2 rounded-[2px]"
                style={{ backgroundColor: 'var(--info)', opacity: 0.45 }}
              />
              {t.beans.trendTime}
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width} ${h2}`}
          className="w-full h-auto block overflow-visible select-none tabular-nums"
          role="img"
          aria-label={t.beans.chart.ariaGrindTime}
        >
          {/* Left Grind & Right Time axis headers */}
          <text
            x={padL - 4}
            y="10"
            textAnchor="end"
            fontSize="7.8"
            fontWeight="800"
            fill="var(--accent)"
          >
            {t.beans.chart.grindAxis}
          </text>
          <text
            x={width - padR + 4}
            y="10"
            textAnchor="start"
            fontSize="7.8"
            fontWeight="800"
            fill="var(--info)"
          >
            {t.beans.chart.timeAxis}
          </text>

          {/* Left Y-axis Grind ticks & horizontal grid */}
          {grindAxis.ticks.map((gVal) => {
            const y = yGrind(gVal);
            return (
              <g key={`g-${gVal}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                  opacity="0.75"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="8.6"
                  fontWeight="700"
                  fill="var(--accent)"
                >
                  {gVal.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Right Y-axis Time ticks */}
          {timeAxis.ticks.map((tVal) => {
            const y = yTime(tVal);
            return (
              <text
                key={`t-${tVal}`}
                x={width - padR + 5}
                y={y + 3}
                textAnchor="start"
                fontSize="8.6"
                fontWeight="700"
                fill="var(--info)"
              >
                {tVal}s
              </text>
            );
          })}

          {/* Axis lines */}
          <line x1={padL} y1={p2T} x2={padL} y2={p2T + plotH2} stroke="var(--border)" strokeWidth="1.1" />
          <line
            x1={width - padR}
            y1={p2T}
            x2={width - padR}
            y2={p2T + plotH2}
            stroke="var(--border)"
            strokeWidth="1.1"
          />
          <line
            x1={padL}
            y1={p2T + plotH2}
            x2={width - padR}
            y2={p2T + plotH2}
            stroke="var(--border)"
            strokeWidth="1.1"
          />

          {/* Synchronized selected shot vertical cursor */}
          <line
            x1={xAt(safeIdx)}
            y1={p2T}
            x2={xAt(safeIdx)}
            y2={p2T + plotH2}
            stroke="var(--accent)"
            strokeWidth="1.3"
            strokeDasharray="2.5 2.5"
            opacity="0.7"
          />

          {/* Time bars + direct duration labels */}
          {ordered.map((shot, i) => {
            const cx = xAt(i);
            const topY = yTime(shot.totalTimeS);
            const baseY = p2T + plotH2;
            const isSel = i === safeIdx;
            return (
              <g key={`bar-${shot.id}`}>
                <rect
                  x={cx - barW / 2}
                  y={topY}
                  width={barW}
                  height={Math.max(4, baseY - topY)}
                  rx="3"
                  fill="var(--info)"
                  fillOpacity={isSel ? 0.36 : 0.2}
                  stroke="var(--info)"
                  strokeWidth={isSel ? 1.1 : 0.6}
                />
                <text
                  x={cx}
                  y={baseY - 4}
                  textAnchor="middle"
                  fontSize={ordered.length >= 11 ? '7.2' : '7.8'}
                  fontWeight="800"
                  fill="var(--info)"
                >
                  {shot.totalTimeS}s
                </text>
              </g>
            );
          })}

          {/* Grind polyline */}
          <path
            d={grindPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Grind points + direct labels + clean #1, #2… X-axis + tap columns */}
          {ordered.map((shot, i) => {
            const cx = xAt(i);
            const gy = yGrind(shot.grindSetting);
            const isSel = i === safeIdx;
            const shotNum = baseShotNumber + i;
            const labelY = gy < p2T + 14 ? gy + 12 : gy - 7;

            return (
              <g key={`pt-${shot.id}`} onClick={() => setSelectedIdx(i)} className="cursor-pointer">
                <rect
                  x={cx - colW / 2}
                  y={p2T}
                  width={colW}
                  height={plotH2 + 20}
                  fill="transparent"
                />
                <circle
                  cx={cx}
                  cy={gy}
                  r={isSel ? 4.6 : 3.4}
                  fill="var(--accent)"
                  stroke="var(--surface)"
                  strokeWidth="1.3"
                />
                {showGrindLabel[i] && (
                  <text
                    x={cx}
                    y={labelY}
                    textAnchor="middle"
                    fontSize="7.8"
                    fontWeight="800"
                    fill="var(--accent)"
                  >
                    {shot.grindSetting.toFixed(1)}
                  </text>
                )}
                <text
                  x={cx}
                  y={p2T + plotH2 + 14}
                  textAnchor="middle"
                  fontSize="8.6"
                  fontWeight={isSel ? '800' : '600'}
                  fill={isSel ? 'var(--accent)' : 'var(--text-muted)'}
                >
                  #{shotNum}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ==================== SYNCHRONIZED INSPECTOR STRIP ==================== */}
      <div
        className="rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 text-xs tabular-nums flex-wrap"
        style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        <div className="min-w-0 flex items-center flex-wrap gap-x-2 gap-y-0.5">
          <span
            className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            #{baseShotNumber + safeIdx}
            {selectedIsSweet ? ' ★' : ''}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {formatShortDate(selectedShot.timestamp, lang)}
          </span>
          <span className="font-bold" style={{ color: 'var(--accent)' }}>
            {t.beans.trendGrind} {selectedShot.grindSetting}
          </span>
          <span className="font-bold" style={{ color: 'var(--info)' }}>
            {selectedShot.totalTimeS}s
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {selectedShot.doseG}→{selectedShot.yieldG}g (
            <strong style={{ color: 'var(--text)' }}>
              {calcRatio(selectedShot.doseG, selectedShot.yieldG)}
            </strong>
            )
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-bold" style={{ color: selectedTasteColor }}>
            {t.enums.taste[selectedShot.tasteBalance].split(' ')[0]}
          </span>
          <span className="inline-flex items-center gap-0.5 font-bold">
            {selectedShot.rating}/10
            <Star className="w-3 h-3" fill="var(--accent)" stroke="var(--accent)" />
          </span>
        </div>
      </div>

      {/* ==================== 3-BOX BEST SETTINGS SUMMARY ==================== */}
      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
        {summaryItems.map(({ label, stat }) => (
          <div
            key={label}
            className="rounded-xl px-2.5 py-1.5 border min-w-0"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <div
              className="text-[11px] font-bold truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              {label}
            </div>
            <div className="text-[13px] font-extrabold truncate leading-tight mt-0.5">
              {stat ? stat.label : '—'}
            </div>
            <div
              className="text-[11px] font-bold truncate"
              style={{ color: stat ? 'var(--success)' : 'var(--text-subtle)' }}
            >
              {stat ? `★ ${stat.avgRating.toFixed(1)}/10` : '—'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
