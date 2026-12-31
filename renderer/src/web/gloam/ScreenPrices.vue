<template>
  <div v-if="state" :class="$style.layer" data-test="screen-prices">
    <template v-if="answer">
      <div
        v-for="(t, i) in answer.tags"
        :key="i"
        :class="$style.tag"
        :data-tone="t.tone"
        :style="{
          left: `${t.x * 100}%`,
          top: `${t.y * 100}%`,
        }"
      >
        <b class="tnum">
          {{ t.ex == null ? "no market price" : fmtEx(t.ex) }}
        </b>
        <span v-if="t.stack > 1 && t.ex != null" class="tnum text-gray-400">
          {{ fmtEx(t.ex / t.stack) }} each
        </span>
        <span v-if="t.tone === 'best'" :class="$style.best">pays most</span>
        <span v-if="t === answer.safer" :class="$style.safe">safer pick</span>
        <span
          v-for="n in t.notes.slice(0, 2)"
          :key="n.rune"
          :class="n.risk ? $style.risk : 'text-gray-400'"
        >
          <i v-if="n.risk" class="fas fa-exclamation-triangle mr-1" />{{
            n.rune
          }}: {{ n.text }}
        </span>
      </div>
    </template>
    <div v-if="board" :class="$style.board" data-test="board">
      <p class="text-gray-400">
        Ritual board{{
          book.board.have == null ? "" : `, ${book.board.have} Tribute`
        }}
      </p>
      <p
        v-for="f in favours.slice(0, 7)"
        :key="f.key"
        class="tnum flex gap-3"
        :class="f.key === newest ? 'text-gray-100' : 'text-gray-300'"
      >
        <b class="w-12" :class="CALL[f.call]">{{ f.call }}</b>
        <item-art :named="f.name" :size="1.4" quiet bare />
        <span class="flex-1">{{ f.name }}</span>
        <span>{{ f.total == null ? "no price" : fmtEx(f.total) }}</span>
        <span class="w-24 text-right text-gray-500">{{
          f.tribute == null ? "" : `${f.tribute} Tribute`
        }}</span>
      </p>
    </div>
    <p v-if="line" :class="$style.line" role="status">{{ line }}</p>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, shallowRef } from "vue";
import {
  ITEM_BY_REF,
  ITEM_NS_NAMES,
  GEM_NS_NAMES,
  UNIQUE_NS_NAMES,
} from "@/assets/data";
import type { ScreenRead } from "@ipc/types";
import { AppConfig, saveConfig } from "@/web/Config";
import { Host, MainProcess } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import {
  type Answer,
  type Book,
  hovered,
  makeBook,
  priceRewards,
} from "./rewards";
import { useLedger } from "./use-ledger";
import { useMoney } from "./useMoney";
import type { OwnEx } from "./own";
import { useOwn } from "./use-own";
import { entriesFrom, namesIn, sayScan } from "./sold-scan";
import { useSales } from "./use-sales";

const { listPriced, queuePricesFetch, dbVersion } = usePoeninja();
const { divToEx, fmtEx } = useMoney();

const STAY = { remnant: 20_000, hover: 9000, sales: 9000, none: 5000 };
const CALL = {
  Take: "text-green-400",
  Defer: "text-ember-400",
  Skip: "text-gray-500",
  Check: "text-gray-300",
};
const { book, favours, addFavour } = useLedger();
/** show the board, and which line is new on it */
const board = shallowRef(false);
const newest = shallowRef("");

const state = shallowRef<"looking" | "failed" | "done" | null>(null);
const answer = shallowRef<Answer | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
const { inEx } = useOwn();
let names: { of: number; at: number; own: OwnEx[]; made: Book } | undefined;

function theBook(): Book {
  const now = Date.now();
  // prices are kept, but not for so long that they go stale
  const own = inEx.value;
  if (
    names?.of === dbVersion.value &&
    names.own === own &&
    now - names.at < 30 * 6e4
  ) {
    return names.made;
  }
  const rows = listPriced().flatMap((r) => {
    const ex = divToEx(r.value);
    const kind = r.ns === "UNIQUE" ? "unique" : "drop";
    if (!ex || own.some((o) => o.kind === kind && o.key === r.name)) return [];
    return [{ ...r, ex }];
  });
  for (const o of own) {
    if (o.kind !== "drop" && o.kind !== "unique") continue;
    const ns = o.kind === "unique" ? "UNIQUE" : "ITEM";
    rows.push({ ns, name: o.key, value: 0, ex: o.ex });
  }
  const made = makeBook(
    [...ITEM_NS_NAMES(), ...GEM_NS_NAMES()],
    rows.filter((r) => r.ns === "ITEM"),
    rows.flatMap((r) => {
      const base =
        r.ns === "UNIQUE" && ITEM_BY_REF("UNIQUE", r.name)?.[0].unique?.base;
      return base ? [{ name: r.name, base, ex: r.ex }] : [];
    }),
  );
  names = { of: dbVersion.value, at: now, own, made };
  return made;
}

