import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "http";
import fs from "fs";
import os from "os";
import path from "path";
import type { PanelState } from "../../../ipc/panel";
import type { PhoneAsk, PhoneStatus } from "../../../ipc/phone";
import {
  deviceName,
  hashOf,
  homeAddresses,
  isHome,
  newToken,
  Pairing,
  sameHash,
  toPhone,
} from "./rules";

const COOKIE = "gloam_phone";
/** everything it can hand out as a file */
const FILES = new Map<string, [file: string, type: string]>(
  Object.entries({
    "/": ["phone-view/index.html", "text/html; charset=utf-8"],
    "/phone.js": ["phone-view/phone.js", "text/javascript; charset=utf-8"],
    "/phone.css": ["phone-view/phone.css", "text/css; charset=utf-8"],
    "/title.woff2": ["start-title.woff2", "font/woff2"],
    "/text.ttf": ["start-text.ttf", "font/ttf"],
    "/icon.png": ["icon.png", "image/png"],
  }),
);
const MOST_PHONES = 10;

interface Phone {
  id: string;
  name: string;
  hash: string;
  pairedAt: number;
}
interface Options {
  /** where the pages of the app are */
  pages: string;
  /** where it remembers the switch and the phones */
  file: string;
  port: number;
  nets?: typeof os.networkInterfaces;
  log?: (text: string) => void;
}

/**
 * The item sheet and your listings on a phone in the same home. It is a server of
 * its own, so nothing the app's own page can do is reachable from here: a phone
 * can pair, look and leave. It is off until you turn it on.
 */
export class PhoneServer {
  /** a phone started or stopped looking */
  onWatchers = () => {};
  readonly pairing = new Pairing();
  private server?: Server;
  private address = "";
  private error: PhoneStatus["error"] = "";
  private state?: PanelState;
  private streams = new Map<ServerResponse, string>();
  private saved: { on: boolean; address: string; phones: Phone[] } = {
    on: false,
    address: "",
    phones: [],
  };
  private timers: Array<ReturnType<typeof setInterval>> = [];
  /** one change after the other */
  private work: Promise<unknown> = Promise.resolve();

  constructor(private opts: Options) {
    try {
      Object.assign(this.saved, JSON.parse(fs.readFileSync(opts.file, "utf8")));
    } catch {}
  }

  get watchers() {
    return this.streams.size;
  }

  async start() {
    if (this.saved.on) await this.ask({ do: "on" });
  }

  show(state: PanelState) {
    this.state = state;
    const text = this.frame();
    for (const res of this.streams.keys()) res.write(text);
  }

  status(): PhoneStatus {
    const live = new Set(this.streams.values());
    return {
      on: this.saved.on,
      url: this.server ? `http://${this.address}:${this.opts.port}/` : "",
      address: this.address,
      addresses: this.addresses(),
      error: this.saved.on ? this.error : "",
      code: this.server ? this.pairing.open : null,
      phones: this.saved.phones.map(({ id, name, pairedAt }) => ({
        id,
        name,
        pairedAt,
        live: live.has(id),
      })),
    };
  }

  async ask(ask: PhoneAsk) {
    this.work = this.work.then(async () => {
      switch (ask.do) {
        case "on":
          this.saved.on = true;
          await this.listen();
          break;
        case "off":
          this.saved.on = false;
          await this.close();
          break;
        case "address":
          if (this.addresses().some((a) => a.ip === ask.ip)) {
            this.saved.address = ask.ip;
            if (this.saved.on) await this.listen();
          }
          break;
        case "pair":
          if (this.server) this.pairing.start();
          break;
        case "stop-pairing":
          this.pairing.stop();
          break;
        case "forget":
          this.forget(ask.id);
      }
      this.save();
    });
    await this.work;
  }

  // -------------------------------------------------------------- the network

  private addresses() {
    return homeAddresses((this.opts.nets ?? os.networkInterfaces)());
  }
  private pick() {
    const all = this.addresses();
    return (all.find((a) => a.ip === this.saved.address) ?? all[0])?.ip ?? "";
  }

