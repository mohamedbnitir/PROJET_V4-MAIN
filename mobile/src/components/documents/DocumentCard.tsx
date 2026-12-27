import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ConfidentialityLevel, DocumentStatus, GedDocument } from '@/types';
import { colors, radii, spacing } from '@/theme';
import {
  CATEGORY_LABELS,
  CONFIDENTIALITY_LABELS,
  STATUS_LABELS,
  formatFileSize,
  formatShortDate,
} from '@/utils/formatters';
import { Badge, type BadgeTone } from '@/components/common/Badge';

const STATUS_TONE: Record<DocumentStatus, BadgeTone> = {
  BROUILLON: 'neutral',
  EN_REVISION: 'info',
  EN_ATTENTE: 'warning',
  APPROUVE: 'success',
  REJETE: 'danger',
  ARCHIVE: 'neutral',
};

const CONFIDENTIALITY_TONE: Record<ConfidentialityLevel, BadgeTone> = {
  PUBLIC: 'success',
  INTERNE: 'info',
  CONFIDENTIEL: 'warning',
  SECRET: 'danger',
};

export function DocumentCard({
  document,
  onPress,
}: {
  document: GedDocument;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.82} onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        <Badge label={STATUS_LABELS[document.status]} tone={STATUS_TONE[document.status]} />
        <Badge
          label={CONFIDENTIALITY_LABELS[document.confidentialityLevel]}
          tone={CONFIDENTIALITY_TONE[document.confidentialityLevel]}
        />
        {document.aiSummary ? (
          <View style={styles.aiTag}>
            <Ionicons name="sparkles" size={11} color={colors.accent} />
            <Text style={styles.aiText}>IA</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {document.title}
      </Text>

      {document.description ? (
        <Text style={styles.desc} numberOfLines={2}>
          {document.description}
        </Text>
      ) : null}

      <View style={styles.metaRow}>
        <Text style={styles.meta}>{CATEGORY_LABELS[document.category]}</Text>
        <Text style={styles.dot}>•</Text>
        <Text style={styles.meta}>{formatFileSize(document.fileSize)}</Text>
        <Text style={styles.dot}>•</Text>
        <Text style={styles.meta}>{formatShortDate(document.updatedAt)}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  aiTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  aiText: { fontSize: 10, fontWeight: '700', color: colors.warning },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 20 },
  desc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  meta: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  dot: { fontSize: 12, color: colors.borderStrong },
});
