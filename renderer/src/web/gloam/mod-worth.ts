// What each mod of a piece is worth to you: the piece is put on with it and without
// it, on your whole build, so a mod that only changes the piece itself counts too.
import type { GloamConfig } from "./config";
import { triedOn } from "./full-damage";
import { both, type Gain, signed, takesRunes } from "./gains";
import { SEEN } from "./line-gains";
import type { Rating } from "./sheet";
import { without } from "./sure";

/** as the game copies it, without the range of a roll, tags and reminders */
const plain = (line: string) =>
  line
    .replace(/(\d)\(-?[\d.]+--?[\d.]+\)/g, "$1")
    .replace(/ \([a-z]+\)$| — Unscalable Value$/g, "")
    .trim();

export interface ModWorth {
  /** its lines, the way the page writes them */
  lines: string[];
  gain: Gain;
}

/** undefined while it is worked out; null when your build can't be tried */
export function modWorth(
  cfg: GloamConfig,
  on: { slot: string; text: string },
): ModWorth[] | null | undefined {
  if (!cfg.character?.code) return null;
  const runes = takesRunes(on.text);
  const tried = (text: string) => {
    const what = [{ slot: on.slot, text, runes }];
    return [triedOn(cfg, what), triedOn(cfg, what, "guard")];
  };
  const [d0, s0] = tried(on.text);
  const all = without(on.text, /^\{ /).map((w) => ({
    lines: w.mod.split(", ").map(plain),
    is: tried(w.text),
  }));
  if ([d0, s0, ...all.flatMap((m) => m.is)].includes(undefined))
    return undefined;
  if (d0 == null || s0 == null) return null;
  return all.flatMap(({ lines, is: [d, s] }) =>
    d == null || s == null || d <= -1 || s <= -1
      ? []
      : [
          {
            lines,
            gain: {
              damage: (1 + d0) / (1 + d) - 1,
              survival: (1 + s0) / (1 + s) - 1,
              whole: true,
            },
          },
        ],
  );
}

/** what is enough to call a mod good, and average, next to the numbers */
const GOOD = 0.03;
const FAIR = 0.008;
/** For one line of the page: a few words in numbers, or null when it changes
 * neither your damage nor how long you live */
export function sayWorth(
  worth: ModWorth[],
  line: string,
): { words: string; rating: Rating; first: boolean } | null {
  const m = worth.find((w) => w.lines.includes(plain(line)));
  if (!m) return null;
  const words = [
    [m.gain.damage ?? 0, "damage"] as const,
    [m.gain.survival ?? 0, "survival"] as const,
  ]
    .filter(([n]) => Math.abs(n) >= SEEN)
    .map(([n, what]) => `${signed(n)} ${what}`)
    .join(", ");
  if (!words) return null;
  const sum = both(m.gain);
  return {
    words,
    rating: sum >= GOOD ? "good" : sum >= FAIR ? "average" : "bad",
    // the lines of one mod come together, so its number stands once
    first: m.lines[0] === plain(line),
  };
}
