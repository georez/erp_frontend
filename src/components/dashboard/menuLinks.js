/*
 * The dashboard menu's links (DrawerForm), grouped into modules, in the order they're shown. Each opens a window: a
 * table's generic form, a report, or a document's page, with the link's text as the window's title. Each names the
 * permissions that open it (backend permissions.json): the menu shows it to a user with any of them.
 */

/** The permission to open a report (backend resources/reports/{reportName}). */
const reportPermission = (reportName) => `GET /api/report/${reportName}/metadata`;

/** A table's generic form (SchemaCrud), e.g. "customers". */
const formLink = (text, schemaName) => ({
  text, url: `/dashboard/form?schemaName=${schemaName}&formTitle=${encodeURIComponent(text)}`,
  permissions: [`GET /api/schemacrud/${schemaName}`],
});

/** A report shown in the generic report screen. */
const reportLink = (text, reportName) => ({
  text, url: `/dashboard/report?reportName=${reportName}&formTitle=${encodeURIComponent(text)}`,
  permissions: [reportPermission(reportName)],
});

/** A page of its own (urlToComponentMap), e.g. "settings", opened by the permissions. */
const pageLink = (text, page, permissions) => ({
  text, url: `/dashboard/${page}?formTitle=${encodeURIComponent(text)}`, permissions,
});

/** A report with a page of its own, e.g. "trial-balance". */
const reportPageLink = (text, page, reportName) => pageLink(text, page, [reportPermission(reportName)]);

/** A document's page, e.g. "purchase-invoice": for a user who may open a document, or start one. */
const documentLink = (text, page, api) => pageLink(text, page, [`GET ${api}/{id}`, `POST ${api}`]);

