import { useSyncExternalStore } from "react";

/** A phone is narrow or, lying on its side, short. */
export const PHONE_QUERY = "(max-width: 899px), (max-height: 499px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(PHONE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}
