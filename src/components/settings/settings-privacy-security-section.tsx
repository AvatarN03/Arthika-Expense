import { Switch, View } from 'react-native';

import { type PinFlowMode } from '@/components/security/pin-setup-modal';
import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { SelectableChip } from '@/components/ui/selectable-chip';
import {
  AUTO_LOCK_LABELS,
  AUTO_LOCK_POLICIES,
  type AutoLockPolicy,
} from '@/domain/app-lock';
import { useTheme } from '@/hooks/use-theme';

type SettingsPrivacySecuritySectionProps = {
  isPrivacyEnabled: boolean;
  privacyError: string | null;
  onTogglePrivacy: (nextValue: boolean) => void;
  isAppLockSupported: boolean;
  hasPin: boolean;
  pinLength: number | null;
  biometricsEnabled: boolean;
  biometricStatus: { available: boolean; label: string };
  autoLockPolicy: AutoLockPolicy;
  isUpdatingBiometrics: boolean;
  isUpdatingAutoLock: boolean;
  securityFeedback: string | null;
  onOpenPinFlow: (mode: PinFlowMode) => void;
  onToggleBiometrics: (nextValue: boolean) => void;
  onSelectAutoLock: (policy: AutoLockPolicy) => void;
  onLockNow: () => void;
};

/**
 * Privacy mode and device security (PIN, biometrics, auto-lock) sections for Settings.
 */
export function SettingsPrivacySecuritySection({
  isPrivacyEnabled,
  privacyError,
  onTogglePrivacy,
  isAppLockSupported,
  hasPin,
  pinLength,
  biometricsEnabled,
  biometricStatus,
  autoLockPolicy,
  isUpdatingBiometrics,
  isUpdatingAutoLock,
  securityFeedback,
  onOpenPinFlow,
  onToggleBiometrics,
  onSelectAutoLock,
  onLockNow,
}: SettingsPrivacySecuritySectionProps) {
  const theme = useTheme();

  return (
    <>
      <View style={settingsSharedStyles.section}>
        <SectionHeader title="Privacy" />
        <Card style={settingsSharedStyles.group}>
          <SettingRow
            title="Privacy mode"
            subtitle="Mask amounts on screen and in notifications"
            icon="eye-off"
            trailing={
              <Switch
                value={isPrivacyEnabled}
                onValueChange={onTogglePrivacy}
                trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
                thumbColor={theme.switchThumb}
                accessibilityLabel="Privacy mode"
              />
            }
          />
          {privacyError && (
            <ThemedText
              type="small"
              themeColor="destructive"
              style={settingsSharedStyles.feedbackText}
              accessibilityRole="alert">
              {privacyError}
            </ThemedText>
          )}
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={settingsSharedStyles.caveatText}>
            Privacy mode hides amounts on screen (not encryption). Reminder
            notifications also hide amounts whenever Privacy mode or App lock is
            enabled.
          </ThemedText>
        </Card>
      </View>

      <View style={settingsSharedStyles.section}>
        <SectionHeader title="Security" />
        <Card style={settingsSharedStyles.group}>
          <SettingRow
            title="App lock"
            icon="lock"
            subtitle={
              !isAppLockSupported
                ? 'Requires mobile keystore (unavailable on web)'
                : hasPin
                  ? `Protected with a ${pinLength}-digit PIN`
                  : 'Require a 4- or 6-digit PIN to open'
            }
            trailing={
              <Switch
                value={hasPin}
                onValueChange={(nextValue) => {
                  if (!isAppLockSupported) return;
                  onOpenPinFlow(nextValue ? 'setup' : 'disable');
                }}
                disabled={!isAppLockSupported}
                trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
                thumbColor={theme.switchThumb}
                accessibilityLabel="App lock"
              />
            }
          />
          <SettingRow
            title="Biometrics"
            separated
            disabled={!isAppLockSupported || !hasPin || !biometricStatus.available}
            subtitle={
              !isAppLockSupported
                ? 'Requires mobile device'
                : !hasPin
                  ? 'Enable app lock first'
                  : !biometricStatus.available
                    ? biometricStatus.label
                    : `${biometricStatus.label} with PIN fallback`
            }
            trailing={
              <Switch
                value={biometricsEnabled && biometricStatus.available}
                onValueChange={onToggleBiometrics}
                trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
                thumbColor={theme.switchThumb}
                accessibilityLabel="Biometrics"
                disabled={
                  !isAppLockSupported ||
                  !hasPin ||
                  !biometricStatus.available ||
                  isUpdatingBiometrics
                }
              />
            }
          />
          <View
            style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
            <ThemedText type="smallBold">Auto-lock</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {hasPin
                ? `Locks ${AUTO_LOCK_LABELS[autoLockPolicy].toLowerCase()} when backgrounded`
                : 'Enable app lock to choose a timeout'}
            </ThemedText>
            <View style={settingsSharedStyles.chipRow}>
              {AUTO_LOCK_POLICIES.map((policy) => (
                <SelectableChip
                  key={policy}
                  label={AUTO_LOCK_LABELS[policy]}
                  selected={hasPin && autoLockPolicy === policy}
                  disabled={!isAppLockSupported || !hasPin || isUpdatingAutoLock}
                  accessibilityRole="radio"
                  onPress={() => onSelectAutoLock(policy)}
                />
              ))}
            </View>
          </View>
          <SettingRow
            title="Change PIN"
            subtitle={hasPin ? 'Update your app PIN' : 'Enable app lock first'}
            separated
            disabled={!isAppLockSupported || !hasPin}
            onPress={() => onOpenPinFlow('change')}
          />
          {hasPin && (
            <SettingRow
              title="Lock now"
              subtitle="Require PIN or biometrics immediately"
              separated
              onPress={onLockNow}
            />
          )}
          {securityFeedback && (
            <ThemedText
              type="small"
              themeColor="warning"
              style={settingsSharedStyles.feedbackText}
              accessibilityRole="alert">
              {securityFeedback}
            </ThemedText>
          )}
        </Card>
      </View>
    </>
  );
}
