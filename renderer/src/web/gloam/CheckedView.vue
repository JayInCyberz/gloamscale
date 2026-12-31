<template>
  <div class="flex flex-col gap-3">
    <p v-if="!checked.length" class="text-gray-400">
      Items you price check show up here, with a price for each.
    </p>
    <template v-else>
      <filter-bar :by="by" :none="!by.shown.length" />
      <table v-if="by.shown.length" class="tnum w-full" data-test="checked">
        <tbody>
          <tr v-for="c in by.shown" :key="c.key" :class="$style.row">
            <td>
              <span class="flex items-center gap-2">
                <item-art
                  :icon="c.item.info.icon"
                  :category="c.item.category"
                  :rarity="c.item.rarity"
                  :size="1.75"
                /><span class="min-w-0"
                  >{{ c.name }}
                  <span v-if="c.count > 1" class="text-gray-500"
                    >×{{ c.count }}</span
                  >
                  <span v-if="c.mods.length" class="block text-gray-500">{{
                    c.mods.join(", ")
                  }}</span></span
                >
              </span>
            </td>
            <td class="text-gray-400">
              {{ c.call }}{{ c.thin ? ", few to compare" : "" }}
            </td>
            <td class="text-right text-gray-100">
              {{ c.ex == null ? "" : c.listed ? listTag(c.ex) : fmtEx(c.ex) }}
            </td>
            <td class="w-24 whitespace-nowrap text-right">
              <button
                v-if="c.ex != null && c.listed && !onSale(c.key)"
                class="btn mr-2"
                title="You put it up at this price"
                @click="listIt(c)"
              >
                Listed
              </button>
              <button
                title="Remove"
                class="text-gray-600 hover:text-gray-200"
                @click="forget(c.key)"
              >
                <i class="fas fa-times" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="flex items-center gap-3">
        <p class="tnum flex-1 text-gray-300">
          {{ sum.count }} to sell, about {{ fmtEx(sum.ex) }} together
        </p>
        <button class="btn" @click="checked = []">Clear list</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
// What you price checked today, and one press to say you put it up
import ItemArt from "../ui/ItemArt.vue";
import { computed } from "vue";
import FilterBar from "./FilterBar.vue";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { useLeagues } from "../background/Leagues";
import { toListPrice } from "./build";
import { Checked, checked, forget, worthOf } from "./checked";
import { hash } from "./history";
import { kindOf } from "./learn";
import { useSales } from "./use-sales";
import { useMoney } from "./useMoney";

const leagues = useLeagues();
const { fmtEx, listTag, rates } = useMoney();
const { open, saw } = useSales();
const by = useFilter(
  "checked",
  () => checked.value,
  (c) => ({
    name: c.name,
    type: typeOfItem(c.name, c.item.info.refName),
    mods: c.mods,
    also: c.call,
  }),
);
const sum = computed(() => worthOf(by.shown));
const onSale = (key: string) => open.value.some((s) => s.key === hash(key));
function listIt(c: Checked) {
  const { amount, currency } = toListPrice(c.ex!, rates());
  saw({
    key: hash(c.key),
    name: c.name,
    mods: c.mods,
    amount,
    currency,
    ex: c.ex!,
    league: leagues.selectedId.value,
    ...(c.est && { est: c.est, thin: c.thin, kind: kindOf(c.item) }),
  });
}
</script>

<style lang="postcss" module>
.row td {
  @apply border-t border-gray-700 py-1;
}
</style>
