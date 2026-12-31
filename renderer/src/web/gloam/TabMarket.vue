<template>
  <panes tab="market">
    <template #actions>
      <button class="btn" :disabled="busy" @click="refresh">
        <i class="fas fa-sync-alt" :class="{ 'fa-spin': busy }" /> Refresh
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

const { queuePricesFetch, isLoading } = usePoeninja();
const flips = shallowRef<InstanceType<typeof FlipsView> | null>(null);
const busy = computed(() => isLoading.value || Boolean(flips.value?.busy));
function refresh() {
  queuePricesFetch();
  flips.value?.refresh();
}
</script>
