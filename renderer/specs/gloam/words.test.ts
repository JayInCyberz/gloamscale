import { describe, expect, it } from "vitest";
import { aOrAn } from "@/web/gloam/words";

describe("a or an", () => {
  it("goes by the sound, not the letter", () => {
    expect(aOrAn("Warrior")).toBe("a Warrior");
    expect(aOrAn("Invoker")).toBe("an Invoker");
    expect(aOrAn("Acolyte of Chayula")).toBe("an Acolyte of Chayula");
    expect(aOrAn("Amethyst Charm")).toBe("an Amethyst Charm");
    expect(aOrAn("Artificer's Orb")).toBe("an Artificer's Orb");
    expect(aOrAn("one hand mace")).toBe("a one hand mace");
    expect(aOrAn("unique item")).toBe("a unique item");
    expect(aOrAn("hour")).toBe("an hour");
  });
  it("leaves out what comes in pairs", () => {
    expect(aOrAn("Sekhema Sandals")).toBe("Sekhema Sandals");
    expect(aOrAn("Iron Cuirass")).toBe("an Iron Cuirass");
    expect(aOrAn("Crystal Focus")).toBe("a Crystal Focus");
  });
  it("reads numbers as they are said", () => {
    expect(aOrAn("8 s")).toBe("an 8 s");
    expect(aOrAn("11 s")).toBe("an 11 s");
    expect(aOrAn("18 s")).toBe("an 18 s");
    expect(aOrAn("80 s")).toBe("an 80 s");
    expect(aOrAn("12 s")).toBe("a 12 s");
    expect(aOrAn("1:30 min")).toBe("a 1:30 min");
    expect(aOrAn("110 s")).toBe("a 110 s");
  });
});
