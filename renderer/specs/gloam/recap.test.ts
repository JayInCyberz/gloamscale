import { describe, expect, it } from "vitest";
import { emptySession, Session, sum } from "@/web/gloam/ledger";
import {
  barOf,
  facts,
  inWords,
  keepRecap,
  recapOf,
  sayTime,
  sayXp,
  xpOf,
} from "@/web/gloam/recap";

const H = 36e5;
const who = {
  charId: "c1",
  level: 75,
  name: "Me",
  className: "Assassin",
  league: "L",
};
const row = (name: string, ex: number | null, count = 1) => ({
  key: name,
  name,
  count,
  ex,
  at: 0,
});
const session = (more: Partial<Session> = {}): Session => ({
  ...emptySession(),
  ran: 2 * H,
  maps: 10,
  way: 1,
  loot: [
    row("Ring", 40),
    row("Vaal Orb", 5, 4),
    row("Junk", null),
    row("Rune", 1),
    row("Belt", 9),
  ],
  began: { charId: "c1", level: 74 },
  ...more,
});
const make = (s: Session, w = who) =>
  recapOf(
    s,
    sum(s.loot, () => null),
    w,
    9,
  );
const say = (n: number) => `${n} ex`;

describe("recap of a session", () => {
  it("adds up and keeps the three best by what the stack is worth", () => {
    const r = make(session({ deaths: 2 }))!;
    expect(r).toMatchObject({ loot: 70, cost: 10, net: 60, deaths: 2 });
    expect(r.items).toBe(8);
    expect(r.best.map((b) => [b.name, b.ex])).toEqual([
      ["Ring", 40],
      ["Vaal Orb", 20],
      ["Belt", 9],
    ]);
    expect(facts(r, say)).toEqual([
      ["Time", "2 h"],
      ["An hour", "30 ex"],
      ["Maps", "10"],
      ["A map", "6 ex"],
      ["Deaths", "2"],
    ]);
    expect(inWords(r, say)).toContain("Vaal Orb ×4 (20 ex)");
  });
  it("is nothing for one opened and closed again", () => {
    expect(make(session({ ran: 3e4 }))).toBeNull();
    expect(make(session({ loot: [], maps: 0 }))).toBeNull();
  });
  it("doesn't claim zero deaths when it can't know", () => {
    expect(make(session(), { ...who, name: "" })!.deaths).toBeNull();
  });
  it("works on a session from before it had these fields", () => {
    const { deaths: _d, began: _b, bar: _r, ...old } = session();
    expect(make(old)).toMatchObject({ xp: null, deaths: 0 });
  });
  it("keeps the newest thirty", () => {
    const r = make(session())!;
    let list = keepRecap([], r);
    for (let i = 0; i < 40; i++) list = keepRecap(list, { ...r, id: `${i}` });
    expect(list).toHaveLength(30);
    expect(list[0].id).toBe("39");
  });
});

describe("XP", () => {
  it("counts parts of a level when both bars are there", () => {
    const xp = xpOf(session({ bar: { from: 80, to: 30 } }), who)!;
    expect(xp.to - xp.from).toBeCloseTo(0.5);
    expect(sayXp(xp)).toBe("+0.5 of a level");
    expect(barOf(xp)).toMatchObject({ low: 74, high: 76 });
  });
  it("shows whole levels without them, or with an emptied field", () => {
    expect(xpOf(session(), who)).toEqual({ from: 74, to: 75, exact: false });
    const bar = { from: 80, to: "" as unknown as number };
    expect(xpOf(session({ bar }), who)!.exact).toBe(false);
    expect(barOf({ from: 74, to: 75, exact: false })).toEqual({
      low: 74,
      high: 75,
      from: 0,
      to: 1,
    });
  });
  it("says nothing for another character, no gain, or a bar that went back", () => {
    expect(xpOf(session(), { ...who, charId: "c2" })).toBeNull();
    expect(xpOf(session(), { ...who, level: 74 })).toBeNull();
    const back = session({ bar: { from: 50, to: 40 } });
    expect(xpOf(back, { ...who, level: 74 })).toBeNull();
  });
});

it("says time the short way", () => {
  expect([40 * 6e4, H, 100 * 6e4, 59.7 * 6e4].map(sayTime)).toEqual([
    "40 min",
    "1 h",
    "1 h 40 min",
    "1 h",
  ]);
});
