import { shallowReactive, shallowRef } from "vue";
import type { TradeKind, TradeNews } from "@ipc/types";
import { MainProcess } from "@/web/background/IPC";
import type { ItemFilters, StatFilter } from "../filters/interfaces";
import { AppConfig } from "@/web/Config";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { RateLimiter } from "./RateLimiter";
import { ParsedItem, ItemCategory } from "@/parser";
export { poeWebApi as getTradeEndpoint } from "@/web/Config";

export interface Account {
  name: string;
  lastCharacterName: string;
  online?: {
    status?: "afk";
  };
}

const CURRENCY_CONVERSION: [string, string][] = [
  ["greater-orb-of-transmutation", "G. transmute"],
  ["perfect-orb-of-transmutation", "P. transmute"],
  ["greater-orb-of-augmentation", "G. aug"],
  ["perfect-orb-of-augmentation", "P. aug"],
  ["greater-chaos-orb", "G. chaos"],
  ["perfect-chaos-orb", "P. chaos"],
  ["greater-regal-orb", "G. regal"],
  ["perfect-regal-orb", "P. regal"],
  ["greater-exalted-orb", "G. exalted"],
  ["perfect-exalted-orb", "P. exalted"],
];

export const CONVERT_CURRENCY: Record<string, string> =
  Object.fromEntries(CURRENCY_CONVERSION);

export const CONVERT_CURRENCY_REV: Record<string, string> = Object.fromEntries(
  CURRENCY_CONVERSION.map(([key, value]) => [value, key]),
);

export type TradeResponse<T> =
  | (T & { error?: null })
  | {
      error: {
        code: number;
        message: string;
      };
    };

export function apiToSatisfySearch(
  item: ParsedItem,
  stats: StatFilter[],
  filters: ItemFilters,
): "trade" | "bulk" {
  if (stats.some((s) => !s.disabled)) {
    return "trade";
  }

  if (filters.stackSize) {
    if (
      item.category === ItemCategory.DivinationCard ||
      item.category === ItemCategory.Map
    ) {
      return filters.stackSize.disabled ? "trade" : "bulk";
    }
  }

  return tradeTag(item) != null ? "bulk" : "trade";
}

export function tradeTag(item: ParsedItem): string | undefined {
  return item.info.tradeTag;
}

export const RATE_LIMIT_RULES = {
  SEARCH: shallowReactive(new Set([new RateLimiter(1, 5)])),
  EXCHANGE: shallowReactive(new Set([new RateLimiter(1, 5)])),
  FETCH: shallowReactive(new Set([new RateLimiter(1, 5)])),
  // WHISPER: shallowReactive(new Set([new RateLimiter(1, 5)])),
  // HISTORY: shallowReactive(new Set([new RateLimiter(1, 5)])),
};

/**
 * The game's own market and the trade website most likely draw on the same
 * allowance, so the app stops before the edge. The short windows only keep a
 * search free, the long ones are what locks you out for minutes.
 */
const LONG = 30;
RateLimiter.leave = (max, window) => {
  const share = AppConfig()?.gloam?.leaveRoom ?? 0;
  if (!share || max < 3) return 0;
  return window < LONG ? (max >= 5 ? 1 : 0) : Math.round(max * share);
};

/** What the long limits still allow the app, once the site has said */
export function searchesLeft(rules: Iterable<RateLimiter>) {
  let least: { left: number; of: number; kept: number } | null = null;
  for (const l of rules) {
    if (l.window < LONG || (least && l.available >= least.left)) continue;
    least = { left: l.available, of: l.usable, kept: l.max - l.usable };
  }
  return least;
}

/** Another page of the app asked the site, so this one counts it too */
export function hearNews(news: TradeNews) {
  const age = Math.max(0, Date.now() - news.at);
  adjustRateLimits(RATE_LIMIT_RULES[news.kind], new Headers(news.headers), age);
  if (news.wait) takeBreak(news.at + news.wait * 1000);
}
MainProcess.onEvent("MAIN->CLIENT::trade-news", hearNews);

let caught: Promise<void> | undefined;
/** What was asked before this page was opened */
export const catchUp = () =>
  (caught ??= (async () => {
    try {
      const res = await fetch("/proxy-limits", {
        signal: AbortSignal.timeout(1000),
      });
      const all = (await res.json()) as Partial<Record<TradeKind, TradeNews>>;
      Object.values(all).forEach(hearNews);
    } catch {}
  })());

export function adjustRateLimits(
  clientLimits: Set<RateLimiter>,
  headers: Headers,
  ageMs = 0,
): void {
  if (!headers.has("x-rate-limit-rules")) return;

  const rules = headers.get("x-rate-limit-rules")!.split(",");

  _adjustRateLimits(
    clientLimits,
    rules.map((rule) => headers.get(`x-rate-limit-${rule}`)!).join(","),
    rules.map((rule) => headers.get(`x-rate-limit-${rule}-state`)!).join(","),
    ageMs,
  );
}

