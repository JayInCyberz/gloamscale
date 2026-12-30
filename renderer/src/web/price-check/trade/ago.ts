const words = new Intl.RelativeTimeFormat("en", {
  style: "short",
  numeric: "always",
});
const UNITS = [
  ["year", 31536e6],
  ["month", 2592e6],
  ["day", 864e5],
  ["hour", 36e5],
  ["minute", 6e4],
  ["second", 1e3],
] as const;

/** "2 hr. ago", counted in the biggest unit that fits */
export function shortAgo(when: string, now = Date.now()): string {
  const ms = Date.parse(when) - now;
  if (Number.isNaN(ms)) return "";
  const [unit, size] =
    UNITS.find(([, u]) => Math.abs(ms) >= u) ?? UNITS.at(-1)!;
  return words.format(Math.trunc(ms / size), unit);
}
