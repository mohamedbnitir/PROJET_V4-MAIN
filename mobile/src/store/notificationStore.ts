import { create } from 'zustand';
import type { NotificationItem, NotificationPreferences } from '@/types';
import { DEMO_PREFERENCES } from '@/data/demoData';
import { normalizeApiError } from '@/services/apiClient';
import { notificationService } from '@/services/notificationService';
import { sessionScope } from '@/services/sessionScope';

interface NotificationStoreState {
  items: NotificationItem[];
  preferences: NotificationPreferences;
  onlyUnread: boolean;
  isLoading: boolean;
  error: string | null;

  setOnlyUnread: (onlyUnread: boolean) => void;
  fetchNotifications: (isDemo: boolean) => Promise<void>;
  fetchPreferences: (isDemo: boolean) => Promise<void>;
  markAsRead: (id: string, isDemo: boolean) => Promise<void>;
  markAllAsRead: (isDemo: boolean) => Promise<void>;
  togglePreference: (key: keyof NotificationPreferences, isDemo: boolean) => Promise<void>;
  getUnreadCount: () => number;
}

export const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  items: [],
  preferences: { ...DEMO_PREFERENCES },
  onlyUnread: false,
  isLoading: false,
  error: null,

  setOnlyUnread: (onlyUnread) => set({ onlyUnread }),

  fetchNotifications: async (isDemo) => {
    const session = sessionScope.current();
    set({ isLoading: true, error: null });
    try {
      const items = await notificationService.list(isDemo, false);
      if (!sessionScope.isCurrent(session)) return;
      set({ items, isLoading: false });
    } catch (err) {
      if (!sessionScope.isCurrent(session)) return;
      set({ isLoading: false, error: normalizeApiError(err).message });
    }
  },

  fetchPreferences: async (isDemo) => {
    const session = sessionScope.current();
    try {
      const preferences = await notificationService.getPreferences(isDemo);
      if (!sessionScope.isCurrent(session)) return;
      set({ preferences });
    } catch (err) {
      if (!sessionScope.isCurrent(session)) return;
      set({ error: normalizeApiError(err).message });
    }
  },

  markAsRead: async (id, isDemo) => {
    const session = sessionScope.current();
    const updated = await notificationService.markAsRead(id, isDemo);
    if (!sessionScope.isCurrent(session)) return;
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? updated : item)),
    }));
  },

  markAllAsRead: async (isDemo) => {
    const session = sessionScope.current();
    await notificationService.markAllAsRead(isDemo);
    if (!sessionScope.isCurrent(session)) return;
    const now = new Date().toISOString();
    set((state) => ({
      items: state.items.map((item) => ({ ...item, readAt: item.readAt ?? now })),
    }));
  },

  togglePreference: async (key, isDemo) => {
    const session = sessionScope.current();
    const nextValue = !get().preferences[key];
    const updated = await notificationService.updatePreferences({ [key]: nextValue }, isDemo);
    if (!sessionScope.isCurrent(session)) return;
    set({ preferences: updated });
  },

  getUnreadCount: () => get().items.filter((item) => item.readAt === null).length,
}));

sessionScope.onReset(() => useNotificationStore.setState({
  items: [], preferences: { ...DEMO_PREFERENCES }, onlyUnread: false,
  isLoading: false, error: null,
}));
