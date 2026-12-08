import { useState } from 'react';
import { Coffee, Sparkles, ArrowRight } from 'lucide-react';
import {
  DEFAULT_GRINDER,
  DEFAULT_MACHINE,
  ESPRESSO_MACHINES,
  GRINDERS,
} from '../data/equipmentCatalog';
import type { EquipmentSetup, Language } from '../types';
import type { Translations } from '../i18n/translations';

interface OnboardingViewProps {
  onComplete: (setup: EquipmentSetup, includeSampleData: boolean) => Promise<void>;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  t: Translations;
}

export function OnboardingView({ onComplete, lang, onChangeLang, t }: OnboardingViewProps) {
  const [machineId, setMachineId] = useState(DEFAULT_MACHINE.id);
  const [grinderId, setGrinderId] = useState(DEFAULT_GRINDER.id);
  const [includeSamples, setIncludeSamples] = useState(true);

  const selectedMachine = ESPRESSO_MACHINES.find((m) => m.id === machineId) ?? DEFAULT_MACHINE;
  const selectedGrinder = GRINDERS.find((g) => g.id === grinderId) ?? DEFAULT_GRINDER;

  const handleQuickStart = () => {
    onComplete(
      {
        id: 'default',
        machine: { ...DEFAULT_MACHINE },
        grinder: { ...DEFAULT_GRINDER },
        onboardingCompleted: true,
      },
      includeSamples,
    );
  };

  const handleCustomStart = () => {
    onComplete(
      {
        id: 'default',
        machine: { ...selectedMachine },
        grinder: { ...selectedGrinder },
        onboardingCompleted: true,
      },
      includeSamples,
    );
  };

  return (
    <div className="min-h-dvh flex flex-col justify-center px-5 py-8 max-w-md mx-auto space-y-6">
      {/* Language switcher */}
      <div className="flex justify-end">
        <div
          className="inline-flex rounded-xl p-1 border"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          {(['en', 'tr'] as Language[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onChangeLang(l)}
              className="px-3 py-1 rounded-lg text-xs font-bold uppercase cursor-pointer"
              style={{
                backgroundColor: lang === l ? 'var(--accent)' : 'transparent',
                color: lang === l ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Hero */}
      <div className="text-center space-y-2.5">
        <div
          className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center shadow-md"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Coffee className="w-9 h-9" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">{t.onboarding.welcome}</h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {t.onboarding.subtitle}
        </p>
      </div>

      {/* 2-Tap Quick Setup Card */}
      <div
        className="rounded-2xl p-4 border space-y-3"
        style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
      >
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t.onboarding.quickSetupTitle}</span>
        </div>
        <div className="text-base font-extrabold">{t.onboarding.quickSetupDesc}</div>
        <button
          type="button"
          onClick={handleQuickStart}
          className="w-full py-3.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform shadow-sm"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          {t.onboarding.quickSetupBtn}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Sample Data Toggle */}
      <label
        className="flex items-start justify-between gap-3 rounded-2xl p-4 border cursor-pointer"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="space-y-0.5">
          <div className="text-sm font-bold">{t.onboarding.loadSampleToggle}</div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t.onboarding.loadSampleDesc}
          </div>
        </div>
        <input
          type="checkbox"
          checked={includeSamples}
          onChange={(e) => setIncludeSamples(e.target.checked)}
          className="w-5 h-5 mt-0.5 shrink-0 accent-[var(--accent)]"
        />
      </label>

      {/* Or Pick Your Own Gear */}
      <div
        className="rounded-2xl p-4 border space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t.onboarding.orChooseOwn}
        </div>
        <select
          value={machineId}
          onChange={(e) => setMachineId(e.target.value)}
          aria-label={t.gear.machine}
          className="w-full rounded-xl px-3 py-2.5 text-sm font-semibold border"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          {ESPRESSO_MACHINES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.brand} {m.model} ({m.portafilterMm}mm)
            </option>
          ))}
        </select>

        <select
          value={grinderId}
          onChange={(e) => setGrinderId(e.target.value)}
          aria-label={t.gear.grinder}
          className="w-full rounded-xl px-3 py-2.5 text-sm font-semibold border"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          {GRINDERS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.brand} {g.model} ({g.burrSpec})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleCustomStart}
          className="w-full py-3 rounded-xl font-bold text-sm border cursor-pointer"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          {t.onboarding.startBrewing}
        </button>
      </div>
    </div>
  );
}
