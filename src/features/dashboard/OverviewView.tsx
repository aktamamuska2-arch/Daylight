import React, { useEffect, useState } from 'react';
import { format, isSameDay, parseISO } from 'date-fns';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';
import { formatTimeRange, getTimeGreeting } from '../../utils/dates';
import { SkeletonRows } from '../../components/ui/SkeletonRows';

export const OverviewView: React.FC = () => {
  const loading = useDaylightStore((s) => s.loading);
  const windowMode = useDaylightStore((s) => s.windowMode);
  const preferences = useDaylightStore((s) => s.preferences);
  const tasks = useDaylightStore((s) => s.tasks);
  const events = useDaylightStore((s) => s.events);
  const notes = useDaylightStore((s) => s.notes);
  const setActiveModule = useDaylightStore((s) => s.setActiveModule);
  const setActiveNoteId = useDaylightStore((s) => s.setActiveNoteId);
  const createTask = useDaylightStore((s) => s.createTask);
  const toggleTaskComplete = useDaylightStore((s) => s.toggleTaskComplete);
  const toggleEventComplete = useDaylightStore((s) => s.toggleEventComplete);
  const createNote = useDaylightStore((s) => s.createNote);
  const pushToast = useDaylightStore((s) => s.pushToast);

  const [now, setNow] = useState(() => new Date());
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickNoteTitle, setQuickNoteTitle] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="p-5 space-y-4">
        <SkeletonRows count={5} />
      </div>
    );
  }

  const isCompact = windowMode === 'compact';
  const greeting = getTimeGreeting(now, preferences.userName);

  const todayEvents = events.filter((e) => {
    try {
      return isSameDay(parseISO(e.startTime), now);
    } catch {
      return false;
    }
  });

  const upcomingEvents = events
    .filter((e) => !e.completed && new Date(e.endTime).getTime() >= now.getTime())
    .slice(0, 4);

  const pendingTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const completionRate =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  const recentNotes = notes.slice(0, 3);

  const handleQuickTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTaskTitle.trim();
    if (!title) return;
    await createTask({
      title,
      description: '',
      priority: 'medium',
      status: 'pending',
      category: 'General',
      deadline: null,
      subtasks: [],
    });
    setQuickTaskTitle('');
    pushToast({ title: 'Task added', description: title, variant: 'success' });
  };

  const handleQuickNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickNoteTitle.trim();
    if (!title) return;
    const created = await createNote({ title, content: '', folder: 'Inbox', tags: [] });
    setQuickNoteTitle('');
    setActiveNoteId(created.id);
    pushToast({ title: 'Quick note saved', description: title, variant: 'success' });
  };

  return (
    <div className={isCompact ? 'p-4 space-y-4' : 'p-6 space-y-6'}>
      {/* Hero Greeting & Date/Time */}
      <section
        className={`flex flex-col justify-between gap-3 pb-4 border-b border-[var(--dl-border)] ${
          isCompact ? 'items-start' : 'sm:flex-row sm:items-end'
        }`}
      >
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-mono tabular-nums text-[var(--dl-accent-secondary)] whitespace-nowrap">
            {format(now, 'EEEE, MMMM d, yyyy · HH:mm')}
          </p>
          <h1
            className={`font-display font-semibold tracking-tight text-[var(--dl-text-main)] ${
              isCompact ? 'text-xl' : 'text-2xl'
            }`}
          >
            {greeting}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('assistant')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Ask AI Assistant</span>
        </button>
      </section>

      {/* Daily Productivity Summary Strip */}
      <section
        aria-label="Daily productivity summary"
        className={`grid gap-3 ${isCompact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}
      >
        <div className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5">
          <p className="text-xs text-[var(--dl-text-secondary)]">Today&apos;s events</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--dl-text-main)]">
            {todayEvents.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5">
          <p className="text-xs text-[var(--dl-text-secondary)]">Pending tasks</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--dl-text-main)]">
            {pendingTasks.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5">
          <p className="text-xs text-[var(--dl-text-secondary)]">Completed tasks</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--dl-success)]">
            {completedTasks.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5">
          <p className="text-xs text-[var(--dl-text-secondary)]">Completion rate</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--dl-accent-primary)]">
            {completionRate}%
          </p>
        </div>
      </section>

      {/* Quick Capture Inputs */}
      <section className={`grid gap-3 ${isCompact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
        <form
          onSubmit={(e) => void handleQuickTaskSubmit(e)}
          className="flex items-center gap-2 rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-2"
        >
          <label htmlFor="quick-task-input" className="sr-only">
            Quick add task
          </label>
          <input
            id="quick-task-input"
            type="text"
            value={quickTaskTitle}
            onChange={(e) => setQuickTaskTitle(e.target.value)}
            placeholder="Quick task..."
            className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickTaskTitle.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-medium bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)] hover:bg-[var(--dl-accent-primary)] hover:text-[#111218] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Task</span>
          </button>
        </form>

        <form
          onSubmit={(e) => void handleQuickNoteSubmit(e)}
          className="flex items-center gap-2 rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-2"
        >
          <label htmlFor="quick-note-input" className="sr-only">
            Quick add note
          </label>
          <input
            id="quick-note-input"
            type="text"
            value={quickNoteTitle}
            onChange={(e) => setQuickNoteTitle(e.target.value)}
            placeholder="Quick note title..."
            className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickNoteTitle.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-medium bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)] hover:bg-[var(--dl-accent-secondary)] hover:text-[#111218] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Note</span>
          </button>
        </form>
      </section>

      {/* Main Content Columns */}
      <div className={`grid gap-5 ${isCompact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
        {/* Today's Schedule & Upcoming Activities */}
        <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--dl-text-main)] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--dl-accent-secondary)]" />
              <span>Today&apos;s Schedule & Upcoming</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('schedule')}
              className="inline-flex items-center gap-1 text-xs text-[var(--dl-text-secondary)] hover:text-[var(--dl-accent-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Schedule</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-[var(--dl-text-secondary)]">
                No upcoming activities scheduled.
              </p>
              <button
                type="button"
                onClick={() => setActiveModule('schedule')}
                className="text-xs font-medium text-[var(--dl-accent-primary)] hover:underline"
              >
                Create an event
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--dl-border)]">
              {upcomingEvents.map((evt) => (
                <li key={evt.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => void toggleEventComplete(evt.id)}
                      aria-label={`Mark event "${evt.title}" as ${
                        evt.completed ? 'incomplete' : 'completed'
                      }`}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        evt.completed
                          ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-[#111218]'
                          : 'border-[var(--dl-border-strong)] hover:border-[var(--dl-accent-primary)]'
                      }`}
                    >
                      {evt.completed ? <Check className="w-3 h-3" /> : null}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          evt.completed
                            ? 'line-through text-[var(--dl-text-secondary)]'
                            : 'text-[var(--dl-text-main)]'
                        }`}
                      >
                        {evt.title}
                      </p>
                      <p className="text-[11px] text-[var(--dl-text-secondary)] font-mono tabular-nums mt-0.5">
                        {format(parseISO(evt.startTime), 'MMM d')} ·{' '}
                        {formatTimeRange(evt.startTime, evt.endTime, evt.allDay)} ·{' '}
                        <span className="capitalize font-sans">{evt.category}</span>
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Pending & Completed Tasks */}
        <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--dl-text-main)] flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-[var(--dl-accent-primary)]" />
              <span>Active Tasks</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveModule('tasks')}
              className="inline-flex items-center gap-1 text-xs text-[var(--dl-text-secondary)] hover:text-[var(--dl-accent-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Manage Tasks</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {pendingTasks.length === 0 && completedTasks.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-[var(--dl-text-secondary)]">
                Your task queue is empty.
              </p>
              <button
                type="button"
                onClick={() => setActiveModule('tasks')}
                className="text-xs font-medium text-[var(--dl-accent-primary)] hover:underline"
              >
                Add first task
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--dl-border)]">
              {[...pendingTasks.slice(0, 4), ...completedTasks.slice(0, 2)].map((task) => {
                const done = task.status === 'completed';
                return (
                  <li key={task.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => void toggleTaskComplete(task.id)}
                        aria-label={`Toggle task "${task.title}"`}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-[#111218]'
                            : 'border-[var(--dl-border-strong)] hover:border-[var(--dl-accent-primary)]'
                        }`}
                      >
                        {done ? <Check className="w-3 h-3" /> : null}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            done
                              ? 'line-through text-[var(--dl-text-secondary)]'
                              : 'text-[var(--dl-text-main)]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-[11px] text-[var(--dl-text-secondary)] mt-0.5">
                          <span
                            className={
                              task.priority === 'high'
                                ? 'text-[var(--dl-danger)]'
                                : task.priority === 'medium'
                                ? 'text-[var(--dl-warning)]'
                                : 'text-[var(--dl-text-secondary)]'
                            }
                          >
                            {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                          </span>
                          {' · '}
                          <span>{task.category}</span>
                          {task.deadline ? (
                            <>
                              {' · '}
                              <span className="font-mono tabular-nums">
                                Due {format(parseISO(task.deadline), 'MMM d')}
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Quick Notes */}
      <section className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--dl-text-main)] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--dl-success)]" />
            <span>Recent Notes</span>
          </h2>
          <button
            type="button"
            onClick={() => setActiveModule('notes')}
            className="inline-flex items-center gap-1 text-xs text-[var(--dl-text-secondary)] hover:text-[var(--dl-accent-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Notes</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {recentNotes.length === 0 ? (
          <p className="text-xs text-[var(--dl-text-secondary)] py-3">
            No notes yet. Use Quick note above or open the Notes workspace.
          </p>
        ) : (
          <div
            className={`grid gap-3 ${
              isCompact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
            }`}
          >
            {recentNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => {
                  setActiveNoteId(note.id);
                  setActiveModule('notes');
                }}
                className="text-left rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] p-3 hover:border-[var(--dl-border-strong)] transition-colors space-y-1.5"
              >
                <p className="text-xs font-semibold text-[var(--dl-text-main)] truncate">
                  {note.title || 'Untitled Note'}
                </p>
                <p className="text-[11px] text-[var(--dl-text-secondary)] line-clamp-2 leading-relaxed">
                  {note.content.replace(/[#*`[\]]/g, '').trim() || 'Empty note'}
                </p>
                <p className="text-[11px] text-[var(--dl-text-secondary)]/80 font-mono tabular-nums pt-0.5">
                  {note.folder} · {format(parseISO(note.updatedAt), 'MMM d, HH:mm')}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
