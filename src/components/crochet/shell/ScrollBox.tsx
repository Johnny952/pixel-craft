import { useLayoutEffect, useRef, type ReactNode } from "react";

// El router sólo sube la ventana: esta caja sube sola cuando cambia lo que muestra.
export function ScrollBox({ view, children }: { view: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [view]);
  return (
    <div ref={box} className="h-full overflow-y-auto">
      {children}
    </div>
  );
}
