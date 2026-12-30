import { Worker } from "worker_threads";
import type { Server } from "http";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import fs from "fs";
import path from "path";
import type { DamageAnswer, DamageAsk } from "../../../ipc/engine";
import type { WorkerAPI } from "./engine-worker";

/** how long it stays loaded after the last question; it takes about 300 MB */
const STAYS = 5 * 60_000;
/** a build that keeps it busy for this long is stuck */
const MOST = 60_000;

/** The damage engine, off the main thread and only there while it is used */
export class DamageEngine {
  private worker?: Worker;
  private api?: Comlink.Remote<WorkerAPI>;
  private timer?: ReturnType<typeof setTimeout>;
  private last: Promise<unknown> = Promise.resolve();

  constructor(private stays = STAYS) {}

  /** One question at a time, in the order they came */
  ask(a: DamageAsk): Promise<DamageAnswer> {
    const mine = this.last.then(() => this.one(a));
    this.last = mine;
    return mine;
  }

  private async one(a: DamageAsk): Promise<DamageAnswer> {
    clearTimeout(this.timer);
    let stop: ReturnType<typeof setTimeout> | undefined;
    let died = () => {};
    let worker: Worker | undefined;
    try {
      worker = this.start();
      const answer = await Promise.race([
        this.api!.ask(a, this.files()),
        new Promise<never>((_, reject) => {
          died = () => reject(new Error("The damage engine stopped"));
          worker!.once("exit", died);
          stop = setTimeout(
            () => reject(new Error("The damage engine took too long")),
            MOST,
          );
        }),
      ]);
      this.timer = setTimeout(() => this.drop(), this.stays);
      return answer;
    } catch (e) {
      // it may have stopped halfway through a build, so the next one starts clean
      this.drop();
      return { ok: false, error: (e as Error).message };
    } finally {
      clearTimeout(stop);
      worker?.off("exit", died);
    }
  }

  private start() {
    if (this.worker) return this.worker;
    const worker = new Worker(path.join(__dirname, "engine.js"));
    // without a listener an error in there would end the app
    worker.on("error", () => {});
    worker.on("exit", () => {
      if (this.worker === worker) this.drop();
    });
    this.worker = worker;
    this.api = Comlink.wrap<WorkerAPI>(nodeEndpoint(worker));
    return worker;
  }

  private drop() {
    clearTimeout(this.timer);
    const { worker } = this;
    this.worker = undefined;
    this.api = undefined;
    void worker?.terminate();
  }

  private files() {
    // the build keeps its files a folder up
    const dir = [
      path.join(__dirname, "pob"),
      path.join(__dirname, "../pob"),
    ].find((d) => fs.existsSync(d));
    if (!dir) throw new Error("The damage engine's files are missing");
    return dir;
  }
}

/** The pages ask over POST /damage */
export function addDamageRoute(
  server: Server,
  engine: DamageEngine,
  log: (text: string) => void,
) {
  server.addListener("request", async (req, res) => {
    if (req.url !== "/damage") return;
    const answer = (status: number, body: DamageAnswer) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    // a page on another site can't set this header without a CORS preflight
    if (req.method !== "POST" || req.headers["x-gloamscale"] !== "1") {
      answer(403, { ok: false, error: "refused" });
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > 20e6) {
        req.destroy();
        return;
      }
      chunks.push(chunk as Buffer);
    }
    try {
      const said = await engine.ask(
        JSON.parse(Buffer.concat(chunks).toString("utf8")) as DamageAsk,
      );
      if (!said.ok) log(`error [damage] ${said.error.slice(0, 600)}`);
      answer(200, said);
    } catch (e) {
      answer(400, { ok: false, error: (e as Error).message });
    }
  });
}
