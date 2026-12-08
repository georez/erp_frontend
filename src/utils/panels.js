/*
 * What a document page's floating panels share in words (the purchase invoice's, utils/productPanels, and the sales
 * invoice's, utils/salesPanels): which of them are on, and their dates.
 */

/**
 * Which panels are on, from what was stored (JSON of { key: true/false }); a panel's default (shownByDefault) for one
 * the text doesn't name, and for text that isn't such JSON (none stored, or spoiled).
 *
 * @param panels the page's panels: { key, shownByDefault? }
 */
export function shownFrom(text, panels) {
  let stored = {};
  try {
    const parsed = JSON.parse(text ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      stored = parsed;
    }
  } catch {
    // Not JSON: the defaults
  }
  return Object.fromEntries(panels.map(({ key, shownByDefault }) => [key,
    typeof stored[key] === 'boolean' ? stored[key] : shownByDefault === true]));
}

const twoDigits = (number) => String(number).padStart(2, '0');

/** "YYYY-MM-DD" of a Date (the user's own day). */
const dateText = (date) => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;

/** "YYYY-MM-DD" of the date the days before today (a Date: the user's own day). */
export function daysBefore(days, today = new Date()) {
  return dateText(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days));
}

/** "YYYY-MM-DDTHH:mm" of a Date, to the minute (a date-time field's value). */
export const dateTimeText = (date) => `${dateText(date)}T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;

/** What's wrong with a period ("YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" ends, '' for none), or nothing. */
export function periodProblem(from, to) {
  if (!from || !to) {
    return 'اختر بداية الفترة ونهايتها';
  }
  return from > to ? 'بداية الفترة بعد نهايتها' : null;
}

/** A query's URL: the path, then each parameter that has a value. */
export function urlOf(path, params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([name, value]) => {
    if (value != null && value !== '') {
      query.set(name, value);
    }
  });
  return `${path}?${query}`;
}
