import { describe, expect, it } from "vitest";
import { atOnce, bitByBit } from "@/web/gloam/in-steps";

function* count(to: number, seen: number[] = []) {
  for (let i = 1; i <= to; i++) {
    const until = performance.now() + 2;
    while (performance.now() < until);
    seen.push(i);
    yield;
  }
  return seen.length;
}
describe("work in steps", () => {
  it("gives the same answer at once and bit by bit", async () => {
    expect(atOnce(count(5))).toBe(5);
    expect(await bitByBit(count(20))).toBe(20);
  });
  it("lets others work in between, and stops when asked", async () => {
    const seen: number[] = [];
    let stop = false;
    setTimeout(() => (stop = true), 1);
    expect(await bitByBit(count(500, seen), () => stop)).toBeNull();
    expect(seen.length).toBeLessThan(500);
  });
});
