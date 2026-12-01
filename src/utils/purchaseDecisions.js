/*
 * What the purchase suggestion decided for a line of a purchase invoice it made (the backend's
 * PurchaseInvoice.Decision), in words for the line's tooltip; and the colours a purchase rule can take, which the
 * invoice's discount difference shows.
 */

/**
 * The colours a purchase rule can take (up to 30): light ones, so the grid's dark text stays readable on them. Each
 * hue twice, light then a little stronger (Material's 100 and 200 shades).
 */
export const RULE_COLORS = [
  { value: '#ffcdd2', name: 'أحمر فاتح' },
  { value: '#ef9a9a', name: 'أحمر' },
  { value: '#f8bbd0', name: 'وردي فاتح' },
  { value: '#f48fb1', name: 'وردي' },
  { value: '#e1bee7', name: 'بنفسجي فاتح' },
  { value: '#ce93d8', name: 'بنفسجي' },
  { value: '#d1c4e9', name: 'أرجواني فاتح' },
  { value: '#b39ddb', name: 'أرجواني' },
  { value: '#c5cae9', name: 'نيلي فاتح' },
  { value: '#9fa8da', name: 'نيلي' },
  { value: '#bbdefb', name: 'أزرق فاتح' },
  { value: '#90caf9', name: 'أزرق' },
  { value: '#b2ebf2', name: 'سماوي فاتح' },
  { value: '#80deea', name: 'سماوي' },
  { value: '#b2dfdb', name: 'فيروزي فاتح' },
  { value: '#80cbc4', name: 'فيروزي' },
  { value: '#c8e6c9', name: 'أخضر فاتح' },
  { value: '#a5d6a7', name: 'أخضر' },
  { value: '#f0f4c3', name: 'ليموني فاتح' },
  { value: '#e6ee9c', name: 'ليموني' },
  { value: '#fff9c4', name: 'أصفر فاتح' },
  { value: '#fff59d', name: 'أصفر' },
  { value: '#ffecb3', name: 'كهرماني فاتح' },
  { value: '#ffe082', name: 'كهرماني' },
  { value: '#ffe0b2', name: 'برتقالي فاتح' },
  { value: '#ffcc80', name: 'برتقالي' },
  { value: '#d7ccc8', name: 'بني فاتح' },
  { value: '#bcaaa4', name: 'بني' },
  { value: '#cfd8dc', name: 'رمادي فاتح' },
  { value: '#b0bec5', name: 'رمادي' },
];

const KINDS = { BEST: 'أعلى خصم في المدة', LATEST: 'آخر خصم' };
const LEVELS = { MIN: 'الحد الأدنى', MAX: 'الحد الأقصى' };

// A left-to-right isolate, so a minus sign (or a code, a date) keeps its place inside the Arabic text
const ltr = (text) => `⁦${text}⁩`;

/** A difference with its sign: "+5", "-2.5", "0". */
const signed = (value) => (value.startsWith('-') || value === '0' ? value : `+${value}`);

/** "dd/mm/yyyy hh:mm" from the backend's ISO date-time ("2026-12-01T10:05:33.123456"). */
function shownDateTime(value) {
  const [date, time = ''] = value.split('T');
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year} ${time.slice(0, 5)}`;
}

/** A rule's range in words, as the rules page says it: from (included) up to (not included), an empty end open. */
export function rangeText({ neverBought, differenceFrom: from, differenceTo: to }) {
  if (neverBought) {
    return 'لم يُشترَ من قبل';
  }
  if (from == null && to == null) {
    return 'أي فرق';
  }
  if (from == null) {
    return `أقل من ${ltr(to)}`;
  }
  if (to == null) {
    return `من ${ltr(from)} فأكثر`;
  }
  return `من ${ltr(from)} إلى أقل من ${ltr(to)}`;
}

function purchaseDiscountText(decision) {
  if (decision.purchaseDiscount == null) {
    return 'لم يُشترَ من قبل';
  }
  const invoice = decision.purchaseDiscountInvoiceId == null ? ''
    : `، فاتورة مشتريات رقم ${decision.purchaseDiscountInvoiceId}`;
  return `${ltr(`${decision.purchaseDiscount}%`)} (${KINDS[decision.purchaseDiscountKind]}${invoice})`;
}

function ruleText(decision) {
  if (decision.ruleId == null) {
    return 'لا قاعدة: لا يُشترى شيء';
  }
  const range = rangeText({
    neverBought: decision.ruleNeverBought, differenceFrom: decision.ruleDifferenceFrom,
    differenceTo: decision.ruleDifferenceTo,
  });
  return `رقم ${decision.ruleId} (${range}): ${ltr(decision.ruleFactor)} × ${LEVELS[decision.ruleLevel]} `
    + `${ltr(decision.levelQuantity)} = ${ltr(decision.target)}`;
}

/**
 * The line's decision as [label, text] rows, as the suggestion showed it, then the rule the line's discount
 * difference fits now (the colour's).
 *
 * @param line an invoice line with a decision (PurchaseInvoice.Line)
 */
export function decisionRows(line) {
  const decision = line.decision;
  const levels = decision.minQuantity == null ? 'لا حدود له (لا طلب عليه)'
    : `الأدنى ${ltr(decision.minQuantity)}، الأقصى ${ltr(decision.maxQuantity)}`;
  return [
    ['الكمية المقترحة', ltr(decision.suggestedQuantity)],
    ['خصم الفاكس', `${ltr(`${decision.faxDiscount}%`)} (الفاكس رقم ${decision.faxId}، كود المورد `
      + `${ltr(decision.supplierCode)})`],
    ['خصم الشراء', purchaseDiscountText(decision)],
    ['الفرق عند الاقتراح', decision.difference == null ? '—' : ltr(signed(decision.difference))],
    ['الندرة والحيوية', `${decision.scarce ? 'نادر' : 'غير نادر'}، ${decision.vital ? 'حيوي' : 'غير حيوي'}`],
    ['الحدان', levels],
    ['الرصيد', `المتاح ${ltr(decision.freeStock)} + في مسودات المشتريات ${ltr(decision.orderedQuantity)} = `
      + `${ltr(decision.expectedStock)}`],
    ['القاعدة', ruleText(decision)],
    ['المخزن', decision.warehouseName ?? 'كل المخازن'],
    ['حُسب في', ltr(shownDateTime(decision.calculatedAt))],
    ['القاعدة الآن', line.differenceRuleId == null ? 'لا قاعدة تنطبق على الفرق الحالي'
      : `رقم ${line.differenceRuleId} (حسب الفرق الحالي، ولونها لون الخلية)`],
  ];
}
