import Dexie, { type EntityTable } from 'dexie';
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

export class DaylightDexieDB extends Dexie {
  tasks!: EntityTable<TaskRecord, 'id'>;
  events!: EntityTable<CalendarEventRecord, 'id'>;
  notes!: EntityTable<NoteRecord, 'id'>;
  tags!: EntityTable<TagRecord, 'id'>;
  chatSessions!: EntityTable<ChatSessionRecord, 'id'>;
  chatMessages!: EntityTable<ChatMessageRecord, 'id'>;
  preferences!: EntityTable<AppPreferences, 'id'>;
  reminders!: EntityTable<ReminderRecord, 'id'>;

  constructor() {
    super('DaylightWorkspaceDB');
    this.version(1).stores({
      tasks: 'id, status, priority, category, deadline, updatedAt',
      events: 'id, startTime, endTime, category, completed',
      notes: 'id, folder, favorite, updatedAt, *tags',
      tags: 'id, &name',
      chatSessions: 'id, updatedAt',
      chatMessages: 'id, sessionId, createdAt',
      preferences: 'id',
      reminders: 'id, targetType, targetId, triggerAt, notified, dismissed',
    });
  }
}

export const db = new DaylightDexieDB();
