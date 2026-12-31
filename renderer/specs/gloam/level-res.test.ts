import { expect, it } from "vitest";
import { DEFAULT_WEIGHTS, defaultGloam } from "@/web/gloam/config";
import { levelRes } from "@/web/gloam/kit";
import { suggest } from "@/web/gloam/suggest";

const OLD = { coldRes: 5, chaosRes: 5, lightRes: 2, fireRes: 1 };
const older = () => {
  const cfg = defaultGloam();
  delete cfg.levelRes;
  cfg.weights = { ...cfg.weights, ...OLD };
  cfg.play = { ...cfg.play, auto: { ...cfg.weights } } as never;
  return cfg;
};

it("levels the starting priorities of older settings, once", () => {
  const cfg = older();
  levelRes(cfg);
  expect(cfg.weights).toEqual(DEFAULT_WEIGHTS);
  expect(cfg.play!.auto).toEqual(DEFAULT_WEIGHTS);
  // set by hand later on: that is your own choice
  Object.assign(cfg.weights, OLD);
  levelRes(cfg);
  expect(cfg.weights.coldRes).toBe(5);
});

it("leaves resistances you set yourself", () => {
  const cfg = older();
  cfg.weights.lightRes = 5;
  levelRes(cfg);
  expect(cfg.weights.coldRes).toBe(5);
});

it("looks for the lowest resistance first", () => {
  const cfg = defaultGloam();
  cfg.level = 74;
  cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
  // armour is saved too, or its empty sockets would come first
  const armour = ["Helmet", "Body armour", "Gloves", "Boots"].map((slot) => ({
    slot,
    name: slot,
    mods: [],
    rarity: "Unique",
  }));
  cfg.worn = [
    { slot: "Left ring", name: "R", mods: [], rarity: "Rare" },
    ...armour,
  ];
  const ring = suggest(cfg).find((s) => s.want?.slot === "Left ring")!;
  expect(ring.want!.must[0].key).toBe("lightRes");
});
