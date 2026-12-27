import React, { useState } from 'react';
import { Alert, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '@/theme';
import { API_BASE_URL } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { ROLE_LABELS, getFullName, getInitials } from '@/utils/formatters';
import { validateProfileName } from '@/utils/validators';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';

export function ProfileScreen() {
  const { user, isDemoMode, updateProfile, logout } = useAuthStore();
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const fErr = validateProfileName(firstName, 'Prenom');
    const lErr = validateProfileName(lastName, 'Nom');
    if (fErr || lErr) {
      Alert.alert('Validation', fErr ?? lErr ?? 'Champs invalides');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ firstName, lastName });
      Alert.alert('Profil mis a jour', 'Vos informations ont bien ete enregistrees.');
    } catch (err) {
      Alert.alert('Erreur', err instanceof Error ? err.message : 'Mise a jour impossible');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Deconnexion', 'Souhaitez-vous fermer votre session ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se deconnecter', style: 'destructive', onPress: () => void logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.identityCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {getInitials(user?.firstName, user?.lastName, user?.email)}
            </Text>
          </View>
          <View style={styles.identityInfo}>
            <Text style={styles.fullName}>
              {getFullName(user?.firstName, user?.lastName, user?.email)}
            </Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.badges}>
              {user ? <Badge label={ROLE_LABELS[user.role]} tone="primary" /> : null}
              <Badge
                label={user?.mfaEnabled ? 'MFA activee' : 'MFA inactive'}
                tone={user?.mfaEnabled ? 'success' : 'warning'}
              />
            </View>
          </View>
        </Card>

        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>Informations du profil</Text>
          <TextField label="Prenom" value={firstName} onChangeText={setFirstName} />
          <TextField label="Nom" value={lastName} onChangeText={setLastName} />
          <Button label="Enregistrer les modifications" loading={saving} onPress={() => void handleSave()} />
        </Card>

        <Card style={styles.envCard}>
          <Text style={styles.sectionTitle}>Connexion & securite</Text>
          <View style={styles.infoRow}>
            <Ionicons name="server-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.infoText} numberOfLines={1}>
              {isDemoMode ? 'Mode demonstration autonome (aucun appel serveur)' : API_BASE_URL}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.infoText}>Stockage des jetons : expo-secure-store</Text>
          </View>
        </Card>

        <Button label="Se deconnecter" variant="danger" onPress={handleLogout} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  identityCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: colors.textInverse },
  identityInfo: { flex: 1, gap: 4 },
  fullName: { fontSize: 18, fontWeight: '800', color: colors.text },
  email: { fontSize: 13, color: colors.textSecondary },
  badges: { flexDirection: 'row', gap: spacing.xs, marginTop: 4, flexWrap: 'wrap' },
  formCard: { gap: spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  envCard: { gap: spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoText: { flex: 1, fontSize: 12, color: colors.textSecondary },
});
