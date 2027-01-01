import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { ReadLine } from "../../../main/src/vision/tess";
import { createReader, openTess } from "../../../main/src/vision/tess";
import { readScreen } from "../../../main/src/vision/read-screen";
import type { ScreenLabel } from "../../../ipc/types";
import { picture } from "./png";
import { boonNamed } from "@/web/gloam/campaign";
import {
  findName,
  makeBook,
  makeTable,
  priceRewards,
  rewardIn,
  type RewardHelp,
  runeNotes,
  splitStack,
} from "@/web/gloam/rewards";

const runes = (l: ScreenLabel) =>
  l.runes!.map((r) => r.name + (r.passed ? "*" : "")).join(" ");

describe("reading the screen", () => {
  let read: ReadLine;
  beforeAll(async () => {
    read = await createReader(path.join(__dirname, "../../../main/ocr"));
  }, 30_000);

  it("reads a Remnant list of nine rewards and their runes", () => {
    const got = readScreen(picture("list-9.png"), read);
    expect(got.kind).toBe("remnant");
    expect(got.labels.map((l) => l.text.toLowerCase())).toEqual([
      "1x greater jeweller's orb",
      "3x gemcutter's prism",
      "3x glassblower's bauble",
      "2x gemcutter's prism",
      "2x glassblower's bauble",
      "1x lesser jeweller's orb",
      "uncut spirit gem",
      "2x orb of transmutation",
      "2x orb of augmentation",
    ]);
    expect(runes(got.labels[0])).toBe("Prismatic Oath Adaptive Cyclonic");
    expect(runes(got.labels[2])).toBe("Prismatic Toxic Tidal Volcanic");
  }, 30_000);

  it("reads names that share a row with many runes", () => {
    const got = readScreen(picture("list-tall.png"), read);
    expect(got.labels.map((l) => l.text)).toEqual([
      "1x Breath of Aldur",
      "1x Courtesan Mannan's Rune of Cruelty",
      "1x Lady Hestra's Rune of Winter",
      "1x Lesser Stone Rune",
      "1x Lesser Inspiration Rune",
      "1x Orb of Transmutation",
    ]);
    expect(runes(got.labels[1])).toBe("Bloodletting Cold Toxic Time Volcanic");
  }, 30_000);

  it("sees which rune is passed on", () => {
    const got = readScreen(picture("list-gold.png"), read);
    expect(got.labels.map(runes)).toEqual([
      "Rage* Adaptive Bloodletting",
      "Tidal* Adaptive Volcanic",
      "Moon* Adaptive Cold",
      "Rage* Adaptive",
      "Tidal* Adaptive",
      "Moon* Adaptive",
    ]);
  }, 30_000);

  it("leaves drops on the floor alone, also under the cursor", async () => {
    const { line, page } = await openTess(
      path.join(__dirname, "../../../main/ocr"),
    );
    const img = picture("drops.png");
    expect(readScreen(img, line).kind).toBe("none");
    for (const at of [
      { x: 0.5, y: 0.5 },
      { x: 0.3, y: 0.3 },
      { x: 0.6, y: 0.7 },
    ]) {
      expect(readScreen(img, line, { page, at })).toMatchObject({
        kind: "none",
        labels: [],
      });
    }
  }, 60_000);
});

const NONE = { fire: null, cold: null, lightning: null, chaos: null };

