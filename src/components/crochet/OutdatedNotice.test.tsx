import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultProject } from "@/lib/crochet/defaults";
import { OutdatedNotice } from "./OutdatedNotice";

afterEach(cleanup);
const changed = () => {
  const p = defaultProject();
  return { ...p, settings: { ...p.settings, stitch: "dc" as const } };
};

describe("OutdatedNotice", () => {
  it("shows nothing while the pattern matches the settings", () => {
    render(<OutdatedNotice project={defaultProject()} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("says what changed since the pattern was compiled", () => {
    render(<OutdatedNotice project={changed()} />);
    expect(screen.getByRole("alert").textContent).toContain("Cambiaste la puntada después de compilar");
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("offers the way to compile when it is shown elsewhere", () => {
    const go = vi.fn();
    render(<OutdatedNotice project={changed()} onCompile={go} />);
    fireEvent.click(screen.getByRole("button", { name: "Ir a Compilar" }));
    expect(go).toHaveBeenCalledOnce();
  });
});
