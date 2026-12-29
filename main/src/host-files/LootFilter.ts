import type { Server } from "http";
import { app } from "electron";
import fs from "fs/promises";
import path from "path";

/** The game lists every .filter file in this folder. Only this one file is ever written. */
const FILE = "Gloamscale.filter";
export const MARK = "# Made by Gloamscale";

const usual = () =>
  path.join(app.getPath("documents"), "My Games", "Path of Exile 2");

async function look(folder: string) {
  const file = path.join(folder, FILE);
  const found = await fs
    .stat(folder)
    .then((s) => s.isDirectory())
    .catch(() => false);
  const old = found ? await fs.readFile(file, "utf8").catch(() => null) : null;
  return {
    folder,
    file,
    found,
    exists: old != null,
    ours: old == null || old.startsWith(MARK),
  };
}

export function addLootFilterRoutes(server: Server) {
  server.addListener("request", async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/loot-filter") return;
    const answer = (status: number, body: object) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    // a page on another site can't set this header without a CORS preflight
    if (req.headers["x-gloamscale"] !== "1") {
      answer(403, {});
      return;
    }
    const asked = url.searchParams.get("folder");
    const at = await look(asked && path.isAbsolute(asked) ? asked : usual());
    if (req.method !== "POST") {
      answer(200, at);
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > 5e6) {
        req.destroy();
        return;
      }
      chunks.push(chunk as Buffer);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (!at.found || !at.ours || !text.startsWith(MARK)) {
      answer(409, at);
      return;
    }
    try {
      // the game never sees half a file
      await fs.writeFile(`${at.file}.tmp`, text);
      await fs.rename(`${at.file}.tmp`, at.file);
      answer(200, { ...at, exists: true });
    } catch (e) {
      await fs.rm(`${at.file}.tmp`, { force: true }).catch(() => {});
      answer(500, { ...at, error: (e as Error).message });
    }
  });
}
