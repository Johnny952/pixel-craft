import { useEffect, useRef, useState, type ReactNode } from "react";
import { drawLayer } from "@/lib/crochet/render";
import { physicalRatio, worldSize } from "@/lib/crochet/stitches";
import type { Project } from "@/lib/crochet/types";
import { PatternCanvas, type Touch } from "../PatternCanvas";

/** The photo as framed, while there is no pattern to show. */
function Framed({ project }: { project: Project }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const { layers, compile, settings } = project;
  const world = worldSize(settings);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const scale = 800 / Math.max(world.width, world.height);
    c.width = world.width * scale;
    c.height = world.height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = compile.background;
    ctx.fillRect(0, 0, world.width, world.height);
    for (const layer of layers) drawLayer(ctx, layer, () => setTick((t) => t + 1));
  }, [layers, compile.background, world.width, world.height, tick]);
  return <canvas ref={canvas} className="framed-photo" aria-label="Foto encuadrada" />;
}

/** The drawing a step is adjusting; what floats over it goes in as children. */
export function Drawing({
  project,
  touch,
  showGrid = true,
  children,
}: {
  project: Project;
  touch?: Touch | undefined;
  showGrid?: boolean;
  children?: ReactNode;
}) {
  const { pattern, palette, settings } = project;
  return (
    <div className="pattern-stage">
      {/* Apart from the notice, so the view buttons answer to the height left to them. */}
      <div className="pattern-area">
        {pattern ? (
          <PatternCanvas
            pattern={pattern}
            palette={palette}
            ratio={physicalRatio({ ...settings, ...pattern.madeFor })}
            start={settings.start}
            showGrid={showGrid}
            fit
            touch={touch}
          />
        ) : (
          <Framed project={project} />
        )}
      </div>
      {children}
    </div>
  );
}
