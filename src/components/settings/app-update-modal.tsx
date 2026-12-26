import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import type { AppUpdateRelease } from '@/domain/app-update';
import { useTheme } from '@/hooks/use-theme';

type AppUpdateModalProps = {
  visible: boolean;
  currentVersion: string;
  release: AppUpdateRelease | null;
  onDownload: (release: AppUpdateRelease) => void;
  onClose: () => void;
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
 * Bottom drawer prompting the user to install a newer APK release,
 * showing formatted release notes and a clear local-data preservation note.
 */
export function AppUpdateModal({
  visible,
  currentVersion,
  release,
  onDownload,
  onClose,
}: AppUpdateModalProps) {
  const theme = useTheme();

  return (
    <BottomDrawerSheet
      visible={visible && release !== null}
      title="Update available"
      heightPct="66.67%"
      onClose={onClose}>
      {release && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <Card
            style={[
              styles.versionCard,
              { backgroundColor: theme.backgroundSelected, borderColor: theme.primary },
            ]}>
            <ThemedText type="label" themeColor="primary">
              New version available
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
              Installing this update over your existing app keeps your SQLite database and settings intact. As an extra precaution, you can export a backup in Settings → Data first.
            </ThemedText>
          </View>

          <View style={styles.actions}>
            <Button
              label={release.apkDownloadUrl ? 'Download & install APK' : 'Open release page'}
              onPress={() => onDownload(release)}
            />
            <Button label="Later" variant="secondary" onPress={onClose} />
          </View>
        </ScrollView>
      )}
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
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
  actions: {
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
});
