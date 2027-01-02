import { promises as fs, watchFile, unwatchFile } from "fs";
import path from "path";
import { app } from "electron";
import { newestFile, wholeLines, windowsLogs } from "./log-place";
import { lastZone } from "./zone-lines";
import { ServerEvents } from "../server";
import { Logger } from "../RemoteLogger";

const home = (file: string) => path.join(app.getPath("home"), file);
const places = async (): Promise<string[]> => {
  if (process.platform === "win32") return await windowsLogs();
  if (process.platform === "darwin")
    return [home("Library/Caches/com.GGG.PathOfExile/Logs/Client.txt")];
  return [
    home(
      ".wine/drive_c/Program Files (x86)/Grinding Gear Games/Path of Exile 2/logs/Client.txt",
    ),
    home(".local/share/Steam/steamapps/common/Path of Exile 2/logs/Client.txt"),
  ];
};

/** what happened since the start, without chat, for a browser tab opened later */
export const recentLog: string[] = [];

/** the app is often started inside a map; older than this you are elsewhere */
const LATELY = 30 * 60_000;
const TAIL = 256 * 1024;
export class GameLogWatcher {
  private _wantedPath: string | null = null;
  get actualPath() {
    return this._state?.path ?? null;
  }

  /** when the game last wrote something */
  private wroteAt: number | null = null;
  private on = false;
  get state() {
    return { on: this.on, found: this._state != null, at: this.wroteAt };
  }

  private _state: {
    offset: number;
    path: string;
    file: fs.FileHandle;
    isReading: boolean;
    readBuff: Buffer;
  } | null = null;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
  ) {
    this.server.onEventAnyClient("CLIENT->MAIN::re-parse-log", async () => {
      if (this._state) {
        // so have file and user set allow client-log to true
        if (!this._state.isReading) {
          this._state.offset = 0;
          this._state.isReading = true;
          this.readToEOF();
        } else {
          this.logger.write(
            "warn [GameLogWatcher] Asked to re-parse log but currently reading, skipping",
          );
        }
      }
    });
  }

  async restart(logFile: string, readLog: boolean) {
    this.on = readLog;
    if (!readLog) {
      this.logger.write("info [GameLogWatcher] disabled");
      if (this._state) {
        unwatchFile(this._state.path);
        await this._state.file.close();
        this._state = null;
      }
      // turned on again it has to look again
      this._wantedPath = null;
      return;
    }

    if (this._wantedPath !== logFile) {
      this._wantedPath = logFile;
      if (this._state) {
        unwatchFile(this._state.path);
        await this._state.file.close();
        this._state = null;
      }
    } else {
      return;
    }

    if (!logFile.length) {
      const found = await newestFile(await places());
      // another restart asked for a file or turned it off meanwhile
      if (this._wantedPath !== "") return;
      if (!found) {
        this.logger.write("error [GameLogWatcher] No log file found");
        // the next start of this looks again
        this._wantedPath = null;
        return;
      }
      logFile = found;
    }

    try {
      const file = await fs.open(logFile, "r");
      const stats = await file.stat();
      this.wroteAt = stats.mtimeMs;
      watchFile(logFile, { interval: 450 }, this.handleFileChange.bind(this));
      this._state = {
        path: logFile,
        file,
        offset: stats.size,
        isReading: false,
        readBuff: Buffer.allocUnsafe(64 * 1024),
      };
      if (!recentLog.length && Date.now() - stats.mtimeMs < LATELY) {
        const size = Math.min(TAIL, stats.size);
        const tail = Buffer.allocUnsafe(size);
        await file.read(tail, 0, size, stats.size - size);
        const zone = lastZone(tail.toString("utf8"));
        if (zone) recentLog.unshift(zone);
      }
    } catch {
      this.logger.write("error [GameLogWatcher] Failed to watch file.");
    }
  }

  private async handleFileChange(now: { size: number }) {
    const state = this._state;
    if (!state || state.isReading) return;
    state.isReading = true;
    // deleted or emptied, as people do once it is huge: the old handle and
    // place would never see another line
    if (now.size && now.size < state.offset) {
      const file = await fs.open(state.path, "r").catch(() => null);
      if (file && this._state === state) {
        await state.file.close();
        state.file = file;
        state.offset = 0;
      } else await file?.close();
    }
    if (this._state === state) this.readToEOF();
  }

  private async readToEOF() {
    if (!this._state) return;

    const { file, readBuff, offset } = this._state;
    const got = await file.read(readBuff, 0, readBuff.length, offset);
    // the end of a line that is still being written comes with the next look
    const bytesRead = wholeLines(readBuff, got.bytesRead);

    if (bytesRead) {
      this.wroteAt = Date.now();
      const str = readBuff.toString("utf8", 0, bytesRead);
      const lines = str
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length);
      recentLog.push(...lines.filter((l) => !/\] [#@&$%]/.test(l)));
      recentLog.splice(0, Math.max(0, recentLog.length - 5000));
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::game-log",
        payload: { lines },
      });
    }

    if (bytesRead) {
      this._state.offset += bytesRead;
      this.readToEOF();
    } else {
      this._state.isReading = false;
    }
  }
}
