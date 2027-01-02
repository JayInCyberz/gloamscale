<template>
  <section v-if="cfg.character?.code && able.length > 1" data-test="compare">
    <button
      v-if="!asked"
      class="btn-main"
      data-test="compare-go"
      @click="begin"
    >
      Which piece is most worth crafting?
    </button>
    <template v-else>
      <h3 class="font-poe-sc text-lg text-gray-100">Most worth crafting</h3>
      <p v-if="left && engine.error" class="text-gray-400">
        {{ sayTrouble() }}
      </p>
      <p v-else-if="left" class="tnum text-gray-400">
        Trying a craft on every piece, {{ left }} to go. This can take a minute.
      </p>
      <p v-else-if="!rows.length" class="text-gray-400">
        No craft that is likely to work makes you clearly stronger than what you
        wear.
      </p>
      <table v-if="rows.length" class="tnum mt-1 w-full" :class="$style.table">
        <tr>
          <th>Piece</th>
          <th>You gain, about</th>
          <th class="text-right">Until one works</th>
          <th class="text-right">For your money</th>
        </tr>
        <tr v-for="(r, i) in rows" :key="r.slot" data-test="compare-row">
          <td>
            <button
              class="text-left text-ember-400 underline"
              @click="emit('pick', r.slot)"
            >
              {{ r.slot }}
            </button>
            <span class="block text-gray-400">{{ r.base }}</span>
          </td>
          <td class="text-gray-100">{{ sayGain(r.gain) }}</td>
          <td class="whitespace-nowrap text-right text-gray-100">
            {{ fmtEx(r.ex) }}
          </td>
          <td
            class="text-right"
            :class="i ? 'text-gray-300' : 'text-green-400'"
          >
            {{ sayRate(r.gain, r.ex, rates().divine) }}
          </td>
        </tr>
      </table>
      <p v-if="rows.length" class="mt-1 text-gray-500">
        The average of five crafts that worked, each tried on your whole build.
        Look at the price of a finished one too: press a piece, then Find one.
        {{ left ? "" : sayLeftOut }}
      </p>
      <button
        v-if="!left && toLight.length"
        class="btn-main mt-2"
        data-test="compare-light"
        @click="light(toLight)"
      >
        Light up white {{ sayList(toLight) }} in my loot filter
      </button>
    </template>
    <p v-if="lit" class="mt-2 text-gray-300" data-test="compare-lit">
      Your loot filter lights up white ones of {{ sayList(lit.bases) }} from
      item level {{ lit.level }}{{ lit.when }}.
      <button
        class="text-gray-400 underline hover:text-gray-100"
        @click="light(null)"
      >
        Stop that
      </button>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { engine, sayTrouble } from "./full-damage";
import { sayGain, sayRate } from "./gains";
import { TREE_ONLY } from "./pieces";
import { useCraftTries } from "./use-craft-tries";
import { useMoney } from "./useMoney";

/** A craft tried on every piece you wear, the best for its price first */
const props = defineProps<{ level: number; basePrice: number }>();
const emit = defineEmits<{ (e: "pick", slot: string): void }>();
const { fmtEx, rates } = useMoney();
const { able, uniques, asked, on, start, stop, left, rows } = useCraftTries();
const cfg = computed(() => AppConfig().gloam);

const from = computed(() =>
  Math.min(100, Math.max(1, Math.round(props.level) || 1)),
);
const begin = () => start({ level: from.value, basePrice: props.basePrice });
// another level or price asks for another look
watch([from, () => props.basePrice], () => stop());

// ---- the bases of the best few, in the loot filter you have
const sayList = (names: string[]) =>
  names.join(", ").replace(/, ([^,]*)$/, " and $1");
const lit = computed(() => {
  const { crafts, saved } = cfg.value.loot;
  if (!crafts) return null;
  const when = saved?.wanted?.includes(JSON.stringify(crafts))
    ? ""
    : cfg.value.autoLoot
      ? ", once it is written again in about a minute"
      : ", once you save it again under Loot";
  return { ...crafts, when };
});
const toLight = computed(() => {
  const { loot } = cfg.value;
  if (!loot.saved || !loot.gear) return [];
  const bases = [...new Set(rows.value.map((r) => r.base))]
    .filter((b) => !TREE_ONLY.has(b))
    .slice(0, 4);
  const same =
    loot.crafts?.level === on.value.level &&
    bases.every((b) => loot.crafts!.bases.includes(b));
  return same ? [] : bases;
});
function light(bases: string[] | null) {
  if (bases) cfg.value.loot.crafts = { bases, level: on.value.level };
  else delete cfg.value.loot.crafts;
  saveConfig();
}

const sayLeftOut = computed(() => {
  const unique = uniques.value;
  const worse = able.value.length - rows.value.length;
  return [
    worse
      ? "Pieces that aren't listed gain nothing clear from a craft, or cost you too much on one side."
      : "",
    unique ? "Uniques are left as they are." : "",
  ]
    .filter(Boolean)
    .join(" ");
});
</script>

<style lang="postcss" module>
.table {
  th {
    @apply pr-4 font-normal text-gray-500;
    &:not(:global(.text-right)) {
      @apply text-left;
    }
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
  @media (max-width: 40rem) {
    th,
    td {
      @apply pr-2;
    }
  }
  th:last-child,
  td:last-child {
    @apply pr-0;
  }
}
</style>
