import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PinPad } from '@/components/security/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Spacing } from '@/constants/theme';
import { ALLOWED_PIN_LENGTHS, type PinLength } from '@/domain/app-lock';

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
    <BottomDrawerSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      closeDisabled={isBusy}
      onClose={onClose}>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {step === 'enter_new' && (
          <View style={styles.lengthRow}>
            {ALLOWED_PIN_LENGTHS.map((len) => {
              const selected = selectedLength === len;
              return (
                <SelectableChip
                  key={len}
                  label={`${len}-digit PIN`}
                  selected={selected}
                  disabled={isBusy}
                  accessibilityRole="radio"
                  onPress={() => handleLengthChange(len)}
                />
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
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two + 2,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  lengthRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  padWrap: {
    paddingTop: Spacing.one,
  },
  feedback: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  errorText: {
    textAlign: 'center',
  },
  noteText: {
    textAlign: 'center',
  },
});
