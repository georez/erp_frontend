// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_MESSAGES, errorMessageFromBody, placeholdersOf } from './errorMessages.js';
import { readErrorMessage } from './fetchJson.js';

/*
 * The backend's codes and the params each comes with: a copy of its ErrorCode enum
 * (backend/src/main/java/com/example/backend/errors/ErrorCode.java), where the backend refuses to send any other set.
 * Change both together when a code is added or its params change.
 */
const BACKEND_CODES = {
  UNKNOWN_FIELD: ['field'],
  FIELD_REQUIRED: ['field'],
  FIELD_INVALID: ['field'],
  FIELD_NUMBER_INVALID: ['field', 'integerDigits', 'decimals'],
  FIELD_TOO_LONG: ['field', 'maxLength'],
  GTIN_INVALID: ['field'],
  FIELD_VALUE_TAKEN: ['field'],
  PRODUCT_FIELD_FIXED: ['productName', 'field'],
  FIELD_INVALID_CHOICE: ['field'],
  FAX_COLUMN_REPEATED: ['column', 'otherField', 'field'],
  INVALID_ID: ['id'],
  RECORD_NOT_FOUND: ['id'],
  RECORD_IN_USE: ['id'],

  CONTRA_ACCOUNT_NOT_FOUND: ['accountId'],
  CONTRA_ACCOUNT_SIDE_NOT_ALLOWED: ['debitOrCredit'],
  CONTRA_ACCOUNT_TO_CONTRA_ACCOUNT: ['accountId'],
  CONTRA_ACCOUNT_TO_ITSELF: [],
  PARENT_ACCOUNT_REQUIRED: [],
  PARENT_ACCOUNT_NOT_FOUND: ['accountId'],
  ACCOUNT_SIDE_DIFFERS_FROM_PARENT: ['debitOrCredit'],
  PARENT_ACCOUNT_NOT_NODE: ['accountId'],
  ACCOUNT_INVALID_COMBINATION: [],
  ACCOUNT_PARENT_CYCLE: [],
  ACCOUNT_WITH_LINES_CANT_BE_NODE: [],
  ACCOUNT_WITH_SUB_ACCOUNTS_STAYS_NODE: [],
  ACCOUNT_WITH_CONTRA_ACCOUNTS_STAYS_LEAF: [],
  SEEDED_ACCOUNT_CANT_CHANGE: ['accountId'],

  TOO_MANY_LOGIN_ATTEMPTS: ['minutes'],
  SESSION_ENDED: [],
  PERMISSION_DENIED: ['permission'],
  USER_DISABLED: [],
  USER_NOT_FOUND: ['userId'],
  ROLE_NOT_FOUND: ['roleId'],
  ROLE_IN_USE: ['role', 'users'],
  PERMISSION_UNKNOWN: ['permission'],
  ADMIN_USER_FIXED: [],
  PASSWORD_TOO_SHORT: ['minLength'],
  CURRENT_PASSWORD_WRONG: [],

  SERVER_BUSY: [],

  REPORT_NOT_FOUND: ['report'],
  REPORT_PARAM_UNKNOWN: ['param'],
  REPORT_PARAM_REQUIRED: ['param'],
  REPORT_PARAM_TOO_LONG: ['param', 'maxLength'],
  REPORT_PARAM_INVALID_CHOICE: ['param'],
  REPORT_PARAM_INVALID: ['param'],
  REPORT_PARAM_BEFORE: ['param', 'earliestParam'],

  ENTRY_REQUIRED: [],
  ENTRY_DESCRIPTION_TOO_LONG: ['maxLength'],
  DOCUMENT_TYPE_INVALID: ['maxLength'],
  DOCUMENT_ENTRY_CANT_BE_DATED: [],
  ENTRY_DATED_IN_FUTURE: [],
  LINE_EMPTY: ['line'],
  LINE_AMOUNT_MISSING: ['line'],
  LINE_AMOUNT_NEGATIVE: ['line'],
  LINE_NEEDS_ONE_SIDE: ['line'],
  LINE_TOO_MANY_DECIMALS: ['line', 'maxDecimals'],
  LINE_AMOUNT_TOO_LARGE: ['line'],
  LINE_DESCRIPTION_TOO_LONG: ['line', 'maxLength'],
  LINE_ACCOUNT_NOT_FOUND: ['line', 'accountId'],
  LINE_ACCOUNT_NOT_LEAF: ['line', 'accountId', 'accountName'],
  LINE_ACCOUNT_TAKES_NO_CUSTOMER: ['line', 'accountId', 'accountName'],
  LINE_ACCOUNT_NEEDS_STOCK_DOCUMENT: ['line', 'accountId', 'accountName'],
  LINE_NEEDS_CUSTOMER: ['line', 'accountId', 'accountName'],
  LINE_CUSTOMER_NOT_FOUND: ['line', 'customerId'],
  LINE_ACCOUNT_TAKES_NO_SUPPLIER: ['line', 'accountId', 'accountName'],
  LINE_NEEDS_SUPPLIER: ['line', 'accountId', 'accountName'],
  LINE_SUPPLIER_NOT_FOUND: ['line', 'supplierId'],
  ENTRY_NOT_FOUND: ['entryId'],
  ENTRY_NO_AMOUNTS: ['entryId'],
  ENTRY_NOT_BALANCED: ['entryId', 'debit', 'credit'],
  ENTRY_DOCUMENT_CANT_CHANGE: ['entryId'],
  ENTRY_POSTED: ['entryId'],
  ENTRY_DRAFT_CANT_BE_REVERSED: ['entryId'],
  ENTRY_ALREADY_REVERSED: ['entryId'],
  REVERSAL_BEFORE_ORIGINAL: ['entryId'],
  ENTRY_IN_CLOSED_YEAR: ['year'],
  YEAR_NOT_ENDED: ['year'],
  YEAR_ALREADY_CLOSED: ['year'],
  YEAR_EARLIER_NOT_CLOSED: ['year', 'earlierYear'],
  YEAR_NOT_CLOSED: ['year'],
  YEAR_NOT_LAST_CLOSED: ['year', 'lastClosedYear'],
  ENTRY_INVENTORY_NOT_MATCHING_STOCK: ['entryId'],
  ENTRY_MOVES_STOCK: ['entryId'],
  ENTRY_LINE_NOT_FOUND: ['entryId'],
  JOURNAL_ENTRY_NOT_MANUAL: ['entryId'],
  JOURNAL_LINE_ACCOUNT_REQUIRED: [],
  WAREHOUSE_NOT_FOUND: ['warehouseId'],
  STOCK_PRODUCT_NOT_FOUND: ['line', 'productId'],
  STOCK_QUANTITY_INVALID: ['line'],
  STOCK_INSUFFICIENT: ['line', 'productName', 'warehouseName', 'available'],
  STOCK_DOCUMENT_EMPTY: [],
  STOCK_BATCH_NOT_FOUND: ['line', 'productName', 'batchNumber'],
  STOCK_BATCH_INSUFFICIENT: ['line', 'productName', 'batchNumber', 'available'],
  STOCK_SERIAL_IN_STOCK: ['line', 'productName', 'serialNumber', 'warehouseName'],
  STOCK_SERIAL_OTHER_BATCH: ['line', 'productName', 'serialNumber', 'batchNumber'],
  STOCK_SERIAL_NOT_IN_BATCH: ['line', 'productName', 'serialNumber', 'batchNumber'],
  STOCK_SERIALS_REQUIRED: ['line', 'productName', 'batchNumber', 'withoutSerial'],
  WAREHOUSE_REQUIRED: [],
  SUPPLIER_REQUIRED: [],
  SUPPLIER_NOT_FOUND: ['supplierId'],
  STOCK_DESCRIPTION_TOO_LONG: ['maxLength'],
  PRODUCT_REQUIRED: [],
  PRODUCT_NOT_FOUND: ['productId'],
  QUANTITY_INVALID: [],
  DISCOUNT_INVALID: [],
  DISCOUNT_REQUIRED: [],
  STOCK_LINE_VALUE_TOO_LARGE: ['productName'],
  BATCH_NUMBER_REQUIRED: [],
  BATCH_NUMBER_TOO_LONG: ['maxLength'],
  BATCH_EXPIRY_REQUIRED: [],
  SERIAL_NUMBER_REQUIRED: [],
  SERIAL_NUMBER_TOO_LONG: ['maxLength'],
  SERIAL_ON_DOCUMENT: ['productName', 'serialNumber'],
  SERIAL_IN_STOCK: ['productName', 'serialNumber', 'warehouseName'],
  SERIAL_OTHER_BATCH: ['productName', 'serialNumber', 'batchNumber'],
  DATAMATRIX_SERIALS_MISSING: ['line', 'productName', 'missing'],
  SCANNED_PRODUCT_NOT_ON_DOCUMENT: ['productName'],
  SCANNED_LINE_COMPLETE: ['productName', 'quantity'],
  SCANNED_LINE_DISCOUNT_UNKNOWN: ['productName'],
  SERIAL_SCAN_MISMATCH: ['productName', 'serialNumber', 'batchNumber', 'expiry', 'scannedBatchNumber', 'scannedExpiry'],
  SERIAL_NOT_ON_INVOICE: ['productName', 'serialNumber'],
  SERIAL_NOT_FROM_INVOICE: ['productName', 'serialNumber'],
  SERIAL_NOT_IN_WAREHOUSE: ['productName', 'serialNumber', 'warehouseName'],
  SERIAL_NAMED_ELSEWHERE: ['productName', 'serialNumber', 'invoiceId'],
  SERIALS_NEEDED: ['productName', 'quantity'],
  SERIALS_OVER_QUANTITY: ['productName', 'batchNumber', 'quantity', 'serials'],
  DOCUMENT_SERIAL_NOT_FOUND: ['serialId'],
  STOCK_ADJUSTMENT_NOT_FOUND: ['adjustmentId'],
  STOCK_ADJUSTMENT_POSTED: ['adjustmentId'],
  STOCK_ADJUSTMENT_LINE_NOT_FOUND: ['lineId'],
  COUNTED_QUANTITY_INVALID: [],
  STOCK_DISCOUNT_REQUIRED: ['productName'],
  STOCK_ADJUSTMENT_NO_DIFFERENCE: [],
  OPENING_BALANCE_NOT_FOUND: ['openingBalanceId'],
  OPENING_BALANCE_POSTED: ['openingBalanceId'],
  OPENING_BALANCE_LINE_NOT_FOUND: ['lineId'],
  OPENING_BALANCE_PRODUCT_HAS_MOVED: ['productName', 'warehouseName'],
  CASH_DOCUMENT_CASH_ACCOUNT_REQUIRED: [],
  CASH_DOCUMENT_CASH_ACCOUNT_INVALID: ['accountId'],
  CASH_DOCUMENT_ACCOUNT_REQUIRED: [],
  CASH_DOCUMENT_SAME_ACCOUNT: [],
  CASH_DOCUMENT_AMOUNT_INVALID: [],
  CASH_DOCUMENT_REFERENCE_TOO_LONG: ['maxLength'],
  PAYMENT_NOT_FOUND: ['paymentId'],
  PAYMENT_POSTED: ['paymentId'],
  PAYMENT_NOT_POSTED: ['paymentId'],
  RECEIPT_NOT_FOUND: ['receiptId'],
  RECEIPT_POSTED: ['receiptId'],
  RECEIPT_NOT_POSTED: ['receiptId'],
  SUPPLIER_INVOICE_NUMBER_TOO_LONG: ['maxLength'],
  PURCHASE_INVOICE_NOT_FOUND: ['invoiceId'],
  PURCHASE_INVOICE_POSTED: ['invoiceId'],
  PURCHASE_INVOICE_LINE_NOT_FOUND: ['lineId'],
  PURCHASE_INVOICE_BATCHES_NOT_STARTED: ['invoiceId'],
  PURCHASE_INVOICE_BATCH_NOT_FOUND: ['batchId'],
  PURCHASE_INVOICE_BATCHES_INCOMPLETE: ['productName', 'quantity', 'batched'],
  PURCHASE_RETURN_NOT_FOUND: ['returnId'],
  PURCHASE_RETURN_POSTED: ['returnId'],
  PURCHASE_RETURN_LINE_NOT_FOUND: ['lineId'],
  PURCHASE_RETURN_INVOICE_INVALID: ['invoiceId'],
  PURCHASE_RETURN_OTHER_WAREHOUSE: ['invoiceId'],
  PRODUCT_NOT_ON_INVOICE: ['productName'],
  PURCHASE_RETURN_EXCEEDS_INVOICE: ['productName', 'batchNumber', 'available'],
  PURCHASE_RETURN_EXCEEDS_STOCK: ['productName', 'batchNumber', 'available'],
  BATCH_NOT_FOUND: ['batchNumber'],
  CUSTOMER_REQUIRED: [],
  CUSTOMER_NOT_FOUND: ['customerId'],
  SALES_INVOICE_NOT_FOUND: ['invoiceId'],
  SALES_INVOICE_POSTED: ['invoiceId'],
  SALES_INVOICE_LINE_NOT_FOUND: ['lineId'],
  SALES_INVOICE_BATCHES_NOT_STARTED: ['invoiceId'],
  SALES_INVOICE_BATCHES_STARTED: ['invoiceId'],
  SALES_INVOICE_BATCH_NOT_FOUND: ['batchId'],
  SALES_INVOICE_HAS_LINES: ['invoiceId'],
  SALES_TIER_DISCOUNT_MISSING: ['warehouseName', 'tierName'],
  SALES_DISCOUNT_CHANGE_NOT_ALLOWED: [],
  SALES_STOCK_INSUFFICIENT: ['productName', 'available'],
  SALES_BATCH_NOT_FOUND: ['productName', 'batchNumber'],
  SALES_BATCH_INSUFFICIENT: ['productName', 'batchNumber', 'available'],
  SALES_BATCH_EXPIRED: ['productName', 'batchNumber'],
  SALES_BATCHES_OVER_QUANTITY: ['productName', 'quantity', 'batched'],
  SALES_POST_NEEDS_BATCHES_PHASE: [],
  SALES_CREDIT_LIMIT_EXCEEDED: ['customerName', 'creditLimit', 'balance', 'total'],
  SALES_RETURN_NOT_FOUND: ['returnId'],
  SALES_RETURN_POSTED: ['returnId'],
  SALES_RETURN_LINE_NOT_FOUND: ['lineId'],
  SALES_RETURN_HAS_LINES: ['returnId'],
  SALES_RETURN_INVOICE_INVALID: ['invoiceId'],
  SALES_RETURN_NOT_ON_INVOICE: ['productName', 'batchNumber'],
  SALES_RETURN_EXCEEDS_INVOICE: ['productName', 'batchNumber', 'available'],
  SALES_RETURN_COST_REQUIRED: ['productName'],
  STOCK_TRANSFER_NOT_FOUND: ['transferId'],
  STOCK_TRANSFER_POSTED: ['transferId'],
  STOCK_TRANSFER_LINE_NOT_FOUND: ['lineId'],
  STOCK_TRANSFER_BATCHES_NOT_STARTED: ['transferId'],
  STOCK_TRANSFER_BATCH_NOT_FOUND: ['batchId'],
  STOCK_TRANSFER_HAS_LINES: ['transferId'],
  STOCK_TRANSFER_TO_WAREHOUSE_REQUIRED: [],
  STOCK_TRANSFER_SAME_WAREHOUSE: [],
  STOCK_TRANSFER_STOCK_INSUFFICIENT: ['productName', 'available'],
  STOCK_TRANSFER_BATCH_INSUFFICIENT: ['productName', 'batchNumber', 'available'],
  STOCK_TRANSFER_BATCHES_OVER_QUANTITY: ['productName', 'quantity', 'batched'],
  FAX_NOT_FOUND: ['faxId'],
  FAX_LINE_NOT_FOUND: ['lineId'],
  FAX_FILE_TOO_LARGE: ['maxMegabytes'],
  FAX_FILE_INVALID: [],
  FAX_EMPTY: ['firstRow'],
  FAX_CELL_INVALID: ['row', 'column', 'field'],
  FAX_CELL_TOO_LONG: ['row', 'column', 'field', 'maxLength'],
  FAX_PRODUCT_ALREADY_MATCHED: ['productName', 'code'],
  SUPPLIER_CODE_NOT_FOUND: ['codeId'],
  SUPPLIER_CODE_MATCHED: ['code'],
  REORDER_MAX_BELOW_MIN: [],
  REORDER_JOB_RUNNING: [],
  PURCHASE_RULE_NOT_FOUND: ['ruleId'],
  PURCHASE_RULE_RANGE_INVALID: [],
  PURCHASE_RULE_OVERLAPS: ['ruleId', 'from', 'to'],
  PURCHASE_RULE_NEVER_BOUGHT_TAKEN: ['ruleId'],
  PURCHASE_RULES_INCOMPLETE: ['count'],
  PURCHASE_SUGGESTION_NO_FAXES: [],
  PURCHASE_SUGGESTION_NO_LINES: [],
  PURCHASE_SUGGESTION_WAREHOUSE_REQUIRED: [],
  PURCHASE_SUGGESTION_LINE_UNMATCHED: ['code'],
  PURCHASE_SUGGESTION_PRODUCT_REPEATED: ['productName', 'supplierName'],
  LOGO_TOO_LARGE: ['maxKilobytes'],
  LOGO_TYPE_INVALID: [],
};

