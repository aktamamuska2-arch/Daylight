import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { format } from 'date-fns';
import { useDaylightStore } from '../../stores/useDaylightStore';
import {
  fetchGroqModels,
  fetchGroqStatus,
  GroqStatusResponse,
  GroqTestResponse,
  testGroqConnection,
} from '../../services/groq/groqClient';
import { reminderProvider } from '../../services/reminders/reminderService';
import { platformAdapter } from '../../services/platform/platformAdapter';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DaylightExportBundle, ThemePreference, WindowMode } from '../../types';

export const SettingsView: React.FC = () => {
  const windowMode = useDaylightStore((s) => s.windowMode);
  const preferences = useDaylightStore((s) => s.preferences);
  const updatePreferences = useDaylightStore((s) => s.updatePreferences);
  const setWindowMode = useDaylightStore((s) => s.setWindowMode);
  const exportWorkspaceData = useDaylightStore((s) => s.exportWorkspaceData);
  const importWorkspaceData = useDaylightStore((s) => s.importWorkspaceData);
  const clearSeedData = useDaylightStore((s) => s.clearSeedData);
  const resetAllData = useDaylightStore((s) => s.resetAllData);
  const pushToast = useDaylightStore((s) => s.pushToast);

  const [groqStatus, setGroqStatus] = useState<GroqStatusResponse | null>(null);
  const [models, setModels] = useState<string[]>([preferences.groqModel]);
  const [testingGroq, setTestingGroq] = useState(false);
  const [testResult, setTestResult] = useState<GroqTestResponse | null>(null);
  const [permissionState, setPermissionState] = useState(() =>
    reminderProvider.getPermissionState()
  );
  const [confirmClearSeed, setConfirmClearSeed] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const capabilities = platformAdapter.getCapabilities();
  const isCompact = windowMode === 'compact';

  useEffect(() => {
    void fetchGroqStatus().then(setGroqStatus).catch(() => {});
    void fetchGroqModels()
      .then((res) => {
        if (res.models.length > 0) setModels(res.models);
      })
      .catch(() => {});
  }, []);

  const handleTestGroq = async () => {
    setTestingGroq(true);
    setTestResult(null);
    try {
      const res = await testGroqConnection();
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTestingGroq(false);
    }
  };

  const handleRequestNotifications = async () => {
    const result = await reminderProvider.requestPermission();
    setPermissionState(result);
    if (result === 'granted') {
      await updatePreferences({ desktopNotificationsEnabled: true });
      pushToast({
        title: 'Notifications enabled',
        description: 'Browser notifications are allowed while Daylight is open.',
        variant: 'success',
      });
    }
  };

  const handleExport = async () => {
    const bundle = await exportWorkspaceData();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `daylight-backup-${format(new Date(), 'yyyy-MM-dd')}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    pushToast({
      title: 'Workspace exported',
      description: 'Backup JSON downloaded.',
      variant: 'success',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DaylightExportBundle;
      await importWorkspaceData(parsed);
    } catch (err) {
      pushToast({
        title: 'Import failed',
        description:
          err instanceof Error ? err.message : 'Could not parse backup JSON.',
        variant: 'error',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className={isCompact ? 'p-4 space-y-5' : 'p-6 space-y-6 max-w-3xl'}>
      <div className="pb-3 border-b border-[var(--dl-border)]">
        <h1 className="text-base font-display font-semibold text-[var(--dl-text-main)]">
          Settings
        </h1>
        <p className="text-xs text-[var(--dl-text-secondary)]">
          Configure Groq AI, desktop window defaults, reminders, and local backups.
        </p>
      </div>

      {/* Groq AI Integration */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">
              Groq AI Connection
            </h2>
            <p className="text-xs text-[var(--dl-text-secondary)]">
              API requests run securely through the Node.js server proxy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleTestGroq()}
            disabled={testingGroq}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-elevated)] text-xs font-medium text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)] disabled:opacity-50"
          >
            {testingGroq ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Test Connection</span>
          </button>
        </div>

        <div className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] p-3 text-xs space-y-1">
          <div className="flex items-center gap-2">
            {groqStatus?.configured ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--dl-success)] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[var(--dl-warning)] shrink-0" />
            )}
            <span className="font-medium text-[var(--dl-text-main)]">
              {groqStatus?.configured
                ? 'Server GROQ_API_KEY detected'
                : 'GROQ_API_KEY not configured on server'}
            </span>
          </div>
          {!groqStatus?.configured ? (
            <p className="text-[var(--dl-text-secondary)] pl-6">
              Set <code className="font-mono text-[var(--dl-text-main)]">GROQ_API_KEY</code> in your AI Studio Secrets panel or local <code className="font-mono text-[var(--dl-text-main)]">.env</code> file, then restart the server.
            </p>
          ) : null}
        </div>

        {testResult ? (
          <div
            role="status"
            className={`rounded-[10px] border px-3 py-2 text-xs ${
              testResult.ok
                ? 'border-[var(--dl-success)]/40 bg-[var(--dl-success)]/10 text-[var(--dl-success)]'
                : 'border-[var(--dl-danger)]/40 bg-[var(--dl-danger)]/10 text-[var(--dl-danger)]'
            }`}
          >
            {testResult.ok
              ? `${testResult.message} (${testResult.modelCount ?? 0} models available)`
              : testResult.error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="settings-groq-model" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Groq Model
            </label>
            <select
              id="settings-groq-model"
              value={models.includes(preferences.groqModel) ? preferences.groqModel : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  void updatePreferences({ groqModel: e.target.value });
                }
              }}
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs font-mono text-[var(--dl-text-main)]"
            >
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              {!models.includes(preferences.groqModel) ? (
                <option value="__custom__">{preferences.groqModel}</option>
              ) : null}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-custom-model" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Custom Model ID Override
            </label>
            <input
              id="settings-custom-model"
              type="text"
              value={preferences.groqModel}
              onChange={(e) => void updatePreferences({ groqModel: e.target.value })}
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs font-mono text-[var(--dl-text-main)]"
            />
          </div>
        </div>
      </section>

      {/* Appearance & Desktop Window Preferences */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">
          Workspace &amp; Window Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="settings-user-name" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Display Name
            </label>
            <input
              id="settings-user-name"
              type="text"
              value={preferences.userName}
              onChange={(e) => void updatePreferences({ userName: e.target.value })}
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-theme" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Theme
            </label>
            <select
              id="settings-theme"
              value={preferences.theme}
              onChange={(e) =>
                void updatePreferences({ theme: e.target.value as ThemePreference })
              }
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)]"
            >
              <option value="dark">Dark (Obsidian)</option>
              <option value="light">Light (Daylight)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-default-mode" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Default Window Mode
            </label>
            <select
              id="settings-default-mode"
              value={preferences.defaultWindowMode}
              onChange={(e) => {
                const mode = e.target.value as WindowMode;
                void updatePreferences({ defaultWindowMode: mode });
                setWindowMode(mode);
              }}
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)]"
            >
              <option value="expanded">Expanded (1000 × 720)</option>
              <option value="compact">Compact (420 × 680)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="space-y-1">
            <label htmlFor="pref-compact-w" className="block text-[11px] text-[var(--dl-text-secondary)]">
              Compact Width (px)
            </label>
            <input
              id="pref-compact-w"
              type="number"
              min={340}
              max={600}
              value={preferences.compactWidth}
              onChange={(e) =>
                void updatePreferences({ compactWidth: Math.max(340, Number(e.target.value) || 420) })
              }
              className="w-full rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--dl-text-main)]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pref-compact-h" className="block text-[11px] text-[var(--dl-text-secondary)]">
              Compact Height (px)
            </label>
            <input
              id="pref-compact-h"
              type="number"
              min={500}
              max={960}
              value={preferences.compactHeight}
              onChange={(e) =>
                void updatePreferences({ compactHeight: Math.max(500, Number(e.target.value) || 680) })
              }
              className="w-full rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--dl-text-main)]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pref-expanded-w" className="block text-[11px] text-[var(--dl-text-secondary)]">
              Expanded Width (px)
            </label>
            <input
              id="pref-expanded-w"
              type="number"
              min={800}
              max={1400}
              value={preferences.expandedWidth}
              onChange={(e) =>
                void updatePreferences({ expandedWidth: Math.max(800, Number(e.target.value) || 1000) })
              }
              className="w-full rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--dl-text-main)]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pref-expanded-h" className="block text-[11px] text-[var(--dl-text-secondary)]">
              Expanded Height (px)
            </label>
            <input
              id="pref-expanded-h"
              type="number"
              min={600}
              max={1000}
              value={preferences.expandedHeight}
              onChange={(e) =>
                void updatePreferences({ expandedHeight: Math.max(600, Number(e.target.value) || 720) })
              }
              className="w-full rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--dl-text-main)]"
            />
          </div>
        </div>
      </section>

      {/* Reminders */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--dl-accent-secondary)]" />
            <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">Reminders</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleRequestNotifications()}
            className="px-3 py-1.5 rounded-[9px] border border-[var(--dl-border)] bg-[var(--dl-bg-elevated)] text-xs font-medium text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)]"
          >
            {permissionState === 'granted'
              ? 'Browser Permission Granted'
              : permissionState === 'unsupported'
              ? 'Notifications Unsupported'
              : 'Request Browser Permission'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.remindersEnabled}
              onChange={(e) => void updatePreferences({ remindersEnabled: e.target.checked })}
              className="accent-[var(--dl-accent-primary)]"
            />
            <span>Enable in-app reminder monitoring</span>
          </label>

          <div className="flex items-center gap-2">
            <label htmlFor="settings-default-rem" className="text-xs text-[var(--dl-text-secondary)]">
              Default lead time:
            </label>
            <select
              id="settings-default-rem"
              value={preferences.defaultReminderMinutes}
              onChange={(e) =>
                void updatePreferences({ defaultReminderMinutes: Number(e.target.value) })
              }
              className="rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1 text-xs text-[var(--dl-text-main)]"
            >
              <option value={5}>5 min</option>
              <option value={10}>10 min</option>
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
            </select>
          </div>
        </div>

        <p className="text-[11px] text-[var(--dl-text-secondary)] leading-relaxed">
          Browser notifications work while Daylight is open. Reliable background reminders after the browser window is closed require native Windows desktop integration via Tauri 2.
        </p>
      </section>

      {/* Local Data & Backup */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">
          Local Storage, Export &amp; Import
        </h2>
        <p className="text-xs text-[var(--dl-text-secondary)]">
          All tasks, events, notes, and chat history are stored locally in IndexedDB via Dexie.js.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-elevated)] text-xs font-medium text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-elevated)] text-xs font-medium text-[var(--dl-text-main)] hover:border-[var(--dl-accent-secondary)]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearSeed(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--dl-border)] text-xs font-medium text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]"
          >
            <span>Remove Sample Data</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[var(--dl-danger)]/40 text-xs font-medium text-[var(--dl-danger)] hover:bg-[var(--dl-danger)]/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset All Data</span>
          </button>
        </div>
      </section>

      {/* Application Info & Platform Adapter Status */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-2">
        <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">
          About Daylight
        </h2>
        <p className="text-xs text-[var(--dl-text-secondary)] leading-relaxed">
          Daylight Desktop-First Productivity Workspace · Runtime: {capabilities.runtime} · Platform adapters for Tauri 2 native window sizing, always-on-top, system tray, and SQLite repository replacement are isolated in <code className="font-mono text-[var(--dl-text-main)]">src/services/</code>.
        </p>
      </section>

      <ConfirmDialog
        open={confirmClearSeed}
        title="Remove sample data?"
        description="Removes initial preview tasks, events, notes, and sample chat entries while keeping any items you created."
        confirmLabel="Remove Samples"
        onCancel={() => setConfirmClearSeed(false)}
        onConfirm={() => {
          void clearSeedData();
          setConfirmClearSeed(false);
        }}
      />

      <ConfirmDialog
        open={confirmResetAll}
        title="Erase all local workspace data?"
        description="This permanently deletes all tasks, calendar events, notes, reminders, and conversations from IndexedDB."
        confirmLabel="Erase Everything"
        destructive
        onCancel={() => setConfirmResetAll(false)}
        onConfirm={() => {
          void resetAllData();
          setConfirmResetAll(false);
        }}
      />
    </div>
  );
};
