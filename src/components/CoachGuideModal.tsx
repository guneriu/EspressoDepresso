import { AlertCircle, Gauge, Milk, SlidersHorizontal, Tag } from 'lucide-react';
import type { RoastLevel, TasteTag } from '../types';
import type { Translations } from '../i18n/translations';
import { ROAST_RATIO_PROFILES } from '../utils/coffeeMath';
import { ModalDialog } from './ModalDialog';

interface CoachGuideModalProps {
  open: boolean;
  onClose: () => void;
  t: Translations;
}

const ROAST_ORDER: RoastLevel[] = ['dark', 'medium-dark', 'medium', 'omni', 'light'];

const ROAST_CAPS = ROAST_ORDER.map((level) => {
  const p = ROAST_RATIO_PROFILES[level];
  return {
    level,
    sweetSpot: `1:${p.safeMin.toFixed(2)}–${p.safeMax.toFixed(2)}`,
    maxCap: `1:${p.maxSafeRatio.toFixed(2)}`,
  };
});

const ORDERED_TAGS: TasteTag[] = [
  'with-milk',
  'astringent',
  'choked',
  'gushed',
  'thin',
  'syrupy',
];

const DEFECT_TAGS = new Set<TasteTag>(['astringent', 'choked', 'gushed']);

export function CoachGuideModal({ open, onClose, t }: CoachGuideModalProps) {
  const g = t.coachGuide;

  return (
    <ModalDialog open={open} onClose={onClose} title={g.title} closeLabel={t.common.close}>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {g.subtitle}
        </p>

        {/* 1. Roast Ratio Caps Table */}
        <section className="space-y-2.5">
          <div
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Gauge className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <h2>{g.roastCapsTitle}</h2>
          </div>

          <div
            role="region"
            aria-label={g.roastTableAria}
            tabIndex={0}
            className="ref-table-wrapper"
          >
            <table className="ref-table tabular-nums">
              <thead>
                <tr>
                  <th scope="col">{g.roastCols.roast}</th>
                  <th scope="col">{g.roastCols.sweetSpot}</th>
                  <th scope="col">{g.roastCols.maxCap}</th>
                </tr>
              </thead>
              <tbody>
                {ROAST_CAPS.map(({ level, sweetSpot, maxCap }) => (
                  <tr key={level}>
                    <th scope="row">{t.enums.roast[level]}</th>
                    <td className="tabular-nums font-medium">{sweetSpot}</td>
                    <td
                      className="tabular-nums font-bold"
                      style={{ color: 'var(--accent)' }}
                    >
                      {g.maxPrefix} {maxCap}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Modifier Badges: Decaf & With Milk */}
          <div className="grid grid-cols-1 gap-2">
            <div
              className="rounded-xl px-3 py-2.5 border space-y-1.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'color-mix(in srgb, var(--accent) 40%, var(--border))',
              }}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  <Milk className="w-3 h-3" />
                  {g.milkBadge}
                </span>
                <p className="text-xs leading-snug" style={{ color: 'var(--text)' }}>
                  {g.milkNote}
                </p>
              </div>
              <div
                className="pt-1.5 border-t space-y-0.5"
                style={{ borderColor: 'color-mix(in srgb, var(--accent) 25%, var(--border))' }}
              >
                <div className="text-[11px] font-extrabold" style={{ color: 'var(--accent)' }}>
                  {g.milkLoggingTitle}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {g.milkLoggingBody}
                </p>
              </div>
            </div>

            <div
              className="rounded-xl px-3 py-2.5 border flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--warning-soft)',
                borderColor: 'color-mix(in srgb, var(--warning) 40%, var(--border))',
              }}
            >
              <span
                className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums"
                style={{ backgroundColor: 'var(--warning)', color: 'var(--warning-text)' }}
              >
                {g.decafBadge}
              </span>
              <p className="text-xs leading-snug" style={{ color: 'var(--text)' }}>
                {g.decafNote}
              </p>
            </div>
          </div>
        </section>

        {/* 2. Tag Effects */}
        <section className="space-y-2.5">
          <div
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Tag className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <h2>{g.tagsTitle}</h2>
          </div>

          <ul className="space-y-2">
            {ORDERED_TAGS.map((tag) => {
              const isMilk = tag === 'with-milk';
              const isDefect = DEFECT_TAGS.has(tag);
              return (
                <li
                  key={tag}
                  className="rounded-xl px-3 py-2.5 border"
                  style={{
                    backgroundColor: isMilk ? 'var(--accent-soft)' : 'var(--surface-2)',
                    borderColor: isMilk ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className="text-xs font-extrabold"
                      style={{ color: isMilk ? 'var(--accent)' : 'var(--text)' }}
                    >
                      {t.enums.tag[tag]}
                    </span>
                    {isMilk && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {g.withMilkHighlightBadge}
                      </span>
                    )}
                    {isDefect && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        aria-hidden="true"
                        style={{
                          backgroundColor:
                            tag === 'astringent' ? 'var(--warning)' : 'var(--danger)',
                        }}
                      />
                    )}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {g.tagEffects[tag]}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        {/* 3. Sour vs. Astringent Quick Check */}
        <section
          className="rounded-xl p-3.5 border space-y-1.5"
          style={{
            backgroundColor: 'var(--warning-soft)',
            borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))',
          }}
        >
          <div
            className="flex items-center gap-1.5 text-xs font-extrabold"
            style={{ color: 'var(--warning)' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <h2>{g.disambigTitle}</h2>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text)' }}>
            {g.disambigBody}
          </p>
        </section>

        {/* 4. Single Variable Rule */}
        <section
          className="rounded-xl p-3.5 border space-y-1.5"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            <SlidersHorizontal
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
            <h2>{g.singleVarTitle}</h2>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {g.singleVarBody}
          </p>
        </section>
      </div>
    </ModalDialog>
  );
}
