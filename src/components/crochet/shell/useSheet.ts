import { useRouter, useRouterState } from "@tanstack/react-router";
import { useRef } from "react";

declare module "@tanstack/react-router" {
  interface HistoryState {
    sheet?: string;
  }
}

/** La hoja abierta vive en el historial: el botón atrás la cierra sin salir de la pantalla. */
export function useSheet(name: string) {
  const { history } = useRouter();
  const open = useRouterState({ select: (s) => s.location.state.sheet === name });
  const closing = useRef(false);

  const show = () => {
    if (history.location.state.sheet !== name) history.push(history.location.href, { sheet: name });
  };

  const close = (after?: () => void) => {
    // En el navegador atrás tarda: un segundo toque no debe retroceder dos veces.
    if (closing.current) return;
    if (history.location.state.sheet !== name) {
      after?.();
      return;
    }
    closing.current = true;
    const stop = history.subscribe(() => {
      stop();
      closing.current = false;
      after?.();
    });
    history.back();
  };

  return { open, show, close };
}
