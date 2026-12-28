import { runPipeline, type CompileRequest } from "./pipeline";
import { hexToRgb } from "./color";

self.onmessage = (e: MessageEvent<{ id: number; req: CompileRequest }>) => {
  const { id, req } = e.data;
  try {
    const result = runPipeline(req, hexToRgb(req.opts.background));
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
