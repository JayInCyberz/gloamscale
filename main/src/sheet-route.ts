import type { Server } from "http";
import { nativeImage } from "electron";
import type { OcrWorker } from "./vision/link-main";

/** A picture of the character panel pasted on the browser page. It is read and
 * forgotten: nothing is saved or sent on. */
export function addSheetRoute(server: Server, ocr: OcrWorker) {
  server.addListener("request", async (req, res) => {
    if (req.url !== "/read-sheet") return;
    const answer = (status: number, body: object) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    // a page on another site can't set this header without a CORS preflight
    if (req.method !== "POST" || req.headers["x-gloamscale"] !== "1") {
      answer(403, {});
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > 40e6) {
        req.destroy();
        return;
      }
      chunks.push(chunk as Buffer);
    }
    try {
      const image = nativeImage.createFromBuffer(Buffer.concat(chunks));
      const { width, height } = image.getSize();
      if (!width || !height || width * height > 40e6) {
        answer(400, { error: "picture" });
        return;
      }
      const data = new Uint8Array(image.toBitmap());
      answer(200, await ocr.readSheet({ width, height, data }, false));
    } catch (e) {
      answer(500, { error: (e as Error).message });
    }
  });
}
