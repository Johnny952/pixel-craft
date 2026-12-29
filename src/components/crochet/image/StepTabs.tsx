import type { ReactNode } from "react";
import { usePhone } from "@/hooks/use-phone";

/** Fixed tabs over a box that scrolls: the drawing above never moves.
 *  On desktop there is room for everything, so nothing hides behind a tab. */
export function StepTabs<T extends string>({
  tabs,
  tab,
  onTab,
  pane,
}: {
  tabs: { id: T; label: string }[];
  tab: T;
  onTab(tab: NoInfer<T>): void;
  pane(id: NoInfer<T>): ReactNode;
}) {
  const phone = usePhone();
  return (
    <div className="photo-panel">
      {phone ? (
        <>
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
            {pane(tab)}
          </div>
        </>
      ) : (
        <div className="photo-pane">
          {tabs.map((t) => (
            <section key={t.id} aria-label={t.label}>
              <h3>{t.label}</h3>
              {pane(t.id)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
