import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { validateEmail, validatePassword, validateProfileName } from '@/utils/validators';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { ErrorBanner } from '@/components/common/StateViews';

export function RegisterScreen() {
  const register = useAuthStore((state) => state.register);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const validation = validateProfileName(firstName, 'Prénom') ||
      validateProfileName(lastName, 'Nom') || validateEmail(email) || validatePassword(password) ||
      (password !== confirmPassword ? 'Les mots de passe ne correspondent pas.' : null);
    if (validation) { setError(validation); return; }
    setBusy(true);
    setError(null);
    try {
      await register({ firstName, lastName, email, password });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Inscription impossible.');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Rejoindre GED Mobile</Text>
          <Text style={styles.caption}>Créez votre espace pour collaborer avec votre équipe.</Text>
          <Card style={styles.card}>
            {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}
            <View style={styles.names}>
              <View style={styles.flex}><TextField label="Prénom" value={firstName} onChangeText={setFirstName} autoCapitalize="words" /></View>
              <View style={styles.flex}><TextField label="Nom" value={lastName} onChangeText={setLastName} autoCapitalize="words" /></View>
            </View>
            <TextField label="Adresse email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            <TextField label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
            <Text style={styles.hint}>8 caractères minimum, avec majuscule, minuscule et chiffre.</Text>
            <TextField label="Confirmer le mot de passe" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoCapitalize="none" />
            <Button label="Créer mon compte" loading={busy} onPress={() => void submit()} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  caption: { color: colors.textSecondary, lineHeight: 21 },
  card: { gap: spacing.md },
  names: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  hint: { color: colors.textMuted, fontSize: 12 },
});
