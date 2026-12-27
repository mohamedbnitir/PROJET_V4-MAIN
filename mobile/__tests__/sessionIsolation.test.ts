import { sessionScope } from '@/services/sessionScope';
import { documentService } from '@/services/documentService';
import { messageService } from '@/services/messageService';
import { notificationService } from '@/services/notificationService';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/tokenStorage';
import { ApiClientError } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { useDocumentStore } from '@/store/documentStore';
import { useMessageStore } from '@/store/messageStore';
import { useNotificationStore } from '@/store/notificationStore';

describe('Isolation des sessions', () => {
  beforeEach(() => sessionScope.reset());
  afterEach(() => jest.restoreAllMocks());

  it('efface les donnees et filtres des trois stores lors de la deconnexion', async () => {
    await useAuthStore.getState().loginDemo();
    await useDocumentStore.getState().fetchDocuments(true);
    await useMessageStore.getState().fetchConversations(true);
    await useNotificationStore.getState().fetchNotifications(true);
    expect(useDocumentStore.getState().documents.length).toBeGreaterThan(0);
    expect(useMessageStore.getState().conversations.length).toBeGreaterThan(0);
    expect(useNotificationStore.getState().items.length).toBeGreaterThan(0);
    await useAuthStore.getState().logout();
    expect(useDocumentStore.getState().documents).toEqual([]);
    expect(useMessageStore.getState().conversations).toEqual([]);
    expect(useMessageStore.getState().messagesByConversation).toEqual({});
    expect(useNotificationStore.getState().items).toEqual([]);
  });

  it('ignore les documents recus apres un changement de session', async () => {
    const documents = await documentService.list(true);
    let resolve!: (value: typeof documents) => void;
    jest.spyOn(documentService, 'list').mockReturnValue(new Promise(r => { resolve = r; }));
    const request = useDocumentStore.getState().fetchDocuments(false);
    sessionScope.reset();
    resolve(documents);
    await request;
    expect(useDocumentStore.getState().documents).toEqual([]);
    expect(useDocumentStore.getState().isLoading).toBe(false);
  });

  it('ignore les anciennes conversations et notifications', async () => {
    const conversations = await messageService.listConversations(true);
    const notifications = await notificationService.list(true, false);
    let resolveMessages!: (value: typeof conversations) => void;
    let resolveNotifications!: (value: typeof notifications) => void;
    jest.spyOn(messageService, 'listConversations').mockReturnValue(new Promise(r => { resolveMessages = r; }));
    jest.spyOn(notificationService, 'list').mockReturnValue(new Promise(r => { resolveNotifications = r; }));
    const messagesRequest = useMessageStore.getState().fetchConversations(false);
    const notificationsRequest = useNotificationStore.getState().fetchNotifications(false);
    sessionScope.reset();
    resolveMessages(conversations);
    resolveNotifications(notifications);
    await Promise.all([messagesRequest, notificationsRequest]);
    expect(useMessageStore.getState().conversations).toEqual([]);
    expect(useNotificationStore.getState().items).toEqual([]);
  });

  it('conserve les jetons quand le serveur est temporairement inaccessible', async () => {
    await tokenStorage.saveTokens('test-access', 'test-refresh');
    jest.spyOn(authService, 'getMe').mockRejectedValue(new ApiClientError('Hors ligne', undefined, 'NETWORK_ERROR'));
    await useAuthStore.getState().bootstrap();
    expect(await tokenStorage.getRefreshToken()).toBe('test-refresh');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().error).toBe('Hors ligne');
    await tokenStorage.clearTokens();
  });

  it('refuse une ecriture de jetons provenant de la session precedente', async () => {
    const previousSession = sessionScope.current();
    sessionScope.reset();
    await tokenStorage.saveTokens('current-access', 'current-refresh');
    await expect(tokenStorage.saveTokens('old-access', 'old-refresh', previousSession))
      .rejects.toThrow('Session terminee.');
    expect(await tokenStorage.getAccessToken()).toBe('current-access');
    expect(await tokenStorage.getRefreshToken()).toBe('current-refresh');
    await tokenStorage.clearTokens();
  });

  it('ne restaure pas le profil apres une deconnexion pendant le chargement', async () => {
    const user = await authService.getMe(true);
    let resolve!: (value: typeof user) => void;
    await tokenStorage.saveTokens('test-access', 'test-refresh');
    jest.spyOn(authService, 'getMe').mockReturnValue(new Promise(r => { resolve = r; }));
    const request = useAuthStore.getState().bootstrap();
    await Promise.resolve();
    await Promise.resolve();
    sessionScope.reset();
    useAuthStore.setState({ user: null, isAuthenticated: false });
    resolve(user);
    await request;
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    await tokenStorage.clearTokens();
  });
});
