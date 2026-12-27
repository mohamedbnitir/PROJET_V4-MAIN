import { AxiosError, AxiosHeaders } from 'axios';
import { ApiClientError, normalizeApiError } from '@/services/apiClient';
import { resetDemoAuthState } from '@/services/authService';
import { resetDemoDocuments } from '@/services/documentService';
import { resetDemoMessages } from '@/services/messageService';
import { resetDemoNotifications } from '@/services/notificationService';
import { useAuthStore } from '@/store/authStore';
import { useDocumentStore } from '@/store/documentStore';
import { useMessageStore } from '@/store/messageStore';
import { useNotificationStore } from '@/store/notificationStore';

describe('Integration des stores mobiles (mode demo)', () => {
  beforeEach(() => {
    resetDemoAuthState();
    resetDemoDocuments();
    resetDemoMessages();
    resetDemoNotifications();
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isDemoMode: true,
      pendingMfa: null,
      error: null,
    });
    useDocumentStore.getState().resetFilters();
  });

  it('connecte l utilisateur demo et met a jour son profil', async () => {
    await useAuthStore.getState().loginDemo();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.firstName).toBe('Youssef');

    await useAuthStore.getState().updateProfile({
      firstName: 'Amine',
      lastName: 'Benali',
    });
    expect(useAuthStore.getState().user?.firstName).toBe('Amine');
    expect(useAuthStore.getState().user?.lastName).toBe('Benali');

    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('charge les documents et applique une transition de workflow (soumission -> approbation)', async () => {
    await useDocumentStore.getState().fetchDocuments(true);
    const draft = useDocumentStore.getState().documents.find((d) => d.id === 'doc-103');
    expect(draft?.status).toBe('BROUILLON');

    await useDocumentStore.getState().submitDocument('doc-103', true);
    expect(
      useDocumentStore.getState().documents.find((d) => d.id === 'doc-103')?.status
    ).toBe('EN_ATTENTE');

    await useDocumentStore.getState().approveDocument('doc-103', true);
    expect(
      useDocumentStore.getState().documents.find((d) => d.id === 'doc-103')?.status
    ).toBe('APPROUVE');
  });

  it('gere la messagerie interne : lecture, envoi et creation de fil', async () => {
    await useAuthStore.getState().loginDemo();
    const user = useAuthStore.getState().user!;

    await useMessageStore.getState().fetchConversations(true);
    expect(useMessageStore.getState().getTotalUnread()).toBe(2);

    await useMessageStore.getState().markConversationRead('conv-1', user.id, true);
    expect(useMessageStore.getState().getTotalUnread()).toBe(1);

    await useMessageStore
      .getState()
      .sendMessage('conv-1', 'Document verifie, OK pour moi.', user, true);
    const thread = useMessageStore.getState().messagesByConversation['conv-1'] ?? [];
    expect(thread.some((m) => m.body === 'Document verifie, OK pour moi.')).toBe(true);

    const created = await useMessageStore.getState().createConversation(
      {
        subject: 'Revue circulaire 2026',
        participantIds: ['demo-user-inspecteur'],
        initialMessage: 'Pouvez-vous confirmer la date de diffusion ?',
        documentId: 'doc-101',
        documentTitle: 'Circulaire rentree scolaire 2026-2027',
      },
      user,
      true
    );
    expect(created.documentId).toBe('doc-101');
  });

  it('gere les notifications : non lues, tout marquer lu et preferences', async () => {
    await useNotificationStore.getState().fetchNotifications(true);
    await useNotificationStore.getState().fetchPreferences(true);
    expect(useNotificationStore.getState().getUnreadCount()).toBe(2);

    await useNotificationStore.getState().markAllAsRead(true);
    expect(useNotificationStore.getState().getUnreadCount()).toBe(0);

    const before = useNotificationStore.getState().preferences.workflowNotif;
    await useNotificationStore.getState().togglePreference('workflowNotif', true);
    expect(useNotificationStore.getState().preferences.workflowNotif).toBe(!before);
  });

  it('normalise proprement les erreurs structurees du backend sans [object Object]', () => {
    const axiosErr = new AxiosError(
      'Request failed with status code 401',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            message: 'Email ou mot de passe incorrect',
            code: 'HTTP_401',
          },
        },
      }
    );

    const normalized = normalizeApiError(axiosErr);
    expect(normalized).toBeInstanceOf(ApiClientError);
    expect(normalized.message).toBe('Email ou mot de passe incorrect');
    expect(normalized.status).toBe(401);
    expect(normalized.code).toBe('HTTP_401');
  });
});
