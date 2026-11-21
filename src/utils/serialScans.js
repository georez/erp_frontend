/*
 * Which of a document's serial rows (SerialsSection's) a scanned pack goes on: a row of a product with the pack's
 * GTIN; when the rows are batches, the one of the pack's lot (upper case, as batches keep it) and expiry, to the day (a
 * batch entered by its month expires on its first day); and one that takes more serials. A receiving document makes
 * the row itself (scannedProduct only picks the product).
 */

import { gtinOf } from './gs1.js';

/** How many serials the row takes: its limit, else its quantity. */
export const limitOf = (row) => row.limit ?? row.quantity;

/** Whether the row has as many serials as it takes. */
export const isFull = (row) => row.serials.length >= Number(limitOf(row));

/** Whether two ISO dates are the same day; true when either is unknown. */
const sameDay = (first, second) => !first || !second || first === second;

/**
 * The row the scan goes on: { row }; { rows } when several may (to choose from); { error } when none, with missing when
 * the document has no row for it (rather than none with room left).
 *
 * @param {Array<object>} rows       { rowId, productId, productName, batchNumber?, expiryDate?, quantity, limit?,
 *                                   serials }
 * @param {Array<number>} productIds the products with the pack's GTIN
 * @param {{batchNumber: string|null, expiryDate: string|null}} scan
 * @param {function(object): boolean} isFull  whether a row has all the serials it takes
 */
export function rowForScan(rows, productIds, { batchNumber, expiryDate }, isFull) {
  const ofProduct = rows.filter((row) => productIds.includes(row.productId));
  if (ofProduct.length === 0) {
    return { error: 'الصنف ليس في المستند', missing: true };
  }
  const lot = batchNumber?.toUpperCase();
  const matching = ofProduct.filter((row) => !row.batchNumber
    || ((!lot || row.batchNumber === lot) && sameDay(row.expiryDate, expiryDate)));
  if (matching.length === 0) {
    return {
      error: `لا يوجد بند للتشغيلة "${batchNumber ?? ''}" بهذه الصلاحية من ${ofProduct[0].productName}`, missing: true,
    };
  }
  const open = matching.filter((row) => !isFull(row));
  if (open.length === 0) {
    return { error: 'سيريالات البند مكتملة' };
  }
  return open.length === 1 ? { row: open[0] } : { rows: open };
}

/**
 * The product a receiving document's (or a count's) scanned pack is of: the one with the pack's GTIN, or of several that share it,
 * the one the document has rows of. { productId } or { error }.
 *
 * @param {Array<object>} rows       the document's serial rows
 * @param {Array<number>} productIds the products with the pack's GTIN (at least one)
 */
export function scannedProduct(rows, productIds) {
  if (productIds.length === 1) {
    return { productId: productIds[0] };
  }
  const onDocument = productIds.filter((productId) => rows.some((row) => row.productId === productId));
  return onDocument.length === 1 ? { productId: onDocument[0] }
    : { error: 'أكثر من صنف بهذا الـ GTIN: أدخل سيريال العبوة يدوياً' };
}

/**
 * The products a plain barcode names (useOptions('products')'s options): those whose barcode it is, or whose GTIN (a
 * carton's GTIN-14, or a pack's EAN-13 padded).
 */
export function productsOfBarcode(products, scanned) {
  const code = scanned.trim();
  const gtin = gtinOf(code);
  return products.filter((product) => product.code === code || (gtin !== null && product.gtin === gtin));
}

/**
 * The products a document brings in partly with serials and partly without: some of their units have a serial, not
 * all, adding up their rows (SerialsSection's: quantity and serials). For the warning before posting.
 *
 * @returns {Array<{productName: string, quantity: number, serials: number}>}
 */
export function partlySerialized(rows) {
  const byProduct = new Map();
  for (const row of rows) {
    const product = byProduct.get(row.productId) ?? { productName: row.productName, quantity: 0, serials: 0 };
    product.quantity += Number(row.quantity);
    product.serials += row.serials.length;
    byProduct.set(row.productId, product);
  }
  return [...byProduct.values()].filter((product) => product.serials > 0 && product.serials < product.quantity);
}
