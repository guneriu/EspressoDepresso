import type { Shot } from '../types';

interface TrendMiniChartProps {
  shots: Shot[];
  grindLabel: string;
  timeLabel: string;
}

export function TrendMiniChart({ shots, grindLabel, timeLabel }: TrendMiniChartProps) {
  // Chronological order (oldest -> newest), up to last 12 shots
  const ordered = [...shots]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-12);

  if (ordered.length < 2) {
    return null;
  }

  const width = 320;
  const height = 108;
  const padX = 18;
  const padY = 16;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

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
    y: padY + plotH - ((s.grindSetting - minG) / rangeG) * plotH,
    val: s.grindSetting,
  }));

  const timePts = ordered.map((s, i) => ({
    x: xAt(i),
    y: padY + plotH - ((s.totalTimeS - minT) / rangeT) * plotH,
    val: s.totalTimeS,
  }));

  const toPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div
      className="rounded-2xl border p-3.5"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <div className="flex items-center justify-between text-xs mb-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            {grindLabel} ({minG}–{maxG})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-muted)' }}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--info)' }} />
            {timeLabel} ({minT}–{maxT}s)
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-24 overflow-visible"
        role="img"
        aria-label={`${grindLabel} & ${timeLabel}`}
      >
        <line
          x1={padX}
          y1={padY + plotH}
          x2={width - padX}
          y2={padY + plotH}
          stroke="var(--border)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY + plotH / 2}
          x2={width - padX}
          y2={padY + plotH / 2}
          stroke="var(--border)"
          strokeDasharray="3 3"
          strokeWidth="1"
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
        {timePts.map((p, i) => (
          <circle key={`t-${i}`} cx={p.x} cy={p.y} r="3" fill="var(--info)" />
        ))}

        {/* Grind line */}
        <path
          d={toPath(grindPts)}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {grindPts.map((p, i) => (
          <circle key={`g-${i}`} cx={p.x} cy={p.y} r="3.5" fill="var(--accent)" />
        ))}
      </svg>
    </div>
  );
}
