import http from "node:http";
import { getDb } from "./config/db.mjs";
import { env } from "./config/env.mjs";
import { applyCors } from "./middleware/cors.mjs";
import { verifyCsrfIfCookieAuthenticated } from "./middleware/csrf.mjs";
import { handleError } from "./middleware/errorHandler.mjs";
import { applySecurityHeaders } from "./middleware/securityHeaders.mjs";
import { dispatchRoute } from "./routes/index.mjs";

export function createAppServer() {
  getDb();

  return http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(req, res);
      if (applyCors(req, res)) return;
      verifyCsrfIfCookieAuthenticated(req);
      await dispatchRoute(req, res);
    } catch (err) {
      handleError(err, res);
    }
  });
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isDirectRun) {
  const server = createAppServer();
  server.listen(env.port, env.host, () => {
    console.log(`[MAISON AMBRE Backend] listening on http://localhost:${env.port}`);
  });
}
