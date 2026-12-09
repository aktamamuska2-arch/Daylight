import {
  ActionProposalBundle,
  EventCategory,
  ProposedAction,
  TaskPriority,
} from '../types';
import { validateEventTimeRange } from './dates';

const VALID_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high']);
const VALID_CATEGORIES = new Set<EventCategory>([
  'focus',
  'meeting',
  'study',
  'personal',
  'break',
  'deadline',
]);

export interface ParsedAssistantResponse {
  replyText: string;
  proposal: ActionProposalBundle | null;
  validationErrors: string[];
}

function extractJsonBlock(raw: string): { jsonText: string | null; strippedText: string } {
  const fencedRegex = /```(?:json)?\s*([\s\S]*?)```/i;
  const match = raw.match(fencedRegex);
  if (match && match[1]) {
    const candidate = match[1].trim();
    if (candidate.startsWith('{') && candidate.includes('"actions"')) {
      const stripped = raw.replace(match[0], '').trim();
      return { jsonText: candidate, strippedText: stripped };
    }
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return { jsonText: trimmed, strippedText: '' };
  }

  return { jsonText: null, strippedText: raw.trim() };
}

export function validateProposedAction(
  rawAction: unknown
): { action?: ProposedAction; error?: string } {
  if (!rawAction || typeof rawAction !== 'object') {
    return { error: 'Action must be an object.' };
  }

  const record = rawAction as Record<string, unknown>;
  const type = record.type;

  if (type === 'create_task') {
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    if (!title) return { error: 'Task title is required.' };

    const priorityRaw = typeof record.priority === 'string' ? record.priority.toLowerCase() : 'medium';
    const priority: TaskPriority = VALID_PRIORITIES.has(priorityRaw as TaskPriority)
      ? (priorityRaw as TaskPriority)
      : 'medium';

    const subtasks = Array.isArray(record.subtasks)
      ? record.subtasks.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : undefined;

    return {
      action: {
        type: 'create_task',
        title,
        description: typeof record.description === 'string' ? record.description.trim() : '',
        priority,
        status: 'pending',
        category: typeof record.category === 'string' && record.category.trim() ? record.category.trim() : 'General',
        deadline: typeof record.deadline === 'string' && record.deadline.trim() ? record.deadline.trim() : null,
        subtasks,
      },
    };
  }

  if (type === 'create_event') {
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    const startTime = typeof record.startTime === 'string' ? record.startTime.trim() : '';
    const endTime = typeof record.endTime === 'string' ? record.endTime.trim() : '';
    const allDay = Boolean(record.allDay);

    if (!title) return { error: 'Event title is required.' };
    const rangeCheck = validateEventTimeRange(startTime, endTime, allDay);
    if (!rangeCheck.valid) {
      return { error: `Event "${title}": ${rangeCheck.error}` };
    }

    const categoryRaw = typeof record.category === 'string' ? record.category.toLowerCase() : 'focus';
    const category: EventCategory = VALID_CATEGORIES.has(categoryRaw as EventCategory)
      ? (categoryRaw as EventCategory)
      : 'focus';

    const reminder =
      typeof record.reminderMinutesBefore === 'number' && Number.isFinite(record.reminderMinutesBefore)
        ? Math.max(0, Math.round(record.reminderMinutesBefore))
        : 15;

    return {
      action: {
        type: 'create_event',
        title,
        description: typeof record.description === 'string' ? record.description.trim() : '',
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        allDay,
        category,
        reminderMinutesBefore: reminder,
      },
    };
  }

  if (type === 'create_note') {
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    const content = typeof record.content === 'string' ? record.content.trim() : '';
    if (!title) return { error: 'Note title is required.' };

    const tags = Array.isArray(record.tags)
      ? record.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [];

    return {
      action: {
        type: 'create_note',
        title,
        content,
        folder: typeof record.folder === 'string' && record.folder.trim() ? record.folder.trim() : 'Inbox',
        tags,
      },
    };
  }

  return { error: `Unsupported action type: ${String(type)}` };
}

export function parseAssistantOutput(rawContent: string): ParsedAssistantResponse {
  const { jsonText, strippedText } = extractJsonBlock(rawContent);
  if (!jsonText) {
    return {
      replyText: rawContent.trim(),
      proposal: null,
      validationErrors: [],
    };
  }

  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Proposed workspace updates';

    const validActions: ProposedAction[] = [];
    const validationErrors: string[] = [];

    for (const candidate of rawActions) {
      const result = validateProposedAction(candidate);
      if (result.action) {
        validActions.push(result.action);
      } else if (result.error) {
        validationErrors.push(result.error);
      }
    }

    const messagePart =
      typeof parsed.message === 'string' && parsed.message.trim()
        ? parsed.message.trim()
        : strippedText || summary;

    if (validActions.length === 0) {
      return {
        replyText: messagePart,
        proposal: null,
        validationErrors,
      };
    }

    return {
      replyText: messagePart,
      proposal: {
        summary,
        actions: validActions,
        status: 'pending',
      },
      validationErrors,
    };
  } catch {
    return {
      replyText: rawContent.trim(),
      proposal: null,
      validationErrors: [],
    };
  }
}
