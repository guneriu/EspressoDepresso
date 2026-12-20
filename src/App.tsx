import { useEffect, useMemo, useState } from 'react';
import { Coffee, HelpCircle, History, PlusCircle, Settings, Wrench, Zap } from 'lucide-react';
import { computeCaffeineSnapshot } from './utils/caffeineMath';
import { DEFAULT_GRINDER, DEFAULT_MACHINE } from './data/equipmentCatalog';
import { createSeedData } from './data/seedData';
import {
  deleteBeanAndShots,
  deleteShot,
  loadAllData,
  replaceAllData,
  saveBean,
  saveEquipment,
  saveShot,
} from './db/indexedDb';
import { pushCurrentDataToLocalSync, syncWithLocalServer } from './db/localSync';
import { TRANSLATIONS } from './i18n/translations';
import type {
  ActiveTab,
  BackupPayload,
  Bean,
  EquipmentSetup,
  Language,
  Shot,
  ThemeMode,
} from './types';
import { BeansView } from './components/BeansView';
import { CoachGuideModal } from './components/CoachGuideModal';
import { GearView } from './components/GearView';
import { HistoryView } from './components/HistoryView';
import { OnboardingView } from './components/OnboardingView';
import { SettingsView } from './components/SettingsView';
import { ShotLoggerView } from './components/ShotLoggerView';

const LANG_KEY = 'puckyeah-lang';
const THEME_KEY = 'puckyeah-color-scheme';

function getInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore
  }
  return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'system';
}

function applyThemeToDocument(mode: ThemeMode) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', mode === 'system' ? 'light dark' : mode);
  }
  try {
    if (mode === 'system') {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, mode);
    }
  } catch {
    // ignore
  }
}

