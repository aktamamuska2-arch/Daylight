export type NavModule =
  | 'overview'
  | 'schedule'
  | 'tasks'
  | 'notes'
  | 'assistant'
  | 'settings';

export type WindowMode = 'compact' | 'expanded';

export type ThemePreference = 'dark' | 'light';

export type TaskPriority = 'low' | 'medium' | 'high';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  category: string;
  deadline: string | null; // ISO date or datetime string
  subtasks: SubtaskItem[];
  createdAt: string;
  updatedAt: string;
}

export type EventCategory =
  | 'focus'
  | 'meeting'
  | 'study'
  | 'personal'
  | 'break'
  | 'deadline';

export interface CalendarEventRecord {
  id: string;
  title: string;
  description: string;
  startTime: string; // ISO datetime
  endTime: string; // ISO datetime
  allDay: boolean;
  category: EventCategory;
  reminderMinutesBefore: number | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TagRecord {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ChatSessionRecord {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
}

export type ProposedActionType = 'create_task' | 'create_event' | 'create_note';

export interface ProposedTaskAction {
  type: 'create_task';
  title: string;
  description?: string;
  priority: TaskPriority;
  status?: TaskStatus;
  category?: string;
  deadline?: string | null;
  subtasks?: string[];
}

export interface ProposedEventAction {
  type: 'create_event';
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  allDay?: boolean;
  category: EventCategory;
  reminderMinutesBefore?: number | null;
}

export interface ProposedNoteAction {
  type: 'create_note';
  title: string;
  content: string;
  folder?: string;
  tags?: string[];
}

export type ProposedAction =
  | ProposedTaskAction
  | ProposedEventAction
  | ProposedNoteAction;

export interface ActionProposalBundle {
  summary: string;
  actions: ProposedAction[];
  status: 'pending' | 'approved' | 'rejected';
  appliedAt?: string;
}

export interface ChatMessageRecord {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  proposal?: ActionProposalBundle | null;
  error?: string | null;
  createdAt: string;
}

export type ReminderTargetType = 'event' | 'task' | 'custom';

export interface ReminderRecord {
  id: string;
  targetType: ReminderTargetType;
  targetId: string | null;
  title: string;
  message: string;
  triggerAt: string; // ISO datetime
  notified: boolean;
  dismissed: boolean;
  createdAt: string;
}

export interface AppPreferences {
  id: 'user_preferences';
  userName: string;
  theme: ThemePreference;
  defaultWindowMode: WindowMode;
  compactWidth: number;
  compactHeight: number;
  expandedWidth: number;
  expandedHeight: number;
  windowX: number | null;
  windowY: number | null;
  alwaysOnTopCompact: boolean;
  alwaysOnTopExpanded: boolean;
  closeToTray: boolean;
  launchAtStartup: boolean;
  startMinimizedToTray: boolean;
  shortcutToggleWindow: string;
  shortcutQuickNote: string;
  shortcutQuickTask: string;
  groqModel: string;
  remindersEnabled: boolean;
  desktopNotificationsEnabled: boolean;
  defaultReminderMinutes: number;
  seedDismissed: boolean;
  updatedAt: string;
}

export interface DaylightExportBundle {
  app: 'Daylight';
  schemaVersion: 1;
  exportedAt: string;
  data: {
    tasks: TaskRecord[];
    events: CalendarEventRecord[];
    notes: NoteRecord[];
    tags: TagRecord[];
    chatSessions: ChatSessionRecord[];
    chatMessages: ChatMessageRecord[];
    reminders: ReminderRecord[];
    preferences: AppPreferences;
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}
