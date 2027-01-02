import { type GearSeen, seen, startGear } from "@/web/gloam/gear-read";
import { describe, expect, it } from "vitest";
import type { Health } from "../../../ipc/health";
import { scrub } from "../../../ipc/scrub";
import { checkUp, PageFacts, reportText, verdict } from "@/web/gloam/health";

const NOW = Date.parse("2026-12-30T12:00:00Z");
const health = (more: Partial<Health> = {}): Health => ({
  version: "1.31.0",
  os: "win32 10.0.26100",
  game: "attached",
  gameFocusedOnce: true,
  size: { width: 2560, height: 1440 },
  screens: [{ width: 2560, height: 1440, scale: 1.25 }],
  copyKey: "Ctrl + Equal",
  overlayKey: "Shift + Space",
  failedKeys: [],
  presses: 1,
  lastCopy: { ok: true, name: "Gloom Loop, Sapphire Ring", at: NOW - 9000 },
  price: {
    at: NOW - 8000,
    unreadable: false,
    label: "List it",
    price: "12 ex",
    listings: 8,
    busy: false,
    error: "",
  },
  trade: null,
  screen: { at: NOW - 6000, ok: true, blank: false, found: 1, ms: 900 },
  sheet: { at: NOW - 9000, ok: true, blank: false, found: 4, ms: 2000 },
  priced: { at: NOW - 5900, names: 1, priced: 1 },
  log: { on: true, found: true, at: NOW - 60_000 },
  overlay: true,
  lines: "",
  ...more,
});
const page = (more: Partial<PageFacts> = {}): PageFacts => ({
  league: "Conquerors of Wraeclast",
  leagues: { busy: false, error: null, count: 4 },
  prices: { busy: false, count: 900, omens: 30, bones: 9 },
  noPrice: [],
  flips: { hours: 6, asOf: NOW - 36e5 },
  filter: { found: true, exists: true, ours: true },
  sheet: { at: NOW - 8900, read: 4, unclear: [] },
  keys: { check: "Ctrl + =", screen: "Ctrl + 0", sheet: "Ctrl + 9" },
  gear: { at: NOW - 60_000, round: 1, took: { pieces: 11 } },
  attributes: [49, 223, 111],
  popup: true,
  clashes: [],
  update: { state: "none" },
  answers: { popup: true },
  ...more,
});
const state = (h: Health, p: PageFacts, id: string) =>
  checkUp(h, p, NOW).find((r) => r.id === id)!.state;

const yes = { ok: true, say: "" };

describe("check-up", () => {
  it("is all green when every part worked", () => {
    const rows = checkUp(health(), page(), NOW);
    expect(rows.filter((r) => r.state !== "ok")).toEqual([]);
    expect(verdict(rows).text).toBe("Everything works");
  });
  it("says what reading the gear in took, and what it refused", () => {
    const row = (gear?: GearSeen) =>
      checkUp(health(), page({ gear }), NOW).find((r) => r.id === "gear")!;
    expect(row().state).toBe("wait");
    const read = startGear("main", [], 5);
    const one = seen(undefined, "gems", "Spark", yes, read, NOW - 6e4);
    const two = seen(
      one,
      "pieces",
      "Dire Step",
      yes,
      { ...read, took: ["Boots"] },
      NOW - 6e4,
    );
    const same = seen(
      two,
      "pieces",
      "Dire Step",
      yes,
      { ...read, took: ["Boots"] },
      NOW - 6e4,
    );
    expect(row(same)).toMatchObject({
      state: "ok",
      text: "1 min ago: took in 1 piece and 1 skill gem. Not tried in that round: jewels, flasks and charms and Prospero's Coins.",
    });
    const no = { ok: false, say: "No room." };
    const bad = seen(same, "jewels", "Odd Eye", no, read, NOW);
    expect(row(bad).state).toBe("bad");
    expect(row(bad).text).toContain("refused. Odd Eye: No room.");
    // the next round starts from nothing
    const next = startGear("main", [], 9);
    expect(seen(bad, "gems", "Spark", yes, next, NOW).took).toEqual({
      gems: 1,
    });
  });
  it("says whether the panel gave the attributes", () => {
    const text = (attributes?: number[]) =>
      checkUp(health(), page({ attributes }), NOW).find(
        (r) => r.id === "sheet",
      )!.text;
    expect(text([49, 223, 111])).toContain("your attributes: 49, 223, 111.");
    expect(text()).toContain("not clear");
  });
  it("waits for what was not tried", () => {
    const h = health({
      game: "waiting",
      gameFocusedOnce: false,
      lastCopy: null,
      screen: null,
      sheet: null,
      size: null,
    });
    const rows = checkUp(h, page({ answers: {} }), NOW);
    expect(rows.filter((r) => r.state === "bad")).toEqual([]);
    expect(verdict(rows).text).toBe("No problems so far, 6 left to try");
  });
  it("tells a black picture from a tooltip that was not there", () => {
    const at = NOW - 6000;
    const black = health({ screen: { at, ok: true, blank: true, found: 0 } });
    expect(
      checkUp(black, page(), NOW).find((r) => r.id === "screen")!.text,
    ).toMatch(/black/);
    const none = health({ priced: { at, names: 0, priced: 0 } });
    expect(state(none, page(), "screen")).toBe("bad");
  });
  it("does not take an older reading of the panel for this one", () => {
    const old = { at: NOW - 36e5, read: 4, unclear: [] };
    expect(state(health(), page({ sheet: old }), "sheet")).toBe("bad");
  });
  it("tells how many searches were not the app's own", () => {
    const trade = {
      at: NOW - 1000,
      used: 12,
      of: 30,
      window: 300,
      others: 4,
      breaks: 1,
    };
    const row = checkUp(health({ trade }), page(), NOW).find(
      (r) => r.id === "allowance",
    )!;
    expect(row.text).toBe(
      "just now: 12 of 30 in 5 min were used, 4 of them not by this app. The site asked for 1 break since the start.",
    );
  });
  it("believes you over itself", () => {
    expect(state(health(), page({ answers: { copy: false } }), "copy")).toBe(
      "bad",
    );
  });
});