export function App() {
  const [hydrated, setHydrated] = useState(false);
  const [lang, setLang] = useState<Language>(getInitialLang);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<ActiveTab>('log');

  const [equipment, setEquipment] = useState<EquipmentSetup | null>(null);
  const [beans, setBeans] = useState<Bean[]>([]);
  const [shots, setShots] = useState<Shot[]>([]);

  const [selectedBeanId, setSelectedBeanId] = useState<string | null>(null);
  const [repeatSourceShot, setRepeatSourceShot] = useState<Shot | null>(null);
  const [addBeanSignal, setAddBeanSignal] = useState(0);
  const [coachGuideOpen, setCoachGuideOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const t = TRANSLATIONS[lang];
  const liveCaffeine = useMemo(
    () => computeCaffeineSnapshot(shots, beans, nowTick),
    [shots, beans, nowTick],
  );

  // Keep header caffeine readout updating live every 30s (and immediately after saving a shot)
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Hydrate instantly from IndexedDB (0ms offline-first), then sync in background on LAN
  useEffect(() => {
    let active = true;
    (async () => {
      const localData = await loadAllData();
      if (!active) return;
      setEquipment(localData.equipment);
      setBeans(localData.beans);
      setShots(localData.shots);
      setHydrated(true);

      const updated = await syncWithLocalServer();
      if (!active || !updated) return;
      const syncedData = await loadAllData();
      if (!active) return;
      setEquipment(syncedData.equipment);
      setBeans(syncedData.beans);
      setShots(syncedData.shots);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Re-sync when returning to tab or waking phone
  useEffect(() => {
    const handleResume = async () => {
      if (document.visibilityState === 'hidden') return;
      const updated = await syncWithLocalServer();
      if (updated) {
        const data = await loadAllData();
        setEquipment(data.equipment);
        setBeans(data.beans);
        setShots(data.shots);
      }
    };
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    return () => {
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, []);

  // Sync <html lang> and localStorage
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Sync theme & cross-tab storage event
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setTheme(next);
      }
      if (e.key === LANG_KEY && (e.newValue === 'en' || e.newValue === 'tr')) {
        setLang(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const refreshAll = async (pushToLan = false) => {
    const data = await loadAllData();
    setEquipment(data.equipment);
    setBeans(data.beans);
    setShots(data.shots);
    setNowTick(Date.now());
    if (pushToLan) {
      void pushCurrentDataToLocalSync();
    }
  };

  const handleOnboardingComplete = async (setup: EquipmentSetup, includeSample: boolean) => {
    if (includeSample) {
      const seed = createSeedData();
      await replaceAllData({
        equipment: setup,
        beans: seed.beans,
        shots: seed.shots,
      });
    } else {
      await saveEquipment(setup);
    }
    await refreshAll(true);
  };

  const handleSaveShot = async (shot: Shot) => {
    await saveShot(shot);
    // Deduct dose from bean remainingG
    const targetBean = beans.find((b) => b.id === shot.beanId);
    if (targetBean) {
      const updatedBean: Bean = {
        ...targetBean,
        remainingG: Math.max(0, Number((targetBean.remainingG - shot.doseG).toFixed(1))),
      };
      await saveBean(updatedBean);
    }
    await refreshAll(true);
  };

  const handleDeleteShot = async (shotId: string) => {
    await deleteShot(shotId);
    await refreshAll(true);
  };

  const handleSaveBean = async (bean: Bean) => {
    await saveBean(bean);
    await refreshAll(true);
  };

  const handleDeleteBean = async (beanId: string) => {
    await deleteBeanAndShots(beanId);
    await refreshAll(true);
  };

  const handleSaveEquipment = async (setup: EquipmentSetup) => {
    await saveEquipment(setup);
    setEquipment(setup);
    void pushCurrentDataToLocalSync();
  };

  const handleRepeatShot = (shot: Shot) => {
    setRepeatSourceShot(shot);
    setActiveTab('log');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBeanDashboard = (beanId: string) => {
    setSelectedBeanId(beanId);
    setActiveTab('beans');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickAddBean = () => {
    setSelectedBeanId(null);
    setActiveTab('beans');
    setAddBeanSignal((n) => n + 1);
  };

  const handleImportBackup = async (payload: BackupPayload) => {
    await replaceAllData({
      equipment: payload.equipment ?? {
        id: 'default',
        machine: { ...DEFAULT_MACHINE },
        grinder: { ...DEFAULT_GRINDER },
        onboardingCompleted: true,
      },
      beans: payload.beans,
      shots: payload.shots,
    });
    await refreshAll(true);
  };

  const handleLoadSampleData = async () => {
    const seed = createSeedData();
    await replaceAllData(seed);
    await refreshAll(true);
  };

  const handleClearAllData = async () => {
    const fallbackSetup: EquipmentSetup = equipment ?? {
      id: 'default',
      machine: { ...DEFAULT_MACHINE },
      grinder: { ...DEFAULT_GRINDER },
      onboardingCompleted: true,
    };
    await replaceAllData({
      equipment: fallbackSetup,
      beans: [],
      shots: [],
    });
    setSelectedBeanId(null);
    await refreshAll(true);
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <Coffee className="w-8 h-8 animate-pulse" style={{ color: 'var(--accent)' }} />
      </div>
    );
  }

  if (!equipment || !equipment.onboardingCompleted) {
    return (
      <OnboardingView
        onComplete={handleOnboardingComplete}
        lang={lang}
        onChangeLang={setLang}
        t={t}
      />
    );
  }

  const navItems: { id: ActiveTab; label: string; Icon: typeof PlusCircle }[] = [
    { id: 'log', label: t.nav.log, Icon: PlusCircle },
    { id: 'beans', label: t.nav.beans, Icon: Coffee },
    { id: 'history', label: t.nav.history, Icon: History },
    { id: 'gear', label: t.nav.gear, Icon: Wrench },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
  ];

  return (
    <div className="min-h-dvh flex flex-col max-w-lg mx-auto">
      {/* Sticky Top Header */}
      <header
        className="sticky top-0 z-20 px-4 py-2.5 min-h-14 border-b backdrop-blur-md flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 90%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="min-w-0 flex flex-col">
          <span className="brand-wordmark text-[17px] leading-tight truncate" style={{ color: 'var(--text)' }}>
            Espresso<span style={{ color: 'var(--accent)' }}>Depresso</span>
          </span>
          <span
            className="text-[11px] font-semibold leading-tight truncate mt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            {equipment.machine.model} · {equipment.grinder.model}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {liveCaffeine.currentMg > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              title={t.caffeine.title}
              className="px-2.5 min-h-9 rounded-xl text-xs font-extrabold tabular-nums border inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
              style={{
                backgroundColor:
                  liveCaffeine.status === 'high' ? 'var(--danger-soft)' : 'var(--success-soft)',
                borderColor:
                  liveCaffeine.status === 'high' ? 'var(--danger)' : 'var(--success)',
                color: liveCaffeine.status === 'high' ? 'var(--danger)' : 'var(--success)',
              }}
            >
              <Zap className="w-3 h-3 fill-current" />
              {liveCaffeine.currentMg}mg
            </button>
          )}

          {/* Compact EN / TR Quick Toggle */}
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'tr' : 'en')}
            title={t.settings.language}
            aria-label="Toggle language EN/TR"
            className="px-2.5 min-h-9 rounded-xl text-xs font-extrabold uppercase border cursor-pointer shrink-0 active:scale-95 transition-transform"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            {lang === 'en' ? 'EN/TR' : 'TR/EN'}
          </button>

          {/* Compact Coach Guide Button */}
          <button
            type="button"
            onClick={() => setCoachGuideOpen(true)}
            title={t.coachGuide.title}
            aria-label={t.coachGuide.title}
            className="w-9 h-9 rounded-xl border inline-flex items-center justify-center cursor-pointer shrink-0 active:scale-95 transition-transform"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 px-4 pt-3.5 pb-24">
        {activeTab === 'log' && (
          <ShotLoggerView
            beans={beans}
            shots={shots}
            equipment={equipment}
            repeatSourceShot={repeatSourceShot}
            onClearRepeatSource={() => setRepeatSourceShot(null)}
            onSaveShot={handleSaveShot}
            onOpenBeanDashboard={handleOpenBeanDashboard}
            onQuickAddBean={handleQuickAddBean}
            onOpenCoachGuide={() => setCoachGuideOpen(true)}
            t={t}
            lang={lang}
          />
        )}

        {activeTab === 'beans' && (
          <BeansView
            beans={beans}
            shots={shots}
            equipment={equipment}
            selectedBeanId={selectedBeanId}
            onSelectBean={setSelectedBeanId}
            onSaveBean={handleSaveBean}
            onDeleteBean={handleDeleteBean}
            onRepeatShot={handleRepeatShot}
            openAddModalSignal={addBeanSignal}
            t={t}
            lang={lang}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            shots={shots}
            beans={beans}
            equipment={equipment}
            onRepeatShot={handleRepeatShot}
            onDeleteShot={handleDeleteShot}
            onOpenBean={handleOpenBeanDashboard}
            t={t}
            lang={lang}
          />
        )}

        {activeTab === 'gear' && (
          <GearView equipment={equipment} onSaveEquipment={handleSaveEquipment} t={t} />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            lang={lang}
            onChangeLang={setLang}
            theme={theme}
            onChangeTheme={setTheme}
            beans={beans}
            shots={shots}
            onImportBackup={handleImportBackup}
            onLoadSampleData={handleLoadSampleData}
            onClearAllData={handleClearAllData}
            t={t}
          />
        )}
      </main>

      {/* Thumb-Friendly Bottom Navigation */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-20 border-t pb-safe backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 px-2 pt-1.5 pb-1">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  if (id !== 'beans') setSelectedBeanId(null);
                }}
                className="flex flex-col items-center justify-center min-h-12 py-1.5 rounded-xl gap-0.5 cursor-pointer transition-colors"
                style={{
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-bold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <CoachGuideModal
        open={coachGuideOpen}
        onClose={() => setCoachGuideOpen(false)}
        t={t}
      />
    </div>
  );
}

export default App;
