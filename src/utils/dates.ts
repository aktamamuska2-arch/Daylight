import {
  format,
  isValid,
  parseISO,
  isSameDay,
  startOfWeek,
  addDays,
  isBefore,
  isAfter,
  differenceInMinutes,
} from 'date-fns';

export interface DateRangeValidationResult {
  valid: boolean;
  error?: string;
}

export function validateEventTimeRange(
  startIso: string,
  endIso: string,
  allDay: boolean
): DateRangeValidationResult {
  if (!startIso || !endIso) {
    return { valid: false, error: 'Start and end date/time are required.' };
  }

  const start = new Date(startIso);
  const end = new Date(endIso);

  if (!isValid(start) || !isValid(end)) {
    return { valid: false, error: 'Please provide valid start and end dates.' };
  }

  if (allDay) {
    const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    if (isBefore(endDay, startDay)) {
      return { valid: false, error: 'End date cannot be earlier than start date.' };
    }
    return { valid: true };
  }

  if (!isAfter(end, start)) {
    return {
      valid: false,
      error: 'End time must be later than start time.',
    };
  }

  return { valid: true };
}

export function getTimeGreeting(date: Date, userName: string): string {
  const hour = date.getHours();
  const nameSuffix = userName.trim() ? `, ${userName.trim()}` : '';
  if (hour < 12) return `Good morning${nameSuffix}`;
  if (hour < 17) return `Good afternoon${nameSuffix}`;
  return `Good evening${nameSuffix}`;
}

export function toLocalDateTimeInputValue(iso: string): string {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return '';
  return format(parsed, "yyyy-MM-dd'T'HH:mm");
}

export function toLocalDateInputValue(iso: string): string {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return '';
  return format(parsed, 'yyyy-MM-dd');
}

export function formatTimeRange(startIso: string, endIso: string, allDay: boolean): string {
  if (allDay) return 'All day';
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  if (!isValid(start) || !isValid(end)) return 'Invalid time';
  return `${format(start, 'HH:mm')} – ${format(end, 'HH:mm')}`;
}

export function getDurationLabel(startIso: string, endIso: string, allDay: boolean): string {
  if (allDay) return 'All day';
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  if (!isValid(start) || !isValid(end)) return '';
  const mins = differenceInMinutes(end, start);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

export function getWeekDays(anchorDate: Date): Date[] {
  const start = startOfWeek(anchorDate, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isEventOnDay(
  eventStartIso: string,
  eventEndIso: string,
  day: Date
): boolean {
  const start = parseISO(eventStartIso);
  const end = parseISO(eventEndIso);
  if (!isValid(start) || !isValid(end)) return false;
  if (isSameDay(start, day) || isSameDay(end, day)) return true;
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59);
  return isBefore(start, dayEnd) && isAfter(end, dayStart);
}
