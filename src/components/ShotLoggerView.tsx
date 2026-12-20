import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Coffee,
  Droplets,
  HelpCircle,
  Milk,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  ArrowRight,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type {
  BasketType,
  Bean,
  EquipmentSetup,
  Language,
  PullMode,
  Shot,
  TasteBalance,
  TasteTag,
} from '../types';
import type { Translations } from '../i18n/translations';
import { calcFlowRate, calcRatio } from '../utils/coffeeMath';
import { getDialInAdvice, type CoachAdvice } from '../utils/dialInCoach';
import { BrewGuideModal } from './BrewGuideModal';
import { StepperField } from './StepperField';

interface ShotLoggerViewProps {
  beans: Bean[];
  shots: Shot[];
  equipment: EquipmentSetup;
  repeatSourceShot: Shot | null;
  onClearRepeatSource: () => void;
  onSaveShot: (shot: Shot) => Promise<void>;
  onOpenBeanDashboard: (beanId: string) => void;
  onQuickAddBean: () => void;
  onOpenCoachGuide: () => void;
  t: Translations;
  lang: Language;
}

const ALL_TAGS: TasteTag[] = ['thin', 'syrupy', 'astringent', 'choked', 'gushed', 'with-milk'];
const DRAFT_KEY = 'puckyeah-shot-draft-v1';

interface ShotDraft {
  beanId: string;
  grindSetting: number;
  doseG: number;
  yieldG: number;
  basket: BasketType;
  pullMode: PullMode;
  preInfusionS: number;
  firstDripS: number;
  totalTimeS: number;
  tasteBalance: TasteBalance;
  tags: TasteTag[];
  rating: number;
  notes: string;
  forFriend?: boolean;
  timerRunning: boolean;
  timerStartedAt: number;
  elapsedMs: number;
  piMarked: boolean;
  dripMarked: boolean;
  dirty: boolean;
}

