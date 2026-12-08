/*
 * What a document page's floating panels share in words (the purchase invoice's, utils/productPanels, and the sales
 * invoice's, utils/salesPanels): which of them are on when a page opens, and their dates.
 */

/** Which panels are on when a page opens: { key: true/false }, each panel's shownByDefault. */
export const defaultShown = (panels) => Object.fromEntries(panels.map(({ key, shownByDefault }) =>
  [key, shownByDefault === true]));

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
