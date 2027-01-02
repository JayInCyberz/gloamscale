import type { Suggestion } from "@/web/gloam/suggest";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import type { EngineSkill, EngineVitals } from "../../../ipc/engine";
import { defaultGloam } from "@/web/gloam/config";
import {
  aboutOf,
  answerFor,
  firstOf,
  judge,
  rollOf,
  skillFor,
} from "@/web/gloam/answer";
import type { RawMod } from "@/web/gloam/craft";
import { SKILL_ROWS, SUPPORT_ROWS } from "@/web/gloam/skill-data";
import { buildRequest } from "@/web/gloam/shop";
import { hear, TROUBLES } from "@/web/gloam/troubles";

const craft = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../../public/data/gloam/craft.json"),
    "utf8",
  ),
);
const mods: RawMod[] = craft.mods;

const base = {
  life: 2000,
  shield: 0,
  mana: 500,
  cost: 20,
  spend: 50,
  lifeSpend: 0,
  manaRegen: 20,
  manaLeech: 0,
  manaHit: 0,
  damage: 1000,
  pool: 3000,
  speed: 2.5,
} as EngineVitals;
const skill = {
  name: "Shadow Assault",
  gem: "Shadow Assault",
  supports: ["Heft", "Brutality I"],
} as unknown as EngineSkill;

describe("the answer", () => {
  const cfg = defaultGloam();
  const ask = (
    text: string,
    vitals: Parameters<typeof answerFor>[0]["vitals"] = () => base,
  ) =>
    answerFor({
      cfg,
      heard: hear(text)[0],
      skill,
      vitals,
      near: [],
      mods,
    });

  it("has something to say for every problem without a character", () => {
    for (const t of TROUBLES) {
      const a = answerFor({
        cfg,
        heard: { trouble: t },
        skill: null,
        vitals: () => undefined,
        near: [],
        mods,
      });
      expect(a.waiting, t.id).toBe(0);
      expect(a.rows.length, t.id).toBeGreaterThan(1);
      expect(
        a.rows.some((r) => r.effect),
        t.id,
      ).toBe(false);
    }
  });

  it("says how long the mana lasts and puts what helps most on top", () => {
    const a = ask("my mana runs out", (what) =>
      what.gem && "on" in what.gem && what.gem.on === "Efficiency I"
        ? { ...base, spend: 30, damage: 900 }
        : what.line?.includes("Mana Regeneration")
          ? { ...base, manaRegen: 25 }
          : base,
    );
    expect(a.now.join(" ")).toContain("50 a second");
    expect(a.now.join(" ")).toContain("16.7 seconds");
    const [first, second] = firstOf(a.rows);
    expect(first.title).toBe("Put Efficiency I on Shadow Assault");
    expect(first.costs).toBe("−10% damage");
    expect(second.title).toMatch(/Mana Regeneration Rate on your/);
  });

  it("puts a better weapon first when that does most", () => {
    const step = (id: string, more: number | undefined, slot = "") =>
      ({
        id,
        title: id,
        why: "",
        more,
        ...(slot && { want: { slot } }),
      }) as unknown as Suggestion;
    const a = answerFor({
      cfg,
      heard: hear("my damage is too low")[0],
      skill,
      vitals: () => base,
      near: [],
      mods,
      steps: [
        step("rune-Set I main hand", 0.5),
        step("gear-Set I off hand", 2.2, "Set I off hand"),
        step("gear-Right ring", 1.4, "Right ring"),
        step("gear-Boots", undefined, "Boots"),
      ],
    });
    expect(firstOf(a.rows)).toMatchObject([
      { title: "gear-Set I off hand", effect: "+220% damage" },
      { title: "rune-Set I main hand", effect: "+50% damage" },
    ]);
  });
  it("offers a support on a buff only while your Spirit covers it, and once", () => {
    const buff = { name: "Ghost Dance", gem: "Ghost Dance", group: 2 };
    const clarity = (spiritLeft: number) =>
      answerFor({
        cfg,
        heard: hear("my mana runs out")[0],
        skill,
        opened: {
          skills: [{ ...buff, supports: [] }],
          stats: { spiritLeft },
        } as unknown as Parameters<typeof answerFor>[0]["opened"],
        vitals: (what) =>
          what.gem && "on" in what.gem && what.gem.on?.startsWith("Clarity")
            ? { ...base, manaRegen: 35 }
            : base,
        near: [],
        mods,
      }).rows.filter((r) => r.title.startsWith("Put Clarity"));
    const rows = clarity(60);
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows[0].why).toMatch(/It takes \d0 Spirit\./);
    expect(clarity(-58)).toEqual([]);
  });

  it("waits for what isn't worked out yet", () => {
    const a = ask("my mana runs out", (what) =>
      Object.keys(what).length ? undefined : base,
    );
    expect(a.waiting).toBeGreaterThan(3);
  });

  it("does not offer what changes nothing", () => {
    expect(ask("attack speed").rows.some((r) => r.effect)).toBe(false);
  });
});

