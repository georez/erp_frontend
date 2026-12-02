'use client';

import { useCallback, useState } from 'react';

/**
 * The product a document page last pointed at, for its side panels: an entry row's product when one changes, or the
 * grid row the focus moved to (follow, from the grids). An entry row cleared (no product) leaves the panels on what
 * they showed; follow(null) clears them (e.g. a new document).
 *
 * @param entryProductIds each entry row's product, in a fixed order (none while a row has none)
 * @return [the product followed (none until one is pointed at), follow(productId)]
 */
export function useFollowedProduct(entryProductIds) {
  const [followed, setFollowed] = useState({ entries: entryProductIds, productId: null });

  // An entry row's product changed since the last render: it's followed now (set while rendering, React's way of
  // adjusting state to a change in what's given, so no render shows the old product)
  const changed = entryProductIds.findIndex((productId, index) => productId !== followed.entries[index]);
  let productId = followed.productId;
  if (changed !== -1) {
    productId = entryProductIds[changed] ?? followed.productId;
    setFollowed({ entries: entryProductIds, productId });
  }

  const follow = useCallback((product) => setFollowed((previous) => ({ ...previous, productId: product })), []);
  return [productId, follow];
}
