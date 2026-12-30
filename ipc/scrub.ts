// Takes private things out of a problem report. No imports, both sides use it.

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `names`: accounts, characters and the like that must not be in it */
export function scrub(text: string, names: string[] = []): string {
  let out = text
    .split("\n")
    // the key log holds what you typed, and a line of game chat has no place here
    .filter((l) => !/ debug \[| \[INFO Client \d+\] ?[#@&$%]/.test(` ${l}`))
    .join("\n");
  out = out
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "(email)")
    // links: only which site it was
    .replace(
      /\b(https?|wss?):\/\/([^/\s"'<>()]+)[^\s"'<>()]*/g,
      (all, p, host) =>
        /^(localhost|127\.0\.0\.1)/.test(host)
          ? all.replace(/[?#].*?(?=:\d|$)/, "")
          : `${p}://${host}`,
    )
    .replace(/file:\/{2,3}/g, "")
    // folders: only the file's name
    .replace(
      /(?:(?<![A-Za-z])[A-Za-z]:|\\\\[^\\/\n]+)[\\/](?:[^\\/\n"'<>|:*?]+[\\/])*/g,
      "",
    )
    .replace(
      /(?<![\w./])\/(?:home|Users|root|tmp|mnt|media|opt|var|run|usr)\/(?:[^/\n:"'<>]+\/)*/g,
      "",
    )
    .replace(/(?<!\w)@[^\s:,]+/g, "(player)")
    .replace(/[\p{L}\p{N}_-]+#\d{3,5}\b/gu, "(account)")
    .replace(/[^\n":,]*\(PL\d+\)/g, " a private league")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, (ip) =>
      ip.startsWith("127.") ? ip : "(address)",
    );
  const secret = [...new Set(names.map((n) => n.trim()))]
    .filter((n) => n.length >= 3)
    .sort((a, b) => b.length - a.length);
  for (const n of secret) {
    out = out.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped(n)}(?![\\p{L}\\p{N}])`, "giu"),
      "(name)",
    );
  }
  return out;
}
