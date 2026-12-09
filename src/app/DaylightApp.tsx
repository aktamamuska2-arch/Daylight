import React, { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useDaylightStore } from '../stores/useDaylightStore';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { ToastContainer } from '../components/ui/ToastContainer';
import { WindowShell } from '../components/layout/WindowShell';
import { OverviewView } from '../features/dashboard/OverviewView';
import { ScheduleView } from '../features/schedule/ScheduleView';
import { TasksView } from '../features/tasks/TasksView';
import { NotesView } from '../features/notes/NotesView';
import { AssistantView } from '../features/assistant/AssistantView';
import { SettingsView } from '../features/settings/SettingsView';

const WorkspaceContent: React.FC = () => {
  const activeModule = useDaylightStore((s) => s.activeModule);
  const dbError = useDaylightStore((s) => s.dbError);
  const initializeApp = useDaylightStore((s) => s.initializeApp);

  if (dbError) {
    return (
      <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-[var(--dl-danger)]" />
        <h2 className="text-sm font-semibold text-[var(--dl-text-main)]">
          Local Storage Error
        </h2>
        <p className="text-xs text-[var(--dl-text-secondary)] max-w-sm">{dbError}</p>
        <button
          type="button"
          onClick={() => void initializeApp()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  switch (activeModule) {
    case 'overview':
      return <OverviewView />;
    case 'schedule':
      return <ScheduleView />;
    case 'tasks':
      return <TasksView />;
    case 'notes':
      return <NotesView />;
    case 'assistant':
      return <AssistantView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <OverviewView />;
  }
};

export const DaylightApp: React.FC = () => {
  const initializeApp = useDaylightStore((s) => s.initializeApp);
  const initDesktopRuntime = useDaylightStore((s) => s.initDesktopRuntime);

  useEffect(() => {
    let active = true;
    let cleanupDesktop: (() => void) | undefined;

    void (async () => {
      await initializeApp();
      if (!active) return;
      cleanupDesktop = await initDesktopRuntime();
    })();

    return () => {
      active = false;
      cleanupDesktop?.();
    };
  }, [initializeApp, initDesktopRuntime]);

  return (
    <ErrorBoundary>
      <WindowShell>
        <WorkspaceContent />
      </WindowShell>
      <ToastContainer />
    </ErrorBoundary>
  );
};
