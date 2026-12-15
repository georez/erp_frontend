import { Big, RoundingMode } from 'bigdecimal.js';

/**
 * Exact decimal numbers for quantities and money, with bigdecimal.js: a JavaScript number can't hold 0.1 exactly
 * and loses digits past about 15, so amounts are kept as text or BigDecimal and never become numbers.
 *
 * Quantities are whole units, numeric(18, 0) in the backend: up to 18 digits.
 */
const MAX_INTEGER_DIGITS = 18;

const DECIMAL_TEXT = /^-?\d+(\.\d+)?$/;

/** Whether the value is decimal text (or a JSON number) an amount can be formatted from. */
const isDecimal = (value) => value !== null && value !== undefined && DECIMAL_TEXT.test(String(value));
// Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits, as an Arabic keyboard types them
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

/** The decimals an amount is shown with at most: the backend keeps money to 7 (numeric(25, 7)). */
export const AMOUNT_DECIMALS = 7;

/** An amount as shown (formatAmount): rounded half up to AMOUNT_DECIMALS. */
const shown = (value) => Big(String(value ?? '0')).setScale(AMOUNT_DECIMALS, RoundingMode.HALF_UP);

/** The decimals a printout (components/print) shows its amounts with: piasters. */
export const PRINTED_DECIMALS = 2;

/** An amount as printed (formatPrintedAmount): rounded half up to piasters. */
const printed = (value) => Big(String(value ?? '0')).setScale(PRINTED_DECIMALS, RoundingMode.HALF_UP);

/**
 * What a printed document's total has beyond its net and VAT as printed (each to piasters, as formatPrintedAmount
 * prints them), so its totals column adds up: e.g. 10.005 + 1.005 print as 10.01 + 1.01 beside a total of 11.01, -0.01.
 * Zero when the rounding doesn't show at piasters (26,893.356 + 598.50 printed as 27,491.86).
 *
 * @param {{ netTotal: string, vatTotal: string, total: string }} document
 * @returns {Big}
 */
export function printedRounding(document) {
  return printed(document.total).subtract(printed(document.netTotal)).subtract(printed(document.vatTotal));
}

/**
 * An amount as a statement outside the reports shows it (the year closing's): a negative one in parentheses,
 * "(1,250.5)"; none for none, and anything that isn't a number as it is.
 */
export function formatStatementAmount(value) {
  if (!isDecimal(value)) {
    return value == null ? '' : String(value);
  }
  const amount = shown(value);
  return amount.signum() < 0 ? `(${formatAmount(amount.negate().toPlainString())})` : formatAmount(value);
}

/** The text with Arabic digits and the Arabic decimal separator (٫) in ASCII, as the backend reads numbers. */
export function toAsciiDigits(text) {
  return String(text ?? '')
    .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/٫/g, '.');
}

/**
 * The text as the backend accepts it: trimmed, its digits in ASCII (toAsciiDigits). Doesn't check that it's a
 * number. Thousands separators aren't removed: "1,5" may mean 1.5, so it's refused rather than read as 15.
 */
export function normalizeDecimalText(text) {
  return toAsciiDigits(String(text ?? '').trim());
}

/** The number written in the text (see normalizeDecimalText), or null if it isn't one. "1e5" and "" aren't. */
export function parseDecimal(text) {
  const normalized = normalizeDecimalText(text);
  return DECIMAL_TEXT.test(normalized) ? Big(normalized) : null;
}

/** Plain text without trailing zeros or an exponent, with thousands separators: 1234.5000000 → "1,234.5". */
export function formatDecimal(value) {
  const plain = value.stripTrailingZeros().toPlainString();
  const [integer, fraction] = plain.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/**
 * An amount (decimal text, or a JSON number for small integers) as the screens show it (printouts and reports show
 * piasters: formatPrintedAmount, formatReportAmount): all
 * its decimals up to AMOUNT_DECIMALS (rounded half up past them), without trailing zeros, with thousands separators:
 * "1652.9135000" → "1,652.9135", "61900.5000000" → "61,900.5", "850.00" → "850", "0.0036" → "0.0036". Empty for
 * none; anything that isn't a number is shown as it is.
 */
export function formatAmount(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const text = String(value);
  if (!DECIMAL_TEXT.test(text)) {
    return text;
  }
  return formatDecimal(shown(text));
}

/**
 * An amount as a printout (components/print) shows it (the journal entry's exactly: formatAmount): rounded half up to piasters, always two decimals, with
 * thousands separators: "1234.565" → "1,234.57", "7" → "7.00". Empty for none; anything that isn't a number is shown
 * as it is.
 */
export function formatPrintedAmount(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const text = String(value);
  if (!DECIMAL_TEXT.test(text)) {
    return text;
  }
  const [integer, fraction] = printed(text).toPlainString().split('.');
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}

/**
 * An amount as the report pages show it (grids, statements, financial statements, and their printouts): like a
 * printout, rounded half up to piasters, always two decimals: "1652.9135" → "1,652.91", "850" → "850.00". Unit
 * amounts too (unit costs, averages, public prices). Only what's shown: the rows keep the exact value, so a total is
 * the exact total, rounded, and a tiny amount shows as "0.00". Discounts and other percents aren't amounts: the
 * reports send them already rounded.
 */
export const formatReportAmount = formatPrintedAmount;

/** An amount as a financial statement report shows it (formatReportAmount): a negative one in parentheses, "(1,250.50)". */
export function formatReportStatementAmount(value) {
  if (!isDecimal(value)) {
    return value == null ? '' : String(value);
  }
  const amount = printed(value);
  return amount.signum() < 0 ? `(${formatReportAmount(amount.negate().toPlainString())})` : formatReportAmount(value);
}

const WHOLE_NUMBER = /^\d+$/;

/**
 * A count of whole units (the products are pharmaceuticals: boxes, strips...): the normalized text of a whole number,
 * zero or more and at most 18 digits (the backend's numeric(18, 0)), or null.
 */
export function parseWholeUnits(text) {
  const normalized = normalizeDecimalText(text).replace(/^0+(?=\d)/, '');
  return WHOLE_NUMBER.test(normalized) && normalized.length <= MAX_INTEGER_DIGITS ? normalized : null;
}

export const MAX_PERCENT_DECIMALS = 3;

/** A percent from 0 to 100 with at most 3 decimals (a discount), or null. */
export function parsePercent(text) {
  const value = parseDecimal(text);
  if (!value || value.signum() < 0 || value.compareTo(Big(100)) > 0) {
    return null;
  }
  return Math.max(value.stripTrailingZeros().scale(), 0) <= MAX_PERCENT_DECIMALS ? value : null;
}
