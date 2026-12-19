import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Radii, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';

export type AppIconName =
  | 'home'
  | 'list'
  | 'bank'
  | 'cash'
  | 'wallet'
  | 'card'
  | 'expense'
  | 'income'
  | 'transfer'
  | 'adjustment'
  | 'add'
  | 'swap'
  | 'sync'
  | 'bell'
  | 'eye'
  | 'eye-off'
  | 'search'
  | 'filter'
  | 'calendar'
  | 'lock'
  | 'fingerprint'
  | 'settings'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'chevron-up'
  | 'arrow-right'
  | 'close'
  | 'backspace'
  | 'info'
  | 'chart'
  | 'category'
  | 'more';

const ICON_MAP = {
  home: { ios: 'house', android: 'home', web: 'home', glyph: 'H' },
  list: { ios: 'list.bullet', android: 'list', web: 'list', glyph: '≡' },
  bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance', glyph: 'B' },
  cash: { ios: 'banknote', android: 'payments', web: 'payments', glyph: '¤' },
  wallet: { ios: 'wallet.bifold', android: 'account_balance_wallet', web: 'account_balance_wallet', glyph: 'W' },
  card: { ios: 'creditcard', android: 'credit_card', web: 'credit_card', glyph: '▭' },
  expense: { ios: 'arrow.up.right', android: 'north_east', web: 'north_east', glyph: '↗' },
  income: { ios: 'arrow.down.left', android: 'south_west', web: 'south_west', glyph: '↙' },
  transfer: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz', glyph: '⇄' },
  adjustment: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune', glyph: '≈' },
  add: { ios: 'plus', android: 'add', web: 'add', glyph: '+' },
  swap: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz', glyph: '⇄' },
  sync: { ios: 'arrow.trianglehead.2.clockwise', android: 'sync', web: 'sync', glyph: '↻' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications', glyph: '!' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility', glyph: 'O' },
  'eye-off': { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off', glyph: '—' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search', glyph: '?' },
  filter: { ios: 'line.3.horizontal.decrease', android: 'filter_list', web: 'filter_list', glyph: '=' },
  calendar: { ios: 'calendar', android: 'event', web: 'event', glyph: 'C' },
  lock: { ios: 'lock', android: 'lock', web: 'lock', glyph: 'L' },
  fingerprint: { ios: 'touchid', android: 'fingerprint', web: 'fingerprint', glyph: '◎' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings', glyph: 'S' },
  'chevron-left': { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left', glyph: '‹' },
  'chevron-right': { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right', glyph: '›' },
  'chevron-down': { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down', glyph: '▾' },
  'chevron-up': { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up', glyph: '▴' },
  'arrow-right': { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward', glyph: '→' },
  close: { ios: 'xmark', android: 'close', web: 'close', glyph: '×' },
  backspace: { ios: 'delete.left', android: 'backspace', web: 'backspace', glyph: '⌫' },
  info: { ios: 'info.circle', android: 'info', web: 'info', glyph: 'i' },
  chart: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart', glyph: '▊' },
  category: { ios: 'tag', android: 'label', web: 'label', glyph: '#' },
  more: { ios: 'ellipsis', android: 'more_vert', web: 'more_vert', glyph: '⋮' },
} as const;

type AppIconProps = {
  name: AppIconName;
  size?: number;
  colorKey?: ThemeColor;
};

/** Cross-platform semantic icon built on `expo-symbols` with deterministic text fallback. */
export function AppIcon({ name, size = 18, colorKey = 'primary' }: AppIconProps) {
  const theme = useTheme();
  const spec = ICON_MAP[name];

  return (
    <SymbolView
      name={{
        ios: spec.ios,
        android: spec.android,
        web: spec.web,
      }}
      size={size}
      tintColor={theme[colorKey]}
      fallback={
        <ThemedText type="smallBold" themeColor={colorKey}>
          {spec.glyph}
        </ThemedText>
      }
    />
  );
}

type IconBadgeProps = {
  name: AppIconName;
  colorKey?: ThemeColor;
  backgroundKey?: ThemeColor;
  size?: number;
};

/** Circular/pill tinted icon container for source types, quick actions, and rows. */
export function IconBadge({
  name,
  colorKey = 'primary',
  backgroundKey = 'backgroundElement',
  size = 36,
}: IconBadgeProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: Radii.pill,
          backgroundColor: theme[backgroundKey],
        },
      ]}>
      <AppIcon name={name} size={Math.round(size * 0.52)} colorKey={colorKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
