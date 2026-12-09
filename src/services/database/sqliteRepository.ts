import {
  ActionProposalBundle,
  AppPreferences,
  CalendarEventRecord,
  ChatMessageRecord,
  ChatSessionRecord,
  DaylightExportBundle,
  NoteRecord,
  ReminderRecord,
  SubtaskItem,
  TagRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../types';
import { buildSeedData, DEFAULT_PREFERENCES } from './seedData';
import type { DatabaseStorageProvider, ImportMode } from './repository';

interface SqlDatabaseLike {
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
}

export class TauriSqliteStorageProvider implements DatabaseStorageProvider {
  private dbPromise: Promise<SqlDatabaseLike> | null = null;

  private async getDb(): Promise<SqlDatabaseLike> {
    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        const mod = await import('@tauri-apps/plugin-sql');
        const db = await mod.default.load('sqlite:daylight.db');
        await db.execute('PRAGMA foreign_keys = ON');
        return db;
      })();
    }
    return this.dbPromise;
  }

  async initialize(): Promise<void> {
    const db = await this.getDb();
    const prefRows = await db.select<Array<{ data_json: string }>>(
      'SELECT data_json FROM preferences WHERE id = $1',
      ['user_preferences']
    );

    let prefs: AppPreferences;
    if (prefRows.length === 0) {
      prefs = { ...DEFAULT_PREFERENCES, updatedAt: new Date().toISOString() };
      await this.savePreferences(prefs);
    } else {
      prefs = {
        ...DEFAULT_PREFERENCES,
        ...(JSON.parse(prefRows[0].data_json) as Partial<AppPreferences>),
        id: 'user_preferences',
      };
    }

    const [tCount, eCount, nCount, cCount] = await Promise.all([
      db.select<Array<{ cnt: number }>>('SELECT COUNT(*) as cnt FROM tasks'),
      db.select<Array<{ cnt: number }>>('SELECT COUNT(*) as cnt FROM events'),
      db.select<Array<{ cnt: number }>>('SELECT COUNT(*) as cnt FROM notes'),
      db.select<Array<{ cnt: number }>>('SELECT COUNT(*) as cnt FROM chat_sessions'),
    ]);

    const total =
      (tCount[0]?.cnt ?? 0) +
      (eCount[0]?.cnt ?? 0) +
      (nCount[0]?.cnt ?? 0) +
      (cCount[0]?.cnt ?? 0);

    if (total === 0 && !prefs.seedDismissed) {
      const seed = buildSeedData();
      for (const task of seed.tasks) await this.saveTask(task);
      for (const evt of seed.events) await this.saveEvent(evt);
      for (const note of seed.notes) await this.saveNote(note);
      for (const s of seed.chatSessions) await this.saveChatSession(s);
      for (const m of seed.chatMessages) await this.saveChatMessage(m);
      for (const r of seed.reminders) await this.saveReminder(r);
    }
  }

  async getAllTasks(): Promise<TaskRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        id: string;
        title: string;
        description: string;
        priority: TaskPriority;
        status: TaskStatus;
        category: string;
        deadline: string | null;
        subtasks_json: string;
        created_at: string;
        updated_at: string;
      }>
    >('SELECT * FROM tasks ORDER BY updated_at DESC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      priority: r.priority,
      status: r.status,
      category: r.category,
      deadline: r.deadline,
      subtasks: JSON.parse(r.subtasks_json || '[]') as SubtaskItem[],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async saveTask(task: TaskRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO tasks (id, title, description, priority, status, category, deadline, subtasks_json, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         priority = excluded.priority,
         status = excluded.status,
         category = excluded.category,
         deadline = excluded.deadline,
         subtasks_json = excluded.subtasks_json,
         updated_at = excluded.updated_at`,
      [
        task.id,
        task.title,
        task.description,
        task.priority,
        task.status,
        task.category,
        task.deadline,
        JSON.stringify(task.subtasks),
        task.createdAt,
        task.updatedAt,
      ]
    );
  }

  async deleteTask(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM reminders WHERE target_id = $1', [id]);
    await db.execute('DELETE FROM tasks WHERE id = $1', [id]);
  }

  async getAllEvents(): Promise<CalendarEventRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        id: string;
        title: string;
        description: string;
        start_time: string;
        end_time: string;
        all_day: number;
        category: CalendarEventRecord['category'];
        reminder_minutes_before: number | null;
        completed: number;
        created_at: string;
        updated_at: string;
      }>
    >('SELECT * FROM events ORDER BY start_time ASC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      startTime: r.start_time,
      endTime: r.end_time,
      allDay: Boolean(r.all_day),
      category: r.category,
      reminderMinutesBefore: r.reminder_minutes_before,
      completed: Boolean(r.completed),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async saveEvent(event: CalendarEventRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO events (id, title, description, start_time, end_time, all_day, category, reminder_minutes_before, completed, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         start_time = excluded.start_time,
         end_time = excluded.end_time,
         all_day = excluded.all_day,
         category = excluded.category,
         reminder_minutes_before = excluded.reminder_minutes_before,
         completed = excluded.completed,
         updated_at = excluded.updated_at`,
      [
        event.id,
        event.title,
        event.description,
        event.startTime,
        event.endTime,
        event.allDay ? 1 : 0,
        event.category,
        event.reminderMinutesBefore,
        event.completed ? 1 : 0,
        event.createdAt,
        event.updatedAt,
      ]
    );
  }

  async deleteEvent(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM reminders WHERE target_id = $1', [id]);
    await db.execute('DELETE FROM events WHERE id = $1', [id]);
  }

  async getAllNotes(): Promise<NoteRecord[]> {
    const db = await this.getDb();
    const notesRows = await db.select<
      Array<{
        id: string;
        title: string;
        content: string;
        folder: string;
        favorite: number;
        created_at: string;
        updated_at: string;
      }>
    >('SELECT * FROM notes ORDER BY updated_at DESC');

    const tagJoins = await db.select<Array<{ note_id: string; name: string }>>(
      `SELECT nt.note_id, t.name
       FROM note_tags nt
       INNER JOIN tags t ON t.id = nt.tag_id`
    );

    const tagMap = new Map<string, string[]>();
    for (const row of tagJoins) {
      const existing = tagMap.get(row.note_id) ?? [];
      existing.push(row.name);
      tagMap.set(row.note_id, existing);
    }

    return notesRows.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      folder: r.folder,
      tags: tagMap.get(r.id) ?? [],
      favorite: Boolean(r.favorite),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async saveNote(note: NoteRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO notes (id, title, content, folder, favorite, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         content = excluded.content,
         folder = excluded.folder,
         favorite = excluded.favorite,
         updated_at = excluded.updated_at`,
      [
        note.id,
        note.title,
        note.content,
        note.folder,
        note.favorite ? 1 : 0,
        note.createdAt,
        note.updatedAt,
      ]
    );

    const cleanTags = Array.from(
      new Set(note.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    await this.upsertTags(cleanTags);
    await db.execute('DELETE FROM note_tags WHERE note_id = $1', [note.id]);

    for (const name of cleanTags) {
      const found = await db.select<Array<{ id: string }>>(
        'SELECT id FROM tags WHERE name = $1',
        [name]
      );
      if (found[0]) {
        await db.execute(
          'INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES ($1, $2)',
          [note.id, found[0].id]
        );
      }
    }
  }

  async deleteNote(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM notes WHERE id = $1', [id]);
  }

  async getAllTags(): Promise<TagRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{ id: string; name: string; color: string; created_at: string }>
    >('SELECT * FROM tags ORDER BY name ASC');
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      createdAt: r.created_at,
    }));
  }

  async upsertTags(tagNames: string[]): Promise<void> {
    const db = await this.getDb();
    const clean = Array.from(
      new Set(tagNames.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    const now = new Date().toISOString();
    for (const name of clean) {
      await db.execute(
        `INSERT OR IGNORE INTO tags (id, name, color, created_at) VALUES ($1, $2, $3, $4)`,
        [`tag_${name}_${Date.now().toString(36)}`, name, '#9990FF', now]
      );
    }
  }

  async getAllChatSessions(): Promise<ChatSessionRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        id: string;
        title: string;
        model: string;
        created_at: string;
        updated_at: string;
      }>
    >('SELECT * FROM chat_sessions ORDER BY updated_at DESC');
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      model: r.model,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async saveChatSession(session: ChatSessionRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO chat_sessions (id, title, model, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         model = excluded.model,
         updated_at = excluded.updated_at`,
      [session.id, session.title, session.model, session.createdAt, session.updatedAt]
    );
  }

  async deleteChatSession(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM chat_sessions WHERE id = $1', [id]);
  }

  async getMessagesBySession(sessionId: string): Promise<ChatMessageRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        id: string;
        session_id: string;
        role: ChatMessageRecord['role'];
        content: string;
        proposal_json: string | null;
        error: string | null;
        created_at: string;
      }>
    >(
      'SELECT * FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC',
      [sessionId]
    );

    return rows.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      role: r.role,
      content: r.content,
      proposal: r.proposal_json
        ? (JSON.parse(r.proposal_json) as ActionProposalBundle)
        : null,
      error: r.error,
      createdAt: r.created_at,
    }));
  }

  async saveChatMessage(message: ChatMessageRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO chat_messages (id, session_id, role, content, proposal_json, error, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT(id) DO UPDATE SET
         content = excluded.content,
         proposal_json = excluded.proposal_json,
         error = excluded.error`,
      [
        message.id,
        message.sessionId,
        message.role,
        message.content,
        message.proposal ? JSON.stringify(message.proposal) : null,
        message.error ?? null,
        message.createdAt,
      ]
    );
  }

  async clearSessionMessages(sessionId: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM chat_messages WHERE session_id = $1', [sessionId]);
  }

  async getAllReminders(): Promise<ReminderRecord[]> {
    const db = await this.getDb();
    const rows = await db.select<
      Array<{
        id: string;
        target_type: ReminderRecord['targetType'];
        target_id: string | null;
        title: string;
        message: string;
        trigger_at: string;
        notified: number;
        dismissed: number;
        created_at: string;
      }>
    >('SELECT * FROM reminders ORDER BY trigger_at ASC');

    return rows.map((r) => ({
      id: r.id,
      targetType: r.target_type,
      targetId: r.target_id,
      title: r.title,
      message: r.message,
      triggerAt: r.trigger_at,
      notified: Boolean(r.notified),
      dismissed: Boolean(r.dismissed),
      createdAt: r.created_at,
    }));
  }

  async saveReminder(reminder: ReminderRecord): Promise<void> {
    const db = await this.getDb();
    await db.execute(
      `INSERT INTO reminders (id, target_type, target_id, title, message, trigger_at, notified, dismissed, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         message = excluded.message,
         trigger_at = excluded.trigger_at,
         notified = excluded.notified,
         dismissed = excluded.dismissed`,
      [
        reminder.id,
        reminder.targetType,
        reminder.targetId,
        reminder.title,
        reminder.message,
        reminder.triggerAt,
        reminder.notified ? 1 : 0,
        reminder.dismissed ? 1 : 0,
        reminder.createdAt,
      ]
    );
  }

  async deleteReminder(id: string): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM reminders WHERE id = $1', [id]);
  }

  async getPreferences(): Promise<AppPreferences> {
    const db = await this.getDb();
    const rows = await db.select<Array<{ data_json: string }>>(
      'SELECT data_json FROM preferences WHERE id = $1',
      ['user_preferences']
    );
    if (rows.length === 0) {
      return { ...DEFAULT_PREFERENCES, updatedAt: new Date().toISOString() };
    }
    return {
      ...DEFAULT_PREFERENCES,
      ...(JSON.parse(rows[0].data_json) as Partial<AppPreferences>),
      id: 'user_preferences',
    };
  }

  async savePreferences(prefs: AppPreferences): Promise<void> {
    const db = await this.getDb();
    const updatedAt = new Date().toISOString();
    const normalized: AppPreferences = {
      ...prefs,
      id: 'user_preferences',
      updatedAt,
    };
    await db.execute(
      `INSERT INTO preferences (id, data_json, updated_at)
       VALUES ($1, $2, $3)
       ON CONFLICT(id) DO UPDATE SET
         data_json = excluded.data_json,
         updated_at = excluded.updated_at`,
      ['user_preferences', JSON.stringify(normalized), updatedAt]
    );
  }

  async exportBundle(): Promise<DaylightExportBundle> {
    const [tasks, events, notes, tags, chatSessions, reminders, preferences] =
      await Promise.all([
        this.getAllTasks(),
        this.getAllEvents(),
        this.getAllNotes(),
        this.getAllTags(),
        this.getAllChatSessions(),
        this.getAllReminders(),
        this.getPreferences(),
      ]);

    const chatMessages: ChatMessageRecord[] = [];
    for (const session of chatSessions) {
      const msgs = await this.getMessagesBySession(session.id);
      chatMessages.push(...msgs);
    }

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

    const db = await this.getDb();
    if (mode === 'replace') {
      await db.execute('DELETE FROM reminders');
      await db.execute('DELETE FROM chat_messages');
      await db.execute('DELETE FROM chat_sessions');
      await db.execute('DELETE FROM note_tags');
      await db.execute('DELETE FROM notes');
      await db.execute('DELETE FROM tags');
      await db.execute('DELETE FROM events');
      await db.execute('DELETE FROM tasks');
    }

    const { tasks, events, notes, chatSessions, chatMessages, reminders, preferences } =
      bundle.data;

    if (Array.isArray(tasks)) {
      for (const t of tasks) await this.saveTask(t);
    }
    if (Array.isArray(events)) {
      for (const e of events) await this.saveEvent(e);
    }
    if (Array.isArray(notes)) {
      for (const n of notes) await this.saveNote(n);
    }
    if (Array.isArray(chatSessions)) {
      for (const s of chatSessions) await this.saveChatSession(s);
    }
    if (Array.isArray(chatMessages)) {
      for (const m of chatMessages) await this.saveChatMessage(m);
    }
    if (Array.isArray(reminders)) {
      for (const r of reminders) await this.saveReminder(r);
    }
    if (mode === 'replace' && preferences) {
      await this.savePreferences({
        ...DEFAULT_PREFERENCES,
        ...preferences,
        id: 'user_preferences',
      });
    }
  }

  async clearSeedData(): Promise<void> {
    const db = await this.getDb();
    await db.execute("DELETE FROM reminders WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM chat_messages WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM chat_sessions WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM notes WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM tags WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM events WHERE id LIKE 'seed_%'");
    await db.execute("DELETE FROM tasks WHERE id LIKE 'seed_%'");
    const prefs = await this.getPreferences();
    await this.savePreferences({ ...prefs, seedDismissed: true });
  }

  async resetAllData(): Promise<void> {
    const db = await this.getDb();
    await db.execute('DELETE FROM reminders');
    await db.execute('DELETE FROM chat_messages');
    await db.execute('DELETE FROM chat_sessions');
    await db.execute('DELETE FROM note_tags');
    await db.execute('DELETE FROM notes');
    await db.execute('DELETE FROM tags');
    await db.execute('DELETE FROM events');
    await db.execute('DELETE FROM tasks');
    const prefs = await this.getPreferences();
    await this.savePreferences({ ...prefs, seedDismissed: true });
  }
}
