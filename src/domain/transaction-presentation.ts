export type MoneySourceTypeKey = 'bank' | 'cash' | 'wallet';
export type TransactionTypeKey = 'expense' | 'transfer' | 'adjustment';
export type TransactionDirectionKey = 'debit' | 'credit';
export type EmiFrequencyKey = 'monthly' | 'weekly' | 'quarterly';

export const SOURCE_TYPE_LABELS: Record<MoneySourceTypeKey, string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
};

export const SOURCE_TYPE_FULL_LABELS: Record<MoneySourceTypeKey, string> = {
  bank: 'Bank account',
  cash: 'Cash',
  wallet: 'Wallet',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionTypeKey, string> = {
  expense: 'Expense',
  transfer: 'Transfer',
  adjustment: 'Adjustment',
};

export const EMI_FREQUENCY_LABELS: Record<EmiFrequencyKey, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  quarterly: 'Quarterly',
};

export function getTransactionAccentColor(tx: {
  type: TransactionTypeKey;
  direction?: TransactionDirectionKey;
}): 'destructive' | 'primary' | 'positive' | 'textSecondary' {
  if (tx.type === 'expense') return 'destructive';
  if (tx.type === 'transfer') return 'primary';
  return tx.direction === 'credit' ? 'positive' : 'textSecondary';
}

export function getTransactionAmountColor(tx: {
  type: TransactionTypeKey;
  direction: TransactionDirectionKey;
}): 'positive' | 'destructive' | 'text' {
  if (tx.direction === 'credit') return 'positive';
  return tx.type === 'expense' ? 'destructive' : 'text';
}

export function getTransactionTitle(
  tx: {
    type: TransactionTypeKey;
    direction: TransactionDirectionKey;
    description: string | null;
    category: string | null;
    isVoided: boolean;
  },
  options?: { transferDirectionLabels?: boolean },
): string {
  if (tx.isVoided) {
    return `${tx.description ?? tx.category ?? tx.type} · Voided`;
  }
  if (tx.description) return tx.description;
  if (tx.type === 'expense') return tx.category ?? 'Expense';
  if (tx.type === 'transfer') {
    if (options?.transferDirectionLabels) {
      return tx.direction === 'debit' ? 'Transfer out' : 'Transfer in';
    }
    return 'Transfer';
  }
  return 'Balance adjustment';
}

export function getTransactionTypeTag(tx: {
  type: TransactionTypeKey;
  category: string | null;
}): string {
  if (tx.type === 'expense') return tx.category ?? 'Expense';
  return TRANSACTION_TYPE_LABELS[tx.type];
}
