import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { offlineFiles, renderServiceWorker } from "./render-service-worker";

/** Writes /sw.js with the list of files of this build. */
export function offlinePlugin(): Plugin {
  let root = "";
  let publicDir = "";
  return {
    name: "offline-service-worker",
    apply: "build",
    enforce: "post",
    configResolved(config) {
      root = config.root;
      publicDir = config.publicDir;
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        if (this.environment.name !== "client") return;
        const source = readFileSync(join(root, "src/lib/offline/service-worker.js"), "utf8");
        const published = readdirSync(publicDir, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => join(entry.parentPath, entry.name).slice(publicDir.length + 1))
          .sort();
        const files = offlineFiles(Object.keys(bundle).sort(), published);
        const hash = createHash("sha256").update(source).update(files.join());
        for (const name of published) hash.update(readFileSync(join(publicDir, name)));
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: renderServiceWorker(source, files, hash.digest("hex").slice(0, 12)),
        });
      },
    },
  };
}
