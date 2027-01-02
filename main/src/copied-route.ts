import type { Server } from "http";
import { clipboard } from "electron";
import { looksLikeCode } from "../../ipc/build-code";

/** The build code you just copied on your poe.ninja page, asked for when you
 * come back from it. Anything else in the clipboard is not passed on. */
export function addCopiedRoute(server: Server) {
  server.addListener("request", (req, res) => {
    if (req.url !== "/copied-code") return;
    res.setHeader("content-type", "application/json");
    // a page on another site can't set this header without a CORS preflight
    if (req.method !== "POST" || req.headers["x-gloamscale"] !== "1") {
      res.statusCode = 403;
      res.end("{}");
      return;
    }
    const text = clipboard.readText().trim();
    res.end(JSON.stringify({ code: looksLikeCode(text) ? text : null }));
  });
}
