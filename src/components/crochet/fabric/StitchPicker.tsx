import { STITCH_IDS, STITCHES } from "@/lib/crochet/fabric/catalogue";
import type { StitchId } from "@/lib/crochet/fabric/types";

/** Los puntos del catálogo; con `anchoredOnly`, los que se tejen en la vuelta anterior. */
export function StitchPicker({
  value,
  onPick,
  anchoredOnly = false,
}: {
  value?: StitchId | undefined;
  onPick: (s: StitchId) => void;
  anchoredOnly?: boolean;
}) {
  const ids = anchoredOnly ? STITCH_IDS.filter((id) => STITCHES[id].anchored) : STITCH_IDS;
  return (
    <div role="group" aria-label="Puntos" className="stitch-picker">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          title={STITCHES[id].synonyms.join(", ") || undefined}
          onClick={() => onPick(id)}
        >
          {STITCHES[id].name}
        </button>
      ))}
    </div>
  );
}
