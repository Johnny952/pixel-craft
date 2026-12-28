import type { ReactNode } from "react";
import { X } from "lucide-react";
import * as ui from "@/components/ui/sheet";
import { usePhone } from "@/hooks/use-phone";

export function Sheet({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose(): void;
  children: ReactNode;
}) {
  const phone = usePhone();
  return (
    <ui.Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      {/* El botón de cerrar de ui/sheet mide 16 px y habla inglés: se oculta. */}
      <ui.SheetContent
        side={phone ? "bottom" : "right"}
        aria-describedby={undefined}
        className={`flex flex-col gap-3 p-4 [&>button]:hidden ${phone ? "max-h-[85dvh] pb-[max(1rem,env(safe-area-inset-bottom))]" : ""}`}
      >
        <div className="flex items-center justify-between gap-3">
          <ui.SheetTitle>{title}</ui.SheetTitle>
          <ui.SheetClose
            aria-label="Cerrar"
            className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-accent"
          >
            <X className="size-5" />
          </ui.SheetClose>
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </ui.SheetContent>
    </ui.Sheet>
  );
}
