import React, { useEffect } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NotificationPreferences, NotificationType } from '@/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { formatShortDate } from '@/utils/formatters';
import { Card } from '@/components/common/Card';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/common/StateViews';

const ICON_BY_TYPE: Record<NotificationType, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  INFO: { name: 'information-circle-outline', color: colors.info },
  SUCCESS: { name: 'checkmark-circle-outline', color: colors.success },
  WARNING: { name: 'warning-outline', color: colors.warning },
  ERROR: { name: 'close-circle-outline', color: colors.danger },
};

const PREFERENCE_ROWS: Array<{ key: keyof NotificationPreferences; label: string }> = [
  { key: 'workflowNotif', label: 'Workflow et validations' },
  { key: 'docApprovedNotif', label: 'Documents approuves' },
  { key: 'docRejectedNotif', label: 'Documents rejetes' },
  { key: 'securityNotif', label: 'Alertes de securite' },
];

export function NotificationsScreen() {
  const { isDemoMode } = useAuthStore();
  const {
    items,
    preferences,
    onlyUnread,
    isLoading,
    error,
    setOnlyUnread,
    fetchNotifications,
    fetchPreferences,
    markAsRead,
    markAllAsRead,
    togglePreference,
    getUnreadCount,
  } = useNotificationStore();

  useEffect(() => {
    void fetchNotifications(isDemoMode);
    void fetchPreferences(isDemoMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  const unreadCount = getUnreadCount();
  const visible = onlyUnread ? items.filter((n) => n.readAt === null) : items;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => setOnlyUnread(false)}
            style={[styles.tab, !onlyUnread && styles.tabActive]}
          >
            <Text style={[styles.tabText, !onlyUnread && styles.tabTextActive]}>
              Toutes ({items.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setOnlyUnread(true)}
            style={[styles.tab, onlyUnread && styles.tabActive]}
          >
            <Text style={[styles.tabText, onlyUnread && styles.tabTextActive]}>
              Non lues ({unreadCount})
            </Text>
          </TouchableOpacity>
        </View>
        {unreadCount > 0 ? (
          <Text onPress={() => void markAllAsRead(isDemoMode)} style={styles.markAll}>
            Tout marquer lu
          </Text>
        ) : null}
      </View>

      {error ? (
        <View style={styles.bannerWrap}>
          <ErrorBanner message={error} />
        </View>
      ) : null}

      {isLoading && items.length === 0 ? (
        <LoadingState message="Chargement des notifications..." />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const meta = ICON_BY_TYPE[item.type];
            const unread = item.readAt === null;
            return (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => {
                  if (unread) void markAsRead(item.id, isDemoMode);
                }}
                style={[styles.notifCard, unread && styles.notifUnread]}
              >
                <Ionicons name={meta.name} size={22} color={meta.color} />
                <View style={styles.notifBody}>
                  <View style={styles.notifTop}>
                    <Text style={styles.notifTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {unread ? <View style={styles.dot} /> : null}
                  </View>
                  {item.message ? <Text style={styles.notifMessage}>{item.message}</Text> : null}
                  <Text style={styles.notifDate}>{formatShortDate(item.createdAt)}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title="Aucune notification"
              description={onlyUnread ? 'Toutes vos notifications sont lues.' : 'Vous etes a jour.'}
            />
          }
          ListFooterComponent={
            <Card style={styles.prefsCard}>
              <Text style={styles.prefsTitle}>Preferences d'alerte</Text>
              {PREFERENCE_ROWS.map((row) => (
                <View key={row.key} style={styles.prefRow}>
                  <Text style={styles.prefLabel}>{row.label}</Text>
                  <Switch
                    value={preferences[row.key]}
                    onValueChange={() => void togglePreference(row.key, isDemoMode)}
                    trackColor={{ false: colors.borderStrong, true: colors.primaryLight }}
                    thumbColor={colors.surface}
                  />
                </View>
              ))}
            </Card>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  tabs: { flexDirection: 'row', gap: spacing.xs },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  tabTextActive: { color: colors.textInverse },
  markAll: { fontSize: 12, fontWeight: '700', color: colors.primary },
  bannerWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.md },
  notifCard: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  notifUnread: { borderColor: colors.primaryLight, backgroundColor: colors.primarySoft },
  notifBody: { flex: 1, gap: 4 },
  notifTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  notifTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  dot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.primary },
  notifMessage: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  notifDate: { fontSize: 11, color: colors.textMuted, fontWeight: '600', marginTop: 2 },
  prefsCard: { gap: spacing.sm, marginTop: spacing.sm },
  prefsTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  prefLabel: { fontSize: 13, color: colors.text, fontWeight: '500' },
});
