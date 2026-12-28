import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { QuickAddExpenseWidget } from './quick-add-expense-widget';

export const QUICK_ADD_EXPENSE_WIDGET_NAME = 'QuickAddExpense';

export async function widgetTaskHandler(
  props: WidgetTaskHandlerProps,
): Promise<void> {
  const { widgetInfo, widgetAction, renderWidget } = props;

  if (widgetInfo.widgetName !== QUICK_ADD_EXPENSE_WIDGET_NAME) {
    return;
  }

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const compact = widgetInfo.width < 104;
      renderWidget({
        light: <QuickAddExpenseWidget colorScheme="light" compact={compact} />,
        dark: <QuickAddExpenseWidget colorScheme="dark" compact={compact} />,
      });
      break;
    }
    case 'WIDGET_DELETED':
    case 'WIDGET_CLICK':
      break;
  }
}
