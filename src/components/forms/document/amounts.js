import { Big } from 'bigdecimal.js';
import { formatAmount } from '@/utils/decimals';

// Decimal text from the backend ("12.5"), formatted for the grid as everywhere else (utils/decimals)
export { formatAmount };

/** A signed difference, formatted as formatAmount does: "+3" for a gain, "-3" for a loss, "0"; empty for none. */
export const formatDifference = (value) => {
  if (value == null || value === '') {
    return '';
  }
  const shown = formatAmount(value);
  // A gain too small to show (under the last decimal shown) is shown as "0", without a sign
  const sign = Big(String(value)).signum() > 0 && shown !== '0' ? '+' : '';
  return `${sign}${shown}`;
};

/** Whether an amount (decimal text) is other than zero. */
export const isNonZero = (value) => value != null && Big(value).signum() !== 0;

// Numbers left to right inside the right-to-left grid, so a sign stays in front ("-3", not "3-"); still aligned
// with the other cells, at the column's start
export const NUMBER_CELL = { direction: 'ltr', textAlign: 'right' };

export const GAIN_COLOR = '#2e7d32';
export const LOSS_COLOR = '#c62828';
