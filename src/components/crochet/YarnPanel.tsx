import { ShoppingBasket } from "lucide-react";
import type { Updater } from "@/hooks/use-project";
import { decimal, MARGIN_PERCENT, sizeLabel, withSample, yarnEstimate } from "@/lib/crochet/yarn";
import type { Project } from "@/lib/crochet/types";
import { Field, NumberField, Section, TypicalValueButton } from "./ui";

/** How much yarn of each color to buy, from the compiled pattern and the user's sample. */
export function YarnPanel({ project, update }: { project: Project; update: Updater }) {
  if (!project.pattern) return null;
  const { stitch, sample, size, ballMetres, metres, balls, total, totalBalls } = yarnEstimate(project);
  const setMetres = (value: number | undefined) => update((p) => ({ ...p, settings: withSample(p.settings, stitch, { metres: value }) }));
  const amount = (m: number, b: number) => `≈ ${m.toLocaleString("es")} m · ${b.toLocaleString("es")} ${b === 1 ? "ovillo" : "ovillos"}`;
  return (
    <Section title="Lana aproximada" icon={<ShoppingBasket className="h-4 w-4 text-primary" />}>
      <p className="text-xs text-muted-foreground">Para ≈ {sizeLabel(size)} de pieza, con un {MARGIN_PERCENT} % de margen.</p>
      <ul className="yarn-list">
        {project.palette.map((color, i) => metres[i] ? (
          <li key={color.id}><i style={{ background: color.hex }} /><span>{color.name}</span><b>{amount(metres[i], balls[i] ?? 0)}</b></li>
        ) : null)}
        <li><span>Total</span><b>{amount(total, totalBalls)}</b></li>
      </ul>
      <Field label="Metros por ovillo" hint="Míralo en la etiqueta de tu lana.">
        <NumberField value={ballMetres} min={1} max={10000} decimals onChange={(v) => update((p) => ({ ...p, settings: { ...p.settings, yarn: { ...p.settings.yarn, ballMetres: v } } }))} />
      </Field>
      <Field label="Metros en 10 × 10 cm" hint="Para afinar: teje una muestra de 10 × 10 cm, deshazla y mide el hilo.">
        <NumberField value={sample.metres} min={0.1} max={10000} decimals onChange={setMetres} />
      </Field>
      {sample.metres !== sample.typicalMetres && <TypicalValueButton value={`${decimal(sample.typicalMetres)} m`} onClick={() => setMetres(undefined)} />}
      <p className="text-xs text-muted-foreground">Calculado para {decimal(sample.stitches)} {sample.unit.toLowerCase()} en 10 cm. El gasto real depende de tu lana, tu aguja y tu tensión.</p>
    </Section>
  );
}
