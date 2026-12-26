import type { DatabaseClient, DatabaseSession } from "../client";
import { createMoneySources } from "./001-money-sources";
import { createTransactions } from "./002-transactions";
import { addVoidedToTransactions } from "./003-voided-transactions";
import { addTransferLink } from "./004-transfer-link";
import { createReconciliations } from "./005-reconciliations";
import { createEmiSchedules } from "./006-emi-schedules";
import { createEmiPayments } from "./007-emi-payments";
import { createAppSettings } from "./008-app-settings";
import { addExpenseCategory } from "./009-expense-categories";
import { addIncomeTransactionType } from "./010-income-transactions";
import { addCardMoneySourceType } from "./011-card-money-source";
import { createRemindersTable } from "./012-reminders";

export type Migration = {
  version: number;
  name: string;
  up: (session: DatabaseSession) => Promise<void>;
  /** Set true only for table-rebuild migrations that must temporarily disable FK checks. */
  disableForeignKeys?: boolean;
};

export const migrations: readonly Migration[] = [
  { version: 1, name: "money-sources", up: createMoneySources },
  { version: 2, name: "transactions", up: createTransactions },
  { version: 3, name: "voided-transactions", up: addVoidedToTransactions },
  { version: 4, name: "transfer-link", up: addTransferLink },
  { version: 5, name: "reconciliations", up: createReconciliations },
  { version: 6, name: "emi-schedules", up: createEmiSchedules },
  { version: 7, name: "emi-payments", up: createEmiPayments },
  { version: 8, name: "app-settings", up: createAppSettings },
  { version: 9, name: "expense-categories", up: addExpenseCategory },
  {
    version: 10,
    name: "income-transactions",
    up: addIncomeTransactionType,
    disableForeignKeys: true,
  },
  {
    version: 11,
    name: "card-money-source",
    up: addCardMoneySourceType,
    disableForeignKeys: true,
  },
  {
    version: 12,
    name: "reminders",
    up: createRemindersTable,
  },
];

export async function migrateDatabase(
  client: DatabaseClient,
  steps: readonly Migration[] = migrations,
): Promise<void> {
  for (const [index, step] of steps.entries()) {
    if (step.version !== index + 1 || !step.name.trim()) {
      throw new Error(
        "Database migrations must be named and consecutively versioned from one.",
      );
    }
  }

  const pendingRequiresFkOff = await client.withSession(async (session) => {
    const row = await session.getFirstAsync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    const current = row?.user_version;
    if (
      current === undefined ||
      !Number.isSafeInteger(current) ||
      current < 0 ||
      current > steps.length
    ) {
      return false;
    }
    return steps.slice(current).some((step) => step.disableForeignKeys);
  });

  if (pendingRequiresFkOff) {
    await client.withSession(async (session) => {
      await session.execAsync("PRAGMA foreign_keys = OFF;");
    });
  }

  try {
    await client.transaction(async (session) => {
      const row = await session.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version",
      );
      const current = row?.user_version;
      if (
        current === undefined ||
        !Number.isSafeInteger(current) ||
        current < 0
      ) {
        throw new Error("Unable to read the database schema version.");
      }
      if (current > steps.length) {
        // Never downgrade, reset, or erase a database from a newer application.
        throw new Error("The database schema is newer than this application.");
      }

      for (const step of steps.slice(current)) {
        await step.up(session);
        // Version is a validated, source-controlled integer, not user input.
        await session.execAsync(`PRAGMA user_version = ${step.version}`);
      }
    });
  } finally {
    if (pendingRequiresFkOff) {
      await client.withSession(async (session) => {
        await session.execAsync("PRAGMA foreign_keys = ON;");
      });
    }
  }
}