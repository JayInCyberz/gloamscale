import { parentPort } from "worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";
import * as Bindings from "./wasm-bindings";
import { HeistGemFinder } from "./HeistGemFinder";
import { ImageData } from "./utils";
import { fromBgra, readScreen } from "./read-screen";
import { readSheet } from "./read-sheet";
import { openTess } from "./tess";

let _reader: ReturnType<typeof openTess> | undefined;
let _heistGems: HeistGemFinder;
let _changeLangPromise = Promise.resolve();

const WorkerBody = {
  async init(binDir: string) {
    await Bindings.init(binDir);
    _heistGems = await HeistGemFinder.create(binDir);
  },
  async changeLanguage(lang: string, binDir: string) {
    await _changeLangPromise;
    _changeLangPromise = Bindings.changeLanguage(lang, binDir);
    await _changeLangPromise;
  },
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
  async readSheet(image: ImageData, dir: string, game: boolean) {
    _reader ??= openTess(dir);
    const tess = await _reader;
    const img = fromBgra(image.data, image.width, image.height);
    return readSheet(img, tess, game);
  },
  async findHeistGems(screenshot: ImageData) {
    await _changeLangPromise;
    return _heistGems.ocrScreenshot(screenshot);
  },
};
Comlink.expose(WorkerBody, nodeEndpoint(parentPort!));

export type WorkerAPI = Comlink.Remote<typeof WorkerBody>;
