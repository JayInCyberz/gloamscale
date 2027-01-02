// What came with the versions of this app since you last looked, out of the notes
// each release carries (NOTES.md in the repository).

export interface AppVersion {
  version: string;
  title: string;
  lines: string[];
}
const HEAD = /^\*\*(\d+\.\d+): (.+)\*\*$/;

export function readVersions(notes: string): AppVersion[] {
  const out: AppVersion[] = [];
  for (const line of notes.split(/\r?\n/)) {
    const head = HEAD.exec(line);
    if (head) out.push({ version: head[1], title: head[2], lines: [] });
    else if (line.startsWith("- ") && out.length)
      out[out.length - 1].lines.push(line.slice(2).replace(/`/g, ""));
  }
  return out;
}

/** "**Fix:** it works" in parts, the strong ones marked */
export const inParts = (line: string) =>
  line
    .split("**")
    .map((text, i) => ({ text, strong: i % 2 === 1 }))
    .filter((p) => p.text);

const number = (v: string) => {
  const [a = 0, b = 0] = v.split(".").map(Number);
  return a * 1e4 + b;
};
export const short = (version: string) =>
  version.split(".").slice(0, 2).join(".");

/** The last version that went out before the app kept what you have seen */
const BEFORE = "1.343";

/** Those newer than what you have seen; "" when you come from one that didn't keep it */
export const newSince = (all: AppVersion[], seen: string, now: string) =>
  all.filter(
    (v) =>
      number(v.version) > number(seen || BEFORE) &&
      number(v.version) <= number(now),
  );

export const loadVersions = async () =>
  readVersions((await import("../../../../NOTES.md?raw")).default);
