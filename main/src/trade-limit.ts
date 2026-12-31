// What the trade site says about its limits. Every request of the app passes
// through here, whichever page sent it, so all pages can keep one count.
import type { Health } from "../../ipc/health";
import type { TradeKind, TradeNews } from "../../ipc/types";

const KINDS: Record<string, TradeKind> = {
  search: "SEARCH",
  fetch: "FETCH",
  exchange: "EXCHANGE",
};
/** the kind of trade request behind an address without its host */
export const kindOf = (path: string): TradeKind | undefined =>
  KINDS[/^\/api\/trade2\/(search|fetch|exchange)\//.exec(path)?.[1] ?? ""];

export class TradeLimit {
  readonly last: Partial<Record<TradeKind, TradeNews>> = {};
  health: Health["trade"] = null;
  private searches: number[] = [];
  private breaks = 0;

  constructor(private readonly started = Date.now()) {}

  sent(kind: TradeKind, now = Date.now()) {
    if (kind === "SEARCH") this.searches.push(now);
  }

  heard(
    kind: TradeKind,
    status: number,
    all: Record<string, string | string[] | undefined>,
    now = Date.now(),
  ): TradeNews {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(all)) {
      if (/^x-rate-limit-/i.test(name) && value != null)
        headers[name.toLowerCase()] = String(value);
    }
    const wait = status === 429 ? Number(all["retry-after"]) || 60 : 0;
    if (wait) this.breaks += 1;
    const news = { kind, headers, wait, at: now };
    // an answer without limits says nothing about them
    if (wait || headers["x-rate-limit-rules"]) this.last[kind] = news;
    if (kind === "SEARCH") this.note(headers, now);
    return news;
  }

  private note(headers: Record<string, string>, now: number) {
    const rows = (headers["x-rate-limit-rules"] ?? "")
      .split(",")
      .flatMap((name) => {
        const rule = `x-rate-limit-${name.trim().toLowerCase()}`;
        const used = (headers[`${rule}-state`] ?? "").split(",");
        return (headers[rule] ?? "").split(",").map((limit, i) => {
          const [of, window] = limit.split(":").map(Number);
          return { of, window, used: Number(used[i]?.split(":")[0]) };
        });
      })
      .filter((r) => r.of && r.window && Number.isFinite(r.used))
      .sort((a, b) => b.window - a.window || b.used - a.used);
    if (!rows.length) return;
    const { of, window, used } = rows[0];
    const from = now - window * 1000;
    this.searches = this.searches.filter((t) => t >= from);
    this.health = {
      at: now,
      used,
      of,
      window,
      others:
        this.started > from ? null : Math.max(0, used - this.searches.length),
      breaks: this.breaks,
    };
  }
}
