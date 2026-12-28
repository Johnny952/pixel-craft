// Starts the build made with NITRO_PRESET=node-server.
import { listenHost } from "./listen-host.mjs";

// The server reads its address while loading, so it must be set before the import.
process.env.NITRO_HOST = listenHost(process.env);
await import("../.output/server/index.mjs");
