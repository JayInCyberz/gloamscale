import fs from "fs/promises";
import path from "path";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isJson = (text: string) => {
  try {
    return typeof JSON.parse(text) === "object";
  } catch {
    return false;
  }
};

/**
 * A settings file that survives a crash or a power cut in the middle of a save:
 * it is written beside the old one and then takes its place, and the one before
 * stays as a copy.
 */
export class SafeFile {
  private queue = Promise.resolve();
  private next: string | null = null;
  private copied = false;

  constructor(
    readonly file: string,
    private onProblem: (text: string) => void = () => {},
    /** between tries, in ms: virus scanners hold a file for a moment */
    private waits = [100, 400, 1500],
  ) {}

  /** null only when there is nothing saved at all */
  async load(): Promise<string | null> {
    await this.queue;
    const text = await fs.readFile(this.file, "utf8").catch(() => null);
    if (text != null && isJson(text)) return text;
    const copy = await fs.readFile(`${this.file}.bak`, "utf8").catch(() => "");
    if (isJson(copy)) {
      this.onProblem("the settings file was damaged or gone, using its copy");
      if (text != null) {
        await fs.rename(this.file, `${this.file}.damaged`).catch(() => {});
      }
      return copy;
    }
    return text;
  }

  /** One at a time; of several waiting only the newest is written */
  save(text: string): Promise<void> {
    this.next = text;
    this.queue = this.queue.then(async () => {
      const now = this.next;
      this.next = null;
      if (now != null) await this.write(now);
    });
    return this.queue;
  }

  private async write(text: string) {
    const tmp = `${this.file}.new`;
    for (const wait of [...this.waits, null]) {
      try {
        await fs.mkdir(path.dirname(this.file), { recursive: true });
        const out = await fs.open(tmp, "w");
        try {
          await out.writeFile(text);
          await out.sync();
        } finally {
          await out.close();
        }
        // once per start, so the copy is from before anything went wrong
        if (!this.copied) {
          const old = await fs.readFile(this.file, "utf8").catch(() => "");
          if (isJson(old)) await fs.copyFile(this.file, `${this.file}.bak`);
          this.copied = true;
        }
        await fs.rename(tmp, this.file);
        return;
      } catch (e) {
        if (wait == null) {
          this.onProblem(`settings not saved: ${(e as Error).message}`);
        } else await sleep(wait);
      }
    }
  }
}
