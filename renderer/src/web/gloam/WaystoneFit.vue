<template>
  <section v-if="!item.isUnidentified" data-test="waystone-fit">
    <h2>If you run it</h2>
    <p>
      <b
        :class="{
          'text-green-400': way.tone === 'good',
          'text-gray-100': way.tone === 'mid',
          'text-red-400': way.tone === 'low',
        }"
        >{{ way.title }}</b><span class="text-gray-300">. {{ way.why }}</span>
    </p>
    <p v-if="way.together" class="tnum" data-test="together">
      All of it together: a hit lands about
      {{ Math.round(way.together * 100) }}% harder on you than in a map without
      these mods.
    </p>
    <ul v-if="way.dangers.length" class="mt-1">
      <li v-for="d in way.dangers" :key="d.text" class="py-0.5">
        <span :class="d.weight >= 1.5 ? 'text-red-400' : 'text-gray-100'"
          >{{ d.text }}.</span
        >
        <span class="text-gray-400">{{ ` ${d.why}` }}</span>
        <span v-if="d.ref" class="ml-2 whitespace-nowrap">
          <button v-if="d.mark" :class="$style.mark" @click="say(d.ref, null)">
            Undo
          </button>
          <template v-else>
            <button
              :class="$style.mark"
              data-test="mod-never"
              @click="say(d.ref, 'never')"
            >
              Never run it
            </button>
            <button
              :class="$style.mark"
              class="ml-2"
              data-test="mod-fine"
              @click="say(d.ref, 'fine')"
            >
              No bother
            </button>
          </template>
        </span>
      </li>
    </ul>
    <button
      v-if="way.dangers.some((d) => d.mark === 'never')"
      class="btn mt-1"
      data-test="hide-stash"
      @click="hide"
    >
      Find safe waystones in my stash
    </button>
    <details v-if="way.others.length" class="mt-1">
      <summary class="cursor-pointer text-gray-400">
        Is one of its other mods bad for you?
      </summary>
      <p v-for="o in way.others" :key="o.ref" class="py-0.5 text-gray-300">
        {{ o.text }}
        <button :class="$style.mark" class="ml-2" @click="say(o.ref, 'never')">
          Never run it
        </button>
      </p>
    </details>
    <p v-if="pays.length" class="tnum mt-2 text-gray-300" data-test="pays">
      It pays with {{ pays.join(", ") }}.
    </p>
    <p class="tnum mt-1 text-gray-400">{{ fits }}</p>
    <p v-if="sent" class="tnum mt-1 text-gray-400" data-test="commander">
      A commander can run it for you with about
      {{ sent.toLocaleString("en-US") }} Power of troops.
      <button :class="$style.link" @click="toWar">How that works</button>
    </p>
  </section>
</template>

<script setup lang="ts">
// What a waystone has against you, what it pays, and what running it costs you
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig, saveConfig } from "../Config";
import type { MapRule } from "./config";
import { paysOf } from "./maps";
import { go, show } from "./nav";
import { asked } from "./regex";
import { markMod, waystoneFor } from "./my-waystone";
import { useMoney } from "./useMoney";
import { mapPower } from "./war";
import { tierLevel, xpShare } from "./xp";

const props = defineProps<{ item: ParsedItem; ex?: number | null }>();
const { fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const way = computed(() => waystoneFor(cfg.value, props.item));
function hide() {
  asked.value = true;
  go({ tab: "regex" });
}
function say(ref: string, mark: MapRule | null) {
  markMod(cfg.value, ref, mark);
  saveConfig();
}
/** what is too risky for you is fine for an army */
const sent = computed(() => {
  const { tier, tone } = way.value;
  return tier && tone !== "good"
    ? mapPower(tier, props.item.mapDropChance ?? 0, 0)
    : 0;
});
const toWar = () => show({ tab: "farm", view: "paths" }, "war");
const pays = computed(() => paysOf(props.item));
const fits = computed(() => {
  const { slots, tier, revives } = way.value;
  const more = slots < 2 ? "3 mods fit 2" : "6 mods fit 3";
  const level = cfg.value.level;
  return [
    `It takes ${slots || "no"} tablet${slots === 1 ? "" : "s"}${slots < 3 ? `, ${more}` : ""}.`,
    revives != null &&
      `You can come back ${revives > 1 ? `${revives} times` : revives ? "once" : "not at all"}.`,
    tier &&
      level >= 60 &&
      `It gives ${Math.floor(xpShare(level, tierLevel(tier)) * 100)}% of its experience at level ${level}.`,
    props.ex &&
      `Running it uses it up, and you could sell it for about ${fmtEx(props.ex)}.`,
  ]
    .filter(Boolean)
    .join(" ");
});
</script>

<style lang="postcss" module>
.link {
  @apply text-gray-300 underline hover:text-gray-100;
}
.mark {
  @apply text-gray-500 hover:text-gray-100 hover:underline;
}
</style>