function loadShotDraft(): ShotDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShotDraft;
    if (!parsed || typeof parsed.grindSetting !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearShotDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function ShotLoggerView({
  beans,
  shots,
  equipment,
  repeatSourceShot,
  onClearRepeatSource,
  onSaveShot,
  onOpenBeanDashboard,
  onQuickAddBean,
  onOpenCoachGuide,
  t,
  lang,
}: ShotLoggerViewProps) {
  const activeBeans = useMemo(() => beans.filter((b) => !b.archived), [beans]);
  const initialDraft = useMemo(() => (repeatSourceShot ? null : loadShotDraft()), [repeatSourceShot]);
  const defaultBeanId =
    repeatSourceShot?.beanId ??
    (initialDraft?.beanId && beans.some((b) => b.id === initialDraft.beanId)
      ? initialDraft.beanId
      : undefined) ??
    activeBeans[0]?.id ??
    beans[0]?.id ??
    '';

  const [beanId, setBeanId] = useState<string>(defaultBeanId);
  const [grindSetting, setGrindSetting] = useState<number>(initialDraft?.grindSetting ?? 26.5);
  const [doseG, setDoseG] = useState<number>(initialDraft?.doseG ?? 18.0);
  const [yieldG, setYieldG] = useState<number>(initialDraft?.yieldG ?? 36);
  const [basket, setBasket] = useState<BasketType>(initialDraft?.basket ?? '2-cup');
  const [pullMode, setPullMode] = useState<PullMode>(initialDraft?.pullMode ?? 'manual');
  const [preInfusionS, setPreInfusionS] = useState<number>(initialDraft?.preInfusionS ?? 6);
  const [firstDripS, setFirstDripS] = useState<number>(initialDraft?.firstDripS ?? 8);
  const [totalTimeS, setTotalTimeS] = useState<number>(initialDraft?.totalTimeS ?? 27);
  const [tasteBalance, setTasteBalance] = useState<TasteBalance>(
    initialDraft?.tasteBalance ?? 'balanced',
  );
  const [tags, setTags] = useState<TasteTag[]>(initialDraft?.tags ?? []);
  const [rating, setRating] = useState<number>(initialDraft?.rating ?? 7);
  const [notes, setNotes] = useState<string>(initialDraft?.notes ?? '');
  const [forFriend, setForFriend] = useState<boolean>(Boolean(initialDraft?.forFriend));
  const [prefillBadge, setPrefillBadge] = useState<'none' | 'last' | 'repeat' | 'draft'>(
    initialDraft?.dirty ? 'draft' : 'none',
  );
  const [isDraftDirty, setIsDraftDirty] = useState<boolean>(Boolean(initialDraft?.dirty));

  // Post-save Coach state
  const [savedCoach, setSavedCoach] = useState<{ advice: CoachAdvice; shot: Shot } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // 3-Stage Live Timer state (restored seamlessly even across reloads)
  const [timerRunning, setTimerRunning] = useState<boolean>(Boolean(initialDraft?.timerRunning));
  const [elapsedMs, setElapsedMs] = useState<number>(() => {
    if (!initialDraft) return 0;
    if (initialDraft.timerRunning && initialDraft.timerStartedAt > 0) {
      return Math.max(0, Date.now() - initialDraft.timerStartedAt);
    }
    return initialDraft.elapsedMs ?? 0;
  });
  const [piMarked, setPiMarked] = useState<boolean>(Boolean(initialDraft?.piMarked));
  const [dripMarked, setDripMarked] = useState<boolean>(Boolean(initialDraft?.dripMarked));
  const startTimeRef = useRef<number>(
    initialDraft?.timerRunning && initialDraft.timerStartedAt > 0
      ? initialDraft.timerStartedAt
      : initialDraft?.elapsedMs
        ? Date.now() - initialDraft.elapsedMs
        : 0,
  );

  // Pre-fill when repeatSourceShot changes
  useEffect(() => {
    if (!repeatSourceShot) return;
    setBeanId(repeatSourceShot.beanId);
    setGrindSetting(repeatSourceShot.grindSetting);
    setDoseG(repeatSourceShot.doseG);
    setYieldG(repeatSourceShot.yieldG);
    setBasket(repeatSourceShot.basket);
    setPullMode(repeatSourceShot.pullMode);
    setPreInfusionS(repeatSourceShot.preInfusionS);
    setFirstDripS(repeatSourceShot.firstDripS);
    setTotalTimeS(repeatSourceShot.totalTimeS);
    setTasteBalance('balanced');
    setTags([]);
    setRating(7);
    setNotes('');
    setForFriend(false);
    setPrefillBadge('repeat');
    setIsDraftDirty(true);
    setSavedCoach(null);
    setTimerRunning(false);
    setElapsedMs(0);
    setPiMarked(false);
    setDripMarked(false);
  }, [repeatSourceShot]);

  // Ensure valid beanId if beans change
  useEffect(() => {
    if (!beanId && activeBeans.length > 0) {
      setBeanId(activeBeans[0].id);
    }
  }, [activeBeans, beanId]);

  // Auto pre-fill from last shot of selected bean (when not explicitly repeating)
  const applyLastShotForBean = (nextBeanId: string) => {
    const lastShot = shots.find((s) => s.beanId === nextBeanId);
    if (lastShot) {
      setGrindSetting(lastShot.grindSetting);
      setDoseG(lastShot.doseG);
      setYieldG(lastShot.yieldG);
      setBasket(lastShot.basket);
      setPullMode(lastShot.pullMode);
      setPreInfusionS(lastShot.preInfusionS);
      setFirstDripS(lastShot.firstDripS);
      setTotalTimeS(lastShot.totalTimeS);
      setPrefillBadge('last');
    } else {
      setPrefillBadge('none');
    }
  };

  // Initial auto pre-fill on first mount if no repeatSourceShot and no saved draft
  const didInitRef = useRef(Boolean(initialDraft?.dirty));
  useEffect(() => {
    if (!didInitRef.current && beanId && !repeatSourceShot) {
      didInitRef.current = true;
      applyLastShotForBean(beanId);
    }
  }, [beanId, repeatSourceShot, shots]);

  // Auto-persist unsaved shot draft to localStorage so mobile reloads never lose data
  useEffect(() => {
    if (!beanId) return;
    const dirty =
      isDraftDirty ||
      timerRunning ||
      elapsedMs > 0 ||
      notes.length > 0 ||
      tags.length > 0 ||
      forFriend;
    if (!dirty) {
      clearShotDraft();
      return;
    }
    const draft: ShotDraft = {
      beanId,
      grindSetting,
      doseG,
      yieldG,
      basket,
      pullMode,
      preInfusionS,
      firstDripS,
      totalTimeS,
      tasteBalance,
      tags,
      rating,
      notes,
      forFriend,
      timerRunning,
      timerStartedAt: timerRunning ? startTimeRef.current : 0,
      elapsedMs,
      piMarked,
      dripMarked,
      dirty,
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [
    beanId,
    grindSetting,
    doseG,
    yieldG,
    basket,
    pullMode,
    preInfusionS,
    firstDripS,
    totalTimeS,
    tasteBalance,
    tags,
    rating,
    notes,
    forFriend,
    timerRunning,
    elapsedMs,
    piMarked,
    dripMarked,
    isDraftDirty,
  ]);

  // Timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleTimerStartOrResume = () => {
    // If paused with elapsedMs > 0, RESUME from current count instead of wiping to 0!
    startTimeRef.current = Date.now() - elapsedMs;
    setIsDraftDirty(true);
    setTimerRunning(true);
  };

  const handleMarkPi = () => {
    const sec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    setPreInfusionS(sec);
    setPiMarked(true);
    setIsDraftDirty(true);
  };

  const handleMarkFirstDrip = () => {
    const sec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    setFirstDripS(sec);
    setDripMarked(true);
    setIsDraftDirty(true);
  };

  const handleTimerStop = () => {
    const sec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    setTimerRunning(false);
    setElapsedMs(Date.now() - startTimeRef.current);
    setTotalTimeS(sec);
    setIsDraftDirty(true);
  };

  const handleTimerReset = () => {
    setTimerRunning(false);
    setElapsedMs(0);
    setPiMarked(false);
    setDripMarked(false);
    startTimeRef.current = 0;
  };

  const markDirty = () => setIsDraftDirty(true);

  const resetTransientDraftFields = () => {
    handleTimerReset();
    setTasteBalance('balanced');
    setTags([]);
    setRating(7);
    setNotes('');
    setForFriend(false);
    setIsDraftDirty(false);
    clearShotDraft();
  };

  const toggleTag = (tag: TasteTag) => {
    markDirty();
    setTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
  };

  const handleBeanChange = (nextBeanId: string) => {
    setBeanId(nextBeanId);
    onClearRepeatSource();
    resetTransientDraftFields();
    applyLastShotForBean(nextBeanId);
  };

  const handleDiscardDraft = () => {
    onClearRepeatSource();
    resetTransientDraftFields();
    if (beanId) {
      applyLastShotForBean(beanId);
    } else {
      setPrefillBadge('none');
    }
  };

  const handleSave = async () => {
    if (!beanId) return;
    const newShot: Shot = {
      id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      beanId,
      timestamp: new Date().toISOString(),
      machineId: equipment.machine.id,
      grinderId: equipment.grinder.id,
      grindSetting,
      doseG,
      yieldG,
      basket,
      pullMode,
      preInfusionS,
      firstDripS,
      totalTimeS,
      tasteBalance,
      tags,
      rating,
      notes: notes.trim(),
      ...(forFriend ? { forFriend: true } : {}),
    };

    await onSaveShot(newShot);
    onClearRepeatSource();
    resetTransientDraftFields();
    setPrefillBadge('last');

    const selectedBean = beans.find((b) => b.id === beanId);
    const advice = getDialInAdvice(newShot, selectedBean, equipment, lang, shots);
    setSavedCoach({ advice, shot: newShot });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const elapsedSecFormatted = (elapsedMs / 1000).toFixed(1);
  const selectedBean = beans.find((b) => b.id === beanId);

  if (beans.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center gap-4">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Coffee className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-lg font-bold">{t.logger.noActiveBeans}</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {t.beans.emptyActive}
          </p>
        </div>
        <button
          type="button"
          onClick={onQuickAddBean}
          className="px-5 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Plus className="w-4 h-4" />
          {t.logger.addFirstBean}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-4">
      {/* Post-Save Smart Dial-In Coach Card */}
      {savedCoach && (
        <div
          className="rounded-2xl p-4 border shadow-sm"
          style={{
            backgroundColor:
              savedCoach.advice.severity === 'good'
                ? 'var(--success-soft)'
                : savedCoach.advice.severity === 'warning'
                  ? 'var(--danger-soft)'
                  : 'var(--accent-soft)',
            borderColor:
              savedCoach.advice.severity === 'good'
                ? 'var(--success)'
                : savedCoach.advice.severity === 'warning'
                  ? 'var(--danger)'
                  : 'var(--accent)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.logger.shotSaved}</span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span className="inline-flex items-center gap-1 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {t.logger.coachTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenCoachGuide}
              title={t.coachGuide.title}
              aria-label={t.coachGuide.title}
              className="w-8 h-8 -mt-1 -mr-1 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer border active:scale-95 transition-transform"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="font-bold text-base mt-1.5">{savedCoach.advice.headline}</p>
          <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--text)' }}>
            {savedCoach.advice.suggestion}
          </p>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => setSavedCoach(null)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {t.logger.pullAnother}
            </button>
            <button
              type="button"
              onClick={() => onOpenBeanDashboard(savedCoach.shot.beanId)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {t.logger.viewBeanTable}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Bean Selector Card */}
      <div
        className="rounded-2xl p-3.5 border"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label
            htmlFor="shot-bean-select"
            className="text-xs font-semibold uppercase tracking-wider shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {t.logger.selectBean}
          </label>
          {prefillBadge === 'draft' ? (
            <button
              type="button"
              onClick={handleDiscardDraft}
              aria-label={`${t.logger.draftRestored} — ${t.logger.discardDraft}`}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full cursor-pointer transition-opacity active:opacity-80"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <span>{t.logger.draftRestored}</span>
              <span className="opacity-60">·</span>
              <span className="underline underline-offset-2">{t.logger.discardDraft}</span>
              <X className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            prefillBadge !== 'none' && (
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {prefillBadge === 'repeat'
                  ? t.logger.prefilledFromRepeat
                  : t.logger.prefilledFromLast}
              </span>
            )
          )}
        </div>
        <select
          id="shot-bean-select"
          value={beanId}
          onChange={(e) => handleBeanChange(e.target.value)}
          className="w-full rounded-xl px-3 py-2.5 text-base font-semibold border focus:outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          {activeBeans.map((b) => (
            <option key={b.id} value={b.id}>
              {b.roaster ? `${b.roaster} — ${b.name}` : b.name}
              {b.isDecaf ? ' (Decaf)' : ''}
            </option>
          ))}
          {beans.some((b) => b.archived) && (
            <optgroup label={t.beans.archivedTab}>
              {beans
                .filter((b) => b.archived)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.roaster ? `${b.roaster} — ${b.name}` : b.name}
                  </option>
                ))}
            </optgroup>
          )}
        </select>
        {selectedBean && (
          <div className="flex items-center justify-between gap-2 mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>
              {t.enums.roast[selectedBean.roastLevel]}
              {selectedBean.isDecaf ? ' · Decaf' : ''}
            </span>
            <div className="flex items-center gap-2">
              {selectedBean.guideImage && (
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <BookOpen className="w-3 h-3" />
                  {t.beans.brewGuide}
                </button>
              )}
              <span className="tabular-nums">{t.common.remaining(selectedBean.remainingG)}</span>
            </div>
          </div>
        )}
      </div>

      {selectedBean?.guideImage && (
        <BrewGuideModal
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          title={`${selectedBean.roaster ? `${selectedBean.roaster} — ` : ''}${selectedBean.name} · ${t.beans.brewGuide}`}
          imageSrc={selectedBean.guideImage}
          downloadLabel={t.beans.downloadGuide}
          closeLabel={t.common.close}
        />
      )}

      {/* 3-Stage Live Shot Timer */}
      <div
        className="rounded-2xl p-4 border"
        style={{
          backgroundColor: timerRunning ? 'var(--accent-soft)' : 'var(--surface)',
          borderColor: timerRunning ? 'var(--accent)' : 'var(--border)',
        }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <Timer className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t.logger.timer.title}</span>
          </div>
          {(elapsedMs > 0 || timerRunning) && (
            <button
              type="button"
              onClick={handleTimerReset}
              className="text-xs font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)', backgroundColor: 'var(--surface-2)' }}
            >
              <RotateCcw className="w-3 h-3" />
              {t.logger.timer.reset}
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-4xl font-extrabold tabular-nums tracking-tight">
              {elapsedSecFormatted}
              <span className="text-lg font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>
                s
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <span className={piMarked ? 'font-bold' : ''} style={{ color: piMarked ? 'var(--accent)' : undefined }}>
                {t.logger.timer.piRecorded}: {preInfusionS}s
              </span>
              <span>·</span>
              <span className={dripMarked ? 'font-bold' : ''} style={{ color: dripMarked ? 'var(--info)' : undefined }}>
                {t.logger.timer.dripRecorded}: {firstDripS}s
              </span>
            </div>
          </div>

          {!timerRunning ? (
            <button
              type="button"
              onClick={handleTimerStartOrResume}
              className="h-14 px-5 rounded-2xl font-bold text-base flex items-center gap-2 active:scale-95 transition-transform cursor-pointer shadow-sm"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Play className="w-5 h-5 fill-current" />
              {elapsedMs > 0 ? t.logger.timer.resume : t.logger.timer.start}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleTimerStop}
              className="h-14 px-5 rounded-2xl font-bold text-base flex items-center gap-2 active:scale-95 transition-transform cursor-pointer shadow-sm"
              style={{ backgroundColor: 'var(--danger)', color: '#ffffff' }}
            >
              <Square className="w-4 h-4 fill-current" />
              {t.logger.timer.stop}
            </button>
          )}
        </div>

        {timerRunning ? (
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={handleMarkPi}
              className="py-3 px-3 rounded-xl text-sm font-bold border active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: piMarked ? 'var(--accent)' : 'var(--surface)',
                borderColor: 'var(--accent)',
                color: piMarked ? 'var(--accent-text)' : 'var(--text)',
              }}
            >
              {t.logger.timer.markPi} {piMarked ? `(${preInfusionS}s)` : ''}
            </button>
            <button
              type="button"
              onClick={handleMarkFirstDrip}
              className="py-3 px-3 rounded-xl text-sm font-bold border active:scale-95 transition-transform cursor-pointer flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: dripMarked ? 'var(--info)' : 'var(--surface)',
                borderColor: 'var(--info)',
                color: dripMarked ? '#ffffff' : 'var(--text)',
              }}
            >
              <Droplets className="w-4 h-4" />
              {t.logger.timer.markFirstDrip} {dripMarked ? `(${firstDripS}s)` : ''}
            </button>
          </div>
        ) : (
          <p className="text-[11px] mt-2" style={{ color: 'var(--text-subtle)' }}>
            {t.logger.timer.hint}
          </p>
        )}
      </div>

      {/* Primary Extraction Steppers: Grind, Dose, Yield */}
      <StepperField
        label={t.logger.fields.grind}
        sublabel={`${equipment.grinder.model} (±${equipment.grinder.stepSize})`}
        value={grindSetting}
        onChange={(v) => {
          setGrindSetting(v);
          markDirty();
        }}
        step={equipment.grinder.stepSize}
        min={equipment.grinder.dialMin}
        max={equipment.grinder.dialMax}
        precision={equipment.grinder.stepSize < 1 ? (equipment.grinder.stepSize < 0.2 ? 2 : 1) : 0}
        highlight
      />

      <div className="grid grid-cols-2 gap-3">
        <StepperField
          variant="stacked"
          label={t.logger.fields.dose}
          value={doseG}
          onChange={(v) => {
            setDoseG(v);
            markDirty();
          }}
          step={0.1}
          min={6}
          max={30}
          unit="g"
          precision={1}
        />
        <StepperField
          variant="stacked"
          label={t.logger.fields.yield}
          value={yieldG}
          onChange={(v) => {
            setYieldG(v);
            markDirty();
          }}
          step={0.5}
          min={10}
          max={120}
          unit="g"
          precision={1}
        />
      </div>

      {/* Live Ratio & Flow Summary + 1-Tap Target Ratio Presets */}
      <div
        className="rounded-2xl p-3.5 border space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-around text-center">
          <div>
            <div className="text-[11px] uppercase tracking-wider font-bold" style={{ color: 'var(--text-muted)' }}>
              {t.logger.fields.ratio}
            </div>
            <div className="text-xl font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--accent)' }}>
              {calcRatio(doseG, yieldG, 2)}
            </div>
          </div>
          <div className="w-px h-8" style={{ backgroundColor: 'var(--border)' }} />
          <div>
            <div className="text-[11px] uppercase tracking-wider font-bold" style={{ color: 'var(--text-muted)' }}>
              {t.logger.fields.flow}
            </div>
            <div className="text-xl font-extrabold tabular-nums mt-0.5">
              {calcFlowRate(yieldG, totalTimeS)}{' '}
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                g/s
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          {[1.8, 2.0, 2.2, 2.5].map((targetRatio) => {
            const currentRatio = doseG > 0 ? yieldG / doseG : 0;
            const isActive = Math.abs(currentRatio - targetRatio) < 0.04;
            const targetYield = Number((doseG * targetRatio).toFixed(1));
            return (
              <button
                key={targetRatio}
                type="button"
                onClick={() => setYieldG(targetYield)}
                className="py-1.5 px-1 rounded-xl text-[11px] font-bold tabular-nums cursor-pointer transition-colors"
                style={{
                  backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--surface-2)',
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                  border: isActive ? '1px solid var(--accent)' : '1px solid transparent',
                }}
              >
                1:{targetRatio.toFixed(1)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Timing Card (Pre-Infusion, First Drip, Total Time) */}
      <div
        className="rounded-2xl px-4 py-3 border divide-y"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div style={{ borderColor: 'var(--border)' }}>
          <StepperField
            variant="row"
            label={t.logger.fields.preInfusion}
            value={preInfusionS}
            onChange={(v) => {
              setPreInfusionS(v);
              markDirty();
            }}
            step={1}
            min={0}
            max={30}
            unit="s"
            precision={0}
          />
        </div>
        <div style={{ borderColor: 'var(--border)' }}>
          <StepperField
            variant="row"
            label={t.logger.fields.firstDrip}
            value={firstDripS}
            onChange={(v) => {
              setFirstDripS(v);
              markDirty();
            }}
            step={1}
            min={0}
            max={30}
            unit="s"
            precision={0}
          />
        </div>
        <div style={{ borderColor: 'var(--border)' }}>
          <StepperField
            variant="row"
            label={t.logger.fields.totalTime}
            value={totalTimeS}
            onChange={(v) => {
              setTotalTimeS(v);
              markDirty();
            }}
            step={1}
            min={5}
            max={120}
            unit="s"
            precision={0}
          />
        </div>
      </div>

      {/* Basket & Pull Mode */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className="rounded-2xl p-3.5 border"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
            {t.logger.fields.basket}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['2-cup', '1-cup'] as BasketType[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasket(b)}
                className="min-h-11 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center text-center leading-tight cursor-pointer transition-colors"
                style={{
                  backgroundColor: basket === b ? 'var(--accent)' : 'var(--surface-2)',
                  color: basket === b ? 'var(--accent-text)' : 'var(--text-muted)',
                }}
              >
                {t.enums.basket[b]}
              </button>
            ))}
          </div>
        </div>

        <div
          className="rounded-2xl p-3.5 border"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
            {t.logger.fields.mode}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['manual', 'preset'] as PullMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPullMode(m)}
                className="min-h-11 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center text-center leading-tight cursor-pointer transition-colors"
                style={{
                  backgroundColor: pullMode === m ? 'var(--accent)' : 'var(--surface-2)',
                  color: pullMode === m ? 'var(--accent-text)' : 'var(--text-muted)',
                }}
              >
                {t.enums.mode[m]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Taste Balance & Body Chips */}
      <div
        className="rounded-2xl p-4 border space-y-3.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
            {t.logger.fields.taste}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['sour', 'balanced', 'bitter'] as TasteBalance[]).map((tb) => {
              const active = tasteBalance === tb;
              const activeBg =
                tb === 'balanced'
                  ? 'var(--success)'
                  : tb === 'sour'
                    ? 'var(--warning)'
                    : 'var(--danger)';
              const activeText =
                tb === 'balanced'
                  ? 'var(--success-text)'
                  : tb === 'sour'
                    ? 'var(--warning-text)'
                    : 'var(--danger-text)';
              return (
                <button
                  key={tb}
                  type="button"
                  onClick={() => {
                    setTasteBalance(tb);
                    markDirty();
                  }}
                  className="min-h-12 py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center text-center leading-tight cursor-pointer transition-all active:scale-95"
                  style={{
                    backgroundColor: active ? activeBg : 'var(--surface-2)',
                    color: active ? activeText : 'var(--text)',
                  }}
                >
                  {t.enums.taste[tb]}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.logger.fields.texture}
            </div>
            <button
              type="button"
              onClick={onOpenCoachGuide}
              className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-full text-[11px] font-bold border cursor-pointer active:scale-95 transition-transform shrink-0"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {t.logger.openCoachGuide}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_TAGS.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-2)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {t.enums.tag[tag]}
                </button>
              );
            })}
          </div>
          {tags.includes('with-milk') && (
            <div
              className="mt-2.5 rounded-xl px-3 py-2.5 border flex items-start gap-2"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border))',
              }}
            >
              <Milk className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-xs leading-snug" style={{ color: 'var(--text)' }}>
                  {t.logger.milkHint}
                </p>
                <button
                  type="button"
                  onClick={onOpenCoachGuide}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer active:scale-95 transition-transform"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <HelpCircle className="w-3 h-3" />
                  {t.logger.openCoachGuide}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 1-10 Score Grid + Notes */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.logger.fields.rating}
            </span>
            <span
              className="text-sm font-extrabold tabular-nums px-2 py-0.5 rounded-lg"
              style={{
                backgroundColor:
                  rating >= 8
                    ? 'var(--success-soft)'
                    : rating >= 5
                      ? 'var(--accent-soft)'
                      : 'var(--danger-soft)',
                color:
                  rating >= 8
                    ? 'var(--success)'
                    : rating >= 5
                      ? 'var(--accent)'
                      : 'var(--danger)',
              }}
            >
              {rating} / 10
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
              const active = score === rating;
              const activeBg =
                score >= 8 ? 'var(--success)' : score >= 5 ? 'var(--accent)' : 'var(--danger)';
              const activeText =
                score >= 8
                  ? 'var(--success-text)'
                  : score >= 5
                    ? 'var(--accent-text)'
                    : 'var(--danger-text)';
              return (
                <button
                  key={score}
                  type="button"
                  onClick={() => {
                    setRating(score);
                    markDirty();
                  }}
                  aria-label={`${score} / 10`}
                  className="h-11 rounded-xl text-sm font-extrabold tabular-nums cursor-pointer active:scale-95 transition-all"
                  style={{
                    backgroundColor: active ? activeBg : 'var(--surface-2)',
                    color: active ? activeText : 'var(--text)',
                  }}
                >
                  {score}
                </button>
              );
            })}
          </div>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t.logger.fields.notesPlaceholder}
          aria-label={t.logger.fields.notes}
          className="w-full rounded-xl px-3.5 py-2.5 text-sm border focus:outline-none"
          style={{
            backgroundColor: 'var(--surface-2)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        />

        <label className="flex items-center justify-between gap-2 min-h-10 pt-1 cursor-pointer select-none">
          <span className="inline-flex items-center gap-1.5 min-w-0 text-xs">
            <Users
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: forFriend ? 'var(--accent)' : 'var(--text-muted)' }}
            />
            <span className="font-semibold shrink-0">{t.logger.fields.forFriend}</span>
            <span className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
              · {t.logger.fields.forFriendHint}
            </span>
          </span>
          <span className="relative inline-flex items-center shrink-0">
            <input
              type="checkbox"
              role="switch"
              aria-checked={forFriend}
              checked={forFriend}
              onChange={(e) => {
                setForFriend(e.target.checked);
                markDirty();
              }}
              className="sr-only peer"
            />
            <span
              className="w-9 h-5 rounded-full transition-colors block peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--accent)] peer-focus-visible:outline-offset-2"
              style={{
                backgroundColor: forFriend ? 'var(--accent)' : 'var(--surface-3)',
              }}
            />
            <span
              className="absolute left-0.5 w-4 h-4 rounded-full transition-transform shadow-xs pointer-events-none"
              style={{
                backgroundColor: forFriend ? 'var(--accent-text)' : 'var(--surface)',
                transform: forFriend ? 'translateX(16px)' : 'translateX(0)',
              }}
            />
          </span>
        </label>
      </div>

      {/* Primary Save CTA */}
      <button
        type="button"
        onClick={handleSave}
        className="w-full py-4 rounded-2xl font-extrabold text-base tracking-wide shadow-md active:scale-[0.98] transition-transform cursor-pointer"
        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
      >
        {t.logger.saveShot}
      </button>
    </div>
  );
}
