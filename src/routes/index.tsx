import { createFileRoute, redirect } from "@tanstack/react-router";
import { MainMenu } from "@/components/crochet/menu/MainMenu";
import { oldImageLink } from "@/lib/crochet/routes";

const TITLE = "Punto a Punto — Tu taller de crochet";

export const Route = createFileRoute("/")({
  // Las direcciones de la versión publicada («/?phase=2») llevan al paso de imagen.
  beforeLoad: ({ location }) => {
    const search = location.search as Record<string, unknown>;
    if (!("phase" in search)) return;
    const paso = oldImageLink(search["phase"]);
    if (paso) throw redirect({ to: "/imagen", search: { paso }, replace: true });
    throw redirect({ to: "/", search: {}, replace: true });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      {
        name: "description",
        content:
          "Transforma tus imágenes en patrones de crochet, personaliza tus hilos y sigue tu tejido punto a punto. Todo queda en tu dispositivo.",
      },
      { property: "og:title", content: TITLE },
      {
        property: "og:description",
        content: "Diseña, compila y teje patrones de crochet con tus imágenes y colores.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MainMenu,
});
