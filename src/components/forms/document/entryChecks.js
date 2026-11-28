import { Big } from 'bigdecimal.js';
import { normalizeDecimalText, parsePercent, parseWholeUnits } from '@/utils/decimals';
import { parseExpiry } from '@/utils/expiryDates';
import { formatAmount } from './amounts';

/*
 * The checks of what's typed into a document form, before it's sent to the backend (which checks it again). Each
 * check of an entry row's field takes the text as typed and returns either the value to send, as text (so no number
 * passes through a JavaScript number), or { error }: the message to show under the field.
 */

// The documents' description columns are varchar(500); batches.batch_number is varchar(50)
export const MAX_DESCRIPTION_LENGTH = 500;
export const MAX_BATCH_NUMBER_LENGTH = 50;
export const MAX_SERIAL_NUMBER_LENGTH = 50;

export const REQUIRED = 'مطلوب';
export const DISCOUNT_ERROR = 'من 0 إلى 100، حتى 3 أرقام عشرية';
const INVALID_DATE = 'تاريخ غير صحيح';

const isBlank = (text) => text.trim() === '';

/** Whether a header's description is longer than the backend takes. */
export const descriptionTooLong = (header) => header.description.length > MAX_DESCRIPTION_LENGTH;

/**
 * What a new document's header lacks for its first line to be sent, or null: the supplier (when the document has one)
 * and the warehouse chosen, and the description short enough.
 */
export function headerProblem(header, { needsSupplier = false } = {}) {
  if (needsSupplier && header.supplierId == null) {
    return 'حدّد المورد أولاً';
  }
  if (header.warehouseId == null) {
    return 'حدّد المخزن أولاً';
  }
  if (descriptionTooLong(header)) {
    return `البيان أطول من المسموح (الحد الأقصى ${MAX_DESCRIPTION_LENGTH} حرف)`;
  }
  return null;
}

/**
 * What to ask before sending a sale's line whose discount is under the product's minimum sales discount, or null:
 * allowed, but seldom meant. discount: the one the line gets, typed or worked out (null while unknown); minimum: the
 * product's, from its line pricing (null for none).
 */
export function underMinimumQuestion(discount, minimum, productName) {
  if (discount == null || minimum == null || Big(discount).compareTo(Big(minimum)) >= 0) {
    return null;
  }
  return {
    title: `خصم ${productName} أقل من الحد الأدنى؟`,
    message: `الخصم ${formatAmount(discount)}% والحد الأدنى لخصم بيع الصنف ${formatAmount(minimum)}%.`,
    confirmLabel: 'حفظ السطر',
    color: 'warning',
  };
}

/** The error for a product that must be chosen, or null. */
export function missingProduct(productId) {
  return productId == null ? 'حدّد الصنف' : null;
}

/** A quantity of at least one whole unit: { quantity } or { error }. */
export function checkQuantity(text) {
  if (isBlank(text)) {
    return { error: REQUIRED };
  }
  const quantity = parseWholeUnits(text);
  if (quantity == null || Big(quantity).signum() <= 0) {
    return { error: 'عدد صحيح أكبر من صفر' };
  }
  return { quantity };
}

/** A bonus that may be left empty: zero or more whole units. { bonus } (null for none) or { error }. */
export function checkBonus(text) {
  if (isBlank(text)) {
    return { bonus: null };
  }
  const bonus = parseWholeUnits(text);
  return bonus == null ? { error: 'عدد صحيح من الوحدات' } : { bonus };
}

/** A counted quantity: zero or more whole units. { quantity } or { error }. */
export function checkCountedQuantity(text) {
  if (isBlank(text)) {
    return { error: REQUIRED };
  }
  const quantity = parseWholeUnits(text);
  return quantity == null ? { error: 'عدد صحيح من الوحدات' } : { quantity };
}

/** A discount that may be left empty: { discount } (null for none) or { error }. */
export function checkOptionalDiscount(text) {
  if (isBlank(text)) {
    return { discount: null };
  }
  return parsePercent(text) ? { discount: normalizeDecimalText(text) } : { error: DISCOUNT_ERROR };
}

/** A discount that must be given: { discount } or { error }. */
export function checkRequiredDiscount(text) {
  if (isBlank(text)) {
    return { error: REQUIRED };
  }
  return checkOptionalDiscount(text);
}

/** A batch number: { number } (trimmed, upper case, as the backend keeps it) or { error }. */
export function checkBatchNumber(text) {
  const number = text.trim().toUpperCase();
  if (number === '') {
    return { error: REQUIRED };
  }
  if (number.length > MAX_BATCH_NUMBER_LENGTH) {
    return { error: `الحد الأقصى ${MAX_BATCH_NUMBER_LENGTH} حرف` };
  }
  return { number };
}

/** A piece's serial number: { serialNumber } (trimmed, its case kept, as the backend keeps it) or { error }. */
export function checkSerialNumber(text) {
  const serialNumber = text.trim();
  if (serialNumber === '') {
    return { error: REQUIRED };
  }
  if (serialNumber.length > MAX_SERIAL_NUMBER_LENGTH) {
    return { error: `الحد الأقصى ${MAX_SERIAL_NUMBER_LENGTH} حرف` };
  }
  return { serialNumber };
}

/** An expiry date as typed (utils/expiryDates): { date } (ISO) or { error }. */
export function checkExpiry(text) {
  if (isBlank(text)) {
    return { error: REQUIRED };
  }
  const date = parseExpiry(text);
  return date ? { date } : { error: INVALID_DATE };
}

/** Whether an expiry date typed is one that can't be read (an empty one isn't). */
export function isUnreadableExpiry(text) {
  return !isBlank(text) && parseExpiry(text) == null;
}

/** Whether any of the errors (by field) is set. */
export function hasErrors(errors) {
  return Object.values(errors).some(Boolean);
}
