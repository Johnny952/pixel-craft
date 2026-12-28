/**
 * Saves the app on the device so it opens without a connection. `onReady` runs
 * only the first time, when the copy is complete.
 */
export function registerOffline(
  onReady: () => void,
  enabled = import.meta.env.PROD && window.self === window.top,
): void {
  if (!enabled || !("serviceWorker" in navigator)) return;
  const { serviceWorker } = navigator;
  if (!serviceWorker.controller)
    serviceWorker.addEventListener("controllerchange", onReady, { once: true });
  serviceWorker
    .register("/sw.js")
    .catch((error: unknown) => console.warn("Sin copia para usar sin conexión:", error));
}
