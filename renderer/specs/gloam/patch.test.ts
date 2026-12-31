import { describe, expect, it } from "vitest";
import { digest, Digest } from "@/web/gloam/game-data";
import {
  agedOf,
  changesOf,
  diffLines,
  isVersion,
  Mine,
  newGems,
  patchOf,
  patchSummary,
  readNotes,
  shift,
} from "@/web/gloam/patch";

const d = (version: string, more: Partial<Digest> = {}): Digest => ({
  version,
  gems: { Cyclone: ["Costs 20 Mana", "Attack damage 156% of base"] },
  passives: { 1700: ["Cold Damage", { "cold_damage_+%": 10 }] },
  ...more,
});
const mine = (gems: string[], passives: number[]): Mine => ({
  gems: new Map(gems.map((g) => [g, "Your skill"])),
  passives: new Map(passives.map((p) => [p, "On your tree"])),
});

describe("which patch", () => {
  it("counts hotfixes with their patch", () => {
    expect(patchOf("1.0.1.2.3\n")).toBe("1.0.1");
    expect(isVersion("1.0.1.2.3\n")).toBe(true);
    expect(isVersion("<html>")).toBe(false);
  });
  it("compares with the patch before, however many hotfixes came", () => {
    const old = d("1.0.0.5.3");
    let k = shift(null, d("1.0.1.1"), old);
    expect(k.before).toBe(old);
    k = shift(k, d("1.0.1.2"), old);
    expect(k.before).toBe(old);
    expect(k.now.version).toBe("1.0.1.2");
    k = shift(k, d("1.0.2.0"), null);
    expect(k.before!.version).toBe("1.0.1.2");
  });
  it("has nothing to compare when the app came after the patch", () => {
    expect(shift(null, d("1.0.1.9"), d("1.0.1.2")).before).toBeNull();
  });
});

describe("what changed", () => {
  it("puts the old and the new number side by side", () => {
    expect(
      diffLines(
        ["Costs 20 Mana", "Radius is 3 metres"],
        ["Costs 18 Mana", "Radius is 3 metres", "Impales on Hit"],
      ),
    ).toEqual([
      { was: "Costs 20 Mana", now: "Costs 18 Mana" },
      { was: null, now: "Impales on Hit" },
    ]);
    expect(diffLines(["Kills slowly"], ["Kills fast"])).toEqual([
      { was: "Kills slowly", now: "Kills fast" },
    ]);
    expect(diffLines(["A"], ["A"])).toEqual([]);
  });
  it("tells yours from the rest, and what went or came", () => {
    const now = d("1.0.1.0", {
      gems: { "New One": ["x"] },
      passives: { 1700: ["Cold Damage", { "cold_damage_+%": 12 }] },
    });
    const kept = { before: d("1.0.0.0"), now };
    const [gem, passive] = changesOf(kept, mine(["Cyclone"], []));
    expect(gem).toMatchObject({ name: "Cyclone", mine: true });
    expect(gem.lines[0].now).toContain("Gone");
    expect(passive).toMatchObject({ mine: false });
    expect(passive.lines).toEqual([
      { was: "cold damage: 10%", now: "cold damage: 12%" },
    ]);
    expect(newGems(kept)).toEqual(["New One"]);
  });
  it("reads the game's data", () => {
    const skill = {
      cast_time: 750,
      is_support: false,
      static: { cooldown: 4000 },
      per_level: { 1: { costs: { Mana: 17 } }, 20: { costs: { Mana: 116 } } },
      stat_sets: [
        {
          static: {
            stat_text: { a: "Builds [Glory]", b: "Hits 1 [Foe|Foes]" },
          },
          per_level: {
            1: { stat_text: { b: "Hits 1 [Foe|Foes]" } },
            20: {
              damage_multiplier: 125,
              stat_text: { b: "Hits 3 [Foe|Foes]" },
            },
          },
        },
      ],
    };
    const gem = (name: string, id: string, state = "released") => ({
      base_item: { display_name: name, release_state: state },
      grants_skills: [id],
    });
    const out = digest(
      "1.0.1.2.3",
      { E: skill },
      { a: gem("Eclipse", "E"), b: gem("Later", "E", "unreleased") },
      {
        passives: {
          x: { hash: 4, name: "Shock", stats: { s: 15 } },
          y: { hash: 5, name: "", stats: {} },
        },
      },
    );
    expect(Object.keys(out.gems)).toEqual(["Eclipse"]);
    expect(out.gems.Eclipse).toEqual([
      "Costs 116 Mana",
      "Cooldown 4 s",
      "Use time 0.75 s",
      "Attack damage 125% of base",
      "Builds Glory",
      "Hits 3 Foes",
    ]);
    expect(out.passives).toEqual({ 4: ["Shock", { s: 15 }] });
  });
});

describe("the patch notes", () => {
  const text = `Shadow Skills
- Eclipse now drains 7 Darkness per second, previously 8.
* Eclipsed foes are no longer shown in the wrong colour.
The Winter’s Bite unique dagger can now only Freeze each enemy once.
Added two new Essences to the endgame, found in maps.
Added two new Essences to the endgame, found in maps.
Fixed a bug where the menu opened twice on a controller.`;
  const notes = readNotes(text, [
    { group: "Skills", word: "Eclipse" },
    { group: "Gear", word: "Winter's Bite" },
    { group: "Gear", word: "Dagger" },
    { group: "Farm", word: "Essence" },
  ]);
  it("keeps the lines that name what you use, once each", () => {
    expect(notes.map((n) => n.group)).toEqual(["Skills", "Gear", "Farm"]);
    expect(notes[1].words).toEqual(["Winter's Bite", "Dagger"]);
  });
  it("takes any text and any name", () => {
    expect(readNotes("", [])).toEqual([]);
    expect(
      readNotes("What about (this) one [here] and there?", [
        { group: "x", word: "(this) one" },
      ]),
    ).toHaveLength(1);
  });
});

it("says which data is older than the patch", () => {
  const of = (...dates: string[]) =>
    agedOf({ name: "", use: "", dates }, "2026-12-23").state;
  expect(of("2026-12-29")).toBe("ok");
  expect(of("2026-12-29", "2026-12-20")).toBe("partly");
  expect(of("2026-12-20")).toBe("old");
});

describe("the line over the patch changes", () => {
  const p = {
    first: false,
    known: true,
    forYou: 0,
    others: 9,
    gems: 1,
    passives: 0,
  };
  it("reads right for one of anything", () => {
    expect(patchSummary(p)).toBe("Nothing you use changed: 1 gem looked at.");
    expect(patchSummary({ ...p, gems: 6, passives: 41 })).toBe(
      "Nothing you use changed: 6 gems and 41 passives looked at.",
    );
    expect(patchSummary({ ...p, forYou: 1 })).toBe("1 thing you use changed.");
    expect(patchSummary({ ...p, known: false, others: 1 })).toBe(
      "1 gem or passive changed.",
    );
    expect(patchSummary({ ...p, first: true })).toBe("This is the first look.");
  });
});
