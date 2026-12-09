import { addHours, addMinutes, setHours, setMinutes, startOfDay, addDays } from 'date-fns';
import {
  AppPreferences,
  CalendarEventRecord,
  ChatMessageRecord,
  ChatSessionRecord,
  NoteRecord,
  ReminderRecord,
  TagRecord,
  TaskRecord,
} from '../../types';

export const DEFAULT_PREFERENCES: AppPreferences = {
  id: 'user_preferences',
  userName: 'Alex',
  theme: 'dark',
  defaultWindowMode: 'expanded',
  compactWidth: 420,
  compactHeight: 680,
  expandedWidth: 1000,
  expandedHeight: 720,
  windowX: null,
  windowY: null,
  alwaysOnTopCompact: true,
  alwaysOnTopExpanded: false,
  closeToTray: true,
  launchAtStartup: false,
  startMinimizedToTray: false,
  shortcutToggleWindow: 'Ctrl+Alt+D',
  shortcutQuickNote: 'Ctrl+Alt+N',
  shortcutQuickTask: 'Ctrl+Alt+T',
  groqModel: 'qwen/qwen3.8-27b',
  remindersEnabled: true,
  desktopNotificationsEnabled: false,
  defaultReminderMinutes: 15,
  seedDismissed: false,
  updatedAt: new Date().toISOString(),
};

export function buildSeedData() {
  const now = new Date();
  const todayStart = startOfDay(now);
  const isoNow = now.toISOString();

  const atTime = (dayOffset: number, hour: number, minute = 0) => {
    const base = addDays(todayStart, dayOffset);
    return setMinutes(setHours(base, hour), minute).toISOString();
  };

  const tasks: TaskRecord[] = [
    {
      id: 'seed_task_1',
      title: 'Finalize Q4 architecture review brief',
      description: 'Review system latency numbers and highlight migration milestones for desktop packaging.',
      priority: 'high',
      status: 'in_progress',
      category: 'Engineering',
      deadline: atTime(0, 17, 30),
      subtasks: [
        { id: 'seed_sub_1', title: 'Audit IndexedDB query benchmarks', completed: true },
        { id: 'seed_sub_2', title: 'Draft Tauri 2 IPC boundary notes', completed: false },
      ],
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_task_2',
      title: 'Review linear algebra lecture notes',
      description: 'Focus on eigenvalues, eigenvectors, and orthogonal projections.',
      priority: 'medium',
      status: 'pending',
      category: 'Study',
      deadline: atTime(1, 11, 0),
      subtasks: [
        { id: 'seed_sub_3', title: 'Complete practice set 4', completed: false },
      ],
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_task_3',
      title: 'Prepare weekly sprint priorities',
      description: 'Select top 3 deliverables for the upcoming week.',
      priority: 'low',
      status: 'completed',
      category: 'Planning',
      deadline: atTime(0, 10, 0),
      subtasks: [],
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const events: CalendarEventRecord[] = [
    {
      id: 'seed_event_1',
      title: 'Morning Deep Focus Block',
      description: 'Uninterrupted engineering work on core productivity modules.',
      startTime: atTime(0, 9, 0),
      endTime: atTime(0, 11, 0),
      allDay: false,
      category: 'focus',
      reminderMinutesBefore: 15,
      completed: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_event_2',
      title: 'Product & Design Sync',
      description: 'Review compact widget layout and typography hierarchy.',
      startTime: addMinutes(now, 45).toISOString(),
      endTime: addMinutes(now, 105).toISOString(),
      allDay: false,
      category: 'meeting',
      reminderMinutesBefore: 10,
      completed: false,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_event_3',
      title: 'Evening System Triage',
      description: 'Clear inbox, update task statuses, and set tomorrow’s schedule.',
      startTime: addHours(now, 3).toISOString(),
      endTime: addHours(now, 3.5).toISOString(),
      allDay: false,
      category: 'personal',
      reminderMinutesBefore: 15,
      completed: false,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_event_4',
      title: 'Study Session: Algorithms',
      description: 'Dynamic programming patterns and graph traversal review.',
      startTime: atTime(1, 8, 30),
      endTime: atTime(1, 10, 30),
      allDay: false,
      category: 'study',
      reminderMinutesBefore: 15,
      completed: false,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const notes: NoteRecord[] = [
    {
      id: 'seed_note_1',
      title: 'Daylight Desktop Migration Notes',
      content: `# Tauri 2 Packaging Plan\n\nKeep frontend storage behind \`DatabaseStorageProvider\` and desktop integrations behind \`PlatformAdapter\`.\n\n- [x] Abstract IndexedDB repository\n- [x] Separate Groq proxy routes on backend\n- [ ] Wire Windows system tray & global shortcut via Tauri 2\n\n## Design Principles\nMaintain crisp contrast and zero unnecessary visual clutter.`,
      folder: 'Architecture',
      tags: ['tauri', 'architecture', 'desktop'],
      favorite: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: 'seed_note_2',
      title: 'Weekly Focus Checklist',
      content: `## Core Habits\n1. Start each morning with a 90-minute focus block.\n2. Keep task list under 5 active items per day.\n3. Capture quick thoughts in Inbox before switching contexts.`,
      folder: 'Journal',
      tags: ['habits', 'planning'],
      favorite: false,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const tags: TagRecord[] = [
    { id: 'seed_tag_1', name: 'tauri', color: '#9990FF', createdAt: isoNow },
    { id: 'seed_tag_2', name: 'architecture', color: '#77B9E8', createdAt: isoNow },
    { id: 'seed_tag_3', name: 'desktop', color: '#6BCB9B', createdAt: isoNow },
    { id: 'seed_tag_4', name: 'habits', color: '#E8B96F', createdAt: isoNow },
    { id: 'seed_tag_5', name: 'planning', color: '#9699AA', createdAt: isoNow },
  ];

  const chatSessions: ChatSessionRecord[] = [
    {
      id: 'seed_chat_1',
      title: 'Daily Planning Assistant',
      model: DEFAULT_PREFERENCES.groqModel,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const chatMessages: ChatMessageRecord[] = [
    {
      id: 'seed_msg_1',
      sessionId: 'seed_chat_1',
      role: 'assistant',
      content:
        'Welcome to Daylight Assistant. You can ask me to organize tasks, summarize selected notes, or convert natural language instructions like *"Schedule mathematics study tomorrow at 8 AM for two hours, then add a 30-minute break"* into structured tasks and calendar events for your approval.',
      proposal: null,
      error: null,
      createdAt: isoNow,
    },
  ];

  const reminders: ReminderRecord[] = [
    {
      id: 'seed_rem_1',
      targetType: 'event',
      targetId: 'seed_event_2',
      title: 'Upcoming: Product & Design Sync',
      message: 'Starts in ~45 minutes. Review compact widget layout.',
      triggerAt: addMinutes(now, 35).toISOString(),
      notified: false,
      dismissed: false,
      createdAt: isoNow,
    },
  ];

  return {
    tasks,
    events,
    notes,
    tags,
    chatSessions,
    chatMessages,
    reminders,
  };
}
