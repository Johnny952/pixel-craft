import { useRef, useState } from "react";
import { ImagePlus, Sparkles, Spool } from "lucide-react";
import { Button } from "@/components/ui/button";
import { demoLayer } from "@/lib/crochet/demo";
import { PHOTO_TYPES } from "./read-photos";

/** First visit: start from an own photo, from the example or in the fabrics section. The first two resolve when their work is done. */
export function Welcome({ onPhotos, onExample, onFabric }: { onPhotos: (files: File[]) => Promise<void>; onExample: () => Promise<void>; onFabric: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview] = useState(() => demoLayer().src);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await work(); } finally { setBusy(false); }
  };
  const photos = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length) void run(() => onPhotos(files));
  };
  return (
    <section className="welcome" aria-labelledby="welcome-title" aria-busy={busy}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); photos(e.dataTransfer.files); }}>
      <h1 id="welcome-title">¿Con qué quieres empezar?</h1>
      <div className="welcome-options">
        <div className="welcome-option">
          <div className="welcome-art"><ImagePlus strokeWidth={1.3} /></div>
          <h2>Tu foto</h2>
          <p>Elige una imagen o arrástrala aquí. No sale de tu dispositivo.</p>
          <Button disabled={busy} onClick={() => input.current?.click()}><ImagePlus />Subir mi foto</Button>
          <input ref={input} type="file" accept={PHOTO_TYPES} multiple hidden onChange={(e) => { photos(e.target.files); e.target.value = ""; }} />
        </div>
        <div className="welcome-option">
          <div className="welcome-art"><img src={preview} alt="" /></div>
          <h2>Un ejemplo</h2>
          <p>Unos tulipanes con el patrón ya hecho, para probarlo todo.</p>
          <Button variant="outline" disabled={busy} onClick={() => void run(onExample)}><Sparkles />Probar con el ejemplo</Button>
        </div>
        <div className="welcome-option">
          <div className="welcome-art"><Spool strokeWidth={1.3} /></div>
          <h2>Un tejido</h2>
          <p>Hazlo por vueltas o filas y descubre si quedará plano.</p>
          <Button variant="outline" disabled={busy} onClick={onFabric}><Spool />Diseñar un tejido</Button>
        </div>
      </div>
    </section>
  );
}
