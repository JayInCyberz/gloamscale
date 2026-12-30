<template>
  <label class="flex items-center gap-1" @pointerdown.stop>
    <span class="sr-only">League</span>
    <select
      v-if="leagues.list.value.length"
      v-model="league"
      :class="$style.pick"
      title="League. Every price follows it."
      data-test="league"
    >
      <option v-for="l in leagues.list.value" :key="l.id" :value="l.id">
        {{ l.text }}
      </option>
      <option
        v-if="!leagues.list.value.some((l) => l.id === league)"
        :value="league"
      >
        {{ league }}
      </option>
    </select>
    <button
      v-else-if="leagues.error.value"
      class="btn whitespace-nowrap"
      title="The trade site did not send the list of leagues"
      @click="leagues.load()"
    >
      Load leagues
    </button>
  </label>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { saveConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";

/** Which league every price is for */
const leagues = useLeagues();
const { queuePricesFetch } = usePoeninja();
const league = computed({
  get: () => leagues.selectedId.value,
  set(id) {
    leagues.selectedId.value = id;
    saveConfig();
    queuePricesFetch();
  },
});
</script>

<style lang="postcss" module>
.pick {
  max-width: 14rem;
  @apply rounded border border-gray-700 bg-gray-800 px-2 py-1 text-gray-200;
}
</style>
