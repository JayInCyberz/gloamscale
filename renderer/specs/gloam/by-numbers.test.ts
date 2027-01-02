import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { evaluateFit, verdict, wornFrom } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { setSend } from "@/web/gloam/full-damage";
import { survivalOf } from "@/web/gloam/gains";
import { setPieceData } from "@/web/gloam/pieces";
import { setTiers } from "@/web/gloam/tiers";
import type { DamageAnswer, EngineSkill, EngineStats } from "@ipc/engine";

const data = (name: string) =>
  JSON.parse(
    readFileSync(
      resolve(__dirname, `../../public/data/gloam/${name}.json`),
      "utf-8",
    ),
  );
beforeAll(async () => {
  setupTests();
  await init("en");
  setPieceData(data("pieces"));
  setTiers(data("tiers"));
});

const item = (kind: string, base: string, mods: string[], rarity = "Rare") =>
  parseClipboard(
    [
      `Item Class: ${kind}`,
      `Rarity: ${rarity}`,
      rarity === "Rare" ? "Doom Mark" : "Goldrim",
      base,
      "--------",
      "Item Level: 80",
      "--------",
      ...mods.map((m, i) =>
        rarity === "Rare"
          ? `{ ${i % 2 ? "Suffix" : "Prefix"} Modifier "X" (Tier: 3) }\n${m}`
          : `{ Unique Modifier }\n${m}`,
      ),
    ].join("\n"),
  )._unsafeUnwrap();
const me = (slot: string, worn: ReturnType<typeof item>) => ({
  ...defaultGloam(),
  level: 84,
  res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
  worn: [wornFrom(worn, slot)],
});

describe("an upgrade goes by what a piece does, without a build code", () => {
  it("is none when it costs more than its mods are worth", () => {
    const cfg = me(
      "Boots",
      item("Boots", "Rawhide Boots", [
        "+35% to Cold Resistance",
        "+38% to Lightning Resistance",
      ]),
    );
    const fast = item("Boots", "Rawhide Boots", [
      "30% increased Movement Speed",
      "+30 to Dexterity",
    ]);
    // movement speed wins the score, and the resistances are gone
    cfg.weights = { ...cfg.weights, moveSpeed: 30 };
    const fit = evaluateFit(fast, cfg);
    expect(fit.score).toBeGreaterThan(fit.wornScore! * 1.1);
    expect(fit).toMatchObject({ upgrade: false, weaker: true });
  });
  it("is one when it does clearly more, though its mods score no better", () => {
    const cfg = me(
      "Boots",
      item("Boots", "Rawhide Boots", ["15% increased Movement Speed"]),
    );
    cfg.weights = { ...cfg.weights, moveSpeed: 9 };
    const tough = item("Boots", "Rawhide Boots", [
      "+40 to maximum Life",
      "+40% to Lightning Resistance",
    ]);
    const fit = evaluateFit(tough, cfg);
    expect(fit.score).toBeLessThan(fit.wornScore! * 1.1);
    expect(fit).toMatchObject({ upgrade: true, byNumbers: true });
  });
  it("says so when you wear a unique it can't weigh", () => {
    const cfg = me(
      "Helmet",
      item("Helmets", "Felt Cap", ["+10 to maximum Life"], "Unique"),
    );
    const crown = item("Helmets", "Felt Cap", [
      "+100 to maximum Life",
      "+40% to Lightning Resistance",
    ]);
    const fit = evaluateFit(crown, cfg);
    expect(fit).toMatchObject({ upgrade: true, overUnique: true });
    expect(fit.byNumbers).toBe(false);
  });
});

it("keeps one life at one with Chaos Inoculation", () => {
  const ci = {
    res: { fire: 75, cold: 75, lightning: 75, chaos: 0 },
    worn: [],
    stats: { Life: 1, EnergyShield: 7000 },
  };
  expect(survivalOf(ci, { res: {}, life: 100 })).toBe(0);
  expect(survivalOf(ci, { res: {}, es: 700 })).toBeCloseTo(0.1);
});

