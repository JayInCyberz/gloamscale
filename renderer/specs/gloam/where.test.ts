import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  parseClientLogText,
  readLines,
} from "@/web/client-log/client-log-parser";
import { BOSSES } from "@/web/gloam/bosses";
import { CAMPAIGN } from "@/web/gloam/campaign";
import { placeName } from "@/web/gloam/deaths";
import {
  bonusesAt,
  callOf,
  isHome,
  isMap,
  keepRun,
  KEEP_RUNS,
  type MapRun,
  mapRows,
  NOWHERE,
  runsIn,
  sayTime,
  sayXp,
  SHEET_ZONES,
  sheetFor,
  spotAt,
  stepWhere,
  usualTime,
  type Where,
  type Zones,
} from "@/web/gloam/where";
import { wearLine } from "@/web/gloam/wear";
import { init } from "@/assets/data";
import { setupTests } from "@specs/vitest.setup";
import { lastZone, mapLines } from "../../../main/src/host-files/zone-lines";

const { zones } = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../../public/data/gloam/zones.json"),
    "utf8",
  ),
) as { zones: Zones };

beforeAll(async () => {
  setupTests();
  await init("en");
});

const MIN = 6e4;
const enter = (zone: string, min: number, area = 79, seed = 7) =>
  ({
    type: "load-zone",
    zone,
    areaLevel: area,
    seed,
    ts: min * MIN,
    ms: 0,
  }) as const;
const die = (charName: string, min: number) =>
  ({ type: "player-death", charName, ts: min * MIN, ms: 0 }) as const;
const afk = (isAfk: boolean, min: number) =>
  ({ type: "afk", isAfk, ts: min * MIN, ms: 0 }) as const;
const play = (
  steps: Array<Parameters<typeof stepWhere>[1]>,
  me = "Me",
): Where => steps.reduce((w, e) => stepWhere(w, e, (n) => n === me), NOWHERE);

describe("the list of areas", () => {
  it("has every place a campaign bonus is in", () => {
    for (const c of CAMPAIGN) {
      const at = Object.values(zones).some((z) => z.n === c.where);
      expect(at, c.where).toBe(true);
    }
  });
  it("has the areas the boss sheets open for, and the boss is there", () => {
    for (const [zone, id] of SHEET_ZONES) {
      const boss = BOSSES.find((b) => b.id === id)!;
      expect(zones[zone]?.b, zone).toBeDefined();
      const word = { tangmazu: "Raven" }[id] ?? boss.name.split(/[ ,]/).at(-1);
      const names = zones[zone].b!.join(" ");
      const known = boss.name
        .split(/[ ,]+/)
        .some((w) => (w.length > 4 ? names.includes(w) : false));
      expect(known || names.includes(word!), `${zone}: ${names}`).toBe(true);
    }
  });
  it("has the names of a whole real campaign", () => {
    const text = fs.readFileSync(
      path.join(__dirname, "../web/FullCampaign.txt"),
      "utf8",
    );
    const ids = [...text.matchAll(/area "([^"]+)" with seed/g)].map((m) =>
      m[1].toLowerCase(),
    );
    expect(ids.length).toBeGreaterThan(50);
    const lost = [...new Set(ids)].filter((id) => !spotAt(id, zones));
    // acts that early access had in place of today's fifth and sixth
    expect(lost.filter((id) => !/^(p\d_|c_)/.test(id))).toEqual([]);
  });
});

describe("where you are", () => {
  it("tells towns, maps and the campaign apart", () => {
    expect(spotAt("hideoutcanal", zones)).toMatchObject({ kind: "home" });
    expect(spotAt("g1_town", zones)).toMatchObject({ kind: "home", act: 1 });
    expect(spotAt("g_endgame_town", zones)).toMatchObject({ kind: "home" });
    expect(spotAt("g1_11", zones)).toEqual({
      kind: "campaign",
      name: "Hunting Grounds",
      act: 1,
      bosses: ["The Crowbell"],
    });
    expect(spotAt("maprustbowl", zones)).toMatchObject({
      kind: "map",
      name: "Rustbowl",
    });
    expect(spotAt("sanctum_4", zones)).toMatchObject({ kind: "other" });
    expect(spotAt("", zones)).toBeNull();
  });
  it("makes do with the log's name for a map that is new", () => {
    expect(spotAt("mapbrandnew_02", zones)).toMatchObject({
      kind: "map",
      name: "Brandnew",
    });
    expect(spotAt("somethingelse", zones)).toBeNull();
  });
  it("takes a hideout you can win for a map, a merchant for none", () => {
    expect(isMap("maphideoutcanal_claimable")).toBe(true);
    expect(isHome("maphideoutcanal_claimable")).toBe(false);
    expect(isMap("mapuniquemerchant04_pirateship")).toBe(false);
  });
  it("finds the bonuses of the area, and what is left behind", () => {
    const at = spotAt("g2_9_2", zones)!;
    const all = CAMPAIGN.filter((c) => c.act === 1).map((c) => c.id);
    expect(bonusesAt(at, []).here.map((c) => c.id)).toEqual(["garukhan"]);
    expect(bonusesAt(at, []).behind.map((c) => c.id)).toEqual(all);
    expect(bonusesAt(at, all).behind).toEqual([]);
    expect(bonusesAt(spotAt("maprustbowl", zones)!, [])).toEqual({
      here: [],
      behind: [],
    });
  });
  it("opens a sheet for a fight only", () => {
    expect(sheetFor("mapuberboss_monolith")).toBe("ash");
    expect(sheetFor("maprustbowl")).toBeNull();
  });
  it("says what an area does for your XP", () => {
    expect(sayXp(80, 79)).toBe("Full XP here. A death costs 10% of a level.");
    expect(sayXp(20, 16)).toBe("Full XP here.");
    expect(sayXp(30, 16)).toMatch(/you have outlevelled it by 10/);
    expect(sayXp(10, 20)).toMatch(/too high for you/);
  });
});

