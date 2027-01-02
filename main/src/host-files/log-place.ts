// Where the game's log can be: the two usual places, every Steam library, and
// the same folders on other drives.
import { promises as fs } from "fs";

const STEAM = "C:\\Program Files (x86)\\Steam";
const GAME = "Path of Exile 2\\logs\\Client.txt";

/** The libraries named in Steam's own libraryfolders.vdf */
export const steamLibraries = (vdf: string) =>
  [...vdf.matchAll(/"path"\s+"((?:[^"\\]|\\.)+)"/g)].map((m) =>
    m[1].replace(/\\\\/g, "\\"),
  );

export function windowsPlaces(vdf: string): string[] {
  const out = new Set<string>();
  for (const lib of [STEAM, ...steamLibraries(vdf)])
    out.add(`${lib.replace(/\\+$/, "")}\\steamapps\\common\\${GAME}`);
  for (const d of "CDEFGH") {
    for (const dir of [
      "Program Files (x86)\\",
      "Program Files\\",
      "Games\\",
      "",
    ])
      out.add(`${d}:\\${dir}Grinding Gear Games\\${GAME}`);
    for (const dir of ["SteamLibrary", "Steam", "Games\\SteamLibrary"])
      out.add(`${d}:\\${dir}\\steamapps\\common\\${GAME}`);
  }
  return [...out];
}

export async function windowsLogs(): Promise<string[]> {
  const vdf = await fs
    .readFile(`${STEAM}\\steamapps\\libraryfolders.vdf`, "utf8")
    .catch(() => "");
  return windowsPlaces(vdf);
}

/** With the game installed twice, the one played last. Undefined: none found. */
export async function newestFile(paths: string[]): Promise<string | undefined> {
  const seen = await Promise.all(
    paths.map(async (path) => {
      const at = await fs.stat(path).then(
        (s) => s.mtimeMs,
        () => 0,
      );
      return { path, at };
    }),
  );
  const best = seen.reduce((a, b) => (b.at > a.at ? b : a), {
    path: "",
    at: 0,
  });
  return best.path || undefined;
}

/** How much of what was read ends in whole lines. A full buffer without a line
 * end is taken as it is. */
export function wholeLines(buff: Buffer, read: number): number {
  const end = buff.subarray(0, read).lastIndexOf(10) + 1;
  return end || (read === buff.length ? read : 0);
}
