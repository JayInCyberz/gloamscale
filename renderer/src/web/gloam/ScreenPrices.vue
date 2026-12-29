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
          <template v-if="t.ex == null">no market price</template>
          <template v-else>{{ t.text }} {{ fmtEx(t.ex) }}</template>
        </b>
        <span v-if="t.stack > 1 && t.ex != null" class="tnum text-gray-400">
          {{ fmtEx(t.ex / t.stack) }} each
        </span>
        <span v-if="t.text" class="text-gray-400">{{ t.name }}</span>
        <span v-if="t.tone === 'best'" :class="$style.best">{{
          answer.kind === "remnant" ? "pays most" : "best"
        }}</span>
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
    <p v-if="line" :class="$style.line" role="status">{{ line }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import {
  ITEM_BY_REF,
  ITEM_NS_NAMES,
  GEM_NS_NAMES,
  UNIQUE_NS_NAMES,
} from "@/assets/data";
import { AppConfig } from "@/web/Config";
import { MainProcess } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import { type Answer, type Book, makeBook, priceScreen } from "./ground";
import { useMoney } from "./useMoney";

const { listPriced, queuePricesFetch, dbVersion } = usePoeninja();
const { divToEx, fmtEx } = useMoney();

/** Drops move with you, the Remnant list stays where it is */
const STAY = { ground: 5000, remnant: 20_000 };

const state = shallowRef<"looking" | "failed" | "done" | null>(null);
const answer = shallowRef<Answer | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let book: { of: number; at: number; made: Book } | undefined;

function theBook(): Book {
  const now = Date.now();
  // prices are kept, but not for so long that they go stale
  if (book?.of === dbVersion.value && now - book.at < 30 * 6e4) {
    return book.made;
  }
  const rows = listPriced().flatMap((r) => {
    const ex = divToEx(r.value);
    return ex ? [{ ...r, ex }] : [];
  });
  const made = makeBook(
    [...ITEM_NS_NAMES(), ...GEM_NS_NAMES()],
    rows.filter((r) => r.ns === "ITEM"),
    rows.flatMap((r) => {
      const base =
        r.ns === "UNIQUE" && ITEM_BY_REF("UNIQUE", r.name)?.[0].unique?.base;
      return base ? [{ name: r.name, base, ex: r.ex }] : [];
    }),
  );
  book = { of: dbVersion.value, at: now, made };
  return made;
}

const line = computed(() => {
  if (state.value === "failed") return "Couldn't read the screen. Try again.";
  const a = answer.value;
  if (!a) return null;
  if (!book?.made || ![...book.made.names.values()].some((n) => n.ex != null)) {
    return "No prices loaded yet. Try again in a moment.";
  }
  if (a.kind === "remnant") {
    return a.tags.some((t) => t.ex != null)
      ? null
      : "None of these rewards has a market price.";
  }
  if (!a.read) return "No item names found. Show them first, then press again.";
  return a.tags.length
    ? null
    : "Nothing here has a market price. Rares show theirs once you pick them up and check them.";
});

function clear() {
  clearTimeout(timer);
  state.value = null;
  answer.value = null;
}

MainProcess.onEvent("MAIN->CLIENT::screen-read", (e) => {
  clear();
  if (e.state === "looking") {
    queuePricesFetch();
    return;
  }
  if (e.state === "done") {
    const cfg = AppConfig().gloam;
    answer.value = priceScreen(e, theBook(), cfg.minSellEx, cfg.res);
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
