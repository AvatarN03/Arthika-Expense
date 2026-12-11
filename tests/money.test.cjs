require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  MASKED_AMOUNT,
  formatCompactDisplayMinor,
  formatCompactMinor,
  formatDisplayMinor,
  formatMinor,
  formatSignedDisplayMinor,
  getCurrencySymbol,
  parseMajorToMinor,
} = require('../src/lib/money.ts');

test('decimal input converts to exact integer minor units', () => {
  assert.equal(parseMajorToMinor('42500'), 4250000);
  assert.equal(parseMajorToMinor('42,500.50'), 4250050);
  assert.equal(parseMajorToMinor('₹ 1,234.5'), 123450);
  assert.equal(parseMajorToMinor('12.'), 1200);
  assert.equal(parseMajorToMinor('0'), 0);
  assert.equal(parseMajorToMinor('-0'), 0);
  assert.equal(parseMajorToMinor('-1500.25'), -150025);
  assert.equal(parseMajorToMinor('90071992547409.91'), Number.MAX_SAFE_INTEGER);
});

test('invalid or unsafe decimal input is rejected', () => {
  for (const value of [
    '',
    '   ',
    'abc',
    '1.234',
    '1,2,3.4.5',
    '--1',
    '1e3',
    '.5',
    '+1',
    '90071992547409.92',
    '999999999999999999',
  ]) {
    assert.throws(() => parseMajorToMinor(value));
  }
});

test('formatMinor produces display text and rejects invalid values', () => {
  for (const value of [0, 4250000, -150025]) {
    const formatted = formatMinor(value, 'INR');
    assert.equal(typeof formatted, 'string');
    assert.ok(formatted.length > 0);
  }

  for (const value of [1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => formatMinor(value, 'INR'));
  }
  for (const currency of ['inr', 'IN', 'INRR', '']) {
    assert.throws(() => formatMinor(0, currency));
  }
});

test('formatDisplayMinor masks amounts consistently and still validates inputs', () => {
  assert.equal(formatDisplayMinor(4250000, 'INR', false), formatMinor(4250000, 'INR'));
  assert.equal(formatDisplayMinor(4250000, 'INR', true), MASKED_AMOUNT);
  assert.equal(formatDisplayMinor(0, 'USD', true), MASKED_AMOUNT);

  assert.throws(() => formatDisplayMinor(1.5, 'INR', true));
  assert.throws(() => formatDisplayMinor(100, 'inr', true));
});

test('formatSignedDisplayMinor includes sign only when unmasked', () => {
  assert.equal(
    formatSignedDisplayMinor(50000, 'INR', '−', false),
    `−${formatMinor(50000, 'INR')}`,
  );
  assert.equal(
    formatSignedDisplayMinor(50000, 'INR', '+', false),
    `+${formatMinor(50000, 'INR')}`,
  );
  assert.equal(formatSignedDisplayMinor(50000, 'INR', '−', true), MASKED_AMOUNT);
  assert.equal(formatSignedDisplayMinor(50000, 'INR', '+', true), MASKED_AMOUNT);
  assert.equal(formatSignedDisplayMinor(50000, 'INR', '', false), formatMinor(50000, 'INR'));
});

test('getCurrencySymbol returns a display symbol and validates currency codes', () => {
  assert.equal(getCurrencySymbol('INR'), '₹');
  assert.equal(getCurrencySymbol('EUR'), '€');
  assert.throws(() => getCurrencySymbol('inr'));
  assert.throws(() => getCurrencySymbol('IN'));
});

test('formatMinor uses currency-specific grouping for INR vs USD', () => {
  assert.equal(formatMinor(123456700, 'INR'), '₹12,34,567');
  assert.equal(formatMinor(123456700, 'USD'), '$1,234,567');
});

test('formatCompactMinor formats 4+ digit amounts with currency-aware suffixes and supports masking', () => {
  assert.equal(formatCompactMinor(85000, 'INR'), '₹850');
  assert.equal(formatCompactMinor(568900, 'INR'), '₹5.6K');
  assert.equal(formatCompactMinor(12500000, 'INR'), '₹1.2L');
  assert.equal(formatCompactMinor(1500000000, 'INR'), '₹1.5Cr');
  assert.equal(formatCompactMinor(125000000, 'USD'), '$1.2M');
  assert.equal(formatCompactDisplayMinor(568900, 'INR', true), MASKED_AMOUNT);
});
