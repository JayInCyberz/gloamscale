import { init } from "@/assets/data";
import { beforeAll, expect, it, vi } from "vitest";
import type { GloamConfig } from "@/web/gloam/config";
import { fairWeapon } from "@/web/gloam/fair-weapon";
import { loadPieceData } from "@/web/gloam/pieces";
import { setupFetchMock } from "../vitest.setup";

const tried = vi.hoisted(() => vi.fn());
const own = vi.hoisted(() => ({ at: undefined as unknown }));
vi.mock("@/web/gloam/full-damage", () => ({
  triedOn: tried,
  attributesOf: () => own.at,
  otherGain: (_c: unknown, _slot: string, text: string) => ({
    skill: "Shadow Assault",
    more: text.includes("Crescent Dagger") ? 0.7 : 2,
  }),
}));
vi.mock("@/web/gloam/profiles", () => ({ classNow: () => "Assassin" }));
beforeAll(async () => {
  setupFetchMock();
  await init("en");
});

const slot = "Set I main hand";
const cfg = (level: number) =>
  ({
    level,
    worn: [{ slot, category: "Dagger", mods: [] }],
  }) as unknown as GloamConfig;
const does = (by: Record<string, number | null>, rest: number | undefined) =>
  tried.mockImplementation((_c, [{ text }]: [{ text: string }]) => {
    const [, n] =
      Object.entries(by).find(([base]) => text.includes(base)) ?? [];
    return n === undefined ? rest : n;
  });
async function fair(level = 85) {
  fairWeapon(cfg(level), slot);
  await loadPieceData();
  await Promise.resolve();
  return fairWeapon(cfg(level), slot);
}

it("names the base whose own line does far more", async () => {
  does({ "Crescent Dagger": 7 }, 2);
  expect(await fair()).toMatchObject({
    base: "Crescent Dagger",
    more: 7,
    plain: 2,
    says: expect.stringContaining("Empowered"),
  });
  // the other strong skill gains far less from it
  expect((await fair())?.other).toEqual({ skill: "Shadow Assault", more: 0.7 });
  // and the same one without mods, for a cheap start
  expect((await fair())?.bare).toBe(7);
  // at a lower level it is the smaller one of the same line
  does({ "Moon Dagger": 7 }, 2);
  expect((await fair(40))?.base).toBe("Moon Dagger");
});

it("says nothing about the base when it hardly matters or isn't known", async () => {
  does({ "Crescent Dagger": 2.2, "Ritual Dagger": null }, 2);
  expect(await fair()).toMatchObject({ more: 2 });
  expect((await fair())!.base).toBeUndefined();
  does({}, undefined);
  expect(await fair()).toBeUndefined();
});

it("leaves out a base you don't have the attributes for", async () => {
  does({ "Crescent Dagger": 7 }, 2);
  own.at = { Str: { have: 20 }, Dex: { have: 101 }, Int: { have: 90 } };
  expect((await fair())!.base).toBeUndefined();
  own.at = { Str: { have: 20 }, Dex: { have: 102 }, Int: { have: 90 } };
  expect((await fair())?.base).toBe("Crescent Dagger");
});

it("counts on the new one in the other hand", async () => {
  own.at = undefined;
  const both = {
    ...cfg(85),
    worn: [slot, "Set I off hand"].map((s) => ({
      ...{ slot: s, category: "Dagger", mods: [] },
    })),
  } as unknown as GloamConfig;
  // one Crescent Dagger is enough; a second piece gives half again
  tried.mockImplementation((_c, list: Array<{ text: string }>) => {
    const line = list.some((p) => p.text.includes("Crescent Dagger")) ? 8 : 1;
    return line * 1.5 ** list.length - 1;
  });
  await loadPieceData();
  expect(fairWeapon(both, slot)?.base).toBe("Crescent Dagger");
  const second = fairWeapon(both, "Set I off hand", slot)!;
  expect(second.base).toBeUndefined();
  expect(second.more).toBeCloseTo(0.5);
});
