import { expect, it } from "vitest";
import { zoneIn } from "@/web/gloam/zone";

it("knows where the corrupted maps lie in each league, and when to stop", () => {
  const now = Date.parse("2026-12-31");
  expect(zoneIn("Conquerors of Wraeclast", now)).toBe("-1, 10");
  expect(zoneIn("HC Conquerors of Wraeclast", now)).toBe("-14, 6");
  expect(zoneIn("SSF Conquerors of Wraeclast", now)).toBe("-16, 8");
  expect(zoneIn("HC SSF Conquerors of Wraeclast", now)).toBe("-1, 7");
  expect(zoneIn("Standard", now)).toBeNull();
  expect(
    zoneIn("Conquerors of Wraeclast", Date.parse("2027-02-01")),
  ).toBeNull();
});
