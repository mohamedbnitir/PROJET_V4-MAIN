export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';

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
  userId: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  docApprovedNotif: boolean;
  docRejectedNotif: boolean;
  workflowNotif: boolean;
  securityNotif: boolean;
  updatedAt: string;
}
