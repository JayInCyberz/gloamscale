import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import type { ParsedItem } from "@/parser";
import { usePoeninja } from "@/web/background/Prices";
import { AppConfig, saveConfig } from "../Config";
import type { PriceInfo } from "./build";
import {
  count as countIn,
  emptySession,
  Favour,
  noteDay,
  rank,
  result,
  Row,
  sum,
} from "./ledger";
import { logRules } from "../client-log/client-log";
import { active, classNow } from "./profiles";
import { useDeaths } from "./use-deaths";
import { keepRecap, recapOf } from "./recap";
import { keepPace } from "./goals";
import { isTablet, isWaystone, readTablet } from "./maps";
import { itemKey } from "./quick";
import { runs } from "./run-log";
import { useMoney } from "./useMoney";

const id = () => Math.random().toString(36).slice(2, 8);
const today = () => new Date().toLocaleDateString("en-CA");

export const useLedger = createGlobalState(() => {
  const { itemEx } = useMoney();
  const { dbVersion } = usePoeninja();
  const book = computed(() => AppConfig().gloam.ledger);
  const now = shallowRef(Date.now());
  setInterval(() => (now.value = Date.now()), 10_000);

  const tabs = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    return book.value.stash.tabs.map((t) => ({ ...t, ...sum(t.rows, itemEx) }));
  });
  const stashEx = computed(() => tabs.value.reduce((a, t) => a + t.ex, 0));
  const loot = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    return sum(book.value.session.loot, itemEx);
  });
  const outcome = computed(() =>
    result(book.value.session, loot.value.ex, now.value),
  );
  const favours = computed(() =>
    rank(book.value.board, AppConfig().gloam.minSellEx),
  );

  /** Called for every item you check; it goes where you said, or nowhere */
  function count(
    item: ParsedItem,
    name: string,
    price: PriceInfo | null,
    spot?: Row["spot"],
  ) {
    const l = book.value;
    const to = l.countTo;
    if (!to) return;
    const live = price?.source === "poe.ninja" && itemEx(name) != null;
    const row: Row = {
      key: live ? name : itemKey(item).slice(0, 600),
      name,
      count: item.stackSize?.value ?? 1,
      ex: price?.list ?? null,
      at: Date.now(),
      art: item.info.refName,
      ...(item.rarity && { rarity: item.rarity }),
      ...(live && { live: true as const }),
      ...(spot && { spot: { x: spot.x, y: spot.y } }),
    };
    if (to.to === "tab") {
      const tab = l.stash.tabs.find((t) => t.id === to.id);
      if (!tab) return;
      tab.rows = countIn(tab.rows, row);
      tab.at = row.at;
      keepDay();
    } else if (to.to === "loot") {
      if (isWaystone(item)) row.juice = "waystone";
      if (isTablet(item)) row.juice = String(readTablet(item).uses || 10);
      l.session.loot = countIn(l.session.loot, row);
    } else addFavour({ ...row, tribute: null });
    // the tag is still open, and the browser page shows what was counted
    saveConfig({ now: true });
  }

  function addFavour(f: Omit<Favour, "key"> & { key?: string }) {
    const { name, count, ex, tribute, at } = f;
    const b = book.value.board;
    const key = f.key ?? name;
    const old = b.rows.find((r) => r.key === key || r.name === name);
    if (old) {
      Object.assign(old, {
        count,
        at,
        ex: ex ?? old.ex,
        tribute: tribute ?? old.tribute,
      });
    } else
      b.rows = [...b.rows, { key, name, count, ex, tribute, at }].slice(-30);
  }

  function keepDay() {
    const { stash } = book.value;
    stash.days = noteDay(
      stash.days,
      today(),
      Math.round(stashEx.value * 10) / 10,
    );
  }

  // ---- stash
  function addTab(name: string) {
    const tab = {
      id: id(),
      name: name.trim() || "Tab",
      at: Date.now(),
      rows: [],
    };
    book.value.stash.tabs.push(tab);
    book.value.countTo = { to: "tab", id: tab.id };
  }
  function dropTab(tabId: string) {
    const l = book.value;
    l.stash.tabs = l.stash.tabs.filter((t) => t.id !== tabId);
    if (l.countTo?.to === "tab" && l.countTo.id === tabId) l.countTo = null;
    keepDay();
  }
  /** forget what was in it and count it afresh */
  function recount(tabId: string) {
    const tab = book.value.stash.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.rows = [];
    book.value.countTo = { to: "tab", id: tabId };
  }

  // ---- session
  function start() {
    const l = book.value;
    l.session.since ??= Date.now();
    const { charId, level } = AppConfig().gloam;
    // older settings have a session without these
    l.session.began ??= { charId, level };
    l.session.bar ??= { from: null, to: null };
    l.countTo = { to: "loot" };
  }
  function pause() {
    const { session } = book.value;
    if (session.since) session.ran += Date.now() - session.since;
    session.since = null;
    if (book.value.countTo?.to === "loot") book.value.countTo = null;
  }
  /** the waystone and tablets you run mostly stay the same */
  function reset() {
    const { way, tablets, maps, bar } = book.value.session;
    pause();
    const { ms, net } = result(book.value.session, loot.value.ex, Date.now());
    const cfg = AppConfig().gloam;
    const recap = recapOf(
      book.value.session,
      loot.value,
      {
        charId: cfg.charId,
        level: cfg.level,
        name: active(cfg).name,
        className: classNow(cfg),
        league: AppConfig().leagueId ?? "",
      },
      Date.now(),
    );
    if (recap) cfg.recaps = keepRecap(cfg.recaps, recap);
    // no loot counted says nothing about what you earn
    if (loot.value.ex > 0) {
      cfg.paces = keepPace(cfg.paces, { at: Date.now(), ms, net, maps });
    }
    // the bar goes on where it stopped
    book.value.session = {
      ...emptySession(),
      way,
      tablets,
      bar: { from: typeof bar?.to === "number" ? bar.to : null, to: null },
    };
  }
  /** only the overlay counts maps, or two open windows would count each twice */
  function countMaps() {
    logRules.died = (name, at) => {
      useDeaths().fromLog(name, at);
      const { session } = book.value;
      if (!session.since || at < session.since) return;
      // others in your party die too
      if (name !== active(AppConfig().gloam).name) return;
      session.deaths = (session.deaths ?? 0) + 1;
      saveConfig();
    };
    watch(runs, (r, was) => {
      const { session } = book.value;
      if (!session.since || !r.seen || r.seen === was.seen) return;
      if (r.last < session.since) return;
      session.maps += 1;
      saveConfig();
    });
  }

  /** how many of each thing with one price your counted tabs hold */
  const held = computed(() => {
    const out = new Map<string, number>();
    for (const t of tabs.value)
      for (const r of t.list)
        if (r.live) out.set(r.name, (out.get(r.name) ?? 0) + r.count);
    return out;
  });
  return {
    book,
    now,
    tabs,
    held,
    stashEx,
    loot,
    outcome,
    favours,
    count,
    addFavour,
    addTab,
    dropTab,
    recount,
    keepDay,
    start,
    pause,
    reset,
    countMaps,
  };
});
