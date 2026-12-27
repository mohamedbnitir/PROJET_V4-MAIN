import React, { useState } from 'react';
import {
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useDocumentStore } from '@/store/documentStore';
import { useMessageStore } from '@/store/messageStore';
import { DEMO_USERS } from '@/data/demoData';
import {
  CATEGORY_LABELS,
  CONFIDENTIALITY_LABELS,
  STATUS_LABELS,
  formatFileSize,
  formatShortDate,
} from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { EmptyState } from '@/components/common/StateViews';

type Props = NativeStackScreenProps<RootStackParamList, 'DocumentDetail'>;

export function DocumentDetailScreen({ route, navigation }: Props) {
  const { documentId } = route.params;
  const { user, isDemoMode } = useAuthStore();
  const { documents, submitDocument, approveDocument, rejectDocument } = useDocumentStore();
  const { createConversation } = useMessageStore();

  const [busy, setBusy] = useState(false);
  const [rejectVisible, setRejectVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const doc = documents.find((d) => d.id === documentId);

  if (!doc) {
    return (
      <SafeAreaView style={styles.safe}>
        <EmptyState
          icon="document-outline"
          title="Document introuvable"
          description="Ce document n'est plus disponible dans la liste courante."
          actionLabel="Retour"
          onAction={() => navigation.goBack()}
        />
      </SafeAreaView>
    );
  }

  const canApprove =
    user && ['ADMIN', 'CADRE', 'INSPECTEUR'].includes(user.role) && doc.status === 'EN_ATTENTE';
  const canSubmit = doc.status === 'BROUILLON';

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      Alert.alert('Succes', successMessage);
    } catch (err) {
      Alert.alert('Erreur', err instanceof Error ? err.message : 'Action impossible');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDiscussion = async () => {
    if (!user) return;
    const recipient = DEMO_USERS.find((u) => u.id !== user.id)?.id ?? user.id;
    await runAction(async () => {
      const conv = await createConversation(
        {
          subject: `Suivi : ${doc.title}`,
          participantIds: [recipient],
          documentId: doc.id,
          documentTitle: doc.title,
          initialMessage: `Discussion ouverte concernant le document "${doc.title}" (${doc.version}).`,
        },
        user,
        isDemoMode
      );
      navigation.navigate('Chat', { conversationId: conv.id, subject: conv.subject });
    }, 'Conversation creee.');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.headerCard}>
          <View style={styles.badgeRow}>
            <Badge label={STATUS_LABELS[doc.status]} tone={doc.status === 'APPROUVE' ? 'success' : doc.status === 'REJETE' ? 'danger' : doc.status === 'EN_ATTENTE' ? 'warning' : 'neutral'} />
            <Badge label={CONFIDENTIALITY_LABELS[doc.confidentialityLevel]} tone={doc.confidentialityLevel === 'SECRET' ? 'danger' : doc.confidentialityLevel === 'CONFIDENTIEL' ? 'warning' : 'info'} />
            <Badge label={doc.version} tone="primary" />
          </View>
          <Text style={styles.title}>{doc.title}</Text>
          {doc.description ? <Text style={styles.desc}>{doc.description}</Text> : null}
        </Card>

        {doc.aiSummary ? (
          <Card style={styles.aiCard}>
            <View style={styles.aiHeader}>
              <Ionicons name="sparkles" size={16} color={colors.warning} />
              <Text style={styles.aiTitle}>Synthese IA</Text>
            </View>
            <Text style={styles.aiBody}>{doc.aiSummary}</Text>
          </Card>
        ) : null}

        <Card style={styles.metaCard}>
          <Text style={styles.sectionTitle}>Informations du document</Text>
          <MetaRow label="Categorie" value={CATEGORY_LABELS[doc.category]} />
          <MetaRow label="Fichier" value={doc.originalFilename} />
          <MetaRow label="Taille" value={formatFileSize(doc.fileSize)} />
          <MetaRow label="Auteur" value={doc.uploaderName} />
          <MetaRow label="Cree le" value={formatShortDate(doc.createdAt)} />
          <MetaRow label="Mis a jour" value={formatShortDate(doc.updatedAt)} />
          {doc.tags.length > 0 ? (
            <View style={styles.tagsWrap}>
              {doc.tags.map((tag) => (
                <Badge key={tag} label={`#${tag}`} tone="neutral" />
              ))}
            </View>
          ) : null}
        </Card>

        <View style={styles.actions}>
          {canSubmit ? (
            <Button
              label="Soumettre pour validation"
              loading={busy}
              onPress={() =>
                void runAction(
                  () => submitDocument(doc.id, isDemoMode).then(() => undefined),
                  'Le document a ete soumis au workflow.'
                )
              }
            />
          ) : null}

          {canApprove ? (
            <View style={styles.rowActions}>
              <Button
                label="Approuver"
                loading={busy}
                style={styles.flex}
                onPress={() =>
                  void runAction(
                    () => approveDocument(doc.id, isDemoMode).then(() => undefined),
                    'Document approuve avec succes.'
                  )
                }
              />
              <Button
                label="Rejeter"
                variant="danger"
                disabled={busy}
                style={styles.flex}
                onPress={() => setRejectVisible(true)}
              />
            </View>
          ) : null}

          <Button
            label="Ouvrir une discussion sur ce document"
            variant="secondary"
            disabled={busy}
            onPress={() => void handleOpenDiscussion()}
          />
        </View>
      </ScrollView>

      <Modal visible={rejectVisible} transparent animationType="fade" onRequestClose={() => setRejectVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Motif du rejet</Text>
            <TextField
              placeholder="Precisez les corrections attendues..."
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              numberOfLines={3}
              style={styles.multiline}
            />
            <View style={styles.rowActions}>
              <Button
                label="Annuler"
                variant="outline"
                style={styles.flex}
                onPress={() => setRejectVisible(false)}
              />
              <Button
                label="Confirmer"
                variant="danger"
                loading={busy}
                disabled={rejectReason.trim().length === 0}
                style={styles.flex}
                onPress={() => {
                  const reason = rejectReason.trim();
                  setRejectVisible(false);
                  setRejectReason('');
                  void runAction(
                    () => rejectDocument(doc.id, reason, isDemoMode).then(() => undefined),
                    'Document rejete avec motif enregistre.'
                  );
                }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  headerCard: { gap: spacing.sm },
  badgeRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  title: { fontSize: 19, fontWeight: '800', color: colors.text, lineHeight: 25 },
  desc: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  aiCard: {
    backgroundColor: colors.accentSoft,
    borderColor: '#F2DCB0',
    gap: spacing.xs,
  },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  aiTitle: { fontSize: 13, fontWeight: '800', color: colors.warning },
  aiBody: { fontSize: 13, color: colors.text, lineHeight: 19 },
  metaCard: { gap: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 4 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  metaLabel: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },
  metaValue: { fontSize: 13, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: spacing.sm },
  actions: { gap: spacing.sm },
  rowActions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 32, 38, 0.5)',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: { gap: spacing.md },
  multiline: { minHeight: 84, textAlignVertical: 'top' },
});
