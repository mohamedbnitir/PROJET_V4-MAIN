import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useMessageStore } from '@/store/messageStore';
import { validateMessageBody } from '@/utils/validators';
import { formatTime } from '@/utils/formatters';
import { LoadingState } from '@/components/common/StateViews';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

export function ChatScreen({ route, navigation }: Props) {
  const { conversationId } = route.params;
  const { user, isDemoMode } = useAuthStore();
  const {
    conversations,
    messagesByConversation,
    isLoading,
    isSending,
    fetchMessages,
    sendMessage,
    markConversationRead,
  } = useMessageStore();

  const [draft, setDraft] = useState('');
  const conversation = conversations.find((c) => c.id === conversationId);
  const messages = messagesByConversation[conversationId] ?? [];

  useEffect(() => {
    void fetchMessages(conversationId, isDemoMode);
    if (user) {
      void markConversationRead(conversationId, user.id, isDemoMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, isDemoMode]);

  const handleSend = async () => {
    if (!user) return;
    const validationErr = validateMessageBody(draft);
    if (validationErr) {
      Alert.alert('Message invalide', validationErr);
      return;
    }

    const body = draft.trim();
    setDraft('');
    try {
      await sendMessage(conversationId, body, user, isDemoMode);
    } catch (err) {
      setDraft(body);
      Alert.alert('Erreur', err instanceof Error ? err.message : 'Envoi impossible');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {conversation?.documentId && conversation.documentTitle ? (
          <TouchableOpacity
            style={styles.docBanner}
            onPress={() =>
              navigation.navigate('DocumentDetail', { documentId: conversation.documentId! })
            }
          >
            <Ionicons name="document-text-outline" size={16} color={colors.primary} />
            <Text style={styles.docBannerText} numberOfLines={1}>
              Document lie : {conversation.documentTitle}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.primary} />
          </TouchableOpacity>
        ) : null}

        {isLoading && messages.length === 0 ? (
          <LoadingState message="Chargement des messages..." />
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const mine = item.senderId === user?.id;
              return (
                <View style={[styles.bubbleRow, mine ? styles.alignRight : styles.alignLeft]}>
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                    {!mine ? <Text style={styles.senderName}>{item.senderName}</Text> : null}
                    <Text style={[styles.body, mine && styles.bodyMine]}>{item.body}</Text>
                    <Text style={[styles.time, mine && styles.timeMine]}>
                      {formatTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ecrire un message..."
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
          />
          <TouchableOpacity
            disabled={isSending || draft.trim().length === 0}
            onPress={() => void handleSend()}
            style={[
              styles.sendBtn,
              (isSending || draft.trim().length === 0) && styles.sendBtnDisabled,
            ]}
          >
            <Ionicons name="send" size={18} color={colors.textInverse} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  docBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  docBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.primary },
  list: { padding: spacing.lg, gap: spacing.sm },
  bubbleRow: { flexDirection: 'row' },
  alignRight: { justifyContent: 'flex-end' },
  alignLeft: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '82%',
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: 4,
  },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  senderName: { fontSize: 11, fontWeight: '700', color: colors.primary },
  body: { fontSize: 14, color: colors.text, lineHeight: 20 },
  bodyMine: { color: colors.textInverse },
  time: { fontSize: 10, color: colors.textMuted, alignSelf: 'flex-end' },
  timeMine: { color: 'rgba(255,255,255,0.75)' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
});
