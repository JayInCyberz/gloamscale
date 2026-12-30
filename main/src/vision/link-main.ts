import { Worker } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import type { WorkerAPI } from "./link-worker";
import type { ImageData } from "./utils";
import { app } from "electron";
import fs from "fs";
import path from "path";

export class OcrWorker {
  private binDir = path.join(app.getPath("userData"), "apt-data/cv-ocr");
  private api: Comlink.Remote<WorkerAPI>;
  private lang = "";

  private constructor() {
    const worker = new Worker(path.join(__dirname, "vision.js"));
    this.api = Comlink.wrap<WorkerAPI>(nodeEndpoint(worker));
  }

  static async create() {
    const worker = new OcrWorker();
    try {
      await worker.api.init(worker.binDir);
    } catch {}
    return worker;
  }

  async updateOptions(lang: string) {
    try {
      if (lang !== this.lang) {
        await this.api.changeLanguage(lang, this.binDir);
      }
    } catch {
    } finally {
      this.lang = lang;
    }
  }

  /** One picture of the game, read once */
  async readScreen(image: ImageData, at: { x: number; y: number } | null) {
    return await this.api.readScreen(
      Comlink.transfer(image, [image.data.buffer]),
      this.files(),
      at,
    );
  }

  /** The words on one picture of the character panel */
  async readSheet(image: ImageData, game: boolean) {
    return await this.api.readSheet(
      Comlink.transfer(image, [image.data.buffer]),
      this.files(),
      game,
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

  async findHeistGems(image: ImageData) {
    const result = await this.api.findHeistGems(
      Comlink.transfer(image, [image.data.buffer]),
    );
    return result;
  }
}
