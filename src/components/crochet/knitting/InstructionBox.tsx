import { StickyNote, TriangleAlert } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { KnittingView } from "@/lib/crochet/knitting";

const LARGEST = 25;
const SMALLEST = 18;

/** La letra más grande con la que cabe; si ni la menor cabe, se desplaza. */
export function fitText(fits: (px: number) => boolean): { px: number; scroll: boolean } {
  for (let px = LARGEST; px >= SMALLEST; px--) if (fits(px)) return { px, scroll: false };
  return { px: SMALLEST, scroll: true };
}

/** El paso actual, en una caja que nunca cambia de alto para que los botones no se muevan. */
export function InstructionBox({ view, onNotice }: { view: KnittingView; onNotice(): void }) {
  const { label, before, instruction, after, notice } = view;
  const area = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(false);
  // Por contenido: quien la usa arma otro `view` en cada render, aunque el paso sea el mismo.
  const step = JSON.stringify([label, before, instruction, after, notice]);

  useLayoutEffect(() => {
    const box = area.current!;
    const fit = () => {
      const top = box.scrollTop;
      const found = fitText((px) => {
        text.current!.style.fontSize = `${px}px`;
        return box.scrollHeight <= box.clientHeight;
      });
      box.scrollTop = top;
      setScroll(found.scroll);
    };
    box.scrollTop = 0;
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    // La tipografía web llega después y cambia el texto sin cambiar la caja.
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [step]);

  const Icon = notice?.kind === "warning" ? TriangleAlert : StickyNote;
  return (
    <div className="knit-box">
      <p className="knit-label">
        <span>{label}</span>
        {scroll && <span className="knit-more">Desliza para ver más</span>}
      </p>
      <div className="knit-notice-row">
        {notice && (
          <button type="button" className="knit-notice" data-kind={notice.kind} onClick={onNotice}>
            <Icon aria-hidden="true" />
            <b>{notice.kind === "warning" ? "Aviso:" : "Nota:"}</b> <span>{notice.text}</span>
          </button>
        )}
      </div>
      <div
        ref={area}
        className="knit-text"
        {...(scroll && { tabIndex: 0, role: "region", "aria-label": "Instrucción" })}
      >
        <p className="knit-side">{before}</p>
        <div ref={text} className="knit-instruction" aria-live="polite">
          {instruction.map((token, i) =>
            token.kind === "text" ? (
              <span key={i}>{token.text}</span>
            ) : (
              <span key={i} className="knit-color">
                <i className="knit-swatch" style={{ background: token.hex }} aria-hidden="true" />
                <span>
                  {token.count} {token.name}
                </span>
              </span>
            ),
          )}
        </div>
        <p className="knit-side">{after}</p>
      </div>
    </div>
  );
}
