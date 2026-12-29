import { vi } from "vitest";

/** Los colores del tema, con un valor que dice de cuál vienen. */
export function stubTokens() {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (element === document.documentElement) {
      const read = style.getPropertyValue.bind(style);
      style.getPropertyValue = (name) => {
        if (!name.startsWith("--")) return read(name);
        return `${document.documentElement.classList.contains("dark") ? "dark" : "light"}${name}`;
      };
    }
    return style;
  });
}
