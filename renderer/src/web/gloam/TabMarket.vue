<template>
  <panes tab="market">
    <template #actions>
      <button
        class="btn"
        :disabled="busy"
        title="poe.ninja has new averages about every half hour"
        data-test="market-refresh"
        @click="refresh"
      >
        <i class="fas fa-sync-alt" :class="{ 'fa-spin': busy }" />
        {{ (!busy && said) || "Refresh" }}
      </button>
    </template>
    <template #selling><selling-view /></template>
    <template #sold><sold-view /></template>
    <template #buyers><trade-view /></template>
    <template #checked><checked-view /></template>
    <template #stash><stash-view /></template>
    <template #flips><flips-view ref="flips" /></template>
    <template #bargains><bargain-view /></template>
    <template #prices><price-list /></template>
    <template #movers><price-list trends /></template>
    <template #alerts><alerts-view /></template>
  </panes>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { usePoeninja } from "../background/Prices";
import AlertsView from "./AlertsView.vue";
import BargainView from "./BargainView.vue";
import CheckedView from "./CheckedView.vue";
import FlipsView from "./FlipsView.vue";
import Panes from "./Panes.vue";
import PriceList from "./PriceList.vue";
import SellingView from "./SellingView.vue";
import SoldView from "./SoldView.vue";
import StashView from "./StashView.vue";
import TradeView from "./TradeView.vue";

const { askForPrices, isLoading } = usePoeninja();
/** said for a moment, so a press never looks ignored */
const said = shallowRef("");
const flips = shallowRef<InstanceType<typeof FlipsView> | null>(null);
const busy = computed(() => isLoading.value || Boolean(flips.value?.busy));
async function refresh() {
  flips.value?.refresh();
  said.value = await askForPrices();
  setTimeout(() => (said.value = ""), 2500);
}
</script>
