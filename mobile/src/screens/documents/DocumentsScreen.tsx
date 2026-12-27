import React, { useEffect, useMemo } from 'react';
import {
  FlatList,
  RefreshControl,
  SafeAreaView,
  ScrollView,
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
import type { DocumentCategory, DocumentStatus } from '@/types';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useDocumentStore } from '@/store/documentStore';
import { countActiveFilters, filterAndSortDocuments } from '@/utils/documentFilters';
import { CATEGORY_LABELS, STATUS_LABELS } from '@/utils/formatters';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/common/StateViews';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const STATUS_OPTIONS: Array<DocumentStatus | 'ALL'> = [
  'ALL',
  'BROUILLON',
  'EN_ATTENTE',
  'APPROUVE',
  'REJETE',
];

const CATEGORY_OPTIONS: Array<DocumentCategory | 'ALL'> = [
  'ALL',
  'CIRCULAIRE',
  'INSPECTION',
  'BUDGET',
  'RH',
  'DECISION',
  'PROJET_PEDAGOGIQUE',
];

export function DocumentsScreen() {
  const navigation = useNavigation<Nav>();
  const { isDemoMode } = useAuthStore();
  const {
    documents,
    filters,
    isLoading,
    isRefreshing,
    error,
    fetchDocuments,
    setFilter,
    resetFilters,
    clearError,
  } = useDocumentStore();

  useEffect(() => {
    if (documents.length === 0) {
      void fetchDocuments(isDemoMode, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  const filtered = useMemo(
    () => filterAndSortDocuments(documents, filters),
    [documents, filters]
  );

  const activeFilters = countActiveFilters(filters);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={filters.search}
            onChangeText={(text) => setFilter('search', text)}
            placeholder="Rechercher par titre, resume IA, tag..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {filters.search.length > 0 ? (
            <TouchableOpacity onPress={() => setFilter('search', '')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {STATUS_OPTIONS.map((status) => {
            const active = filters.status === status;
            return (
              <TouchableOpacity
                key={status}
                onPress={() => setFilter('status', status)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {status === 'ALL' ? 'Tous statuts' : STATUS_LABELS[status]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {CATEGORY_OPTIONS.map((category) => {
            const active = filters.category === category;
            return (
              <TouchableOpacity
                key={category}
                onPress={() => setFilter('category', category)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {category === 'ALL' ? 'Toutes categories' : CATEGORY_LABELS[category]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.resultMeta}>
          <Text style={styles.resultCount}>
            {filtered.length} document{filtered.length > 1 ? 's' : ''}
          </Text>
          <View style={styles.sortActions}>
            <TouchableOpacity
              onPress={() =>
                setFilter('sortBy', filters.sortBy === 'recent' ? 'title' : 'recent')
              }
            >
              <Text style={styles.link}>
                Tri : {filters.sortBy === 'title' ? 'A-Z' : 'Recents'}
              </Text>
            </TouchableOpacity>
            {activeFilters > 0 || filters.search ? (
              <TouchableOpacity onPress={resetFilters}>
                <Text style={styles.reset}>Reinitialiser</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}
      </View>

      {isLoading && documents.length === 0 ? (
        <LoadingState message="Chargement des documents..." />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={filtered.length === 0 ? styles.emptyContainer : styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                void fetchDocuments(isDemoMode, true);
              }}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <DocumentCard
              document={item}
              onPress={() => navigation.navigate('DocumentDetail', { documentId: item.id })}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="Aucun document trouve"
              description="Essayez d'ajuster votre recherche ou vos filtres."
              actionLabel="Reinitialiser les filtres"
              onAction={resetFilters}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  searchBox: {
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
  chipRow: { gap: spacing.xs, paddingVertical: 2 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  chipTextActive: { color: colors.textInverse },
  resultMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  resultCount: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  sortActions: { flexDirection: 'row', gap: spacing.md },
  link: { fontSize: 12, fontWeight: '700', color: colors.primary },
  reset: { fontSize: 12, fontWeight: '700', color: colors.danger },
  list: { padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.md },
  emptyContainer: { flexGrow: 1 },
});
