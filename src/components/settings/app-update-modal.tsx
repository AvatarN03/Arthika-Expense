import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import type { AppUpdateRelease } from '@/domain/app-update';
import { useTheme } from '@/hooks/use-theme';

export type AppUpdateFeedback = {
  tone: 'positive' | 'destructive';
  message: string;
};

type AppUpdateModalProps = {
  visible: boolean;
  currentVersion: string;
  release: AppUpdateRelease | null;
  required?: boolean;
  onDownload: (release: AppUpdateRelease) => void;
  onClose?: () => void;
  onExportBackup?: () => void;
  isExportingBackup?: boolean;
  feedback?: AppUpdateFeedback | null;
};

/** Renders inline `**bold**` and `` `code` `` spans without external dependencies. */
function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <ThemedText key={key} type="smallBold">
          {part.slice(2, -2)}
        </ThemedText>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <ThemedText key={key} type="small" style={styles.inlineCode}>
          {part.slice(1, -1)}
        </ThemedText>
      );
    }
    return part;
  });
}

function ReleaseNotesMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let hasContent = false;

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <ThemedText
          key={`h-${index}`}
          type="smallBold"
          style={hasContent ? styles.mdHeadingSpaced : undefined}>
          {headingMatch[1].trim()}
        </ThemedText>,
      );
      hasContent = true;
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      blocks.push(
        <View key={`b-${index}`} style={styles.mdBulletRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.mdBulletDot}>
            •
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.mdBulletText}>
            {renderInlineMarkdown(bulletMatch[1].trim(), `b-${index}`)}
          </ThemedText>
        </View>,
      );
      hasContent = true;
      return;
    }

    blocks.push(
      <ThemedText key={`p-${index}`} type="small" themeColor="textSecondary">
        {renderInlineMarkdown(line, `p-${index}`)}
      </ThemedText>,
    );
    hasContent = true;
  });

  return <>{blocks}</>;
}

/**
 * Prompts the user to install a newer APK release, showing formatted release
 * notes and a local-data preservation note.
 *
 * When `required` is `true`, renders as a non-dismissible full-screen gate
 * (no close/Later button, Android back blocked) until the user installs the
 * newer version.
 */
export function AppUpdateModal({
  visible,
  currentVersion,
  release,
  required = false,
  onDownload,
  onClose,
  onExportBackup,
  isExportingBackup = false,
  feedback = null,
}: AppUpdateModalProps) {
  const theme = useTheme();
  const scheme = useResolvedColorScheme();
  const isOpen = visible && release !== null;

  const content = release ? (
    <>
      {required && (
        <View style={styles.requiredHeader}>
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
          <ThemedText type="title">Update required</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Install the latest version of ARTHIKA to continue using the app.
          </ThemedText>
        </View>
      )}

      <Card
        style={[
          styles.versionCard,
          { backgroundColor: theme.backgroundSelected, borderColor: theme.primary },
        ]}>
        <ThemedText type="label" themeColor="primary">
          {required ? 'Required update available' : 'New version available'}
        </ThemedText>
        <ThemedText type="title">
          {`v${currentVersion} → v${release.version}`}
        </ThemedText>
      </Card>

      <View style={styles.section}>
        <ThemedText type="smallBold">What&apos;s new</ThemedText>
        <Card style={styles.notesCard}>
          <ReleaseNotesMarkdown
            markdown={release.releaseNotes || 'Bug fixes, polish, and improvements.'}
          />
        </Card>
      </View>

      <View
        style={[
          styles.safetyBox,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}>
        <ThemedText type="label" themeColor="primary">
          Your local data stays safe
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {onExportBackup
            ? 'Installing this update over your existing app keeps your SQLite database and settings intact. You can also export a backup below first.'
            : 'Installing this update over your existing app keeps your SQLite database and settings intact. As an extra precaution, you can export a backup in Settings → Data first.'}
        </ThemedText>
      </View>

      {feedback && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.feedbackBox,
            {
              backgroundColor: theme.backgroundElement,
              borderColor:
                feedback.tone === 'destructive' ? theme.destructive : theme.primary,
            },
          ]}>
          <ThemedText
            type="small"
            themeColor={feedback.tone === 'destructive' ? 'destructive' : 'primary'}>
            {feedback.message}
          </ThemedText>
        </View>
      )}

      <View style={styles.actions}>
        <Button
          label={release.apkDownloadUrl ? 'Download & install APK' : 'Open release page'}
          onPress={() => onDownload(release)}
        />
        {onExportBackup && (
          <Button
            label={isExportingBackup ? 'Exporting backup…' : 'Export backup first'}
            variant="secondary"
            disabled={isExportingBackup}
            onPress={onExportBackup}
          />
        )}
        {!required && onClose && (
          <Button label="Later" variant="secondary" onPress={onClose} />
        )}
      </View>
    </>
  ) : null;

  if (required) {
    return (
      <Modal
        visible={isOpen}
        transparent={false}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          // Intentionally blocked: user must install the required update.
        }}>
        <ThemedView style={styles.requiredScreen}>
          <SafeAreaView style={styles.requiredSafeArea} edges={['top', 'bottom']}>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.requiredContent}
              showsVerticalScrollIndicator={false}>
              {content}
            </ScrollView>
          </SafeAreaView>
        </ThemedView>
      </Modal>
    );
  }

  return (
    <BottomDrawerSheet
      visible={isOpen}
      title="Update available"
      heightPct="66.67%"
      onClose={onClose ?? (() => {})}>
      {content && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          {content}
        </ScrollView>
      )}
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  requiredScreen: { flex: 1 },
  requiredSafeArea: { flex: 1 },
  requiredContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
  requiredHeader: {
    gap: Spacing.one + 2,
    marginBottom: Spacing.one,
  },
  logo: {
    width: 148,
    height: 36,
    marginBottom: Spacing.one,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  versionCard: {
    gap: 4,
    borderWidth: 1,
  },
  section: {
    gap: Spacing.one + 2,
  },
  notesCard: {
    gap: Spacing.one + 2,
  },
  mdHeadingSpaced: {
    marginTop: Spacing.two,
  },
  mdBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    paddingLeft: Spacing.one,
  },
  mdBulletDot: {
    lineHeight: 20,
  },
  mdBulletText: {
    flex: 1,
    minWidth: 0,
  },
  inlineCode: {
    fontFamily: FontFamilies.semibold,
  },
  safetyBox: {
    gap: 4,
    padding: Spacing.three,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  feedbackBox: {
    padding: Spacing.three,
    borderRadius: Radii.medium,
    borderWidth: 1,
  },
  actions: {
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
});
