// The check-up: what each part should do, whether it did, and the report about
// it. No Vue here, so it can be tested alone.
import type { Health, Look } from "@ipc/health";
import { scrub } from "@ipc/scrub";
import type { UpdateInfo } from "@ipc/types";
import type { GearSeen, SeenKind } from "./gear-read";
import { DOWN } from "./rates";

export type State = "ok" | "bad" | "wait" | "off";
export type Group = "game" | "press" | "data" | "files";
export const GROUPS: Array<{ id: Group; name: string; hint: string }> = [
  { id: "game", name: "The game", hint: "" },
  {
    id: "press",
    name: "Try these in the game",
    hint: "Keep this page on your other screen. Each line turns green once it worked.",
  },
  { id: "data", name: "Prices", hint: "" },
  { id: "files", name: "Around it", hint: "" },
];

export interface Row {
  id: string;
  group: Group;
  state: State;
  title: string;
  text: string;
  /** only you can see it: a question to answer with yes or no */
  ask?: string;
  /** a button on the row */
  act?: { name: string; do: "sample" | "flips" | "log" | "prices" };
}

export interface PageFacts {
  league: string;
  leagues: { busy: boolean; error: string | null; count: number };
  prices: { busy: boolean; count: number; omens: number; bones: number };
  /** the prices are from the exchange's record, the price server is down */
  fromExchange?: boolean;
  /** omens the crafting advice names that have no price */
  noPrice: string[];
  flips: "busy" | { error: string } | { hours: number; asOf: number } | null;
  filter: { found: boolean; exists: boolean; ours: boolean } | null;
  /** when the character panel was last taken over, and what was not clear */
  sheet: { at: number; read: number; unclear: string[] } | null;
  /** what reading your gear in took the last time */
  gear?: GearSeen;
  /** Strength, Dexterity and Intelligence, when the panel gave them */
  attributes?: number[];
  keys: {
    check: string;
    screen: string | null;
    sheet: string | null;
  };
  popup: boolean;
  clashes: string[];
  update: UpdateInfo;
  answers: Record<string, boolean>;
}

const KINDS: Array<[SeenKind, string, string]> = [
  ["pieces", "piece", "pieces"],
  ["jewels", "jewel", "jewels"],
  ["belt", "flask or charm", "flasks and charms"],
  ["gems", "skill gem", "skill gems"],
  ["coins", "Prospero's Coin", "Prospero's Coins"],
];
const ago = (at: number, now: number) => {
  const min = Math.max(0, Math.round((now - at) / 6e4));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};
const s = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const BLACK =
  "The picture came out black. Set the game to Windowed Fullscreen under Options, Graphics.";

