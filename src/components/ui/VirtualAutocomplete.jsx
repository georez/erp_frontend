"use client";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Autocomplete } from '@mui/material';
import { Virtuoso } from 'react-virtuoso';
import { activeIndexOf, nextHighlight } from '@/utils/virtualList';

/*
 * MUI's Autocomplete with a virtualized list: only the options in view (and a few around them) are in the page, so a
 * list of thousands opens and scrolls as fast as one of ten. A drop-in for Autocomplete: same props, same look (the
 * list is MUI's own listbox, scrolled by a Virtuoso; the options are rendered by renderOption as usual).
 *
 * MUI finds the options in the page to highlight them, and skips one that isn't there, so:
 * - the list opens (and starts again on each change of what's typed) with its first options rendered at once, for
 *   MUI to highlight the first (autoHighlight);
 * - a key that goes to an option not rendered (End, Home, up past the first) scrolls to it first, then is given to
 *   MUI again;
 * - an option highlighted while not rendered (the chosen value, further down, as the list opens) is scrolled to, and
 *   marked once it's rendered.
 */

// An option's height before it's measured: a small Autocomplete's one-line option
const OPTION_HEIGHT = 36;
// Rendered at once when the list opens, before anything is measured: more than its height shows
const FIRST_RENDERED = 20;
// Rendered beyond the visible ones, above and below (px), so scrolling doesn't show gaps
const OVERSCAN = 300;
// How long a key waits for the option it goes to to be rendered (animation frames)
const RENDER_WAIT_FRAMES = 10;
// MUI's listbox's space above the first option and below the last (it's given as the list's header and footer, so
// it scrolls with the options, not as the listbox's padding)
const LIST_PADDING = 8;
// MUI's class for the highlighted option
const FOCUSED = 'Mui-focused';

/** The listbox's input: its aria-activedescendant is the highlighted option. */
const inputOf = (listbox) => listbox?.ownerDocument.querySelector(`[aria-controls="${CSS.escape(listbox.id)}"]`);
/** The option at an index, if it's rendered. */
const optionAt = (listbox, index) => listbox?.querySelector(`[data-option-index="${index}"]`);

/** The space above the first option and below the last. */
const ListPadding = () => <div style={{ height: LIST_PADDING }} />;
const LIST_PARTS = { Header: ListPadding, Footer: ListPadding };

/** Marks the listbox's highlighted option, if it's rendered; true if it is (or none is highlighted). */
function markActive(listbox) {
  const activeId = inputOf(listbox)?.getAttribute('aria-activedescendant');
  if (!activeId) {
    return true;
  }
  const option = listbox.ownerDocument.getElementById(activeId);
  option?.classList.add(FOCUSED);
  return !!option;
}

/**
 * The listbox: a Virtuoso whose scroller is MUI's listbox (given its props, class and ref), rendering the options (the
 * children, one element each) as they come into view.
 *
 * @param listControl the Autocomplete's handle on the list: { listbox, count, scrollTo(index) }
 * @param typed       what's typed: the list starts again, at its top, on each change
 */
const VirtualListbox = forwardRef(function VirtualListbox({ children, listControl, typed, ...listboxProps }, ref) {
  const options = Array.isArray(children) ? children : [children];
  const [listbox, setListbox] = useState(null);
  const virtuosoRef = useRef(null);
  const listKey = `${typed}|${options.length}`;
  // The options' height, once measured (estimated until then), for the listbox's: up to MUI's most (40vh)
  const [measured, setMeasured] = useState({ listKey, height: null });
  const optionsHeight = (measured.listKey === listKey && measured.height) || options.length * OPTION_HEIGHT;

  // Kept the same between renders: a new one would be called again (with null, then the element) on every render
  const setRefs = useCallback((element) => {
    setListbox(element);
    if (typeof ref === 'function') {
      ref(element);
    } else if (ref) {
      ref.current = element;
    }
  }, [ref]);

  useImperativeHandle(listControl, () => ({
    listbox,
    count: options.length,
    scrollTo: (index) => virtuosoRef.current?.scrollIntoView({ index }),
  }));

  // The highlight moved to an option not rendered: scroll to it (a mouse only highlights what's in view), again on the
  // next frames while it's still the one highlighted and not rendered (a list just opened isn't measured yet)
  useEffect(() => {
    const input = inputOf(listbox);
    if (!input) {
      return undefined;
    }
    let frame = null;
    const followActive = () => {
      cancelAnimationFrame(frame);
      const index = activeIndexOf(input.getAttribute('aria-activedescendant'));
      let frames = 0;
      const scrollToActive = () => {
        const stillActive = activeIndexOf(input.getAttribute('aria-activedescendant')) === index;
        if (index !== -1 && stillActive && !markActive(listbox)) {
          virtuosoRef.current?.scrollIntoView({ index });
          if (++frames < RENDER_WAIT_FRAMES) {
            frame = requestAnimationFrame(scrollToActive);
          }
        }
      };
      scrollToActive();
    };
    followActive();
    const observer = new MutationObserver(followActive);
    observer.observe(input, { attributes: true, attributeFilter: ['aria-activedescendant'] });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [listbox]);

  return <Virtuoso key={listKey} {...listboxProps} ref={virtuosoRef} scrollerRef={setRefs}
    style={{ ...listboxProps.style, height: optionsHeight + 2 * LIST_PADDING, padding: 0 }} components={LIST_PARTS}
    totalListHeightChanged={(height) => setMeasured({ listKey, height })}
    totalCount={options.length} initialItemCount={Math.min(options.length, FIRST_RENDERED)}
    defaultItemHeight={OPTION_HEIGHT} increaseViewportBy={OVERSCAN}
    itemContent={(index) => options[index]} itemsRendered={() => markActive(listbox)} />;
});

export default function VirtualAutocomplete({ slotProps, onKeyDown, onInputChange, ...autocompleteProps }) {
  const listControl = useRef(null);
  const [typed, setTyped] = useState('');
  const { includeInputInList = false, disableListWrap = false, freeSolo = false } = autocompleteProps;
  const handleHomeEndKeys = autocompleteProps.handleHomeEndKeys ?? !freeSolo;

  /** A key that goes to an option not rendered: scrolls to it, and gives MUI the key again once it's rendered. */
  const renderFirst = (event) => {
    const { listbox, count, scrollTo } = listControl.current ?? {};
    const input = inputOf(listbox);
    if (!input) {
      return;
    }
    const current = activeIndexOf(input.getAttribute('aria-activedescendant'));
    const target = nextHighlight(event.key, current, count,
      { includeInputInList, disableListWrap, handleHomeEndKeys });
    if (target == null || target === -1 || optionAt(listbox, target)) {
      return;
    }
    event.defaultMuiPrevented = true;
    event.preventDefault();
    scrollTo(target);
    const { key } = event;
    let frames = 0;
    const giveKeyAgain = () => {
      if (optionAt(listControl.current?.listbox, target)) {
        input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      } else if (++frames < RENDER_WAIT_FRAMES) {
        requestAnimationFrame(giveKeyAgain);
      }
    };
    requestAnimationFrame(giveKeyAgain);
  };

  return <Autocomplete {...autocompleteProps}
    onKeyDown={(event) => {
      onKeyDown?.(event);
      if (!event.defaultMuiPrevented) {
        renderFirst(event);
      }
    }}
    onInputChange={(event, text, reason) => {
      setTyped(text);
      onInputChange?.(event, text, reason);
    }}
    slotProps={{ ...slotProps, listbox: { ...slotProps?.listbox, component: VirtualListbox, listControl, typed } }} />;
}
