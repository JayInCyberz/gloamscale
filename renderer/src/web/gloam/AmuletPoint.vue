<template>
  <section v-if="cfg.character?.code && amulet" data-test="amulet-point">
    <h3 class="font-poe-sc text-lg text-gray-100">
      A passive point on your amulet
    </h3>
    <p class="text-gray-300">
      Three Liquid Emotions put a notable from the passive tree on it, however
      far away that is. The order counts. You do it at the Decanter of Madness,
      which opens after the quest Strange Reflection in the endgame.
    </p>
    <p v-if="amulet.corrupted" class="text-ember-400">
      Yours is corrupted, so it can't take another one. This is for your next
      amulet.
    </p>
    <button
      v-if="!trying"
      class="btn-main mt-2"
      data-test="anoint-try"
      @click="start"
    >
      Which point is best for me?
    </button>
    <p v-else-if="failed" class="text-red-400">
      The list could not be loaded. Press Ctrl + R to try again.
    </p>
    <p v-else-if="engine.error" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them on your build, {{ found.left }} to go. This can take a minute.
    </p>
    <template v-else>
      <switched-off />
      <p v-if="found.now" class="tnum text-gray-300">
        Now: {{ found.now.names.join(", ") }},
        {{
          found.now.gain && both(found.now.gain) > SEEN
            ? `worth ${sayGain(found.now.gain)}`
            : "which no number shows"
        }}. A new one takes its place.
      </p>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        <button
          v-for="[id, name] in AIMS"
          :key="id"
          :class="[$style.view, { [$style.on]: aim === id }]"
          :aria-pressed="aim === id"
          @click="aim = id"
        >
          {{ name }}
        </button>
        <label v-if="!ssf" class="ml-2 text-gray-400"
          >Spend at most
          <input
            v-model.number="cfg.budgetEx"
            type="number"
            min="0"
            :class="$style.num"
          />
          ex</label
        >
      </div>
      <p v-if="!rows.length" class="mt-2 text-gray-400">
        None at that price does more than what you have.
      </p>
      <table v-else class="tnum mt-2 w-full">
        <tr
          v-for="r in rows.slice(0, more ? 25 : 5)"
          :key="r.id"
          data-test="anoint-row"
        >
          <td :class="$style.cell">
            <span class="text-gray-100">{{ r.name }}</span>
            <span class="ml-2 text-gray-400">{{
              whole(r.stats).join(", ")
            }}</span>
            <p class="text-gray-300">{{ r.liquids.join(", then ") }}</p>
          </td>
          <td
            :class="$style.cell"
            class="whitespace-nowrap pl-3 text-right text-green-400"
          >
            {{ sayGain(r.gain) }}
          </td>
          <td :class="$style.cell" class="whitespace-nowrap pl-3 text-right">
            {{ r.ex == null ? "" : fmtEx(r.ex) }}
          </td>
        </tr>
      </table>
      <button v-if="rows.length > 5" class="btn mt-2" @click="more = !more">
        {{ more ? "Show fewer" : "Show more" }}
      </button>
      <template v-if="found.blind.length">
        <p class="mt-3 text-gray-400">
          No number can show these, but your skills run on them
        </p>
        <ul>
          <li v-for="b in found.blind" :key="b.id" class="tnum py-0.5">
            <span class="text-gray-100">{{ b.name }}</span>
            <span class="ml-2 text-gray-400"
              >{{ whole(b.stats).join(", ") }}: {{ b.why }}.</span
            >
            {{ b.liquids.join(", then ")
            }}{{ b.ex == null ? "" : `, ${fmtEx(b.ex)}` }}
          </li>
        </ul>
      </template>
      <p class="mt-2 text-gray-400">
        Tried one after the other on your whole build, in place of the one you
        have. Under the best one stand only cheaper ones, and with more to spend
        you may see stronger ones. A point that counts only in some moments,
        such as when you haven't been hit, is counted as if it always did.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { whole } from "./words";
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { type Aim, loadAnoints, pickAnoints, rankAnoints } from "./anoint";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { SEEN } from "./line-gains";
import { playOf } from "./style";
import { useMoney } from "./useMoney";

const AIMS: Array<[Aim, string]> = [
  ["both", "All in all"],
  ["damage", "Damage"],
  ["survival", "Survival"],
];
const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const amulet = computed(() => cfg.value.worn.find((w) => w.slot === "Amulet"));
const trying = shallowRef(false);
const failed = shallowRef(false);
const more = shallowRef(false);
const aim = shallowRef<Aim>("both");
async function start() {
  trying.value = true;
  try {
    await loadAnoints();
  } catch {
    failed.value = true;
  }
}
const found = computed(() =>
  trying.value
    ? rankAnoints(cfg.value, itemEx, ssf.value ? null : cfg.value.budgetEx || 1)
    : { rows: [], blind: [], now: null, left: 0 },
);
const rows = computed(() => pickAnoints(found.value.rows, aim.value));
</script>

<style lang="postcss" module>
.cell {
  @apply border-t border-gray-700 py-1 align-top;
}
.num {
  @apply w-16 rounded border border-gray-700 bg-gray-900 px-1 text-gray-100;
}
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
  &.on {
    @apply bg-gray-700 text-gray-100;
  }
}
</style>
