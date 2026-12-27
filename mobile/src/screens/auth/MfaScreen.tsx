import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { TextField } from '@/components/common/TextField';
import { ErrorBanner } from '@/components/common/StateViews';

export function MfaScreen() {
  const { pendingMfa, verifyMFA, error, clearError } = useAuthStore();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleVerify = async () => {
    clearError();
    if (code.replace(/\s/g, '').length !== 6) return;
    setSubmitting(true);
    try {
      await verifyMFA(code);
    } catch {
      // L'erreur est affichee via le store
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.iconWrap}>
          <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
        </View>
        <Text style={styles.title}>Verification MFA</Text>
        <Text style={styles.subtitle}>
          Saisissez le code TOTP a 6 chiffres genere pour {pendingMfa?.email ?? 'votre compte'}.
        </Text>

        <Card style={styles.card}>
          {error ? <ErrorBanner message={error} onDismiss={clearError} /> : null}
          <TextField
            label="Code a 6 chiffres"
            placeholder="000000"
            keyboardType="number-pad"
            maxLength={6}
            value={code}
            onChangeText={setCode}
            style={styles.codeInput}
          />
          <Button
            label="Valider le code"
            onPress={handleVerify}
            loading={submitting}
            disabled={code.replace(/\s/g, '').length !== 6}
          />
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  subtitle: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },
  card: { gap: spacing.lg, marginTop: spacing.sm },
  codeInput: { fontSize: 22, textAlign: 'center', letterSpacing: 6, fontWeight: '700' },
});
