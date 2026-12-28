import { useEffect, useState } from "react";

/**
 * Keeps the screen on while `active`. Returns whether it is really being held:
 * the browser may lack the feature, and the system may refuse or drop it.
 */
export function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    let pending = false;
    let returned = false;
    const acquire = async () => {
      // The browser drops the lock whenever the page is hidden, so it is asked for on each return.
      if (done || lock || document.visibilityState !== "visible") return;
      if (pending) {
        returned = true;
        return;
      }
      pending = true;
      returned = false;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (done) {
          void next.release();
          return;
        }
        if (!next.released) {
          lock = next;
          setHeld(true);
          next.addEventListener("release", () => {
            lock = null;
            if (!done) setHeld(false);
          });
        }
      } catch {
        // Refused (low battery, policy): the next return tries again.
      } finally {
        pending = false;
      }
      if (returned) void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
      setHeld(false);
    };
  }, [active]);
  return held;
}
