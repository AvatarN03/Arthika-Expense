export const QUICK_ADD_EXPENSE_URI = 'arthikaexpense:///?action=add-expense';

type QuickAddListener = () => void;

let pendingQuickAdd = false;
const listeners = new Set<QuickAddListener>();

/**
 * Returns true when an incoming deep-link URL requests opening the
 * Add Expense quick-add drawer (e.g. from the Android home-screen widget).
 */
export function isQuickAddExpenseUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'arthikaexpense:') return false;
    if (parsed.searchParams.get('action') === 'add-expense') return true;
    return parsed.hostname === 'add-expense' || parsed.pathname === '/add-expense';
  } catch {
    return url.includes('action=add-expense') || url.includes('arthikaexpense://add-expense');
  }
}

/**
 * Queues a quick-add request so it opens immediately if AppTabs is mounted
 * or right after AppLockProvider unlocks when launched while locked.
 */
export function requestQuickAddExpense(): void {
  pendingQuickAdd = true;
  for (const listener of listeners) {
    listener();
  }
}

export function hasPendingQuickAddExpense(): boolean {
  return pendingQuickAdd;
}

export function consumePendingQuickAddExpense(): boolean {
  if (!pendingQuickAdd) return false;
  pendingQuickAdd = false;
  return true;
}

export function subscribeQuickAddExpense(listener: QuickAddListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
