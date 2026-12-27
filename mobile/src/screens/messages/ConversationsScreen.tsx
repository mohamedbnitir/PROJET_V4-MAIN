import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useMessageStore } from '@/store/messageStore';
import { DEMO_USERS } from '@/data/demoData';
import { ROLE_LABELS, formatShortDate } from '@/utils/formatters';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/common/StateViews';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function ConversationsScreen() {
  const navigation = useNavigation<Nav>();
  const { user, isDemoMode } = useAuthStore();
  const {
    conversations,
    search,
    isLoading,
    isSending,
    error,
    setSearch,
    fetchConversations,
    createConversation,
  } = useMessageStore();

  const [modalVisible, setModalVisible] = useState(false);
  const [subject, setSubject] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(
    DEMO_USERS.find((u) => u.id !== user?.id)?.id ?? DEMO_USERS[1]!.id
  );

  useEffect(() => {
    void fetchConversations(isDemoMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode, search]);

  const handleCreate = async () => {
    if (!user) return;
    if (!subject.trim() || !firstMessage.trim()) {
      Alert.alert('Champs requis', 'Renseignez un sujet et un premier message.');
      return;
    }

    try {
      const conv = await createConversation(
        {
          subject: subject.trim(),
          participantIds: [selectedUserId],
          initialMessage: firstMessage.trim(),
        },
        user,
        isDemoMode
      );
      setSubject('');
      setFirstMessage('');
      setModalVisible(false);
      navigation.navigate('Chat', { conversationId: conv.id, subject: conv.subject });
    } catch (err) {
      Alert.alert('Erreur', err instanceof Error ? err.message : 'Creation impossible');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Rechercher une conversation..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
            />
          </View>
          <TouchableOpacity
            onPress={() => setModalVisible(true)}
            style={styles.addBtn}
            accessibilityLabel="Nouvelle conversation"
          >
            <Ionicons name="create-outline" size={20} color={colors.textInverse} />
          </TouchableOpacity>
        </View>
        {error ? <ErrorBanner message={error} /> : null}
      </View>

      {isLoading && conversations.length === 0 ? (
        <LoadingState message="Chargement de la messagerie..." />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={conversations.length === 0 ? styles.empty : styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() =>
                navigation.navigate('Chat', {
                  conversationId: item.id,
                  subject: item.subject,
                })
              }
              style={styles.convCard}
            >
              <View style={styles.convTop}>
                <Text style={styles.convSubject} numberOfLines={1}>
                  {item.subject}
                </Text>
                <Text style={styles.convDate}>{formatShortDate(item.updatedAt)}</Text>
              </View>

              {item.documentTitle ? (
                <View style={styles.docRef}>
                  <Ionicons name="document-text-outline" size={12} color={colors.primary} />
                  <Text style={styles.docRefText} numberOfLines={1}>
                    {item.documentTitle}
                  </Text>
                </View>
              ) : null}

              <View style={styles.convBottom}>
                <Text style={styles.preview} numberOfLines={1}>
                  {item.lastMessage?.body ?? 'Aucun message'}
                </Text>
                {item.unreadCount > 0 ? (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>{item.unreadCount}</Text>
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title="Aucune conversation"
              description="Demarrez un fil de discussion interne avec un collegue."
              actionLabel="Nouveau message"
              onAction={() => setModalVisible(true)}
            />
          }
        />
      )}

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nouvelle conversation</Text>

            <View style={styles.recipients}>
              <Text style={styles.label}>Destinataire</Text>
              {DEMO_USERS.filter((u) => u.id !== user?.id).map((candidate) => {
                const active = selectedUserId === candidate.id;
                return (
                  <TouchableOpacity
                    key={candidate.id}
                    onPress={() => setSelectedUserId(candidate.id)}
                    style={[styles.recipientItem, active && styles.recipientActive]}
                  >
                    <Text style={[styles.recipientName, active && styles.recipientNameActive]}>
                      {candidate.firstName} {candidate.lastName}
                    </Text>
                    <Text style={[styles.recipientRole, active && styles.recipientNameActive]}>
                      {ROLE_LABELS[candidate.role]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextField
              label="Sujet"
              placeholder="Ex : Validation rapport trimestriel"
              value={subject}
              onChangeText={setSubject}
            />
            <TextField
              label="Message"
              placeholder="Votre message..."
              value={firstMessage}
              onChangeText={setFirstMessage}
              multiline
              numberOfLines={3}
              style={styles.multiline}
            />

            <View style={styles.modalActions}>
              <Button label="Annuler" variant="outline" style={styles.flex} onPress={() => setModalVisible(false)} />
              <Button label="Envoyer" loading={isSending} style={styles.flex} onPress={() => void handleCreate()} />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, padding: 0 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.md },
  empty: { flexGrow: 1 },
  convCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  convTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  convSubject: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  convDate: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  docRef: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  docRefText: { fontSize: 12, color: colors.primary, fontWeight: '600', flex: 1 },
  convBottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  preview: { flex: 1, fontSize: 13, color: colors.textSecondary },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: colors.textInverse, fontSize: 11, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 32, 38, 0.5)',
    justifyContent: 'flex-end',
    padding: spacing.lg,
  },
  modalCard: { gap: spacing.md },
  modalTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  label: { fontSize: 13, fontWeight: '600', color: colors.text },
  recipients: { gap: spacing.xs },
  recipientItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recipientActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  recipientName: { fontSize: 13, fontWeight: '600', color: colors.text },
  recipientRole: { fontSize: 12, color: colors.textSecondary },
  recipientNameActive: { color: colors.primary },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
