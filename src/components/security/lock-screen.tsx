import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinPad } from '@/components/security/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import type { PinLength } from '@/domain/app-lock';
import type { BiometricAuthOutcome } from '@/services/biometrics';

type LockScreenProps = {
  pinLength: PinLength;
  biometricsAvailable?: boolean;
  biometricLabel?: string;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onUnlockWithBiometrics?: () => Promise<BiometricAuthOutcome>;
};

export function LockScreen({
  pinLength,
  biometricsAvailable = false,
  onVerifyPin,
  onUnlockWithBiometrics,
}: LockScreenProps) {
  const scheme = useResolvedColorScheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isBiometricPending, setIsBiometricPending] = useState(false);
  const hasAutoPromptedRef = useRef(false);

  const handleBiometricUnlock = useCallback(async () => {
    if (!onUnlockWithBiometrics || isBiometricPending || isVerifying) return;
    setIsBiometricPending(true);
    setError(null);
    try {
      const outcome = await onUnlockWithBiometrics();
      if (outcome.status === 'failed' || outcome.status === 'unavailable') {
        setError(outcome.message);
      }
    } finally {
      setIsBiometricPending(false);
    }
  }, [onUnlockWithBiometrics, isBiometricPending, isVerifying]);

  useEffect(() => {
    if (!biometricsAvailable || !onUnlockWithBiometrics || hasAutoPromptedRef.current) {
      return;
    }
    hasAutoPromptedRef.current = true;
    void handleBiometricUnlock();
  }, [biometricsAvailable, onUnlockWithBiometrics, handleBiometricUnlock]);

  async function handleComplete(candidate: string) {
    if (isVerifying) return;
    setIsVerifying(true);
    setError(null);
    try {
      const ok = await onVerifyPin(candidate);
      if (!ok) {
        setPin('');
        setError('Incorrect PIN. Please try again.');
      }
    } catch (cause) {
      setPin('');
      setError(cause instanceof Error ? cause.message : 'Unable to verify PIN.');
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.content}>
          <View style={styles.brand}>
            <Image
              source={
                scheme === 'dark'
                  ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                  : require('@/assets/images/arthika-logo-horizontal-color.png')
              }
              contentFit="contain"
              style={styles.logo}
              accessibilityLabel="ARTHIKA"
            />
            <ThemedText type="small" themeColor="textSecondary" style={styles.prompt}>
              Enter PIN
            </ThemedText>
          </View>

          <View style={styles.padSection}>
            <View style={styles.feedback}>
              {isVerifying ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  accessibilityLiveRegion="polite">
                  Verifying…
                </ThemedText>
              ) : error ? (
                <ThemedText
                  type="small"
                  themeColor="destructive"
                  accessibilityRole="alert"
                  style={styles.errorText}>
                  {error}
                </ThemedText>
              ) : null}
            </View>

            <PinPad
              value={pin}
              length={pinLength}
              disabled={isVerifying}
              onChange={(next) => {
                setPin(next);
                if (error) setError(null);
              }}
              onComplete={(completed) => {
                void handleComplete(completed);
              }}
              onBiometricPress={
                biometricsAvailable && onUnlockWithBiometrics
                  ? () => {
                      void handleBiometricUnlock();
                    }
                  : undefined
              }
              biometricDisabled={isBiometricPending || isVerifying}
            />
          </View>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flex: 1,
    width: '100%',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.six,
    paddingBottom: Spacing.five,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.four,
  },
  logo: {
    width: 204,
    height: 52,
  },
  prompt: {
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  padSection: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.two,
  },
  feedback: {
    minHeight: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    textAlign: 'center',
  },
});
