import { ReminderRecord } from '../../types';

export interface ReminderProvider {
  readonly providerName: string;
  readonly supportsBackgroundDelivery: boolean;
  getPermissionState(): NotificationPermission | 'unsupported';
  requestPermission(): Promise<NotificationPermission | 'unsupported'>;
  sendNotification(reminder: ReminderRecord): Promise<boolean>;
}

class BrowserReminderProvider implements ReminderProvider {
  readonly providerName = 'Browser Notification API';
  readonly supportsBackgroundDelivery = false;
  private deliveredIds = new Set<string>();

  getPermissionState(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  }

  async requestPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }

  async sendNotification(reminder: ReminderRecord): Promise<boolean> {
    if (this.deliveredIds.has(reminder.id)) {
      return false;
    }
    this.deliveredIds.add(reminder.id);

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(reminder.title, {
          body: reminder.message,
          tag: reminder.id,
        });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export const reminderProvider: ReminderProvider = new BrowserReminderProvider();

export function classifyReminderState(
  reminder: ReminderRecord,
  nowMs: number = Date.now()
): 'dismissed' | 'overdue' | 'due' | 'upcoming' {
  if (reminder.dismissed) return 'dismissed';
  const triggerMs = new Date(reminder.triggerAt).getTime();
  if (!Number.isFinite(triggerMs)) return 'upcoming';
  if (triggerMs <= nowMs - 60_000) return 'overdue';
  if (triggerMs <= nowMs) return 'due';
  return 'upcoming';
}
