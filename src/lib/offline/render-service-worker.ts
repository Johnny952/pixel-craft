/** Everything the app needs to open and work without a connection. */
export function offlineFiles(built: string[], published: string[]): string[] {
  const files = [...built, ...published].filter((f) => !f.endsWith(".map") && f !== "robots.txt");
  return [
    "/",
    "/?phase=0",
    "/?phase=1",
    "/?phase=2",
    "/tejidos",
    "/tejidos?etapa=0",
    "/tejidos?etapa=1",
    ...files.map((f) => `/${f}`),
  ];
}

export function renderServiceWorker(source: string, files: string[], version: string): string {
  return `const VERSION = ${JSON.stringify(version)};\nconst FILES = ${JSON.stringify(files)};\n${source}`;
}
