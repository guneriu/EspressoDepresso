import { useState } from 'react';
import { Star } from 'lucide-react';
import type { Language, Shot } from '../types';
import type { Translations } from '../i18n/translations';
import { calcRatio, formatShortDate } from '../utils/coffeeMath';

interface TrendMiniChartProps {
  shots: Shot[];
  sweetSpotId?: string;
  grindLabel: string;
  timeLabel: string;
  hintLabel: string;
  t: Translations;
  lang: Language;
}

export function TrendMiniChart({
  shots,
  sweetSpotId,
  grindLabel,
  timeLabel,
  hintLabel,
  t,
  lang,
}: TrendMiniChartProps) {
  // Chronological order (oldest -> newest), up to last 12 shots
  const ordered = [...shots]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-12);

  const [selectedIdx, setSelectedIdx] = useState<number>(ordered.length - 1);

  if (ordered.length < 2) {
    return null;
  }

  const safeIdx = Math.min(selectedIdx, ordered.length - 1);
  const selectedShot = ordered[safeIdx];
  const baseShotNumber = Math.max(1, shots.length - ordered.length + 1);

  const width = 320;
  const height = 128;
  const padX = 22;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const grinds = ordered.map((s) => s.grindSetting);
  const times = ordered.map((s) => s.totalTimeS);

  const minG = Math.min(...grinds);
  const maxG = Math.max(...grinds);
  const rangeG = Math.max(1, maxG - minG);

  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const rangeT = Math.max(4, maxT - minT);

  const xAt = (idx: number) =>
    ordered.length === 1 ? padX + plotW / 2 : padX + (idx / (ordered.length - 1)) * plotW;

  const grindPts = ordered.map((s, i) => ({
    x: xAt(i),
    y: padTop + plotH - ((s.grindSetting - minG) / rangeG) * plotH,
    val: s.grindSetting,
  }));

  const timePts = ordered.map((s, i) => ({
    x: xAt(i),
    y: padTop + plotH - ((s.totalTimeS - minT) / rangeT) * plotH,
    val: s.totalTimeS,
  }));

  const toPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const tasteColor =
    selectedShot.tasteBalance === 'balanced'
      ? 'var(--success)'
      : selectedShot.tasteBalance === 'sour'
        ? 'var(--warning)'
        : 'var(--danger)';

  return (
    <div
      className="rounded-2xl border p-3.5 space-y-2.5"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Legend */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            {grindLabel} ({minG}–{maxG})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--info)' }} />
            {timeLabel} ({minT}–{maxT}s)
          </span>
        </div>
      </div>

      {/* Interactive SVG Plot */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-32 overflow-visible select-none"
        role="img"
        aria-label={`${grindLabel} & ${timeLabel}`}
      >
        {/* Horizontal guides */}
        <line
          x1={padX}
          y1={padTop + plotH}
          x2={width - padX}
          y2={padTop + plotH}
          stroke="var(--border)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + plotH / 2}
          x2={width - padX}
          y2={padTop + plotH / 2}
          stroke="var(--border)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* Selected shot vertical highlight */}
        <line
          x1={xAt(safeIdx)}
          y1={padTop - 4}
          x2={xAt(safeIdx)}
          y2={padTop + plotH + 4}
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          opacity="0.6"
        />

        {/* Time line */}
        <path
          d={toPath(timePts)}
          fill="none"
          stroke="var(--info)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />

        {/* Grind line */}
        <path
          d={toPath(grindPts)}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Points, X-axis # labels & generous tap hit areas */}
        {ordered.map((shot, i) => {
          const x = xAt(i);
          const isSelected = i === safeIdx;
          const isSweet = shot.id === sweetSpotId;
          const shotNum = baseShotNumber + i;

          return (
            <g
              key={shot.id}
              onClick={() => setSelectedIdx(i)}
              className="cursor-pointer"
            >
              {/* Invisible wide touch column */}
              <rect
                x={x - 18}
                y={0}
                width={36}
                height={height}
                fill="transparent"
              />

              {/* Time dot */}
              <circle
                cx={timePts[i].x}
                cy={timePts[i].y}
                r={isSelected ? 4.5 : 3}
                fill="var(--info)"
                stroke={isSelected ? 'var(--surface)' : 'none'}
                strokeWidth="1.5"
              />

              {/* Grind dot */}
              {isSweet && (
                <circle
                  cx={grindPts[i].x}
                  cy={grindPts[i].y}
                  r="7.5"
                  fill="none"
                  stroke="var(--success)"
                  strokeWidth="1.5"
                  opacity="0.9"
                />
              )}
              <circle
                cx={grindPts[i].x}
                cy={grindPts[i].y}
                r={isSelected ? 5 : 3.5}
                fill="var(--accent)"
                stroke={isSelected ? 'var(--surface)' : 'none'}
                strokeWidth="1.5"
              />

              {/* X-axis Shot # label */}
              <text
                x={x}
                y={height - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight={isSelected ? '700' : '500'}
                fill={isSelected ? 'var(--accent)' : 'var(--text-subtle)'}
              >
                #{shotNum}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Selected Shot Inspector Strip */}
      <div
        className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
        style={{ backgroundColor: 'var(--surface-2)' }}
      >
        <div className="min-w-0 flex items-center flex-wrap gap-x-2 gap-y-0.5">
          <span className="font-extrabold" style={{ color: 'var(--accent)' }}>
            #{baseShotNumber + safeIdx}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {formatShortDate(selectedShot.timestamp, lang)}
          </span>
          <span className="font-bold">
            {grindLabel} {selectedShot.grindSetting}
          </span>
          <span style={{ color: 'var(--info)' }} className="font-bold">
            {selectedShot.totalTimeS}s
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {selectedShot.doseG}→{selectedShot.yieldG}g ({calcRatio(selectedShot.doseG, selectedShot.yieldG)})
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-bold" style={{ color: tasteColor }}>
            {t.enums.taste[selectedShot.tasteBalance].split(' ')[0]}
          </span>
          <span className="inline-flex items-center gap-0.5 font-bold">
            {selectedShot.rating}/10
            <Star className="w-3 h-3" fill="var(--accent)" stroke="var(--accent)" />
          </span>
        </div>
      </div>

      <p className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
        {hintLabel}
      </p>
    </div>
  );
}
