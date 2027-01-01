<template>
  <section v-if="shown" data-test="coin-ranks">
    <h3 class="font-poe-sc text-lg text-gray-100">Prospero's Coins</h3>
    <p class="text-gray-300">
      The ascendancy point Prospero's Blade{{
        no ? ", which you don't have yet," : ""
      }}
      opens two slots, and unique bosses drop coins for you from then on. Each
      has a prefix and a suffix, and comes corrupted, so you can't change it.
      Copy one in the game with your price key, and the app says what it does
      for you.
    </p>
    <ul v-if="worn.length" class="mt-2">
      <li v-for="(c, i) in worn" :key="i" class="flex gap-4 py-1">
        <span class="flex-1 text-gray-100">{{
          whole(c.lines).join(", ")
        }}</span>
        <span class="tnum text-green-400">{{
          c.gain ? sayGain(c.gain) : ""
        }}</span>
      </li>
    </ul>
    <p
      v-if="
        cfg.character?.coins &&
        cfg.character.made == null &&
        worn.length < 2 &&
        !no
      "
      class="text-gray-100"
    >
      {{ worn.length ? "One of your slots is" : "Both slots are" }} empty in the
      code you read in. Any coin beats an empty slot.
    </p>
    <button
      v-if="!trying"
      class="btn-main mt-2"
      data-test="coin-try"
      :disabled="!cfg.character?.code"
      @click="start"
    >
      Which mods are best for me?
    </button>
    <template v-else>
      <p v-if="failed" class="text-red-400">
        The list of mods could not be loaded. Press Ctrl + R to try again.
      </p>
      <p v-else-if="engine.error && found.left" class="text-gray-400">
        {{ sayTrouble() }}
      </p>
      <p v-else-if="found.left || !coinMods.length" class="tnum text-gray-400">
        Trying them on your build{{
          coinMods.length ? `, ${found.left} to go` : ""
        }}.
      </p>
      <template v-else>
        <switched-off />
        <div :class="$style.cols" class="mt-2">
          <div v-for="[side, title] in SIDES" :key="side">
            <h4 class="text-gray-400">{{ title }}</h4>
            <table class="tnum w-full">
              <tr
                v-for="r in best(side)"
                :key="r.lines[0]"
                data-test="coin-row"
              >
                <td :class="$style.cell" class="text-gray-100">
                  {{ whole(r.lines).join(", ") }}
                </td>
                <td
                  :class="$style.cell"
                  class="whitespace-nowrap pl-3 text-right text-green-400"
                >
                  {{ sayGain(r.gain) }}
                </td>
              </tr>
            </table>
          </div>
        </div>
        <button class="btn mt-2" @click="more = !more">
          {{ more ? "Show fewer" : "Show more" }}
        </button>
        <template v-if="feeds.length">
          <p class="mt-3 text-gray-400">
            No number can show these, but your skills run on them
          </p>
          <ul>
            <li v-for="f in feeds" :key="f.lines[0]" class="py-0.5">
              <span class="text-gray-100">{{ whole(f.lines).join(", ") }}</span>
              <span class="text-gray-400"
                >, {{ f.side === "p" ? "prefix" : "suffix" }}: {{ f.why }}</span
              >
            </li>
          </ul>
        </template>
      </template>
      <why-box title="How this is worked out" class="mt-2">
        <p>
          Every mod is tried on your whole build with Path of Building's rules,
          one at a time, at the middle of what it can roll since patch 1.0.1.
          Older coins roll lower. The list goes by damage and survival added up.
        </p>
        <p>
          Many suffixes change how you play and have no number, so they aren't
          in the list. Coins with block are left out unless you hold a shield.
        </p>
      </why-box>
    </template>
  </section>
</template>

<script setup lang="ts">
import { whole } from "./words";
import { mySkills } from "./style";
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import {
  cannotWear,
  coinMods,
  feeding,
  loadCoinMods,
  rankCoins,
} from "./prospero";
import { linesGain } from "./line-gains";
import WhyBox from "./WhyBox.vue";

const SIDES = [
  ["p", "Prefixes"],
  ["s", "Suffixes"],
] as const;
const cfg = computed(() => AppConfig().gloam);
const shown = computed(() => cfg.value.character?.ascendancy === "Assassin");
const no = computed(() => cannotWear(cfg.value));
const worn = computed(() =>
  (cfg.value.character?.coins ?? []).map((lines) => ({
    lines,
    gain: linesGain(cfg.value, lines),
  })),
);
const trying = shallowRef(false);
const failed = shallowRef(false);
function start() {
  trying.value = true;
  loadCoinMods().catch(() => (failed.value = true));
}
const found = computed(() =>
  trying.value ? rankCoins(cfg.value) : { rows: [], left: 0 },
);
const more = shallowRef(false);
const best = (side: "p" | "s") =>
  found.value.rows.filter((r) => r.side === side).slice(0, more.value ? 20 : 6);
const feeds = computed(() => feeding(mySkills(cfg.value)));
</script>

<style lang="postcss" module>
.cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
  @apply gap-x-10 gap-y-4;
}
.cell {
  @apply border-t border-gray-700 py-1 align-top;
}
</style>
