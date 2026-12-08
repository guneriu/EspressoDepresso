import { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronLeft,
  Coffee,
  Edit3,
  ImagePlus,
  Pin,
  Plus,
  Repeat,
  Star,
  Trash2,
} from 'lucide-react';
import type { Bean, EquipmentSetup, Language, RoastLevel, Shot } from '../types';
import type { Translations } from '../i18n/translations';
import {
  calcRatio,
  estimateRoastAgeDays,
  formatDelta,
  formatShortDate,
  getSweetSpotShot,
} from '../utils/coffeeMath';
import { BrewGuideModal } from './BrewGuideModal';
import { ModalDialog } from './ModalDialog';
import { TrendMiniChart } from './TrendMiniChart';

interface BeansViewProps {
  beans: Bean[];
  shots: Shot[];
  equipment: EquipmentSetup;
  selectedBeanId: string | null;
  onSelectBean: (beanId: string | null) => void;
  onSaveBean: (bean: Bean) => Promise<void>;
  onDeleteBean: (beanId: string) => Promise<void>;
  onRepeatShot: (shot: Shot) => void;
  openAddModalSignal: number;
  t: Translations;
  lang: Language;
}

const ROAST_LEVELS: RoastLevel[] = ['light', 'medium', 'medium-dark', 'dark', 'omni'];

