import type { ReactNode } from "react";

/** Fixed tabs over a box that scrolls: the drawing above never moves. */
export function StepTabs<T extends string>({
  tabs,
  tab,
  onTab,
  children,
}: {
  tabs: { id: T; label: string }[];
  tab: T;
  onTab(tab: NoInfer<T>): void;
  children: ReactNode;
}) {
  return (
    <div className="photo-panel">
      <div className="rounds-tabs" role="tablist" aria-label="Qué cambiar">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="photo-pane" role="tabpanel">
        {children}
      </div>
    </div>
  );
}
