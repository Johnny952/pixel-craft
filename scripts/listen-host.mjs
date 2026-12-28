/** Address the server listens on: an explicit one wins; otherwise NODE_ENV decides. */
export function listenHost(env) {
  return env.NITRO_HOST || env.HOST || (env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
}
