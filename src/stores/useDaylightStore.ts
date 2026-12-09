import { create } from 'zustand';
import {
  ActionProposalBundle,
  AppPreferences,
  CalendarEventRecord,
  ChatMessageRecord,
  ChatSessionRecord,
  DaylightExportBundle,
  NavModule,
  NoteRecord,
  ReminderRecord,
  TagRecord,
  TaskRecord,
  TaskStatus,
  ToastMessage,
  WindowMode,
} from '../types';
import { ImportMode, storageRepository } from '../services/database/repository';
import { DEFAULT_PREFERENCES } from '../services/database/seedData';
import { createId } from '../utils/id';
import {
  GlobalShortcutConfig,
  platformAdapter,
} from '../services/platform/platformAdapter';
import { isTauriRuntime } from '../services/platform/runtime';
import { reminderProvider } from '../services/reminders/reminderService';

interface DaylightState {
  initialized: boolean;
  loading: boolean;
  dbError: string | null;

  activeModule: NavModule;
  windowMode: WindowMode;
  alwaysOnTop: boolean;
  shortcutErrors: Partial<Record<keyof GlobalShortcutConfig, string>>;
  activeNoteId: string | null;
  activeSessionId: string | null;

  tasks: TaskRecord[];
  events: CalendarEventRecord[];
  notes: NoteRecord[];
  tags: TagRecord[];
  chatSessions: ChatSessionRecord[];
  chatMessages: ChatMessageRecord[];
  reminders: ReminderRecord[];
  preferences: AppPreferences;
  toasts: ToastMessage[];

  initializeApp: () => Promise<void>;
  initDesktopRuntime: () => Promise<() => void>;
  setActiveModule: (module: NavModule) => void;
  setWindowMode: (mode: WindowMode) => void;
  toggleAlwaysOnTop: () => Promise<void>;
  applyShortcuts: () => Promise<void>;
  setActiveNoteId: (id: string | null) => void;

