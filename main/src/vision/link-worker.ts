import { parentPort } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import { ImageData } from "./utils";
import { fromBgra, readScreen } from "./read-screen";
import { readSheet } from "./read-sheet";
import { openTess } from "./tess";

let _reader: ReturnType<typeof openTess> | undefined;

const WorkerBody = {
  /** `at`: the cursor, when it is over the game */
  async readScreen(
    image: ImageData,
    dir: string,
    at: { x: number; y: number } | null,
  ) {
    _reader ??= openTess(dir);
    const { line, page } = await _reader;
    return readScreen(fromBgra(image.data, image.width, image.height), line, {
      page,
      at,
    });
  },
  /** `game`: the whole screen, not a picture someone cut out */
  async readSheet(
    image: ImageData,
    dir: string,
    game: boolean,
    part?: "quick" | "rest",
  ) {
    _reader ??= openTess(dir);
    const tess = await _reader;
    const img = fromBgra(image.data, image.width, image.height);
    return readSheet(img, tess, game, part);
  },
};
Comlink.expose(WorkerBody, nodeEndpoint(parentPort!));

export type WorkerAPI = Comlink.Remote<typeof WorkerBody>;
