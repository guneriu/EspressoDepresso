import { useRef, useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import type { BackupPayload, Bean, Language, Shot, ThemeMode } from '../types';
import type { Translations } from '../i18n/translations';
import { buildShotsCsv, exportJsonBackup } from '../db/indexedDb';

interface SettingsViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  beans: Bean[];
  shots: Shot[];
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onClearAllData: () => Promise<void>;
  t: Translations;
}

export function SettingsView({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  beans,
  shots,
  onImportBackup,
  onLoadSampleData,
  onClearAllData,
  t,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const flash = (text: string, isError = false) => {
    setStatusMsg({ text, isError });
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    const payload = await exportJsonBackup();
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(JSON.stringify(payload, null, 2), `espressodepresso-backup-${date}.json`, 'application/json');
  };

  const handleExportCsv = () => {
    const csv = buildShotsCsv(shots, beans);
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(csv, `espressodepresso-shots-${date}.csv`, 'text/csv;charset=utf-8');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed || !Array.isArray(parsed.beans) || !Array.isArray(parsed.shots)) {
        throw new Error('Invalid shape');
      }
      await onImportBackup(parsed);
      flash(t.settings.importSuccess);
    } catch {
      flash(t.settings.importError, true);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {statusMsg && (
        <div
          className="rounded-2xl px-4 py-3 text-sm font-semibold border"
          style={{
            backgroundColor: statusMsg.isError ? 'var(--danger-soft)' : 'var(--success-soft)',
            borderColor: statusMsg.isError ? 'var(--danger)' : 'var(--success)',
            color: statusMsg.isError ? 'var(--danger)' : 'var(--success)',
          }}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Language Selector */}
      <div
        className="rounded-2xl p-4 border space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <Globe className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>{t.settings.language}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { code: 'en', label: 'English' },
              { code: 'tr', label: 'Türkçe' },
            ] as const
          ).map(({ code, label }) => (
            <button
              key={code}
              type="button"
              onClick={() => onChangeLang(code)}
              className="min-h-11 rounded-xl text-sm font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: lang === code ? 'var(--accent)' : 'var(--surface-2)',
                color: lang === code ? 'var(--accent-text)' : 'var(--text)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Appearance (3-State Color Scheme) */}
      <div
        className="rounded-2xl p-4 border space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t.settings.theme}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { mode: 'system', label: t.settings.themeSystem, Icon: Monitor },
              { mode: 'light', label: t.settings.themeLight, Icon: Sun },
              { mode: 'dark', label: t.settings.themeDark, Icon: Moon },
            ] as const
          ).map(({ mode, label, Icon }) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeTheme(mode)}
              className="min-h-11 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor: theme === mode ? 'var(--accent)' : 'var(--surface-2)',
                color: theme === mode ? 'var(--accent-text)' : 'var(--text)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Backup & Export */}
      <div
        className="rounded-2xl p-4 border space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <Database className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>{t.settings.backupTitle}</span>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-between border cursor-pointer"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <span>{t.settings.exportJson}</span>
            <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-between border cursor-pointer"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <span>{t.settings.importJson}</span>
            <Upload className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className="w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-between border cursor-pointer"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <span>{t.settings.exportCsv}</span>
            <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </button>
        </div>
      </div>

      {/* Sample & Data Reset */}
      <div
        className="rounded-2xl p-4 border space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t.settings.sampleDataTitle}
        </div>
        <button
          type="button"
          onClick={async () => {
            await onLoadSampleData();
            flash(t.settings.sampleLoaded);
          }}
          className="w-full py-3 px-4 rounded-xl text-sm font-bold border cursor-pointer text-left"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {t.settings.loadSampleBtn}
        </button>

        <button
          type="button"
          onClick={async () => {
            if (window.confirm(t.settings.clearConfirm)) {
              await onClearAllData();
              flash(t.settings.allCleared);
            }
          }}
          className="w-full py-3 px-4 rounded-xl text-sm font-bold border cursor-pointer flex items-center justify-between"
          style={{
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          <span>{t.settings.clearAllBtn}</span>
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Offline Status Footer */}
      <div
        className="rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-center gap-2"
        style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text-muted)' }}
      >
        <WifiOff className="w-3.5 h-3.5" style={{ color: 'var(--success)' }} />
        <span>{t.settings.offlineBadge}</span>
      </div>
    </div>
  );
}
