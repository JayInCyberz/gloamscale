import type { ServerEvents } from "../server";
import type { Logger } from "../RemoteLogger";
import { app } from "electron";
import path from "path";
import { SafeFile } from "./SafeFile";

export class ConfigStore {
  private isTmpFile = false;
  private file: SafeFile;

  constructor(
    server: ServerEvents,
    private logger: Logger,
  ) {
    this.file = this.at("config.json");
    server.onEventAnyClient("CLIENT->MAIN::save-config", (cfg) => {
      this.save(cfg.contents, cfg.isTemporary);
      server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::config-changed",
        payload: { contents: cfg.contents },
      });
    });
  }

  private at(name: string) {
    return new SafeFile(
      path.join(app.getPath("userData"), "apt-data", name),
      (text) => this.logger.write(`error [config] ${text}`),
    );
  }

  async load(): Promise<string | null> {
    return await this.file.load();
  }

  private save(contents: string, tmp: boolean) {
    if (process.env.VITE_DEV_SERVER_URL) return;

    if (tmp && !this.isTmpFile) {
      this.file = this.at("config.json.tmp");
      this.isTmpFile = true;
    }
    this.file.save(contents);
  }
}
