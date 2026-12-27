export interface MessageParticipant {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

export interface ConversationSummary {
  id: string;
  subject: string;
  documentId: string | null;
  documentTitle: string | null;
  participantIds: string[];
  participants: MessageParticipant[];
  lastMessage: { id: string; senderId: string; body: string; createdAt: string } | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  readBy: string[];
  createdAt: string;
}