test('every backend code has a message, and no other code does', () => {
  assert.deepEqual(Object.keys(ERROR_MESSAGES).sort(), Object.keys(BACKEND_CODES).sort());
});

test('each message shows exactly the params its code comes with', () => {
  for (const [code, params] of Object.entries(BACKEND_CODES)) {
    assert.deepEqual([...new Set(placeholdersOf(ERROR_MESSAGES[code]))].sort(), [...params].sort(), code);
  }
});

test('a known code is shown in Arabic with its params', () => {
  assert.equal(
    errorMessageFromBody({
      errorCode: 'LINE_NEEDS_CUSTOMER',
      errorParams: { line: 2, accountId: 14, accountName: 'حسابات مدينة' },
      errorMessage: 'Line 2: account 14 (حسابات مدينة) needs a customer',
    }, 'fallback'),
    'السطر 2: حدّد العميل للحساب "حسابات مدينة" (رقم 14)');
});

test('a code without params still gets its message', () => {
  assert.equal(errorMessageFromBody({ errorCode: 'SESSION_ENDED' }, 'fallback'), 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
});

test('a param the message needs but the body lacks gives the English message, not a broken one', () => {
  assert.equal(errorMessageFromBody({
    errorCode: 'LINE_NEEDS_CUSTOMER', errorParams: { line: 2 }, errorMessage: 'English',
  }, 'fallback'), 'English');
  assert.equal(errorMessageFromBody({ errorCode: 'RECORD_IN_USE', errorMessage: 'English' }, 'fallback'), 'English',
    'no errorParams at all');
});

test('without a known code, the English message is shown, else the fallback', () => {
  assert.equal(errorMessageFromBody({ errorMessage: 'Report query is not allowed' }, 'fallback'),
    'Report query is not allowed');
  assert.equal(errorMessageFromBody({ errorCode: 'ADDED_LATER', errorMessage: 'English' }, 'fallback'), 'English',
    'a code the frontend doesn\'t know yet');
  assert.equal(errorMessageFromBody({ errorCode: 'constructor', errorMessage: 'English' }, 'fallback'), 'English',
    'not a property of every object');
  assert.equal(errorMessageFromBody({}, 'fallback'), 'fallback');
  assert.equal(errorMessageFromBody(null, 'fallback'), 'fallback');
});

test('param values are shown as given, even ones that look like placeholders', () => {
  assert.equal(errorMessageFromBody({ errorCode: 'FIELD_REQUIRED', errorParams: { field: '{id} $&' } }, 'fallback'),
    'الحقل "{id} $&" مطلوب');
});

test('readErrorMessage reads the message from a failed response', async () => {
  const coded = Response.json({ errorCode: 'RECORD_IN_USE', errorParams: { id: '7' }, errorMessage: 'English' },
    { status: 409 });
  assert.equal(await readErrorMessage(coded), 'لا يمكن حذف السجل رقم 7 لأنه مستخدم في سجلات أخرى');

  const notJson = new Response('<html>Bad gateway</html>', { status: 502, statusText: 'Bad Gateway' });
  assert.equal(await readErrorMessage(notJson), 'Bad Gateway');

  const sessionEnded = new Response(null, { status: 401 });
  assert.equal(await readErrorMessage(sessionEnded), 'انتهت الجلسة. سجّل الدخول مرة أخرى.');
});
