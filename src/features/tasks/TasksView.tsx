import React, { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  Check,
  CheckSquare,
  Edit3,
  Kanban,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';
import { TaskPriority, TaskRecord, TaskStatus } from '../../types';
import { TaskModal } from './TaskModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export const TasksView: React.FC = () => {
  const windowMode = useDaylightStore((s) => s.windowMode);
  const tasks = useDaylightStore((s) => s.tasks);
  const createTask = useDaylightStore((s) => s.createTask);
  const updateTask = useDaylightStore((s) => s.updateTask);
  const toggleTaskComplete = useDaylightStore((s) => s.toggleTaskComplete);
  const setTaskStatus = useDaylightStore((s) => s.setTaskStatus);
  const deleteTask = useDaylightStore((s) => s.deleteTask);
  const pushToast = useDaylightStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskRecord | null>(null);

  const isCompact = windowMode === 'compact';

  const categories = useMemo(() => {
    return Array.from(new Set(tasks.map((t) => t.category).filter(Boolean))).sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && task.category !== categoryFilter) return false;
      if (
        q &&
        !task.title.toLowerCase().includes(q) &&
        !task.description.toLowerCase().includes(q) &&
        !task.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter, categoryFilter]);

  const handleSaveTask = async (
    payload: Omit<TaskRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const existing = tasks.find((t) => t.id === existingId);
      if (existing) {
        await updateTask({ ...existing, ...payload });
        pushToast({ title: 'Task updated', description: payload.title, variant: 'success' });
      }
    } else {
      await createTask(payload);
      pushToast({ title: 'Task created', description: payload.title, variant: 'success' });
    }
  };

  const handleToggleSubtask = async (task: TaskRecord, subtaskId: string) => {
    const updatedSubtasks = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    await updateTask({ ...task, subtasks: updatedSubtasks });
  };

  const priorityColorClass = (priority: TaskPriority) => {
    if (priority === 'high') return 'text-[var(--dl-danger)]';
    if (priority === 'medium') return 'text-[var(--dl-warning)]';
    return 'text-[var(--dl-text-secondary)]';
  };

  return (
    <div className={isCompact ? 'p-4 space-y-4' : 'p-6 space-y-5'}>
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--dl-border)]">
        <div>
          <h1 className="text-base font-display font-semibold text-[var(--dl-text-main)]">
            Tasks
          </h1>
          <p className="text-xs text-[var(--dl-text-secondary)] tabular-nums">
            {filteredTasks.length} shown · {tasks.filter((t) => t.status !== 'completed').length} open
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Task display mode"
            className="flex items-center rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                  : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'board'}
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'board'
                  ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                  : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-[var(--dl-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="tasks-search-input" className="sr-only">
            Search tasks
          </label>
          <input
            id="tasks-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks by title or category..."
            className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] pl-8 pr-3 py-2 text-xs text-[var(--dl-text-main)] placeholder:text-[var(--dl-text-secondary)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
          className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2.5 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
          className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2.5 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
        >
          <option value="all">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>

        {categories.length > 0 ? (
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-2.5 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-8 text-center space-y-3">
          <CheckSquare className="w-7 h-7 text-[var(--dl-text-secondary)] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-[var(--dl-text-main)]">
              {tasks.length === 0 ? 'No tasks created yet' : 'No matching tasks'}
            </p>
            <p className="text-xs text-[var(--dl-text-secondary)]">
              {tasks.length === 0
                ? 'Create your first task with priorities, deadlines, and subtasks.'
                : 'Adjust your search query or filters.'}
            </p>
          </div>
          {tasks.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Task</span>
            </button>
          ) : null}
        </div>
      ) : viewMode === 'list' ? (
        /* List View */
        <ul className="space-y-2.5">
          {filteredTasks.map((task) => {
            const done = task.status === 'completed';
            const completedSubCount = task.subtasks.filter((s) => s.completed).length;

            return (
              <li
                key={task.id}
                className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => void toggleTaskComplete(task.id)}
                      aria-label={`Mark task "${task.title}" as ${
                        done ? 'pending' : 'completed'
                      }`}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        done
                          ? 'bg-[var(--dl-success)] border-[var(--dl-success)] text-[#111218]'
                          : 'border-[var(--dl-border-strong)] hover:border-[var(--dl-accent-primary)]'
                      }`}
                    >
                      {done ? <Check className="w-3 h-3" /> : null}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-sm font-medium ${
                          done
                            ? 'line-through text-[var(--dl-text-secondary)]'
                            : 'text-[var(--dl-text-main)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-[var(--dl-text-secondary)] flex flex-wrap items-center gap-1.5">
                        <span className={priorityColorClass(task.priority)}>
                          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{STATUS_LABELS[task.status]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        {task.deadline ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Due {format(parseISO(task.deadline), 'MMM d, HH:mm')}
                            </span>
                          </>
                        ) : null}
                        {task.subtasks.length > 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {completedSubCount}/{task.subtasks.length} subtasks
                            </span>
                          </>
                        ) : null}
                      </p>
                      {task.description ? (
                        <p className="text-xs text-[var(--dl-text-secondary)]/90 leading-relaxed">
                          {task.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      aria-label={`Change status for "${task.title}"`}
                      value={task.status}
                      onChange={(e) => void setTaskStatus(task.id, e.target.value as TaskStatus)}
                      className="hidden sm:block rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2 py-1 text-[11px] text-[var(--dl-text-main)] focus:outline-none"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit task "${task.title}"`}
                      className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(task)}
                      aria-label={`Delete task "${task.title}"`}
                      className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {task.subtasks.length > 0 ? (
                  <ul className="pl-7 space-y-1 pt-1 border-t border-[var(--dl-border)]/70">
                    {task.subtasks.map((sub) => (
                      <li key={sub.id}>
                        <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sub.completed}
                            onChange={() => void handleToggleSubtask(task, sub.id)}
                            className="accent-[var(--dl-success)]"
                          />
                          <span
                            className={
                              sub.completed
                                ? 'line-through text-[var(--dl-text-secondary)]/70'
                                : 'text-[var(--dl-text-main)]/90'
                            }
                          >
                            {sub.title}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        /* Board View */
        <div
          className={`grid gap-3 ${
            isCompact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
          }`}
        >
          {(['pending', 'in_progress', 'completed'] as TaskStatus[]).map((colStatus) => {
            const colTasks = filteredTasks.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)]/70 p-3 flex flex-col gap-2.5 min-h-[220px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--dl-border)]">
                  <span className="text-xs font-semibold text-[var(--dl-text-main)]">
                    {STATUS_LABELS[colStatus]}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[var(--dl-text-secondary)]">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-[var(--dl-text-secondary)]/70 py-4 text-center">
                    No tasks
                  </p>
                ) : (
                  <div className="space-y-2">
                    {colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] p-2.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTask(task);
                              setModalOpen(true);
                            }}
                            className="text-left text-xs font-medium text-[var(--dl-text-main)] hover:text-[var(--dl-accent-primary)] transition-colors"
                          >
                            {task.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(task)}
                            aria-label={`Delete task "${task.title}"`}
                            className="text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] p-0.5 shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <p className="text-[11px] text-[var(--dl-text-secondary)]">
                          <span className={priorityColorClass(task.priority)}>
                            {task.priority}
                          </span>
                          {' · '}
                          {task.category}
                        </p>

                        <div className="flex items-center gap-1 pt-1">
                          {(['pending', 'in_progress', 'completed'] as TaskStatus[])
                            .filter((s) => s !== task.status)
                            .map((nextStatus) => (
                              <button
                                key={nextStatus}
                                type="button"
                                onClick={() => void setTaskStatus(task.id, nextStatus)}
                                className="px-2 py-1 rounded-[6px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] text-[10px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:border-[var(--dl-border-strong)] transition-colors whitespace-nowrap"
                              >
                                Move to {STATUS_LABELS[nextStatus]}
                              </button>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <TaskModal
        open={modalOpen}
        initialTask={editingTask}
        onSave={handleSaveTask}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete task?"
        description={
          deleteTarget ? `Permanently delete "${deleteTarget.title}" from your local tasks.` : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteTask(deleteTarget.id);
            pushToast({ title: 'Task deleted', description: deleteTarget.title, variant: 'info' });
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
