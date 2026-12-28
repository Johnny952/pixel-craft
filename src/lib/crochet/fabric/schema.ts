import { z } from "zod";
import { hexSchema, lineNoteSchema, MAX_NAME } from "../project-schema";
import { STITCHES, STITCH_IDS } from "./catalogue";
import { MAX_MOTIF, MAX_ROUNDS, MAX_STITCHES } from "./limits";
import type { Fabric, StitchId } from "./types";

export function hasAnchored(stitches: StitchId[]): boolean {
  return stitches.some((id) => STITCHES[id].anchored);
}

const count = z.number().int().min(0);
const stitch = z.enum(STITCH_IDS as [StitchId, ...StitchId[]]);
const round = z.object({
  id: z.string().min(1),
  motif: z
    .array(stitch)
    .max(MAX_MOTIF)
    .refine(hasAnchored, "El motivo necesita un punto que se clave"),
  repeats: z.number().int().min(1),
  changes: z.record(z.string().regex(/^(0|[1-9]\d*)$/), stitch),
});

const shape = z.object({
  kind: z.literal("tejido"),
  version: z.literal(1),
  name: z.string().max(MAX_NAME),
  shape: z.enum(["circle", "rectangle"]),
  color: hexSchema,
  gaugeCm: z.number().finite().positive(),
  stitchHeight: z.number().min(80).max(125),
  foundation: count.max(MAX_STITCHES),
  rounds: z.array(round).min(1).max(MAX_ROUNDS),
  progress: z.object({ mode: z.enum(["round", "group", "stitch"]), round: count, done: count }),
  lineNotes: z.record(z.string(), lineNoteSchema).optional(), // por id de vuelta
  workedSeconds: count.optional(),
});

export const fabricSchema: z.ZodType<Fabric, z.ZodTypeDef, unknown> = shape
  .superRefine((f, ctx) => {
    // Zod llega aquí aunque fallen longitudes o repeticiones; sin forma válida no se recorre nada.
    if (!shape.safeParse(f).success) return;
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (f.shape === "rectangle" && f.foundation < 1) fail("Falta la cadena base");
    // Antes de recorrer las posiciones: las repeticiones no tienen tope propio.
    const total = f.rounds.reduce((sum, r) => sum + r.motif.length * r.repeats, 0);
    if (total > MAX_STITCHES) return fail("El tejido tiene demasiados puntos");
    for (const r of f.rounds) {
      const stitches = Array.from({ length: r.repeats }, () => r.motif).flat();
      for (const [key, id] of Object.entries(r.changes)) {
        if (Number(key) >= stitches.length) return fail("Hay un cambio fuera de la vuelta");
        stitches[Number(key)] = id;
      }
      if (!hasAnchored(stitches)) fail("Hay una vuelta sin puntos que se claven");
    }
  })
  .transform((f) =>
    f.progress.round < f.rounds.length
      ? f
      : { ...f, progress: { ...f.progress, round: f.rounds.length, done: 0 } },
  );
