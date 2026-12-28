import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** Each report saves the whole project, so they are spaced out. */
const REPORT_EVERY = 30_000;
/** A longer gap between two ticks means the computer was asleep: that time does not count. */
const MAX_GAP = 5000;

/**
 * Counts seconds while it runs and the page is visible, and hands them over to be stored: every 30 seconds,
 * when it stops and when the page is hidden or closed. Returns the seconds not handed over yet.
 */
export function useStopwatch(running: boolean, onElapsed: (seconds: number) => void): number {
  const [pending, setPending] = useState(0);
  const report = useRef(onElapsed);
  report.current = onElapsed;

  useEffect(() => {
    if (!running) return;
    let ms = 0;
    let last = Date.now();
    let counting = document.visibilityState === "visible";
    const count = () => {
      const now = Date.now();
      if (counting) ms += Math.min(MAX_GAP, Math.max(0, now - last));
      last = now;
    };
    const handOver = () => {
      const seconds = Math.floor(ms / 1000);
      ms -= seconds * 1000;
      setPending(0);
      if (seconds > 0) report.current(seconds);
    };
    const timer = setInterval(() => {
      count();
      if (ms >= REPORT_EVERY) handOver();
      else setPending(Math.floor(ms / 1000));
    }, 1000);
    // useProject saves on these same events. Capturing on window runs first, and flushSync
    // makes the project it saves include these seconds.
    const leave = () => {
      count();
      flushSync(handOver);
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") leave();
      else count();
      counting = document.visibilityState === "visible";
    };
    window.addEventListener("visibilitychange", visibility, true);
    window.addEventListener("pagehide", leave, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("visibilitychange", visibility, true);
      window.removeEventListener("pagehide", leave, true);
      count();
      handOver();
    };
  }, [running]);

  return pending;
}

const two = (n: number) => String(n).padStart(2, "0");

/** «1:02:03». */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
