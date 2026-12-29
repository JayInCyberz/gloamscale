import { describe, expect, it } from "vitest";
import {
  BOSS_SOURCES,
  BOSSES,
  bossesStale,
  gaps,
  LAUNCH,
  sourcesOf,
} from "@/web/gloam/bosses";

const boss = (id: string) => BOSSES.find((b) => b.id === id)!;

describe("boss cheat sheets", () => {
  it("lists an attack only with two guides, one of them since 1.0", () => {
    for (const b of BOSSES)
      for (const a of b.attacks) {
        const where = `${b.id}: ${a.name}`;
        const sites = new Set(
          a.by.map((id) => new URL(BOSS_SOURCES[id].url).hostname),
        );
        expect(sites.size, where).toBeGreaterThan(1);
        expect(
          a.by.some((id) => BOSS_SOURCES[id].date >= LAUNCH),
          where,
        ).toBe(true);
      }
  });
  it("names no damage type on an attack that the boss does not have", () => {
    for (const b of BOSSES)
      for (const a of b.attacks)
        for (const t of a.types ?? [])
          expect(b.types, `${b.id}: ${a.name}`).toContain(t);
  });
  it("has a dated https link for every source, and uses each one", () => {
    const used = new Set(BOSSES.flatMap((b) => b.attacks.flatMap((a) => a.by)));
    for (const [id, s] of Object.entries(BOSS_SOURCES)) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.date).toMatch(/^202\d-\d\d-\d\d$/);
      expect(used.has(id as keyof typeof BOSS_SOURCES), id).toBe(true);
    }
    expect(new Set(BOSSES.map((b) => b.id)).size).toBe(BOSSES.length);
    const dates = sourcesOf(boss("doryani")).map((s) => s.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
  it("points at your own weak resistances, biggest gap first", () => {
    const res = { cold: 2, chaos: -15, lightning: 75, fire: 75 };
    expect(gaps(boss("ash"), res)).toEqual([
      { el: "cold", have: 2, want: 75 },
      { el: "chaos", have: -15, want: 30 },
    ]);
    expect(gaps(boss("sevira"), res)).toEqual([]);
    expect(
      gaps(boss("ash"), { cold: null, chaos: null, lightning: null, fire: 75 }),
    ).toEqual([]);
  });
  it("says when the sheets are old", () => {
    expect(bossesStale(Date.parse("2027-01-10"))).toBe(false);
    expect(bossesStale(Date.parse("2027-01-25"))).toBe(true);
  });
});
