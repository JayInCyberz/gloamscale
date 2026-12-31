import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

/** The last area the game loaded, so that a browser page knows where you are
 * before you walk through the next door */
export function lastZone(text: string): string | null {
  return (
    text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) =>
        /^\d{4}\/.*\] Generating level \d+ area "[^"]+" with seed \d+$/.test(
          line,
        ),
      )
      .at(-1) ?? null
  );
}

/** The lines your map times need: areas, deaths and when you were away. The game
 * writes the date first, so older lines are passed over quickly.
 * `since`: "2026/12/11" */
export async function mapLines(file: string, since: string): Promise<string[]> {
  const out: string[] = [];
  const lines = createInterface({
    input: createReadStream(file, "utf8"),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (line < since || !WANTED.test(line)) continue;
    out.push(line);
  }
  return out;
}
/** right after the bracket, so nobody can write one in chat */
const WANTED =
  /^\d{4}\/[^[\]]*\[[^\]]*\] (Generating level \d+ area "|: \S+ has been slain\.|: AFK mode is now )/;
