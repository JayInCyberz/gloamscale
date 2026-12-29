<template>
  <div
    v-if="showing.length"
    :class="$style.toast"
    role="status"
    data-test="alert-toast"
  >
    <i class="fas fa-bell text-lg text-ember-500" />
    <div>
      <p v-for="a in showing" :key="alertKey(a)" class="tnum text-gray-100">
        <b>{{ fullName(a) }}</b> is at {{ fmtEx(a.hit!.ex) }}
        <span class="text-gray-400"
          >{{ a.when === "falls" ? "under" : "over" }} your {{ num(a.amount) }}
          {{ a.currency }}</span
        >
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { alertKey, fullName } from "./alerts";
import { useAlerts } from "./use-alerts";
import { num, useMoney } from "./useMoney";

const { showing } = useAlerts();
const { fmtEx } = useMoney();
</script>

<style lang="postcss" module>
.toast {
  position: absolute;
  z-index: 1000;
  left: 50%;
  top: 14%;
  transform: translateX(-50%);
  pointer-events: none;
  @apply flex items-center gap-3 whitespace-nowrap rounded border border-ember-600 bg-gray-900 px-4 py-2 text-base;
}
</style>