describe("naming and pricing what was read", () => {
  const book = makeBook(
    ["Heavy Belt"],
    [
      { name: "Greater Regal Orb", ex: 3 },
      { name: "Regal Orb", ex: 0.2 },
      { name: "Waystone (Tier 14)", ex: 1 },
      { name: "Waystone (Tier 15)", ex: 2 },
    ],
    [],
  );

  it("forgives a slip, but never in a number", () => {
    expect(findName("Greater Reoal Orb", book)?.name).toBe("Greater Regal Orb");
    expect(findName("Wavstone (Tier 15)", book)?.name).toBe(
      "Waystone (Tier 15)",
    );
    expect(findName("Waystone (Tier 16)", book)).toBeNull();
    expect(findName("Orb", book)).toBeNull();
    expect(findName("Checkpoint", book)).toBeNull();
  });

  it("splits the stack off", () => {
    expect(splitStack("12x Chaos Orb")).toEqual({
      stack: 12,
      name: "Chaos Orb",
    });
    expect(splitStack("Ix Mystic Alloy")).toEqual({
      stack: 1,
      name: "Mystic Alloy",
    });
    expect(splitStack("Exalted Orb").stack).toBe(1);
  });

  const row = (text: string, ...names: string[]): ScreenLabel => ({
    x0: 0,
    x1: 0.3,
    y0: 0,
    y1: 0.1,
    text,
    runes: names.map((n) => ({
      name: n.replace("*", ""),
      passed: n.endsWith("*"),
    })),
  });

  const help = (over: Partial<RewardHelp> = {}): RewardHelp => ({
    table: new Map(),
    worth: (name) => {
      const ex = findName(name, book)?.ex;
      return ex ? { ex, thin: false } : null;
    },
    fit: () => null,
    ...over,
  });

  it("takes a row only for a reward and a stack that exist", () => {
    const table = makeTable([
      { id: "2SlotArmourersScrap2", refReward: "Armourer's Scrap", count: 2 },
      { id: "3SlotArmourersScrap6", refReward: "Armourer's Scrap", count: 6 },
      { id: "9SlotDivineOrb10", refReward: "Divine Orb", count: 10 },
      { id: "4SlotDivineOrb1", refReward: "Divine Orb", count: 1 },
      { id: "3SlotEternalMarch1", refReward: "Eternal March", count: 1 },
      {
        id: "5Slot",
        refReward: "Uncut Skill Gem (Level 19)",
        count: 1,
      },
    ]);
    const other = makeBook(
      ["Eternal Mark", "Uncut Skill Gem (Level 9)", "New Orb"],
      [],
      [],
    );
    const is = (text: string, ...runes: string[]) => {
      const { stack, name } = rewardIn(row(text, ...runes), table, other);
      return `${stack} ${name}`;
    };
    expect(is("1Ox Divine Orb")).toBe("10 Divine Orb");
    expect(is("7x Divine Orb", "Cold", "Time", "Rage", "Moon")).toBe(
      "1 Divine Orb",
    );
    expect(is("8x Armourers Scrap", "Cold", "Time", "Rage")).toBe(
      "6 Armourer's Scrap",
    );
    expect(is("8x Armourer's Scrap")).toBe("2 Armourer's Scrap");
    expect(is("1x Eternal Marc")).toBe("1 Eternal March");
    expect(is("Uncut Skill Gem (Level9)")).toBe("1 Uncut Skill Gem (Level9)");
    expect(is("4x New Orb")).toBe("4 New Orb");
  });

  it("tells what pays from what helps you, and trusts no rare sale", () => {
    const worth: RewardHelp["worth"] = (name) =>
      ({
        "Lesser Charging Rune": { ex: 184, thin: true },
        "Masterwork Rune": { ex: 220, thin: false },
        "Storm Rune": { ex: 5, thin: false },
        "Iron Rune": { ex: 30, thin: false },
      })[name] ?? null;
    const fit = (name: string) =>
      name === "Storm Rune" ? { points: 1, text: "+14% res" } : null;
    const list = (...names: string[]) =>
      priceRewards(
        { kind: "remnant", labels: names.map((n) => row(n, "Stone")) },
        book,
        1,
        NONE,
        help({ worth, fit }),
      );
    const got = list(
      "1x Lesser Charging Rune",
      "1x Storm Rune",
      "1x Iron Rune",
    );
    expect(got.tags.map((t) => t.tone)).toEqual(["low", "good", "best"]);
    expect(got.build).toBe(got.tags[1]);
    expect(got.buildCheap).toBe(true);
    // nothing else has a price to hold against it
    expect(list("1x Storm Rune", "1x Skyfall").buildCheap).toBe(false);
    expect(list("1x Lesser Charging Rune", "1x Skyfall").tags[0].tone).toBe(
      "low",
    );
  });

  it("puts a permanent bonus before whatever sells best", () => {
    const list = (have: boolean) =>
      priceRewards(
        {
          kind: "remnant",
          labels: [
            row("Uhtred's Boon", "Stone"),
            row("2x Regal Orb", "Stone"),
            row("1x Greater Regal Orb", "Stone"),
          ],
        },
        book,
        1,
        NONE,
        help({
          boon: (n) => {
            const b = boonNamed(n);
            return b && { gives: b.gives, have };
          },
        }),
      ).tags;
    expect(list(false).map((t) => t.tone)).toEqual(["best", "low", "good"]);
    expect(list(false)[0].boon?.gives).toBe("+10 Spirit");
    // it can stand beside something that buys far more
    const legacy = priceRewards(
      {
        kind: "remnant",
        labels: [row("Uhtred's Boon", "Stone"), row("Aldur's Legacy", "Stone")],
      },
      book,
      1,
      NONE,
      help({
        boon: (n) => boonNamed(n) && { gives: "+10 Spirit", have: false },
        worth: (n) =>
          n === "Aldur's Legacy" ? { ex: 90_000, thin: true } : null,
        boonEx: 1700,
      }),
    ).tags;
    expect(legacy.map((t) => [t.tone, t.beats])).toEqual([
      ["good", undefined],
      ["best", true],
    ]);
    // took it before: back to the money
    expect(list(true).map((t) => t.tone)).toEqual(["low", "low", "best"]);
  });

  it("knows every Boon a Remnant can offer", () => {
    const { rewards } = JSON.parse(
      readFileSync("public/data/remnants.json", "utf8"),
    ) as { rewards: Array<{ refReward: string }> };
    const boons = rewards.filter((r) => r.refReward.endsWith(" Boon"));
    expect(boons).toHaveLength(4);
    for (const b of boons) expect(boonNamed(b.refReward)).toBeTruthy();
  });

  it("marks the reward that pays most, and a safer one", () => {
    const got = priceRewards(
      {
        kind: "remnant",
        labels: [
          row("2x Regal Orb", "Stone"),
          row("3x Greater Regal Orb", "Toxic*"),
          row("1x Greater Regal Orb", "Opulent*"),
          row("Skill: Skyfall", "Stone"),
        ],
      },
      book,
      1,
      { ...NONE, chaos: -15 },
      help(),
    );
    expect(got.tags.map((t) => t.tone)).toEqual(["low", "best", "good", "low"]);
    expect(got.tags[1].notes).toEqual([
      { rune: "Toxic", text: "poison, your chaos res -15%", risk: true },
    ]);
    expect(got.safer).toBe(got.tags[2]);
    expect(got.tags[2].notes[0].text).toBe("passed on: rarer monsters");
    expect(got.tags[3].ex).toBeNull();
    // a fifteenth of the money is no safer pick
    expect(
      priceRewards(
        {
          kind: "remnant",
          labels: [
            row("1x Greater Regal Orb", "Toxic"),
            row("1x Regal Orb", "Stone"),
          ],
        },
        book,
        1,
        { ...NONE, chaos: -15 },
        help(),
      ).safer,
    ).toBeNull();
  });

  it("warns only about what you lack", () => {
    const ok = { fire: 75, cold: 75, lightning: 75, chaos: 60 };
    const cold = [{ name: "Cold", passed: false }];
    expect(runeNotes(cold, ok)).toEqual([]);
    expect(runeNotes(cold, { ...ok, cold: 2 })[0].text).toBe(
      "your cold res 2%",
    );
    expect(
      runeNotes([{ name: "Cyclonic", passed: true }], { ...ok, cold: 2 })[0]
        .risk,
    ).toBe(true);
    expect(runeNotes([{ name: "Cyclonic", passed: true }], ok)[0].risk).toBe(
      false,
    );
  });
});
