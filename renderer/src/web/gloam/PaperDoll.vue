<template>
  <div>
    <div :class="$style.doll" data-test="doll">
      <button
        v-for="c in cells"
        :key="c.slot"
        :class="[$style.cell, { [$style.picked]: c.slot === selected }]"
        :style="{ gridArea: c.area }"
        :data-rarity="c.card?.rarity.toLowerCase()"
        :aria-label="c.label"
        :aria-pressed="c.slot === selected"
        :data-test="`doll-${c.slot}`"
        @click="pick(c.slot)"
        @mouseenter="point(c, $event)"
        @focus="point(c, $event)"
        @mouseleave="over = null"
        @blur="over = null"
      >
        <item-art
          v-if="c.card"
          :class="$style.art"
          :named="c.card.rarity === 'Unique' ? c.card.name : c.card.base"
          :rarity="c.card.rarity"
          :glyph="glyphFor(c.card, c.slot)"
          :size="c.size"
        />
        <template v-else>
          <item-art
            :glyph="glyphOfSlot(c.slot)"
            :size="c.size * 0.75"
            class="opacity-40"
          />
        </template>
        <span
          v-if="c.mark"
          class="tnum"
          :class="[$style.mark, { [$style.done]: c.mark.done }]"
          >{{ c.mark.text }}</span
        >
      </button>
      <div v-if="both" :class="$style.hands">
        <button
          v-for="n in sets"
          :key="n"
          :class="{ [$style.on]: n === hands }"
          :title="`Weapon set ${n}`"
          @click="emit('hands', n)"
        >
          {{ n }}
        </button>
      </div>
    </div>
    <div v-if="over" :class="$style.tip" :style="over.at">
      <item-card :card="over.card" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import ItemArt from "@/web/ui/ItemArt.vue";
import { type Glyph, glyphOf, glyphOfSlot, lookOf } from "@/web/ui/art";
import ItemCard from "./ItemCard.vue";
import { type Card, type Hands, spotsFor } from "./planner";

/** Your gear where the game has it */
const props = defineProps<{
  cards: Record<string, Card | null>;
  /** a few letters in the corner of a slot */
  marks: Record<string, { text: string; done: boolean; say: string }>;
  selected: string;
  hands: Hands;
  /** the weapon sets in use */
  sets: Hands[];
}>();
const emit = defineEmits<{
  (e: "pick", slot: string): void;
  (e: "hands", set: Hands): void;
}>();

const both = computed(() => props.sets.length > 1);
/** rem, by how much room the slot has */
const SIZE: Record<string, number> = {
  main: 11,
  off: 11,
  body: 8.5,
  helmet: 5.6,
  gloves: 5.6,
  boots: 5.6,
  belt: 3,
};
interface Cell {
  slot: string;
  area: string;
  size: number;
  card: Card | null;
  mark?: { text: string; done: boolean; say: string };
  label: string;
}
const cells = computed((): Cell[] =>
  spotsFor(props.hands).map(({ slot, area }) => {
    const card = props.cards[slot] ?? null;
    const mark = props.marks[slot];
    return {
      slot,
      area,
      size: SIZE[area] ?? 3,
      card,
      mark,
      label: [slot, card?.name ?? "empty", mark?.say]
        .filter(Boolean)
        .join(", "),
    };
  }),
);
/** the drawing for when there is no picture */
function glyphFor(card: Card, slot: string): Glyph {
  const g = glyphOf(lookOf(card.base)?.category);
  return g === "item" ? glyphOfSlot(slot) : g;
}

const over = shallowRef<{ card: Card; at: Record<string, string> } | null>(
  null,
);
function pick(slot: string) {
  over.value = null;
  emit("pick", slot);
}
const WIDE = 340;
function point(c: Cell, e: Event) {
  // the one you picked is laid out beside this already
  if (!c.card || c.slot === props.selected) return;
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const right = r.right + 8 + WIDE < window.innerWidth;
  const low = r.top > window.innerHeight / 2;
  over.value = {
    card: c.card,
    at: {
      width: `${WIDE}px`,
      left: `${Math.max(4, right ? r.right + 8 : r.left - 8 - WIDE)}px`,
      ...(low
        ? { bottom: `${window.innerHeight - r.bottom}px` }
        : { top: `${r.top}px` }),
    },
  };
}
</script>

<style lang="postcss" module>
.doll {
  --row: 3.4rem;
  position: relative;
  display: grid;
  width: fit-content;
  grid-template-columns: 6.6rem 3.6rem 6.6rem 3.6rem 6.6rem;
  grid-template-rows: repeat(6, var(--row));
  grid-template-areas:
    "main . helmet . off"
    "main . helmet amulet off"
    "main ring1 body ring2 off"
    "main . body . off"
    "gloves . body . boots"
    "gloves . belt . boots";
  gap: 0.4rem;
  padding: 0.75rem;
  @apply rounded border border-gray-700 bg-gray-800;
}
.cell {
  --line: var(--r-normal);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  @apply rounded border border-gray-700 bg-gray-900;

  &[data-rarity="magic"] {
    --line: var(--r-magic);
  }
  &[data-rarity="rare"] {
    --line: var(--r-rare);
  }
  &[data-rarity="unique"] {
    --line: var(--r-unique);
  }
  &[data-rarity] {
    border-color: color-mix(in srgb, var(--line) 45%, transparent);
    background: radial-gradient(
      circle at 50% 60%,
      color-mix(in srgb, var(--line) 20%, transparent),
      transparent 80%
    );
  }
  &:hover {
    border-color: var(--line);
  }
}
/* the slot itself is the frame */
.art {
  border-color: transparent !important;
  background: none !important;
}
.picked {
  @apply border-ember-500 !important;
  box-shadow: 0 0 0 1px theme("colors.ember.500");
}
.mark {
  position: absolute;
  right: 0.25rem;
  bottom: 0.2rem;
  @apply rounded bg-gray-900 px-1 text-xs leading-tight text-gray-300;
}
.done {
  @apply text-green-400;
}
.hands {
  position: absolute;
  top: 0.75rem;
  left: 7.75rem;
  display: flex;
  width: 3.6rem;
  @apply overflow-hidden rounded border border-gray-700 text-sm;

  button {
    flex: 1;
    @apply py-0.5 text-gray-400;
    &:hover {
      @apply text-gray-100;
    }
  }
  .on {
    @apply bg-gray-700 text-gray-100;
  }
}
.tip {
  position: fixed;
  z-index: 60;
  pointer-events: none;
  filter: drop-shadow(0 4px 12px rgb(0 0 0 / 60%));
}
</style>
