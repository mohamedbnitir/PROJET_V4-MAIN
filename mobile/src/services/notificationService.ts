import { DEMO_NOTIFICATIONS, DEMO_PREFERENCES } from '@/data/demoData';
import type { ApiEnvelope, NotificationItem, NotificationPreferences } from '@/types';
import { apiClient, normalizeApiError } from './apiClient';

let demoNotifications: NotificationItem[] = DEMO_NOTIFICATIONS.map((n) => ({ ...n }));
let demoPreferences: NotificationPreferences = { ...DEMO_PREFERENCES };

export function resetDemoNotifications(): void {
  demoNotifications = DEMO_NOTIFICATIONS.map((n) => ({ ...n }));
  demoPreferences = { ...DEMO_PREFERENCES };
}

export const notificationService = {
  async list(isDemo: boolean, onlyUnread = false): Promise<NotificationItem[]> {
    if (isDemo) {
      return demoNotifications
        .filter((n) => (onlyUnread ? n.readAt === null : true))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    try {
      const query = onlyUnread ? '?unread=true&limit=50' : '?limit=50';
      const res = await apiClient.get<ApiEnvelope<NotificationItem[]>>(`/notifications${query}`);
      return res.data.data ?? [];
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async markAsRead(id: string, isDemo: boolean): Promise<NotificationItem> {
    if (isDemo) {
      const now = new Date().toISOString();
      demoNotifications = demoNotifications.map((n) =>
        n.id === id ? { ...n, readAt: n.readAt ?? now } : n
      );
      const updated = demoNotifications.find((n) => n.id === id);
      if (!updated) throw new Error('Notification introuvable.');
      return { ...updated };
    }

    try {
      const res = await apiClient.patch<ApiEnvelope<NotificationItem>>(`/notifications/${id}/read`);
      if (!res.data.data) throw new Error('Notification introuvable.');
      return res.data.data;
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async markAllAsRead(isDemo: boolean): Promise<void> {
    if (isDemo) {
      const now = new Date().toISOString();
      demoNotifications = demoNotifications.map((n) => ({ ...n, readAt: n.readAt ?? now }));
      return;
    }

    try {
      await apiClient.patch('/notifications/read-all');
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async getPreferences(isDemo: boolean): Promise<NotificationPreferences> {
    if (isDemo) {
      return { ...demoPreferences };
    }

    try {
      const res = await apiClient.get<ApiEnvelope<NotificationPreferences>>(
        '/notifications/preferences'
      );
      return res.data.data ?? { ...DEMO_PREFERENCES };
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async updatePreferences(
    updates: Partial<NotificationPreferences>,
    isDemo: boolean
  ): Promise<NotificationPreferences> {
    if (isDemo) {
      demoPreferences = { ...demoPreferences, ...updates };
      return { ...demoPreferences };
    }

    try {
      const res = await apiClient.patch<ApiEnvelope<NotificationPreferences>>(
        '/notifications/preferences',
        updates
      );
      return res.data.data ?? { ...demoPreferences, ...updates };
    } catch (err) {
      throw normalizeApiError(err);
    }
  },
};
