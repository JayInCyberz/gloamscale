// The loot filter of the character in use: what goes in it, and writing it.
// The Loot tab shows it; the overlay writes it again when you switch character.
import { computed, reactive, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { ITEM_BY_REF, UNIQUE_NS_NAMES } from "@/assets/data";
import { itemsOf } from "./goals";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { usePoeninja } from "../background/Prices";
import { KITS } from "./kit";
import {
  BASES,
  Defence,
  filterDue,
  isBase,
  knownBases,
  makeFilter,
  movedSince,
  rankDrops,
  sayFew,
  sayStep,
  stepsOf,
  strictFor,
  tiersFor,
  Wanted,
  weaponsOf,
} from "./loot";
import { playOf } from "./style";
import { charRows, classNow, titleOf } from "./profiles";
import { chanceBases } from "./bases";
import { gemsIn, trashIn, uniqueBases, White } from "./lean";
import { OwnTarget, ownRows } from "./own";
import { useOwn } from "./use-own";
import { resNeeds } from "./suggest";
import { buildNow } from "./builds";
import { liftRows, liftsFrom } from "./coins";
import { useCoins } from "./use-coins";
import { useMoney } from "./useMoney";

export class FilterError extends Error {
  constructor(
    text: string,
    readonly askFolder = false,
  ) {
    super(text);
  }
}

const ARMOUR = { ar: "armour", ev: "evasion", es: "es" } as const;

/** What the class can't use, less what you or your build wear all the same */
export function notFor(className: string, bases: string[]): Defence[] {
  const not = KITS[className]?.not ?? KITS.Shadow.not;
  const worn = { armour: 0, evasion: 0, es: 0 };
  for (const base of bases) {
    const has = ITEM_BY_REF("ITEM", base)?.[0]?.armour;
    for (const k of ["ar", "ev", "es"] as const)
      if (has?.[k]) worn[ARMOUR[k]]++;
  }
  return not.filter((d) => worn[d] < 2);
}

export const useLoot = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  const loot = computed(() => cfg.value.loot);
  const level = computed(() =>
    Math.max(cfg.value.character?.level ?? 1, cfg.value.level),
  );
  const strict = computed(() => loot.value.strict ?? strictFor(level.value));
  /** "" while nobody said: then nothing is picked or hidden by class */
  const cls = computed(() => classNow(cfg.value));
  const own = computed(() => loot.value.own !== false && cls.value !== "");
  const gear = computed(() => loot.value.gear && cls.value !== "");
  const theirs = computed(
    () => cfg.value.guide?.gearSets[cfg.value.guide.gearPick]?.gear ?? [],
  );
  const weapons = computed(() =>
    weaponsOf(
      [...cfg.value.worn, ...theirs.value].map((x) => x.category),
      cls.value,
    ),
  );
  /** hidden only when neither you nor the build wears it */
  const not = computed(() => {
    const [yours, build] = [cfg.value.worn, theirs.value].map((list) =>
      notFor(
        cls.value,
        list.map((x) => x.base ?? ""),
      ),
    );
    return yours.filter((d) => build.includes(d));
  });
  /** worked out for the character you play now */
  const special = computed(() =>
    loot.value.special?.char === cfg.value.charId
      ? loot.value.special.bases
      : [],
  );
  /** what the build has and you don't wear yet */
  const wanted = computed((): Wanted => {
    const left = theirs.value.filter(
      (g) =>
        !cfg.value.worn.some(
          (w) =>
            w.name === g.name && (g.rarity === "Unique" || w.base === g.base),
        ),
    );
    const baseOfUnique = (name: string) =>
      ITEM_BY_REF("UNIQUE", name)?.[0]?.unique?.base ?? [];
    // what you save up for can drop as well
    const goals = cfg.value.goals
      .flatMap(itemsOf)
      .filter((n) => !cfg.value.worn.some((w) => w.name === n));
    const uniques = [
      ...left.filter((g) => g.rarity === "Unique").map((g) => g.name),
      ...goals,
    ].flatMap(baseOfUnique);
    const listed = goals.filter((n) => ITEM_BY_REF("ITEM", n)?.length);
    // white belts for Orbs of Chance have a price of their own
    const chance = chanceBases();
    const bases = left.flatMap((g) =>
      g.rarity === "Rare" && !chance.includes(g.base) ? g.base : [],
    );
    return {
      uniques: [...new Set(uniques)].sort(),
      bases: [...new Set(bases)].sort(),
      ...(loot.value.crafts && { crafts: loot.value.crafts }),
      ...(special.value.length && { special: special.value }),
      ...(listed.length && { listed: [...new Set(listed)].sort() }),
    };
  });
  const short = computed(() => resNeeds(cfg.value));

  const { listExchange, listPriced, dbVersion } = usePoeninja();
  const { rates, divToEx } = useMoney();
  const mine = useOwn();
  const coins = useCoins();
  /** what must be reached to light up; 0 leaves gear and junk to NeverSink */
  const minEx = computed(
    () => loot.value.minEx ?? (playOf(cfg.value).ssf ? 0 : 10),
  );
  const tiers = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    return tiersFor(rates(), minEx.value || cfg.value.minSellEx);
  });
  const market = computed(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const div = divToEx(1) ?? 0;
    return {
      rows: liftRows(
        listExchange(),
        div,
        loot.value.lifts,
        coins.league.value ?? "",
        Date.now(),
      ),
      div,
      priced: listPriced(),
    };
  });
  /** what the last hours on the exchange say, looked up once an hour at most */
  async function lookAtCoins() {
    // self-found sells nothing
    if (!minEx.value) return;
    await coins.load();
    const league = coins.league.value;
    const div = divToEx(1);
    if (!league || !div || !coins.hours.value.length) return;
    const now = liftsFrom(
      listExchange(),
      div,
      coins.hours.value,
      loot.value.lifts,
      league,
      Date.now(),
    );
    loot.value.lifts = now;
    saveConfig();
  }
  const rows = computed(() => {
    const { rows, div } = market.value;
    return div ? ownRows(rows, mine.inEx.value, div) : [];
  });
  const drops = computed(() =>
    tiers.value && market.value.div
      ? rankDrops(rows.value, market.value.div, tiers.value)
      : [],
  );
  const ready = computed(() => tiers.value != null && drops.value.length > 0);

  /** everything besides prices that changes the file */
  const choices = computed(() =>
    JSON.stringify([
      "parchment", // the look; another word asks for a new save
      own.value,
      minEx.value,
      minEx.value ? cfg.value.farmTier : cfg.value.minSellEx,
      own.value && [weapons.value, not.value],
      strict.value,
      gear.value,
      gear.value ? short.value : [],
      gear.value && Math.min(65, level.value),
      gear.value && wanted.value,
    ]),
  );

  const wantedKey = computed(() => JSON.stringify(wanted.value));

  const busy = shallowRef(false);

  /** White belts for Orbs of Chance: no feed has a price, you and your checks do */
  function whites(): White[] {
    const known = cfg.value.basePrices;
    const own = new Map(
      mine.inEx.value.flatMap((o) =>
        o.kind === "white" ? [[o.key, o.ex]] : [],
      ),
    );
    const chance = chanceBases();
    return [
      ...chance.map((base) => {
        const ex = own.get(base);
        if (ex != null) return { base, ex, own: true };
        const hit = known[base];
        const fresh = hit && Date.now() - hit.at < 3 * 864e5;
        return { base, ex: fresh ? hit.ex : null };
      }),
      ...[...own]
        .filter(([base]) => !chance.includes(base))
        .map(([base, ex]) => ({ base, ex, own: true, extra: true })),
    ];
  }
  let onBases: Array<{ name: string; base: string }> = [];
  const allUniques = () =>
    (onBases = onBases.length
      ? onBases
      : [...UNIQUE_NS_NAMES()].flatMap((name) =>
          (ITEM_BY_REF("UNIQUE", name) ?? []).flatMap((u) =>
            u.unique?.base ? [{ name, base: u.unique.base }] : [],
          ),
        ));
  /** `by`: as if market prices were this much higher; your own stay */
  function uniques(by = 1) {
    const { priced, div } = market.value;
    const own = mine.inEx.value.flatMap((o) =>
      o.kind === "unique" ? [{ name: o.key, ex: o.ex }] : [],
    );
    const said = new Set(own.map((o) => o.name));
    return uniqueBases(allUniques(), [
      ...own,
      ...priced.flatMap((r) =>
        r.ns === "UNIQUE" && !said.has(r.name)
          ? [{ name: r.name, ex: r.value * div * by }]
          : [],
      ),
    ]);
  }
  function lean() {
    const { div } = market.value;
    return {
      minEx: minEx.value,
      gems: gemsIn(rows.value, div),
      trash: trashIn(rows.value, div),
      whites: whites(),
      // a guess from your level could hide the ones you need
      tier: cfg.value.farmTier ?? 0,
      uniques: uniques(),
    };
  }

  // ---- what changed since the last save
  const stepsAt = (by: number) =>
    stepsOf(
      by === 1
        ? drops.value
        : rankDrops(
            ownRows(
              market.value.rows.map((r) => ({ ...r, value: r.value * by })),
              mine.inEx.value,
              market.value.div,
            ),
            market.value.div,
            tiers.value!,
          ),
      tiers.value!,
      minEx.value
        ? { minEx: minEx.value, whites: whites(), uniques: uniques(by) }
        : null,
    );
  const steps = computed(() => (ready.value ? stepsAt(1) : {}));
  /** names that would light up differently now */
  const moved = computed(() => {
    const { saved } = loot.value;
    return saved && ready.value
      ? movedSince(saved.tiers, steps.value, tiers.value!)
      : [];
  });
  /** the names in the filter your own prices decide */
  const ownNames = computed(() =>
    mine.inEx.value.flatMap(ownStep).filter((n) => n !== ""),
  );
  function ownStep({ kind, key }: Pick<OwnTarget, "kind" | "key">): string {
    if (kind === "drop") return key;
    if (kind === "white") return `white: ${key}`;
    const base = kind === "unique" && ITEM_BY_REF("UNIQUE", key)?.[0]?.unique;
    return base ? `unique: ${base.base}` : "";
  }
  /** moved because you set or cleared a price */
  const movedByYou = computed(() => {
    const yours = new Set([
      ...ownNames.value,
      ...(loot.value.saved?.own ?? []),
    ]);
    return moved.value.filter((n) => yours.has(n));
  });
  /** moved well past the edge, so a price that wavers there asks for no reload */
  function movedFar() {
    if (!moved.value.length) return [];
    const { saved } = loot.value;
    const far = [1.1, 1 / 1.1].map(
      (by) => new Set(movedSince(saved!.tiers, stepsAt(by), tiers.value!)),
    );
    return moved.value.filter((n) => far.every((f) => f.has(n)));
  }
  /** the step a drop has in the filter, in words */
  function stepName(t: Pick<OwnTarget, "kind" | "key">): string {
    const i = steps.value[ownStep(t)];
    return i == null ? "" : (tiers.value?.[i]?.name ?? "");
  }

  async function loadBase() {
    const { file } = BASES[strict.value];
    try {
      const res = await Host.proxy(
        `raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/NeverSink%27s%20filter%202%20-%20${file}.filter`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const text = res.ok ? await res.text() : "";
      if (isBase(text)) return text;
    } catch (e) {
      console.warn("Using the filter that came with the app", e);
    }
    const kept = await fetch(
      `${import.meta.env.BASE_URL}data/gloam/filter/${file}.filter`,
    );
    const text = await kept.text();
    if (!isBase(text)) throw new Error("base filter missing");
    return text;
  }

  /** Writes the filter for the character in use */
  async function save(folder = loot.value.folder) {
    if (!ready.value || busy.value) return false;
    busy.value = true;
    try {
      const who = cfg.value.charId;
      const now = drops.value;
      const made = {
        at: Date.now(),
        level: level.value,
        choices: choices.value,
        build: buildNow(cfg.value),
        wanted: wantedKey.value,
      };
      const needs = {
        level: level.value,
        gear: gear.value,
        wanted: gear.value ? wanted.value : null,
        short: short.value,
        own: own.value,
        weapons: weapons.value,
        not: not.value,
        lean: minEx.value ? lean() : null,
      };
      const steppedOn = { tiers: steps.value, own: ownNames.value };
      const levels = tiers.value!;
      const base = await loadBase();
      const text = makeFilter(base, now, levels, needs, new Date());
      const at = folder.trim();
      const res = await fetch(
        `/loot-filter${at ? `?folder=${encodeURIComponent(at)}` : ""}`,
        { method: "POST", headers: { "x-gloamscale": "1" }, body: text },
      );
      const said = (await res.json()) as {
        folder: string;
        found: boolean;
        ours: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new FilterError(
          !said.found
            ? `The game's folder was not found at ${said.folder}. Paste where it is.`
            : !said.ours
              ? "There is already a Gloamscale.filter this app did not make. Rename it first."
              : `The file could not be saved: ${said.error ?? res.status}.`,
          !said.found,
        );
      }
      // names the game's filter list doesn't know yet are not in the file
      const known = knownBases(base);
      const left = now.filter((d) => !known.has(d.name));
      if (left.length) {
        console.warn("Not in the filter:", left.map((d) => d.name).join(", "));
      }
      const c = cfg.value;
      c.filterOf = { char: who, level: made.level, build: made.build };
      if (c.charId === who && buildNow(c) === made.build) {
        delete c.loot.failed;
        Object.assign(c.loot, {
          folder: at,
          saved: {
            at: made.at,
            ...steppedOn,
            choices: made.choices,
            wanted: made.wanted,
            unknown: left
              .map((d) => d.name)
              .filter((n) => ownNames.value.includes(n)),
          },
        });
      }
      saveConfig();
      return true;
    } finally {
      busy.value = false;
    }
  }

  return {
    cfg,
    loot,
    level,
    strict,
    own,
    cls,
    weapons,
    not,
    short,
    wanted,
    wantedKey,
    minEx,
    tiers,
    drops,
    ready,
    choices,
    moved,
    movedByYou,
    movedFar,
    stepName,
    busy,
    save,
    lookAtCoins,
  };
});