describe("boots that run faster, with the whole build counted", () => {
  it("may cost a little survival", async () => {
    vi.useFakeTimers();
    const own = {
      ...({} as EngineSkill),
      name: "Spark",
      group: 1,
      active: 1,
      set: 1,
      own: 100,
      minion: 0,
      supports: [],
    };
    setSend((a) =>
      Promise.resolve<DamageAnswer>({
        ok: true,
        opened: {
          skills: [own],
          unread: [],
          level: 84,
          stats: {} as EngineStats,
        },
        // no damage lost, 6% harder to stay alive
        said: a.ask?.list.map(() => (a.ask!.do === "guard" ? -0.06 : 0)),
      }),
    );
    const cfg = me(
      "Boots",
      item("Boots", "Rawhide Boots", ["+40 to maximum Life"]),
    );
    cfg.character = {
      code: "abc",
      stats: {},
      skills: [],
    } as never as typeof cfg.character;
    const verdict = async (speed: number) => {
      const fast = item("Boots", "Rawhide Boots", [
        `${speed}% increased Movement Speed`,
        "+20% to Chaos Resistance",
      ]);
      for (let i = 0; i < 4; i++) {
        evaluateFit(fast, cfg);
        await vi.advanceTimersByTimeAsync(200);
      }
      return evaluateFit(fast, cfg);
    };
    expect(await verdict(35)).toMatchObject({ upgrade: true, weaker: false });
    expect(await verdict(10)).toMatchObject({ upgrade: false, weaker: true });
    vi.useRealTimers();
  });
});

it("is an upgrade when the whole build is a lot better for it", async () => {
  vi.useFakeTimers();
  let survive = 0.3;
  const own = {
    ...({} as EngineSkill),
    name: "Spark",
    group: 1,
    active: 1,
    set: 1,
    own: 100,
    minion: 0,
    supports: [],
  };
  setSend((a) =>
    Promise.resolve<DamageAnswer>({
      ok: true,
      opened: {
        skills: [own],
        unread: [],
        level: 84,
        stats: {} as EngineStats,
      },
      said: a.ask?.list.map(() => (a.ask!.do === "guard" ? survive : 0)),
    }),
  );
  const verdict = async (code: string, mods?: string[]) => {
    const cfg = me(
      "Boots",
      item("Boots", "Rawhide Boots", [
        "+60 to maximum Life",
        "+30% to Cold Resistance",
      ]),
    );
    cfg.character = {
      code,
      stats: {},
      skills: [],
    } as never as typeof cfg.character;
    const other = item(
      "Boots",
      "Rawhide Boots",
      mods ?? ["+50 to maximum Life", "+18% to Chaos Resistance"],
    );
    for (let i = 0; i < 4; i++) {
      evaluateFit(other, cfg);
      await vi.advanceTimersByTimeAsync(200);
    }
    return evaluateFit(other, cfg);
  };
  const fit = await verdict("better");
  // the score of its mods alone would say no
  expect(fit.score).toBeLessThan(fit.wornScore! * 0.85);
  expect(fit.score).toBeGreaterThan(fit.wornScore! * 0.5);
  expect(fit.upgrade).toBe(true);
  // its mods are poor, so it has to do a great deal by itself
  const poor = ["+5 to Strength"];
  expect((await verdict("better", poor)).upgrade).toBe(false);
  survive = 0.9;
  expect((await verdict("much", poor)).upgrade).toBe(true);
  survive = 0.05;
  expect((await verdict("same")).upgrade).toBe(false);
  vi.useRealTimers();
});

it("leaves it to you when the unique you wear does what no number knows", async () => {
  vi.useFakeTimers();
  const line = "When you kill a Rare monster, you gain its Modifiers";
  const own = {
    ...({} as EngineSkill),
    name: "Spark",
    group: 1,
    active: 1,
    set: 1,
    own: 100,
    minion: 0,
    supports: [],
  };
  let silent = {};
  setSend((a) =>
    Promise.resolve<DamageAnswer>({
      ok: true,
      opened: {
        skills: [own],
        unread: [],
        level: 84,
        stats: {} as EngineStats,
        silent,
      },
      said: a.ask?.list.map(() => (a.ask!.do === "guard" ? 0.3 : 0)),
    }),
  );
  const rare = item("Helmets", "Felt Cap", [
    "+100 to maximum Life",
    "+40% to Lightning Resistance",
  ]);
  const fitNow = async (code: string) => {
    const cfg = me(
      "Helmet",
      item("Helmets", "Felt Cap", ["+10 to maximum Life"], "Unique"),
    );
    cfg.character = {
      code,
      stats: {},
      skills: [],
    } as never as typeof cfg.character;
    for (let i = 0; i < 4; i++) {
      evaluateFit(rare, cfg);
      await vi.advanceTimersByTimeAsync(200);
    }
    return evaluateFit(rare, cfg);
  };
  expect((await fitNow("known")).upgrade).toBe(true);
  silent = { Helmet: [line] };
  const fit = await fitNow("silent");
  expect(fit).toMatchObject({ upgrade: false, unknown: line });
  expect(verdict(rare, fit, null, null, 5).why).toContain(line);
  vi.useRealTimers();
});
