import { describe, expect, it } from "vitest";
import { isOwn } from "../../../main/src/guard";
import { dragged } from "@/web/gloam/drag";
import { mergeChanges } from "@/web/merge";

const P = 47817;
const host = `localhost:${P}`;
const ask = (
  headers: Record<string, string>,
  method = "GET",
  url = "/config",
) => isOwn({ headers, method, url }, P);

describe("who may talk to the app", () => {
  it("its own pages and local tools", () => {
    expect(ask({ host })).toBe(true);
    expect(ask({ host: `127.0.0.1:${P}` })).toBe(true);
    expect(ask({ host, "sec-fetch-site": "same-origin" })).toBe(true);
    expect(ask({ host, origin: `http://${host}` }, "POST", "/sales")).toBe(
      true,
    );
    expect(
      isOwn({ headers: { host, origin: `http://${host}` } }, P, {
        upgrade: true,
      }),
    ).toBe(true);
  });
  it("no other website", () => {
    const origin = "https://evil.example";
    expect(ask({ host, origin })).toBe(false);
    expect(ask({ host, origin: "null" }, "POST")).toBe(false);
    expect(ask({ host, origin: "http://localhost:3000" }, "POST")).toBe(false);
    expect(
      ask({
        host,
        "sec-fetch-site": "cross-site",
        "sec-fetch-mode": "no-cors",
      }),
    ).toBe(false);
    expect(ask({ host: `evil.example:${P}` })).toBe(false);
    expect(ask({})).toBe(false);
    for (const headers of [
      { host },
      { host, origin },
      { host: `evil.example:${P}`, origin: `http://evil.example:${P}` },
    ]) {
      expect(isOwn({ headers }, P, { upgrade: true })).toBe(false);
    }
  });
  it("a link may open the start page, not its data", () => {
    const link = {
      host,
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    };
    expect(ask(link, "GET", "/")).toBe(true);
    expect(ask(link, "GET", "/config")).toBe(false);
    expect(ask({ ...link, "sec-fetch-dest": "iframe" }, "GET", "/")).toBe(
      false,
    );
  });
});

describe("dragging", () => {
  const screen = { width: 1000, height: 800 };
  const size = { width: 400, height: 600 };
  it("moves with the mouse", () => {
    expect(dragged({ left: 100, top: 100 }, 50, 60, size, screen)).toEqual({
      x: 15,
      y: 20,
    });
  });
  it("can't be lost off the screen", () => {
    expect(dragged({ left: 100, top: 100 }, -900, -900, size, screen)).toEqual({
      x: 0,
      y: 0,
    });
    expect(dragged({ left: 100, top: 100 }, 9000, 9000, size, screen)).toEqual({
      x: 60,
      y: 80,
    });
  });
});

describe("settings open twice", () => {
  const base = { font: 16, widgets: [1], gloam: { a: 1, b: 1 } };
  it("keeps what is open here and takes the other side's change", () => {
    const local = { font: 16, widgets: [2], gloam: { a: 5, b: 1 } };
    const incoming = { ...base, gloam: { a: 1, b: 9 } };
    expect(mergeChanges(local, base, incoming, ["gloam"])).toEqual({
      font: 16,
      widgets: [2],
      gloam: { a: 5, b: 9 },
    });
  });
  it("changes nothing on its own echo", () => {
    expect(mergeChanges(base, base, base, ["gloam"])).toEqual(base);
  });
  it("carries a removed setting", () => {
    const { font, ...rest } = base;
    expect(mergeChanges(base, base, rest as typeof base).font).toBeUndefined();
    expect(font).toBe(16);
  });
});