export function checkUp(h: Health, p: PageFacts, now: number): Row[] {
  const rows: Row[] = [];
  const add = (
    group: Group,
    id: string,
    state: State,
    title: string,
    text: string,
    more: Partial<Row> = {},
  ) => {
    const said = p.answers[id];
    rows.push({
      id,
      group,
      title,
      text,
      // what you saw counts for more than what the app thinks
      state: state === "ok" && more.ask && said === false ? "bad" : state,
      ...more,
    });
  };

  // ---- the game
  if (h.game === "no-access") {
    add(
      "game",
      "window",
      "bad",
      "The game runs as administrator",
      "Quit Gloamscale, right-click it and choose Run as administrator.",
    );
  } else if (h.game === "attached") {
    add(
      "game",
      "window",
      "ok",
      "Game window found",
      h.size ? `${h.size.width} × ${h.size.height} pixels` : "",
    );
  } else {
    add(
      "game",
      "window",
      "wait",
      "Game window",
      "Start Path of Exile 2 in Windowed Fullscreen and click into it once.",
    );
  }
  if (h.failedKeys.length) {
    add(
      "game",
      "keys",
      "bad",
      `${h.failedKeys.map(keyName).join(" and ")} is taken`,
      "Another program uses it. Close it, Exiled Exchange 2 for example, or pick another key in Settings.",
    );
  } else if (p.clashes.length) {
    add("game", "keys", "bad", "Hotkeys", p.clashes.join(" "));
  } else if (h.gameFocusedOnce) {
    add("game", "keys", "ok", "Hotkeys", "Every key is free for us.");
  } else {
    add(
      "game",
      "keys",
      "wait",
      "Hotkeys",
      "They turn on when you click into the game.",
    );
  }
  add(
    "game",
    "overlay",
    h.overlay ? "ok" : "bad",
    "Overlay",
    h.overlay
      ? "Loaded and connected."
      : "It is not running. Quit Gloamscale from the tray and start it again.",
  );

  // ---- one press each
  const c = h.lastCopy;
  if (!c) {
    add(
      "press",
      "copy",
      "wait",
      `Price check, ${p.keys.check}`,
      `Point at an item and press ${p.keys.check}.`,
    );
  } else if (!c.ok) {
    add(
      "press",
      "copy",
      "bad",
      `Price check, ${p.keys.check}`,
      "The game copied nothing. Wait until the item's tooltip shows, then press again.",
    );
  } else {
    const seen = h.price && h.price.at >= c.at - 2000 ? h.price : null;
    const title = `Price check, ${p.keys.check}`;
    if (seen?.unreadable) {
      add(
        "press",
        "copy",
        "bad",
        title,
        `${c.name} was copied, but not understood.`,
      );
    } else if (seen?.error) {
      add("press", "copy", "bad", title, `${c.name}: ${seen.error}`);
    } else if (seen) {
      const got = [seen.label, seen.price].filter(Boolean).join(", ");
      add(
        "press",
        "copy",
        seen.busy ? "wait" : "ok",
        title,
        seen.busy
          ? `${c.name}: looking up listings.`
          : `${c.name}: ${got || "read"}${seen.listings ? `, from ${s(seen.listings, "listing")}` : ""}.`,
        { ask: "Did the tag show at your cursor?" },
      );
    } else {
      add("press", "copy", "wait", title, `${c.name} was copied.`);
    }
  }

  const look = (
    id: string,
    key: string | null,
    title: string,
    how: string,
    at: Look | null,
    good: () => [State, string],
    ask?: string,
  ) => {
    if (!key) {
      add("press", id, "off", title, "No key is set for it in Settings.");
      return;
    }
    const name = `${title}, ${key}`;
    if (!at) add("press", id, "wait", name, how);
    else if (at.blank) add("press", id, "bad", name, BLACK);
    else if (!at.ok)
      add("press", id, "bad", name, `It could not read: ${at.why}.`);
    else {
      const [state, text] = good();
      add("press", id, state, name, text, state === "ok" ? { ask } : {});
    }
  };
  look(
    "screen",
    p.keys.screen,
    "Rewards and favours",
    `Hold the cursor on a currency in your stash and press ${p.keys.screen}.`,
    h.screen,
    () => {
      const n = h.priced;
      const took = `${((h.screen!.ms ?? 0) / 1000).toFixed(1)} s`;
      if (h.screen!.kind === "sales")
        return ["ok", `Your Sales History, read in ${took}.`];
      if (!n || n.at < h.screen!.at - 2000) {
        return ["wait", `Read in ${took}. The prices are still missing.`];
      }
      return n.names
        ? [
            "ok",
            `${s(n.names, "name")} read in ${took}, ${n.priced} with a price.`,
          ]
        : [
            "bad",
            h.screen!.kind === "hover"
              ? "The tooltip was read, but holds no name this key prices. It is for currency, omens, runes, uniques, waystones and Ritual favours. For your own gear use the price key."
              : `Nothing to price was open. Hold the cursor on a currency in your stash until its tooltip shows, then press ${p.keys.screen}.`,
          ];
    },
    "Were the name and the price right?",
  );
  look(
    "sheet",
    p.keys.sheet,
    "Character panel",
    `Open the character panel and press ${p.keys.sheet}.`,
    h.sheet,
    () => {
      const got = p.sheet;
      if (!got || got.at < h.sheet!.at - 5000) {
        return [
          now - h.sheet!.at < 5000 ? "wait" : "bad",
          "No resistances were found. Open the character panel, scrolled to the top, and press again.",
        ];
      }
      return [
        got.unclear.length ? "bad" : "ok",
        got.unclear.length
          ? `Could not read ${got.unclear.join(" or ")}.`
          : `All four resistances were read${
              p.attributes
                ? `, and your attributes: ${p.attributes.join(", ")}.`
                : ". Your attributes were not clear; they only matter for what you can wear."
            }`,
      ];
    },
    "Do the numbers under Character match the game?",
  );
  const key = p.keys.sheet;
  const title = `Reading your gear in, ${key}`;
  if (!key) {
    // the row of the character panel says already that it has no key
  } else if (!p.gear) {
    add(
      "press",
      "gear",
      "wait",
      title,
      `Open your inventory in the game, hold the cursor on a piece you wear and press ${key}. It works on a flask, a jewel, a skill gem and a Prospero's Coin too.`,
    );
  } else {
    const { took, refused, at } = p.gear;
    const some = KINDS.filter(([k]) => took[k]);
    const none = KINDS.filter(([k]) => !took[k]);
    const words = (list: string[]) =>
      list.join(", ").replace(/, ([^,]*)$/, " and $1");
    add(
      "press",
      "gear",
      refused ? "bad" : "ok",
      title,
      [
        some.length &&
          `${ago(at, now)}: took in ${words(some.map(([k, one, many]) => s(took[k]!, one, many)))}.`,
        refused && `The last one was refused. ${refused}`,
        none.length &&
          `Not tried in that round: ${words(none.map(([, , many]) => many))}.`,
      ]
        .filter(Boolean)
        .join(" "),
      some.length ? { ask: "Did each go to its own place?" } : {},
    );
  }
  if (!p.popup) {
    add(
      "press",
      "popup",
      "off",
      "Whisper popup",
      "Turned off under Market, Sell, Buyers.",
    );
  } else {
    const said = p.answers.popup;
    add(
      "press",
      "popup",
      said == null ? "wait" : said ? "ok" : "bad",
      "Whisper popup",
      "Shows a made-up buyer over the game for 20 seconds. Its buttons send nothing.",
      {
        ask: "Did it show at the top of the game?",
        act: { name: "Show a sample", do: "sample" },
      },
    );
  }

  // ---- prices
  add(
    "data",
    "leagues",
    p.leagues.count ? "ok" : p.leagues.busy ? "wait" : "bad",
    "Trade site",
    p.leagues.count
      ? `It answers. Prices are for ${p.league}.`
      : p.leagues.busy
        ? "Asking for the leagues."
        : "No answer from www.pathofexile.com. It may be down, or a firewall blocks it.",
  );
  if (h.trade) {
    const { used, of, window, others, breaks, at } = h.trade;
    const span =
      window >= 120 ? `${Math.round(window / 60)} min` : `${window} s`;
    add(
      "data",
      "allowance",
      "ok",
      "Trade site searches",
      `${ago(at, now)}: ${used} of ${of} in ${span} were used` +
        (others ? `, ${others} of them not by this app` : "") +
        `. ${breaks ? `The site asked for ${s(breaks, "break")} since the start.` : "No breaks so far."}`,
    );
  }
  const { count, omens, bones, busy } = p.prices;
  add(
    "data",
    "prices",
    count ? "ok" : busy ? "wait" : "bad",
    "Currency and unique prices",
    count
      ? `${count} prices loaded.` + (p.fromExchange ? ` ${DOWN}` : "")
      : busy
        ? "Loading."
        : "Nothing loaded. The price list may be down, or a firewall blocks it.",
    count || busy ? {} : { act: { name: "Try again", do: "prices" } },
  );
  if (count) {
    add(
      "data",
      "craft",
      omens && bones && !p.noPrice.length ? "ok" : "bad",
      "Crafting prices",
      `${s(omens, "omen")} and ${s(bones, "bone")} have a price.` +
        (p.noPrice.length
          ? ` Missing: ${p.noPrice.join(", ")}. Crafts that need them are left out.`
          : ""),
    );
  }
  const f = p.flips;
  if (!f || f === "busy") {
    add(
      "data",
      "flips",
      "wait",
      "Currency Exchange",
      f ? "Loading the past hours." : "Not loaded yet.",
      f ? {} : { act: { name: "Load it", do: "flips" } },
    );
  } else if ("error" in f) {
    add("data", "flips", "bad", "Currency Exchange", f.error, {
      act: { name: "Try again", do: "flips" },
    });
  } else {
    add(
      "data",
      "flips",
      "ok",
      "Currency Exchange",
      `${s(f.hours, "hour")} loaded, the last one ended ${ago(f.asOf, now)}.`,
    );
  }

  // ---- around it
  const { log } = h;
  if (!log.on) {
    add(
      "files",
      "log",
      "off",
      "The game's log",
      "Off. Levels, maps and whispers need it.",
      { act: { name: "Turn it on", do: "log" } },
    );
  } else if (!log.found) {
    add(
      "files",
      "log",
      "bad",
      "The game's log",
      "Client.txt was not found. Enter its place in Settings, General.",
    );
  } else {
    const old = h.game === "attached" && log.at && now - log.at > 36e5;
    add(
      "files",
      "log",
      old ? "bad" : "ok",
      "The game's log",
      log.at
        ? `The game last wrote to it ${ago(log.at, now)}.` +
            (old
              ? " That is old for a running game. Is it the right file?"
              : "")
        : "Found.",
    );
  }
  if (p.filter) {
    const { found, exists, ours } = p.filter;
    add(
      "files",
      "filter",
      found && ours ? "ok" : "bad",
      "Loot filter",
      !found
        ? "The game's folder was not found. Enter it under Loot."
        : !ours
          ? "A file with our name is there that we did not make. Rename it."
          : exists
            ? "Gloamscale.filter is in the game's folder."
            : "The folder is there. Save your filter under Loot.",
    );
  }
  add(
    "files",
    "screens",
    "ok",
    "Screens",
    h.screens
      .map(
        (d) =>
          `${d.width} × ${d.height}${d.scale === 1 ? "" : ` at ${Math.round(d.scale * 100)}%`}`,
      )
      .join(", "),
  );
  const u = p.update;
  add(
    "files",
    "update",
    u.state === "failed" || u.state === "unreachable" ? "bad" : "ok",
    "Updates",
    u.state === "failed"
      ? `The last update did not work: ${u.why}`
      : u.state === "unreachable"
        ? "GitHub did not answer. It is asked again in a few hours."
        : u.state === "ready"
          ? `Version ${u.version} is out.`
          : `You have ${h.version}.`,
  );
  return rows;
}

