import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface StepperFieldProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  precision?: number;
  highlight?: boolean;
  sublabel?: string;
  variant?: 'wide' | 'stacked' | 'row';
}

export function StepperField({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = 999,
  unit,
  precision = 1,
  highlight = false,
  sublabel,
  variant = 'wide',
}: StepperFieldProps) {
  const [draft, setDraft] = useState<string>(Number.isNaN(value) ? '' : String(value));
  const [isFocused, setIsFocused] = useState(false);

  // Keep draft synced with external value changes (e.g. +/- buttons, Repeat, Target Ratio chips)
  useEffect(() => {
    if (!isFocused) {
      setDraft(Number.isNaN(value) ? '' : String(value));
    }
  }, [value, isFocused]);

  const clamp = (n: number) => {
    const clamped = Math.min(max, Math.max(min, n));
    return Number(clamped.toFixed(precision));
  };

  const dec = () => {
    const next = clamp(value - step);
    onChange(next);
    setDraft(String(next));
  };

  const inc = () => {
    const next = clamp(value + step);
    onChange(next);
    setDraft(String(next));
  };

  const inputStep = precision >= 2 ? 0.01 : precision === 1 ? 0.1 : 1;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Support both '.' and ',' decimal separators on mobile keyboards
    const raw = e.target.value.replace(',', '.');
    setDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      onChange(clamp(parsed));
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseFloat(draft.replace(',', '.'));
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
    } else {
      const next = clamp(parsed);
      onChange(next);
      setDraft(String(next));
    }
  };

  if (variant === 'row') {
    return (
      <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
            {label}
          </div>
          {sublabel && (
            <div className="text-[11px] truncate" style={{ color: 'var(--text-subtle)' }}>
              {sublabel}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={dec}
            aria-label={`Decrease ${label}`}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform border cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="flex items-baseline justify-center w-16 gap-0.5">
            <input
              type="number"
              inputMode="decimal"
              step={inputStep}
              min={min}
              max={max}
              value={draft}
              onFocus={() => setIsFocused(true)}
              onBlur={handleBlur}
              onChange={handleInputChange}
              aria-label={label}
              className="w-12 text-right bg-transparent font-bold text-xl tabular-nums focus:outline-none"
              style={{ color: 'var(--text)' }}
            />
            {unit && (
              <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                {unit}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={inc}
            aria-label={`Increase ${label}`}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform border cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (variant === 'stacked') {
    return (
      <div
        className="rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5"
        style={{
          backgroundColor: highlight ? 'var(--accent-soft)' : 'var(--surface)',
          borderColor: highlight ? 'var(--accent)' : 'var(--border)',
        }}
      >
        <div className="flex items-baseline justify-between gap-1">
          <span
            className="text-[11px] font-bold uppercase tracking-wider"
            style={{ color: highlight ? 'var(--accent)' : 'var(--text-muted)' }}
          >
            {label}
          </span>
          {sublabel && (
            <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-subtle)' }}>
              {sublabel}
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-center gap-1 py-0.5">
          <input
            type="number"
            inputMode="decimal"
            step={inputStep}
            min={min}
            max={max}
            value={draft}
            onFocus={() => setIsFocused(true)}
            onBlur={handleBlur}
            onChange={handleInputChange}
            aria-label={label}
            className="w-24 text-center bg-transparent font-extrabold text-3xl tracking-tight tabular-nums focus:outline-none"
            style={{ color: 'var(--text)' }}
          />
          {unit && (
            <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
              {unit}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={dec}
            aria-label={`Decrease ${label}`}
            className="h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform border cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={inc}
            aria-label={`Increase ${label}`}
            className="h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform border cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl p-3.5 border transition-colors"
      style={{
        backgroundColor: highlight ? 'var(--accent-soft)' : 'var(--surface)',
        borderColor: highlight ? 'var(--accent)' : 'var(--border)',
      }}
    >
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <span
          className="text-[11px] font-bold uppercase tracking-wider"
          style={{ color: highlight ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          {label}
        </span>
        {sublabel && (
          <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-subtle)' }}>
            {sublabel}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={dec}
          aria-label={`Decrease ${label}`}
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform border cursor-pointer"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: highlight ? 'var(--accent)' : 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Minus className="w-5 h-5" />
        </button>

        <div className="flex items-baseline justify-center min-w-0 flex-1 gap-1">
          <input
            type="number"
            inputMode="decimal"
            step={inputStep}
            min={min}
            max={max}
            value={draft}
            onFocus={() => setIsFocused(true)}
            onBlur={handleBlur}
            onChange={handleInputChange}
            aria-label={label}
            className="w-28 text-center bg-transparent font-extrabold text-3xl tracking-tight tabular-nums focus:outline-none"
            style={{ color: 'var(--text)' }}
          />
          {unit && (
            <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
              {unit}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={inc}
          aria-label={`Increase ${label}`}
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-transform border cursor-pointer"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: highlight ? 'var(--accent)' : 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