  private async listen() {
    await this.close();
    const ip = this.pick();
    this.address = ip;
    this.error = ip ? "" : "no-network";
    if (ip) {
      const server = createServer((req, res) => {
        this.answer(req, res).catch(() => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
      });
      // a phone needs a handful, so a flood of them is something else
      server.maxConnections = 40;
      server.requestTimeout = 10_000;
      server.on("clientError", (_, socket) => socket.destroy());
      try {
        // only this one address, not every network the PC is on
        await new Promise<void>((resolve, reject) => {
          server.once("error", reject);
          server.listen({ port: this.opts.port, host: ip }, resolve);
        });
        server.on("error", () => {});
        this.server = server;
      } catch (e) {
        const { code } = e as NodeJS.ErrnoException;
        this.error = code === "EADDRINUSE" ? "port-taken" : "failed";
        this.opts.log?.(`warn [phone] ${code ?? "failed"}`);
      }
    }
    this.timers = [
      // the router can hand out another address
      setInterval(() => {
        if (this.pick() !== this.address || !this.server) {
          this.work = this.work.then(async () => {
            if (this.saved.on) await this.listen();
          });
        }
      }, 20_000),
      setInterval(() => {
        for (const res of this.streams.keys()) res.write(": still here\n\n");
      }, 20_000),
    ];
    for (const t of this.timers) t.unref();
  }

  private async close() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.pairing.stop();
    for (const res of [...this.streams.keys()]) res.destroy();
    const { server } = this;
    this.server = undefined;
    this.address = "";
    if (!server) return;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  // -------------------------------------------------------------- the answers

  private async answer(req: IncomingMessage, res: ServerResponse) {
    const host = `${this.address}:${this.opts.port}`;
    // the address itself, so a website that points its own name here gets nothing
    if (!isHome(req.socket.remoteAddress) || req.headers.host !== host) {
      req.socket.destroy();
      return;
    }
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("x-frame-options", "DENY");
    res.setHeader("referrer-policy", "no-referrer");
    res.setHeader("cache-control", "no-store");
    res.setHeader("cross-origin-resource-policy", "same-origin");
    res.setHeader(
      "content-security-policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' https://web.poecdn.com https://raw.githubusercontent.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    const url = req.url ?? "";
    if (req.method === "GET") {
      if (FILES.has(url)) return this.sendFile(url, res);
      if (url === "/live") return this.stream(req, res);
    }
    if (req.method === "POST" && req.headers.origin === `http://${host}`) {
      if (url === "/pair") return await this.pair(req, res);
      if (url === "/leave") {
        const phone = this.phoneOf(req);
        if (phone) this.forget(phone.id);
        this.save();
        res.setHeader(
          "set-cookie",
          `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`,
        );
        res.writeHead(204).end();
        return;
      }
    }
    res.writeHead(404).end();
  }

  private sendFile(url: string, res: ServerResponse) {
    const [file, type] = FILES.get(url)!;
    res.setHeader("content-type", type);
    fs.createReadStream(path.join(this.opts.pages, file))
      .on("error", () => {
        if (!res.headersSent) res.writeHead(404);
        res.end();
      })
      .pipe(res);
  }

  private async pair(req: IncomingMessage, res: ServerResponse) {
    let text = "";
    for await (const chunk of req) {
      text += String(chunk);
      if (text.length > 100) {
        req.destroy();
        return;
      }
    }
    const said = this.pairing.try(text.replace(/\D/g, ""));
    if (said !== "ok") {
      res.writeHead(said === "wrong" ? 403 : 410).end();
      return;
    }
    const token = newToken();
    this.saved.phones.push({
      id: newToken().slice(0, 10),
      name: deviceName(req.headers["user-agent"]),
      hash: hashOf(token),
      pairedAt: Date.now(),
    });
    // the one paired longest ago makes room
    while (this.saved.phones.length > MOST_PHONES) {
      this.forget(this.saved.phones[0].id);
    }
    this.save();
    res.setHeader(
      "set-cookie",
      `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${180 * 86400}`,
    );
    res.writeHead(204).end();
  }

  private phoneOf(req: IncomingMessage): Phone | undefined {
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(
      req.headers.cookie ?? "",
    )?.[1];
    if (!token) return undefined;
    const hash = hashOf(token);
    return this.saved.phones.find((p) => sameHash(p.hash, hash));
  }

  private stream(req: IncomingMessage, res: ServerResponse) {
    const phone = this.phoneOf(req);
    if (!phone) {
      res.writeHead(401).end();
      return;
    }
    // two pages open on one phone are plenty
    const open = [...this.streams].filter(([, id]) => id === phone.id);
    if (open.length > 1) open[0][0].destroy();
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(this.state ? this.frame() : ": hello\n\n");
    this.streams.set(res, phone.id);
    res.on("close", () => {
      if (this.streams.delete(res)) this.onWatchers();
    });
    this.onWatchers();
  }

  private frame() {
    return `data: ${JSON.stringify(toPhone(this.state!))}\n\n`;
  }

  private forget(id: string) {
    this.saved.phones = this.saved.phones.filter((p) => p.id !== id);
    for (const [res, of] of [...this.streams]) if (of === id) res.destroy();
  }

  private save() {
    try {
      fs.writeFileSync(`${this.opts.file}.tmp`, JSON.stringify(this.saved));
      fs.renameSync(`${this.opts.file}.tmp`, this.opts.file);
    } catch (e) {
      this.opts.log?.(`warn [phone] ${(e as Error).message}`);
    }
  }
}
