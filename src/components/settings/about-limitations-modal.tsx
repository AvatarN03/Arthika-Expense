import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AboutLimitationsModalProps = {
  version: string;
  onClose: () => void;
};

type DisclosureSection = {
  icon: AppIconName;
  title: string;
  points: readonly [string, string];
};

const DISCLOSURES: readonly DisclosureSection[] = [
  {
    icon: 'bank',
    title: 'Local-first storage & data loss',
    points: [
      'Data stays on this device in SQLite (arthika.db).',
      'Back up before uninstalling or clearing storage.',
    ],
  },
  {
    icon: 'adjustment',
    title: 'Manual balances & fixed EMIs',
    points: [
      'Balances reflect manual entries, not live bank feeds.',
      'EMIs track fixed installments without auto-pay.',
    ],
  },
  {
    icon: 'lock',
    title: 'Unencrypted backups & lock secrets',
    points: [
      'JSON backups are plain-text — store them safely.',
      'PIN, biometrics, and auto-lock stay on this device.',
    ],
  },
];

/**
 * Two-thirds bottom drawer showing ARTHIKA's offline ownership guarantees and
 * current limitations in alternating green and neutral cards.
 */
export function AboutLimitationsModal({ version, onClose }: AboutLimitationsModalProps) {
  const theme = useTheme();

  return (
    <BottomDrawerSheet
      visible
      title="Local data & limitations"
      subtitle={`ARTHIKA v${version} · Offline-first`}
      onClose={onClose}>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}>
        {DISCLOSURES.map((item, index) => {
          const isEven = index % 2 === 0;
          return (
            <View
              key={item.title}
              style={[
                styles.card,
                {
                  backgroundColor: isEven
                    ? theme.backgroundSelected
                    : theme.backgroundElement,
                  borderColor: theme.border,
                },
              ]}>
              <View style={styles.cardHeader}>
                <AppIcon
                  name={item.icon}
                  size={16}
                  colorKey={isEven ? 'primary' : 'textSecondary'}
                />
                <ThemedText type="smallBold" style={styles.cardTitle}>
                  {item.title}
                </ThemedText>
              </View>
              <View style={styles.pointsList}>
                {item.points.map((point) => (
                  <View key={point} style={styles.pointRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      •
                    </ThemedText>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={styles.cardBody}>
                      {point}
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  body: {
    padding: Spacing.three,
    gap: Spacing.two + 2,
    paddingBottom: Spacing.four,
  },
  card: {
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.one + 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardTitle: {
    flex: 1,
  },
  cardBody: {
    flex: 1,
    lineHeight: 19,
  },
  pointsList: {
    gap: 4,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
});