const MARKS: Record<State, string> = {
  ok: "OK",
  bad: "PROBLEM",
  wait: "not tried",
  off: "off",
};

/** The one text to send back. Everything in it goes through the scrubber. */
export function reportText(
  rows: Row[],
  h: Health,
  answers: Record<string, boolean>,
  note: string,
  names: string[],
): string {
  const line = (r: Row) => {
    const said = r.ask && r.id in answers ? answers[r.id] : null;
    return (
      `[${MARKS[r.state]}] ${r.title}: ${r.text}` +
      (said == null ? "" : ` (${r.ask} ${said ? "Yes" : "No"})`)
    );
  };
  const order: State[] = ["bad", "ok", "wait", "off"];
  const sorted = order.flatMap((st) => rows.filter((r) => r.state === st));
  const times = [
    h.screen && `screen ${h.screen.kind ?? "-"} ${h.screen.found ?? 0} labels`,
    h.sheet && `panel ${h.sheet.found ?? 0} rows, ${h.sheet.ms ?? 0} ms`,
  ].filter(Boolean);
  // only when it went wrong, and only the lines that matter to it
  const bad = (id: string) =>
    rows.some((r) => r.id === id && r.state === "bad");
  const saw = [
    ...(bad("screen") ? (h.screen?.saw ?? []).map((l) => `tooltip: ${l}`) : []),
    ...(bad("sheet") ? (h.sheet?.saw ?? []).map((l) => `panel: ${l}`) : []),
  ];
  return scrub(
    [
      `Gloamscale ${h.version} on ${h.os}`,
      ...(note.trim() ? ["", `What went wrong: ${note.trim()}`] : []),
      "",
      ...sorted.map(line),
      ...(times.length ? ["", `Readings: ${times.join("; ")}`] : []),
      ...saw,
      "",
      "Log",
      h.lines.trim() || "(empty)",
    ].join("\n"),
    names,
  );
}