export const MENU_MODULES = [
  {
    title: 'الحسابات',
    links: [
      formLink('ادخال الحسابات', 'accounts'),
      reportLink('تقرير الحسابات', 'accountsReport'),
      documentLink('قيد يومية', 'journal-entry', '/api/journal-entries'),
      documentLink('سند صرف', 'payment', '/api/payments'),
      reportLink('تقرير سندات الصرف', 'paymentsReport'),
      documentLink('سند قبض', 'receipt', '/api/receipts'),
      reportLink('تقرير سندات القبض', 'receiptsReport'),
      reportLink('دفتر اليومية', 'generalJournalReport'),
      reportLink('تقرير القيود', 'journalEntriesReport'),
      reportPageLink('دليل الحسابات', 'chart-of-accounts', 'chartOfAccountsReport'),
      reportPageLink('ميزان المراجعة', 'trial-balance', 'trialBalanceReport'),
      reportPageLink('قائمة الدخل', 'income-statement', 'incomeStatementReport'),
      reportPageLink('قائمة الدخل حسب المخزن', 'warehouse-income-statement', 'warehouseIncomeStatementReport'),
      reportPageLink('الميزانية', 'balance-sheet', 'balanceSheetReport'),
      pageLink('إقفال السنة', 'year-closing', ['GET /api/year-closings']),
      reportPageLink('كشف حساب', 'account-statement', 'accountStatementReport'),
    ],
  },
  {
    title: 'العملاء',
    links: [
      formLink('ادخال العملاء', 'customers'),
      formLink('ادخال تصنيف العملاء', 'customer_categories'),
      reportLink('تقرير تصنيف العملاء', 'customerCategoriesReport'),
      formLink('ادخال شرائح العملاء', 'customer_tiers'),
      reportLink('تقرير شرائح العملاء', 'customerTiersReport'),
      formLink('ادخال أسباب إيقاف التعامل مع العملاء', 'customer_stop_reasons'),
      reportLink('تقرير أسباب إيقاف التعامل مع العملاء', 'customerStopReasonsReport'),
      reportLink('تقرير العملاء', 'customersReport'),
      formLink('ادخال المحافظات', 'governorates'),
      reportLink('تقرير المحافظات', 'governoratesReport'),
      formLink('ادخال المدن', 'cities'),
      reportLink('تقرير المدن', 'citiesReport'),
      formLink('ادخال المناطق', 'areas'),
      reportLink('تقرير المناطق', 'areasReport'),
      formLink('ادخال خطوط السير', 'routes'),
      reportLink('تقرير خطوط السير', 'routesReport'),
      reportPageLink('كشف حساب عميل', 'customer-statement', 'customerStatementReport'),
      reportPageLink('أرصدة العملاء', 'customer-balances', 'customerBalancesReport'),
    ],
  },
  {
    title: 'الموردين',
    links: [
      formLink('ادخال الموردين', 'suppliers'),
      formLink('ادخال تصنيف الموردين', 'supplier_categories'),
      reportLink('تقرير تصنيف الموردين', 'supplierCategoriesReport'),
      formLink('ادخال أسباب إيقاف التعامل مع الموردين', 'supplier_stop_reasons'),
      reportLink('تقرير أسباب إيقاف التعامل مع الموردين', 'supplierStopReasonsReport'),
      reportLink('تقرير الموردين', 'suppliersReport'),
      reportPageLink('كشف حساب مورد', 'supplier-statement', 'supplierStatementReport'),
      reportPageLink('أرصدة الموردين', 'supplier-balances', 'supplierBalancesReport'),
    ],
  },
  {
    title: 'الأصناف والمخازن',
    links: [
      formLink('ادخال الأصناف', 'products'),
      reportLink('تقرير الأصناف', 'productsReport'),
      reportLink('اصناف ذات سعرين', 'twoPriceProductsReport'),
      formLink('ادخال تصنيف الأصناف', 'product_categories'),
      reportLink('تقرير تصنيف الأصناف', 'productCategoriesReport'),
      formLink('ادخال الشركات المصنعة', 'manufacturers'),
      reportLink('تقرير الشركات المصنعة', 'manufacturersReport'),
      formLink('ادخال المخازن', 'warehouses'),
      reportLink('تقرير المخازن', 'warehousesReport'),
      formLink('ادخال خصومات الشرائح', 'warehouse_tier_discounts'),
      reportLink('تقرير خصومات الشرائح', 'warehouseTierDiscountsReport'),
      reportLink('تقرير الاصناف مفصله', 'invoiceBatchLinesReport'),
      formLink('ادخال التشغيلات المسحوبة', 'recalled_batches'),
      reportLink('تقرير التشغيلات المسحوبة', 'recalledBatchesReport'),
      reportLink('تقرير التشغيلات المسحوبة في المخزون', 'recalledBatchesInStockReport'),
    ],
  },
  {
    title: 'المشتريات',
    links: [
      documentLink('فاتورة مشتريات', 'purchase-invoice', '/api/purchase-invoices'),
      reportLink('تقرير فواتير المشتريات', 'purchaseInvoicesReport'),
      documentLink('مرتجع مشتريات', 'purchase-return', '/api/purchase-returns'),
      reportLink('تقرير مرتجعات المشتريات', 'purchaseReturnsReport'),
      reportLink('اصناف مردودات المشتريات', 'purchaseReturnItemsReport'),
      reportLink('اصناف المشتريات', 'purchaseItemsReport'),
    ],
  },
  {
    title: 'الفاكسات',
    links: [
      pageLink('استيراد فاكس', 'fax', ['POST /api/faxes']),
      reportLink('تقرير الفاكسات', 'faxesReport'),
      reportLink('حركة صنف في الفاكسات', 'productFaxesReport'),
      formLink('ادخال أكواد أصناف الموردين', 'supplier_products'),
      reportLink('تقرير أكواد أصناف الموردين', 'supplierProductsReport'),
      pageLink('ربط أكواد الموردين', 'supplier-codes', ['GET /api/supplier-codes']),
      reportLink('أكواد موردين غير مربوطة', 'unmatchedSupplierProductsReport'),
      pageLink('مهام الشراء وإعداداتها', 'reorder-jobs', ['GET /api/reorder']),
      reportLink('تقرير زيادات الاصناف', 'overstockReport'),
      reportLink('بيانات شراء الأصناف', 'productPurchasingReport'),
      pageLink('قواعد الشراء', 'purchase-rules', ['GET /api/purchase-rules']),
      pageLink('اقتراح الشراء', 'purchase-suggestion', ['POST /api/purchase-suggestions/calculate']),
      reportLink('تقرير النواقص', 'shortagesReport'),
    ],
  },
  {
    title: 'المبيعات',
    links: [
      documentLink('فاتورة مبيعات', 'sales-invoice', '/api/sales-invoices'),
      reportLink('تقرير فواتير المبيعات', 'salesInvoicesReport'),
      reportLink('تقرير الكميات المحجوزة', 'salesReservationsReport'),
      reportLink('الاصناف المطلوبه غير المتوفره', 'unmetDemandReport'),
      pageLink('تسجيل عدد الطرود', 'sales-packets', ['GET /api/sales-invoices/{id}/packets']),
      documentLink('مرتجع مبيعات', 'sales-return', '/api/sales-returns'),
      reportLink('تقرير مرتجعات المبيعات', 'salesReturnsReport'),
      reportLink('اصناف مرتجعات المبيعات', 'salesReturnItemsReport'),
      reportLink('اصناف المبيعات و مردودات المبيعات لعميل في مده', 'customerSalesAndReturnItemsReport'),
      reportLink('ربحية فواتير المبيعات بعد مرتجعاتها', 'salesInvoiceProfitReport'),
      reportLink('نسبة ربح الشرائح', 'customerTierProfitReport'),
      reportLink('اصناف المبيعات', 'salesItemsReport'),
      formLink('ادخال أسباب الإرجاع', 'return_reasons'),
      reportLink('تقرير أسباب الإرجاع', 'returnReasonsReport'),
      reportLink('تقرير المرتجعات حسب السبب', 'returnsByReasonReport'),
    ],
  },
  {
    title: 'المخزون',
    links: [
      documentLink('رصيد افتتاحي للمخزون', 'opening-balance', '/api/opening-balances'),
      reportLink('تقرير الأرصدة الافتتاحية', 'openingBalancesReport'),
      reportLink('اصناف الرصيد الافتتاحى', 'openingBalanceItemsReport'),
      documentLink('تسوية مخزون', 'stock-adjustment', '/api/stock-adjustments'),
      documentLink('تحويل مخزني', 'stock-transfer', '/api/stock-transfers'),
      reportLink('تقرير أرصدة المخزون', 'stockBalancesReport'),
      reportLink('ركود الاصناف', 'stagnantStockReport'),
      reportLink('المخزون في لحظة', 'stockAsOfReport'),
      reportPageLink('حركة صنف', 'product-movements', 'productMovementsReport'),
      reportLink('تقرير تسويات المخزون', 'stockAdjustmentsReport'),
      reportLink('تقرير التحويلات المخزنية', 'stockTransfersReport'),
      reportLink('تقرير التشغيلات والصلاحية', 'stockBatchesReport'),
      reportLink('تقرير السيريالات في المخزون', 'serialsInStockReport'),
      reportLink('تقرير تاريخ سيريال', 'serialHistoryReport'),
      reportLink('تقرير حركات المخزون', 'stockMovementsReport'),
    ],
  },
  {
    title: 'الإعدادات',
    links: [
      // Not by GET /api/settings: every role that prints reads the settings, and only who may change them sees the page
      pageLink('الإعدادات', 'settings', ['PUT /api/settings', 'PUT /api/settings/logo', 'DELETE /api/settings/logo',
        'PUT /api/settings/sales-drafts', 'PUT /api/settings/sales-discount-rounding', 'PUT /api/settings/watermark',
        'DELETE /api/settings/watermark']),
      pageLink('المستخدمون', 'users', ['GET /api/users']),
      pageLink('الأدوار', 'roles', ['GET /api/roles']),
      reportLink('سجل الدخول', 'loginEventsReport'),
      reportLink('المستخدمين', 'usersReport'),
      pageLink('ترحيل البيانات من نظام آخر', 'migration', ['GET /api/migration/sheets']),
    ],
  },
];

/** The modules and links the user may open (usePermissions' has); a module with none is left out. */
export function permittedModules(has) {
  return MENU_MODULES
    .map((module) => ({ ...module, links: module.links.filter((link) => link.permissions.some(has)) }))
    .filter((module) => module.links.length > 0);
}
