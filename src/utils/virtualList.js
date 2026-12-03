/*
 * The keyboard in a virtualized Autocomplete (components/ui/VirtualAutocomplete): MUI moves the highlight only to an
 * option it finds in the page, and skips the others, so the option a key goes to has to be rendered first. These
 * say which option that is, as MUI works it out (useAutocomplete's changeHighlightedIndex).
 */

// MUI's PageUp/PageDown step
const PAGE_SIZE = 5;

// How far each key moves the highlight: a step, or to the first or last option
const MOVES = { ArrowDown: 1, ArrowUp: -1, PageDown: PAGE_SIZE, PageUp: -PAGE_SIZE, Home: 'start', End: 'end' };

/** The index of the option an input's aria-activedescendant names (`<id>-option-<index>`), or -1 for none. */
export function activeIndexOf(activeId) {
  const match = /-option-(\d+)$/.exec(activeId ?? '');
  return match ? Number(match[1]) : -1;
}

/**
 * The option a key highlights in an open list, or null for a key that doesn't move the highlight; -1 is the input
 * itself (includeInputInList).
 *
 * @param key     the key pressed (event.key)
 * @param current the highlighted option, -1 for none
 * @param count   how many options the list has
 * @param options the Autocomplete's includeInputInList, disableListWrap and handleHomeEndKeys
 */
export function nextHighlight(key, current, count, { includeInputInList, disableListWrap, handleHomeEndKeys }) {
  const move = MOVES[key];
  if (move == null || count === 0 || ((key === 'Home' || key === 'End') && !handleHomeEndKeys)) {
    return null;
  }
  const last = count - 1;
  if (move === 'start') {
    return 0;
  }
  if (move === 'end') {
    return last;
  }
  const next = current + move;
  if (next < 0) {
    if (next === -1 && includeInputInList) {
      return -1;
    }
    return (disableListWrap && current !== -1) || Math.abs(move) > 1 ? 0 : last;
  }
  if (next > last) {
    if (next === last + 1 && includeInputInList) {
      return -1;
    }
    return disableListWrap || Math.abs(move) > 1 ? last : 0;
  }
  return next;
}
