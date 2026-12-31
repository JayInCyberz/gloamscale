<template>
  <section v-if="list.length" data-test="combine">
    <h3 class="font-poe-sc text-lg text-gray-100">Put together and sell</h3>
    <p class="text-gray-400">
      These bring more in one piece than their parts cost, today and nearly
      every day of the past week. You do the combining in between.
    </p>
    <ul class="tnum">
      <li
        v-for="c in list"
        :key="c.to"
        :class="$style.row"
        data-test="combine-row"
      >
        <item-art :named="c.to" :size="2.25" />
        <div class="min-w-0 flex-1">
          <p class="text-gray-100">
            {{
              c.from
                .map((f) => `${f.n > 1 ? `${f.n} × ` : ""}${f.name}`)
                .join(" and ")
            }}
            <i class="fas fa-arrow-right mx-1 text-xs text-gray-500" />
            {{ c.to }}
          </p>
          <p class="text-gray-300">
            Costs about {{ ex(c.cost) }}, sells for about {{ ex(c.brings) }}.
            {{
              c.times > 1
                ? `Your money covers ${c.times} at a time.`
                : c.times || !hasMoney
                  ? ""
                  : "Too much of your money for one deal."
            }}
          </p>
          <p class="text-gray-500">
            Put together {{ c.where }}.
            {{
              c.held < c.of
                ? `It paid on ${c.held} of the last ${c.of} days.`
                : ""
            }}
          </p>
        </div>
        <p class="shrink-0 text-right">
          <span
            class="block text-lg leading-tight"
            :class="c.times ? 'text-green-400' : 'text-gray-300'"
            >+{{ ex(c.brings - c.cost) }}</span
          >
          <span class="block text-gray-500"
            >{{ Math.round(c.gain * 100) }}% each</span
          >
        </p>
      </li>
    </ul>
    <why-box title="How sure is this?">
      <p>
        Tried on real trades of eight days, December 24 to 31. A Shattered
        Triskelion paid 38 to 56% on each of them, three Liquid Despair 6 to 9%,
        three Liquid Envy 7 to 17% and a stack of 300 Simulacrum Splinters 5 to
        7%.
      </p>
      <p>
        The prices are averages. Order the parts at that price and wait; buying
        what is offered on the spot can cost more than the few percent it
        brings. The gold for three orders comes off too. Try one before you do
        many.
      </p>
    </why-box>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { usePoeninja } from "../background/Prices";
import { combos } from "./combine";
import { useDeals } from "./use-deals";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const { listExchange, dbVersion } = usePoeninja();
const { divToEx, fmtEx } = useMoney();
const { purse } = useDeals();
const hasMoney = computed(() => purse.value.free + purse.value.tied > 0);
const ex = (div: number) => fmtEx(divToEx(div) ?? 0);
const list = computed(() => {
  const divine = divToEx(1);
  if (!divine || !dbVersion.value) return [];
  return combos(listExchange(), purse.value, divine);
});
</script>

<style lang="postcss" module>
.row {
  @apply flex items-start gap-4 border-t border-gray-700 py-2;
}
</style>
