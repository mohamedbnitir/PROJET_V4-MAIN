import api, { type ApiResponse } from './api';
import type { ConversationSummary, InternalMessage, MessageParticipant } from '@/types/message.types';

export const messageService = {
  listContacts: async (search = '') => {
    const response = await api.get<ApiResponse<MessageParticipant[]>>('/messages/contacts', {
      params: search.trim() ? { search: search.trim() } : undefined,
    });
    return response.data.data ?? [];
  },

  listConversations: async (search = '') => {
    const response = await api.get<ApiResponse<ConversationSummary[]>>('/messages/conversations', {
      params: search.trim() ? { search: search.trim() } : undefined,
    });
    return response.data.data ?? [];
  },

  listMessages: async (conversationId: string) => {
    const response = await api.get<ApiResponse<InternalMessage[]>>(
      `/messages/conversations/${conversationId}/messages`
    );
    return response.data.data ?? [];
  },

  createConversation: async (input: { subject: string; participantIds: string[]; initialMessage: string }) => {
    const response = await api.post<ApiResponse<ConversationSummary>>('/messages/conversations', input);
    if (!response.data.data) throw new Error('La conversation n’a pas été renvoyée par le serveur.');
    return response.data.data;
  },

  sendMessage: async (conversationId: string, body: string) => {
    const response = await api.post<ApiResponse<InternalMessage>>(
      `/messages/conversations/${conversationId}/messages`,
      { body }
    );
    if (!response.data.data) throw new Error('Le message n’a pas été renvoyé par le serveur.');
    return response.data.data;
  },

  markRead: async (conversationId: string) => {
    await api.patch(`/messages/conversations/${conversationId}/read`);
  },
};
