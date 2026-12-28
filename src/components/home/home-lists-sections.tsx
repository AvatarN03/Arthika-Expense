import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing, type ThemeColor } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { PersonalReminder } from '@/database/repositories/reminders';
import type { Transaction } from '@/database/repositories/transactions';
import type { UpcomingEmiPreviewResult } from '@/domain/spending-summary';
import {
  getTransactionAccentColor,
  getTransactionAmountColor,
  getTransactionTitle,
  getTransactionTypeTag,
} from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatIsoDateShort, formatYyyyMmDdShort, localTodayYyyyMmDd } from '@/lib/date';

export function HomeQuickSetup() {
  const theme = useTheme();
  const setupItems: {
    key: string;
    icon: AppIconName;
    color: ThemeColor;
    title: string;
    subtitle: string;
    onPress: () => void;
  }[] = [
    {
      key: 'sources',
      icon: 'bank',
      color: 'primary',
      title: 'Add a money source',
      subtitle: 'Track a bank account, physical cash, or wallet',
      onPress: () => router.push('/sources'),
    },
    {
      key: 'emis',
      icon: 'calendar',
      color: 'primary',
      title: 'Manage due & reminders',
      subtitle: 'Track EMIs, bills, and collect / pay reminders',
      onPress: () => router.push('/due'),
    },
    {
      key: 'settings',
      icon: 'settings',
      color: 'primary',
      title: 'Preferences & security',
      subtitle: 'Currency, theme, notifications, and app lock',
      onPress: () => router.push('/settings'),
    },
  ];

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Quick setup"
        subtitle="Add a source first, or jump straight to due items and settings."
      />
      <Card style={styles.groupCard}>
        {setupItems.map((item, index) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.setupRow,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              },
              pressed && styles.pressed,
            ]}>
            <IconBadge name={item.icon} size={36} colorKey={item.color} />
            <View style={styles.rowDetails}>
              <ThemedText type="smallBold">{item.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {item.subtitle}
              </ThemedText>
            </View>
            <AppIcon name="chevron-right" size={16} colorKey="textSecondary" />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

type HomeUpcomingEmisSectionProps = {
  preview: UpcomingEmiPreviewResult;
  reminders?: readonly PersonalReminder[];
  totalReminderCount?: number;
  sourceNameById: ReadonlyMap<string, string>;
  horizonEndDate: string;
};

export function HomeUpcomingEmisSection({
  preview,
  reminders = [],
  totalReminderCount,
  sourceNameById,
  horizonEndDate,
}: HomeUpcomingEmisSectionProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();

  if (preview.items.length === 0 && reminders.length === 0) return null;

  const todayStr = localTodayYyyyMmDd();
  const remainingEmis = Math.max(0, preview.totalCount - preview.items.length);
  const remainingReminders = Math.max(
    0,
    (totalReminderCount ?? reminders.length) - reminders.length,
  );
  const remainingTotal = remainingEmis + remainingReminders;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Upcoming"
        accessory={
          <Pressable
            onPress={() => router.push('/due')}
            accessibilityRole="button"
            accessibilityLabel="View all due items"
            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
            <ThemedText type="linkPrimary">View all</ThemedText>
          </Pressable>
        }
      />
      <View style={styles.cardList}>
        {reminders.map((rem) => {
          const isOverdue = rem.dueDate < todayStr;
          const isToday = rem.dueDate === todayStr;
          const isCollect = rem.direction === 'collect';
          const statusText = isOverdue
            ? 'Overdue'
            : isToday
              ? 'Due today'
              : `Due ${formatYyyyMmDdShort(rem.dueDate)}`;
          const iconColor: ThemeColor = isOverdue
            ? 'destructive'
            : isToday
              ? 'warning'
              : isCollect
                ? 'positive'
                : 'primary';
          return (
            <Pressable
              key={`rem-${rem.id}`}
              onPress={() => router.push('/due')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.activityCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <IconBadge
                name={isCollect ? 'income' : 'expense'}
                size={36}
                colorKey={iconColor}
              />
              <View style={styles.rowDetails}>
                <View style={styles.rowTitleLine}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {rem.title}
                  </ThemedText>
                  {(isOverdue || isToday) && (
                    <StatusBadge
                      label={isOverdue ? 'Overdue' : 'Due today'}
                      tone={isOverdue ? 'destructive' : 'warning'}
                      compact
                    />
                  )}
                </View>
                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                  {`${isCollect ? 'Collect' : 'Pay'} · ${statusText}`}
                </ThemedText>
              </View>
              {rem.amountMinor !== null && (
                <ThemedText
                  type="smallBold"
                  themeColor={isCollect ? 'positive' : 'text'}
                  style={styles.tabularAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                  {formatAmount(rem.amountMinor, rem.currencyCode)}
                </ThemedText>
              )}
            </Pressable>
          );
        })}
        {preview.items.map((item) => {
          const statusText =
            item.status === 'overdue'
              ? 'Overdue'
              : item.status === 'due-today'
                ? 'Due today'
                : `Due ${formatYyyyMmDdShort(item.dueDate)}`;
          const sourceName = sourceNameById.get(item.sourceId);
          const iconColor: ThemeColor =
            item.status === 'overdue'
              ? 'destructive'
              : item.status === 'due-today'
                ? 'warning'
                : 'primary';
          return (
            <Pressable
              key={`${item.scheduleId}-${item.occurrenceNumber}`}
              onPress={() => router.push('/due')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.activityCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <IconBadge name="calendar" size={36} colorKey={iconColor} />
              <View style={styles.rowDetails}>
                <View style={styles.rowTitleLine}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {item.scheduleName}
                  </ThemedText>
                  {item.status !== 'upcoming' && (
                    <StatusBadge
                      label={item.status === 'overdue' ? 'Overdue' : 'Due today'}
                      tone={item.status === 'overdue' ? 'destructive' : 'warning'}
                    />
                  )}
                </View>
                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                  {sourceName ? `${statusText} · ${sourceName}` : statusText}
                </ThemedText>
              </View>
              <ThemedText
                type="smallBold"
                style={styles.tabularAmount}
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {formatAmount(item.amountMinor, item.currencyCode)}
              </ThemedText>
            </Pressable>
          );
        })}
        {remainingTotal > 0 && (
          <ThemedText type="label" themeColor="textSecondary">
            {`+${remainingTotal} more due by ${formatYyyyMmDdShort(horizonEndDate)}`}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

type HomeRecentActivitySectionProps = {
  recent: readonly Transaction[];
  sourceNameById: ReadonlyMap<string, string>;
  sourceCurrencyById: ReadonlyMap<string, string>;
  preferredCurrency: string;
  onSelectTransaction: (id: string) => void;
};

export function HomeRecentActivitySection({
  recent,
  sourceNameById,
  sourceCurrencyById,
  preferredCurrency,
  onSelectTransaction,
}: HomeRecentActivitySectionProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatSignedAmount } = usePrivacy();

  if (recent.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Recent Activity"
        accessory={
          <Pressable
            onPress={() => router.push('/activity')}
            accessibilityRole="button"
            accessibilityLabel="View all activity"
            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
            <ThemedText type="linkPrimary">See all</ThemedText>
          </Pressable>
        }
      />
      <View style={styles.cardList}>
        {recent.map((activity) => {
          const iconColor = getTransactionAccentColor(activity);
          const amountColor = getTransactionAmountColor(activity);
          const sourceName = sourceNameById.get(activity.sourceId);
          return (
            <Pressable
              key={activity.id}
              onPress={() => onSelectTransaction(activity.id)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.activityCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <IconBadge name={activity.type} size={36} colorKey={iconColor} />
              <View style={styles.rowDetails}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {getTransactionTitle(activity)}
                </ThemedText>
                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                  {`${sourceName ? `${sourceName} · ` : ''}${formatIsoDateShort(activity.occurredAt)}`}
                </ThemedText>
              </View>
              <View style={styles.amountCol}>
                <ThemedText
                  type="smallBold"
                  themeColor={amountColor}
                  style={styles.tabularAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                  {formatSignedAmount(
                    activity.amountMinor,
                    sourceCurrencyById.get(activity.sourceId) ?? preferredCurrency,
                    activity.direction === 'debit' ? '−' : '+',
                  )}
                </ThemedText>
                {activity.isVoided ? (
                  <StatusBadge label="Voided" tone="destructive" compact />
                ) : (
                  <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                    {getTransactionTypeTag(activity)}
                  </ThemedText>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  groupCard: { padding: 0, gap: 0 },
  setupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 64,
  },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.one },
  cardList: { gap: Spacing.two },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    minHeight: 62,
  },
  rowDetails: { flex: 1, minWidth: 0, gap: 2 },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  amountCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.78 },
});
