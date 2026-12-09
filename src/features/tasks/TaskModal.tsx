import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { SubtaskItem, TaskPriority, TaskRecord, TaskStatus } from '../../types';
import { createId } from '../../utils/id';
import { toLocalDateTimeInputValue } from '../../utils/dates';

interface TaskModalProps {
  open: boolean;
  initialTask: TaskRecord | null;
  onSave: (
    payload: Omit<TaskRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onClose: () => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  initialTask,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [category, setCategory] = useState('General');
  const [deadline, setDeadline] = useState('');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description);
      setPriority(initialTask.priority);
      setStatus(initialTask.status);
      setCategory(initialTask.category);
      setDeadline(initialTask.deadline ? toLocalDateTimeInputValue(initialTask.deadline) : '');
      setSubtasks(initialTask.subtasks);
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setStatus('pending');
      setCategory('General');
      setDeadline('');
      setSubtasks([]);
    }
    setNewSubtask('');
  }, [open, initialTask]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAddSubtask = () => {
    const clean = newSubtask.trim();
    if (!clean) return;
    setSubtasks((prev) => [...prev, { id: createId('sub'), title: clean, completed: false }]);
    setNewSubtask('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Task title is required.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          title: cleanTitle,
          description: description.trim(),
          priority,
          status,
          category: category.trim() || 'General',
          deadline: deadline ? new Date(deadline).toISOString() : null,
          subtasks,
        },
        initialTask?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md rounded-[14px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-card)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-[var(--dl-border)] flex items-center justify-between shrink-0">
          <h2 id="task-modal-title" className="text-sm font-semibold text-[var(--dl-text-main)]">
            {initialTask ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task dialog"
            className="p-1 rounded text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 overflow-y-auto">
          {error ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--dl-danger)]/40 bg-[var(--dl-danger)]/10 px-3 py-2 text-xs text-[var(--dl-danger)]"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="task-title-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Title
            </label>
            <input
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Review quarterly sprint tasks"
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="task-priority-select" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Priority
              </label>
              <select
                id="task-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-status-select" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Status
              </label>
              <select
                id="task-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="task-category-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Category
              </label>
              <input
                id="task-category-input"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Engineering, Study..."
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-deadline-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Deadline (optional)
              </label>
              <input
                id="task-deadline-input"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs font-mono text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="task-desc-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Description
            </label>
            <textarea
              id="task-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional details..."
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)] resize-none"
            />
          </div>

          {/* Subtasks */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Subtasks ({subtasks.length})
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Add a subtask..."
                aria-label="New subtask title"
                className="flex-1 min-w-0 rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-1.5 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                aria-label="Add subtask"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-elevated)] text-xs text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {subtasks.length > 0 ? (
              <ul className="space-y-1.5 max-h-32 overflow-y-auto">
                {subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2.5 py-1.5"
                  >
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer text-xs text-[var(--dl-text-main)]">
                      <input
                        type="checkbox"
                        checked={sub.completed}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((s) =>
                              s.id === sub.id ? { ...s, completed: !s.completed } : s
                            )
                          )
                        }
                        className="accent-[var(--dl-success)]"
                      />
                      <span className={sub.completed ? 'line-through text-[var(--dl-text-secondary)] truncate' : 'truncate'}>
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) => prev.filter((s) => s.id !== sub.id))
                      }
                      aria-label={`Remove subtask ${sub.title}`}
                      className="text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] p-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[10px] text-xs font-medium border border-[var(--dl-border)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
