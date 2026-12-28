import { describe, expect, it } from "vitest";
import { listenHost } from "./listen-host.mjs";

describe("listenHost", () => {
  it("accepts outside connections in production", () => {
    expect(listenHost({ NODE_ENV: "production" })).toBe("0.0.0.0");
  });

  it("stays on this computer outside production", () => {
    expect(listenHost({})).toBe("127.0.0.1");
    expect(listenHost({ NODE_ENV: "development" })).toBe("127.0.0.1");
  });

  it("lets HOST override the address in any environment", () => {
    expect(listenHost({ NODE_ENV: "production", HOST: "127.0.0.1" })).toBe("127.0.0.1");
    expect(listenHost({ HOST: "0.0.0.0" })).toBe("0.0.0.0");
  });

  it("gives NITRO_HOST priority over HOST, as the server does", () => {
    expect(listenHost({ NITRO_HOST: "::", HOST: "127.0.0.1" })).toBe("::");
  });

  it("ignores an empty HOST", () => {
    expect(listenHost({ NODE_ENV: "production", HOST: "" })).toBe("0.0.0.0");
  });
});
