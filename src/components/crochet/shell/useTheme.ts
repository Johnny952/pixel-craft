import { useEffect, useState, useSyncExternalStore } from "react";

/** Avisa cuando cambia la clase del documento, que es donde se elige el tema. */
function onThemeChange(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * El tema ya puesto en el documento. Los canvas leen los colores de la interfaz al
 * pintar: entra en las dependencias de su efecto para repintarse cuando cambia.
 */
export const useThemeClass = () =>
  useSyncExternalStore(
    onThemeChange,
    () => document.documentElement.className,
    () => "",
  );

export function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem("punto-theme") === "dark";
    setDark(stored);
    document.documentElement.classList.toggle("dark", stored);
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("punto-theme", next ? "dark" : "light");
  };
  return { dark, toggle };
}
