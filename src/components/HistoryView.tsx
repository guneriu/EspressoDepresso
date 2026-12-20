import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Droplets,
  Repeat,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { ESPRESSO_MACHINES, GRINDERS } from '../data/equipmentCatalog';
import type { Bean, EquipmentSetup, Language, Shot } from '../types';
import type { Translations } from '../i18n/translations';
import { calcFlowRate, calcRatio, formatDateTime } from '../utils/coffeeMath';
import { getDialInAdvice } from '../utils/dialInCoach';
import { CaffeineCard } from './CaffeineTracker';

interface HistoryViewProps {
  shots: Shot[];
  beans: Bean[];
  equipment: EquipmentSetup;
  onRepeatShot: (shot: Shot) => void;
  onDeleteShot: (shotId: string) => Promise<void>;
  onOpenBean: (beanId: string) => void;
  t: Translations;
  lang: Language;
}

export function HistoryView({
  shots,
  beans,
  equipment,
  onRepeatShot,
  onDeleteShot,
  onOpenBean,
  t,
  lang,
}: HistoryViewProps) {
  const [beanFilter, setBeanFilter] = useState<string>('all');
  const [expandedCoachId, setExpandedCoachId] = useState<string | null>(null);
  const beanMap = useMemo(() => new Map(beans.map((b) => [b.id, b])), [beans]);

  const filtered = useMemo(
    () => (beanFilter === 'all' ? shots : shots.filter((s) => s.beanId === beanFilter)),
    [shots, beanFilter],
  );

  const resolveMachineName = (id: string) => {
    if (equipment.machine.id === id) return `${equipment.machine.brand} ${equipment.machine.model}`;
    const found = ESPRESSO_MACHINES.find((m) => m.id === id);
    return found ? `${found.brand} ${found.model}` : equipment.machine.model;
  };

  const resolveGrinderModel = (id: string) => {
    if (equipment.grinder.id === id) return equipment.grinder.model;
    const found = GRINDERS.find((g) => g.id === id);
    return found ? found.model : equipment.grinder.model;
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Live Caffeine Decay & Sleep-Safe Tracker */}
      <CaffeineCard shots={shots} beans={beans} t={t} lang={lang} />

      {beans.length > 0 && (
        <select
          value={beanFilter}
          onChange={(e) => setBeanFilter(e.target.value)}
          aria-label={t.logger.selectBean}
          className="w-full rounded-xl px-3.5 py-2.5 text-sm font-semibold border cursor-pointer"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <option value="all">
            {t.history.filterAll} ({shots.length})
          </option>
          {beans.map((b) => (
            <option key={b.id} value={b.id}>
              {b.roaster ? `${b.roaster} — ${b.name}` : b.name}
            </option>
          ))}
        </select>
      )}

      {filtered.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center border space-y-2"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <Coffee className="w-8 h-8 mx-auto" style={{ color: 'var(--text-subtle)' }} />
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {t.history.empty}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((shot) => {
            const bean = beanMap.get(shot.beanId);
            const grinderModel = resolveGrinderModel(shot.grinderId);
            const machineName = resolveMachineName(shot.machineId);
            const isCoachOpen = expandedCoachId === shot.id;
            const coachAdvice = isCoachOpen
              ? getDialInAdvice(shot, bean, equipment, lang, shots)
              : null;

            const tasteBg =
              shot.tasteBalance === 'balanced'
                ? 'var(--success-soft)'
                : shot.tasteBalance === 'sour'
                  ? 'var(--warning-soft)'
                  : 'var(--danger-soft)';
            const tasteColor =
              shot.tasteBalance === 'balanced'
                ? 'var(--success)'
                : shot.tasteBalance === 'sour'
                  ? 'var(--warning)'
                  : 'var(--danger)';

            return (
              <article
                key={shot.id}
                className="rounded-2xl p-4 border space-y-3"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {/* Header: Bean, Roast/Decaf badges, Date, Actions */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => bean && onOpenBean(bean.id)}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center flex-wrap gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      <span className="tabular-nums font-medium">
                        {formatDateTime(shot.timestamp, lang)}
                      </span>
                      {bean && (
                        <>
                          <span>·</span>
                          <span className="font-semibold">{t.enums.roast[bean.roastLevel]}</span>
                          {bean.isDecaf && (
                            <span
                              className="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--info-soft)', color: 'var(--info)' }}
                            >
                              Decaf
                            </span>
                          )}
                          {shot.forFriend && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text-muted)' }}
                            >
                              <Users className="w-2.5 h-2.5" />
                              {t.history.forFriend}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="text-base font-extrabold truncate mt-0.5">
                      {bean ? (bean.roaster ? `${bean.roaster} — ${bean.name}` : bean.name) : '—'}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRepeatShot(shot)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      {t.common.repeat}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t.history.deleteConfirm)) {
                          onDeleteShot(shot.id);
                        }
                      }}
                      title={t.common.delete}
                      aria-label={t.common.delete}
                      className="p-2 rounded-xl border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--surface-2)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Detailed Metrics Grid (Row 1: Recipe & Flow) */}
                <div
                  className="rounded-xl p-2.5 space-y-2 tabular-nums"
                  style={{ backgroundColor: 'var(--surface-2)' }}
                >
                  <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.45fr)_minmax(0,0.85fr)_minmax(0,0.95fr)] gap-1.5 text-center items-baseline">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {grinderModel}
                      </div>
                      <div className="text-sm font-extrabold truncate" style={{ color: 'var(--accent)' }}>
                        {shot.grindSetting}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.history.doseOut}
                      </div>
                      <div className="text-[13px] sm:text-sm font-extrabold whitespace-nowrap tracking-tight">
                        {shot.doseG}→{shot.yieldG}
                        <span className="text-[10px] font-medium ml-0.5" style={{ color: 'var(--text-muted)' }}>
                          g
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.logger.fields.ratio}
                      </div>
                      <div className="text-sm font-extrabold whitespace-nowrap">{calcRatio(shot.doseG, shot.yieldG)}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.logger.fields.flow}
                      </div>
                      <div className="text-sm font-extrabold whitespace-nowrap">
                        {calcFlowRate(shot.yieldG, shot.totalTimeS)}
                        <span className="text-[10px] font-medium ml-0.5" style={{ color: 'var(--text-muted)' }}>
                          g/s
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="h-px" style={{ backgroundColor: 'var(--border)' }} />

                  {/* Row 2: Pre-Infusion, First Drip, Total Time, Basket/Mode */}
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.logger.fields.preInfusion}
                      </div>
                      <div className="text-xs font-bold inline-flex items-center justify-center gap-0.5">
                        <Timer className="w-3 h-3" style={{ color: 'var(--text-subtle)' }} />
                        {shot.preInfusionS}s
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.logger.fields.firstDrip}
                      </div>
                      <div className="text-xs font-bold inline-flex items-center justify-center gap-0.5" style={{ color: 'var(--info)' }}>
                        <Droplets className="w-3 h-3" />
                        {shot.firstDripS}s
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.logger.fields.totalTime}
                      </div>
                      <div className="text-xs font-extrabold">{shot.totalTimeS}s</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                        {t.history.basketMode}
                      </div>
                      <div className="text-[11px] font-bold truncate">
                        {t.enums.basket[shot.basket]} · {t.enums.mode[shot.pullMode]}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Equipment Line */}
                <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-subtle)' }}>
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Wrench className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {machineName} · {grinderModel}
                    </span>
                  </span>
                  <div
                    className="inline-flex items-center gap-1 text-xs font-extrabold tabular-nums shrink-0 px-2 py-0.5 rounded-lg"
                    style={{
                      backgroundColor:
                        shot.rating >= 8
                          ? 'var(--success-soft)'
                          : shot.rating >= 5
                            ? 'var(--accent-soft)'
                            : 'var(--danger-soft)',
                      color:
                        shot.rating >= 8
                          ? 'var(--success)'
                          : shot.rating >= 5
                            ? 'var(--accent)'
                            : 'var(--danger)',
                    }}
                    aria-label={`${shot.rating} / 10`}
                  >
                    <Star className="w-3 h-3 fill-current" />
                    {shot.rating}/10
                  </div>
                </div>

                {/* Taste Balance, Tags & Coach Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                      style={{ backgroundColor: tasteBg, color: tasteColor }}
                    >
                      {t.enums.taste[shot.tasteBalance]}
                    </span>
                    {shot.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: 'var(--surface-2)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {t.enums.tag[tag]}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedCoachId(isCoachOpen ? null : shot.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Sparkles className="w-3 h-3" />
                    {t.history.showCoach}
                    {isCoachOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Shot Notes */}
                {shot.notes && (
                  <p
                    className="text-xs leading-relaxed rounded-xl px-3 py-2 border"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    “{shot.notes}”
                  </p>
                )}

                {/* Expandable On-Device Dial-In Coach Tip */}
                {coachAdvice && (
                  <div
                    className="rounded-xl p-3 border text-xs space-y-1"
                    style={{
                      backgroundColor:
                        coachAdvice.severity === 'good'
                          ? 'var(--success-soft)'
                          : coachAdvice.severity === 'warning'
                            ? 'var(--danger-soft)'
                            : 'var(--accent-soft)',
                      borderColor:
                        coachAdvice.severity === 'good'
                          ? 'var(--success)'
                          : coachAdvice.severity === 'warning'
                            ? 'var(--danger)'
                            : 'var(--accent)',
                    }}
                  >
                    <div className="font-bold">{coachAdvice.headline}</div>
                    <p className="leading-relaxed">{coachAdvice.suggestion}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
