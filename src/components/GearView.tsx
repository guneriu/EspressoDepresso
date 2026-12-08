import { useMemo, useState } from 'react';
import { Check, Search, Sparkles, Wrench } from 'lucide-react';
import {
  DEFAULT_GRINDER,
  DEFAULT_MACHINE,
  ESPRESSO_MACHINES,
  GRINDERS,
} from '../data/equipmentCatalog';
import type { EquipmentSetup, GrinderSpec, MachineSpec } from '../types';
import type { Translations } from '../i18n/translations';
import { fuzzyScore } from '../utils/coffeeMath';

interface GearViewProps {
  equipment: EquipmentSetup;
  onSaveEquipment: (setup: EquipmentSetup) => Promise<void>;
  t: Translations;
}

export function GearView({ equipment, onSaveEquipment, t }: GearViewProps) {
  const [machineQuery, setMachineQuery] = useState('');
  const [grinderQuery, setGrinderQuery] = useState('');
  const [showMachineList, setShowMachineList] = useState(false);
  const [showGrinderList, setShowGrinderList] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [machine, setMachine] = useState<MachineSpec>(equipment.machine);
  const [grinder, setGrinder] = useState<GrinderSpec>(equipment.grinder);

  const filteredMachines = useMemo(() => {
    return ESPRESSO_MACHINES.map((m) => ({
      item: m,
      score: fuzzyScore(machineQuery, `${m.brand} ${m.model}`),
    }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.item);
  }, [machineQuery]);

  const filteredGrinders = useMemo(() => {
    return GRINDERS.map((g) => ({
      item: g,
      score: fuzzyScore(grinderQuery, `${g.brand} ${g.model}`),
    }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.item);
  }, [grinderQuery]);

  const persist = async (nextMachine: MachineSpec, nextGrinder: GrinderSpec) => {
    await onSaveEquipment({
      id: 'default',
      machine: nextMachine,
      grinder: nextGrinder,
      onboardingCompleted: true,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleQuickDefault = async () => {
    const nextM = { ...DEFAULT_MACHINE };
    const nextG = { ...DEFAULT_GRINDER };
    setMachine(nextM);
    setGrinder(nextG);
    await persist(nextM, nextG);
  };

  const handleAddCustomMachine = () => {
    const customName = machineQuery.trim() || 'Custom Machine';
    const custom: MachineSpec = {
      id: `custom-machine-${Date.now()}`,
      brand: 'Custom',
      model: customName,
      portafilterMm: 58,
      brewTempC: 93,
      hasPid: true,
      tempNote: '93 °C',
      pumpBar: 9,
      maxPreInfusionS: 10,
      defaultBaskets: ['2-cup', '1-cup'],
      isCustom: true,
    };
    setMachine(custom);
    setMachineQuery('');
    setShowMachineList(false);
    persist(custom, grinder);
  };

  const handleAddCustomGrinder = () => {
    const customName = grinderQuery.trim() || 'Custom Grinder';
    const custom: GrinderSpec = {
      id: `custom-grinder-${Date.now()}`,
      brand: 'Custom',
      model: customName,
      dialMin: 0,
      dialMax: 100,
      stepSize: 0.5,
      micronsPerStep: 12,
      burrSpec: '54 mm flat',
      trueZeroOffset: 0,
      isCustom: true,
    };
    setGrinder(custom);
    setGrinderQuery('');
    setShowGrinderList(false);
    persist(machine, custom);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Quick Select Banner */}
      <button
        type="button"
        onClick={handleQuickDefault}
        className="w-full rounded-2xl p-3.5 border flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99] transition-transform"
        style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
            {t.gear.quickSelectDefault}
          </span>
        </div>
        {savedToast && (
          <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: 'var(--success)' }}>
            <Check className="w-3.5 h-3.5" />
            {t.gear.saved}
          </span>
        )}
      </button>

      {/* Espresso Machine Card */}
      <div
        className="rounded-2xl p-4 border space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.gear.machine}
            </h2>
          </div>
          <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
            {machine.portafilterMm} mm · {machine.pumpBar} bar
          </span>
        </div>

        <div className="text-lg font-extrabold">
          {machine.brand} {machine.model}
        </div>

        {/* Fuzzy Autocomplete Search */}
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-subtle)' }}
          />
          <input
            type="search"
            value={machineQuery}
            onFocus={() => setShowMachineList(true)}
            onChange={(e) => {
              setMachineQuery(e.target.value);
              setShowMachineList(true);
            }}
            placeholder={t.gear.searchMachine}
            className="w-full rounded-xl pl-9 pr-3 py-2.5 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
          {showMachineList && (
            <div
              className="mt-1.5 rounded-xl border overflow-hidden divide-y max-h-60 overflow-y-auto"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              {filteredMachines.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMachine({ ...m });
                    setMachineQuery('');
                    setShowMachineList(false);
                    persist({ ...m }, grinder);
                  }}
                  className="w-full px-3.5 min-h-11 py-2 text-left flex items-center justify-between gap-2 text-sm hover:opacity-80 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="font-semibold">
                    {m.brand} {m.model}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {m.portafilterMm}mm · {m.tempNote}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={handleAddCustomMachine}
                className="w-full px-3.5 py-2.5 text-left text-xs font-bold cursor-pointer"
                style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
              >
                {t.gear.addCustomMachine} {machineQuery.trim() ? `“${machineQuery.trim()}”` : ''}
              </button>
            </div>
          )}
        </div>

        {/* Editable Hardware Specs */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <SpecNumberInput
            label={`${t.gear.specs.portafilter} (mm)`}
            value={machine.portafilterMm}
            onChange={(v) => {
              const next = { ...machine, portafilterMm: v };
              setMachine(next);
              persist(next, grinder);
            }}
          />
          <SpecNumberInput
            label={`${t.gear.specs.brewTemp} (°C)`}
            value={machine.brewTempC}
            onChange={(v) => {
              const next = { ...machine, brewTempC: v };
              setMachine(next);
              persist(next, grinder);
            }}
          />
          <SpecNumberInput
            label={`${t.gear.specs.pressure} (bar)`}
            value={machine.pumpBar}
            onChange={(v) => {
              const next = { ...machine, pumpBar: v };
              setMachine(next);
              persist(next, grinder);
            }}
          />
          <SpecNumberInput
            label={`${t.gear.specs.maxPi} (s)`}
            value={machine.maxPreInfusionS}
            onChange={(v) => {
              const next = { ...machine, maxPreInfusionS: v };
              setMachine(next);
              persist(next, grinder);
            }}
          />
        </div>
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {machine.tempNote}
        </div>
      </div>

      {/* Grinder Card */}
      <div
        className="rounded-2xl p-4 border space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.gear.grinder}
            </h2>
          </div>
          <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
            {grinder.burrSpec}
          </span>
        </div>

        <div className="text-lg font-extrabold">
          {grinder.brand} {grinder.model}
        </div>

        {/* Fuzzy Autocomplete Search */}
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-subtle)' }}
          />
          <input
            type="search"
            value={grinderQuery}
            onFocus={() => setShowGrinderList(true)}
            onChange={(e) => {
              setGrinderQuery(e.target.value);
              setShowGrinderList(true);
            }}
            placeholder={t.gear.searchGrinder}
            className="w-full rounded-xl pl-9 pr-3 py-2.5 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
          {showGrinderList && (
            <div
              className="mt-1.5 rounded-xl border overflow-hidden divide-y max-h-60 overflow-y-auto"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              {filteredGrinders.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGrinder({ ...g });
                    setGrinderQuery('');
                    setShowGrinderList(false);
                    persist(machine, { ...g });
                  }}
                  className="w-full px-3.5 min-h-11 py-2 text-left flex items-center justify-between gap-2 text-sm hover:opacity-80 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="font-semibold">
                    {g.brand} {g.model}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {g.dialMin}–{g.dialMax} · ~{g.micronsPerStep}µm
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={handleAddCustomGrinder}
                className="w-full px-3.5 py-2.5 text-left text-xs font-bold cursor-pointer"
                style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
              >
                {t.gear.addCustomGrinder} {grinderQuery.trim() ? `“${grinderQuery.trim()}”` : ''}
              </button>
            </div>
          )}
        </div>

        {/* Editable Grinder Specs */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <SpecNumberInput
            label={t.gear.specs.dialRange + ' (Max)'}
            value={grinder.dialMax}
            onChange={(v) => {
              const next = { ...grinder, dialMax: v };
              setGrinder(next);
              persist(machine, next);
            }}
          />
          <SpecNumberInput
            label={t.gear.specs.stepSize}
            step={0.1}
            value={grinder.stepSize}
            onChange={(v) => {
              const next = { ...grinder, stepSize: Math.max(0.1, v) };
              setGrinder(next);
              persist(machine, next);
            }}
          />
          <SpecNumberInput
            label={t.gear.specs.micronsPerStep}
            value={grinder.micronsPerStep}
            onChange={(v) => {
              const next = { ...grinder, micronsPerStep: v };
              setGrinder(next);
              persist(machine, next);
            }}
          />
          <SpecNumberInput
            label={t.gear.specs.trueZero}
            step={0.5}
            value={grinder.trueZeroOffset}
            onChange={(v) => {
              const next = { ...grinder, trueZeroOffset: v };
              setGrinder(next);
              persist(machine, next);
            }}
          />
        </div>
        <p className="text-[11px]" style={{ color: 'var(--text-subtle)' }}>
          {t.gear.specs.trueZeroHint}
        </p>
      </div>
    </div>
  );
}

function SpecNumberInput({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  step?: number;
}) {
  return (
    <div
      className="rounded-xl px-3 py-2 border"
      style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
    >
      <label className="block text-[11px] font-semibold mb-0.5" style={{ color: 'var(--text-muted)' }}>
        {label}
      </label>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full bg-transparent text-sm font-bold tabular-nums focus:outline-none"
      />
    </div>
  );
}
