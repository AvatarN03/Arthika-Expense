import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinPad, PinSlots } from '@/components/security/pin-pad';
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
  const { height: windowHeight } = useWindowDimensions();
  const isCompact = windowHeight < 600;
  const isVeryCompact = windowHeight < 460;
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isBiometricPending, setIsBiometricPending] = useState(false);
  const biometricStartedAtRef = useRef<number>(0);
  const hasAutoPromptedRef = useRef(false);
  const autoPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleBiometricUnlock = useCallback(async () => {
    if (!onUnlockWithBiometrics || isVerifying) return;
    if (autoPromptTimerRef.current) {
      clearTimeout(autoPromptTimerRef.current);
      autoPromptTimerRef.current = null;
    }
    const now = Date.now();
    // Debounce accidental double-taps, but never leave the button permanently unclickable
    // if Android silently drops or stalls a previous biometric prompt.
    if (isBiometricPending && now - biometricStartedAtRef.current < 900) return;

    biometricStartedAtRef.current = now;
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
    // Slight delay lets Android finish attaching the window before launching the biometric dialog.
    autoPromptTimerRef.current = setTimeout(() => {
      autoPromptTimerRef.current = null;
      void handleBiometricUnlock();
    }, 220);
    return () => {
      if (autoPromptTimerRef.current) {
        clearTimeout(autoPromptTimerRef.current);
        autoPromptTimerRef.current = null;
      }
    };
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
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: isVeryCompact ? Spacing.two : isCompact ? Spacing.three : Spacing.six,
              paddingBottom: isVeryCompact ? Spacing.two + 4 : isCompact ? Spacing.three : Spacing.five,
              gap: isVeryCompact ? Spacing.one + 2 : isCompact ? Spacing.two : 0,
            },
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
          keyboardShouldPersistTaps="handled">
          <View
            style={[
              styles.brand,
              {
                paddingTop: isVeryCompact ? Spacing.one : isCompact ? Spacing.two : Spacing.four,
                gap: isVeryCompact ? Spacing.one : Spacing.two,
              },
            ]}>
            <Image
              source={
                scheme === 'dark'
                  ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                  : require('@/assets/images/arthika-logo-horizontal-color.png')
              }
              contentFit="contain"
              style={
                isVeryCompact
                  ? styles.logoVeryCompact
                  : isCompact
                    ? styles.logoCompact
                    : styles.logo
              }
              accessibilityLabel="ARTHIKA"
            />
            <ThemedText type="small" themeColor="textSecondary" style={styles.prompt}>
              Enter PIN
            </ThemedText>
          </View>

          <View style={styles.inputSection}>
            <PinSlots value={pin} length={pinLength} disabled={isVerifying} />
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
          </View>

          <View style={styles.padSection}>
            <PinPad
              value={pin}
              length={pinLength}
              disabled={isVerifying}
              showInput={false}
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
              biometricDisabled={isVerifying}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: Spacing.four,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    alignItems: 'center',
  },
  logo: {
    width: 204,
    height: 52,
  },
  logoCompact: {
    width: 164,
    height: 42,
  },
  logoVeryCompact: {
    width: 132,
    height: 34,
  },
  prompt: {
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  inputSection: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.two,
  },
  padSection: {
    width: '100%',
    alignItems: 'center',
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
