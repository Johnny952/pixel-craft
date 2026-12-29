import { useSyncExternalStore } from "react";

// El aviso no flota: en el celular taparía botones. El menú lo muestra en una línea propia.
let ready = false;
const listeners = new Set<() => void>();

export function announceOffline() {
  ready = true;
  listeners.forEach((listener) => listener());
}

export const useOfflineReady = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => ready,
    () => false,
  );