describe("the report", () => {
  it("puts problems first and keeps private things out", () => {
    const h = health({
      failedKeys: ["Ctrl + 0"],
      lines: [
        "[1:02:03 PM] info Windows_NT 10.0.26100 / v1.31.0",
        "[1:02:04 PM] debug [Shortcuts] Keydown H",
        "[1:02:05 PM] error [Screen] ENOENT C:\\Users\\Jay Smith\\AppData\\Local\\Gloamscale\\ocr\\eng.traineddata",
        "[1:02:06 PM] error [page] seen MoonStab at https://poe.ninja/poe2/profile/acct-1234/x?y=1",
        "2026/12/30 13:02:07 1 a [INFO Client 1] @From BuyerX: Hi, I would like to buy your ring",
      ].join("\n"),
    });
    const text = reportText(
      checkUp(h, page(), NOW),
      h,
      {},
      "MoonStab gets no tag, mail me at a@b.com",
      ["MoonStab", ""],
    );
    expect(text.indexOf("[PROBLEM]")).toBeLessThan(text.indexOf("[OK]"));
    expect(text).toContain("10.0.26100");
    expect(text).toContain("ENOENT eng.traineddata");
    for (const secret of [
      "Smith",
      "MoonStab",
      "acct-1234",
      "BuyerX",
      "Keydown",
      "a@b.com",
      "would like to buy",
    ])
      expect(text).not.toContain(secret);
  });
  it("shows what was read only when nothing came of it", () => {
    const h = health({
      screen: {
        at: NOW - 6000,
        ok: true,
        kind: "hover",
        found: 117,
        saw: ["Gibberish", "Item Level: 80"],
      },
      priced: { at: NOW - 5900, names: 0, priced: 0 },
      sheet: { at: NOW - 9000, ok: true, found: 4, saw: ["Cold Resistance 2"] },
    });
    const text = reportText(checkUp(h, page(), NOW), h, {}, "", []);
    expect(text).toContain("tooltip: Gibberish");
    expect(text).toContain("holds no name this key prices");
    expect(text).not.toContain("panel: Cold");
  });
  it("leaves ordinary words, versions and stack traces readable", () => {
    const line =
      "error [page] x is not a function at http://localhost:47817/assets/index.js:3:14";
    expect(scrub(line)).toBe(line);
    expect(scrub("C:/Program Files/PoE 2/logs/Client.txt gone")).toBe(
      "Client.txt gone",
    );
    expect(scrub("at run (/home/me/app/main.js:1:2)")).toBe(
      "at run (main.js:1:2)",
    );
    expect(scrub("Mine (PL123): ok")).toBe(" a private league: ok");
    expect(scrub("Al and Bo#1234 at 84.12.3.4", ["Al"])).toBe(
      "Al and (account) at (address)",
    );
  });
});
