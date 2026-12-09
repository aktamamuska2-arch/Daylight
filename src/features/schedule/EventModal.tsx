import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { addHours, format, setHours, setMinutes } from 'date-fns';
import { CalendarEventRecord, EventCategory } from '../../types';
import {
  toLocalDateInputValue,
  toLocalDateTimeInputValue,
  validateEventTimeRange,
} from '../../utils/dates';

interface EventModalProps {
  open: boolean;
  initialEvent: CalendarEventRecord | null;
  defaultDate: Date;
  defaultReminderMinutes: number;
  onSave: (
    payload: Omit<CalendarEventRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onClose: () => void;
}

const CATEGORIES: EventCategory[] = [
  'focus',
  'meeting',
  'study',
  'personal',
  'break',
  'deadline',
];

export const EventModal: React.FC<EventModalProps> = ({
  open,
  initialEvent,
  defaultDate,
  defaultReminderMinutes,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startValue, setStartValue] = useState('');
  const [endValue, setEndValue] = useState('');
  const [category, setCategory] = useState<EventCategory>('focus');
  const [reminderMinutes, setReminderMinutes] = useState<string>('15');
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialEvent) {
      setTitle(initialEvent.title);
      setDescription(initialEvent.description);
      setAllDay(initialEvent.allDay);
      setStartValue(
        initialEvent.allDay
          ? toLocalDateInputValue(initialEvent.startTime)
          : toLocalDateTimeInputValue(initialEvent.startTime)
      );
      setEndValue(
        initialEvent.allDay
          ? toLocalDateInputValue(initialEvent.endTime)
          : toLocalDateTimeInputValue(initialEvent.endTime)
      );
      setCategory(initialEvent.category);
      setReminderMinutes(
        initialEvent.reminderMinutesBefore === null
          ? 'none'
          : String(initialEvent.reminderMinutesBefore)
      );
      setCompleted(initialEvent.completed);
    } else {
      const startDefault = setMinutes(setHours(defaultDate, 9), 0);
      const endDefault = addHours(startDefault, 1);
      setTitle('');
      setDescription('');
      setAllDay(false);
      setStartValue(format(startDefault, "yyyy-MM-dd'T'HH:mm"));
      setEndValue(format(endDefault, "yyyy-MM-dd'T'HH:mm"));
      setCategory('focus');
      setReminderMinutes(String(defaultReminderMinutes));
      setCompleted(false);
    }
  }, [open, initialEvent, defaultDate, defaultReminderMinutes]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleToggleAllDay = (checked: boolean) => {
    setAllDay(checked);
    setError(null);
    if (checked) {
      setStartValue((prev) => prev.slice(0, 10) || format(defaultDate, 'yyyy-MM-dd'));
      setEndValue((prev) => prev.slice(0, 10) || format(defaultDate, 'yyyy-MM-dd'));
    } else {
      setStartValue((prev) => `${prev.slice(0, 10) || format(defaultDate, 'yyyy-MM-dd')}T09:00`);
      setEndValue((prev) => `${prev.slice(0, 10) || format(defaultDate, 'yyyy-MM-dd')}T10:00`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Event title is required.');
      return;
    }

    const startIso = allDay ? `${startValue}T00:00:00` : startValue;
    const endIso = allDay ? `${endValue}T23:59:59` : endValue;

    const validation = validateEventTimeRange(startIso, endIso, allDay);
    if (!validation.valid) {
      setError(validation.error ?? 'Invalid event date range.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          title: cleanTitle,
          description: description.trim(),
          startTime: new Date(startIso).toISOString(),
          endTime: new Date(endIso).toISOString(),
          allDay,
          category,
          reminderMinutesBefore: reminderMinutes === 'none' ? null : Number(reminderMinutes),
          completed,
        },
        initialEvent?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md rounded-[14px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-card)] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--dl-border)] flex items-center justify-between">
          <h2 id="event-modal-title" className="text-sm font-semibold text-[var(--dl-text-main)]">
            {initialEvent ? 'Edit Schedule Event' : 'New Schedule Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event dialog"
            className="p-1 rounded text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--dl-danger)]/40 bg-[var(--dl-danger)]/10 px-3 py-2 text-xs text-[var(--dl-danger)]"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="event-title-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Title
            </label>
            <input
              id="event-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Deep Work Sprint"
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              autoFocus
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => handleToggleAllDay(e.target.checked)}
                className="rounded border-[var(--dl-border-strong)] accent-[var(--dl-accent-primary)]"
              />
              <span>All-day event</span>
            </label>

            {initialEvent ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--dl-text-main)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={completed}
                  onChange={(e) => setCompleted(e.target.checked)}
                  className="rounded border-[var(--dl-border-strong)] accent-[var(--dl-success)]"
                />
                <span>Completed</span>
              </label>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="event-start-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Start
              </label>
              <input
                id="event-start-input"
                type={allDay ? 'date' : 'datetime-local'}
                value={startValue}
                onChange={(e) => {
                  setStartValue(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs font-mono text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="event-end-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                End
              </label>
              <input
                id="event-end-input"
                type={allDay ? 'date' : 'datetime-local'}
                value={endValue}
                onChange={(e) => {
                  setEndValue(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs font-mono text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="event-category-select" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Category
              </label>
              <select
                id="event-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] capitalize focus:outline-none focus:border-[var(--dl-accent-primary)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="event-reminder-select" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
                Reminder
              </label>
              <select
                id="event-reminder-select"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)]"
              >
                <option value="none">No reminder</option>
                <option value="0">At start time</option>
                <option value="5">5 minutes before</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="event-desc-input" className="block text-xs font-medium text-[var(--dl-text-secondary)]">
              Description
            </label>
            <textarea
              id="event-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional notes, agenda, or context..."
              className="w-full rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-3 py-2 text-xs text-[var(--dl-text-main)] focus:outline-none focus:border-[var(--dl-accent-primary)] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[10px] text-xs font-medium border border-[var(--dl-border)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {submitting ? 'Saving...' : initialEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
