import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinPad } from '@/components/security/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { ALLOWED_PIN_LENGTHS, type PinLength } from '@/domain/app-lock';
import { useTheme } from '@/hooks/use-theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

export type PinFlowMode = 'setup' | 'change' | 'disable';

type PinFlowStep = 'verify_current' | 'enter_new' | 'confirm_new';

type PinSetupModalProps = {
  visible: boolean;
  mode: PinFlowMode;
  existingPinLength: PinLength | null;
  onClose: () => void;
  onSetupPin: (pin: string) => Promise<void>;
  onVerifyCurrentPin: (pin: string) => Promise<boolean>;
  onChangePin: (currentPin: string, nextPin: string) => Promise<void>;
  onDisablePin: (currentPin: string) => Promise<void>;
};

export function PinSetupModal({
  visible,
  mode,
  existingPinLength,
  onClose,
  onSetupPin,
  onVerifyCurrentPin,
  onChangePin,
  onDisablePin,
}: PinSetupModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const initialStep: PinFlowStep = mode === 'setup' ? 'enter_new' : 'verify_current';

  const [step, setStep] = useState<PinFlowStep>(initialStep);
  const [selectedLength, setSelectedLength] = useState<PinLength>(existingPinLength ?? 4);
  const [pin, setPin] = useState('');
  const [verifiedCurrentPin, setVerifiedCurrentPin] = useState('');
  const [firstNewPin, setFirstNewPin] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleLengthChange(nextLength: PinLength) {
    if (isBusy || step !== 'enter_new') return;
    setSelectedLength(nextLength);
    setPin('');
    setFirstNewPin('');
    setError(null);
  }

  async function handleComplete(entered: string) {
    if (isBusy) return;
    setError(null);

    if (step === 'verify_current') {
      setIsBusy(true);
      try {
        if (mode === 'disable') {
          await onDisablePin(entered);
          onClose();
          return;
        }
        const ok = await onVerifyCurrentPin(entered);
        if (!ok) {
          setPin('');
          setError('Current PIN is incorrect.');
          return;
        }
        setVerifiedCurrentPin(entered);
        setPin('');
        setStep('enter_new');
      } catch (cause) {
        setPin('');
        setError(cause instanceof Error ? cause.message : 'Unable to verify PIN.');
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (step === 'enter_new') {
      setFirstNewPin(entered);
      setPin('');
      setStep('confirm_new');
      return;
    }

    if (entered !== firstNewPin) {
      setPin('');
      setFirstNewPin('');
      setStep('enter_new');
      setError('PINs did not match. Enter your new PIN again.');
      return;
    }

    setIsBusy(true);
    try {
      if (mode === 'change') {
        await onChangePin(verifiedCurrentPin, entered);
      } else {
        await onSetupPin(entered);
      }
      onClose();
    } catch (cause) {
      setPin('');
      setFirstNewPin('');
      setStep('enter_new');
      setError(cause instanceof Error ? cause.message : 'Unable to save PIN.');
    } finally {
      setIsBusy(false);
    }
  }

  const activeLength: PinLength =
    step === 'verify_current' ? (existingPinLength ?? 4) : selectedLength;

  const title =
    mode === 'disable'
      ? 'Disable app lock'
      : mode === 'change'
        ? 'Change PIN'
        : 'Set up app lock';

  const subtitle =
    step === 'verify_current'
      ? mode === 'disable'
        ? `Enter your current ${activeLength}-digit PIN to turn off app lock.`
        : `Enter your current ${activeLength}-digit PIN to continue.`
      : step === 'enter_new'
        ? `Enter a ${selectedLength}-digit PIN.`
        : `Re-enter your ${selectedLength}-digit PIN to confirm.`;

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!isBusy) onClose();
      }}>
      <ThemedView style={styles.screen}>
        <SafeAreaView style={styles.screen}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText type="heading">{title}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {subtitle}
                </ThemedText>
              </View>
              <Pressable
                onPress={onClose}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: theme.backgroundElement },
                  pressed && styles.pressed,
                  isBusy && styles.disabled,
                ]}>
                <ThemedText type="heading" themeColor="textSecondary">
                  ×
                </ThemedText>
              </Pressable>
            </View>

            {step === 'enter_new' && (
              <View style={styles.lengthRow}>
                {ALLOWED_PIN_LENGTHS.map((len) => {
                  const selected = selectedLength === len;
                  return (
                    <Pressable
                      key={len}
                      onPress={() => handleLengthChange(len)}
                      disabled={isBusy}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: isBusy }}
                      style={({ pressed }) => [
                        styles.lengthChip,
                        {
                          backgroundColor: selected ? theme.primary : theme.backgroundElement,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText
                        type="smallBold"
                        themeColor={selected ? 'primaryForeground' : 'text'}>
                        {len}-digit PIN
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.padWrap}>
              <PinPad
                value={pin}
                length={activeLength}
                disabled={isBusy}
                onChange={(next) => {
                  setPin(next);
                  if (error) setError(null);
                }}
                onComplete={(completed) => {
                  void handleComplete(completed);
                }}
              />
            </View>

            <View style={styles.feedback}>
              {isBusy ? (
                <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
                  Saving securely…
                </ThemedText>
              ) : error ? (
                <ThemedText
                  type="small"
                  themeColor="destructive"
                  accessibilityRole="alert"
                  style={styles.errorText}>
                  {error}
                </ThemedText>
              ) : (
                <ThemedText type="small" themeColor="textSecondary" style={styles.noteText}>
                  Your PIN is hashed with a random salt and stored in your device&apos;s secure keystore—never in plain text or backups.
                </ThemedText>
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: { flex: 1, gap: Spacing.one },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lengthRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  lengthChip: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  padWrap: {
    paddingTop: Spacing.two,
  },
  feedback: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    textAlign: 'center',
  },
  noteText: {
    textAlign: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
});
