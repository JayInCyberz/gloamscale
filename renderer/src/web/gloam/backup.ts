// Everything the app keeps for you, in one file. No Vue here, so reading a
// file somebody made can be tested alone.
import type { Config } from "../Config";
import type { Past } from "./history";
import type { Sale } from "./sales";

const KIND = "gloamscale-backup";
export interface Backup {
  kind: typeof KIND;
  format: 1;
  app: string;
  at: number;
  config: Config;
  sales: Sale[];
  history: Past[];
}
export const makeBackup = (parts: Omit<Backup, "kind" | "format">): string =>
  JSON.stringify({ kind: KIND, format: 1, ...parts });

/** An address that would run something when it is opened */
const RUNS = /^[\s\u0000-\u001f]*(javascript|data|vbscript|file|blob):/i;
function safe(x: unknown, depth = 0): unknown {
  if (depth > 40) throw new Error("too deep");
  if (typeof x === "string") return RUNS.test(x) ? "" : x;
  if (Array.isArray(x)) return x.map((y) => safe(y, depth + 1));
  if (!isThing(x)) return x;
  return Object.fromEntries(
    Object.entries(x)
      .filter(([k]) => k !== "__proto__")
      .map(([k, v]) => [k, safe(v, depth + 1)]),
  );
}
const isThing = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x != null && !Array.isArray(x);
const num = (x: unknown): x is number => Number.isFinite(x);

const isSale = (s: unknown): s is Sale =>
  isThing(s) &&
  typeof s.key === "string" &&
  typeof s.name === "string" &&
  typeof s.currency === "string" &&
  [s.amount, s.ex, s.at, s.pricedAt].every(num) &&
  (s.soldAt == null || num(s.soldAt));
const isPast = (p: unknown): p is Past =>
  isThing(p) && typeof p.key === "string" && num(p.ex) && num(p.at);

/** `newest`: the version of the settings this app writes itself */
export function readBackup(
  text: string,
  newest: number,
): { backup: Backup } | { error: string } {
  const no = (error: string) => ({ error });
  let raw: unknown;
  try {
    raw = safe(JSON.parse(text));
  } catch {
    return no("This is not a Gloamscale backup.");
  }
  if (!isThing(raw) || raw.kind !== KIND)
    return no("This is not a Gloamscale backup.");
  const { config, sales, history } = raw;
  if (
    !isThing(config) ||
    !num(config.configVersion) ||
    !Array.isArray(config.widgets) ||
    !isThing(config.gloam)
  )
    return no("The file is damaged. Nothing was changed.");
  if (raw.format !== 1 || config.configVersion > newest)
    return no(
      "A newer version of this app made the file. Update the app first, then try again.",
    );
  return {
    backup: {
      kind: KIND,
      format: 1,
      app: String(raw.app ?? ""),
      at: num(raw.at) ? raw.at : 0,
      config: config as unknown as Config,
      sales: Array.isArray(sales) ? sales.filter(isSale) : [],
      history: Array.isArray(history) ? history.filter(isPast) : [],
    },
  };
}

/** What belongs to this PC stays as it is here */
export function onThisPc(from: Config, here: Config): Config {
  return {
    ...from,
    clientLog: here.clientLog,
    // what is open over the game now stays open
    widgets: from.widgets.map((w) => ({
      ...w,
      wmWants:
        here.widgets.find((x) => x.wmId === w.wmId && x.wmType === w.wmType)
          ?.wmWants ?? w.wmWants,
    })),
    gloam: {
      ...from.gloam,
      loot: { ...from.gloam.loot, folder: here.gloam.loot.folder },
      chars: from.gloam.chars?.map((c) =>
        c.data?.loot
          ? {
              ...c,
              data: {
                ...c.data,
                loot: { ...c.data.loot, folder: here.gloam.loot.folder },
              },
            }
          : c,
      ),
      tab: here.gloam.tab,
    },
  };
}

export function inside(b: Pick<Backup, "config" | "sales">): string {
  const { gloam } = b.config;
  const sold = b.sales.filter((s) => s.soldAt).length;
  const s = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  return [
    s(gloam.chars?.length ?? 1, "character"),
    s(b.sales.length - sold, "listing"),
    s(sold, "sale"),
    s(gloam.ledger?.stash?.tabs?.length ?? 0, "stash tab"),
  ].join(", ");
}
