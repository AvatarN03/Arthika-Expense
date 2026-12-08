import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

type AboutLimitationsModalProps = {
  version: string;
  onClose: () => void;
};

type DisclosureSection = {
  title: string;
  body: string;
};

const DISCLOSURES: readonly DisclosureSection[] = [
  {
    title: 'Local-first storage & data loss',
    body: 'All sources, transactions, EMIs, and preferences stay on this device inside local SQLite storage (arthika.db). ARTHIKA has no cloud account or automatic sync, so uninstalling the app, clearing app storage, or losing the device permanently erases local records unless you export a backup.',
  },
  {
    title: 'Manual balances & fixed EMIs',
    body: 'Balances represent manually entered records rather than live bank feeds. Recurring EMIs model fixed monthly installment amounts and mark due obligations locally—they do not compute variable interest rates or execute automatic bank payments.',
  },
  {
    title: 'Unencrypted backups & lock secrets',
    body: 'Backup exports create plain-text JSON files containing your financial ledger so you keep full portability. Keep exported files safe. PINs, biometric lock state, and auto-lock secrets are intentionally excluded from backups and stay bound to each device.',
  },
  {
    title: 'Native vs. web differences',
    body: 'iOS and Android builds support hardware-backed SecureStore PIN storage, biometric unlock, and local reminder notifications. Web preview keeps a separate browser database and cannot use native biometric hardware or push/local notification scheduling.',
  },
];

/**
 * Displays ARTHIKA version metadata, offline ownership guarantees, and current MVP limitations.
 */
export function AboutLimitationsModal({ version, onClose }: AboutLimitationsModalProps) {
  const reducedMotion = useReducedMotion();

  return (
    <Modal
      visible
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <ThemedView style={styles.screen}>
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.header}>
              <ThemedText type="title">About ARTHIKA</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Version {version} · Offline-first personal expense tracker
              </ThemedText>
            </View>

            <View style={styles.sections}>
              {DISCLOSURES.map((item) => (
                <Card key={item.title} style={styles.card}>
                  <ThemedText type="smallBold">{item.title}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.body}
                  </ThemedText>
                </Card>
              ))}
            </View>

            <View style={styles.footer}>
              <Button label="Close" onPress={onClose} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.one,
  },
  sections: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.one,
  },
  footer: {
    paddingTop: Spacing.two,
  },
});