  // Toasts
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Tasks CRUD
  createTask: (
    input: Omit<TaskRecord, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<TaskRecord>;
  updateTask: (task: TaskRecord) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  setTaskStatus: (id: string, status: TaskStatus) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  // Events CRUD
  createEvent: (
    input: Omit<CalendarEventRecord, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<CalendarEventRecord>;
  updateEvent: (event: CalendarEventRecord) => Promise<void>;
  toggleEventComplete: (id: string) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;

  // Notes CRUD
  createNote: (
    input?: Partial<Omit<NoteRecord, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<NoteRecord>;
  saveNote: (note: NoteRecord) => Promise<void>;
  toggleNoteFavorite: (id: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  // Assistant Sessions & Messages
  createChatSession: (title?: string) => Promise<ChatSessionRecord>;
  selectChatSession: (sessionId: string) => Promise<void>;
  deleteChatSession: (sessionId: string) => Promise<void>;
  clearActiveChatMessages: () => Promise<void>;
  addChatMessage: (message: ChatMessageRecord) => Promise<void>;
  updateChatMessage: (message: ChatMessageRecord) => Promise<void>;
  applyProposalBundle: (messageId: string) => Promise<void>;
  rejectProposalBundle: (messageId: string) => Promise<void>;

  // Reminders
  createReminder: (
    input: Omit<ReminderRecord, 'id' | 'createdAt' | 'notified' | 'dismissed'>
  ) => Promise<void>;
  markReminderNotified: (id: string) => Promise<void>;
  dismissReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;

  // Preferences & Backup
  updatePreferences: (patch: Partial<AppPreferences>) => Promise<void>;
  exportWorkspaceData: () => Promise<DaylightExportBundle>;
  importWorkspaceData: (bundle: DaylightExportBundle, mode?: ImportMode) => Promise<void>;
  clearSeedData: () => Promise<void>;
  resetAllData: () => Promise<void>;
}

function applyThemeClass(theme: 'dark' | 'light') {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }
}

export const useDaylightStore = create<DaylightState>((set, get) => ({
  initialized: false,
  loading: true,
  dbError: null,

  activeModule: 'overview',
  windowMode: 'expanded',
  alwaysOnTop: false,
  shortcutErrors: {},
  activeNoteId: null,
  activeSessionId: null,

  tasks: [],
  events: [],
  notes: [],
  tags: [],
  chatSessions: [],
  chatMessages: [],
  reminders: [],
  preferences: DEFAULT_PREFERENCES,
  toasts: [],

  initializeApp: async () => {
    set({ loading: true, dbError: null });
    try {
      await storageRepository.initialize();
      const [tasks, events, notes, tags, chatSessions, reminders, preferences] =
        await Promise.all([
          storageRepository.getAllTasks(),
          storageRepository.getAllEvents(),
          storageRepository.getAllNotes(),
          storageRepository.getAllTags(),
          storageRepository.getAllChatSessions(),
          storageRepository.getAllReminders(),
          storageRepository.getPreferences(),
        ]);

      applyThemeClass(preferences.theme);

      let activeSessionId = chatSessions[0]?.id ?? null;
      let chatMessages: ChatMessageRecord[] = [];
      if (activeSessionId) {
        chatMessages = await storageRepository.getMessagesBySession(activeSessionId);
      }

      const initialMode = preferences.defaultWindowMode;
      const initialAlwaysOnTop =
        initialMode === 'compact'
          ? preferences.alwaysOnTopCompact
          : preferences.alwaysOnTopExpanded;

      set({
        initialized: true,
        loading: false,
        tasks,
        events,
        notes,
        tags,
        chatSessions,
        chatMessages,
        reminders,
        preferences,
        windowMode: initialMode,
        alwaysOnTop: initialAlwaysOnTop,
        activeNoteId: notes[0]?.id ?? null,
        activeSessionId,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to initialize local storage.';
      set({ loading: false, dbError: msg, initialized: true });
    }
  },

  initDesktopRuntime: async () => {
    if (!isTauriRuntime()) {
      return () => {};
    }

    const prefs = get().preferences;
    const mode = get().windowMode;
    const width = mode === 'compact' ? prefs.compactWidth : prefs.expandedWidth;
    const height = mode === 'compact' ? prefs.compactHeight : prefs.expandedHeight;
    const alwaysOnTop =
      mode === 'compact' ? prefs.alwaysOnTopCompact : prefs.alwaysOnTopExpanded;

    await platformAdapter.applyWindowMode(
      mode,
      width,
      height,
      alwaysOnTop,
      prefs.windowX,
      prefs.windowY
    );
    await platformAdapter.setCloseToTray(prefs.closeToTray);
    await get().applyShortcuts();

    let moveTimer: ReturnType<typeof setTimeout> | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let suppressGeometrySaveUntil = Date.now() + 800;

    const unlisten = await platformAdapter.subscribeDesktopEvents({
      onTrayAction: (action) => {
        if (action === 'toggle_mode') {
          suppressGeometrySaveUntil = Date.now() + 800;
          get().setWindowMode(get().windowMode === 'compact' ? 'expanded' : 'compact');
        } else if (action === 'toggle_always_on_top') {
          void get().toggleAlwaysOnTop();
        } else if (action === 'quick_task') {
          set({ activeModule: 'tasks' });
        } else if (action === 'today_schedule') {
          set({ activeModule: 'schedule' });
        }
      },
      onWindowMoved: ({ x, y }) => {
        if (Date.now() < suppressGeometrySaveUntil) return;
        if (x <= -10000 || y <= -10000) return; // Windows minimized coordinates (-32000)
        if (moveTimer) clearTimeout(moveTimer);
        moveTimer = setTimeout(() => {
          void get().updatePreferences({ windowX: x, windowY: y });
        }, 450);
      },
      onWindowResized: ({ width: nextW, height: nextH }) => {
        if (Date.now() < suppressGeometrySaveUntil) return;
        if (nextW < 300 || nextH < 400) return; // Ignore minimized dimensions
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          const currentMode = get().windowMode;
          if (currentMode === 'compact') {
            void get().updatePreferences({
              compactWidth: Math.max(360, nextW),
              compactHeight: Math.max(500, nextH),
            });
          } else {
            void get().updatePreferences({
              expandedWidth: Math.max(760, nextW),
              expandedHeight: Math.max(560, nextH),
            });
          }
        }, 450);
      },
      onReminderFired: () => {
        void storageRepository
          .getAllReminders()
          .then((reminders) => set({ reminders }))
          .catch(() => {});
      },
    });

    return () => {
      if (moveTimer) clearTimeout(moveTimer);
      if (resizeTimer) clearTimeout(resizeTimer);
      unlisten();
    };
  },

  setActiveModule: (module) => set({ activeModule: module }),

  setWindowMode: (mode) => {
    const prefs = get().preferences;
    const width = mode === 'compact' ? prefs.compactWidth : prefs.expandedWidth;
    const height = mode === 'compact' ? prefs.compactHeight : prefs.expandedHeight;
    const alwaysOnTop =
      mode === 'compact' ? prefs.alwaysOnTopCompact : prefs.alwaysOnTopExpanded;

    set({ windowMode: mode, alwaysOnTop });
    void platformAdapter.applyWindowMode(
      mode,
      width,
      height,
      alwaysOnTop,
      prefs.windowX,
      prefs.windowY
    );
    if (prefs.defaultWindowMode !== mode) {
      void get().updatePreferences({ defaultWindowMode: mode });
    }
  },

  toggleAlwaysOnTop: async () => {
    const next = !get().alwaysOnTop;
    const applied = await platformAdapter.setAlwaysOnTop(next);
    set({ alwaysOnTop: applied });
    if (get().windowMode === 'compact') {
      await get().updatePreferences({ alwaysOnTopCompact: applied });
    } else {
      await get().updatePreferences({ alwaysOnTopExpanded: applied });
    }
  },

  applyShortcuts: async () => {
    if (!isTauriRuntime()) return;
    const prefs = get().preferences;
    const result = await platformAdapter.registerGlobalShortcuts(
      {
        toggleWindow: prefs.shortcutToggleWindow,
        quickNote: prefs.shortcutQuickNote,
        quickTask: prefs.shortcutQuickTask,
      },
      {
        onToggleWindow: () => {
          void platformAdapter.toggleMainWindowVisibility();
        },
        onQuickNote: () => {
          void platformAdapter.showMainWindow();
          set({ activeModule: 'notes' });
          const existingBlank = get().notes.find(
            (n) => n.title === 'Quick Note' && !n.content.trim()
          );
          if (existingBlank) {
            set({ activeNoteId: existingBlank.id });
          } else {
            void get().createNote({ title: 'Quick Note', folder: 'Inbox' });
          }
        },
        onQuickTask: () => {
          void platformAdapter.showMainWindow();
          set({ activeModule: 'tasks' });
        },
      }
    );
    set({ shortcutErrors: result.errors });
  },

  setActiveNoteId: (id) => set({ activeNoteId: id }),

  pushToast: (toast) => {
    const id = createId('toast');
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  createTask: async (input) => {
    const now = new Date().toISOString();
    const task: TaskRecord = {
      ...input,
      id: createId('task'),
      createdAt: now,
      updatedAt: now,
    };
    await storageRepository.saveTask(task);
    set((state) => ({ tasks: [task, ...state.tasks] }));
    return task;
  },

  updateTask: async (task) => {
    const updated: TaskRecord = { ...task, updatedAt: new Date().toISOString() };
    await storageRepository.saveTask(updated);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  },

  toggleTaskComplete: async (id) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;
    const nextStatus: TaskStatus =
      existing.status === 'completed' ? 'pending' : 'completed';
    await get().updateTask({ ...existing, status: nextStatus });
  },

  setTaskStatus: async (id, status) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;
    await get().updateTask({ ...existing, status });
  },

  deleteTask: async (id) => {
    await storageRepository.deleteTask(id);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
      reminders: state.reminders.filter((r) => r.targetId !== id),
    }));
  },

  createEvent: async (input) => {
    const now = new Date().toISOString();
    const event: CalendarEventRecord = {
      ...input,
      id: createId('evt'),
      createdAt: now,
      updatedAt: now,
    };
    await storageRepository.saveEvent(event);

    let newReminder: ReminderRecord | null = null;
    if (
      event.reminderMinutesBefore !== null &&
      event.reminderMinutesBefore >= 0 &&
      !event.completed
    ) {
      const triggerMs =
        new Date(event.startTime).getTime() - event.reminderMinutesBefore * 60_000;
      newReminder = {
        id: createId('rem'),
        targetType: 'event',
        targetId: event.id,
        title: `Upcoming: ${event.title}`,
        message:
          event.reminderMinutesBefore === 0
            ? 'Starting now.'
            : `Starts in ${event.reminderMinutesBefore} minutes.`,
        triggerAt: new Date(triggerMs).toISOString(),
        notified: false,
        dismissed: false,
        createdAt: now,
      };
      await storageRepository.saveReminder(newReminder);
    }

    set((state) => ({
      events: [...state.events, event].sort((a, b) =>
        a.startTime.localeCompare(b.startTime)
      ),
      reminders: newReminder
        ? [...state.reminders, newReminder].sort((a, b) =>
            a.triggerAt.localeCompare(b.triggerAt)
          )
        : state.reminders,
    }));
    return event;
  },

  updateEvent: async (event) => {
    const updated: CalendarEventRecord = {
      ...event,
      updatedAt: new Date().toISOString(),
    };
    await storageRepository.saveEvent(updated);
    set((state) => ({
      events: state.events
        .map((e) => (e.id === updated.id ? updated : e))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
  },

  toggleEventComplete: async (id) => {
    const existing = get().events.find((e) => e.id === id);
    if (!existing) return;
    await get().updateEvent({ ...existing, completed: !existing.completed });
  },

  deleteEvent: async (id) => {
    await storageRepository.deleteEvent(id);
    set((state) => ({
      events: state.events.filter((e) => e.id !== id),
      reminders: state.reminders.filter((r) => r.targetId !== id),
    }));
  },

  createNote: async (input = {}) => {
    const now = new Date().toISOString();
    const note: NoteRecord = {
      id: createId('note'),
      title: input.title ?? 'Untitled Note',
      content: input.content ?? '',
      folder: input.folder ?? 'Inbox',
      tags: input.tags ?? [],
      favorite: input.favorite ?? false,
      createdAt: now,
      updatedAt: now,
    };
    await storageRepository.saveNote(note);
    const tags = await storageRepository.getAllTags();
    set((state) => ({
      notes: [note, ...state.notes],
      tags,
      activeNoteId: note.id,
    }));
    return note;
  },

  saveNote: async (note) => {
    const updated: NoteRecord = {
      ...note,
      updatedAt: new Date().toISOString(),
    };
    await storageRepository.saveNote(updated);
    const tags = await storageRepository.getAllTags();
    set((state) => ({
      notes: state.notes
        .map((n) => (n.id === updated.id ? updated : n))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      tags,
    }));
  },

  toggleNoteFavorite: async (id) => {
    const existing = get().notes.find((n) => n.id === id);
    if (!existing) return;
    await get().saveNote({ ...existing, favorite: !existing.favorite });
  },

  deleteNote: async (id) => {
    await storageRepository.deleteNote(id);
    set((state) => {
      const remaining = state.notes.filter((n) => n.id !== id);
      return {
        notes: remaining,
        activeNoteId:
          state.activeNoteId === id ? remaining[0]?.id ?? null : state.activeNoteId,
      };
    });
  },

  createChatSession: async (title = 'New Conversation') => {
    const now = new Date().toISOString();
    const session: ChatSessionRecord = {
      id: createId('chat'),
      title,
      model: get().preferences.groqModel,
      createdAt: now,
      updatedAt: now,
    };
    await storageRepository.saveChatSession(session);
    set((state) => ({
      chatSessions: [session, ...state.chatSessions],
      activeSessionId: session.id,
      chatMessages: [],
    }));
    return session;
  },

  selectChatSession: async (sessionId) => {
    const messages = await storageRepository.getMessagesBySession(sessionId);
    set({ activeSessionId: sessionId, chatMessages: messages });
  },

  deleteChatSession: async (sessionId) => {
    await storageRepository.deleteChatSession(sessionId);
    const remaining = get().chatSessions.filter((s) => s.id !== sessionId);
    const nextActive =
      get().activeSessionId === sessionId
        ? remaining[0]?.id ?? null
        : get().activeSessionId;
    const nextMessages = nextActive
      ? await storageRepository.getMessagesBySession(nextActive)
      : [];
    set({
      chatSessions: remaining,
      activeSessionId: nextActive,
      chatMessages: nextMessages,
    });
  },

  clearActiveChatMessages: async () => {
    const activeId = get().activeSessionId;
    if (!activeId) return;
    await storageRepository.clearSessionMessages(activeId);
    set({ chatMessages: [] });
  },

  addChatMessage: async (message) => {
    await storageRepository.saveChatMessage(message);
    const session = get().chatSessions.find((s) => s.id === message.sessionId);
    if (session) {
      const updatedSession = {
        ...session,
        title:
          session.title === 'New Conversation' && message.role === 'user'
            ? message.content.slice(0, 42)
            : session.title,
        updatedAt: new Date().toISOString(),
      };
      await storageRepository.saveChatSession(updatedSession);
      set((state) => ({
        chatSessions: state.chatSessions
          .map((s) => (s.id === updatedSession.id ? updatedSession : s))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      }));
    }
    set((state) => {
      if (state.activeSessionId !== message.sessionId) return {};
      const exists = state.chatMessages.some((m) => m.id === message.id);
      return {
        chatMessages: exists
          ? state.chatMessages.map((m) => (m.id === message.id ? message : m))
          : [...state.chatMessages, message],
      };
    });
  },

  updateChatMessage: async (message) => {
    await storageRepository.saveChatMessage(message);
    set((state) => ({
      chatMessages: state.chatMessages.map((m) =>
        m.id === message.id ? message : m
      ),
    }));
  },

  applyProposalBundle: async (messageId) => {
    const msg = get().chatMessages.find((m) => m.id === messageId);
    if (!msg || !msg.proposal || msg.proposal.status !== 'pending') return;

    let appliedCount = 0;
    for (const action of msg.proposal.actions) {
      if (action.type === 'create_task') {
        await get().createTask({
          title: action.title,
          description: action.description ?? '',
          priority: action.priority,
          status: action.status ?? 'pending',
          category: action.category ?? 'General',
          deadline: action.deadline ?? null,
          subtasks: (action.subtasks ?? []).map((title) => ({
            id: createId('sub'),
            title,
            completed: false,
          })),
        });
        appliedCount++;
      } else if (action.type === 'create_event') {
        await get().createEvent({
          title: action.title,
          description: action.description ?? '',
          startTime: action.startTime,
          endTime: action.endTime,
          allDay: Boolean(action.allDay),
          category: action.category,
          reminderMinutesBefore: action.reminderMinutesBefore ?? 15,
          completed: false,
        });
        appliedCount++;
      } else if (action.type === 'create_note') {
        await get().createNote({
          title: action.title,
          content: action.content,
          folder: action.folder ?? 'Inbox',
          tags: action.tags ?? [],
        });
        appliedCount++;
      }
    }

    const updatedProposal: ActionProposalBundle = {
      ...msg.proposal,
      status: 'approved',
      appliedAt: new Date().toISOString(),
    };
    await get().updateChatMessage({ ...msg, proposal: updatedProposal });
    get().pushToast({
      title: 'Changes saved to Daylight',
      description: `Applied ${appliedCount} action${appliedCount === 1 ? '' : 's'} to your local workspace.`,
      variant: 'success',
    });
  },

  rejectProposalBundle: async (messageId) => {
    const msg = get().chatMessages.find((m) => m.id === messageId);
    if (!msg || !msg.proposal || msg.proposal.status !== 'pending') return;
    await get().updateChatMessage({
      ...msg,
      proposal: { ...msg.proposal, status: 'rejected' },
    });
    get().pushToast({
      title: 'Proposal dismissed',
      description: 'No changes were written to your workspace.',
      variant: 'info',
    });
  },

  createReminder: async (input) => {
    const reminder: ReminderRecord = {
      ...input,
      id: createId('rem'),
      notified: false,
      dismissed: false,
      createdAt: new Date().toISOString(),
    };
    await storageRepository.saveReminder(reminder);
    set((state) => ({
      reminders: [...state.reminders, reminder].sort((a, b) =>
        a.triggerAt.localeCompare(b.triggerAt)
      ),
    }));
  },

  markReminderNotified: async (id) => {
    const existing = get().reminders.find((r) => r.id === id);
    if (!existing || existing.notified) return;
    const updated = { ...existing, notified: true };
    await storageRepository.saveReminder(updated);
    set((state) => ({
      reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
    }));
    await reminderProvider.sendNotification(updated);
  },

  dismissReminder: async (id) => {
    const existing = get().reminders.find((r) => r.id === id);
    if (!existing) return;
    const updated = { ...existing, dismissed: true, notified: true };
    await storageRepository.saveReminder(updated);
    set((state) => ({
      reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
    }));
  },

  deleteReminder: async (id) => {
    await storageRepository.deleteReminder(id);
    set((state) => ({
      reminders: state.reminders.filter((r) => r.id !== id),
    }));
  },

  updatePreferences: async (patch) => {
    const next: AppPreferences = {
      ...get().preferences,
      ...patch,
      id: 'user_preferences',
      updatedAt: new Date().toISOString(),
    };
    await storageRepository.savePreferences(next);
    applyThemeClass(next.theme);
    if (patch.closeToTray !== undefined && isTauriRuntime()) {
      void platformAdapter.setCloseToTray(next.closeToTray);
    }
    set({ preferences: next });
  },

  exportWorkspaceData: async () => {
    return storageRepository.exportBundle();
  },

  importWorkspaceData: async (bundle, mode = 'merge') => {
    await storageRepository.importBundle(bundle, mode);
    await get().initializeApp();
    get().pushToast({
      title: mode === 'replace' ? 'Workspace replaced' : 'Backup merged',
      description:
        mode === 'replace'
          ? 'Your local workspace was replaced with the imported JSON backup.'
          : 'Imported items were merged into your existing local workspace.',
      variant: 'success',
    });
  },

  clearSeedData: async () => {
    await storageRepository.clearSeedData();
    await get().initializeApp();
    get().pushToast({
      title: 'Sample data removed',
      description: 'Initial preview entries were cleared.',
      variant: 'info',
    });
  },

  resetAllData: async () => {
    await storageRepository.resetAllData();
    await get().initializeApp();
    get().pushToast({
      title: 'Workspace cleared',
      description: 'All tasks, events, notes, and chat history were erased.',
      variant: 'warning',
    });
  },
}));
