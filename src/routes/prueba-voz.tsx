import { createFileRoute } from "@tanstack/react-router";
import { VoiceTrial } from "@/components/voice/VoiceTrial";

// Not linked from the app: it only measures whether voice commands would work.
export const Route = createFileRoute("/prueba-voz")({
  head: () => ({
    meta: [{ title: "Prueba de voz — Punto a Punto" }, { name: "robots", content: "noindex" }],
  }),
  component: VoiceTrial,
});
