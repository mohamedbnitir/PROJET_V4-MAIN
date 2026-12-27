import React, { useEffect } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useDocumentStore } from '@/store/documentStore';
import { useMessageStore } from '@/store/messageStore';
import { useNotificationStore } from '@/store/notificationStore';
import { computeDocumentStats } from '@/utils/documentFilters';
import { ROLE_LABELS, getFullName } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Card } from '@/components/common/Card';
import { DocumentCard } from '@/components/documents/DocumentCard';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function DashboardScreen() {
  const navigation = useNavigation<Nav>();
  const { user, isDemoMode } = useAuthStore();
  const { documents, isRefreshing, fetchDocuments } = useDocumentStore();
  const { fetchConversations, getTotalUnread: getUnreadMessages } = useMessageStore();
  const { fetchNotifications, getUnreadCount: getUnreadNotifications } = useNotificationStore();

  const loadAll = async (refresh = false) => {
    await Promise.all([
      fetchDocuments(isDemoMode, refresh),
      fetchConversations(isDemoMode),
      fetchNotifications(isDemoMode),
    ]);
  };

  useEffect(() => {
    void loadAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  const stats = computeDocumentStats(documents);
  const recentDocs = [...documents]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 3);

  const unreadMessages = getUnreadMessages();
  const unreadNotifs = getUnreadNotifications();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void loadAll(true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.hero}>
          <View style={styles.heroText}>
            <Text style={styles.greeting}>
              Bonjour, {getFullName(user?.firstName, user?.lastName, user?.email)}
            </Text>
            <View style={styles.heroBadges}>
              {user ? <Badge label={ROLE_LABELS[user.role]} tone="primary" /> : null}
              <Badge
                label={isDemoMode ? 'Mode demo (donnees fictives)' : 'API REST connectee'}
                tone={isDemoMode ? 'warning' : 'success'}
              />
            </View>
          </View>
        </View>

        <View style={styles.kpiGrid}>
          <KpiCard icon="documents-outline" label="Documents" value={stats.total} tone={colors.primary} />
          <KpiCard icon="time-outline" label="A valider" value={stats.pending} tone={colors.warning} />
          <KpiCard icon="checkmark-circle-outline" label="Approuves" value={stats.approved} tone={colors.success} />
          <KpiCard icon="sparkles-outline" label="Analyses IA" value={stats.withAiSummary} tone={colors.info} />
        </View>

        <Card style={styles.quickCard}>
          <Text style={styles.sectionTitle}>Actions rapides</Text>
          <View style={styles.quickRow}>
            <TouchableOpacity
              style={styles.quickItem}
              onPress={() => navigation.navigate('MainTabs', { screen: 'DocumentsTab' })}
            >
              <Ionicons name="search-outline" size={20} color={colors.primary} />
              <Text style={styles.quickLabel}>Rechercher</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickItem}
              onPress={() => navigation.navigate('MainTabs', { screen: 'MessagesTab' })}
            >
              <Ionicons name="chatbubbles-outline" size={20} color={colors.primary} />
              <Text style={styles.quickLabel}>
                Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickItem}
              onPress={() => navigation.navigate('MainTabs', { screen: 'NotificationsTab' })}
            >
              <Ionicons name="notifications-outline" size={20} color={colors.primary} />
              <Text style={styles.quickLabel}>
                Alertes{unreadNotifs > 0 ? ` (${unreadNotifs})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        </Card>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Documents recents</Text>
          <Text
            onPress={() => navigation.navigate('MainTabs', { screen: 'DocumentsTab' })}
            style={styles.seeAll}
          >
            Tout voir
          </Text>
        </View>

        <View style={styles.list}>
          {recentDocs.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onPress={() => navigation.navigate('DocumentDetail', { documentId: doc.id })}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function KpiCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <View style={styles.kpiCard}>
      <Ionicons name={icon} size={20} color={tone} />
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  heroText: { gap: spacing.sm },
  greeting: { fontSize: 20, fontWeight: '800', color: colors.text },
  heroBadges: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: {
    width: '48.5%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  kpiValue: { fontSize: 24, fontWeight: '800', color: colors.text },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  quickCard: { gap: spacing.md },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  quickItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.primarySoft,
  },
  quickLabel: { fontSize: 12, fontWeight: '700', color: colors.primary },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  seeAll: { fontSize: 13, fontWeight: '700', color: colors.primary },
  list: { gap: spacing.md },
});
