import { describe, expect, it } from "vitest";
import { fitView } from "./fit-view";

const box = { width: 360, height: 200 };

describe("fitView", () => {
  it("keeps the whole pattern clear of the rulers and the view buttons", () => {
    for (const content of [
      { width: 400, height: 460 },
      { width: 4000, height: 40 },
    ]) {
      const { x, y, scale } = fitView(box, content);
      expect(x).toBeGreaterThanOrEqual(32);
      expect(y).toBeGreaterThanOrEqual(22);
      expect(x + content.width * scale).toBeLessThanOrEqual(box.width - 60);
      expect(y + content.height * scale).toBeLessThanOrEqual(box.height);
    }
  });
});
