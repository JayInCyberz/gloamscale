import { spawn } from "child_process";
import { createHash } from "crypto";
import type { Server } from "http";
import path from "path";
import { app, dialog, net, shell } from "electron";
import fs from "original-fs";
import type { UpdateInfo } from "../../ipc/types";
import type { Logger } from "./RemoteLogger";
import type { ServerEvents } from "./server";
import {
  type Download,
  isNewer,
  isRepo,
  readRelease,
  type Release,
} from "./update/release";
import { stageSmall } from "./update/stage";
import { canWrite, swapIn, waitForExit } from "./update/swap";
import { unzip } from "./update/unzip";

/** parts of Electron that earlier versions came with and nothing here uses */
const GONE = ["dxcompiler.dll", "dxil.dll"];
const HOURS = 6;
/** a download that stands still this long has failed */
const STALL_MS = 45_000;
const install = path.dirname(process.execPath);
const flag = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
/** what the app was started with, without the updater's own notes */
const ownArgs = () =>
  process.argv
    .slice(app.isPackaged ? 1 : 2)
    .filter((a) => !/^--(finish-update|old-pid|update-result)=/.test(a));

function start(exe: string, args: string[]) {
  spawn(exe, [...ownArgs(), ...args], {
    detached: true,
    stdio: "ignore",
    cwd: path.dirname(exe),
  }).unref();
}

/**
 * The new version, started from its download folder, puts itself in the place
 * of the old one and starts from there. True when this run was only for that.
 */
export async function finishUpdate(): Promise<boolean> {
  const target = flag("finish-update");
  if (!target) return false;
  const exe = path.join(target, path.basename(process.execPath));
  let result = "ok";
  try {
    if (!fs.existsSync(exe)) throw new Error("The old version is gone");
    await waitForExit(Number(flag("old-pid")));
    await swapIn(install, target);
    for (const name of GONE) {
      if (fs.existsSync(path.join(install, name))) continue;
      await fs.promises
        .rm(path.join(target, name), { force: true })
        .catch(() => {});
    }
  } catch (e) {
    result = (e as Error).message;
  }
  if (fs.existsSync(exe)) start(exe, [`--update-result=${result}`]);
  else dialog.showErrorBox("Gloamscale could not update", result);
  app.exit();
  return true;
}

/**
 * Asks GitHub whether a newer release is out. It downloads and installs only
 * after a click.
 */