function _adjustRateLimits(
  clientLimits: Set<RateLimiter>,
  limitStr: string,
  stateStr: string,
  ageMs: number,
): void {
  /* eslint-disable @typescript-eslint/no-unused-expressions */
  const DEBUG = false;
  const DESYNC_FIX =
    AppConfig<PriceCheckWidget>("price-check")!.apiLatencySeconds;

  const states = stateStr.split(",").map((rule) => rule.split(":").map(Number));
  const limitRule: Array<{ max: number; window: number; state: number }> = [];
  for (const [idx, rule] of limitStr.split(",").entries()) {
    const [max, seconds] = rule.split(":").map(Number);
    const window = seconds + DESYNC_FIX;
    const [state = 0, , penalty = 0] = states[idx] ?? [];
    // locked out already, whoever used it up
    if (penalty > 0) takeBreak(Date.now() - ageMs + penalty * 1000);
    // the address and the account can have the same limit: the fuller one counts
    const same = limitRule.find((r) => r.max === max && r.window === window);
    if (same) same.state = Math.max(same.state, state);
    else limitRule.push({ max, window, state });
  }

  // destroy
  for (const limit of clientLimits) {
    const isActive = limitRule.some((serverLimit) =>
      limit.isEqualLimit(serverLimit),
    );
    if (!isActive) {
      clientLimits.delete(limit);
      limit.destroy();
      DEBUG && console.log("Destroy", limit.toString());
    }
  }

  // compare client<>server state
  for (const limit of clientLimits) {
    const serverLimit = limitRule.find((serverLimit) =>
      limit.isEqualLimit(serverLimit),
    )!;
    const delta = serverLimit.state - limit.stack.length;

    if (delta === 0) {
      DEBUG && console.log("Limits are in sync");
    } else if (delta > 0) {
      DEBUG &&
        console.error(
          `Rate limit state on Server is greater by ${Math.abs(delta)}. Bursting to prevent rate limiting.`,
        );
      limit.fill(Math.min(delta, limit.max - limit.stack.length), ageMs);
    } else if (delta < 0) {
      DEBUG &&
        console.warn(
          `Rate limit state on Client is greater by ${Math.abs(delta)}`,
        );
    }
  }

  // add new
  serverLimits: for (const serverLimit of limitRule) {
    for (const limit of clientLimits) {
      if (limit.isEqualLimit(serverLimit)) continue serverLimits;
    }

    const rl = new RateLimiter(serverLimit.max, serverLimit.window);
    clientLimits.add(rl);
    DEBUG && console.log("Add", rl.toString());

    rl.fill(serverLimit.state, ageMs);
  }
}

/** The site itself said stop. Asking again before then makes the break longer. */
export const breakUntil = shallowRef(0);
function takeBreak(until: number) {
  breakUntil.value = Math.max(breakUntil.value, until);
}

/** No search now. `ours`: the app holds back by itself, the site didn't ask. */
export class Pause extends Error {
  constructor(
    public ms: number,
    public ours: boolean,
  ) {
    super(`Retry after ${Math.ceil(ms / 1000)} seconds`);
  }
}
/** "42 s" or "1:41 min" */
export function sayWait(ms: number) {
  const s = Math.max(1, Math.ceil(ms / 1000));
  return s <= 90
    ? `${s} s`
    : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`;
}
export function heedBreak(response: Response) {
  if (response.status !== 429) return;
  const wait = Number(response.headers.get("retry-after")) || 60;
  takeBreak(Date.now() + wait * 1000);
  throw new Pause(wait * 1000, false);
}

export const TOO_COMPLEX = /too complex/i;

/** The trade site turned something down, in its own words or with a bare number */
export class SiteError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** The rest of a search must keep to a break as well */
export function duringBreak() {
  const left = breakUntil.value - Date.now();
  if (left > 0) throw new Pause(left, false);
}

/** Not every answer is data: a check for bots or a repair notice is a page. */
export async function readAnswer<T>(response: Response): Promise<T> {
  // the app's own word for a site that kept silent
  if (response.headers.get("x-gloamscale") === "no-answer") {
    throw new Error("No answer");
  }
  let data: TradeResponse<T>;
  try {
    data = JSON.parse(await response.text());
  } catch {
    throw new SiteError(`HTTP ${response.status}`, response.status);
  }
  if (data?.error) throw new SiteError(data.error.message, response.status);
  if (!response.ok || !data) {
    throw new SiteError(`HTTP ${response.status}`, response.status);
  }
  return data as T;
}

/** What went wrong with a search, in words that say what to do about it */
export function whyFailed(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (err instanceof Pause) {
    return err.ours
      ? `No search free for ${sayWait(err.ms)}.`
      : `The trade site wants a ${sayWait(err.ms)} break.`;
  }
  if (TOO_COMPLEX.test(text)) {
    return "The trade site refused this search as too complex, even after it was cut down.";
  }
  if (text === "No answer") {
    return "The trade site took too long. Press again in a moment.";
  }
  if (err instanceof SiteError) {
    if (/^HTTP 5/.test(text)) {
      return `The trade site is having trouble (${text}). Try again in a few minutes.`;
    }
    if (/^HTTP/.test(text)) {
      return `The trade site sent back a page instead of listings (${text}). Try again in a few minutes.`;
    }
    return `The trade site refused this search: ${text.split("\n")[0]}`;
  }
  if (/fetch|network/i.test(text)) {
    return "The trade site could not be reached. Check your connection.";
  }
  return `The app stumbled over this item: ${text}`;
}

export function preventQueueCreation(
  targets: Array<{ count: number; limiters: Iterable<RateLimiter> }>,
) {
  const site = breakUntil.value - Date.now();
  const own = Math.max(
    0,
    ...targets.map((target) => {
      const estimated = RateLimiter.estimateTime(target.count, target.limiters);
      const estimatedCleanState = RateLimiter.estimateTime(
        target.count,
        target.limiters,
        true,
      );

      // ignore if impossible to run without queue
      return estimated === estimatedCleanState ? 0 : estimated;
    }),
  );

  const wait = Math.max(site, own);
  if (wait >= 1500) throw new Pause(wait, own > site);
}
// Disable since this is export for tests
// eslint-disable-next-line @typescript-eslint/naming-convention
export const __testExports = {
  CURRENCY_CONVERSION,
};
