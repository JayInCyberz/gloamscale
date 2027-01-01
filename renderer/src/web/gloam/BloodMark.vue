<template>
  <section v-if="picks.length" data-test="bloodmark">
    <button
      class="flex items-baseline gap-2 text-left"
      :aria-expanded="open"
      data-test="bloodmark-open"
      @click="open = !open"
    >
      <i
        class="fas fa-chevron-right text-xs text-gray-500"
        :class="{ 'rotate-90': open }"
      />
      <b class="text-gray-100">A Bloodmark on it?</b>
      <span class="tnum text-gray-400">{{ summary }}</span>
    </button>
    <div v-if="open" class="mt-1 flex flex-col gap-2 leading-snug">
      <p class="text-gray-300">
        A Bloodvial swaps a suffix you choose for a Bloodmark, and the Reforging
        Bench turns that into one of the mods below, at random. It works once on
        an item, and the new mod can never be changed again.
        <template v-if="lose"
          >Give up <b class="text-gray-100">{{ lose.text }}</b>{{
            lose.costs >= 0.5
              ? ": it is the one you would miss least, but it does help you."
              : ": it does next to nothing for you."
          }}</template
        >
      </p>
      <div v-for="p in picks" :key="p.vial">
        <p class="tnum flex items-center gap-2">
          <item-art :named="p.vial" :size="1.5" quiet bare />
          <b class="text-gray-100">{{ p.vial }}</b>
          <span class="text-gray-400">{{ priceOf(p.vial) }}</span>
        </p>
        <ul class="tnum">
          <li
            v-for="m in p.mods"
            :key="m.join()"
            class="flex gap-3 border-t border-gray-700 py-0.5"
          >
            <span class="flex-1 text-gray-200">{{ m.join(", ") }}</span>
            <span
              :class="gainOf(m).good ? 'text-green-400' : 'text-gray-500'"
              >{{ gainOf(m).say }}</span
            >
          </li>
        </ul>
      </div>
      <p class="text-gray-500">
        {{
          anyGain
            ? "Green is what it does for your build, at a middling roll; the numbers can't show what the others do."
            : "The numbers can't show what these do for your build: read them yourself before you buy."
        }}
        Nobody outside GGG knows the chances. If all are as likely, each comes
        up 1 in {{ picks[0].mods.length
        }}{{ picks.length > 1 ? ` or 1 in ${picks[1].mods.length}` : "" }}. Mark
        it last: a fractured mod keeps every further mark off the item.
        <a
          v-for="[name, url] in MARK_SOURCES"
          :key="url"
          :href="url"
          target="_blank"
          class="mr-3 underline"
          >{{ name }}</a
        >
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import ItemArt from "@/web/ui/ItemArt.vue";
import { AppConfig } from "../Config";
import {
  MARK_SOURCES,
  midRoll,
  noVial,
  vialsFor,
  weakestSuffix,
} from "./bloodmarks";
import type { FitResult } from "./build";
import { tagsOf } from "./craft";
import { sayGain } from "./gains";
import { linesGain, SEEN } from "./line-gains";
import { wornBy } from "./sheet";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";

const props = defineProps<{
  base: string;
  /** the piece itself, when there is one */
  item?: ParsedItem;
  fit?: FitResult;
}>();

const open = shallowRef(false);
const { ready } = useCraft();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);

const picks = computed(() => {
  if (!ready.value || (props.item && noVial(props.item))) return [];
  return vialsFor(tagsOf(props.base) ?? []);
});
const priceOf = (vial: string) => {
  const ex = itemEx(vial);
  return ex ? `about ${fmtEx(ex)}` : "no price right now";
};
const summary = computed(() =>
  picks.value
    .map((p) => `${p.vial}, ${priceOf(p.vial)}, ${p.mods.length} outcomes`)
    .join("; "),
);
const lose = computed(() =>
  open.value && props.item && props.fit
    ? weakestSuffix(props.item, cfg.value, wornBy(props.fit, cfg.value).base)
    : null,
);

const known = computed(() => {
  const out = new Map<string, { say: string; good: boolean }>();
  for (const p of open.value ? picks.value : [])
    for (const m of p.mods) {
      const g = linesGain(cfg.value, m.map(midRoll));
      const seen = g && ((g.damage ?? 0) > SEEN || (g.survival ?? 0) > SEEN);
      out.set(m.join(), {
        good: Boolean(seen),
        say: g && seen ? sayGain(g) : "",
      });
    }
  return out;
});
const anyGain = computed(() => [...known.value.values()].some((k) => k.good));
const gainOf = (m: string[]) =>
  known.value.get(m.join()) ?? { say: "", good: false };
</script>