/** What the headline says */
export function verdict(rows: Row[]): { state: State; text: string } {
  const bad = rows.filter((r) => r.state === "bad").length;
  const left = rows.filter((r) => r.state === "wait").length;
  if (bad) {
    return {
      state: "bad",
      text: `${s(bad, "thing needs", "things need")} a look`,
    };
  }
  return left
    ? { state: "wait", text: `No problems so far, ${left} left to try` }
    : { state: "ok", text: "Everything works" };
}

/** as it is on the keyboard */
export const keyName = (key: string) =>
  key.replace("Equal", "=").replace("Minus", "-");

/** The setup's one test: does the price check key work? */
export function tryKey(
  h: Health | undefined,
  key: string,
): { ok: boolean; bad: boolean; text: string } {
  const say = (text: string, state?: "ok" | "bad") => ({
    ok: state === "ok",
    bad: state === "bad",
    text,
  });
  if (!h || h.game === "waiting") {
    return say(
      "To try it, start the game in Windowed Fullscreen. This line follows along.",
    );
  }
  if (h.game === "no-access") {
    return say(
      "The game runs as administrator. Quit Gloamscale and run it as administrator too.",
      "bad",
    );
  }
  if (h.failedKeys.length) {
    return say(
      `${h.failedKeys.map(keyName).join(" and ")} is taken by another program. Close it or pick another key.`,
      "bad",
    );
  }
  if (h.lastCopy?.ok) return say(`It works. Read: ${h.lastCopy.name}.`, "ok");
  if (h.lastCopy) {
    return say(
      `The game copied nothing. Wait for the item's tooltip, then press ${key} again.`,
      "bad",
    );
  }
  return say(`Try it: point at an item in the game and press ${key}.`);
}