/** what came of reading your Sales History */
const sales = shallowRef("");
const line = computed(() => {
  if (sales.value) return sales.value;
  if (slow.value) return "Reading the screen…";
  if (state.value === "failed") return "Couldn't read the screen. Try again.";
  const a = answer.value;
  if (!a) return null;
  if (
    !names?.made ||
    ![...names.made.names.values()].some((n) => n.ex != null)
  ) {
    return "No prices loaded yet. Try again in a moment.";
  }
  if (a.kind === "remnant") {
    return a.tags.some((t) => t.ex != null)
      ? null
      : "None of these rewards has a market price.";
  }
  if (a.read) return null;
  return a.kind === "hover"
    ? "No name here this key prices. For your own gear use the price key."
    : "Nothing to read here. Open a Remnant's list of rewards or your merchant's Sales History, or hold the cursor on a Ritual favour.";
});

function clear() {
  clearTimeout(timer);
  state.value = null;
  answer.value = null;
  board.value = false;
  sales.value = "";
  slow.value = false;
  clearTimeout(waiting);
}

const slow = shallowRef(false);
let waiting: ReturnType<typeof setTimeout> | undefined;
const { readHistory, open } = useSales();
/** Without the window's title nothing is marked, only asked */
async function sold(e: ScreenRead): Promise<boolean> {
  const entries = entriesFrom(e.kind === "sales" ? e.labels : (e.rest ?? []));
  const titled = e.kind === "sales";
  // one name can be a tooltip or a line in the chat
  if (!titled && namesIn(open.value, entries) < 2) return false;
  sales.value = sayScan(await readHistory(entries, titled));
  return true;
}

/** A window with pictures: the one under the cursor, and the board it is on */
function hover(e: ScreenRead) {
  const hit = hovered(e, theBook());
  answer.value = { kind: "hover", tags: [], read: hit ? 1 : 0, safer: null };
  if (!hit) return;
  const { name, ex, stack, cost, label: l } = hit;
  answer.value.tags.push({
    x: l.x1,
    y: (l.y0 + l.y1) / 2,
    name,
    ex: ex == null ? null : ex * stack,
    stack,
    tone: "good",
    notes: [],
  });
  const ritual =
    cost != null ||
    name.startsWith("Omen of ") ||
    book.value.countTo?.to === "ritual";
  if (!ritual) return;
  addFavour({ name, count: stack, ex, tribute: cost, at: Date.now() });
  newest.value = name;
  board.value = true;
  saveConfig();
}

MainProcess.onEvent("MAIN->CLIENT::screen-read", async (e) => {
  clear();
  if (e.state === "looking") {
    queuePricesFetch();
    state.value = "looking";
    waiting = setTimeout(() => (slow.value = true), 700);
    return;
  }
  if (e.state === "done") {
    const cfg = AppConfig().gloam;
    if (e.kind === "hover") {
      hover(e);
    } else if (e.kind === "sales" || e.rest?.length) {
      if (!(await sold(e)))
        answer.value = { kind: "none", tags: [], read: 0, safer: null };
    } else {
      answer.value = priceRewards(e, theBook(), cfg.minSellEx, cfg.res);
    }
  }
  if (e.state === "done" && Host.isElectron) {
    // for the check-up: how much of it had a price
    const tags = answer.value?.tags ?? [];
    fetch("/status/priced", {
      method: "POST",
      headers: { "x-gloamscale": "1" },
      body: JSON.stringify({
        names: answer.value?.read ?? tags.length,
        priced: tags.filter((t) => t.ex != null).length,
      }),
    }).catch(() => {});
  }
  state.value = e.state;
  timer = setTimeout(clear, e.state === "done" ? STAY[e.kind] : 4000);
});
</script>

<style lang="postcss" module>
.layer {
  position: absolute;
  inset: 0;
  z-index: 900;
  overflow: hidden;
  pointer-events: none;
}
.tag {
  position: absolute;
  transform: translate(0.4rem, -50%);
  white-space: nowrap;
  @apply flex items-center gap-2 rounded-sm border border-gray-700 bg-gray-900 px-1.5 leading-snug text-gray-100;

  &[data-tone="low"] {
    @apply text-gray-400;
  }
  &[data-tone="good"] {
    @apply border-ember-600;
  }
  &[data-tone="best"] {
    @apply border-green-400;
  }
}
.board {
  position: absolute;
  left: 50%;
  bottom: 22%;
  transform: translateX(-50%);
  width: 30rem;
  @apply flex flex-col rounded border border-ember-600 bg-gray-900 px-4 py-2;
}
.best,
.safe {
  @apply font-semibold text-green-400;
}
.risk {
  @apply text-red-400;
}
.line {
  position: absolute;
  left: 50%;
  bottom: 22%;
  transform: translateX(-50%);
  max-width: 26rem;
  @apply rounded border border-ember-600 bg-gray-900 px-4 py-2 text-gray-100;
}
</style>
