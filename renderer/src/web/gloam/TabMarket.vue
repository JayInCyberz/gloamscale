<template>
  <panes v-model="views.market" :groups="groups">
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
import { Host } from "../background/IPC";
import { usePoeninja } from "../background/Prices";
import AlertsView from "./AlertsView.vue";
import BargainView from "./BargainView.vue";
import CheckedView from "./CheckedView.vue";
import FlipsView from "./FlipsView.vue";
import { PAGES, views } from "./nav";
import Panes from "./Panes.vue";
import PriceList from "./PriceList.vue";
import SellingView from "./SellingView.vue";
import SoldView from "./SoldView.vue";
import StashView from "./StashView.vue";
import TradeView from "./TradeView.vue";
import { useAlerts } from "./use-alerts";
import { useSales } from "./use-sales";

const { open } = useSales();
const { alerts } = useAlerts();
const badges = computed<Record<string, number>>(() => ({
  selling: open.value.filter((s) => s.nudge.act).length,
  alerts: alerts.value.filter((a) => a.hit).length,
}));
const groups = computed(() =>
  PAGES.market.map((g) => ({
    ...g,
    panes: g.panes
      // in a browser that list stands on the item sheet
      .filter((p) => p.id !== "checked" || !Host.isBrowserTab)
      .map((p) => ({ ...p, badge: badges.value[p.id] })),
  })),
);

const { queuePricesFetch, isLoading } = usePoeninja();
const flips = shallowRef<InstanceType<typeof FlipsView> | null>(null);
const busy = computed(() => isLoading.value || Boolean(flips.value?.busy));
function refresh() {
  queuePricesFetch();
  flips.value?.refresh();
}
</script>
