<template>
  <span
    v-if="!quiet || src"
    :class="[$style.art, { [$style.bare]: bare }]"
    :data-rarity="tone"
    :style="{ '--size': `${size}rem` }"
    aria-hidden="true"
    data-test="item-art"
  >
    <img
      v-if="src"
      :src="src"
      :class="{ [$style.kind]: src !== own }"
      alt=""
      referrerpolicy="no-referrer"
      loading="lazy"
      @error="failed = [...failed, src]"
    />
    <svg v-else viewBox="0 0 32 32"><path :d="GLYPHS[drawn]" /></svg>
  </span>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import {
  Glyph,
  glyphOf,
  GLYPHS,
  hasArt,
  KIND_ART,
  lookOf,
  pictures,
  toneOf,
} from "./art";

const props = withDefaults(
  defineProps<{
    /** finds the rest by its English name */
    named?: string;
    icon?: string | null;
    category?: string | null;
    rarity?: string | null;
    glyph?: Glyph;
    /** rem */
    size?: number;
    /** shows nothing rather than a stand-in */
    quiet?: boolean;
    /** no frame, for in a line of text */
    bare?: boolean;
  }>(),
  {
    named: "",
    icon: "",
    category: null,
    rarity: null,
    glyph: undefined,
    size: 2,
  },
);
const failed = shallowRef<string[]>([]);
const known = computed(() => (props.named ? lookOf(props.named) : null));
const kind = computed(() => props.category || known.value?.category);
const drawn = computed(() => props.glyph ?? glyphOf(kind.value));
const own = computed(() =>
  hasArt(props.icon) ? props.icon : known.value?.icon,
);
/** its own picture, else one of the same kind in grey */
const src = computed(() =>
  pictures.value
    ? [own.value, lookOf(KIND_ART[drawn.value])?.icon]
        .slice(0, props.quiet ? 1 : 2)
        .filter(hasArt)
        .find((s) => !failed.value.includes(s))
    : undefined,
);
const tone = computed(() =>
  toneOf(props.rarity || known.value?.rarity, kind.value),
);
</script>

<style lang="postcss" module>
.art {
  --line: var(--r-normal);
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--size);
  height: var(--size);
  padding: calc(var(--size) * 0.08);
  border: 1px solid color-mix(in srgb, var(--line) 45%, transparent);
  border-radius: 3px;
  background: radial-gradient(
    circle at 50% 60%,
    color-mix(in srgb, var(--line) 30%, transparent),
    transparent 75%
  );
  @apply bg-gray-900;

  &[data-rarity="magic"] {
    --line: var(--r-magic);
  }
  &[data-rarity="rare"] {
    --line: var(--r-rare);
  }
  &[data-rarity="unique"] {
    --line: var(--r-unique);
  }
  &[data-rarity="coin"] {
    --line: var(--r-coin);
  }
  &[data-rarity="gem"] {
    --line: var(--r-gem);
  }

  &.bare {
    padding: 0;
    border: 0;
    background: none;
    vertical-align: -0.2em;
  }

  img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  .kind {
    filter: grayscale(1) brightness(0.75);
    opacity: 0.55;
  }
  svg {
    width: 82%;
    height: 82%;
    fill: color-mix(in srgb, var(--line) 14%, transparent);
    stroke: var(--line);
    stroke-width: 1.6;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
}
</style>