export class AppUpdater {
  info: UpdateInfo;
  private release: Release | null = null;
  private readonly repo: string | null;
  private readonly folder = path.join(app.getPath("userData"), "update");
  private busy = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
  ) {
    let repo: unknown;
    try {
      repo = JSON.parse(
        fs.readFileSync(path.join(app.getAppPath(), "package.json"), "utf8"),
      ).updates;
    } catch {}
    this.repo = isRepo(repo) ? repo : null;
    this.info = { state: this.repo ? "none" : "off" };

    const result = flag("update-result");
    if (result && result !== "ok") {
      logger.write(`error [update] ${result}`);
      this.info = { state: "failed", why: result };
    } else if (result) {
      this.info = { state: "done" };
      logger.write(`info [update] now on ${app.getVersion()}`);
    }
    // the last update may still be closing in there
    setTimeout(
      () => {
        if (!this.busy) this.clean();
      },
      result ? 15_000 : 0,
    );
    if (this.repo) {
      setTimeout(() => this.check(), 3000);
      setInterval(() => this.check(), HOURS * 3600_000);
    }
  }

  private clean() {
    return fs.promises
      .rm(this.folder, { recursive: true, force: true })
      .catch(() => {});
  }

  private set(info: UpdateInfo) {
    this.info = info;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::updater-state",
      payload: info,
    });
  }

  async check() {
    if (!this.repo || this.busy) return;
    const before = this.info;
    try {
      const res = await net.fetch(
        `https://api.github.com/repos/${this.repo}/releases/latest`,
        {
          headers: { accept: "application/vnd.github+json" },
          signal: AbortSignal.timeout(20_000),
        },
      );
      // no release yet
      if (res.status === 404) return this.set({ state: "none" });
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      const found = readRelease(
        await res.json(),
        this.repo,
        process.versions.electron,
      );
      if (this.busy) return;
      if (found && isNewer(found.version, app.getVersion())) {
        this.release = found;
        // a failed try keeps its reason on screen
        if (before.state !== "failed") this.offer(found);
      } else if (before.state !== "done" && before.state !== "failed") {
        this.set({ state: "none" });
      }
    } catch (e) {
      this.logger.write(`warn [update] ${(e as Error).message}`);
      if (before.state === "none") this.set({ state: "unreachable" });
    }
  }

  private offer(r: Release) {
    this.set({
      state: "ready",
      version: r.version,
      mb: Math.max(1, Math.round((r.small ?? r).size / 1e6)),
      notes: r.notes,
    });
  }

  async install() {
    if (this.busy) return;
    if (!this.release) await this.check();
    const r = this.release;
    if (!r) return;
    this.busy = true;
    try {
      if (!app.isPackaged) throw new Error("This copy runs from its source");
      if (!(await canWrite(install))) {
        throw new Error("Windows does not allow changes in its folder");
      }
      await this.clean();
      await fs.promises.mkdir(this.folder, { recursive: true });
      const zip = path.join(this.folder, "new.zip");
      const staged = path.join(this.folder, "app");
      let done = false;
      if (r.small) {
        try {
          await this.download(r.version, r.small, zip);
          this.set({ state: "installing", version: r.version });
          await stageSmall(zip, install, staged);
          done = true;
        } catch (e) {
          this.logger.write(
            `warn [update] small one: ${(e as Error).message}. Taking all of it.`,
          );
          await fs.promises.rm(staged, { recursive: true, force: true });
        }
      }
      if (!done) {
        await this.download(r.version, r, zip);
        this.set({ state: "installing", version: r.version });
        await unzip(zip, staged);
      }
      await fs.promises.rm(zip, { force: true });
      const exe = path.join(staged, path.basename(process.execPath));
      if (!fs.existsSync(exe)) throw new Error("The download has no app in it");
      start(exe, [`--finish-update=${install}`, `--old-pid=${process.pid}`]);
      setTimeout(() => app.exit(), 3000);
      app.quit();
    } catch (e) {
      const why = (e as Error).message;
      this.logger.write(`error [update] ${(e as Error).stack}`);
      this.busy = false;
      this.set({ state: "failed", why });
      this.clean();
    }
  }

  private async download(version: string, r: Download, to: string) {
    this.set({ state: "downloading", version, percent: 0 });
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stop.abort(new Error("The download stopped halfway. Try again."));
      }, STALL_MS);
    };
    alive();
    try {
      await this.fetchTo(version, r, to, stop.signal, alive);
    } catch (e) {
      throw stop.signal.aborted ? stop.signal.reason : e;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchTo(
    version: string,
    r: Download,
    to: string,
    signal: AbortSignal,
    alive: () => void,
  ) {
    const res = await net.fetch(r.url, { signal });
    if (!res.ok || !res.body) throw new Error(`GitHub answered ${res.status}`);
    const hash = createHash("sha256");
    const file = await fs.promises.open(to, "w");
    let got = 0;
    let shown = 0;
    try {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        got += value.length;
        if (got > r.size) throw new Error("The download is too large");
        hash.update(value);
        await file.writeFile(value);
        const percent = Math.floor((100 * got) / r.size);
        if (percent >= shown + 2) {
          shown = percent;
          this.set({ state: "downloading", version, percent });
        }
      }
    } finally {
      await file.close();
    }
    if (got !== r.size || hash.digest("hex") !== r.sha256) {
      throw new Error("The download does not match the release");
    }
  }

  addRoutes(server: Server) {
    server.addListener("request", (req, res) => {
      if (!req.url?.startsWith("/update")) return;
      if (req.method === "POST") {
        // a page on another site can't set this header without a CORS preflight
        if (req.headers["x-gloamscale"] !== "1") {
          res.statusCode = 403;
          res.end();
          return;
        }
        if (req.url === "/update/install") this.install();
        else if (req.url === "/update/check") {
          if (this.info.state !== "ready") this.info = { state: "none" };
          this.check();
        } else if (req.url === "/update/page" && this.repo) {
          shell.openExternal(
            this.release?.page ?? `https://github.com/${this.repo}/releases`,
          );
        }
      }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(this.info));
    });
  }
}
