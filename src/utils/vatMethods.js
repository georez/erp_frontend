// The suppliers' VAT methods (the backend's VatMethod), as the suppliers form's choice stores them
export const DISCOUNT_THEN_DISCOUNT = 'طريقة حساب خصم ثم خصم';
// What a new purchase invoice's lines take before its draft says: every supplier's default
export const DEFAULT_VAT_METHOD = DISCOUNT_THEN_DISCOUNT;

// What a sale's discount is called: sales take VAT by خصم ثم خصم (the backend's VatMethod.SALES), VAT included
export const SALES_DISCOUNT_LABEL = 'الخصم شامل الضريبة %';

/**
 * What a purchase line's discount is called under the supplier's VAT method: the discount typed means something
 * different under each. Under خصم ثم خصم it's the whole line's, bonus and VAT included. An invoice posted before VAT
 * methods (null) took VAT on top of the discount.
 */
export function purchaseDiscountLabel(vatMethod) {
  return vatMethod === DISCOUNT_THEN_DISCOUNT ? 'الخصم شامل البونص والضريبة %' : 'الخصم %';
}

/**
 * What a purchase return line's discount is called: against an invoice it's the invoice line's (purchaseDiscountLabel);
 * without one it's typed, under خصم ثم خصم VAT included (a return has no bonus).
 */
export function purchaseReturnDiscountLabel(vatMethod, againstInvoice) {
  if (againstInvoice) {
    return purchaseDiscountLabel(vatMethod);
  }
  return vatMethod === DISCOUNT_THEN_DISCOUNT ? 'الخصم شامل الضريبة %' : 'الخصم %';
}
