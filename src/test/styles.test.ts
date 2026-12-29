import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// jsdom no aplica media queries, así que estas reglas se miran en la hoja misma.
const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
const bodies = (selector: string) =>
  [...css.matchAll(new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`, "g"))].map((match) => match[1]);

/** Every font size written in a piece of the sheet, in px (1rem = 16 px), with its rule. */
const fontSizes = (sheet: string) =>
  [...sheet.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(
    ([, selector, body]) =>
      [...body!.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)].map(([, value, unit]) => ({
        rule: selector!.trim(),
        px: Number(value) * (unit === "rem" ? 16 : 1),
      })),
  );

/** What is inside each @media block that only reaches phone-sized screens. */
const phoneBlocks = [...css.matchAll(/@media[^{]*\{/g)]
  .filter(([query]) =>
    [...query.matchAll(/max-(width|height):\s*(\d+)px/g)].some(
      ([, side, value]) => Number(value) <= (side === "width" ? 899 : 499),
    ),
  )
  .map((match) => {
    const start = match.index + match[0].length;
    let end = start;
    for (let depth = 1; depth > 0 && end < css.length; end++)
      depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    return css.slice(start, end - 1);
  });

describe("styles.css", () => {
  it("no parte la paleta en columnas, porque vive en un panel de 320 px", () => {
    expect(bodies(".palette-list").join(" ")).not.toContain("grid-template-columns:repeat");
  });

  it("deja el estado de guardado en 14 px y en las líneas que necesite", () => {
    const status = bodies(".save-status").join(" ");
    expect(status).toContain("font-size:14px");
    expect(status).not.toContain("nowrap");
  });

  it("no escribe letra de menos de 12 px", () => {
    expect(fontSizes(css).filter(({ px }) => px < 12)).toEqual([]);
  });

  it("deja la letra de las reglas de celular en 14 px o más", () => {
    const sizes = fontSizes(phoneBlocks.join("\n"));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter(({ px }) => px < 14)).toEqual([]);
  });

  it("da su sitio al aviso «Actualizar» por su clase, no por su papel", () => {
    expect(bodies(".update-notice").join(" ")).toContain("flex-wrap: nowrap");
    expect(bodies(".pattern-stage > .update-notice").join(" ")).toContain("margin: 4px 8px");
    expect(bodies(".update-notice > button").join(" ")).toContain("flex-shrink: 0");
    expect(bodies(".update-notice > p").join(" ")).toContain("min-width: 0");
    expect(bodies(".knit-alerts > .update-notice").join(" ")).toContain("margin: 8px");
    expect(css).not.toContain('[role="alert"]');
  });

  it("en celular deja pulsar los botones del aviso de proyecto ilegible en /imagen", () => {
    const rule = /\.photo-screen > \.work-alert button \{([^}]*)\}/.exec(
      phoneBlocks.join("\n"),
    )?.[1];
    expect(rule).toContain("min-width:44px");
    expect(rule).toContain("min-height:44px");
    expect(rule).toContain("font-size:14px");
  });
});
