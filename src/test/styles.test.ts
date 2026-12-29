import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// jsdom no aplica media queries, así que estas reglas se miran en la hoja misma.
const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
const bodies = (selector: string) =>
  [...css.matchAll(new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`, "g"))].map((match) => match[1]);

describe("styles.css", () => {
  it("no parte la paleta en columnas, porque vive en un panel de 320 px", () => {
    expect(bodies(".palette-list").join(" ")).not.toContain("grid-template-columns:repeat");
  });

  it("deja el estado de guardado en 14 px y en las líneas que necesite", () => {
    const status = bodies(".save-status").join(" ");
    expect(status).toContain("font-size:14px");
    expect(status).not.toContain("nowrap");
  });
});