it("says a gain in damage once", () => {
  const damage = TROUBLES.find((t) => t.id === "damage")!;
  const m = damage.measure!(aboutOf(defaultGloam(), { trouble: damage }));
  const v = judge(m, base, { ...base, damage: 1200, pool: 2700 });
  expect(v.effect).toBe("+20% damage");
  expect(v.costs).toBe("−10% survival");
});

describe("the names it uses", () => {
  const a = aboutOf(defaultGloam(), { trouble: TROUBLES[0] });
  it("has mods the game knows", () => {
    const groups = new Set(mods.map((m) => m[1]));
    for (const t of TROUBLES)
      for (const way of ["attack", "spell"] as const)
        for (const [g] of t.mods?.({ ...a, style: { ...a.style, way } }) ?? [])
          expect(groups.has(g), `${t.id}: ${g}`).toBe(true);
  });
  it("has supports and buffs the game knows", () => {
    const names = new Set([
      ...Object.keys(SKILL_ROWS),
      ...SUPPORT_ROWS.map(([n]) => n),
    ]);
    for (const t of TROUBLES)
      for (const n of [
        ...(t.supports ?? []),
        ...(t.onBuff ?? []),
        ...(t.buffs?.(a) ?? []),
      ])
        expect(names.has(n), `${t.id}: ${n}`).toBe(true);
  });
});

it("takes the roll for what you wear, not for a jewel of the same name", () => {
  expect(rollOf(mods, "CriticalStrikeChance", 80, [])?.on).toContain("amulet");
  expect(rollOf(mods, "AttackCriticalStrikeChance", 80, [])).toBeNull();
  expect(rollOf(mods, "AttackCriticalStrikeChance", 80, ["Quiver"])?.on).toBe(
    "quiver",
  );
});

it("searches with the filter for the piece", async () => {
  await setupTests();
  await init("en");
  const id = (slot: string, key: string) =>
    buildRequest(
      {
        slot,
        category: undefined as never,
        must: [{ key, label: "", min: 1 }],
        any: [],
        anyMin: 0,
      },
      20,
      null,
      "online",
    ).query.stats[0].filters[0].id;
  expect(id("Gloves", "attackSpeed")).toBe("explicit.stat_681332047");
  expect(id("Set I main hand", "attackSpeed")).toBe("explicit.stat_210067635");
  expect(id("Left ring", "accuracy")).toBe("explicit.stat_803737631");
  expect(id("Amulet", "spirit")).toBe("explicit.stat_3981240776");
});

describe("short of Spirit", () => {
  it("says how far a roll gets you, and puts the free way first", () => {
    const a = answerFor({
      cfg: defaultGloam(),
      heard: hear("not enough spirit")[0],
      skill,
      vitals: (t) => ({ ...base, spiritLeft: t.line ? -3 : -58 }),
      near: [],
      mods,
      opened: {
        stats: { spirit: 152, spiritLeft: -58 },
        skills: [skill],
      } as unknown as Parameters<typeof answerFor>[0]["opened"],
      steps: [
        { id: "spirit-fit", title: "Leave out Direstrike II", because: "x" },
      ] as Suggestion[],
    });
    expect(firstOf(a.rows).map((r) => r.title)[0]).toBe(
      "Leave out Direstrike II",
    );
    expect(
      a.rows.some((r) => r.effect === "58 Spirit short → 3 Spirit short"),
    ).toBe(true);
  });
});

describe("what you wait for", () => {
  it("is the skill with the longest cooldown, not the strongest", () => {
    const wait = { "Gale Force": 0.3, "Shroud": 8, "Shadow Assault": 0 };
    const skills = Object.keys(wait).map((name) => ({
      name,
      gem: name,
      supports: [],
      parts: [],
    })) as unknown as EngineSkill[];
    const ask = (text: string) =>
      skillFor(
        text,
        skills,
        defaultGloam(),
        null,
        (s) => wait[s.name as keyof typeof wait],
        true,
      )?.name;
    expect(ask("my cooldowns are too long")).toBe("Shroud");
    expect(ask("gale force cooldown")).toBe("Gale Force");
  });
});

it("hears what is wrong with a skill of the guide", () => {
  const first = (text: string) => hear(text)[0]?.trouble.id;
  expect(first("Shroud costs too much mana")).toBe("mana");
  expect(first("Shroud cooldown is too long")).toBe("cooldown");
  expect(first("bloodstalker does no damage")).toBe("damage");
  expect(first("my Eclipse ends too fast")).toBe("stealth");
});

it("hears it the way players put it", () => {
  const first = (text: string) => hear(text)[0]?.trouble.id;
  expect(first("boss one taps me")).toBe("oneshot");
  expect(first("poor single target")).toBe("damage");
  expect(first("my freeze doesn't work")).toBe("freezing");
  expect(first("can't afford upgrades")).toBe("money");
  expect(first("I level too slow")).toBe("xp");
  expect(first("my buff turned off")).toBe("spirit");
  expect(first("enemies see me")).toBe("stealth");
  expect(first("I'm poor")).toBe("money");
});
