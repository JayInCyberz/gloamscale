import { Worker } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import type { WorkerAPI } from "./link-worker";
import type { ImageData } from "./utils";
import fs from "fs";
import path from "path";

/** how long it stays loaded after the last picture */
const STAYS = 3 * 60_000;

/**
 * The text reader. It takes a lot of memory, so it is only there from the
 * first picture until a few minutes after the last one.
 */
export class OcrWorker {
  private worker?: Worker;
  private api?: Comlink.Remote<WorkerAPI>;
  private busy = 0;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private stays = STAYS) {}

  private async use<T>(work: (api: Comlink.Remote<WorkerAPI>) => Promise<T>) {
    clearTimeout(this.timer);
    this.busy += 1;
    let died = () => {};
    try {
      if (!this.worker) {
        const worker = new Worker(path.join(__dirname, "vision.js"));
        // without a listener an error in there would end the app
        worker.on("error", () => {});
        worker.on("exit", () => {
          if (this.worker === worker) this.drop();
        });
        this.worker = worker;
        this.api = Comlink.wrap<WorkerAPI>(nodeEndpoint(worker));
      }
      const { worker } = this;
      return await Promise.race([
        work(this.api!),
        new Promise<never>((_, reject) => {
          died = () => reject(new Error("The text reader stopped"));
          worker.once("exit", died);
        }),
      ]);
    } finally {
      this.worker?.off("exit", died);
      this.busy -= 1;
      if (!this.busy) this.timer = setTimeout(() => this.drop(), this.stays);
    }
  }

  private drop() {
    const { worker } = this;
    this.worker = undefined;
    this.api = undefined;
    worker?.terminate();
  }

  /** One picture of the game, read once */
  readScreen(image: ImageData, at: { x: number; y: number } | null) {
    return this.use((api) =>
      api.readScreen(
        Comlink.transfer(image, [image.data.buffer]),
        this.files(),
        at,
      ),
    );
  }

  /** The words on one picture of the character panel */
  readSheet(image: ImageData, game: boolean, part?: "quick" | "rest") {
    return this.use((api) =>
      api.readSheet(
        Comlink.transfer(image, [image.data.buffer]),
        this.files(),
        game,
        part,
      ),
    );
  }

  private files() {
    // the build keeps its files a folder up
    const dir = [
      path.join(__dirname, "ocr"),
      path.join(__dirname, "../ocr"),
    ].find((d) => fs.existsSync(d));
    if (!dir) throw new Error("The text reader's files are missing");
    return dir;
  }
}
