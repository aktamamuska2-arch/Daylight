import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  Settings,
  Sparkles,
  Sun,
  X,
  Clock,
  Check,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useDaylightStore } from '../../stores/useDaylightStore';
import { NavModule } from '../../types';
import { classifyReminderState } from '../../services/reminders/reminderService';
import { isTauriRuntime } from '../../services/platform/runtime';
import { platformAdapter } from '../../services/platform/platformAdapter';

const NAV_ITEMS: Array<{
  id: NavModule;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  shortcut: string;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard, shortcut: 'Alt+1' },
  { id: 'schedule', label: 'Schedule', shortLabel: 'Schedule', icon: Calendar, shortcut: 'Alt+2' },
  { id: 'tasks', label: 'Tasks', shortLabel: 'Tasks', icon: CheckSquare, shortcut: 'Alt+3' },
  { id: 'notes', label: 'Notes', shortLabel: 'Notes', icon: FileText, shortcut: 'Alt+4' },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'AI', icon: Sparkles, shortcut: 'Alt+5' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings, shortcut: 'Alt+6' },
];

export const WindowShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const activeModule = useDaylightStore((s) => s.activeModule);
  const setActiveModule = useDaylightStore((s) => s.setActiveModule);
  const windowMode = useDaylightStore((s) => s.windowMode);
  const setWindowMode = useDaylightStore((s) => s.setWindowMode);
  const alwaysOnTop = useDaylightStore((s) => s.alwaysOnTop);
  const toggleAlwaysOnTop = useDaylightStore((s) => s.toggleAlwaysOnTop);
  const preferences = useDaylightStore((s) => s.preferences);
  const reminders = useDaylightStore((s) => s.reminders);
  const dismissReminder = useDaylightStore((s) => s.dismissReminder);
  const markReminderNotified = useDaylightStore((s) => s.markReminderNotified);

  const [remindersOpen, setRemindersOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Periodic reminder evaluation & clock tick
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (!preferences.remindersEnabled) return;
      for (const rem of reminders) {
        if (!rem.dismissed && !rem.notified) {
          const triggerMs = new Date(rem.triggerAt).getTime();
          if (Number.isFinite(triggerMs) && triggerMs <= now) {
            void markReminderNotified(rem.id);
          }
        }
      }
    }, 15_000);
    return () => clearInterval(interval);
  }, [reminders, preferences.remindersEnabled, markReminderNotified]);

  // Keyboard shortcuts (Alt+1..6 for modules, Alt+W for window mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key >= '1' && e.key <= '6') {
        e.preventDefault();
        const item = NAV_ITEMS[Number(e.key) - 1];
        if (item) setActiveModule(item.id);
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setWindowMode(windowMode === 'compact' ? 'expanded' : 'compact');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveModule, setWindowMode, windowMode]);

  const activeReminders = reminders.filter((r) => !r.dismissed);
  const overdueOrDueCount = activeReminders.filter((r) => {
    const state = classifyReminderState(r, nowTick);
    return state === 'overdue' || state === 'due';
  }).length;

  const isCompact = windowMode === 'compact';
  const isNativeDesktop = isTauriRuntime();
  const capabilities = platformAdapter.getCapabilities();

  const frameStyle: React.CSSProperties | undefined = isNativeDesktop
    ? undefined
    : isCompact
    ? {
        width: `min(100%, ${preferences.compactWidth}px)`,
        height: `min(calc(100vh - 24px), ${preferences.compactHeight}px)`,
      }
    : {
        width: `min(100%, ${Math.max(preferences.expandedWidth, 960)}px)`,
        height: `min(calc(100vh - 32px), ${Math.max(preferences.expandedHeight, 680)}px)`,
      };

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];

  return (
    <div
      className={
        isNativeDesktop
          ? 'h-screen w-screen bg-[var(--dl-bg-main)] text-[var(--dl-text-main)] flex overflow-hidden'
          : 'min-h-screen w-full bg-[var(--dl-bg-main)] text-[var(--dl-text-main)] flex items-center justify-center p-2 sm:p-4 overflow-x-hidden'
      }
    >
      <div
        data-testid="daylight-window"
        data-window-mode={windowMode}
        data-runtime={capabilities.runtime}
        style={frameStyle}
        className={
          isNativeDesktop
            ? 'w-full h-full flex flex-col bg-[var(--dl-bg-secondary)] overflow-hidden'
            : 'flex flex-col rounded-[16px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] shadow-[0_20px_50px_rgba(0,0,0,0.45)] overflow-hidden transition-[width,height] duration-200 ease-out sm:resize min-w-[320px] min-h-[520px]'
        }
      >
        {/* Top Window Bar (3-zone contract: Brand/Context, Spacer/View Title, Primary Controls) */}
        <header className="h-12 px-4 border-b border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] flex items-center justify-between gap-4 shrink-0 relative">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-[8px] bg-[var(--dl-accent-primary)]/15 text-[var(--dl-accent-primary)] shrink-0">
              <Sun className="w-3.5 h-3.5" />
            </span>
            <span className="font-display text-sm font-semibold tracking-tight text-[var(--dl-text-main)] whitespace-nowrap shrink-0">
              Daylight
            </span>
            {!isCompact ? (
              <>
                <span className="text-[var(--dl-border-strong)]" aria-hidden="true">
                  /
                </span>
                <span className="text-xs text-[var(--dl-text-secondary)] truncate">
                  {activeNavItem.label}
                </span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setRemindersOpen((v) => !v)}
                aria-label={`Reminders (${activeReminders.length} active)`}
                aria-expanded={remindersOpen}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  overdueOrDueCount > 0
                    ? 'border-[var(--dl-warning)]/40 bg-[var(--dl-warning)]/10 text-[var(--dl-warning)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="tabular-nums font-mono">{activeReminders.length}</span>
              </button>

              {remindersOpen ? (
                <div
                  role="dialog"
                  aria-label="Active reminders"
                  className="absolute right-0 top-10 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-[12px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-card)] shadow-2xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-[var(--dl-border)]">
                    <span className="text-xs font-semibold text-[var(--dl-text-main)]">
                      Reminders ({activeReminders.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setRemindersOpen(false)}
                      aria-label="Close reminders panel"
                      className="text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] p-1 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {activeReminders.length === 0 ? (
                    <p className="text-xs text-[var(--dl-text-secondary)] py-3 text-center">
                      No active reminders. Reminders from scheduled events appear here.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {activeReminders.map((rem) => {
                        const state = classifyReminderState(rem, nowTick);
                        return (
                          <div
                            key={rem.id}
                            className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] p-2.5 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-xs font-medium text-[var(--dl-text-main)] truncate">
                                {rem.title}
                              </p>
                              <p className="text-[11px] text-[var(--dl-text-secondary)] leading-snug">
                                {rem.message}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums pt-0.5">
                                <Clock className="w-3 h-3 text-[var(--dl-text-secondary)]" />
                                <span
                                  className={
                                    state === 'overdue'
                                      ? 'text-[var(--dl-danger)]'
                                      : state === 'due'
                                      ? 'text-[var(--dl-warning)]'
                                      : 'text-[var(--dl-text-secondary)]'
                                  }
                                >
                                  {format(parseISO(rem.triggerAt), 'MMM d, HH:mm')}
                                  {state === 'overdue' ? ' · Overdue' : state === 'due' ? ' · Due now' : ''}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void dismissReminder(rem.id)}
                              aria-label={`Dismiss reminder ${rem.title}`}
                              className="p-1.5 rounded-[8px] border border-[var(--dl-border)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-success)] hover:border-[var(--dl-success)]/40 transition-colors shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {capabilities.supportsAlwaysOnTop ? (
              <button
                type="button"
                onClick={() => void toggleAlwaysOnTop()}
                aria-label={alwaysOnTop ? 'Disable Always on Top' : 'Enable Always on Top'}
                aria-pressed={alwaysOnTop}
                title={alwaysOnTop ? 'Always on Top enabled' : 'Pin window Always on Top'}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-[9px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  alwaysOnTop
                    ? 'border-[var(--dl-accent-primary)]/50 bg-[var(--dl-accent-primary)]/15 text-[var(--dl-accent-primary)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
                }`}
              >
                {alwaysOnTop ? (
                  <Pin className="w-3.5 h-3.5" />
                ) : (
                  <PinOff className="w-3.5 h-3.5" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setWindowMode(isCompact ? 'expanded' : 'compact')}
              aria-label={isCompact ? 'Switch to Expanded mode' : 'Switch to Compact mode'}
              title={`Toggle window mode (${isCompact ? 'Expanded' : 'Compact'}, Alt+W)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] text-xs font-medium border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors whitespace-nowrap shrink-0"
            >
              {isCompact ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-[var(--dl-accent-primary)]" />
                  <span>Expand</span>
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-[var(--dl-accent-primary)]" />
                  <span>Compact</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Expanded Sidebar Navigation */}
          {!isCompact ? (
            <aside
              aria-label="Workspace navigation"
              className="hidden md:flex w-52 shrink-0 border-r border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] flex-col justify-between p-3"
            >
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveModule(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-[10px] text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)] border border-[var(--dl-border-strong)]'
                          : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-card)] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 ${
                            active
                              ? 'text-[var(--dl-accent-primary)]'
                              : 'text-[var(--dl-text-secondary)]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      <span className="text-[10px] font-mono text-[var(--dl-text-secondary)]/70">
                        {item.shortcut.replace('Alt+', '⌥')}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-[var(--dl-border)] px-2 space-y-1">
                <p className="text-[11px] font-medium text-[var(--dl-text-secondary)]">
                  {isNativeDesktop ? 'SQLite native storage' : 'Local-first storage'}
                </p>
                <p className="text-[11px] text-[var(--dl-text-secondary)]/75 leading-snug">
                  {isNativeDesktop
                    ? 'Windows desktop · Tray & shortcuts active'
                    : 'IndexedDB active · Tauri 2 compatible'}
                </p>
              </div>
            </aside>
          ) : null}

          {/* Main Content Area */}
          <main className="flex-1 min-w-0 bg-[var(--dl-bg-main)] overflow-y-auto">
            {children}
          </main>
        </div>

        {/* Compact / Narrow Screen Bottom Navigation */}
        <nav
          aria-label="Compact navigation"
          className={`${
            isCompact ? 'flex' : 'flex md:hidden'
          } border-t border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-1.5 py-1.5 items-center justify-around shrink-0`}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-[10px] text-[10px] font-medium transition-colors min-w-[48px] ${
                  active
                    ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-accent-primary)]'
                    : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
