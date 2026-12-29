import fs from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import type { ReadLine } from "../../../main/src/vision/tess";
import { createReader } from "../../../main/src/vision/tess";
import { fromBgra, readScreen } from "../../../main/src/vision/read-screen";
import type { ScreenLabel } from "../../../ipc/types";
import {
  findName,
  makeBook,
  priceScreen,
  runeNotes,
  splitStack,
} from "@/web/gloam/ground";

/** An 8-bit PNG as the game window's picture: blue, green, red, alpha */
function picture(name: string) {
  const file = fs.readFileSync(path.join(__dirname, "screens", name));
  const parts: Buffer[] = [];
  let [w, h, kind] = [0, 0, 0];
  let colours = Buffer.alloc(0);
  for (let p = 8; p < file.length;) {
    const n = file.readUInt32BE(p);
    const type = file.toString("latin1", p + 4, p + 8);
    const d = file.subarray(p + 8, p + 8 + n);
    if (type === "IHDR")
      [w, h, kind] = [d.readUInt32BE(0), d.readUInt32BE(4), d[9]];
    if (type === "PLTE") colours = d;
    if (type === "IDAT") parts.push(d);
    p += n + 12;
  }
  const per = kind === 3 ? 1 : 3;
  const raw = inflateSync(Buffer.concat(parts));
  const wide = w * per;
  const out = new Uint8Array(w * h * 4);
  let above = new Uint8Array(wide);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (wide + 1)];
    const row = new Uint8Array(
      raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1)),
    );
    for (let i = 0; i < wide; i++) {
      const a = i >= per ? row[i - per] : 0;
      const b = above[i];
      const c = i >= per ? above[i - per] : 0;
      const [pa, pb, pc] = [
        Math.abs(b - c),
        Math.abs(a - c),
        Math.abs(a + b - 2 * c),
      ];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      row[i] += [0, a, b, (a + b) >> 1, paeth][filter];
    }
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 3; k++) {
        out[(y * w + x) * 4 + 2 - k] =
          kind === 3 ? colours[row[x] * 3 + k] : row[x * 3 + k];
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
    above = row;
  }
  return fromBgra(out, w, h);
}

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

  it("reads drops and prices them", () => {
    const got = readScreen(picture("drops.png"), read);
    expect(got.kind).toBe("ground");
    const book = makeBook(
      ["Sapphire Ring", "Heavy Belt", "Waystone (Tier 15)"],
      [
        { name: "Exalted Orb", ex: 1 },
        { name: "Divine Orb", ex: 300 },
        { name: "Regal Orb", ex: 0.1 },
        { name: "Greater Regal Orb", ex: 3 },
        { name: "Orb of Annulment", ex: 100 },
        { name: "Vaal Orb", ex: 0.05 },
        { name: "Uncut Skill Gem (Level 18)", ex: 1 },
        { name: "Uncut Skill Gem (Level 19)", ex: 20 },
      ],
      [
        { name: "Headhunter", base: "Heavy Belt", ex: 9000 },
        { name: "Meginord's Girdle", base: "Heavy Belt", ex: 2 },
      ],
    );
    const { tags } = priceScreen(got, book, 1, NONE);
    expect(
      tags.map((t) => [t.text ?? "", t.name, Number(t.ex!.toFixed(2)), t.tone]),
    ).toEqual([
      ["", "Exalted Orb", 3, "good"],
      ["", "Divine Orb", 300, "good"],
      ["", "Greater Regal Orb", 3, "good"],
      ["", "Orb of Annulment", 100, "good"],
      ["up to", "Headhunter", 9000, "best"],
      ["", "Vaal Orb", 0.6, "low"],
      ["", "Uncut Skill Gem (Level 19)", 20, "good"],
    ]);
  }, 30_000);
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

  it("marks the reward that pays most, and a safer one", () => {
    const got = priceScreen(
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
    );
    expect(got.tags.map((t) => t.tone)).toEqual(["low", "best", "good", "low"]);
    expect(got.tags[1].notes).toEqual([
      { rune: "Toxic", text: "poison, your chaos res -15%", risk: true },
    ]);
    expect(got.safer).toBe(got.tags[2]);
    expect(got.tags[2].notes[0].text).toBe("passed on: rarer monsters");
    expect(got.tags[3].ex).toBeNull();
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
