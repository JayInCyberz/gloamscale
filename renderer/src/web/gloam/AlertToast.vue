<template>
  <div
    v-if="showing.length"
    :class="$style.toast"
    role="status"
    data-test="alert-toast"
  >
    <i class="fas fa-bell text-lg text-ember-500" />
    <div>
      <p
        v-for="a in showing"
        :key="alertKey(a) + a.when + a.currency"
        class="tnum text-gray-100"
      >
        <b>{{ fullName(a) }}</b> is at {{ at(a) }}
        <span class="text-gray-400"
          >{{ a.when === "falls" ? "under" : "over" }} your {{ num(a.amount) }}
          {{ a.currency }}</span
        >
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { alertKey, fullName, inWanted } from "./alerts";
import type { PriceAlert } from "./config";
import { useAlerts } from "./use-alerts";
import { num, useMoney } from "./useMoney";

const { showing } = useAlerts();
const { fmtEx, rates } = useMoney();
function at(a: PriceAlert) {
  const it = inWanted(a, a.hit!.ex, rates());
  return it ? `${num(it.amount)} ${it.currency}` : fmtEx(a.hit!.ex);
}
</script>

<style lang="postcss" module>
.toast {
  position: absolute;
  z-index: 1000;
  left: 50%;
  top: 24%;
  transform: translateX(-50%);
  pointer-events: none;
  @apply flex items-center gap-3 whitespace-nowrap rounded border border-ember-600 bg-gray-900 px-4 py-2 text-base;
}
</style>
