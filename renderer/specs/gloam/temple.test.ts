import { expect, it } from "vitest";
import { placings, ROOMS, templePays } from "@/web/gloam/temple";

it("only names rooms it knows", () => {
  const ids = ROOMS.map((r) => r.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const r of ROOMS)
    for (const id of r.from) expect(ids, r.name).toContain(id);
});
it("says what goes beside what, the best connected room first", () => {
  const got = placings(["garrison", "smithy", "golem", "armoury"]);
  expect(got.slice(0, 2).map((p) => p.room.id)).toEqual(["smithy", "armoury"]);
  const smithy = got.find((p) => p.room.id === "smithy")!;
  expect(smithy).toMatchObject({
    beside: ["Golem Works"],
    raises: ["Armoury"],
    wants: [],
    power: 1,
    lacksPower: true,
  });
  const garrison = got.find((p) => p.room.id === "garrison")!;
  expect(garrison.beside).toEqual(["Armoury"]);
  expect(garrison.wants).toEqual(["Commander"]);
});
it("leaves out what it doesn't know and needs no prices", () => {
  expect(placings(["gone"])).toEqual([]);
  expect(templePays(() => null).every((g) => g.ex === null)).toBe(true);
  const dear = templePays((n) => (n === "Architect's Orb" ? 9 : 1))[0];
  expect(dear.name).toBe("Architect's Orb");
});
