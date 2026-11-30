import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

/**
 * False on the server and while the page is hydrated, true after: until then the page is only HTML, and its
 * handlers (onSubmit, onClick) aren't attached yet.
 */
export function useIsClient() {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false);
}