/** What the overlay says at the bottom of the screen for a moment */
export const said = reactive<{
  now: { icon: string; title: string; text: string } | null;
}>({ now: null });
let quiet: ReturnType<typeof setTimeout> | undefined;
export function say(title: string, text: string, icon = "fa-user", ms = 6000) {
  said.now = { icon, title, text };
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    said.now = null;
  }, ms);
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
/** how to make the game read the file again */
export const reloadHow = () => {
  const key = AppConfig().gloam.reloadKey;
  return key
    ? `Press ${key} to reload it, or use Options, Game.`
    : "In the game: Options, Game, then reload beside Item Filter.";
};

/** prices move all day; a reload an hour is enough */
const APART_MS = 36e5;
const REFRESH_MS = 35 * 6e4;
/** after a save that failed */
const RETRY_MS = [15_000, 6e4, 5 * 6e4, 15 * 6e4];

/** The overlay only: one window writes the file */
export function keepFilter() {
  const loot = useLoot();
  const { kept: older, fromExchange, queuePricesFetch } = usePoeninja();
  // without the prices of uniques it would hide some of them
  const kept = computed(() => older.value || fromExchange.value);
  const { cfg, level, ready, save, busy, moved, movedByYou, movedFar } = loot;
  const { wantedKey } = loot;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let holdUntil = 0;
  // a filter saved by a version before 1.22
  if (!cfg.value.filterOf && cfg.value.loot.saved) {
    cfg.value.filterOf = { char: cfg.value.charId, level: level.value };
  }
  // before 1.64 a filter didn't know its build: it was made for the open one
  if (cfg.value.filterOf && cfg.value.filterOf.build == null) {
    cfg.value.filterOf.build = buildNow(cfg.value);
  }
  const on = () => cfg.value.autoLoot && cfg.value.filterOf != null;

  /** null when the file can stay as it is */
  function due(): { title: string; text: string; wait?: number } | null {
    const made = cfg.value.filterOf;
    // prices from an earlier time would undo a newer file
    if (!on() || !made || !ready.value || busy.value || kept.value) return null;
    if (made.char !== cfg.value.charId || filterDue(made.level, level.value)) {
      const who = titleOf(charRows(cfg.value).find((r) => r.now)!);
      return {
        title: `Loot filter written for ${who}, level ${level.value}`,
        text: reloadHow(),
      };
    }
    const build = cfg.value.guide?.name;
    if (made.build !== buildNow(cfg.value)) {
      return {
        title: build
          ? `Loot filter written for ${build}`
          : "Loot filter written without a build",
        text: reloadHow(),
      };
    }
    const { saved } = cfg.value.loot;
    if (!saved) return null;
    if (!saved.own) {
      return {
        title: "Loot filter written again for this version",
        text: reloadHow(),
      };
    }
    // you may still be picking pieces
    if (
      cfg.value.loot.gear &&
      (build ||
        cfg.value.loot.crafts ||
        loot.wanted.value.special ||
        cfg.value.goals.length ||
        saved.wanted) &&
      saved.wanted !== wantedKey.value
    ) {
      return {
        title: `Loot filter written again${build ? ` for ${build}` : ""}`,
        text: `What it lights up for your build changed. ${reloadHow()}`,
        wait: 6e4,
      };
    }
    const yours = movedByYou.value;
    const names = yours.length
      ? yours
      : Date.now() - saved.at > APART_MS
        ? movedFar()
        : [];
    if (!names.length) return null;
    return {
      title: yours.length
        ? "Your price is in the loot filter"
        : "Prices moved, the loot filter is new",
      text: `${capital(sayFew(names.map(sayStep)))}. ${reloadHow()}`,
    };
  }
  watch(
    [
      () => cfg.value.charId,
      () => buildNow(cfg.value),
      wantedKey,
      level,
      ready,
      () => cfg.value.autoLoot,
      kept,
      busy,
      moved,
    ],
    () => {
      clearTimeout(timer);
      const news = due();
      if (news && Date.now() >= holdUntil)
        timer = setTimeout(write, news.wait ?? 1500);
    },
    { immediate: true },
  );
  async function write() {
    // worded before the save, which makes them all up to date
    const news = due();
    if (!news) return;
    try {
      if (!(await save())) return;
      failures = 0;
      say(news.title, news.text, "fa-gem", 12_000);
    } catch (e) {
      console.warn("The filter was not written again", e);
      // the game or a virus scanner may hold the file for a moment
      const wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
      holdUntil = Date.now() + wait;
      clearTimeout(again);
      again = setTimeout(write, wait);
      if (failures !== 2) return;
      const why = (e as Error).message;
      cfg.value.loot.failed = why;
      saveConfig();
      say("The loot filter could not be written", why, "fa-gem", 12_000);
    }
  }
  // another build or character needs its filter now, and that needs prices
  watch(
    () => [cfg.value.charId, buildNow(cfg.value)].join(),
    () => {
      if (on()) queuePricesFetch();
    },
    { immediate: true },
  );
  // while you only farm nothing else asks for new prices
  setInterval(() => {
    if (!on()) return;
    queuePricesFetch();
    loot.lookAtCoins();
  }, REFRESH_MS);
  watch(
    () => on() && ready.value && !kept.value,
    (now) => now && loot.lookAtCoins(),
    { immediate: true },
  );
}
