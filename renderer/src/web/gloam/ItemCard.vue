<template>
  <div
    :class="$style.card"
    :data-rarity="card.rarity.toLowerCase()"
    data-test="item-card"
  >
    <header>
      <item-art
        :named="card.rarity === 'Unique' ? card.name : card.base"
        :size="5"
        quiet
        bare
      />
      <p>{{ card.name }}</p>
      <p v-if="card.base && card.base !== card.name">{{ card.base }}</p>
    </header>
    <div v-if="card.numbers.length || card.itemLevel" class="text-gray-400">
      <p v-for="l in card.numbers" :key="l">{{ l }}</p>
      <p v-if="card.itemLevel">Item level {{ card.itemLevel }}</p>
    </div>
    <div v-if="built.length" :class="$style.built">
      <p v-for="(l, i) in built" :key="i">{{ l }}</p>
    </div>
    <div v-if="card.explicits.length" :class="$style.mods">
      <p v-for="(l, i) in card.explicits" :key="i">{{ l }}</p>
    </div>
    <p v-for="f in card.flags" :key="f" class="text-red-400">{{ f }}</p>
    <p
      v-if="!built.length && !card.explicits.length"
      class="py-1 text-gray-500"
    >
      <slot>Its mods are not known.</slot>
    </p>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed } from "vue";
import type { Card } from "./planner";

/** An item laid out as the game shows it */
const props = defineProps<{ card: Card }>();
const built = computed(() => [
  ...props.card.enchants,
  ...props.card.runes,
  ...props.card.implicits,
]);
</script>

<style lang="postcss" module>
.card {
  --line: var(--r-normal);
  @apply rounded bg-gray-900 pb-2 text-center leading-snug;
  border: 1px solid color-mix(in srgb, var(--line) 55%, transparent);
  overflow-wrap: anywhere;

  &[data-rarity="magic"] {
    --line: var(--r-magic);
  }
  &[data-rarity="rare"] {
    --line: var(--r-rare);
  }
  &[data-rarity="unique"] {
    --line: var(--r-unique);
  }
  header {
    @apply font-poe-sc mb-1 px-3 py-1 text-lg leading-tight;
    color: var(--line);
    background: linear-gradient(
      90deg,
      transparent,
      color-mix(in srgb, var(--line) 22%, transparent),
      transparent
    );
  }
  > div {
    @apply mx-3 py-1;
  }
  > div + div {
    border-top: 1px solid color-mix(in srgb, var(--line) 35%, transparent);
  }
}
.built {
  @apply text-gray-300;
}
.mods {
  color: var(--r-magic);
}
</style>
