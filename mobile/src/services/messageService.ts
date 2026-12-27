import { DEMO_CONVERSATIONS, DEMO_CURRENT_USER, DEMO_MESSAGES, DEMO_USERS } from '@/data/demoData';
import type { ApiEnvelope, ConversationParticipant, ConversationSummary, InternalMessage, UserProfile } from '@/types';
import { apiClient, normalizeApiError } from './apiClient';

let demoConversations: ConversationSummary[] = DEMO_CONVERSATIONS.map((c) => ({
  ...c,
  participantIds: [...c.participantIds],
  participants: c.participants.map((p) => ({ ...p })),
  lastMessage: c.lastMessage ? { ...c.lastMessage } : null,
}));

let demoMessages: Record<string, InternalMessage[]> = Object.fromEntries(
  Object.entries(DEMO_MESSAGES).map(([key, list]) => [key, list.map((m) => ({ ...m, readBy: [...m.readBy] }))])
);

export function resetDemoMessages(): void {
  demoConversations = DEMO_CONVERSATIONS.map((c) => ({
    ...c,
    participantIds: [...c.participantIds],
    participants: c.participants.map((p) => ({ ...p })),
    lastMessage: c.lastMessage ? { ...c.lastMessage } : null,
  }));
  demoMessages = Object.fromEntries(
    Object.entries(DEMO_MESSAGES).map(([key, list]) => [key, list.map((m) => ({ ...m, readBy: [...m.readBy] }))])
  );
}

export const messageService = {
  async listContacts(isDemo: boolean, search = '', documentId?: string): Promise<ConversationParticipant[]> {
    if (isDemo) {
      return DEMO_USERS.filter((user) => user.id !== DEMO_CURRENT_USER.id)
        .filter((user) => `${user.firstName} ${user.lastName} ${user.email}`.toLowerCase().includes(search.toLowerCase()))
        .map(({ id, email, firstName, lastName, role }) => ({ id, email, firstName, lastName, role }));
    }
    const query = new URLSearchParams();
    if (search.trim()) query.set('search', search.trim());
    if (documentId) query.set('documentId', documentId);
    try {
      const res = await apiClient.get<ApiEnvelope<ConversationParticipant[]>>(`/messages/contacts?${query}`);
      return res.data.data ?? [];
    } catch (error) {
      throw normalizeApiError(error);
    }
  },
  async listConversations(isDemo: boolean, search?: string): Promise<ConversationSummary[]> {
    if (isDemo) {
      const q = search?.trim().toLowerCase() ?? '';
      const filtered = q
        ? demoConversations.filter(
            (c) =>
              c.subject.toLowerCase().includes(q) ||
              (c.documentTitle ?? '').toLowerCase().includes(q) ||
              c.participants.some((p) =>
                `${p.firstName ?? ''} ${p.lastName ?? ''}`.toLowerCase().includes(q)
              )
          )
        : demoConversations;
      return [...filtered].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    }

    try {
      const query = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiClient.get<ApiEnvelope<ConversationSummary[]>>(
        `/messages/conversations${query}`
      );
      return res.data.data ?? [];
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async listMessages(conversationId: string, isDemo: boolean): Promise<InternalMessage[]> {
    if (isDemo) {
      return (demoMessages[conversationId] ?? []).map((m) => ({ ...m, readBy: [...m.readBy] }));
    }

    try {
      const res = await apiClient.get<ApiEnvelope<InternalMessage[]>>(
        `/messages/conversations/${conversationId}/messages`
      );
      return res.data.data ?? [];
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async sendMessage(
    conversationId: string,
    body: string,
    sender: UserProfile,
    isDemo: boolean
  ): Promise<InternalMessage> {
    if (isDemo) {
      const now = new Date().toISOString();
      const newMsg: InternalMessage = {
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        conversationId,
        senderId: sender.id,
        senderName: `${sender.firstName ?? ''} ${sender.lastName ?? ''}`.trim() || sender.email,
        senderRole: sender.role,
        body: body.trim(),
        readBy: [sender.id],
        createdAt: now,
      };
      demoMessages[conversationId] = [...(demoMessages[conversationId] ?? []), newMsg];
      demoConversations = demoConversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              lastMessage: {
                id: newMsg.id,
                senderId: newMsg.senderId,
                body: newMsg.body,
                createdAt: newMsg.createdAt,
              },
              updatedAt: now,
            }
          : c
      );
      return newMsg;
    }

    try {
      const res = await apiClient.post<ApiEnvelope<InternalMessage>>(
        `/messages/conversations/${conversationId}/messages`,
        { body: body.trim() }
      );
      if (!res.data.data) throw new Error('Message non renvoye par le serveur.');
      return res.data.data;
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async createConversation(
    input: {
      subject: string;
      participantIds: string[];
      initialMessage: string;
      documentId?: string | null;
      documentTitle?: string | null;
    },
    sender: UserProfile,
    isDemo: boolean
  ): Promise<ConversationSummary> {
    if (isDemo) {
      const now = new Date().toISOString();
      const id = `conv-${Date.now()}`;
      const chosen = DEMO_USERS.filter(
        (u) => u.id === sender.id || input.participantIds.includes(u.id)
      );
      const participants = (chosen.length > 0 ? chosen : [DEMO_CURRENT_USER, DEMO_USERS[1]!]).map(
        (u) => ({
          id: u.id,
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          role: u.role,
        })
      );
      const msg: InternalMessage = {
        id: `msg-${Date.now()}`,
        conversationId: id,
        senderId: sender.id,
        senderName: `${sender.firstName ?? ''} ${sender.lastName ?? ''}`.trim() || sender.email,
        senderRole: sender.role,
        body: input.initialMessage.trim(),
        readBy: [sender.id],
        createdAt: now,
      };
      const conv: ConversationSummary = {
        id,
        subject: input.subject.trim(),
        documentId: input.documentId ?? null,
        documentTitle: input.documentTitle ?? null,
        participantIds: participants.map((p) => p.id),
        participants,
        lastMessage: {
          id: msg.id,
          senderId: msg.senderId,
          body: msg.body,
          createdAt: msg.createdAt,
        },
        unreadCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      demoConversations = [conv, ...demoConversations];
      demoMessages[id] = [msg];
      return conv;
    }

    try {
      const res = await apiClient.post<ApiEnvelope<ConversationSummary>>(
        '/messages/conversations',
        {
          subject: input.subject.trim(),
          participantIds: input.participantIds,
          documentId: input.documentId ?? null,
          initialMessage: input.initialMessage.trim(),
        }
      );
      if (!res.data.data) throw new Error('Conversation non creee.');
      return res.data.data;
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async markRead(conversationId: string, userId: string, isDemo: boolean): Promise<void> {
    if (isDemo) {
      demoConversations = demoConversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      );
      demoMessages[conversationId] = (demoMessages[conversationId] ?? []).map((m) =>
        m.readBy.includes(userId) ? m : { ...m, readBy: [...m.readBy, userId] }
      );
      return;
    }

    try {
      await apiClient.patch(`/messages/conversations/${conversationId}/read`);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },
};
