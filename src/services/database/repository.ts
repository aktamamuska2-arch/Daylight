import {
  AppPreferences,
  CalendarEventRecord,
  ChatMessageRecord,
  ChatSessionRecord,
  DaylightExportBundle,
  NoteRecord,
  ReminderRecord,
  TagRecord,
  TaskRecord,
} from '../../types';
import { db } from './dexieDb';
import { buildSeedData, DEFAULT_PREFERENCES } from './seedData';
import { isTauriRuntime } from '../platform/runtime';
import { TauriSqliteStorageProvider } from './sqliteRepository';

export type ImportMode = 'merge' | 'replace';

export interface DatabaseStorageProvider {
  initialize(): Promise<void>;
  getAllTasks(): Promise<TaskRecord[]>;
  saveTask(task: TaskRecord): Promise<void>;
  deleteTask(id: string): Promise<void>;
  getAllEvents(): Promise<CalendarEventRecord[]>;
  saveEvent(event: CalendarEventRecord): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  getAllNotes(): Promise<NoteRecord[]>;
  saveNote(note: NoteRecord): Promise<void>;
  deleteNote(id: string): Promise<void>;
  getAllTags(): Promise<TagRecord[]>;
  upsertTags(tagNames: string[]): Promise<void>;
  getAllChatSessions(): Promise<ChatSessionRecord[]>;
  saveChatSession(session: ChatSessionRecord): Promise<void>;
  deleteChatSession(id: string): Promise<void>;
  getMessagesBySession(sessionId: string): Promise<ChatMessageRecord[]>;
  saveChatMessage(message: ChatMessageRecord): Promise<void>;
  clearSessionMessages(sessionId: string): Promise<void>;
  getAllReminders(): Promise<ReminderRecord[]>;
  saveReminder(reminder: ReminderRecord): Promise<void>;
  deleteReminder(id: string): Promise<void>;
  getPreferences(): Promise<AppPreferences>;
  savePreferences(prefs: AppPreferences): Promise<void>;
  exportBundle(): Promise<DaylightExportBundle>;
  importBundle(bundle: DaylightExportBundle, mode?: ImportMode): Promise<void>;
  clearSeedData(): Promise<void>;
  resetAllData(): Promise<void>;
}