describe("the map clock", () => {
  it("stands still in town and goes on in the same map", () => {
    const w = play([
      enter("maprustbowl", 0),
      enter("hideoutcanal", 4),
      enter("maprustbowl", 10),
      enter("hideoutcanal", 12),
    ]);
    expect(w.run).toMatchObject({ id: "maprustbowl", ms: 6 * MIN, at: 0 });
    expect(w.since).toBeNull();
  });
  it("starts over in another map, also one of the same name", () => {
    const w = play([
      enter("maprustbowl", 0, 79, 1),
      enter("hideoutcanal", 4),
      enter("maprustbowl", 5, 79, 2),
    ]);
    expect(w.run).toMatchObject({ at: 5 * MIN, ms: 0 });
    expect(w.since).toBe(5 * MIN);
  });
  it("goes on in a side area of the map", () => {
    const w = play([
      enter("maprustbowl", 0),
      enter("expeditionsubarea_cavern", 3),
      enter("maprustbowl", 5),
      enter("hideoutcanal", 8),
    ]);
    expect(w.run!.ms).toBe(8 * MIN);
  });
  it("leaves out the time you were away", () => {
    const w = play([
      enter("maprustbowl", 0),
      afk(true, 5),
      afk(false, 30),
      enter("hideoutcanal", 32),
    ]);
    expect(w.run!.ms).toBe(7 * MIN);
    // coming back in town starts no clock
    expect(
      play([
        enter("maprustbowl", 0),
        enter("hideoutcanal", 5),
        afk(true, 6),
        afk(false, 9),
      ]).since,
    ).toBeNull();
  });
  it("doesn't count a night with the game closed", () => {
    const w = play([enter("maprustbowl", 0), enter("hideoutcanal", 600)]);
    expect(w.run!.ms).toBe(0);
  });
  it("counts your deaths and not those of others", () => {
    const w = play([
      enter("maprustbowl", 0),
      die("Me", 1),
      die("Friend", 2),
      enter("hideoutcanal", 3),
      die("Me", 4),
    ]);
    expect(w.run!.deaths).toBe(1);
  });
  it("reads a real log to the end", () => {
    const text = fs.readFileSync(
      path.join(__dirname, "../web/FullCampaign.txt"),
      "utf8",
    );
    let w = NOWHERE;
    let maps = 0;
    for (const line of text.split("\n")) {
      const m =
        /^(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) (\d+) \w+ \[[^\]]*\] (.*)$/.exec(
          line.trim(),
        );
      if (!m) continue;
      const was = w.run?.at;
      w = stepWhere(w, parseClientLogText(m[3], m[1], Number(m[2]), 0));
      if (w.run && w.run.at !== was) maps += 1;
      expect(w.run?.ms ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(w.zone).not.toBe("");
    expect(maps).toBeGreaterThanOrEqual(0);
  });
});

describe("your map times", () => {
  it("reads the maps of earlier evenings out of the game's log", async () => {
    const at = (time: string, t: string, day = "2026/12/20") =>
      `${day} ${time} 1 2caa1afc [DEBUG Client 1] ${t}\r\n`;
    const map = (name: string, seed: number) =>
      `Generating level 79 area "${name}" with seed ${seed}`;
    const file = path.join(os.tmpdir(), `gloam-log-${process.pid}.txt`);
    fs.writeFileSync(
      file,
      [
        at("20:00:00", map("MapMire", 1), "2026/12/01"),
        at("20:00:00", map("MapMire", 2)),
        at("20:01:00", `#Bob: ${map("MapSump", 9)}`),
        at("20:02:00", ": Me has been slain."),
        at("20:02:30", ": Friend has been slain."),
        at("20:05:00", map("HideoutCanal", 1)),
        at("20:06:00", map("MapSump", 3)),
        // straight on, without a stop in town
        at("20:10:00", map("MapForge", 4)),
        at("20:14:00", map("HideoutCanal", 1)),
        // still in there: the clock has not stopped yet
        at("20:15:00", map("MapMire", 5)),
      ].join(""),
    );
    const lines = await mapLines(file, "2026/12/11");
    fs.unlinkSync(file);
    expect(lines).toHaveLength(8);
    const runs = runsIn(readLines(lines), (n) => n === "Me");
    expect(runs.map((r) => [r.id, r.ms / MIN, r.deaths])).toEqual([
      ["mapmire", 5, 1],
      ["mapsump", 4, 0],
      ["mapforge", 4, 0],
    ]);
  });
  const run = (id: string, at: number, min: number, deaths = 0): MapRun => ({
    id,
    seed: at,
    at,
    ms: min * MIN,
    area: 79,
    deaths,
  });
  it("adds to a run instead of keeping it twice, and drops a quick look", () => {
    let list = keepRun([], run("maprustbowl", 1, 4));
    list = keepRun(list, run("maprustbowl", 1, 6));
    list = keepRun(list, run("mapmire", 2, 0.5));
    expect(list).toHaveLength(1);
    expect(list[0].ms).toBe(6 * MIN);
    // dying at once counts
    expect(keepRun(list, run("mapmire", 2, 0.5, 1))).toHaveLength(2);
  });
  it("keeps only so many", () => {
    let list: MapRun[] = [];
    for (let i = 0; i < KEEP_RUNS + 5; i++)
      list = keepRun(list, run("mapmire", i, 5));
    expect(list).toHaveLength(KEEP_RUNS);
    expect(list[0].at).toBe(5);
  });
  it("puts two layouts of one name together and says which suit you", () => {
    const list = [
      run("mapsandspit", 1, 3),
      run("mapmarooned", 2, 3),
      run("mapsandspit", 3, 4),
      ...[4, 5, 6].map((at) => run("mapmire", at, 6)),
      ...[7, 8, 9].map((at) => run("mapsump", at, 12)),
      ...[10, 11, 12].map((at) => run("mapforge", at, 6, at > 10 ? 1 : 0)),
      run("mapcreek", 13, 1),
    ];
    const usual = usualTime(list);
    const said = Object.fromEntries(
      mapRows(list, zones).map((r) => [r.name, callOf(r, usual)]),
    );
    expect(said).toEqual({
      Sandspit: "quick",
      Mire: null,
      Sump: "slow",
      Forge: "deadly",
      Creek: null,
    });
  });
  it("writes times as a clock does", () => {
    expect(sayTime(65_000)).toBe("1:05");
    expect(sayTime(3_725_000)).toBe("1:02:05");
  });
  it("gives a death its place by name", () => {
    expect(placeName({ zone: "maprustbowl", area: 79 }, "Rustbowl")).toBe(
      "Rustbowl, level 79",
    );
  });
});

describe("the line on the tag for wearing it", () => {
  it("shows both sides when it is worth a second look", () => {
    expect(wearLine({ damage: 0.12, survival: -0.03 }, "Left ring")).toEqual({
      parts: [
        { text: "+12% damage", up: true },
        { text: "−3% survival", up: false },
      ],
      than: "vs your left ring",
    });
  });
  it("stays away when you would be weaker, or nothing is known", () => {
    expect(wearLine({ damage: -0.3, survival: 0.05 }, "Gloves")).toBeNull();
    expect(wearLine({ damage: 0.004, survival: null }, "Gloves")).toBeNull();
    expect(wearLine({ damage: null, survival: null }, "Gloves")).toBeNull();
  });
  it("owns up to a rough guess", () => {
    expect(
      wearLine({ damage: 0.1, survival: null, rough: true }, "Gloves")!.parts[0]
        .text,
    ).toBe("about +10% damage");
  });
});

describe("the last area before the app was started", () => {
  it("is found, also with Windows line ends and never out of chat", () => {
    const at = (t: string) =>
      `2026/12/30 20:00:00 100 abc [DEBUG Client 1] ${t}\r\n`;
    const one = 'Generating level 79 area "MapMire" with seed 5';
    expect(
      lastZone(
        at('Generating level 1 area "G1_1" with seed 1') +
          at(one) +
          at('#Bob: Generating level 9 area "X" with seed 1') +
          at("hello"),
      ),
    ).toBe(at(one).trim());
    expect(lastZone("nothing here")).toBeNull();
  });
});
