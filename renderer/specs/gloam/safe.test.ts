import fs from "fs/promises";
import os from "os";
import path from "path";
import http from "http";
import { EventEmitter } from "events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SafeFile } from "../../../main/src/host-files/SafeFile";
import { readAnswer, whyFailed } from "@/web/price-check/trade/common";

const sent = vi.hoisted(() => ({
  last: undefined as unknown as { abort: () => void; answer: () => void },
}));
vi.mock("../../../main/node_modules/electron/index.js", () => ({
  app: { userAgentFallback: "test" },
  session: {
    defaultSession: { webRequest: { onHeadersReceived: () => {} } },
  },
  net: {
    request: () => {
      const req = Object.assign(new EventEmitter(), {
        abort: vi.fn(),
        write: () => true,
        end: () => {},
        answer: () => {},
      });
      sent.last = req;
      return req;
    },
  },
}));

describe("the settings file", () => {
  let dir = "";
  let file = "";
  const said: string[] = [];
  const open = () => new SafeFile(file, (t) => said.push(t), [1]);
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "safe-"));
    file = path.join(dir, "deep", "config.json");
    said.length = 0;
  });
  afterEach(() => fs.rm(dir, { recursive: true }));

  it("keeps the newest of several saves and leaves nothing half written", async () => {
    const f = open();
    expect(await f.load()).toBeNull();
    await Promise.all([1, 2, 3].map((n) => f.save(`{"n":${n}}`)));
    expect(await f.load()).toBe('{"n":3}');
    expect(await fs.readdir(path.dirname(file))).toEqual(["config.json"]);
  });
  it("comes back from its copy when the file is damaged", async () => {
    await open().save('{"n":1}');
    await open().save('{"n":2}');
    await fs.writeFile(file, '{"n":');
    const f = open();
    expect(await f.load()).toBe('{"n":1}');
    expect(said).toHaveLength(1);
    // a save afterwards must not lose the copy to the damaged one
    await f.save('{"n":4}');
    expect(await open().load()).toBe('{"n":4}');
    expect(await fs.readFile(`${file}.bak`, "utf8")).toBe('{"n":1}');
  });
  it("says so when it can't save, and goes on", async () => {
    await fs.mkdir(file, { recursive: true });
    const f = open();
    await f.save("{}");
    expect(said[0]).toContain("not saved");
    await fs.rmdir(file);
    await f.save('{"n":5}');
    expect(await f.load()).toBe('{"n":5}');
  });
});

describe("a site that keeps silent", () => {
  it("ends the wait with the app's own word for it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { HttpProxy } = await import("../../../main/src/proxy");
    const server = http.createServer();
    const log: string[] = [];
    // eslint-disable-next-line no-new
    new HttpProxy(
      server,
      { write: (t: string) => log.push(t) } as never,
      () => {},
    );
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    const { port } = server.address() as { port: number };
    const got = new Promise<http.IncomingMessage>((r) =>
      http.get(
        { host: "127.0.0.1", port, path: "/proxy/poe.ninja/x", agent: false },
        r,
      ),
    );
    await vi.waitFor(() => expect(sent.last).toBeDefined());
    vi.advanceTimersByTime(19_000);
    expect(log).toEqual([]);
    vi.advanceTimersByTime(2000);
    vi.useRealTimers();
    const res = await got;
    expect(res.statusCode).toBe(504);
    expect(sent.last.abort).toHaveBeenCalled();
    expect(log[0]).toContain("poe.ninja");
    const err = await readAnswer(
      new Response(null, { status: 504, headers: res.headers as never }),
    ).then(
      () => null,
      (e: Error) => e,
    );
    expect(whyFailed(err)).toContain("took too long");
    server.close();
  });
});
