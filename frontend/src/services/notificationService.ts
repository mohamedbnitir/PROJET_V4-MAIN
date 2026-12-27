import api, { type ApiResponse } from './api';
import type { NotificationItem, NotificationPreferences } from '@/types/notification.types';
import { buildQueryString } from '@/utils/helpers';

export const notificationService = {
  list: (filters: { page?: number; limit?: number; unread?: boolean } = {}) =>
    api.get<ApiResponse<NotificationItem[]>>(`/notifications${buildQueryString(filters)}`).then((r) => ({
      data: r.data.data ?? [],
      total: r.data.meta?.total ?? 0,
    })),

  markAsRead: (id: string) =>
    api.patch<ApiResponse<NotificationItem>>(`/notifications/${id}/read`).then((r) => r.data.data!),

  markAllAsRead: () =>
    api.patch<ApiResponse<{ updated: number }>>('/notifications/read-all').then((r) => r.data.data?.updated ?? 0),

  getUnreadCount: () =>
    api.get<ApiResponse<{ count: number }>>('/notifications/unread-count').then((r) => r.data.data?.count ?? 0),

  getPreferences: () =>
    api.get<ApiResponse<NotificationPreferences>>('/notifications/preferences').then((r) => r.data.data!),

  updatePreferences: (data: Partial<Omit<NotificationPreferences, 'userId' | 'updatedAt'>>) =>
    api.patch<ApiResponse<NotificationPreferences>>('/notifications/preferences', data).then((r) => r.data.data!),
};
