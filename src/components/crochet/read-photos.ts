import { toast } from "sonner";
import type { Layer, Settings } from "@/lib/crochet/types";
import { worldSize } from "@/lib/crochet/stitches";
import { loadImage } from "@/lib/crochet/render";
import { uid } from "@/lib/crochet/defaults";
import { layerProblem } from "@/lib/crochet/layers";
import { MAX_NAME } from "@/lib/crochet/project-schema";

export const PHOTO_TYPES = "image/png,image/jpeg,image/webp";

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Hands over each photo as a layer centered on the canvas, and names the ones that cannot be used.
 * `count` is how many layers the project already has.
 */
export async function readPhotos(files: File[], settings: Settings, count: number, onLayer: (layer: Layer) => void) {
  const world = worldSize(settings);
  for (const f of files) {
    try {
      const src = await readFile(f);
      const img = await loadImage(src);
      const scale = Math.min(world.width / img.naturalWidth, world.height / img.naturalHeight);
      const layer: Layer = { id: uid(), name: f.name.slice(0, MAX_NAME), src, naturalW: img.naturalWidth, naturalH: img.naturalHeight,
        x: world.width / 2, y: world.height / 2, scale, rotation: 0, flipX: false, flipY: false, opacity: 1,
        crop: { x: 0, y: 0, w: 1, h: 1 }, visible: true };
      const problem = layerProblem(layer, count);
      if (problem) { toast.error(`${f.name}: ${problem}`); continue; }
      onLayer(layer); count++;
    } catch { toast.error(`${f.name}: no se pudo leer la imagen.`); }
  }
}
