import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { STITCHES } from "@/lib/crochet/fabric/catalogue";
import { expand } from "@/lib/crochet/fabric/expand";
import { layoutFabric, type Layout } from "@/lib/crochet/fabric/layout";
import { LESSONS, type Video } from "@/lib/crochet/fabric/lessons";
import type { Fabric, StitchId } from "@/lib/crochet/fabric/types";
import { canvasScale, paintFabric } from "./paint";

const DRAWING_WIDTH = 260;

/** Una muestra pequeña del punto. La cadena no se teje sobre nada: es solo la base. */
function sample(stitch: StitchId): Fabric {
  const { anchored, width } = STITCHES[stitch];
  const repeats = width === 1 ? 3 : width >= 3 ? 1 : 2;
  return {
    kind: "tejido",
    version: 1,
    name: "",
    shape: "rectangle",
    color: "#b5563c",
    gaugeCm: 1,
    stitchHeight: 100,
    foundation: anchored ? Math.max(3, Math.ceil(width * repeats)) : 5,
    rounds: anchored ? [{ id: "muestra", motif: [stitch], repeats, changes: {} }] : [],
    progress: { mode: "round", round: 0, done: 0 },
  };
}

/** El dibujo de la muestra. Los bucles del picot sobresalen más que el margen del tejido. */
function sampleLayout(fabric: Fabric, stitch: StitchId): Layout {
  const layout = layoutFabric(fabric, expand(fabric));
  if (stitch !== "picot") return layout;
  const room = 0.4;
  return {
    ...layout,
    height: layout.height + room,
    boxes: layout.boxes.map((box) => ({
      ...box,
      foot: [box.foot[0], box.foot[1] + room],
      head: [box.head[0], box.head[1] + room],
    })),
  };
}

function Drawing({ stitch }: { stitch: StitchId }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const fabric = sample(stitch);
    const layout = sampleLayout(fabric, stitch);
    const scale = canvasScale(layout, DRAWING_WIDTH, window.devicePixelRatio || 1, 1);
    canvas.width = Math.ceil(layout.width * scale);
    canvas.height = Math.ceil(layout.height * scale);
    const ctx = canvas.getContext("2d");
    if (ctx) paintFabric(ctx, fabric, layout, [], scale);
  }, [stitch]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Dibujo de ${STITCHES[stitch].name}`}
      className="lesson-drawing"
    />
  );
}

/** El reproductor no se carga (ni contacta con YouTube) hasta que se pide. */
function LessonVideo({ video }: { video: Video }) {
  const [playing, setPlaying] = useState(false);
  return (
    <li>
      <p>
        {video.title} <span>{video.channel}</span>
      </p>
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video.id}`}
          title={`${video.title}, ${video.channel}`}
          allow="encrypted-media; picture-in-picture; fullscreen"
          // YouTube exige saber el origen para insertar.
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Ver video de ${video.channel}`}
          onClick={() => setPlaying(true)}
        >
          Ver video
        </Button>
      )}
      <a
        href={`https://www.youtube.com/watch?v=${video.id}`}
        target="_blank"
        rel="noreferrer"
        aria-label={`Ver en YouTube: ${video.channel}`}
      >
        Ver en YouTube
      </a>
    </li>
  );
}

export function LessonCard({ stitch }: { stitch: StitchId }) {
  const { name, synonyms } = STITCHES[stitch];
  const { use, steps, videos } = LESSONS[stitch];
  const approved = videos.filter((v) => v.approved);
  return (
    <article className="lesson-card">
      <header>
        <h3>{name}</h3>
        {synonyms.length > 0 && <p>También: {synonyms.join(", ")}</p>}
      </header>
      <p>{use}</p>
      <Drawing stitch={stitch} />
      <ol aria-label="Pasos">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {approved.length > 0 && (
        <section>
          <h4>Videos</h4>
          <ul>
            {approved.map((v) => (
              <LessonVideo key={v.id} video={v} />
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
