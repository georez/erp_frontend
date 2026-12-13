/**
 * The messages users see for backend errors, in Arabic.
 *
 * An error the user can cause comes back as { errorCode, errorParams, errorMessage }: the code says what went wrong
 * and the params give the details (a field's label, a line number, an account's name). Each message below names the
 * params it shows as {placeholders}; they must be the params the backend declares for that code (its ErrorCode enum).
 * The two lists are kept in step by hand; errorMessages.test.mjs holds a copy of the backend's to check this file
 * against. Errors without a code, with a code this file doesn't know yet, or without a param their message needs are
 * shown with the backend's English errorMessage.
 */
export const ERROR_MESSAGES = Object.freeze({
  // --- forms ---
  UNKNOWN_FIELD: 'حقل غير معروف: {field}',
  FIELD_REQUIRED: 'الحقل "{field}" مطلوب',
  FIELD_INVALID: 'قيمة غير صحيحة في الحقل "{field}"',
  FIELD_NUMBER_INVALID:
    'رقم غير صحيح في الحقل "{field}" (الحد الأقصى {integerDigits} رقم قبل العلامة العشرية و{decimals} بعدها)',
  PRODUCT_FIELD_FIXED:
    'لا يمكن تغيير "{field}" للصنف "{productName}" بعد أن صارت له حركات مخزون؛ أضف صنفاً جديداً بالقيمة الجديدة (ويمكن أن يحمل نفس الباركود)',
  GTIN_INVALID: 'القيمة في "{field}" ليست GTIN صحيحاً: 8 أو 12 أو 13 أو 14 رقماً، آخرها رقم التحقق',
  SUPPLEMENT_VAT_REQUIRED: 'المكملات الغذائية لها ضريبة: أدخل "{field}" أكبر من صفر',
  SUPPLEMENT_MINIMUM_DISCOUNT_REQUIRED:
    'المكملات الغذائية تحسب ضريبتها من سعر الجمهور بعد أقل خصم بيع: أدخل "{field}" أكبر من صفر',
  FIELD_VALUE_TAKEN: 'القيمة المدخلة في "{field}" موجودة في سجل آخر',
  FIELD_TOO_LONG: 'النص في الحقل "{field}" أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  FIELD_INVALID_CHOICE: 'اختيار غير صحيح في الحقل "{field}"',
  CREDIT_LIMIT_CHANGE_NOT_ALLOWED: 'ليس لديك صلاحية تحديد حد الائتمان أو تغييره',
  FAX_COLUMN_REPEATED:
    'العمود {column} محدد للحقلين "{otherField}" و"{field}"؛ لكل حقل في الفاكس عمود مختلف (الحقل الفارغ يأخذ عموده الافتراضي)',
  INVALID_ID: 'رقم سجل غير صحيح: {id}',
  RECORD_NOT_FOUND: 'السجل رقم {id} غير موجود',
  RECORD_IN_USE: 'لا يمكن حذف السجل رقم {id} لأنه مستخدم في سجلات أخرى',

  // --- accounts ---
  CONTRA_ACCOUNT_NOT_FOUND: 'الحساب المعكوس ضده رقم {accountId} غير موجود',
  CONTRA_ACCOUNT_SIDE_NOT_ALLOWED: 'الحساب المعاكس يكون عكس طبيعة الحساب المعكوس ضده، فلا يمكن أن يكون "{debitOrCredit}"',
  CONTRA_ACCOUNT_TO_CONTRA_ACCOUNT: 'الحساب رقم {accountId} حساب معاكس، فلا يُعكس ضده حساب آخر',
  CONTRA_ACCOUNT_TO_ITSELF: 'لا يكون الحساب معاكساً لنفسه',
  PARENT_ACCOUNT_REQUIRED: 'اختر الحساب الأم (الحساب المعاكس وحده يوضع تحت الحساب الأم للحساب المعكوس ضده)',
  PARENT_ACCOUNT_NOT_FOUND: 'الحساب الأم رقم {accountId} غير موجود أو لا يمكن اختياره كحساب أم',
  ACCOUNT_SIDE_DIFFERS_FROM_PARENT: 'طبيعة الحساب تكون مثل طبيعة الحساب الأم، فلا يمكن أن تكون "{debitOrCredit}"',
  PARENT_ACCOUNT_NOT_NODE: 'الحساب الأم رقم {accountId} يجب أن يكون حساباً رئيسياً (NODE)',
  ACCOUNT_INVALID_COMBINATION: 'بيانات الحساب غير متوافقة: راجع الحساب الأم والحساب المعاكس ونوع الحساب (NODE/LEAF)',
  ACCOUNT_PARENT_CYCLE: 'لا يمكن أن يكون الحساب الأم هو الحساب نفسه أو أحد حساباته الفرعية',
  ACCOUNT_WITH_LINES_CANT_BE_NODE: 'على هذا الحساب قيود، فلا يمكن تحويله إلى حساب رئيسي (NODE)',
  ACCOUNT_WITH_SUB_ACCOUNTS_STAYS_NODE: 'لهذا الحساب حسابات فرعية، فيبقى حساباً رئيسياً (NODE) بنفس الطبيعة (مدين أو دائن)',
  ACCOUNT_WITH_CONTRA_ACCOUNTS_STAYS_LEAF:
    'لهذا الحساب حسابات معاكسة، فيبقى حساباً فرعياً (LEAF) عادياً بنفس الطبيعة (مدين أو دائن)',
  SEEDED_ACCOUNT_CANT_CHANGE: 'الحساب رقم {accountId} من الحسابات الأساسية للنظام ولا يمكن تعديله أو حذفه',

  // --- login ---
  TOO_MANY_LOGIN_ATTEMPTS: 'محاولات دخول فاشلة كثيرة. حاول مرة أخرى بعد {minutes} دقيقة.',
  SESSION_ENDED: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',

  // --- any request ---
  PERMISSION_DENIED: 'ليست لديك صلاحية: {permission}',

  // --- users and roles ---
  USER_DISABLED: 'هذا المستخدم موقوف. راجع مدير النظام.',
  USER_NOT_FOUND: 'المستخدم رقم {userId} غير موجود',
  ROLE_NOT_FOUND: 'الدور رقم {roleId} غير موجود',
  ROLE_IN_USE: 'لا يمكن حذف الدور "{role}": لدى {users} من المستخدمين',
  PERMISSION_UNKNOWN: 'صلاحية غير معروفة: {permission}',
  ADMIN_USER_FIXED: 'المستخدم admin لديه كل الصلاحيات ولا يمكن إيقافه أو تعديله من هنا، ويغيّر كلمة مروره بنفسه',
  PASSWORD_TOO_SHORT: 'كلمة المرور قصيرة: {minLength} أحرف على الأقل',
  CURRENT_PASSWORD_WRONG: 'كلمة المرور الحالية غير صحيحة',

  // --- any change ---
  SERVER_BUSY: 'الخادم مشغول بتعديلات مستخدمين آخرين، فلم يُحفظ هذا التعديل. حاول مرة أخرى.',

  // --- report params ---
  REPORT_NOT_FOUND: 'التقرير "{report}" غير موجود',
  REPORT_PARAM_UNKNOWN: 'معيار غير معروف في التقرير: {param}',
  REPORT_PARAM_REQUIRED: 'المعيار "{param}" مطلوب',
  REPORT_PARAM_TOO_LONG: 'النص في المعيار "{param}" أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  REPORT_PARAM_INVALID_CHOICE: 'اختيار غير صحيح في المعيار "{param}"',
  REPORT_PARAM_INVALID: 'قيمة غير صحيحة في المعيار "{param}"',
  REPORT_PARAM_BEFORE: 'المعيار "{param}" لا يمكن أن يكون قبل "{earliestParam}"',

  // --- ledger ---
  ENTRY_REQUIRED: 'بيانات القيد مطلوبة',
  ENTRY_DESCRIPTION_TOO_LONG: 'بيان القيد أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  DOCUMENT_TYPE_INVALID: 'نوع المستند غير صحيح (الحد الأقصى {maxLength} حرف)',
  DOCUMENT_ENTRY_CANT_BE_DATED: 'قيد المستند يسري من لحظة ترحيله، فلا يمكن تحديد تاريخ له',
  ENTRY_DATED_IN_FUTURE: 'لا يمكن أن يكون تاريخ القيد في المستقبل',
  LINE_EMPTY: 'السطر {line} فارغ',
  LINE_AMOUNT_MISSING: 'السطر {line}: أدخل المدين والدائن (أحدهما صفر)',
  LINE_AMOUNT_NEGATIVE: 'السطر {line}: لا يمكن أن يكون المبلغ سالباً',
  LINE_NEEDS_ONE_SIDE: 'السطر {line}: يكون المبلغ في جانب واحد فقط، مدين أو دائن',
  LINE_TOO_MANY_DECIMALS: 'السطر {line}: المبلغ به أرقام عشرية أكثر من المسموح (الحد الأقصى {maxDecimals})',
  LINE_AMOUNT_TOO_LARGE: 'السطر {line}: المبلغ أكبر من المسموح',
  LINE_DESCRIPTION_TOO_LONG: 'السطر {line}: البيان أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  LINE_ACCOUNT_NOT_FOUND: 'السطر {line}: الحساب رقم {accountId} غير موجود',
  LINE_ACCOUNT_NOT_LEAF:
    'السطر {line}: الحساب "{accountName}" (رقم {accountId}) حساب رئيسي، والترحيل يكون على الحسابات الفرعية فقط',
  LINE_ACCOUNT_TAKES_NO_CUSTOMER: 'السطر {line}: الحساب "{accountName}" (رقم {accountId}) لا يُحدَّد له عميل',
  LINE_ACCOUNT_NEEDS_STOCK_DOCUMENT:
    'السطر {line}: الحساب "{accountName}" (رقم {accountId}) لا يُرحَّل عليه إلا من مستندات المخزون',
  LINE_NEEDS_CUSTOMER: 'السطر {line}: حدّد العميل للحساب "{accountName}" (رقم {accountId})',
  LINE_CUSTOMER_NOT_FOUND: 'السطر {line}: العميل رقم {customerId} غير موجود',
  LINE_ACCOUNT_TAKES_NO_SUPPLIER: 'السطر {line}: الحساب "{accountName}" (رقم {accountId}) لا يُحدَّد له مورد',
  LINE_NEEDS_SUPPLIER: 'السطر {line}: حدّد المورد للحساب "{accountName}" (رقم {accountId})',
  LINE_SUPPLIER_NOT_FOUND: 'السطر {line}: المورد رقم {supplierId} غير موجود',
  LINE_ACCOUNT_TAKES_NO_WAREHOUSE:
    'السطر {line}: الحساب "{accountName}" (رقم {accountId}) لا يُحدَّد له مخزن؛ المخزن لحسابات الإيرادات والمصروفات فقط',
  LINE_WAREHOUSE_NOT_FOUND: 'السطر {line}: المخزن رقم {warehouseId} غير موجود',
  ENTRY_NOT_FOUND: 'القيد رقم {entryId} غير موجود',
  ENTRY_NO_AMOUNTS: 'القيد رقم {entryId} ليس به مبالغ',
  ENTRY_NOT_BALANCED: 'القيد رقم {entryId} غير متوازن: المدين {debit} والدائن {credit}',
  ENTRY_DOCUMENT_CANT_CHANGE: 'لا يمكن تغيير المستند المرتبط بالقيد رقم {entryId}',
  ENTRY_POSTED: 'القيد رقم {entryId} مُرحَّل ولا يمكن تعديله أو حذفه؛ ألغِه بقيد عكسي',
  ENTRY_DRAFT_CANT_BE_REVERSED: 'القيد رقم {entryId} مسودة؛ عدّله أو احذفه بدلاً من عكسه',
  ENTRY_ALREADY_REVERSED: 'القيد رقم {entryId} تم عكسه من قبل',
  REVERSAL_BEFORE_ORIGINAL: 'لا يمكن أن يكون تاريخ القيد العكسي قبل تاريخ القيد رقم {entryId}',
  ENTRY_IN_CLOSED_YEAR: 'سنة {year} مقفلة: لا يُرحَّل قيد بتاريخ فيها. أعد فتحها من إقفال السنة لتصحيحها',

  // year closing (YearClosingService)
  YEAR_NOT_ENDED: 'سنة {year} لم تنتهِ بعد: تُقفل السنة بعد انتهائها',
  YEAR_ALREADY_CLOSED: 'سنة {year} مقفلة بالفعل',
  YEAR_EARLIER_NOT_CLOSED: 'أقفل سنة {earlierYear} أولاً: تُقفل السنوات بالترتيب قبل سنة {year}',
  YEAR_NOT_CLOSED: 'سنة {year} غير مقفلة',
  YEAR_NOT_LAST_CLOSED: 'تُعاد فتح آخر سنة مقفلة فقط ({lastClosedYear})، لا سنة {year}',
  ENTRY_INVENTORY_NOT_MATCHING_STOCK: 'مبالغ حساب المخزون في القيد رقم {entryId} لا تساوي قيمة حركات المخزون',
  ENTRY_MOVES_STOCK: 'القيد رقم {entryId} به حركات مخزون، فلا يُعكَس؛ صحّحه بمستند مخزون آخر',
  ENTRY_LINE_NOT_FOUND: 'السطر غير موجود في القيد رقم {entryId}؛ ربما حُذف',

  // --- manual journal entries ---
  JOURNAL_ENTRY_NOT_MANUAL: 'القيد رقم {entryId} قيد مستند؛ يتغير أو يُلغى من مستنده فقط',
  JOURNAL_LINE_ACCOUNT_REQUIRED: 'حدّد الحساب',

  // --- stock ---
  WAREHOUSE_NOT_FOUND: 'المخزن رقم {warehouseId} غير موجود',
  STOCK_PRODUCT_NOT_FOUND: 'السطر {line}: الصنف رقم {productId} غير موجود',
  STOCK_QUANTITY_INVALID: 'السطر {line}: الكمية غير صحيحة (عدد صحيح من الوحدات لا يساوي صفراً)',
  STOCK_INSUFFICIENT: 'السطر {line}: الرصيد غير كافٍ من "{productName}" في "{warehouseName}" (المتاح {available})',
  STOCK_DOCUMENT_EMPTY: 'المستند ليس به أسطر',
  STOCK_BATCH_NOT_FOUND: 'السطر {line}: لا توجد تشغيلة "{batchNumber}" للصنف "{productName}"',
  STOCK_BATCH_INSUFFICIENT: 'السطر {line}: رصيد التشغيلة "{batchNumber}" من "{productName}" غير كافٍ (المتاح {available})',
  STOCK_SERIAL_IN_STOCK: 'السطر {line}: السيريال "{serialNumber}" من "{productName}" موجود بالفعل في "{warehouseName}"',
  STOCK_SERIAL_OTHER_BATCH: 'السطر {line}: السيريال "{serialNumber}" من "{productName}" تابع للتشغيلة "{batchNumber}"',
  STOCK_SERIAL_NOT_IN_BATCH: 'السطر {line}: السيريال "{serialNumber}" من "{productName}" غير موجود في التشغيلة "{batchNumber}" بهذا المخزن',
  STOCK_SERIALS_REQUIRED: 'السطر {line}: في التشغيلة "{batchNumber}" من "{productName}" {withoutSerial} قطعة فقط بدون سيريال؛ حدّد سيريالات الباقي',

  // --- stock documents, alike ---
  WAREHOUSE_REQUIRED: 'حدّد المخزن',
  SUPPLIER_REQUIRED: 'حدّد المورد',
  SUPPLIER_NOT_FOUND: 'المورد رقم {supplierId} غير موجود',
  STOCK_DESCRIPTION_TOO_LONG: 'البيان أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  PRODUCT_REQUIRED: 'حدّد الصنف',
  PRODUCT_NOT_FOUND: 'الصنف رقم {productId} غير موجود',
  QUANTITY_INVALID: 'الكمية غير صحيحة (عدد صحيح من الوحدات، واحد أو أكثر)',
  DISCOUNT_INVALID: 'نسبة الخصم غير صحيحة (من 0 إلى 100، والحد الأقصى 3 أرقام عشرية)',
  DISCOUNT_REQUIRED: 'أدخل نسبة الخصم',
  STOCK_LINE_VALUE_TOO_LARGE: 'قيمة سطر "{productName}" أكبر من المسموح',
  BONUS_INVALID: 'البونص عدد صحيح من الوحدات، صفر أو أكثر',
  PURCHASE_BONUS_EXEMPT_PRODUCT: 'البونص للأصناف الخاضعة للضريبة (مكملات غذائية) فقط، و"{productName}" معفي ضريبيا',
  VAT_OVER_PRICE: 'ضريبة سطر "{productName}" أكبر من قيمته بعد الخصم: الخصم أكبر من أن تبقى له قيمة بدون ضريبة',
  BATCH_NUMBER_REQUIRED: 'أدخل رقم التشغيلة',
  BATCH_NUMBER_TOO_LONG: 'رقم التشغيلة أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  BATCH_EXPIRY_REQUIRED: 'أدخل تاريخ صلاحية التشغيلة',
  SERIAL_NUMBER_REQUIRED: 'أدخل رقم السيريال',
  SERIAL_NUMBER_TOO_LONG: 'رقم السيريال أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  SERIAL_ON_DOCUMENT: 'السيريال "{serialNumber}" من "{productName}" مُدخل في المستند بالفعل',
  SERIAL_IN_STOCK: 'السيريال "{serialNumber}" من "{productName}" موجود بالفعل في "{warehouseName}"',
  SERIAL_OTHER_BATCH: 'السيريال "{serialNumber}" من "{productName}" تابع للتشغيلة "{batchNumber}"',
  DATAMATRIX_SERIALS_MISSING:
    'السطر {line}: الصنف "{productName}" يحمل DataMatrix فلا يتحرك إلا بسيريال لكل وحدة، و{missing} من وحداته بدون سيريال',
  SCANNED_PRODUCT_NOT_ON_DOCUMENT: 'الصنف "{productName}" ليس في الفاتورة',
  SCANNED_LINE_COMPLETE: 'كل وحدات "{productName}" ({quantity}) لها تشغيلاتها: لا مكان لعبوة أخرى',
  SCANNED_LINE_DISCOUNT_UNKNOWN: 'أدخل سطراً للصنف "{productName}" بخصمه أولاً، ثم امسح عبواته',
  SERIAL_SCAN_MISMATCH:
    'السيريال "{serialNumber}" من "{productName}" مسجل في التشغيلة "{batchNumber}" بصلاحية {expiry}، والعبوة الممسوحة تقول التشغيلة "{scannedBatchNumber}" بصلاحية {scannedExpiry}',
  SERIAL_NOT_ON_INVOICE: 'السيريال "{serialNumber}" من "{productName}" لم يُبع في هذه الفاتورة',
  SERIAL_NOT_FROM_INVOICE: 'السيريال "{serialNumber}" من "{productName}" لم يرد في هذه الفاتورة',
  SERIAL_NOT_IN_WAREHOUSE: 'السيريال "{serialNumber}" من "{productName}" غير موجود في "{warehouseName}"',
  SERIAL_NAMED_ELSEWHERE: 'السيريال "{serialNumber}" من "{productName}" محجوز لفاتورة المبيعات رقم {invoiceId}',
  SERIALS_NEEDED: 'باقي "{productName}" ({quantity}) في تشغيلات بها قطع بسيريال: حدّد سيريالاتها أو تشغيلاتها',
  SERIALS_OVER_QUANTITY: 'سيريالات التشغيلة "{batchNumber}" من "{productName}" ({serials}) أكثر من كميتها ({quantity})',
  DOCUMENT_SERIAL_NOT_FOUND: 'السيريال رقم {serialId} غير موجود في المستند',

  // --- stock adjustments ---
  STOCK_ADJUSTMENT_NOT_FOUND: 'تسوية المخزون رقم {adjustmentId} غير موجودة',
  STOCK_ADJUSTMENT_POSTED: 'تسوية المخزون رقم {adjustmentId} مُرحَّلة ولا يمكن تعديلها؛ صحّحها بتسوية أخرى',
  STOCK_ADJUSTMENT_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في التسوية',
  COUNTED_QUANTITY_INVALID: 'الكمية الفعلية غير صحيحة (عدد صحيح من الوحدات، صفر أو أكثر)',
  STOCK_DISCOUNT_REQUIRED: 'الكمية الفعلية من "{productName}" صارت أكبر من الرصيد: أدخل نسبة الخصم في سطره',
  STOCK_ADJUSTMENT_NO_DIFFERENCE: 'كل الكميات الفعلية تساوي الرصيد، فلا يوجد ما يُرحَّل',
  STOCK_ADJUSTMENT_HAS_LINES: 'لا يمكن تغيير المخزن بعد إدخال أصناف التسوية رقم {adjustmentId}؛ احذف الأصناف أولاً',

  // --- opening balances ---
  OPENING_BALANCE_NOT_FOUND: 'الرصيد الافتتاحي رقم {openingBalanceId} غير موجود',
  OPENING_BALANCE_POSTED: 'الرصيد الافتتاحي رقم {openingBalanceId} مُرحَّل ولا يمكن تعديله؛ صحّحه بتسوية مخزون',
  OPENING_BALANCE_HAS_LINES: 'لا يمكن تغيير المخزن بعد إدخال أصناف الرصيد الافتتاحي رقم {openingBalanceId}؛ احذف الأصناف أولاً',
  OPENING_BALANCE_PRODUCT_HAS_MOVED:
    'للصنف "{productName}" حركات في "{warehouseName}" بالفعل، فلا يُدخَل له رصيد افتتاحي فيه؛ صحّح رصيده بتسوية مخزون',
  OPENING_BALANCE_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في الرصيد الافتتاحي',

  // --- payments and receipts ---
  CASH_DOCUMENT_CASH_ACCOUNT_REQUIRED: 'اختر الخزينة أو البنك',
  CASH_DOCUMENT_CASH_ACCOUNT_INVALID: 'الحساب رقم {accountId} ليس خزينة ولا حساب بنك',
  CASH_DOCUMENT_ACCOUNT_REQUIRED: 'اختر الحساب',
  CASH_DOCUMENT_SAME_ACCOUNT: 'لا يمكن أن يكون الحساب هو نفسه الخزينة أو البنك',
  CASH_DOCUMENT_AMOUNT_INVALID: 'المبلغ يجب أن يكون أكبر من صفر، وبحد أقصى رقمين عشريين',
  CASH_DOCUMENT_REFERENCE_TOO_LONG: 'رقم المرجع أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  CASH_DOCUMENT_WAREHOUSE_NOT_ALLOWED: 'يُحدَّد المخزن لحسابات الإيرادات والمصروفات فقط',
  PAYMENT_NOT_FOUND: 'سند الصرف رقم {paymentId} غير موجود',
  PAYMENT_POSTED: 'سند الصرف رقم {paymentId} مُرحَّل ولا يمكن تعديله؛ صحّحه بعكس السند',
  PAYMENT_NOT_POSTED: 'سند الصرف رقم {paymentId} مسودة؛ عدّله أو احذفه بدلاً من عكسه',
  RECEIPT_NOT_FOUND: 'سند القبض رقم {receiptId} غير موجود',
  RECEIPT_POSTED: 'سند القبض رقم {receiptId} مُرحَّل ولا يمكن تعديله؛ صحّحه بعكس السند',
  RECEIPT_NOT_POSTED: 'سند القبض رقم {receiptId} مسودة؛ عدّله أو احذفه بدلاً من عكسه',

  // --- purchase invoices ---
  SUPPLIER_INVOICE_NUMBER_TOO_LONG: 'رقم فاتورة المورد أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  PURCHASE_INVOICE_NOT_FOUND: 'فاتورة المشتريات رقم {invoiceId} غير موجودة',
  PURCHASE_INVOICE_POSTED: 'فاتورة المشتريات رقم {invoiceId} مُرحَّلة ولا يمكن تعديلها؛ صحّحها بمرتجع مشتريات',
  PURCHASE_INVOICE_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في الفاتورة',
  PERIOD_INVALID: 'بداية الفترة بعد نهايتها',
  PURCHASE_INVOICE_BATCHES_NOT_STARTED: 'أدخل أصناف الفاتورة رقم {invoiceId} أولاً، ثم انتقل إلى إدخال التشغيلات',
  PURCHASE_INVOICE_BATCH_NOT_FOUND: 'التشغيلة رقم {batchId} غير موجودة في الفاتورة',
  PURCHASE_INVOICE_BATCHES_INCOMPLETE: 'تشغيلات "{productName}" مجموعها {batched} والكمية {quantity}: يجب أن يتساويا',

  // --- purchase returns ---
  PURCHASE_RETURN_NOT_FOUND: 'مرتجع المشتريات رقم {returnId} غير موجود',
  PURCHASE_RETURN_POSTED: 'مرتجع المشتريات رقم {returnId} مُرحَّل ولا يمكن تعديله',
  PURCHASE_RETURN_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في المرتجع',
  PURCHASE_RETURN_HAS_LINES: 'لا يمكن تغيير المورد أو المخزن أو الفاتورة بعد إدخال سطور المرتجع رقم {returnId}؛ احذف السطور أولاً',
  PURCHASE_RETURN_INVOICE_INVALID: 'فاتورة المشتريات رقم {invoiceId} ليست فاتورة مُرحَّلة لهذا المورد',
  PURCHASE_RETURN_OTHER_WAREHOUSE: 'المرتجع من فاتورة المشتريات رقم {invoiceId} يكون من مخزنها',
  PRODUCT_NOT_ON_INVOICE: 'الصنف "{productName}" ليس في فاتورة المشتريات',
  PURCHASE_RETURN_EXCEEDS_STOCK:
    'لا يوجد في المخزن من "{productName}" (التشغيلة "{batchNumber}") إلا {available}: لا يمكن إرجاع أكثر من ذلك',
  PURCHASE_RETURN_EXCEEDS_INVOICE:
    'لا يمكن إرجاع أكثر من {available} من "{productName}" (التشغيلة "{batchNumber}") من هذه الفاتورة',
  PURCHASE_RETURN_BONUS_LINE_PARTLY:
    '"{productName}" جاء في الفاتورة ببونص: يُرتجع كله ({units} وحدة) في مرتجع واحد أو لا يُرتجع، وفي المرتجع منه {returning}',
  BATCH_NOT_FOUND: 'التشغيلة "{batchNumber}" غير موجودة',
  CUSTOMER_STOPPED: 'العميل "{customerName}" موقوف التعامل: لا تُعمل له فواتير بيع',
  SUPPLIER_STOPPED: 'المورد "{supplierName}" موقوف التعامل: لا تُعمل له فواتير شراء',
  PRODUCT_PURCHASE_FORBIDDEN: 'الصنف "{productName}" ممنوع الشراء',
  PRODUCT_SALE_FORBIDDEN: 'الصنف "{productName}" ممنوع البيع',
  BATCH_RECALLED: 'التشغيلة "{batchNumber}" من الصنف "{productName}" مسحوبة بالمنشور رقم {circularNumber} بتاريخ {circularDate}',
  // sales invoices (SalesInvoiceService)
  CUSTOMER_REQUIRED: 'حدّد العميل',
  CUSTOMER_NOT_FOUND: 'العميل رقم {customerId} غير موجود',
  SALES_INVOICE_NOT_FOUND: 'فاتورة المبيعات رقم {invoiceId} غير موجودة',
  SALES_INVOICE_POSTED: 'فاتورة المبيعات رقم {invoiceId} مُرحَّلة ولا يمكن تعديلها؛ صحّحها بمرتجع مبيعات',
  SALES_PACKETS_NOT_YET: 'عدد الطرود يُسجَّل بعد انتقال الفاتورة رقم {invoiceId} إلى مرحلة التشغيلات أو بعد ترحيلها',
  SALES_PACKETS_INVALID: '"{field}" يجب أن يكون عدداً صحيحاً من 0',
  SALES_PACKETS_NONE: 'عدد الطرود وعدد طرود الثلاجة لا يكونان صفراً معاً',
  SALES_INVOICE_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في الفاتورة',
  SALES_INVOICE_BATCHES_NOT_STARTED: 'انتقل إلى إدخال التشغيلات في الفاتورة رقم {invoiceId} أولاً',
  SALES_INVOICE_BATCHES_STARTED: 'انتقلت الفاتورة رقم {invoiceId} إلى مرحلة التشغيلات، فلا تتغير أصنافها؛ للتعديل اضغط "رجوع إلى الأصناف"',
  SALES_INVOICE_BATCH_NOT_FOUND: 'التشغيلة رقم {batchId} غير موجودة في الفاتورة',
  SALES_INVOICE_HAS_LINES: 'لا يمكن تغيير العميل أو المخزن بعد إدخال أصناف الفاتورة رقم {invoiceId}؛ احذف الأصناف أولاً',
  SALES_TIER_DISCOUNT_MISSING: 'لا يوجد خصم للشريحة "{tierName}" في "{warehouseName}"',
  SALES_DISCOUNT_CHANGE_NOT_ALLOWED: 'ليس لديك صلاحية تعديل خصم البيع',
  SALES_STOCK_INSUFFICIENT: 'المتاح للبيع من "{productName}" {available} فقط (الرصيد مطروحاً منه المحجوز لفواتير أخرى)',
  SALES_BATCH_NOT_FOUND: 'لا توجد تشغيلة "{batchNumber}" للصنف "{productName}"',
  SALES_BATCH_INSUFFICIENT: 'المتاح من التشغيلة "{batchNumber}" للصنف "{productName}" {available} فقط',
  SALES_BATCH_EXPIRED: 'التشغيلة "{batchNumber}" للصنف "{productName}" منتهية الصلاحية ولا تُباع',
  SALES_BATCHES_OVER_QUANTITY: 'تشغيلات "{productName}" مجموعها {batched}، أكثر من الكمية {quantity}',
  SALES_POST_NEEDS_BATCHES_PHASE: 'ليس لديك صلاحية الترحيل دون إدخال التشغيلات؛ انتقل إلى إدخال التشغيلات أولاً',
  SALES_CREDIT_LIMIT_EXCEEDED: 'رصيد "{customerName}" {balance} ومع الفاتورة ({total}) يتجاوز حد الائتمان {creditLimit}',
  SALES_QUOTA_EXCEEDED: 'الكوتا لا تسمح بترحيل هذه الكميات (الكمية / المتبقي): {lines}. ارجع إلى مرحلة الأصناف واحفظ هذه الأصناف مرة أخرى ثم رحّل',
  // sales returns (SalesReturnService)
  RETURN_REASON_NOT_FOUND: 'سبب الإرجاع رقم {reasonId} غير موجود',
  RETURN_REASON_REQUIRED: 'اختر سبب إرجاع واحداً على الأقل للتشغيلة "{batchNumber}" من "{productName}"',
  RETURN_REASON_NAME_FIXED: 'سبب الإرجاع "{name}" مستخدم في سطور مرتجعات، ولا يمكن تغيير نصه',
  RETURN_NEEDS_INVOICE: 'إرجاع الفاتورة كاملة يكون لمرتجع على فاتورة؛ المرتجع رقم {returnId} ليس على فاتورة',
  RETURN_INVOICE_NOTHING_LEFT: 'لم يبقَ من الفاتورة رقم {invoiceId} ما يمكن إرجاعه',
  RETURN_NET_BELOW_ZERO:
    'لا يمكن إرجاع هذه الكمية من التشغيلة "{batchNumber}" للصنف "{productName}": نصيبها من ضريبة الفاتورة أكبر من نصيبها مما دُفع فيها، فيصبح صافيها أقل من صفر. أرجعها مع كمية أكبر',
  SALES_RETURN_NOT_FOUND: 'مرتجع المبيعات رقم {returnId} غير موجود',
  SALES_RETURN_POSTED: 'مرتجع المبيعات رقم {returnId} مُرحَّل ولا يمكن تعديله',
  SALES_RETURN_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في المرتجع',
  SALES_RETURN_HAS_LINES: 'لا يمكن تغيير العميل أو المخزن أو الفاتورة بعد إدخال سطور المرتجع رقم {returnId}؛ احذف السطور أولاً',
  SALES_RETURN_INVOICE_INVALID: 'فاتورة المبيعات رقم {invoiceId} غير موجودة أو غير مُرحَّلة أو لعميل آخر',
  SALES_RETURN_NOT_ON_INVOICE: 'لم تُسحب التشغيلة "{batchNumber}" من "{productName}" في هذه الفاتورة',
  SALES_RETURN_EXCEEDS_INVOICE: 'المتاح للإرجاع من التشغيلة "{batchNumber}" للصنف "{productName}" {available} فقط',
  SALES_RETURN_COST_REQUIRED: 'أدخل خصم التكلفة لـ "{productName}"',
  SALES_RETURN_COST_UNDER_VAT:
    'تكلفة "{productName}" بخصم التكلفة المدخل أقل من ضريبة الوحدة: خصم التكلفة (شامل الضريبة) أكبر من أن تبقى للبضاعة قيمة',
  // stock transfers (StockTransferService)
  STOCK_TRANSFER_NOT_FOUND: 'التحويل المخزني رقم {transferId} غير موجود',
  STOCK_TRANSFER_POSTED: 'التحويل المخزني رقم {transferId} مُرحَّل ولا يمكن تعديله؛ صحّحه بتحويل عكسي',
  STOCK_TRANSFER_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في التحويل',
  STOCK_TRANSFER_BATCHES_NOT_STARTED: 'انتقل إلى إدخال التشغيلات في التحويل رقم {transferId} أولاً',
  STOCK_TRANSFER_BATCH_NOT_FOUND: 'التشغيلة رقم {batchId} غير موجودة في التحويل',
  STOCK_TRANSFER_HAS_LINES: 'لا يمكن تغيير المخزنين بعد إدخال أصناف التحويل رقم {transferId}؛ احذف الأصناف أولاً',
  STOCK_TRANSFER_TO_WAREHOUSE_REQUIRED: 'حدّد المخزن المحوَّل إليه',
  STOCK_TRANSFER_SAME_WAREHOUSE: 'المخزن المحوَّل إليه هو نفسه المحوَّل منه؛ اختر مخزناً آخر',
  STOCK_TRANSFER_STOCK_INSUFFICIENT: 'رصيد "{productName}" في المخزن المحوَّل منه {available} فقط',
  STOCK_TRANSFER_BATCH_INSUFFICIENT: 'رصيد التشغيلة "{batchNumber}" للصنف "{productName}" في المخزن المحوَّل منه {available} فقط',
  STOCK_TRANSFER_BATCHES_OVER_QUANTITY: 'تشغيلات "{productName}" مجموعها {batched}، أكثر من الكمية {quantity}',

  // --- faxes: row and column are the Excel cell's, field what it holds ---
  FAX_NOT_FOUND: 'الفاكس رقم {faxId} غير موجود',
  FAX_LINE_NOT_FOUND: 'السطر رقم {lineId} غير موجود في الفاكس',
  FAX_FILE_TOO_LARGE: 'ملف الفاكس أكبر من المسموح (الحد الأقصى {maxMegabytes} ميجابايت)',
  FAX_FILE_INVALID: 'الملف ليس ملف Excel يمكن قراءته (xlsx أو xls، بلا كلمة مرور)',
  FAX_EMPTY: 'لا توجد أصناف في الفاكس من الصف {firstRow}؛ راجع أعمدة الفاكس وأول صف بيانات في ادخال الموردين',
  FAX_CELL_INVALID: 'الصف {row}، العمود {column} ({field}): قيمة غير صحيحة؛ راجع الملف أو أعمدة الفاكس للمورد',
  FAX_CELL_TOO_LONG: 'الصف {row}، العمود {column} ({field}): النص أطول من {maxLength} حرف',
  FAX_PRODUCT_ALREADY_MATCHED: 'الصنف "{productName}" مربوط بكود آخر لنفس المورد ({code})؛ لكل صنف كود واحد عند المورد',
  SUPPLIER_CODE_NOT_FOUND: 'كود المورد رقم {codeId} غير موجود؛ ربما حذفه مستخدم آخر. حدّث القائمة',
  SUPPLIER_CODE_MATCHED: 'كود المورد "{code}" مربوط بصنف الآن؛ يُستبعد ويُحذف غير المربوط فقط. حدّث القائمة',

  // --- reorder jobs ---
  REORDER_MAX_BELOW_MIN: 'معامل الحد الأقصى أقل من معامل الحد الأدنى',
  REORDER_JOB_RUNNING: 'مهام الشراء تعمل الآن؛ انتظر حتى تنتهي ثم أعد المحاولة',

  // --- purchase rules and suggestions ---
  PURCHASE_RULE_NOT_FOUND: 'القاعدة رقم {ruleId} غير موجودة',
  PURCHASE_RULE_RANGE_INVALID: 'بداية مدى الفرق يجب أن تكون أقل من نهايته',
  // The range's ends isolated left to right (\u2066…\u2069), so a minus sign stays in front of its number
  PURCHASE_RULE_OVERLAPS:
    'المدى يتداخل مع القاعدة رقم {ruleId} (من \u2066{from}\u2069 إلى أقل من \u2066{to}\u2069) لنفس الندرة والحيوية',
  PURCHASE_RULE_NEVER_BOUGHT_TAKEN: 'لنفس الندرة والحيوية قاعدة للأصناف التي لم تُشترَ من قبل (رقم {ruleId})',
  PURCHASE_RULES_INCOMPLETE: 'قواعد الشراء لا تغطي {count} حالة؛ أكملها في صفحة قواعد الشراء أولاً',
  PURCHASE_SUGGESTION_NO_FAXES: 'اختر فاكساً واحداً على الأقل',
  PURCHASE_SUGGESTION_NO_LINES: 'اختر صنفاً واحداً على الأقل',
  PURCHASE_SUGGESTION_WAREHOUSE_REQUIRED: 'اختر المخزن الذي تدخله البضاعة',
  PURCHASE_SUGGESTION_LINE_UNMATCHED: 'كود المورد {code} غير مربوط بصنف',
  PURCHASE_SUGGESTION_PRODUCT_REPEATED: 'الصنف "{productName}" مختار مرتين من "{supplierName}"؛ فاتورة المشتريات تأخذ الصنف مرة واحدة',
  PURCHASE_SUGGESTION_OUT_OF_DATE: 'سطر "{productName}" في الاقتراح لم يعد صالحاً (تغيّر، أو رُبط كود المورد بصنف آخر): أعد حساب الاقتراح ثم أنشئ المسودات',

  // --- settings ---
  LOGO_TOO_LARGE: 'الشعار أكبر من المسموح (الحد الأقصى {maxKilobytes} كيلوبايت)',
  LOGO_TYPE_INVALID: 'الشعار يجب أن يكون صورة PNG أو JPEG',
  WATERMARK_TOO_LARGE: 'العلامة المائية أكبر من المسموح (الحد الأقصى {maxKilobytes} كيلوبايت)',
  WATERMARK_TYPE_INVALID: 'العلامة المائية يجب أن تكون صورة PNG أو JPEG',

  // --- migrating from another system: the file's, then a row's ---
  MIGRATION_SHEET_NOT_FOUND: 'لا توجد ورقة ترحيل باسم {sheet}',
  MIGRATION_FILE_TOO_LARGE: 'الملف أكبر من المسموح (الحد الأقصى {maxMegabytes} ميجابايت)',
  MIGRATION_FILE_INVALID: 'الملف ليس ملف Excel يمكن قراءته (xlsx أو xls)، أو عليه كلمة مرور',
  MIGRATION_HEADER_MISMATCH:
    'عنوان العمود {column} في الصف الأول من ورقة "{sheetTitle}" يجب أن يكون "{expected}": استخدم النموذج دون تغيير عناوين أعمدته أو ترتيبها',
  MIGRATION_SHEET_EMPTY: 'لا توجد صفوف بيانات تحت صف العناوين',
  MIGRATION_CELL_REQUIRED: 'الصف {row}، العمود {column} ({field}): مطلوب',
  MIGRATION_CELL_TOO_LONG: 'الصف {row}، العمود {column} ({field}): أطول من المسموح (الحد الأقصى {maxLength} حرف)',
  MIGRATION_NUMBER_INVALID:
    'الصف {row}، العمود {column} ({field}): يجب أن يكون رقماً 0 أو أكبر، لا تزيد خاناته العشرية على {decimals}',
  MIGRATION_PERCENT_INVALID:
    'الصف {row}، العمود {column} ({field}): يجب أن يكون نسبة من 0 إلى 100، لا تزيد خاناتها العشرية على {decimals}',
  MIGRATION_GTIN_INVALID: 'الصف {row}، العمود {column} ({field}): ليس GTIN صحيحاً: 8 أو 12 أو 13 أو 14 رقماً، آخرها رقم التحقق',
  MIGRATION_SUPPLEMENT_MINIMUM_REQUIRED:
    'الصف {row}، العمود {column} ({field}): الصنف الخاضع للضريبة (مكملات غذائية) يحتاج أقل خصم بيع أكبر من 0، تحسب منه ضريبته',
  MIGRATION_YES_NO_INVALID: 'الصف {row}، العمود {column} ({field}): يجب أن يكون نعم أو لا',
  MIGRATION_NAME_NOT_FOUND: 'الصف {row}، العمود {column} ({field}): لا يوجد "{value}"؛ أضفه أولاً من ورقته أو من شاشة إدخاله',
  MIGRATION_VALUE_REPEATED: 'الصف {row}، العمود {column} ({field}): "{value}" مكرر في الملف، ورد أولاً في الصف {firstRow}',
  MIGRATION_VALUE_EXISTS: 'الصف {row}، العمود {column} ({field}): "{value}" موجود من قبل في سجل آخر',
  MIGRATION_QUANTITY_INVALID: 'الصف {row}، العمود {column} ({field}): يجب أن تكون عدداً صحيحاً 1 أو أكبر',
  MIGRATION_DATE_INVALID: 'الصف {row}، العمود {column} ({field}): ليس تاريخاً صحيحاً؛ اكتبه يوم/شهر/سنة أو شهر/سنة',
  MIGRATION_RECORD_REQUIRED: 'الصف {row}: اذكر {field} بكوده القديم أو باسمه',
  MIGRATION_RECORD_MISMATCH: 'الصف {row}: الكود القديم "{oldCode}" ليس كود "{name}"',
  MIGRATION_PRODUCT_HAS_MOVED:
    'الصف {row}: للصنف "{productName}" حركات في "{warehouseName}" من قبل، فلا يأخذ رصيداً افتتاحياً فيه؛ صحح رصيده بتسوية مخزون',
  MIGRATION_PRODUCT_ON_DRAFT:
    'الصف {row}: الصنف "{productName}" في مسودة الرصيد الافتتاحي رقم {openingBalanceId} لـ"{warehouseName}"؛ احذفه منها أو احذف المسودة أولاً',
  MIGRATION_LINE_REPEATED: 'الصف {row}: نفس التشغيلة (المخزن والصنف ورقم التشغيلة والصلاحية) في الصف {firstRow}',
  MIGRATION_SERIAL_LINE_NOT_FOUND: 'الصف {row}: لا يوجد في الورقة الأولى صف بهذا المخزن والصنف ورقم التشغيلة والصلاحية',
  MIGRATION_SERIALS_OVER_QUANTITY:
    'الصف {row}: سيريالات التشغيلة {batchNumber} للصنف "{productName}" أكثر من كميتها ({quantity})',
  MIGRATION_ACCOUNT_NOT_LEAF: 'الصف {row}، العمود {column} ({field}): الحساب "{value}" له حسابات فرعية؛ اكتب الرصيد على حساب فرعي',
  MIGRATION_ACCOUNT_INVENTORY:
    'الصف {row}، العمود {column} ({field}): لا يُكتب رصيد على "{value}": يأتي من الرصيد الافتتاحي للمخزون؛ اكتب قيمة المخزون في الدفاتر القديمة على حساب أرصدة افتتاحية',
  MIGRATION_ACCOUNT_HAS_PARTIES: 'الصف {row}، العمود {column} ({field}): رصيد "{value}" يُكتب لكل طرف في ورقة "{sheetTitle}"',
  MIGRATION_DEBIT_AND_CREDIT: 'الصف {row}: اكتب المدين أو الدائن، لا الاثنين',
  MIGRATION_BALANCES_UNBALANCED: 'مجموع المدين ({debit}) لا يساوي مجموع الدائن ({credit})؛ الفرق {difference}',
  MIGRATION_BALANCES_EMPTY: 'لا توجد أرصدة في الملف',
  MIGRATION_OPENING_ENTRY_EXISTS:
    'يوجد قيد افتتاحي من قبل (رقم {entryId}): احذف مسودته، أو اعكسه إن كان مرحّلاً، قبل استيراد الأرصدة من جديد',
  MIGRATION_SETTLE_ACCOUNT_INVALID: 'لا يُسوّى رصيد أرصدة افتتاحية على الحساب رقم {accountId}',
  MIGRATION_SETTLING_DRAFT_EXISTS: 'قيد التسوية رقم {entryId} لم يُرحّل بعد: ارحّله، أو احذفه قبل إنشاء غيره',
  MIGRATION_PARENT_ACCOUNT_INVALID:
    'الصف {row}، العمود {column} ({field}): لا تُفتح حسابات تحت "{value}"؛ اختر حساباً رئيسياً (أو حساباً رئيسياً في صف قبله)',
  MIGRATION_SUPPLIER_CODE_EXISTS: 'الصف {row}: للمورد "{supplierName}" الكود "{code}" من قبل',
  MIGRATION_SUPPLIER_PRODUCT_EXISTS:
    'الصف {row}: الصنف "{productName}" مربوط من قبل بكود المورد "{supplierName}" "{code}"؛ للصنف كود واحد عند كل مورد',
  MIGRATION_MAX_BELOW_MIN: 'الصف {row}: الحد الأقصى أقل من الحد الأدنى',
  MIGRATION_LEVEL_REPEATED: 'الصف {row}: للصنف حد في نفس المخزن في الصف {firstRow}',
  MIGRATION_STOCK_LEVELS_JOB_ON:
    'مهمة الحد الأدنى والأقصى تعمل كل ليلة، فتستبدل الحدود المستوردة بحدود محسوبة من المبيعات: ألغِ تشغيلها الليلي من صفحة مهام الشراء وإعداداتها أولاً',
  MIGRATION_OPENING_BALANCES_ZERO: 'رصيد حساب أرصدة افتتاحية صفر: لا شيء يُسوّى',
  MIGRATION_STOP_REASON_NOT_STOPPED: 'الصف {row}، العمود {column} ({field}): سبب الإيقاف للموقوف التعامل فقط',
  MIGRATION_RECALL_EXISTS: 'الصف {row}: التشغيلة "{batchNumber}" من الصنف "{productName}" مسحوبة من قبل',
  MIGRATION_RECALL_REPEATED: 'الصف {row}: نفس الصنف ورقم التشغيلة في الصف {firstRow}',
});

const PLACEHOLDER = /\{(\w+)\}/g;

/** The names of the {placeholders} in a message, in order. */
export function placeholdersOf(message) {
  return [...message.matchAll(PLACEHOLDER)].map(match => match[1]);
}

/**
 * The message to show for a backend error body: the Arabic message for its errorCode with its params filled in;
 * else (no code, an unknown code, or a param the message needs is missing) its errorMessage; else the fallback.
 *
 * @param {{errorCode?: string, errorParams?: object, errorMessage?: string} | null} body  the error response's JSON
 * @param {string} fallback  for a body without either, e.g. a proxy's error page
 * @returns {string}
 */
export function errorMessageFromBody(body, fallback) {
  const code = body?.errorCode;
  // Object.hasOwn: a code like "constructor" must not find Object.prototype's
  if (typeof code === 'string' && Object.hasOwn(ERROR_MESSAGES, code)) {
    const message = ERROR_MESSAGES[code];
    const params = body.errorParams ?? {};
    if (placeholdersOf(message).every(name => params[name] !== undefined && params[name] !== null)) {
      return message.replace(PLACEHOLDER, (_, name) => String(params[name]));
    }
  }
  return body?.errorMessage || fallback;
}
