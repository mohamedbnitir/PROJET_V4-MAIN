export type UserRole =
  | 'ADMIN'
  | 'CADRE'
  | 'INSPECTEUR'
  | 'RH'
  | 'COMPTABLE'
  | 'CONSULTANT';

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING';

export type DocumentCategory =
  | 'DECISION'
  | 'CIRCULAIRE'
  | 'RAPPORT'
  | 'BUDGET'
  | 'RH'
  | 'CORRESPONDANCE'
  | 'PROJET_PEDAGOGIQUE'
  | 'INSPECTION'
  | 'ARCHIVE'
  | 'AUTRE';

export type ConfidentialityLevel = 'PUBLIC' | 'INTERNE' | 'CONFIDENTIEL' | 'SECRET';

export type DocumentStatus =
  | 'BROUILLON'
  | 'EN_REVISION'
  | 'EN_ATTENTE'
  | 'APPROUVE'
  | 'REJETE'
  | 'ARCHIVE';

export type WorkflowStatus = 'PENDING' | 'IN_PROGRESS' | 'APPROVED' | 'REJECTED';
export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  firstName: string | null;
  lastName: string | null;
  mfaEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn?: string;
  refreshExpiresIn?: string;
}

export interface LoginResponse {
  requiresMFA: boolean;
  userId: string;
  pendingToken?: string;
  tokens?: TokenPair;
}

export interface GedDocument {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  confidentialityLevel: ConfidentialityLevel;
  status: DocumentStatus;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  version: string;
  tags: string[];
  aiSummary: string | null;
  aiCategory: string | null;
  uploadedBy: string;
  uploaderName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentFilterState {
  search: string;
  category: DocumentCategory | 'ALL';
  status: DocumentStatus | 'ALL';
  confidentialityLevel: ConfidentialityLevel | 'ALL';
  sortBy: 'recent' | 'oldest' | 'title';
}

export interface ConversationParticipant {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
}

export interface ConversationSummary {
  id: string;
  subject: string;
  documentId: string | null;
  documentTitle: string | null;
  participantIds: string[];
  participants: ConversationParticipant[];
  lastMessage: {
    id: string;
    senderId: string;
    body: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  readBy: string[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  docApprovedNotif: boolean;
  docRejectedNotif: boolean;
  workflowNotif: boolean;
  securityNotif: boolean;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    hasNext?: boolean;
    hasPrev?: boolean;
  };
  error?: {
    message: string;
    code?: string;
    details?: unknown;
  };
  timestamp?: string;
}
