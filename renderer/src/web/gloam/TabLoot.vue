<template>
  <div class="flex flex-col gap-4">
    <section class="flex items-start gap-6">
      <div>
        <p class="mb-1 text-gray-400">Drops to show</p>
        <div :class="$style.pick" role="group" aria-label="Drops to show">
          <button
            v-for="(b, i) in BASES"
            :key="b.file"
            :aria-pressed="strict === i"
            :class="{ [$style.on]: strict === i }"
            @click="set({ strict: i })"
          >
            {{ b.name }}
          </button>
        </div>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="loot.gear"
            @change="set({ gear: !loot.gear })"
          />
          Highlight rares your build can wear
        </label>
        <p v-if="loot.gear" class="mt-1 leading-snug text-gray-400">
          {{ weapons.join(", ") }}, {{ yours }} pieces{{ ringText }}.
        </p>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="own"
            data-test="loot-own"
            @change="set({ own: !own })"
          />
          Strict: only my class and what sells
        </label>
        <p v-if="own" class="mt-1 max-w-md leading-snug text-gray-400">
          Hides
          {{ theirs ? `pieces with ${theirs} and` : "" }}
          weapons other than {{ list(weapons).toLowerCase() }} unless they could
          sell. Currency under {{ fmtEx(cfg.minSellEx / 2) }} is shown plain.
        </p>
      </div>
      <div class="flex-1" />
      <div class="w-80">
        <p class="mb-1 text-gray-400">
          For
          <b class="text-gray-100">{{ me }}</b>, {{ cls }}, level {{ level }}
        </p>
        <filter-save />
        <label class="mt-2 flex items-start gap-2 leading-snug">
          <input
            type="checkbox"
            :checked="cfg.autoLoot"
            data-test="loot-auto"
            @change="setAuto(!cfg.autoLoot)"
          />
          Write it again when I switch character or gain 5 levels
        </label>
      </div>
    </section>

    <section v-if="!ready" class="text-gray-400">
      Prices have not loaded yet. Check your connection and the league in
      Settings.
    </section>
    <section v-for="(t, i) in groups" v-else :key="t.name">
      <h3 class="mb-1 flex items-baseline gap-2">
        <span class="font-poe-sc text-lg text-gray-100">{{ t.name }}</span>
        <span class="tnum text-gray-500">{{ t.drops.length }}</span>
      </h3>
      <p v-if="!t.drops.length" class="text-gray-500">None right now.</p>
      <ul class="flex flex-wrap gap-1">
        <li
          v-for="d in t.drops.slice(0, open === i ? undefined : 10)"
          :key="d.name"
          class="tnum rounded-sm border px-1.5 leading-snug"
          :style="{
            color: t.text,
            background: t.back,
            borderColor: t.text,
          }"
        >
          {{ d.name }} <b>{{ fmtEx(d.ex) }}</b>
        </li>
        <li v-if="t.drops.length > 10">
          <button class="btn" @click="open = open === i ? null : i">
            {{ open === i ? "Fewer" : `${t.drops.length - 10} more` }}
          </button>
        </li>
      </ul>
    </section>

    <p class="leading-snug text-gray-500">
      Every other drop follows NeverSink's filter, and drops neither knows stay
      visible. A filter can't tell what an unidentified item rolled, so check
      what it shows you.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { LootConfig } from "./config";
import { BASES } from "./loot";
import FilterSave from "./FilterSave.vue";
import { charRows, titleOf } from "./profiles";
import { useLoot } from "./use-loot";
import { useMoney } from "./useMoney";

const {
  cfg,
  loot,
  level,
  strict,
  own,
  cls,
  weapons,
  not,
  short,
  tiers,
  drops,
  ready,
} = useLoot();
const { fmtEx } = useMoney();
usePoeninja().queuePricesFetch();

const open = shallowRef<number | null>(null);
const groups = computed(() =>
  (tiers.value ?? []).map((t, i) => ({
    ...t,
    drops: drops.value.filter((d) => d.tier === i),
  })),
);
const ringText = computed(() =>
  short.value.length
    ? `, and rings with ${short.value.join(" or ")} resistance`
    : "",
);
const NAMES = {
  armour: "armour",
  evasion: "evasion",
  es: "energy shield",
} as const;
const list = (words: string[]) => words.join(" or ");
const yours = computed(() =>
  (["evasion", "es", "armour"] as const)
    .filter((d) => !not.value.includes(d))
    .map((d) => NAMES[d])
    .join(" and "),
);
const theirs = computed(() => list(not.value.map((d) => NAMES[d])));

const rows = computed(() => charRows(cfg.value));
const me = computed(() => titleOf(rows.value.find((r) => r.now)!));
function set(change: Partial<LootConfig>) {
  Object.assign(loot.value, change);
  saveConfig();
}
function setAuto(on: boolean) {
  cfg.value.autoLoot = on;
  saveConfig();
}
</script>

<style lang="postcss" module>
.pick {
  @apply inline-flex overflow-hidden rounded border border-gray-700;
  button {
    @apply px-3 py-1.5 leading-none text-gray-400;
    &:hover {
      @apply text-gray-100;
    }
    &.on {
      @apply bg-gray-700 text-gray-100;
    }
  }
}
</style>
