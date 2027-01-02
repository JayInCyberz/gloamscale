<template>
  <section class="mb-4" data-test="buy-together">
    <h3 class="font-poe-sc text-lg text-gray-100">
      What to buy with your money
    </h3>
    <form class="mb-1 flex flex-wrap items-center gap-2" @submit.prevent="look">
      <label class="text-gray-300"
        >I can spend
        <input
          v-model.number="typed"
          type="number"
          min="1"
          step="any"
          class="tnum mx-1 w-24 rounded border border-gray-700 bg-gray-900 px-2 py-1"
          data-test="together-money"
        />
        exalted in all</label
      >
      <button class="btn-main" data-test="together-go">
        Find the best list
      </button>
    </form>
    <p v-if="!money" class="text-gray-400">
      It tries the best of the table below on your build together, so two things
      that do the same job don't both end up on it.
    </p>
    <p v-else-if="found?.left" class="tnum text-gray-400">
      Trying them together, {{ found.left }} to go.
    </p>
    <p v-else-if="!found?.bundle" class="text-gray-400">
      Nothing in the table below helps you for {{ fmtEx(money) }} or less.
    </p>
    <template v-else>
      <p class="text-gray-100" data-test="together-sum">
        <b>{{ sayGain(found.bundle.gain) }}</b> for about
        {{ fmtEx(found.bundle.ex) }}, with all of this on:
      </p>
      <table class="tnum mt-1 w-full" :class="$style.table">
        <tr>
          <th>Slot</th>
          <th>What</th>
          <th>Its part, among the rest</th>
          <th class="text-right">Price</th>
        </tr>
        <tr
          v-for="r in found.bundle.picks"
          :key="r.pick.id + r.pick.key"
          data-test="together-row"
        >
          <td class="whitespace-nowrap text-gray-400">{{ r.pick.bid.slot }}</td>
          <td class="text-gray-100">
            <item-art
              class="mr-2 inline-block align-middle"
              :named="r.pick.bid.craft ?? r.pick.bid.item ?? r.pick.bid.name"
              :glyph="glyphOfSlot(r.pick.bid.slot)"
              :size="1.75"
            />{{ r.pick.bid.name }}
          </td>
          <td class="text-gray-100">{{ sayGain(r.part) }}</td>
          <td class="whitespace-nowrap text-right text-gray-100">
            {{ r.pick.bid.price }}
            <span v-if="r.pick.again > 0.05" class="block text-gray-400"
              >and {{ fmtEx(r.pick.again) }} for its runes</span
            >
            <button
              v-if="r.pick.bid.link"
              class="block w-full text-right text-gray-400 underline hover:text-gray-100"
              @click="open(r.pick.bid.link!)"
            >
              Trade site
            </button>
          </td>
        </tr>
      </table>
      <p class="mt-2">
        <button
          v-if="!kept"
          class="btn"
          data-test="together-keep"
          @click="keep(found.bundle.picks)"
        >
          Keep this list
        </button>
        <template v-else>
          <span class="text-gray-300"
            >All of it is under Upgrade goals, in this order.</span
          >
          <button
            class="btn ml-2"
            @click="show({ tab: 'character', view: 'goal' })"
          >
            Open it
          </button>
        </template>
      </p>
      <p v-if="found.lack" class="text-ember-400">{{ found.lack }}</p>
      <p class="mt-1 text-gray-500">
        Buy from the top: the most for its price comes first.
        {{ crafts ? "A craft can take less or a lot more than its price. " : ""
        }}{{
          over
            ? "A new piece counts with the same runes as the one it replaces; those stay in the old one, so their price is added. "
            : ""
        }}Each thing costs {{ fmtEx(cfg.budgetEx) }} at most, the budget for one
        piece set further up.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import ItemArt from "@/web/ui/ItemArt.vue";
import { glyphOfSlot } from "@/web/ui/art";
import { AppConfig } from "../Config";
import { type Bid, byThePiece, sayGain } from "./gains";
import { show } from "./nav";
import { useGoals } from "./use-goals";
import { useOffers } from "./use-offers";
import { useMoney } from "./useMoney";

/** The best of "Most for your money" together, for the money you have */
const { fmtEx } = useMoney();
const { have, addTyped, has } = useGoals();
const { bestFor } = useOffers();
const cfg = computed(() => AppConfig().gloam);
const typed = shallowRef<number | "">(
  Math.round(have.value >= 1 ? have.value : (cfg.value.budgetEx || 1) * 3),
);
const money = shallowRef(0);
function look() {
  money.value = Math.max(0, Number(typed.value) || 0);
}
const found = computed(() => (money.value ? bestFor(money.value) : null));
/** the same rune twice in one piece is one line there */
type Rows = Array<{ pick: { bid: Bid; ex: number } }>;
const goalsOf = (rows: Rows) => {
  const all = new Map<string, { bid: Bid; n: number; ex: number }>();
  for (const { bid, ex } of rows.map((r) => r.pick)) {
    const key = `${bid.name}/${bid.slot}`;
    const had = all.get(key);
    all.set(key, { bid, n: (had?.n ?? 0) + 1, ex: (had?.ex ?? 0) + ex });
  }
  return [...all.values()].map(({ bid, n, ex }) => ({
    name: n > 1 ? `${n} × ${bid.name}` : bid.name,
    about: bid.slot,
    amount: Math.round(ex * 10) / 10,
    coin: "exalted" as const,
    link: bid.link,
    art: bid.craft ?? bid.item ?? bid.name,
    // the market price is that of one, and of the rune without an orb
    ...(n === 1 && byThePiece(bid.slot) && !bid.about && { live: bid.name }),
  }));
};
const keep = (rows: Rows) => addTyped(...goalsOf(rows));
const kept = computed(() =>
  goalsOf(found.value?.bundle?.picks ?? []).every((g) => has(g.name, g.about)),
);
const open = (link: string) => window.open(link);
const crafts = computed(() =>
  found.value?.bundle?.picks.some((p) => p.pick.bid.craft),
);
const over = computed(() =>
  found.value?.bundle?.picks.some((p) => p.pick.again > 0.05),
);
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
    @apply border-t border-gray-700 py-1 pr-4 align-middle;
  }
  th:last-child,
  td:last-child {
    @apply pr-0;
  }
}
</style>
