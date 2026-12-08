require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildNotificationCentreItems } = require('../src/domain/notification-centre.ts');

function baseInput() {
  const ts = '2026-12-01T00:00:00.000Z';
  return {
    today: '2026-12-08',
    sources: [
      {
        id: 'bank-1',
        name: 'HDFC Bank',
        type: 'bank',
        openingBalanceMinor: 100000,
        currencyCode: 'INR',
        isArchived: false,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    ledgerEntries: [],
    schedules: [],
    paidOccurrences: [],
  };
}

test('buildNotificationCentreItems prioritizes shortfalls, then overdue, due-today, upcoming EMIs, and permission warning', () => {
  const ts = '2026-12-01T00:00:00.000Z';
  const items = buildNotificationCentreItems({
    ...baseInput(),
    schedules: [
      {
        id: 'emi-1',
        name: 'Rent EMI',
        amountMinor: 150000,
        currencyCode: 'INR',
        sourceId: 'bank-1',
        frequency: 'monthly',
        startDate: '2026-12-06',
        totalOccurrences: 12,
        status: 'active',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'emi-2',
        name: 'Phone EMI',
        amountMinor: 25000,
        currencyCode: 'INR',
        sourceId: 'bank-1',
        frequency: 'monthly',
        startDate: '2026-12-08',
        totalOccurrences: 6,
        status: 'active',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'emi-3',
        name: 'Gym Subscription',
        amountMinor: 10000,
        currencyCode: 'INR',
        sourceId: 'bank-1',
        frequency: 'monthly',
        startDate: '2026-12-12',
        totalOccurrences: null,
        status: 'active',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'emi-paused',
        name: 'Paused EMI',
        amountMinor: 50000,
        currencyCode: 'INR',
        sourceId: 'bank-1',
        frequency: 'monthly',
        startDate: '2026-12-08',
        totalOccurrences: 4,
        status: 'paused',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    reminderPreferences: {
      emiRemindersEnabled: true,
      emiLeadDays: [3, 1, 0],
      reminderHour: 9,
      shortfallAlertsEnabled: true,
    },
    permissionStatus: 'denied',
  });

  assert.deepEqual(
    items.map((item) => ({ category: item.category, badge: item.badge, title: item.title })),
    [
      { category: 'shortfall', badge: 'Shortfall', title: 'HDFC Bank shortfall' },
      { category: 'overdue', badge: 'Overdue', title: 'Rent EMI' },
      { category: 'due-today', badge: 'Due today', title: 'Phone EMI' },
      { category: 'upcoming', badge: 'Upcoming', title: 'Gym Subscription' },
      { category: 'reminders', badge: 'Reminders', title: 'Device notifications are not allowed' },
    ],
  );
  // Within 30 days (through 2027-01-07): emi-1 has Dec 6 + Jan 6 (300000),
  // emi-2 (25000), emi-3 (10000) -> 335000 committed vs 100000 balance = 235000 shortfall.
  assert.equal(items[0].amountMinor, 235000);
});

test('buildNotificationCentreItems excludes paid occurrences and omits permission warning when granted or unsupported', () => {
  const ts = '2026-12-01T00:00:00.000Z';
  const items = buildNotificationCentreItems({
    ...baseInput(),
    schedules: [
      {
        id: 'emi-1',
        name: 'Rent EMI',
        amountMinor: 50000,
        currencyCode: 'INR',
        sourceId: 'bank-1',
        frequency: 'monthly',
        startDate: '2026-12-08',
        totalOccurrences: 12,
        status: 'active',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    paidOccurrences: [{ scheduleId: 'emi-1', occurrenceNumber: 1 }],
    reminderPreferences: {
      emiRemindersEnabled: true,
      emiLeadDays: [3, 1, 0],
      reminderHour: 9,
      shortfallAlertsEnabled: true,
    },
    permissionStatus: 'granted',
  });

  assert.deepEqual(items, []);
});