export class DexieStorageProvider implements DatabaseStorageProvider {
  async initialize(): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.tasks,
        db.events,
        db.notes,
        db.tags,
        db.chatSessions,
        db.chatMessages,
        db.reminders,
        db.preferences,
      ],
      async () => {
        let prefs = await db.preferences.get('user_preferences');
        if (!prefs) {
          prefs = { ...DEFAULT_PREFERENCES, updatedAt: new Date().toISOString() };
          await db.preferences.put(prefs);
        } else {
          const merged: AppPreferences = {
            ...DEFAULT_PREFERENCES,
            ...prefs,
            groqModel:
              prefs.groqModel === 'llama-3.3-70b-versatile'
                ? DEFAULT_PREFERENCES.groqModel
                : prefs.groqModel || DEFAULT_PREFERENCES.groqModel,
            id: 'user_preferences',
          };
          await db.preferences.put(merged);
        }

        const totalRecords =
          (await db.tasks.count()) +
          (await db.events.count()) +
          (await db.notes.count()) +
          (await db.chatSessions.count());

        if (totalRecords === 0 && !prefs.seedDismissed) {
          const seed = buildSeedData();
          await db.tasks.bulkPut(seed.tasks);
          await db.events.bulkPut(seed.events);
          await db.notes.bulkPut(seed.notes);
          await db.tags.bulkPut(seed.tags);
          await db.chatSessions.bulkPut(seed.chatSessions);
          await db.chatMessages.bulkPut(seed.chatMessages);
          await db.reminders.bulkPut(seed.reminders);
        }
      }
    );
  }

  async getAllTasks(): Promise<TaskRecord[]> {
    return db.tasks.orderBy('updatedAt').reverse().toArray();
  }

  async saveTask(task: TaskRecord): Promise<void> {
    await db.tasks.put(task);
  }

  async deleteTask(id: string): Promise<void> {
    await db.transaction('rw', [db.tasks, db.reminders], async () => {
      await db.tasks.delete(id);
      await db.reminders.where('targetId').equals(id).delete();
    });
  }

  async getAllEvents(): Promise<CalendarEventRecord[]> {
    return db.events.orderBy('startTime').toArray();
  }

  async saveEvent(event: CalendarEventRecord): Promise<void> {
    await db.events.put(event);
  }

  async deleteEvent(id: string): Promise<void> {
    await db.transaction('rw', [db.events, db.reminders], async () => {
      await db.events.delete(id);
      await db.reminders.where('targetId').equals(id).delete();
    });
  }

  async getAllNotes(): Promise<NoteRecord[]> {
    return db.notes.orderBy('updatedAt').reverse().toArray();
  }

  async saveNote(note: NoteRecord): Promise<void> {
    await db.transaction('rw', [db.notes, db.tags], async () => {
      await db.notes.put(note);
      await this.upsertTags(note.tags);
    });
  }

  async deleteNote(id: string): Promise<void> {
    await db.notes.delete(id);
  }

  async getAllTags(): Promise<TagRecord[]> {
    return db.tags.toArray();
  }

  async upsertTags(tagNames: string[]): Promise<void> {
    const clean = Array.from(new Set(tagNames.map((t) => t.trim().toLowerCase()).filter(Boolean)));
    if (clean.length === 0) return;

    const now = new Date().toISOString();
    for (const name of clean) {
      const existing = await db.tags.where('name').equals(name).first();
      if (!existing) {
        await db.tags.put({
          id: `tag_${name}_${Date.now().toString(36)}`,
          name,
          color: '#9990FF',
          createdAt: now,
        });
      }
    }
  }

  async getAllChatSessions(): Promise<ChatSessionRecord[]> {
    return db.chatSessions.orderBy('updatedAt').reverse().toArray();
  }

  async saveChatSession(session: ChatSessionRecord): Promise<void> {
    await db.chatSessions.put(session);
  }

  async deleteChatSession(id: string): Promise<void> {
    await db.transaction('rw', [db.chatSessions, db.chatMessages], async () => {
      await db.chatSessions.delete(id);
      await db.chatMessages.where('sessionId').equals(id).delete();
    });
  }

  async getMessagesBySession(sessionId: string): Promise<ChatMessageRecord[]> {
    return db.chatMessages.where('sessionId').equals(sessionId).sortBy('createdAt');
  }

  async saveChatMessage(message: ChatMessageRecord): Promise<void> {
    await db.chatMessages.put(message);
  }

  async clearSessionMessages(sessionId: string): Promise<void> {
    await db.chatMessages.where('sessionId').equals(sessionId).delete();
  }

  async getAllReminders(): Promise<ReminderRecord[]> {
    return db.reminders.orderBy('triggerAt').toArray();
  }

  async saveReminder(reminder: ReminderRecord): Promise<void> {
    await db.reminders.put(reminder);
  }

  async deleteReminder(id: string): Promise<void> {
    await db.reminders.delete(id);
  }

  async getPreferences(): Promise<AppPreferences> {
    const prefs = await db.preferences.get('user_preferences');
    return prefs
      ? { ...DEFAULT_PREFERENCES, ...prefs, id: 'user_preferences' }
      : { ...DEFAULT_PREFERENCES, updatedAt: new Date().toISOString() };
  }

  async savePreferences(prefs: AppPreferences): Promise<void> {
    await db.preferences.put({ ...prefs, id: 'user_preferences', updatedAt: new Date().toISOString() });
  }

  async exportBundle(): Promise<DaylightExportBundle> {
    const [tasks, events, notes, tags, chatSessions, chatMessages, reminders, preferences] =
      await Promise.all([
        db.tasks.toArray(),
        db.events.toArray(),
        db.notes.toArray(),
        db.tags.toArray(),
        db.chatSessions.toArray(),
        db.chatMessages.toArray(),
        db.reminders.toArray(),
        this.getPreferences(),
      ]);

    return {
      app: 'Daylight',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: {
        tasks,
        events,
        notes,
        tags,
        chatSessions,
        chatMessages,
        reminders,
        preferences,
      },
    };
  }

  async importBundle(bundle: DaylightExportBundle, mode: ImportMode = 'merge'): Promise<void> {
    if (!bundle || bundle.app !== 'Daylight' || !bundle.data) {
      throw new Error('Invalid Daylight backup file format.');
    }

    const { tasks, events, notes, tags, chatSessions, chatMessages, reminders, preferences } =
      bundle.data;

    await db.transaction(
      'rw',
      [
        db.tasks,
        db.events,
        db.notes,
        db.tags,
        db.chatSessions,
        db.chatMessages,
        db.reminders,
        db.preferences,
      ],
      async () => {
        if (mode === 'replace') {
          await Promise.all([
            db.tasks.clear(),
            db.events.clear(),
            db.notes.clear(),
            db.tags.clear(),
            db.chatSessions.clear(),
            db.chatMessages.clear(),
            db.reminders.clear(),
          ]);
        }

        if (Array.isArray(tasks) && tasks.length) await db.tasks.bulkPut(tasks);
        if (Array.isArray(events) && events.length) await db.events.bulkPut(events);
        if (Array.isArray(notes) && notes.length) await db.notes.bulkPut(notes);
        if (Array.isArray(tags) && tags.length) await db.tags.bulkPut(tags);
        if (Array.isArray(chatSessions) && chatSessions.length)
          await db.chatSessions.bulkPut(chatSessions);
        if (Array.isArray(chatMessages) && chatMessages.length)
          await db.chatMessages.bulkPut(chatMessages);
        if (Array.isArray(reminders) && reminders.length) await db.reminders.bulkPut(reminders);
        if (mode === 'replace' && preferences) {
          await db.preferences.put({
            ...DEFAULT_PREFERENCES,
            ...preferences,
            id: 'user_preferences',
            updatedAt: new Date().toISOString(),
          });
        }
      }
    );
  }

  async clearSeedData(): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.tasks,
        db.events,
        db.notes,
        db.tags,
        db.chatSessions,
        db.chatMessages,
        db.reminders,
        db.preferences,
      ],
      async () => {
        const isSeed = (id: string) => id.startsWith('seed_');
        const taskIds = (await db.tasks.toArray()).filter((t) => isSeed(t.id)).map((t) => t.id);
        const eventIds = (await db.events.toArray()).filter((e) => isSeed(e.id)).map((e) => e.id);
        const noteIds = (await db.notes.toArray()).filter((n) => isSeed(n.id)).map((n) => n.id);
        const tagIds = (await db.tags.toArray()).filter((t) => isSeed(t.id)).map((t) => t.id);
        const sessionIds = (await db.chatSessions.toArray())
          .filter((s) => isSeed(s.id))
          .map((s) => s.id);
        const messageIds = (await db.chatMessages.toArray())
          .filter((m) => isSeed(m.id))
          .map((m) => m.id);
        const reminderIds = (await db.reminders.toArray())
          .filter((r) => isSeed(r.id))
          .map((r) => r.id);

        await Promise.all([
          db.tasks.bulkDelete(taskIds),
          db.events.bulkDelete(eventIds),
          db.notes.bulkDelete(noteIds),
          db.tags.bulkDelete(tagIds),
          db.chatSessions.bulkDelete(sessionIds),
          db.chatMessages.bulkDelete(messageIds),
          db.reminders.bulkDelete(reminderIds),
        ]);

        const prefs = await this.getPreferences();
        await this.savePreferences({ ...prefs, seedDismissed: true });
      }
    );
  }

  async resetAllData(): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.tasks,
        db.events,
        db.notes,
        db.tags,
        db.chatSessions,
        db.chatMessages,
        db.reminders,
        db.preferences,
      ],
      async () => {
        await Promise.all([
          db.tasks.clear(),
          db.events.clear(),
          db.notes.clear(),
          db.tags.clear(),
          db.chatSessions.clear(),
          db.chatMessages.clear(),
          db.reminders.clear(),
        ]);
        const prefs = await this.getPreferences();
        await this.savePreferences({ ...prefs, seedDismissed: true });
      }
    );
  }
}

export const storageRepository: DatabaseStorageProvider = isTauriRuntime()
  ? new TauriSqliteStorageProvider()
  : new DexieStorageProvider();
