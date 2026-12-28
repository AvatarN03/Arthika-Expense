import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { QUICK_ADD_EXPENSE_URI } from '@/lib/quick-add-intent';

type QuickAddExpenseWidgetProps = {
  colorScheme: 'light' | 'dark';
  compact?: boolean;
};

const PALETTE = {
  light: {
    cardBg: '#0F3D2E',
    cardBorder: '#077352',
    badgeBg: '#4FD1A1',
    iconColor: '#0F3D2E',
    title: '#FFFFFF',
    subtitle: '#B8DFCE',
  },
  dark: {
    cardBg: '#10261F',
    cardBorder: '#1E4739',
    badgeBg: '#18B57E',
    iconColor: '#062017',
    title: '#F4FAF7',
    subtitle: '#9CC7B6',
  },
} as const;

function buildPlusSvg(strokeColor: string): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 5V19M5 12H19" stroke="${strokeColor}" stroke-width="2.75" stroke-linecap="round"/></svg>`;
}

/**
 * Stateless Android home-screen shortcut widget that opens ARTHIKA directly
 * into the Add Expense drawer (respecting App Lock if enabled).
 * Never reads SQLite or displays balances.
 */
export function QuickAddExpenseWidget({
  colorScheme,
  compact = false,
}: QuickAddExpenseWidgetProps) {
  const c = PALETTE[colorScheme];

  if (compact) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: QUICK_ADD_EXPENSE_URI }}
        accessibilityLabel="Add expense in ARTHIKA"
        style={{
          height: 'match_parent',
          width: 'match_parent',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.cardBg,
          borderColor: c.cardBorder,
          borderWidth: 1,
          borderRadius: 20,
          padding: 8,
        }}>
        <FlexWidget
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: c.badgeBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <SvgWidget
            svg={buildPlusSvg(c.iconColor)}
            style={{ width: 20, height: 20 }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: QUICK_ADD_EXPENSE_URI }}
      accessibilityLabel="Add expense in ARTHIKA"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        backgroundColor: c.cardBg,
        borderColor: c.cardBorder,
        borderWidth: 1,
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 10,
        flexGap: 10,
      }}>
      <FlexWidget
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: c.badgeBg,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <SvgWidget
          svg={buildPlusSvg(c.iconColor)}
          style={{ width: 20, height: 20 }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          flex: 1,
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
        }}>
        <TextWidget
          text="Add expense"
          maxLines={1}
          truncate="END"
          style={{
            color: c.title,
            fontSize: 15,
            fontWeight: '700',
          }}
        />
        <TextWidget
          text="ARTHIKA"
          maxLines={1}
          truncate="END"
          style={{
            color: c.subtitle,
            fontSize: 10,
            fontWeight: '600',
            letterSpacing: 1.5,
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
