// Ayuda de prueba: jsdom no trae canvas. Anota lo que se le pide pintar.
export type Call = { name: string; args: unknown[]; style?: string };

export function fakeContext() {
  const calls: Call[] = [];
  const state: Record<string, unknown> = {};
  const gradient = {
    addColorStop: (...args: unknown[]) => void calls.push({ name: "addColorStop", args }),
  };
  const ctx = new Proxy(state, {
    get: (_, name: string) => {
      if (name in state) return state[name];
      return (...args: unknown[]) => {
        const style = name === "stroke" ? state["strokeStyle"] : state["fillStyle"];
        calls.push({ name, args, ...(typeof style === "string" ? { style } : {}) });
        return name.startsWith("create") ? gradient : undefined;
      };
    },
    set: (_, name: string, value) => {
      state[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}
