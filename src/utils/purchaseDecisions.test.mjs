// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionRows, rangeText, RULE_COLORS } from './purchaseDecisions.js';

// The isolates around numbers make the text hard to read in assertions: dropped here
const plain = (text) => text.replace(/[⁦⁩]/g, '');
const rows = (line) => Object.fromEntries(decisionRows(line).map(([label, text]) => [label, plain(text)]));

const DECISION = {
  calculatedAt: '2026-12-01T10:05:33.123456', warehouseId: 3, warehouseName: 'المخزن الرئيسي', faxId: 7,
  faxLineId: 70, supplierCode: 'PAN-1', supplierProductName: 'Panadol', faxDiscount: '25',
  purchaseDiscountKind: 'BEST', purchaseDiscount: '20', purchaseDiscountInvoiceId: 12, difference: '5', scarce: true,
  vital: false, minQuantity: '6', maxQuantity: '12', freeStock: '4', orderedQuantity: '0', expectedStock: '4',
  ruleId: 2, ruleNeverBought: false, ruleDifferenceFrom: '0', ruleDifferenceTo: '10', ruleLevel: 'MAX',
  ruleFactor: '1.5', levelQuantity: '12', target: '18', suggestedQuantity: '14',
};

test('a decision reads as the suggestion showed it, then the rule its difference fits now', () => {
  const shown = rows({ decision: DECISION, differenceRuleId: 5 });

  assert.equal(shown['الكمية المقترحة'], '14');
  assert.equal(shown['خصم الفاكس'], '25% (الفاكس رقم 7، كود المورد PAN-1)');
  assert.equal(shown['خصم الشراء'], '20% (أعلى خصم في المدة، فاتورة مشتريات رقم 12)');
  assert.equal(shown['الفرق عند الاقتراح'], '+5');
  assert.equal(shown['الندرة والحيوية'], 'نادر، غير حيوي');
  assert.equal(shown['الحدان'], 'الأدنى 6، الأقصى 12');
  assert.equal(shown['الرصيد'], 'المتاح 4 + في مسودات المشتريات 0 = 4');
  assert.equal(shown['القاعدة'], 'رقم 2 (من 0 إلى أقل من 10): 1.5 × الحد الأقصى 12 = 18');
  assert.equal(shown['المخزن'], 'المخزن الرئيسي');
  assert.equal(shown['حُسب في'], '01/12/2026 10:05');
  assert.equal(shown['القاعدة الآن'], 'رقم 5 (حسب الفرق الحالي، ولونها لون الخلية)');
});

test('a product never bought, without levels, in all warehouses, with no rule fitting', () => {
  const shown = rows({
    decision: {
      ...DECISION, purchaseDiscountKind: 'NONE', purchaseDiscount: null, purchaseDiscountInvoiceId: null,
      difference: null, minQuantity: null, maxQuantity: null, warehouseId: null, warehouseName: null, ruleId: null,
      ruleNeverBought: null, ruleDifferenceFrom: null, ruleDifferenceTo: null, ruleLevel: null, ruleFactor: null,
    },
    differenceRuleId: null,
  });

  assert.equal(shown['خصم الشراء'], 'لم يُشترَ من قبل');
  assert.equal(shown['الفرق عند الاقتراح'], '—');
  assert.equal(shown['الحدان'], 'لا حدود له (لا طلب عليه)');
  assert.equal(shown['القاعدة'], 'لا قاعدة: لا يُشترى شيء');
  assert.equal(shown['المخزن'], 'كل المخازن');
  assert.equal(shown['القاعدة الآن'], 'لا قاعدة تنطبق على الفرق الحالي');
});

test('a negative difference keeps its sign, and the latest discount is named', () => {
  const shown = rows({ decision: { ...DECISION, purchaseDiscountKind: 'LATEST', difference: '-2.5' } });

  assert.equal(shown['الفرق عند الاقتراح'], '-2.5');
  assert.equal(shown['خصم الشراء'], '20% (آخر خصم، فاتورة مشتريات رقم 12)');
});

test('a range reads as the rules page says it', () => {
  assert.equal(plain(rangeText({ neverBought: true })), 'لم يُشترَ من قبل');
  assert.equal(plain(rangeText({ differenceFrom: null, differenceTo: null })), 'أي فرق');
  assert.equal(plain(rangeText({ differenceFrom: null, differenceTo: '-5' })), 'أقل من -5');
  assert.equal(plain(rangeText({ differenceFrom: '10', differenceTo: null })), 'من 10 فأكثر');
});

test('up to 30 rule colours, #rrggbb in lower case as the backend keeps them, each colour and name once', () => {
  assert.ok(RULE_COLORS.length <= 30, `${RULE_COLORS.length} colours`);
  for (const { value } of RULE_COLORS) {
    assert.match(value, /^#[0-9a-f]{6}$/);
  }
  assert.equal(new Set(RULE_COLORS.map(({ value }) => value)).size, RULE_COLORS.length);
  assert.equal(new Set(RULE_COLORS.map(({ name }) => name)).size, RULE_COLORS.length);
});

test('every rule colour is light enough for the grid\'s dark text', () => {
  // Relative luminance (WCAG): black text on it has a contrast of at least 7:1 from 0.3 up
  const channel = (hex) => {
    const value = parseInt(hex, 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  for (const { value, name } of RULE_COLORS) {
    const [r, g, b] = [1, 3, 5].map((start) => channel(value.slice(start, start + 2)));
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    assert.ok(luminance >= 0.3, `${name} ${value}: ${luminance.toFixed(2)}`);
  }
});
