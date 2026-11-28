// A product's VAT types (the backend's VatType), as the products form's choices store them
export const VAT_EXEMPT = 'معفي ضريبيا';

/**
 * The fields of a generic form (SchemaCrud) that its other values fix, by field name: shown disabled at that value,
 * and saved so. An exempt product's VAT rate is 0% (the backend stores it so, whatever is sent).
 */
export function fixedFieldValues(schemaName, values) {
  if (schemaName === 'products' && values?.vat_type === VAT_EXEMPT) {
    return { vat_percent: '0' };
  }
  return {};
}
