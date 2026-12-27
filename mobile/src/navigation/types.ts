import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  DashboardTab: undefined;
  DocumentsTab: undefined;
  MessagesTab: undefined;
  NotificationsTab: undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Mfa: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  DocumentDetail: { documentId: string };
  Chat: { conversationId: string; subject: string };
};
