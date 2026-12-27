import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { ConversationParticipant } from '@/types';
import { messageService } from '@/services/messageService';
import { sessionScope } from '@/services/sessionScope';
import { colors, radii, spacing } from '@/theme';

interface Props {
  isDemo: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  documentId?: string;
}

export function RecipientPicker({ isDemo, selectedId, onSelect, documentId }: Props) {
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<ConversationParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const session = sessionScope.current();
    setLoading(true);
    const timer = setTimeout(() => {
      messageService.listContacts(isDemo, search, documentId)
        .then((list) => {
          if (!active || !sessionScope.isCurrent(session)) return;
          setContacts(list);
          setError(null);
        })
        .catch((cause: unknown) => {
          if (!active || !sessionScope.isCurrent(session)) return;
          setContacts([]);
          setError(cause instanceof Error ? cause.message : 'Contacts indisponibles');
        })
        .finally(() => { if (active && sessionScope.isCurrent(session)) setLoading(false); });
    }, search ? 300 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [isDemo, documentId, search, retry]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Destinataire</Text>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Rechercher un collègue"
        placeholderTextColor={colors.textMuted}
        style={styles.search}
        accessibilityLabel="Rechercher un destinataire"
      />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <TouchableOpacity onPress={() => setRetry((value) => value + 1)}><Text style={styles.error}>{error} · Réessayer</Text></TouchableOpacity> : null}
      {!loading && !error && contacts.length === 0 ? <Text style={styles.empty}>Aucun collègue autorisé trouvé.</Text> : null}
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {contacts.map((person) => (
          <TouchableOpacity
            key={person.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: person.id === selectedId }}
            onPress={() => onSelect(person.id)}
            style={[styles.person, person.id === selectedId && styles.selected]}
          >
            <Text style={styles.name}>{`${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() || person.email}</Text>
            <Text style={styles.detail}>{person.email}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  search: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, color: colors.text },
  list: { maxHeight: 190 },
  person: { padding: spacing.sm, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.xs },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  name: { color: colors.text, fontWeight: '700' },
  detail: { color: colors.textSecondary, fontSize: 12 },
  empty: { color: colors.textSecondary },
  error: { color: colors.danger },
});
