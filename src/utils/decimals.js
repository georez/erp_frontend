import { Big, RoundingMode } from 'bigdecimal.js';

/**
 * Exact decimal numbers for quantities and money, with bigdecimal.js: a JavaScript number can't hold 0.1 exactly
 * and loses digits past about 15, so amounts are kept as text or BigDecimal and never become numbers.
 *
 * Quantities are whole units, numeric(18, 0) in the backend: up to 18 digits.
 */
const MAX_INTEGER_DIGITS = 18;

const DECIMAL_TEXT = /^-?\d+(\.\d+)?$/;
// Arabic-Indic (٠-٩) and Eastern Arabic-Indic (۰-۹) digits, as an Arabic keyboard types them
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

/** The decimals an amount is shown with at most: the backend keeps money to 7 (numeric(25, 7)). */
export const AMOUNT_DECIMALS = 7;

/** An amount as shown (formatAmount): rounded half up to AMOUNT_DECIMALS. */
const shown = (value) => Big(String(value ?? '0')).setScale(AMOUNT_DECIMALS, RoundingMode.HALF_UP);

/** The decimals an invoice's printout (sales, purchases and their returns) shows its amounts with at most: piasters. */
export const INVOICE_DECIMALS = 2;

/** An amount as an invoice prints it (formatInvoiceAmount): rounded half up to piasters. */
export const invoiceRounded = (value) => Big(String(value ?? '0')).setScale(INVOICE_DECIMALS, RoundingMode.HALF_UP);

/**
 * An amount as financial statements show it: a negative one in parentheses, "(1,250.5)"; none for none (or ''); anything
 * that isn't a number is shown as it is (as formatAmount does).
 */
export function formatStatementAmount(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (!DECIMAL_TEXT.test(String(value))) {
    return String(value);
  }
  const amount = shown(value);
  return amount.signum() < 0 ? `(${formatAmount(amount.negate().toPlainString())})` : formatAmount(value);
}

/**
 * Whether an amount (decimal text, or a JSON number for small integers) is zero, exactly (it never becomes a JavaScript
 * number); none or empty counts as zero, anything else that isn't a number as not.
 */
export function isZeroAmount(value) {
  const text = String(value ?? '').trim();
  if (text === '') {
    return true;
  }
  return DECIMAL_TEXT.test(text) && Big(text).signum() === 0;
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
 * An amount (decimal text, or a JSON number for small integers) as screens, report grids, exports and the printouts
 * show it (an invoice's printout rounds to piasters: formatInvoiceAmount): all its decimals up to AMOUNT_DECIMALS
 * (rounded half up past them), without trailing zeros, with thousands separators:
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
 * An amount as an invoice's printout shows it (sales and purchase invoices and their returns; other printouts show
 * amounts as formatAmount does): rounded half up to piasters, then without trailing zeros, with thousands separators:
 * "1234.565" → "1,234.57", "61900.5" → "61,900.5", "850.00" → "850", "0.004" → "0". Empty for none; anything that
 * isn't a number is shown as it is.
 */
export function formatInvoiceAmount(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const text = String(value);
  if (!DECIMAL_TEXT.test(text)) {
    return text;
  }
  return formatDecimal(invoiceRounded(text));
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
