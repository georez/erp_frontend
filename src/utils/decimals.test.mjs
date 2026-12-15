import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Big } from 'bigdecimal.js';
import {
  formatDecimal, normalizeDecimalText, parseDecimal, parsePercent, parseWholeUnits,
  formatAmount, formatPrintedAmount, formatStatementAmount, printedRounding, formatReportAmount,
  formatReportStatementAmount,
} from './decimals.js';

test('a printout shows the rounding its printed net and VAT need to add up to its total', () => {
  const rounding = (netTotal, vatTotal, total) => printedRounding({ netTotal, vatTotal, total }).toPlainString();
  assert.equal(rounding('10.0050000', '1.0050000', '11.01'), '-0.01', '10.01 + 1.01 printed beside 11.01');
  assert.equal(rounding('26893.3560000', '598.5000000', '27491.86'), '0.00', 'adds up as printed');
  assert.equal(rounding('2683.9890000', '0.0000000', '2683.99'), '0.00');
});

test('printed amounts: piasters, rounded half up, always two decimals, with thousands separators', () => {
  assert.equal(formatPrintedAmount('1234.565'), '1,234.57');
  assert.equal(formatPrintedAmount('1436.8271667'), '1,436.83');
  assert.equal(formatPrintedAmount('7'), '7.00');
  assert.equal(formatPrintedAmount(7), '7.00', 'a JSON number');
  assert.equal(formatPrintedAmount('0.004'), '0.00');
  assert.equal(formatPrintedAmount('-1234567.5'), '-1,234,567.50');
  assert.equal(formatPrintedAmount(null), '');
  assert.equal(formatPrintedAmount('n/a'), 'n/a');
});

test('parses plain decimal text, and nothing else', () => {
  assert.equal(parseDecimal(' 12.50 ').toPlainString(), '12.50');
  assert.equal(parseDecimal('-3').toPlainString(), '-3');
  for (const text of ['', ' ', 'abc', '1e5', '1.', '.5', '--1', '1.2.3', null, undefined]) {
    assert.equal(parseDecimal(text), null, String(text));
  }
});

test('accepts Arabic digits and separators', () => {
  assert.equal(normalizeDecimalText('١٢٫٥'), '12.5');
  assert.equal(normalizeDecimalText('۱۲۳'), '123');
  assert.equal(parseDecimal('1,5'), null, 'not 15: the comma may be a decimal separator');
  assert.equal(parseDecimal('٠٫١').toPlainString(), '0.1');
});

test('formats without trailing zeros, with thousands separators', () => {
  assert.equal(formatDecimal(Big('1234567.5000000')), '1,234,567.5');
  assert.equal(formatDecimal(Big('-1234')), '-1,234');
  assert.equal(formatDecimal(Big('0.0000000')), '0');
  assert.equal(formatDecimal(Big('1E+3')), '1,000');
});

test('amounts: every decimal up to seven, rounded half up past them, no trailing zeros, thousands separators', () => {
  assert.equal(formatAmount('1652.9135000'), '1,652.9135');
  assert.equal(formatAmount('1234.565'), '1,234.565');
  assert.equal(formatAmount('116868.87'), '116,868.87');
  assert.equal(formatAmount('61900.5000000'), '61,900.5');
  assert.equal(formatAmount('850.00'), '850');
  assert.equal(formatAmount('7'), '7');
  assert.equal(formatAmount(7), '7', 'a JSON number');
  assert.equal(formatAmount('0.0036000'), '0.0036');
  assert.equal(formatAmount('9739.4610015'), '9,739.4610015');
  assert.equal(formatAmount('0.12345675'), '0.1234568', 'half up past seven');
  assert.equal(formatAmount('0.00000004'), '0');
  assert.equal(formatAmount('0.0000000'), '0');
  assert.equal(formatAmount('-1234567.5'), '-1,234,567.5');
  assert.equal(formatAmount('12345678901234567890.1234567'), '12,345,678,901,234,567,890.1234567', 'exact, no lost digits');
  assert.equal(formatAmount(null), '');
  assert.equal(formatAmount(''), '');
  assert.equal(formatAmount('n/a'), 'n/a');
});

test('statement amounts: a negative one in parentheses, a tiny one as it is', () => {
  assert.equal(formatStatementAmount('-1250.5000000'), '(1,250.5)');
  assert.equal(formatStatementAmount('-0.0002000'), '(0.0002)');
  assert.equal(formatStatementAmount('0.0005000'), '0.0005');
  assert.equal(formatStatementAmount('-0.00000001'), '0', 'nothing shown, no parentheses');
  assert.equal(formatStatementAmount(null), '');
});

test('whole units: digits only, no fraction, no sign', () => {
  assert.equal(parseWholeUnits(' 12 '), '12');
  assert.equal(parseWholeUnits('٣'), '3');
  assert.equal(parseWholeUnits('007'), '7');
  assert.equal(parseWholeUnits('0'), '0');
  assert.equal(parseWholeUnits('999999999999999999'), '999999999999999999', 'more digits than a JavaScript number holds');
  for (const text of ['2.5', '3.0', '-1', '', 'abc', '1e3', '1,000', '1000000000000000000']) {
    assert.equal(parseWholeUnits(text), null, text);
  }
});

test('a percent is 0 to 100 with up to 3 decimals', () => {
  assert.equal(parsePercent('12.345').toPlainString(), '12.345');
  assert.equal(parsePercent('100').toPlainString(), '100');
  assert.equal(parsePercent('0').toPlainString(), '0');
  assert.equal(parsePercent('٢٥٫٥').toPlainString(), '25.5');
  assert.equal(parsePercent('12.3450000').toPlainString(), '12.3450000', 'trailing zeros do not count');
  for (const text of ['-1', '100.001', '1.1234', '', 'abc']) {
    assert.equal(parsePercent(text), null, text);
  }
});

test('report amounts: piasters, rounded half up, always two decimals, tiny ones as 0.00', () => {
  assert.equal(formatReportAmount('1652.9135000'), '1,652.91');
  assert.equal(formatReportAmount('850'), '850.00');
  assert.equal(formatReportAmount('22.2225'), '22.22', 'a unit cost too');
  assert.equal(formatReportAmount('22.225'), '22.23');
  assert.equal(formatReportAmount('0.003'), '0.00');
  assert.equal(formatReportAmount(null), '');
});

test('report statement amounts: a negative one in parentheses, at piasters', () => {
  assert.equal(formatReportStatementAmount('-1250.5000000'), '(1,250.50)');
  assert.equal(formatReportStatementAmount('1250.555'), '1,250.56');
  assert.equal(formatReportStatementAmount('-0.0002'), '0.00', 'rounds to nothing: no parentheses');
  assert.equal(formatReportStatementAmount('-0.006'), '(0.01)');
  assert.equal(formatReportStatementAmount(null), '');
  assert.equal(formatReportStatementAmount(''), '', 'empty, not a crash');
  assert.equal(formatReportStatementAmount('n/a'), 'n/a');
  assert.equal(formatStatementAmount(''), '');
});
