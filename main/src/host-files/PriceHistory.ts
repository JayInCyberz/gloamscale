import type { Server } from "http";
import { app } from "electron";
import fs from "fs/promises";
import path from "path";

/** Earlier list prices, kept apart from the settings so they can be saved at any time */
export function addHistoryRoutes(server: Server) {
  const file = path.join(app.getPath("userData"), "price-history.json");
  server.addListener("request", async (req, res) => {
    if (req.url !== "/history") return;
    if (req.method === "POST") {
      // a page on another site can't set this header without a CORS preflight
      if (req.headers["x-gloamscale"] !== "1") {
        res.statusCode = 403;
        res.end();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += (chunk as Buffer).length;
        if (size > 1e6) {
          req.destroy();
          return;
        }
        chunks.push(chunk as Buffer);
      }
      await fs.writeFile(file, Buffer.concat(chunks)).catch(() => {});
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(await fs.readFile(file, "utf8").catch(() => "[]"));
  });
}
