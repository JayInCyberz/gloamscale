import type { Server } from "http";
import { app } from "electron";
import fs from "fs/promises";
import path from "path";

/** Earlier list prices and what you have on sale, kept apart from the settings so they can be saved at any time */
export function addHistoryRoutes(server: Server) {
  keepList(server, "/history", "price-history.json");
  keepList(server, "/sales", "sales.json");
}

function keepList(server: Server, url: string, name: string) {
  const file = path.join(app.getPath("userData"), name);
  let saving = Promise.resolve();
  server.addListener("request", async (req, res) => {
    if (req.url !== url) return;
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
      // one at a time, and never half a file
      saving = saving
        .then(async () => {
          await fs.writeFile(`${file}.tmp`, Buffer.concat(chunks));
          await fs.rename(`${file}.tmp`, file);
        })
        .catch(() => {});
      await saving;
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    res.end(await fs.readFile(file, "utf8").catch(() => "[]"));
  });
}
