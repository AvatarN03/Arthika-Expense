import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import type { AppUpdateRelease } from '@/domain/app-update';
import { useTheme } from '@/hooks/use-theme';

type AppUpdateModalProps = {
  visible: boolean;
  currentVersion: string;
  release: AppUpdateRelease | null;
  onDownload: (release: AppUpdateRelease) => void;
  onClose: () => void;
};

/**
 * Bottom drawer prompting the user to install a newer GitHub Release APK,
 * showing release notes and a clear local-data preservation note.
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
              New version found on GitHub
            </ThemedText>
            <ThemedText type="title">
              {`v${currentVersion} → v${release.version}`}
            </ThemedText>
          </Card>

          <View style={styles.section}>
            <ThemedText type="smallBold">What&apos;s new</ThemedText>
            <Card style={styles.notesCard}>
              <ThemedText type="small" themeColor="textSecondary">
                {release.releaseNotes || 'Bug fixes, polish, and improvements.'}
              </ThemedText>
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
    gap: Spacing.one,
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
