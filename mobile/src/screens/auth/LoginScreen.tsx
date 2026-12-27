import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
import { DEMO_MODE_AVAILABLE } from '@/services/apiClient';
import { validateEmail } from '@/utils/validators';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { ErrorBanner } from '@/components/common/StateViews';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { login, loginDemo, isDemoMode, setDemoMode, error, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    clearError();
    const eErr = validateEmail(email);
    const pErr = password.trim().length === 0 ? 'Le mot de passe est requis' : null;
    setEmailError(eErr);
    setPasswordError(pErr);
    if (eErr || pErr) return;

    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.requiresMFA) {
        navigation.navigate('Mfa');
      }
    } catch {
      // L'erreur est deja exposee dans le store
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logoCircle}>
              <Ionicons name="document-text" size={30} color={colors.textInverse} />
            </View>
            <Text style={styles.title}>GED Mobile</Text>
            <Text style={styles.subtitle}>
              Gestion electronique documentaire, workflow de validation, messagerie et alertes.
            </Text>
          </View>

          <Card style={styles.card}>
            {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}

            <TextField
              label="Adresse email"
              placeholder="prenom.nom@organisation.ma"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (emailError) setEmailError(null);
              }}
              error={emailError}
            />

            <TextField
              label="Mot de passe"
              placeholder="Votre mot de passe"
              secureTextEntry
              autoCapitalize="none"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (passwordError) setPasswordError(null);
              }}
              error={passwordError}
            />

            <Button
              label={isDemoMode ? 'Se connecter (mode demo)' : 'Se connecter'}
              onPress={handleSubmit}
              loading={submitting}
            />
            {!isDemoMode ? <Button label="Créer un compte" variant="outline" onPress={() => navigation.navigate('Register')} /> : null}

            {DEMO_MODE_AVAILABLE ? (
              <View style={styles.demoSection}>
                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>ou</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Button
                  label="Decouvrir avec les donnees de demo"
                  variant="secondary"
                  onPress={() => {
                    void loginDemo();
                  }}
                />

                <Text
                  onPress={() => setDemoMode(!isDemoMode)}
                  style={styles.modeSwitch}
                >
                  Mode actuel : {isDemoMode ? 'Demonstration locale' : 'API REST distante'} (changer)
                </Text>
              </View>
            ) : null}
          </Card>

          <Text style={styles.footnote}>
            Les jetons JWT en mode API sont stockes de maniere chiffree via expo-secure-store.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xl,
  },
  brand: { alignItems: 'center', gap: spacing.sm },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 320,
  },
  card: { gap: spacing.lg },
  demoSection: { gap: spacing.md },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  modeSwitch: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    textAlign: 'center',
  },
  footnote: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
