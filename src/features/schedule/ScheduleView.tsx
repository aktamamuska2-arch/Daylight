import React, { useMemo, useState } from 'react';
import {
  addDays,
  addWeeks,
  format,
  isSameDay,
  parseISO,
  subDays,
  subWeeks,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';
import { CalendarEventRecord, EventCategory } from '../../types';
import {
  formatTimeRange,
  getDurationLabel,
  getWeekDays,
  isEventOnDay,
} from '../../utils/dates';
import { EventModal } from './EventModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const CATEGORY_TEXT_CLASS: Record<EventCategory, string> = {
  focus: 'text-[var(--dl-accent-primary)]',
  meeting: 'text-[var(--dl-accent-secondary)]',
  study: 'text-[var(--dl-success)]',
  personal: 'text-[var(--dl-text-main)]',
  break: 'text-[var(--dl-warning)]',
  deadline: 'text-[var(--dl-danger)]',
};

export const ScheduleView: React.FC = () => {
  const windowMode = useDaylightStore((s) => s.windowMode);
  const events = useDaylightStore((s) => s.events);
  const preferences = useDaylightStore((s) => s.preferences);
  const createEvent = useDaylightStore((s) => s.createEvent);
  const updateEvent = useDaylightStore((s) => s.updateEvent);
  const toggleEventComplete = useDaylightStore((s) => s.toggleEventComplete);
  const deleteEvent = useDaylightStore((s) => s.deleteEvent);
  const pushToast = useDaylightStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEventRecord | null>(null);

  const isCompact = windowMode === 'compact';

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => isEventOnDay(e.startTime, e.endTime, selectedDate))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [events, selectedDate]
  );

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  const handleSaveEvent = async (
    payload: Omit<CalendarEventRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const existing = events.find((e) => e.id === existingId);
      if (existing) {
        await updateEvent({ ...existing, ...payload });
        pushToast({ title: 'Event updated', description: payload.title, variant: 'success' });
      }
    } else {
      await createEvent(payload);
      pushToast({ title: 'Event created', description: payload.title, variant: 'success' });
    }
  };

  const handleStepDate = (direction: -1 | 1) => {
    setSelectedDate((prev) =>
      viewMode === 'daily'
        ? direction === 1
          ? addDays(prev, 1)
          : subDays(prev, 1)
        : direction === 1
        ? addWeeks(prev, 1)
        : subWeeks(prev, 1)
    );
  };

  const hours = Array.from({ length: 16 }, (_, idx) => idx + 6); // 06:00 - 21:00

  return (
    <div className={isCompact ? 'p-4 space-y-4' : 'p-6 space-y-5'}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--dl-border)]">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-0.5">
            <button
              type="button"
              onClick={() => handleStepDate(-1)}
              aria-label={viewMode === 'daily' ? 'Previous day' : 'Previous week'}
              className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(new Date())}
              className="px-2.5 py-1 text-xs font-medium text-[var(--dl-text-main)] hover:text-[var(--dl-accent-primary)] transition-colors whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handleStepDate(1)}
              aria-label={viewMode === 'daily' ? 'Next day' : 'Next week'}
              className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h1 className="text-sm sm:text-base font-display font-semibold text-[var(--dl-text-main)]">
            {viewMode === 'daily'
              ? format(selectedDate, 'EEE, MMM d, yyyy')
              : `${format(weekDays[0], 'MMM d')} – ${format(weekDays[6], 'MMM d, yyyy')}`}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="flex items-center rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'daily'}
              onClick={() => setViewMode('daily')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'daily'
                  ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                  : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'weekly'}
              onClick={() => setViewMode('weekly')}
              className={`px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'weekly'
                  ? 'bg-[var(--dl-bg-elevated)] text-[var(--dl-text-main)]'
                  : 'text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)]'
              }`}
            >
              Weekly
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Event</span>
          </button>
        </div>
      </div>

      {/* Daily Calendar View */}
      {viewMode === 'daily' ? (
        <div className={`grid gap-5 ${isCompact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
          {/* Day Agenda List */}
          <div className={isCompact ? 'space-y-3' : 'lg:col-span-7 space-y-3'}>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--dl-text-secondary)]">
                Agenda for {format(selectedDate, 'MMMM d')} · {dayEvents.length} event
                {dayEvents.length === 1 ? '' : 's'}
              </h2>
            </div>

            {dayEvents.length === 0 ? (
              <div className="rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-8 text-center space-y-3">
                <CalendarIcon className="w-7 h-7 text-[var(--dl-text-secondary)] mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[var(--dl-text-main)]">
                    Nothing scheduled for {format(selectedDate, 'MMM d')}
                  </p>
                  <p className="text-xs text-[var(--dl-text-secondary)]">
                    Block deep work time, meetings, or study sessions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold bg-[var(--dl-accent-primary)] text-[#111218] hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule Event</span>
                </button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {dayEvents.map((evt) => (
                  <li
                    key={evt.id}
                    className="rounded-[12px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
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

                      <div className="min-w-0 space-y-1">
                        <p
                          className={`text-sm font-medium ${
                            evt.completed
                              ? 'line-through text-[var(--dl-text-secondary)]'
                              : 'text-[var(--dl-text-main)]'
                          }`}
                        >
                          {evt.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--dl-text-secondary)] font-mono tabular-nums">
                          <span className="whitespace-nowrap">
                            {formatTimeRange(evt.startTime, evt.endTime, evt.allDay)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            {getDurationLabel(evt.startTime, evt.endTime, evt.allDay)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-sans capitalize whitespace-nowrap ${CATEGORY_TEXT_CLASS[evt.category]}`}>
                            {evt.category}
                          </span>
                        </div>
                        {evt.reminderMinutesBefore !== null ? (
                          <p className="text-[11px] text-[var(--dl-text-secondary)]/85">
                            Reminder {evt.reminderMinutesBefore}m prior
                          </p>
                        ) : null}
                        {evt.description ? (
                          <p className="text-xs text-[var(--dl-text-secondary)] leading-relaxed pt-0.5">
                            {evt.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEvent(evt);
                          setModalOpen(true);
                        }}
                        aria-label={`Edit event "${evt.title}"`}
                        className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(evt)}
                        aria-label={`Delete event "${evt.title}"`}
                        className="p-1.5 rounded-[8px] text-[var(--dl-text-secondary)] hover:text-[var(--dl-danger)] hover:bg-[var(--dl-bg-elevated)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Hourly Time Indicators Grid */}
          {!isCompact ? (
            <div className="lg:col-span-5 rounded-[14px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] p-4">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-[var(--dl-border)]">
                <span className="text-xs font-semibold text-[var(--dl-text-main)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--dl-accent-secondary)]" />
                  Day Timeline
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--dl-text-secondary)]">
                  06:00 – 21:00
                </span>
              </div>
              <div className="divide-y divide-[var(--dl-border)]/70">
                {hours.map((hour) => {
                  const slotEvents = dayEvents.filter((evt) => {
                    if (evt.allDay) return hour === 6;
                    const h = parseISO(evt.startTime).getHours();
                    return h === hour;
                  });
                  return (
                    <div key={hour} className="py-1.5 flex items-start gap-3 min-h-[30px]">
                      <span className="w-11 shrink-0 text-[11px] font-mono tabular-nums text-[var(--dl-text-secondary)]">
                        {String(hour).padStart(2, '0')}:00
                      </span>
                      <div className="flex-1 min-w-0 space-y-1">
                        {slotEvents.map((evt) => (
                          <button
                            key={evt.id}
                            type="button"
                            onClick={() => {
                              setEditingEvent(evt);
                              setModalOpen(true);
                            }}
                            className="w-full text-left px-2.5 py-1 rounded-[8px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-elevated)] text-xs text-[var(--dl-text-main)] hover:border-[var(--dl-accent-primary)] transition-colors truncate"
                          >
                            {evt.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        /* Weekly Calendar View */
        <div
          className={`grid gap-2.5 ${
            isCompact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-7'
          }`}
        >
          {weekDays.map((day) => {
            const list = events.filter((e) => isEventOnDay(e.startTime, e.endTime, day));
            const isSelected = isSameDay(day, selectedDate);
            const isToday = isSameDay(day, new Date());

            return (
              <div
                key={day.toISOString()}
                className={`rounded-[12px] border p-3 flex flex-col gap-2 min-h-[160px] ${
                  isSelected
                    ? 'border-[var(--dl-accent-primary)] bg-[var(--dl-bg-card)]'
                    : 'border-[var(--dl-border)] bg-[var(--dl-bg-card)]/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className="flex items-center justify-between text-left pb-1.5 border-b border-[var(--dl-border)]"
                >
                  <span className="text-xs font-medium text-[var(--dl-text-secondary)]">
                    {format(day, 'EEE')}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold ${
                      isToday ? 'text-[var(--dl-accent-primary)]' : 'text-[var(--dl-text-main)]'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>
                </button>

                {list.length === 0 ? (
                  <p className="text-[11px] text-[var(--dl-text-secondary)]/70 py-2">
                    No events
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {list.map((evt) => (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => {
                          setEditingEvent(evt);
                          setModalOpen(true);
                        }}
                        className="w-full text-left rounded-[8px] border border-[var(--dl-border)] bg-[var(--dl-bg-secondary)] px-2 py-1.5 hover:border-[var(--dl-border-strong)] transition-colors space-y-0.5"
                      >
                        <p
                          className={`text-[11px] font-medium truncate ${
                            evt.completed
                              ? 'line-through text-[var(--dl-text-secondary)]'
                              : 'text-[var(--dl-text-main)]'
                          }`}
                        >
                          {evt.title}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-[var(--dl-text-secondary)]">
                          {evt.allDay ? 'All day' : format(parseISO(evt.startTime), 'HH:mm')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <EventModal
        open={modalOpen}
        initialEvent={editingEvent}
        defaultDate={selectedDate}
        defaultReminderMinutes={preferences.defaultReminderMinutes}
        onSave={handleSaveEvent}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete schedule event?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.title}" and its linked reminder from your schedule.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteEvent(deleteTarget.id);
            pushToast({
              title: 'Event deleted',
              description: deleteTarget.title,
              variant: 'info',
            });
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
