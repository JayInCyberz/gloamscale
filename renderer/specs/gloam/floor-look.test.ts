import { readFileSync } from "fs";
import { expect, it } from "vitest";
import * as look from "@/web/gloam/look";

const rgb = (c: string) => c.split(" ").map(Number);
function light(c: number[]) {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** over dark and over bright ground, since a label lets some of it through */
const worst = (text: string, back: string) =>
  Math.min(
    ...[10, 110].map((ground) => {
      const [r, g, b, a = 255] = rgb(back);
      const seen = [r, g, b].map((x) => (x * a + ground * (255 - a)) / 255);
      const [hi, lo] = [light(rgb(text).slice(0, 3)), light(seen)].sort(
        (x, y) => y - x,
      );
      return (hi + 0.05) / (lo + 0.05);
    }),
  );

it("keeps every label easy to read on any ground", () => {
  const { STEPS, QUIET, FAINT, YOURS, MAYBE, TABLET, GEM, CHEAP_UNIQUE } = look;
  for (const l of [...STEPS, QUIET, YOURS, MAYBE, TABLET, GEM]) {
    expect(worst(l.text, l.back)).toBeGreaterThan(4.5);
  }
  for (const l of [FAINT, CHEAP_UNIQUE]) {
    expect(worst(l.text, l.back)).toBeGreaterThan(3);
  }
  for (const f of ["0-SOFT", "3-STRICT"]) {
    const text = look.repaint(
      readFileSync(`public/data/gloam/filter/${f}.filter`, "utf8"),
    );
    // NeverSink's loudest colors are gone
    expect(text).not.toMatch(
      /^Show.*\$type->currency.*\n(\t.*\n)*\tSetTextColor 255 0 0/m,
    );
    for (const b of text.split(/\n\s*\n/)) {
      const [t, k] = ["Text", "Background"].map((w) =>
        new RegExp(`^\\s+Set${w}Color (.+)$`, "m").exec(b)?.[1].trim(),
      );
      if (b.startsWith("Show") && t && k) {
        if (worst(t, k) < 2.9) throw new Error(b.slice(0, 200));
      }
    }
  }
});