function createEmptyBean(): Bean {
  return {
    id: `bean-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    roaster: '',
    roastLevel: 'medium',
    isDecaf: false,
    blendNote: '100% Arabica',
    flavorNotes: '',
    bagWeightG: 250,
    remainingG: 250,
    dateType: 'roast',
    roastOrMhdDate: new Date().toISOString().slice(0, 10),
    mhdShelfLifeMonths: 12,
    archived: false,
    createdAt: new Date().toISOString(),
  };
}

export function BeansView({
  beans,
  shots,
  equipment,
  selectedBeanId,
  onSelectBean,
  onSaveBean,
  onDeleteBean,
  onRepeatShot,
  openAddModalSignal,
  t,
  lang,
}: BeansViewProps) {
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [editingBean, setEditingBean] = useState<Bean>(createEmptyBean());
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [lastSignal, setLastSignal] = useState(openAddModalSignal);

  if (openAddModalSignal !== lastSignal) {
    setLastSignal(openAddModalSignal);
    setEditingBean(createEmptyBean());
    setIsEditingExisting(false);
    setModalOpen(true);
  }

  const selectedBean = useMemo(
    () => beans.find((b) => b.id === selectedBeanId) ?? null,
    [beans, selectedBeanId],
  );

  const visibleBeans = useMemo(
    () => beans.filter((b) => (tab === 'active' ? !b.archived : b.archived)),
    [beans, tab],
  );

  const openAdd = () => {
    setEditingBean(createEmptyBean());
    setIsEditingExisting(false);
    setModalOpen(true);
  };

  const openEdit = (bean: Bean) => {
    setEditingBean({ ...bean });
    setIsEditingExisting(true);
    setModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBean.name.trim()) return;
    await onSaveBean({
      ...editingBean,
      name: editingBean.name.trim(),
      roaster: editingBean.roaster.trim(),
      blendNote: editingBean.blendNote.trim(),
      flavorNotes: editingBean.flavorNotes.trim(),
    });
    setModalOpen(false);
  };

  const handlePinToggle = async (bean: Bean, shotId: string) => {
    const nextPinned = bean.pinnedShotId === shotId ? undefined : shotId;
    await onSaveBean({ ...bean, pinnedShotId: nextPinned });
  };

  // --- DIAL-IN DASHBOARD FOR SELECTED BEAN ---
  if (selectedBean) {
    const beanShots = shots
      .filter((s) => s.beanId === selectedBean.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const sweetSpot = getSweetSpotShot(selectedBean, beanShots);
    const roastAge = estimateRoastAgeDays(selectedBean);
    const pctRemaining =
      selectedBean.bagWeightG > 0
        ? Math.min(100, Math.max(0, (selectedBean.remainingG / selectedBean.bagWeightG) * 100))
        : 0;

    return (
      <div className="space-y-4 pb-6">
        {/* Back + Actions Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectBean(null)}
            className="inline-flex items-center gap-1 text-sm font-semibold px-3 min-h-11 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text)' }}
          >
            <ChevronLeft className="w-4 h-4" />
            {t.beans.title}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEdit(selectedBean)}
              title={t.common.edit}
              aria-label={t.common.edit}
              className="min-w-12 h-11 px-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="text-[10px] font-semibold leading-none" style={{ color: 'var(--text-muted)' }}>
                {t.common.edit}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSaveBean({ ...selectedBean, archived: !selectedBean.archived })}
              title={selectedBean.archived ? t.beans.unarchive : t.beans.archive}
              aria-label={selectedBean.archived ? t.beans.unarchive : t.beans.archive}
              className="min-w-12 h-11 px-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              {selectedBean.archived ? (
                <ArchiveRestore className="w-3.5 h-3.5" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              <span className="text-[10px] font-semibold leading-none" style={{ color: 'var(--text-muted)' }}>
                {selectedBean.archived ? t.beans.activeTab : t.beans.archivedTab}
              </span>
            </button>
            <button
              type="button"
              onClick={async () => {
                if (window.confirm(t.beans.deleteConfirm)) {
                  await onDeleteBean(selectedBean.id);
                  onSelectBean(null);
                }
              }}
              title={t.common.delete}
              aria-label={t.common.delete}
              className="min-w-12 h-11 px-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="text-[10px] font-semibold leading-none">
                {t.common.delete}
              </span>
            </button>
          </div>
        </div>

        {/* Bean Meta Card */}
        <div
          className="rounded-2xl p-4 border space-y-2.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              {selectedBean.roaster && (
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  {selectedBean.roaster}
                </div>
              )}
              <h2 className="text-xl font-extrabold tracking-tight">{selectedBean.name}</h2>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              <span
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text-muted)' }}
              >
                {t.enums.roast[selectedBean.roastLevel]}
              </span>
              {selectedBean.isDecaf && (
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--info-soft)', color: 'var(--info)' }}
                >
                  Decaf
                </span>
              )}
            </div>
          </div>

          {(selectedBean.blendNote || selectedBean.flavorNotes) && (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {[selectedBean.blendNote, selectedBean.flavorNotes].filter(Boolean).join(' · ')}
            </p>
          )}

          {/* Bag weight progress + roast age */}
          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span style={{ color: 'var(--text-muted)' }}>
                {t.common.remaining(selectedBean.remainingG)} / {selectedBean.bagWeightG} g
              </span>
              {roastAge && (
                <span style={{ color: 'var(--text-muted)' }}>
                  {t.common.daysOld(roastAge.days, roastAge.isEstimated)}
                </span>
              )}
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-2)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pctRemaining}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
          </div>
        </div>

        {/* Brew Guide Card (when attached to bean) */}
        {selectedBean.guideImage && (
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="w-full rounded-2xl p-3 border flex items-center gap-3.5 text-left cursor-pointer active:scale-[0.99] transition-transform"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--accent)' }}
          >
            <img
              src={selectedBean.guideImage}
              alt={t.beans.brewGuide}
              className="w-14 h-20 object-cover rounded-xl border shrink-0"
              style={{ borderColor: 'var(--border)', backgroundColor: '#faf6ef' }}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t.beans.brewGuide}</span>
              </div>
              <div className="text-sm font-extrabold truncate">
                {selectedBean.roaster ? `${selectedBean.roaster} — ${selectedBean.name}` : selectedBean.name}
              </div>
              <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t.beans.viewGuide} →
              </div>
            </div>
          </button>
        )}

        {/* Pinned Sweet Spot Card */}
        {sweetSpot && (
          <div
            className="rounded-2xl p-4 border shadow-sm"
            style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                <Pin className="w-3.5 h-3.5" />
                <span>{t.beans.sweetSpot}</span>
                <span className="opacity-70">
                  · {selectedBean.pinnedShotId === sweetSpot.id ? t.beans.pinnedRecipe : t.beans.autoBest}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onRepeatShot(sweetSpot)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                <Repeat className="w-3.5 h-3.5" />
                {t.common.repeat}
              </button>
            </div>

            <div className="text-base font-extrabold tabular-nums leading-snug">
              {equipment.grinder.model} {sweetSpot.grindSetting} · {sweetSpot.doseG}g → {sweetSpot.yieldG}g (
              {calcRatio(sweetSpot.doseG, sweetSpot.yieldG)}) · {sweetSpot.preInfusionS}s PI · {sweetSpot.totalTimeS}s
            </div>
            {sweetSpot.notes && (
              <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                “{sweetSpot.notes}”
              </p>
            )}
          </div>
        )}

        {/* Trend Mini-Chart */}
        {beanShots.length >= 2 && (
          <TrendMiniChart
            shots={beanShots}
            sweetSpotId={sweetSpot?.id}
            grindLabel={t.beans.trendGrind}
            timeLabel={t.beans.trendTime}
            hintLabel={t.beans.trendHint}
            t={t}
            lang={lang}
          />
        )}

        {/* Fine-Tuning Reference History Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.beans.refTableTitle}
            </h3>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-subtle)' }}>
              {t.common.shotsCount(beanShots.length)}
            </span>
          </div>

          {beanShots.length === 0 ? (
            <div
              className="rounded-2xl p-6 text-center text-sm border"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              {t.history.empty}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={t.beans.refTableTitle}
              className="ref-table-wrapper"
            >
              <table className="ref-table tabular-nums">
                <thead>
                  <tr>
                    <th>{t.beans.tableCols.date}</th>
                    <th>{t.beans.tableCols.grind}</th>
                    <th>{t.beans.tableCols.doseYield}</th>
                    <th>{t.beans.tableCols.timing}</th>
                    <th>{t.beans.tableCols.taste}</th>
                    <th>{t.beans.tableCols.rating}</th>
                    <th>{t.beans.tableCols.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {beanShots.map((shot, idx) => {
                    // beanShots is newest-first, so previous chronological shot is idx + 1
                    const prev = beanShots[idx + 1];
                    const grindDelta = prev ? shot.grindSetting - prev.grindSetting : 0;
                    const yieldDelta = prev ? shot.yieldG - prev.yieldG : 0;
                    const isPinned = selectedBean.pinnedShotId === shot.id;

                    const tasteColor =
                      shot.tasteBalance === 'balanced'
                        ? 'var(--success)'
                        : shot.tasteBalance === 'sour'
                          ? 'var(--warning)'
                          : 'var(--danger)';

                    return (
                      <tr key={shot.id}>
                        <th scope="row">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handlePinToggle(selectedBean, shot.id)}
                              title={t.beans.pinShot}
                              className="p-0.5 cursor-pointer"
                              style={{ color: isPinned ? 'var(--accent)' : 'var(--text-subtle)' }}
                            >
                              <Pin className="w-3.5 h-3.5" fill={isPinned ? 'currentColor' : 'none'} />
                            </button>
                            <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                              #{beanShots.length - idx}
                            </span>
                            <span>{formatShortDate(shot.timestamp, lang)}</span>
                          </div>
                        </th>
                        <td>
                          <span className="font-bold">{shot.grindSetting}</span>
                          {prev && Math.abs(grindDelta) >= 0.05 && (
                            <span
                              className="ml-1 text-[11px] font-semibold"
                              style={{ color: grindDelta < 0 ? 'var(--info)' : 'var(--warning)' }}
                            >
                              ({formatDelta(grindDelta)})
                            </span>
                          )}
                        </td>
                        <td>
                          <span>
                            {shot.doseG}→{shot.yieldG}g
                          </span>
                          {prev && Math.abs(yieldDelta) >= 1 && (
                            <span className="ml-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              ({formatDelta(yieldDelta, 'g')})
                            </span>
                          )}
                        </td>
                        <td>
                          <span style={{ color: 'var(--text-muted)' }}>{shot.preInfusionS}</span>/
                          <span style={{ color: 'var(--info)' }}>{shot.firstDripS}</span>/
                          <span className="font-bold">{shot.totalTimeS}s</span>
                        </td>
                        <td>
                          <span className="font-semibold text-xs" style={{ color: tasteColor }}>
                            {t.enums.taste[shot.tasteBalance].split(' ')[0]}
                          </span>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-0.5 font-bold">
                            {shot.rating}/10
                            <Star className="w-3 h-3" fill="var(--accent)" stroke="var(--accent)" />
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => onRepeatShot(shot)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            <Repeat className="w-3 h-3" />
                            {t.common.repeat}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Add/Edit Bean Modal */}
        <BeanFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          bean={editingBean}
          setBean={setEditingBean}
          isEditing={isEditingExisting}
          onSubmit={handleFormSubmit}
          t={t}
        />

        {/* Brew Guide Full Viewer Modal */}
        <BrewGuideModal
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          title={`${selectedBean.roaster ? `${selectedBean.roaster} — ` : ''}${selectedBean.name} · ${t.beans.brewGuide}`}
          imageSrc={selectedBean.guideImage ?? null}
          downloadLabel={t.beans.downloadGuide}
          closeLabel={t.common.close}
        />
      </div>
    );
  }

  // --- BEAN LIBRARY LIST ---
  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl p-1 border"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          {(['active', 'archived'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className="px-4 min-h-9 rounded-lg text-xs font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: tab === key ? 'var(--surface)' : 'transparent',
                color: tab === key ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {key === 'active' ? t.beans.activeTab : t.beans.archivedTab}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="px-4 min-h-11 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Plus className="w-4 h-4" />
          {t.beans.addBean}
        </button>
      </div>

      {visibleBeans.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center border space-y-2"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <Coffee className="w-8 h-8 mx-auto" style={{ color: 'var(--text-subtle)' }} />
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {tab === 'active' ? t.beans.emptyActive : t.beans.emptyArchived}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleBeans.map((bean) => {
            const beanShots = shots.filter((s) => s.beanId === bean.id);
            const sweetSpot = getSweetSpotShot(bean, beanShots);
            const age = estimateRoastAgeDays(bean);

            return (
              <div
                key={bean.id}
                onClick={() => onSelectBean(bean.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBean(bean.id);
                  }
                }}
                className="rounded-2xl p-4 border cursor-pointer transition-colors hover:opacity-95"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {bean.roaster && (
                      <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                        {bean.roaster}
                      </div>
                    )}
                    <div className="text-base font-extrabold truncate">{bean.name}</div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {bean.guideImage && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <BookOpen className="w-2.5 h-2.5" />
                        {t.beans.guideBadge}
                      </span>
                    )}
                    {bean.isDecaf && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--info-soft)', color: 'var(--info)' }}
                      >
                        Decaf
                      </span>
                    )}
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text-muted)' }}
                    >
                      {t.enums.roast[bean.roastLevel]}
                    </span>
                  </div>
                </div>

                {sweetSpot && (
                  <div
                    className="mt-2.5 px-3 py-2 rounded-xl text-xs font-semibold tabular-nums flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--surface-2)' }}
                  >
                    <span className="truncate">
                      ★ {sweetSpot.grindSetting} · {sweetSpot.doseG}→{sweetSpot.yieldG}g ({sweetSpot.preInfusionS}s PI /{' '}
                      {sweetSpot.totalTimeS}s)
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRepeatShot(sweetSpot);
                      }}
                      className="px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                    >
                      <Repeat className="w-3 h-3" />
                      {t.common.repeat}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between mt-2.5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  <span>{t.common.shotsCount(beanShots.length)}</span>
                  <div className="flex items-center gap-2">
                    {age && <span>{t.common.daysOld(age.days, age.isEstimated)}</span>}
                    <span>·</span>
                    <span>{t.common.remaining(bean.remainingG)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BeanFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        bean={editingBean}
        setBean={setEditingBean}
        isEditing={isEditingExisting}
        onSubmit={handleFormSubmit}
        t={t}
      />
    </div>
  );
}

interface BeanFormModalProps {
  open: boolean;
  onClose: () => void;
  bean: Bean;
  setBean: (b: Bean) => void;
  isEditing: boolean;
  onSubmit: (e: React.FormEvent) => void;
  t: Translations;
}

function BeanFormModal({
  open,
  onClose,
  bean,
  setBean,
  isEditing,
  onSubmit,
  t,
}: BeanFormModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.beans.editBean : t.beans.addBean}
      closeLabel={t.common.close}
    >
      <form onSubmit={onSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
            {t.beans.form.name} *
          </label>
          <input
            type="text"
            required
            autoFocus
            value={bean.name}
            onChange={(e) => setBean({ ...bean, name: e.target.value })}
            placeholder="e.g. Nightingale"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm border"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
            {t.beans.form.roaster}
          </label>
          <input
            type="text"
            value={bean.roaster}
            onChange={(e) => setBean({ ...bean, roaster: e.target.value })}
            placeholder="e.g. Flying Roasters"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm border"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {t.beans.form.roastLevel}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {ROAST_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setBean({ ...bean, roastLevel: lvl })}
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: bean.roastLevel === lvl ? 'var(--accent)' : 'var(--surface-2)',
                  color: bean.roastLevel === lvl ? 'var(--accent-text)' : 'var(--text-muted)',
                }}
              >
                {t.enums.roast[lvl]}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between rounded-xl px-3.5 py-2.5 border cursor-pointer" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
          <span className="text-sm font-semibold">{t.beans.form.decaf}</span>
          <input
            type="checkbox"
            checked={bean.isDecaf}
            onChange={(e) => setBean({ ...bean, isDecaf: e.target.checked })}
            className="w-5 h-5 accent-[var(--accent)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              {t.beans.form.bagWeight}
            </label>
            <div className="flex gap-1">
              {[250, 500, 1000].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() =>
                    setBean({
                      ...bean,
                      bagWeightG: w,
                      remainingG: isEditing ? Math.min(bean.remainingG, w) : w,
                    })
                  }
                  className="flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: bean.bagWeightG === w ? 'var(--accent)' : 'var(--surface-2)',
                    color: bean.bagWeightG === w ? 'var(--accent-text)' : 'var(--text-muted)',
                  }}
                >
                  {w === 1000 ? '1kg' : `${w}g`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              {t.beans.form.remainingG}
            </label>
            <input
              type="number"
              min={0}
              max={2000}
              value={bean.remainingG}
              onChange={(e) => setBean({ ...bean, remainingG: Number(e.target.value) || 0 })}
              className="w-full rounded-xl px-3 py-2 text-sm border tabular-nums"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            />
          </div>
        </div>

        {/* Roast Date vs MHD Date */}
        <div className="space-y-2 rounded-xl p-3 border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
          <div className="flex gap-1.5">
            {(['roast', 'mhd'] as const).map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => setBean({ ...bean, dateType: dt })}
                className="flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: bean.dateType === dt ? 'var(--surface)' : 'transparent',
                  color: bean.dateType === dt ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {dt === 'roast' ? t.beans.form.roastDate : t.beans.form.mhdDate}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={bean.roastOrMhdDate}
              onChange={(e) => setBean({ ...bean, roastOrMhdDate: e.target.value })}
              className="rounded-xl px-3 py-2 text-xs border"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            />
            {bean.dateType === 'mhd' && (
              <select
                value={bean.mhdShelfLifeMonths}
                onChange={(e) =>
                  setBean({
                    ...bean,
                    mhdShelfLifeMonths: Number(e.target.value) as 12 | 18 | 24,
                  })
                }
                className="rounded-xl px-2.5 py-2 text-xs border"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <option value={12}>12 {t.beans.form.months}</option>
                <option value={18}>18 {t.beans.form.months}</option>
                <option value={24}>24 {t.beans.form.months}</option>
              </select>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
            {t.beans.form.blendNote}
          </label>
          <input
            type="text"
            value={bean.blendNote}
            onChange={(e) => setBean({ ...bean, blendNote: e.target.value })}
            placeholder="80% Arabica / 20% Robusta"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm border"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
            {t.beans.form.flavorNotes}
          </label>
          <input
            type="text"
            value={bean.flavorNotes}
            onChange={(e) => setBean({ ...bean, flavorNotes: e.target.value })}
            placeholder="Dark chocolate, hazelnut, berry"
            className="w-full rounded-xl px-3.5 py-2.5 text-sm border"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          />
        </div>

        {/* Optional Brew Guide Image Attachment */}
        <div
          className="rounded-xl p-3 border space-y-2"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              {t.beans.brewGuide} ({t.common.optional})
            </span>
            {bean.guideImage && (
              <button
                type="button"
                onClick={() => setBean({ ...bean, guideImage: undefined })}
                className="text-[11px] font-bold cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                {t.beans.removeGuide}
              </button>
            )}
          </div>
          <label
            className="w-full py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <ImagePlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t.beans.uploadGuide}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    setBean({ ...bean, guideImage: reader.result });
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl text-sm font-bold border cursor-pointer"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            className="flex-1 py-3 rounded-xl text-sm font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            {t.common.save}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
