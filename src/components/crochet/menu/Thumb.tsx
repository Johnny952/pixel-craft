import { ImageOff } from "lucide-react";

/** The small drawing of a work; works saved by earlier versions have none. */
export function Thumb({ src }: { src: string | undefined }) {
  return src ? (
    <img className="thumb" src={src} alt="" />
  ) : (
    <span className="thumb" role="img" aria-label="Sin dibujo">
      <ImageOff aria-hidden />
    </span>
  );
}
