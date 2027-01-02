<template>
  <div class="page-cols flex flex-col gap-4">
    <div class="flex flex-col gap-4">
      <section class="flex items-start gap-6">
        <div>
          <label class="flex items-center gap-2 text-gray-100">
            Only light up what can be worth
            <input
              type="number"
              min="0"
              step="1"
              :value="minEx"
              :class="$style.min"
              class="tnum"
              data-test="loot-min"
              @change="
                set({
                  minEx: Math.max(
                    0,
                    Math.round(
                      Number(($event.target as HTMLInputElement).value) || 0,
                    ),
                  ),
                })
              "
            />
            exalted or more
          </label>
          <p class="mb-4 mt-1 max-w-md leading-snug text-gray-400">
            <template v-if="minEx"
              >Useful orbs, runes and other stackables under it stay in small
              text, without sound or beam. Tablets and uniques always show,
              cheap uniques small and silent. White Heavy and Utility Belts
              always light up. Scrolls of Wisdom, shards and cheap gear are
              gone. In maps, gear shows only with the best chance to get
              there.</template
            >
            <template v-else
              >Off. NeverSink's filter decides about gear and junk.</template
            >
          </p>
          <p class="mb-1 text-gray-400">
            {{ minEx ? "Everything else, and the campaign" : "Drops to show" }}
          </p>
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
          <label v-if="!cls" class="mt-3 block" data-test="loot-class">
            <span class="text-gray-100">Which class do you play?</span>
            <select
              class="ml-2"
              :class="$style.min"
              style="width: auto; text-align: left"
              @change="setClass(($event.target as HTMLSelectElement).value)"
            >
              <option value="">Not said yet</option>
              <option v-for="c in CLASSES" :key="c">{{ c }}</option>
            </select>
            <span class="mt-1 block max-w-md leading-snug text-gray-400"
              >Then the filter can light up rares for you and hide gear of other
              classes. Until then it does neither.</span
            >
          </label>
          <template v-else>
            <label class="mt-3 flex items-center gap-2">
              <input
                type="checkbox"
                :checked="loot.gear"
                @change="set({ gear: !loot.gear })"
              />
              Highlight rares your build can wear
            </label>
            <p
              v-if="loot.gear"
              class="mt-1 max-w-md leading-snug text-gray-400"
            >
              {{ weapons.join(", ") }}, {{ yours }} pieces{{ ringText }}.
              <span v-if="wantedText" data-test="loot-wanted">{{
                wantedText
              }}</span>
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
              weapons other than {{ list(weapons).toLowerCase() }} unless they
              could sell.
            </p>
          </template>
        </div>
        <div class="flex-1" />
        <div class="w-80 shrink-0">
          <p class="mb-1 text-gray-400">
            For
            <b class="text-gray-100">{{ me }}</b><template
              v-if="cls && cls !== me"
              >, {{ cls }}</template
            >, level {{ level
            }}<template v-if="cfg.guide">, {{ cfg.guide.name }}</template>
          </p>
          <build-pick class="mb-2" />
          <filter-save />
          <label class="mt-2 flex items-start gap-2 leading-snug">
            <input
              type="checkbox"
              :checked="cfg.autoLoot"
              data-test="loot-auto"
              @change="setAuto(!cfg.autoLoot)"
            />
            Write it again by itself when I switch character or build, gain 5
            levels, set a price, or drops change value
          </label>
        </div>
      </section>

      <your-prices />
    </div>
    <div class="flex flex-col gap-4">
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
              borderColor: t.edge,
            }"
          >
            <item-art :named="d.name" :size="1.3" quiet bare />
            {{ d.name }} <b>{{ fmtEx(d.ex) }}</b><template v-if="d.inChaos">
              in chaos</template
            >
          </li>
          <li v-if="t.drops.length > 10">
            <button class="btn" @click="open = open === i ? null : i">
              {{ open === i ? "Fewer" : `${t.drops.length - 10} more` }}
            </button>
          </li>
        </ul>
      </section>

      <p class="leading-snug text-gray-500">
        <template v-if="minEx"
          >A filter can't tell what an unidentified item rolled, or which unique
          it is. So gear shows by its hidden tier: 4 or 5 of 5 on the best
          bases, 5 on others you can wear. A unique lights up when the dearest
          one on its base gets there. "In chaos" means it only brings that much
          when you ask chaos for it on the exchange, going by the trades of the
          last hours. Save again every day or two, prices move fast.</template
        >
        <template v-else
          >Every other drop follows NeverSink's filter, and drops neither knows
          stay visible. A filter can't tell what an unidentified item rolled, so
          check what it shows you.</template
        >
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, shallowRef, watch } from "vue";
import { saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { LootConfig } from "./config";
import BuildPick from "./BuildPick.vue";
import { CLASSES } from "./kit";
import { BASES } from "./loot";
import FilterSave from "./FilterSave.vue";
import YourPrices from "./YourPrices.vue";
import { charRows, editChar, titleOf } from "./profiles";
import { useLoot } from "./use-loot";
import { useMoney } from "./useMoney";

const {
  cfg,
  loot,
  level,
  strict,
  minEx,
  own,
  cls,
  weapons,
  not,
  short,
  wanted,
  tiers,
  drops,
  ready,
  lookAtCoins,
} = useLoot();
const { fmtEx } = useMoney();
usePoeninja().queuePricesFetch();
watch(ready, (now) => now && lookAtCoins(), { immediate: true });

const open = shallowRef<number | null>(null);
const groups = computed(() =>
  (tiers.value ?? []).map((t, i) => ({
    ...t,
    drops: drops.value.filter((d) => d.tier === i),
  })),
);
const ringText = computed(() =>
  short.value.length
    ? `, and rings with ${short.value.join(", ").replace(/, ([^,]*)$/, " or $1")} resistance`
    : "",
);
const wantedText = computed(() => {
  const { uniques, bases, crafts, special, listed } = wanted.value;
  return [
    uniques.length && `uniques on ${uniques.join(", ")}`,
    special &&
      `in any rarity the weapon that does most for your build: ${special.join(", ")}`,
    bases.length && `white bases of item level 80 or more: ${bases.join(", ")}`,
    crafts &&
      `white bases you picked to craft on, of item level ${crafts.level} or more: ${crafts.bases.join(", ")}`,
    listed && `what you save up for: ${listed.join(", ")}`,
  ]
    .filter(Boolean)
    .map((t, i) => (i ? `Also ${t}.` : `For your build too: ${t}.`))
    .join(" ");
});
const NAMES = {
  armour: "armour",
  evasion: "evasion",
  es: "energy shield",
} as const;
const list = (words: string[]) =>
  words.join(", ").replace(/, ([^,]*)$/, " or $1");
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
function setClass(className: string) {
  editChar(cfg.value, cfg.value.charId, { className });
  saveConfig();
}
function setAuto(on: boolean) {
  cfg.value.autoLoot = on;
  saveConfig();
}
</script>

<style lang="postcss" module>
.min {
  @apply w-16 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-right text-gray-100;
}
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
