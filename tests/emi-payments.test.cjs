require("./register-typescript.cjs");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, existsSync, unlinkSync, rmdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { connect } = require("./sqlite-helper.cjs");
const { initializeDatabase } = require("../src/database/initialize.ts");
const {
  createMoneySourceRepository,
} = require("../src/database/repositories/money-sources.ts");
const {
  createTransactionRepository,
} = require("../src/database/repositories/transactions.ts");
const {
  createEmiScheduleRepository,
} = require("../src/database/repositories/emi-schedules.ts");
const { calculateTrackedBalances } = require("../src/domain/balance.ts");

test("EMI payment atomically links an instalment to an expense and reduces the balance", async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sources = createMoneySourceRepository(client);
    const transactions = createTransactionRepository(client);
    const emis = createEmiScheduleRepository(client);

    const bank = await sources.create({
      name: "Bank", type: "bank", openingBalanceMinor: 100000, currencyCode: "INR",
    });
    const schedule = await emis.create({
      name: "Home loan EMI", amountMinor: 24000, currencyCode: "INR",
      sourceId: bank.id, frequency: "monthly", startDate: "2026-01-01",
    });

    const { transaction, payment } = await transactions.createEmiPayment({
      scheduleId: schedule.id,
      occurrenceNumber: 1,
      amountMinor: 24000,
      occurredAt: "2026-11-22T10:00:00Z",
      description: `EMI: ${schedule.name}`,
    });

    assert.equal(transaction.type, "expense");
    assert.equal(transaction.direction, "debit");
    assert.equal(transaction.amountMinor, 24000);
    assert.equal(transaction.sourceId, bank.id);
    assert.equal(transaction.description, `EMI: ${schedule.name}`);
    assert.equal(payment.scheduleId, schedule.id);
    assert.equal(payment.occurrenceNumber, 1);
    assert.equal(payment.transactionId, transaction.id);

    const balances = calculateTrackedBalances(
      await sources.list(),
      await transactions.listLedgerEntries(),
    );
    const bankBalance = balances.sources.find((item) => item.sourceId === bank.id);
    assert.equal(bankBalance.balanceMinor, 76000);

    // The payment is queryable; a second instalment can be recorded independently.
    const payments = await transactions.listEmiPayments(schedule.id);
    assert.equal(payments.length, 1);
    assert.equal(payments[0].transactionId, transaction.id);
    await transactions.createEmiPayment({
      scheduleId: schedule.id,
      occurrenceNumber: 2,
      amountMinor: 24000,
      occurredAt: "2026-12-22T10:00:00Z",
    });
    assert.equal((await transactions.listEmiPayments(schedule.id)).length, 2);
    assert.equal((await transactions.listAllEmiPayments()).length, 2);
    assert.equal((await transactions.list({ type: "expense" })).length, 2);
  } finally {
    await client.close();
  }
});

test("EMI payment rejects an instalment that is already paid", async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sources = createMoneySourceRepository(client);
    const transactions = createTransactionRepository(client);
    const emis = createEmiScheduleRepository(client);

    const bank = await sources.create({
      name: "Bank", type: "bank", openingBalanceMinor: 100000, currencyCode: "INR",
    });
    const schedule = await emis.create({
      name: "Phone EMI", amountMinor: 22000, currencyCode: "INR",
      sourceId: bank.id, frequency: "monthly", startDate: "2026-11-01",
    });

    await transactions.createEmiPayment({
      scheduleId: schedule.id,
      occurrenceNumber: 1,
      amountMinor: 22000,
      occurredAt: "2026-11-01T10:00:00Z",
    });

    await assert.rejects(
      () =>
        transactions.createEmiPayment({
          scheduleId: schedule.id,
          occurrenceNumber: 1,
          amountMinor: 22000,
          occurredAt: "2026-11-02T10:00:00Z",
        }),
      /already paid/i,
    );
    // The duplicate attempt did not leave a second expense row behind.
    assert.equal((await transactions.list({ type: "expense" })).length, 1);
  } finally {
    await client.close();
  }
});

test("EMI payment rejects invalid input and unavailable sources", async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sources = createMoneySourceRepository(client);
    const transactions = createTransactionRepository(client);
    const emis = createEmiScheduleRepository(client);

    const bank = await sources.create({
      name: "Bank", type: "bank", openingBalanceMinor: 100000, currencyCode: "INR",
    });
    const schedule = await emis.create({
      name: "Loan", amountMinor: 100000, currencyCode: "INR",
      sourceId: bank.id, frequency: "monthly", startDate: "2026-01-01",
    });
    await sources.archive(bank.id);

    await assert.rejects(
      () =>
        transactions.createEmiPayment({
          scheduleId: schedule.id,
          occurrenceNumber: 0,
          amountMinor: 100000,
          occurredAt: "2026-01-01T10:00:00Z",
        }),
      /positive safe integer/i,
    );
    await assert.rejects(
      () =>
        transactions.createEmiPayment({
          scheduleId: "nonexistent-schedule",
          occurrenceNumber: 1,
          amountMinor: 100000,
          occurredAt: "2026-01-01T10:00:00Z",
        }),
      /unavailable/i,
    );
    await assert.rejects(
      () =>
        transactions.createEmiPayment({
          scheduleId: schedule.id,
          occurrenceNumber: 1,
          amountMinor: 100000,
          occurredAt: "2026-01-01T10:00:00Z",
        }),
      /unavailable/i,
    );
    assert.equal((await transactions.list()).length, 0);
  } finally {
    await client.close();
  }
});

test("EMI payments survive a close/reopen", async () => {
  const directory = mkdtempSync(join(tmpdir(), "arthika-emi-payment-test-"));
  const filename = join(directory, "isolated.db");
  let client = connect(filename);
  let paymentId;
  let transactionId;
  let savedScheduleId;
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sources = createMoneySourceRepository(client);
    const transactions = createTransactionRepository(client);
    const emis = createEmiScheduleRepository(client);

    const bank = await sources.create({
      name: "Bank", type: "bank", openingBalanceMinor: 100000, currencyCode: "INR",
    });
    const schedule = await emis.create({
      name: "Loan", amountMinor: 150000, currencyCode: "INR",
      sourceId: bank.id, frequency: "monthly", startDate: "2026-01-15",
    });
    const { payment, transaction } = await transactions.createEmiPayment({
      scheduleId: schedule.id,
      occurrenceNumber: 1,
      amountMinor: 150000,
      occurredAt: "2026-11-22T10:00:00Z",
    });
    paymentId = payment.id;
    transactionId = transaction.id;
    savedScheduleId = schedule.id;
  } finally {
    await client.close();
  }

  client = connect(filename);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const transactions = createTransactionRepository(client);
    const payments = await transactions.listEmiPayments(savedScheduleId);
    assert.equal(payments.length, 1);
    assert.equal(payments[0].id, paymentId);
    assert.equal(payments[0].transactionId, transactionId);
    const expense = await transactions.getById(transactionId);
    assert.equal(expense.type, "expense");
    assert.equal(expense.amountMinor, 150000);
    const balances = calculateTrackedBalances(
      await createMoneySourceRepository(client).list(),
      await transactions.listLedgerEntries(),
    );
    assert.equal(balances.totals[0].totalMinor, 100000 - 150000);
  } finally {
    await client.close();
    for (const suffix of ["", "-wal", "-shm"]) {
      if (existsSync(filename + suffix)) unlinkSync(filename + suffix);
    }
    rmdirSync(directory);
  }
});