import { useEffect, useId, useMemo, useState } from 'react';
import { CalendarDays, Moon, Zap } from 'lucide-react';
import type { Bean, Language, Shot } from '../types';
import type { Translations } from '../i18n/translations';
import {
  CAFFEINE_DAILY_LIMIT_MG,
  CAFFEINE_SLEEP_SAFE_MG,
  compute16WeekHeatmap,
  computeCaffeineSnapshot,
  type DailyCaffeineDay,
} from '../utils/caffeineMath';
import { ModalDialog } from './ModalDialog';

interface CaffeineTrackerProps {
  shots: Shot[];
  beans: Bean[];
  t: Translations;
  lang: Language;
  externalModalOpen?: boolean;
  onExternalModalClose?: () => void;
}

function formatClock(ms: number, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: lang !== 'tr',
  })
    .format(new Date(ms))
    .toLowerCase();
}

function formatAxisHour(ms: number, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
    hour: 'numeric',
    hour12: lang !== 'tr',
  })
    .format(new Date(ms))
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function CaffeineCard({
  shots,
  beans,
  t,
  lang,
  externalModalOpen,
  onExternalModalClose,
}: CaffeineTrackerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [heatmapOpen, setHeatmapOpen] = useState(false);
  const gradId = useId();

  // Keep live readout ticking every minute
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const snap = useMemo(() => computeCaffeineSnapshot(shots, beans, nowMs), [shots, beans, nowMs]);
  const isHeatmapOpen = Boolean(externalModalOpen || heatmapOpen);
  const closeHeatmap = () => {
    setHeatmapOpen(false);
    onExternalModalClose?.();
  };

  // SVG layout
  const width = 340;
  const height = 136;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMax = Math.max(100, Math.ceil(Math.max(snap.peakMg, 80) / 35) * 35);
  const spanMs = Math.max(1, snap.windowEndMs - snap.windowStartMs);

  const xAt = (ms: number) => padL + ((ms - snap.windowStartMs) / spanMs) * plotW;
  const yAt = (mg: number) => padT + plotH - (Math.min(yMax, Math.max(0, mg)) / yMax) * plotH;

  const linePath = snap.curve
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(pt.timeMs).toFixed(1)} ${yAt(pt.mg).toFixed(1)}`)
    .join(' ');

  const areaPath =
    snap.curve.length > 1
      ? `${linePath} L ${xAt(snap.curve[snap.curve.length - 1].timeMs).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(snap.curve[0].timeMs).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const nowX = xAt(Math.min(snap.windowEndMs, Math.max(snap.windowStartMs, nowMs)));
  const nowY = yAt(snap.currentMg);
  const safeY = yAt(CAFFEINE_SLEEP_SAFE_MG);

  const safePointX =
    snap.sleepSafeTimeMs && snap.sleepSafeTimeMs <= snap.windowEndMs
      ? xAt(snap.sleepSafeTimeMs)
      : null;

  const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => snap.windowStartMs + spanMs * frac);

  const statusColor =
    snap.status === 'high'
      ? 'var(--danger)'
      : snap.status === 'caffeinated'
        ? 'var(--accent)'
        : 'var(--success)';

  const dailyPct = Math.min(100, Math.round((snap.todayTotalMg / CAFFEINE_DAILY_LIMIT_MG) * 100));
  const barColor =
    snap.todayTotalMg >= CAFFEINE_DAILY_LIMIT_MG
      ? 'var(--danger)'
      : snap.todayTotalMg >= 260
        ? 'var(--accent)'
        : 'var(--success)';

  const sleepSafeLabel = snap.sleepSafeTimeMs
    ? formatClock(snap.sleepSafeTimeMs, lang)
    : t.caffeine.safeNow;

  return (
    <>
      <section
        aria-label={t.caffeine.title}
        className="rounded-2xl p-4 border space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Top Row: Caffeine Title & Sleep Safe */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5">
              <span
                className="w-6 h-6 rounded-full inline-flex items-center justify-center"
                style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {t.caffeine.title}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-3xl font-extrabold tracking-tight">{snap.currentMg}</span>
              <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
                mg
              </span>
            </div>

            <div className="text-xs mt-0.5 flex items-center flex-wrap gap-1.5 tabular-nums">
              <span style={{ color: 'var(--text-muted)' }}>↑ {t.caffeine.peak(snap.peakMg)}</span>
              <span style={{ color: 'var(--text-subtle)' }}>·</span>
              <span className="font-bold" style={{ color: statusColor }}>
                {t.caffeine.statuses[snap.status]}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.caffeine.sleepSafe}
            </div>
            <div className="text-sm font-extrabold tabular-nums mt-0.5">{sleepSafeLabel}</div>
            <button
              type="button"
              onClick={() => setHeatmapOpen(true)}
              className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <CalendarDays className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              {t.caffeine.historyBtn}
            </button>
          </div>
        </div>

        {/* Live Pharmacokinetic Decay Curve */}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-36 overflow-visible select-none"
          role="img"
          aria-label={t.caffeine.title}
        >
          <defs>
            <linearGradient id={`${gradId}-stroke`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="72%" stopColor="var(--warning)" />
              <stop offset="100%" stopColor="var(--success)" />
            </linearGradient>
            <linearGradient id={`${gradId}-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--success)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Y grid + labels */}
          {yTicks.map((tick) => {
            const y = yAt(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="0.75"
                  opacity="0.7"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="var(--text-subtle)"
                >
                  {tick}mg
                </text>
              </g>
            );
          })}

          {/* 50mg Sleep-Safe dashed threshold */}
          <line
            x1={padL}
            y1={safeY}
            x2={width - padR}
            y2={safeY}
            stroke="var(--success)"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.75"
          />

          {/* Area & curve */}
          {areaPath && <path d={areaPath} fill={`url(#${gradId}-fill)`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={`url(#${gradId}-stroke)`}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Now indicator dot */}
          <circle cx={nowX} cy={nowY} r="7" fill="var(--accent)" opacity="0.22" />
          <circle
            cx={nowX}
            cy={nowY}
            r="3.8"
            fill="var(--accent)"
            stroke="var(--surface)"
            strokeWidth="1.5"
          />

          {/* Sleep-safe crossing dot */}
          {safePointX !== null && (
            <circle
              cx={safePointX}
              cy={safeY}
              r="3.8"
              fill="var(--success)"
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
          )}

          {/* X-axis time ticks */}
          {xTicks.map((ms, i) => (
            <text
              key={i}
              x={xAt(ms)}
              y={height - 4}
              textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
              fontSize="9"
              fill="var(--text-subtle)"
            >
              {formatAxisHour(ms, lang)}
            </text>
          ))}
        </svg>

        {/* Footer: Sleep safe summary + Daily 400mg progress bar */}
        <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span className="inline-flex items-center gap-1 font-medium">
              <Moon className="w-3 h-3" style={{ color: 'var(--success)' }} />
              {snap.sleepSafeTimeMs
                ? t.caffeine.under50By(formatClock(snap.sleepSafeTimeMs, lang))
                : t.caffeine.safeNow}
            </span>
            <span className="tabular-nums">{t.caffeine.halfLife}</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-bold">
                {snap.todayTotalMg} mg{' '}
                <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                  · {t.caffeine.shotsToday(snap.todayShotsCount)}
                </span>
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                {t.caffeine.dailyLimit(CAFFEINE_DAILY_LIMIT_MG)}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-2)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${dailyPct}%`, backgroundColor: barColor }}
              />
            </div>
          </div>
        </div>
      </section>

      <CaffeineHeatmapModal
        open={isHeatmapOpen}
        onClose={closeHeatmap}
        shots={shots}
        beans={beans}
        t={t}
        lang={lang}
      />
    </>
  );
}

interface CaffeineHeatmapModalProps {
  open: boolean;
  onClose: () => void;
  shots: Shot[];
  beans: Bean[];
  t: Translations;
  lang: Language;
}

export function CaffeineHeatmapModal({
  open,
  onClose,
  shots,
  beans,
  t,
  lang,
}: CaffeineHeatmapModalProps) {
  const heatmap = useMemo(() => compute16WeekHeatmap(shots, beans), [shots, beans]);
  const [selectedDay, setSelectedDay] = useState<DailyCaffeineDay | null>(null);

  const monthLabels = useMemo(() => {
    const labels: { weekIdx: number; label: string }[] = [];
    let lastMonth = -1;
    heatmap.weeks.forEach((week, idx) => {
      const m = week[0].date.getMonth();
      if (m !== lastMonth) {
        lastMonth = m;
        labels.push({
          weekIdx: idx,
          label: new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
            month: 'short',
          }).format(week[0].date),
        });
      }
    });
    return labels;
  }, [heatmap.weeks, lang]);

  const dotColor = (level: 0 | 1 | 2 | 3 | 4) => {
    switch (level) {
      case 1:
        return 'color-mix(in srgb, var(--success) 55%, var(--surface-2))';
      case 2:
        return 'var(--success)';
      case 3:
        return 'var(--accent)';
      case 4:
        return 'var(--danger)';
      default:
        return 'var(--surface-3)';
    }
  };

  const weekdayLabels = lang === 'tr' ? ['Pzt', '', 'Çar', '', 'Cum', '', ''] : ['M', '', 'W', '', 'F', '', ''];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`${t.caffeine.heatmapTitle} · ${t.caffeine.last16Weeks}`}
      closeLabel={t.common.close}
    >
      <div className="space-y-4">
        {/* Summary Stats */}
        <div
          className="grid grid-cols-3 gap-2 rounded-2xl p-3.5 border text-center tabular-nums"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.caffeine.today}
            </div>
            <div className="text-lg font-extrabold mt-0.5">
              {heatmap.todayMg}{' '}
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                mg
              </span>
            </div>
          </div>
          <div className="border-x" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.caffeine.avgDay}
            </div>
            <div className="text-lg font-extrabold mt-0.5">
              {heatmap.avgPerDayMg}{' '}
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                mg
              </span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.caffeine.peakLabel}
            </div>
            <div className="text-lg font-extrabold mt-0.5">
              {heatmap.peakDayMg}{' '}
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                mg
              </span>
            </div>
          </div>
        </div>

        {/* 16-Week Dot Heatmap */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[310px] space-y-1.5">
            {/* Month headers */}
            <div className="grid grid-cols-[24px_repeat(16,minmax(0,1fr))] gap-1 text-[10px] font-semibold" style={{ color: 'var(--text-subtle)' }}>
              <span />
              {heatmap.weeks.map((_, idx) => {
                const found = monthLabels.find((m) => m.weekIdx === idx);
                return (
                  <span key={idx} className="truncate">
                    {found ? found.label : ''}
                  </span>
                );
              })}
            </div>

            {/* 7 weekday rows */}
            {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
              <div key={dow} className="grid grid-cols-[24px_repeat(16,minmax(0,1fr))] gap-1 items-center">
                <span className="text-[10px] font-semibold" style={{ color: 'var(--text-subtle)' }}>
                  {weekdayLabels[dow]}
                </span>
                {heatmap.weeks.map((week, wIdx) => {
                  const cell = week[dow];
                  const isSelected = selectedDay?.dateKey === cell.dateKey;
                  return (
                    <button
                      key={`${wIdx}-${dow}`}
                      type="button"
                      onClick={() => setSelectedDay(cell)}
                      title={`${cell.dateKey}: ${cell.totalMg} mg (${cell.shotsCount})`}
                      aria-label={`${cell.dateKey}: ${cell.totalMg} mg`}
                      className="w-3.5 h-3.5 rounded-full mx-auto cursor-pointer transition-transform active:scale-90"
                      style={{
                        backgroundColor: dotColor(cell.level),
                        outline: isSelected ? '2px solid var(--text)' : 'none',
                        outlineOffset: '1px',
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Selected day readout + Legend */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {selectedDay ? (
              <span>
                <strong style={{ color: 'var(--text)' }}>{selectedDay.dateKey}</strong> ·{' '}
                {selectedDay.totalMg} mg ({t.common.shotsCount(selectedDay.shotsCount)})
              </span>
            ) : (
              <span>{t.caffeine.last16Weeks}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] shrink-0" style={{ color: 'var(--text-subtle)' }}>
            <span>{t.caffeine.less}</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: dotColor(lvl) }}
              />
            ))}
            <span>{t.caffeine.more}</span>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
