import { create } from 'zustand';
import type { ConversationSummary, InternalMessage, UserProfile } from '@/types';
import { normalizeApiError } from '@/services/apiClient';
import { messageService } from '@/services/messageService';
import { sessionScope } from '@/services/sessionScope';

interface MessageStoreState {
  conversations: ConversationSummary[];
  messagesByConversation: Record<string, InternalMessage[]>;
  search: string;
  isLoading: boolean;
  isSending: boolean;
  error: string | null;

  setSearch: (search: string) => void;
  fetchConversations: (isDemo: boolean) => Promise<void>;
  fetchMessages: (conversationId: string, isDemo: boolean) => Promise<void>;
  sendMessage: (
    conversationId: string,
    body: string,
    sender: UserProfile,
    isDemo: boolean
  ) => Promise<InternalMessage>;
  createConversation: (
    input: {
      subject: string;
      participantIds: string[];
      initialMessage: string;
      documentId?: string | null;
      documentTitle?: string | null;
    },
    sender: UserProfile,
    isDemo: boolean
  ) => Promise<ConversationSummary>;
  markConversationRead: (conversationId: string, userId: string, isDemo: boolean) => Promise<void>;
  getTotalUnread: () => number;
}

export const useMessageStore = create<MessageStoreState>((set, get) => ({
  conversations: [],
  messagesByConversation: {},
  search: '',
  isLoading: false,
  isSending: false,
  error: null,

  setSearch: (search) => set({ search }),

  fetchConversations: async (isDemo) => {
    const session = sessionScope.current();
    set({ isLoading: true, error: null });
    try {
      const conversations = await messageService.listConversations(isDemo, get().search);
      if (!sessionScope.isCurrent(session)) return;
      set({ conversations, isLoading: false });
    } catch (err) {
      if (!sessionScope.isCurrent(session)) return;
      set({ isLoading: false, error: normalizeApiError(err).message });
    }
  },

  fetchMessages: async (conversationId, isDemo) => {
    const session = sessionScope.current();
    set({ isLoading: true, error: null });
    try {
      const list = await messageService.listMessages(conversationId, isDemo);
      if (!sessionScope.isCurrent(session)) return;
      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: list,
        },
        isLoading: false,
      }));
    } catch (err) {
      if (!sessionScope.isCurrent(session)) return;
      set({ isLoading: false, error: normalizeApiError(err).message });
    }
  },

  sendMessage: async (conversationId, body, sender, isDemo) => {
    const session = sessionScope.current();
    set({ isSending: true, error: null });
    try {
      const sent = await messageService.sendMessage(conversationId, body, sender, isDemo);
      if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
      set((state) => ({
        isSending: false,
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: [...(state.messagesByConversation[conversationId] ?? []), sent],
        },
        conversations: state.conversations
          .map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessage: {
                    id: sent.id,
                    senderId: sent.senderId,
                    body: sent.body,
                    createdAt: sent.createdAt,
                  },
                  updatedAt: sent.createdAt,
                }
              : c
          )
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      }));
      return sent;
    } catch (err) {
      const apiErr = normalizeApiError(err);
      if (sessionScope.isCurrent(session)) set({ isSending: false, error: apiErr.message });
      throw apiErr;
    }
  },

  createConversation: async (input, sender, isDemo) => {
    const session = sessionScope.current();
    set({ isSending: true, error: null });
    try {
      const conv = await messageService.createConversation(input, sender, isDemo);
      if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
      set((state) => ({
        isSending: false,
        conversations: [conv, ...state.conversations],
      }));
      return conv;
    } catch (err) {
      const apiErr = normalizeApiError(err);
      if (sessionScope.isCurrent(session)) set({ isSending: false, error: apiErr.message });
      throw apiErr;
    }
  },

  markConversationRead: async (conversationId, userId, isDemo) => {
    const session = sessionScope.current();
    await messageService.markRead(conversationId, userId, isDemo);
    if (!sessionScope.isCurrent(session)) return;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      ),
    }));
  },

  getTotalUnread: () =>
    get().conversations.reduce((sum, conv) => sum + conv.unreadCount, 0),
}));

sessionScope.onReset(() => useMessageStore.setState({
  conversations: [], messagesByConversation: {}, search: '',
  isLoading: false, isSending: false, error: null,
}));
