// message.model.ts - modeles de la messagerie interne liee aux documents et workflows

export interface ConversationSummary {
  id: string;
  subject: string;
  documentId: string | null;
  documentTitle: string | null;
  participantIds: string[];
  participants: Array<{
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    role: string;
  }>;
  lastMessage: {
    id: string;
    senderId: string;
    body: string;
    createdAt: Date;
  } | null;
  unreadCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface InternalMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  readBy: string[];
  createdAt: Date;
}

export interface CreateConversationInput {
  subject: string;
  participantIds: string[];
  documentId?: string | null;
  initialMessage: string;
}

export interface SendMessageInput {
  body: string;
}
