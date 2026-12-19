import { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { ThemedView } from '../themed-view';
import { AppIcon } from './app-icon';

type ModalHeaderProps = {
  title: string;
  subtitle?: string;
  titleType?: 'heading' | 'title';
  leading?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  closeAccessibilityLabel?: string;
};

/** Consistent modal header with optional leading icon/badge and 44dp close button. */
export function ModalHeader({
  title,
  subtitle,
  titleType = 'heading',
  leading,
  onClose,
  closeDisabled = false,
  closeAccessibilityLabel = 'Close',
}: ModalHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {leading}
        <View style={styles.headerText}>
          <ThemedText type={titleType} numberOfLines={2}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
      </View>
      {onClose && (
        <Pressable
          onPress={onClose}
          disabled={closeDisabled}
          accessibilityRole="button"
          accessibilityLabel={closeAccessibilityLabel}
          style={({ pressed }) => [
            styles.closeButton,
            { backgroundColor: theme.backgroundElement },
            pressed && !closeDisabled && styles.pressed,
            closeDisabled && styles.disabled,
          ]}>
          <AppIcon name="close" size={18} colorKey="textSecondary" />
        </Pressable>
      )}
    </View>
  );
}

type ModalFormScaffoldProps = ModalHeaderProps & {
  children: ReactNode;
  keyboardAvoiding?: boolean;
  maxWidth?: number;
};

/**
 * Shared safe-area, theme-background, keyboard-avoiding scroll container and
 * header for sheet/form modals.
 */
export function ModalFormScaffold({
  children,
  keyboardAvoiding = true,
  maxWidth = 600,
  ...headerProps
}: ModalFormScaffoldProps) {
  const scrollContent = (
    <ScrollView
      contentContainerStyle={[styles.content, { maxWidth }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <ModalHeader {...headerProps} />
      {children}
    </ScrollView>
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        {keyboardAvoiding ? (
          <KeyboardAvoidingView
            behavior={
              Platform.OS === 'ios'
                ? 'padding'
                : Platform.OS === 'android'
                  ? 'height'
                  : undefined
            }
            style={styles.screen}>
            {scrollContent}
          </KeyboardAvoidingView>
        ) : (
          scrollContent
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
    minWidth: 0,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});
