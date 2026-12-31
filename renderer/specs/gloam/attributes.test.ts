import { describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { type Attributes, suggest } from "@/web/gloam/suggest";
import { takesRunes } from "@/web/gloam/gains";

const you = (empty = 0) => {
  const cfg = defaultGloam();
  cfg.level = 74;
  cfg.character = {
    importedAt: 0,
    level: 74,
    className: "Shadow",
    ascendancy: "",
    stats: { Str: 56, ReqStr: 5, Dex: 72, ReqDex: 98, Int: 90, ReqInt: 78 },
    skills: [],
    unread: [],
  };
  cfg.worn = [
    { slot: "Belt", name: "x", mods: [], rarity: "Unique" },
    {
      slot: "Boots",
      name: "y",
      mods: [],
      rarity: "Unique",
      sockets: { empty, current: 1, max: 1 },
    },
  ];
  return cfg;
};
const step = (now?: Attributes, empty = 0) =>
  suggest(you(empty), undefined, now).find((s) => s.id === "req-Dex");
const at = (have: number, need: number, nodes = 0, off: string[] = []) => ({
  have,
  need,
  nodes,
  off,
});

describe("missing attributes", () => {
  it("goes by the import until the engine has answered", () => {
    expect(step()).toMatchObject({
      title: "Get 26 more Dexterity",
      why: "Something you use needs 98 and you have 72, so it is switched off. 6 attribute points on the passive tree fix it.",
    });
  });
  it("names what is off, and points you can move over", () => {
    const now = {
      Str: at(56, 5, 4),
      Int: at(90, 78, 9),
      Dex: at(72, 98, 0, ["Dread Bite, Ornate Knife", "Shadow Assault"]),
    };
    expect(step(now)!.why).toBe(
      "Dread Bite and Shadow Assault need up to 98 and you have 72, so they are switched off. Change 4 attribute points on the passive tree from Strength to Dexterity: you have 56 Strength and need 5. 2 more points to go after that.",
    );
  });
  it("is gone once you have enough, whatever the import said", () => {
    const now = { Str: at(56, 5), Int: at(90, 78), Dex: at(98, 98) };
    expect(step(now)).toBeUndefined();
  });
  it("knows the runes for it when a socket is free", () => {
    expect(step(undefined, 1)!.why).toContain(
      "Or 12 from each Greater Adept Rune in an empty socket.",
    );
  });
});

describe("a find without runes", () => {
  it("is counted with yours, unless it can't take any", () => {
    expect(takesRunes("Sockets: S S \nItem Level: 80")).toBe(true);
    expect(takesRunes("+18% to Cold Resistance (rune)")).toBe(false);
    expect(takesRunes("Item Level: 80\nCorrupted\n")).toBe(false);
  });
});
