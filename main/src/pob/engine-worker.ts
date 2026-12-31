import { parentPort } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import type {
  DamageAnswer,
  DamageAsk,
  EngineOpened,
} from "../../../ipc/engine";
import { openEngine, withCampaign, xmlOf } from "./engine";

let engine: ReturnType<typeof openEngine> | undefined;
let open: { key: string; opened: EngineOpened } | undefined;

const WorkerBody = {
  async ask(a: DamageAsk, dir: string): Promise<DamageAnswer> {
    engine ??= openEngine(dir);
    const { ask } = await engine;
    const key = JSON.stringify(a.build);
    if (open?.key !== key) {
      open = undefined;
      const { code, ...rest } = a.build;
      const xml = withCampaign(xmlOf(code));
      open = { key, opened: ask({ do: "open", xml, ...rest }) };
    }
    return {
      ok: true,
      opened: open.opened,
      ...(a.ask && { said: ask(a.ask) }),
    };
  },
};
Comlink.expose(WorkerBody, nodeEndpoint(parentPort!));

export type WorkerAPI = typeof WorkerBody;
