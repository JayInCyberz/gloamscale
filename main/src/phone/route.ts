import type { Server } from "http";
import type { PhoneAsk } from "../../../ipc/phone";
import type { PhoneServer } from "./PhoneServer";

/** The switch, the code and the list of phones, for the app's own page only */
export function addPhoneRoute(server: Server, phone: PhoneServer) {
  server.addListener("request", async (req, res) => {
    if (req.url !== "/phone") return;
    // started with --listen the app answers other devices too, but not this
    if (!/^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? "")) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "POST") {
      if (req.headers["x-gloamscale"] !== "1") {
        res.writeHead(403).end();
        return;
      }
      let text = "";
      for await (const chunk of req) {
        text += String(chunk);
        if (text.length > 500) {
          req.destroy();
          return;
        }
      }
      try {
        await phone.ask(JSON.parse(text) as PhoneAsk);
      } catch {
        res.writeHead(400).end();
        return;
      }
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(phone.status()));
  });
}
