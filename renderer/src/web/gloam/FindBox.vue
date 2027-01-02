<template>
  <div
    :class="$style.box"
    class="gs-frame"
    role="dialog"
    aria-label="Search everything"
    data-test="find"
  >
    <label :class="$style.field">
      <i class="fas fa-search text-ember-500" />
      <input
        ref="input"
        v-model="query"
        placeholder="Price, gem, passive, boss, page, or what goes wrong"
        spellcheck="false"
        autocomplete="off"
        role="combobox"
        aria-controls="find-list"
        :aria-expanded="hits.length > 0"
        :aria-activedescendant="hits.length ? `find-${at}` : undefined"
        @keydown="key"
      />
      <kbd>Esc</kbd>
    </label>
    <div v-if="hits.length" :class="$style.found">
      <ul id="find-list" role="listbox" :class="$style.list">
        <li
          v-for="(h, i) in hits"
          :id="`find-${i}`"
          :key="h.id"
          role="option"
          :aria-selected="i === at"
          :class="[$style.hit, { [$style.on]: i === at }]"
          :data-kind="h.kind"
          @mousemove="at = i"
          @click="open(h)"
        >
          <item-art v-if="h.art" :named="h.art" :size="1.75" />
          <span v-else :class="$style.icon"
            ><i class="fas" :class="ICON[h.kind]"
          /></span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-gray-100">{{ h.name }}</span>
            <span class="block text-xs text-gray-500">{{ h.kind }}</span>
          </span>
          <span class="tnum max-w-[9rem] truncate text-right text-gray-200">{{
            h.value
          }}</span>
        </li>
      </ul>
      <section v-if="now" :class="$style.answer" data-test="find-answer">
        <p class="font-poe-sc text-base leading-tight text-gray-100">
          {{ now.name }}
        </p>
        <p v-if="now.value" class="tnum text-lg leading-snug text-ember-400">
          {{ now.value }}
        </p>
        <p
          v-for="line in now.lines"
          :key="line"
          class="mt-1.5 leading-snug text-gray-300"
        >
          {{ line }}
        </p>
        <p class="mt-3 flex flex-wrap gap-2">
          <button v-if="now.to" class="btn" @click="open(now)">
            Open the page
          </button>
          <button
            v-if="now.wear && wears"
            class="btn"
            data-test="find-wear"
            @click="wear(now)"
          >
            Try it on
          </button>
          <button
            v-if="now.ex"
            class="btn"
            data-test="find-save"
            @click="save(now)"
          >
            {{ has(now.name) ? "Saving up for it" : "Save up for it" }}
          </button>
        </p>
      </section>
    </div>
    <p v-else-if="query.trim()" class="px-4 py-3 text-gray-300">
      Nothing by that name.
    </p>
    <div v-else class="px-4 py-3 leading-relaxed text-gray-400">
      <p data-test="find-quick">
        Go to
        <button
          v-for="p in quick"
          :key="p.key"
          :class="$style.try"
          @click="visit(p)"
        >
          {{ p.name }}
        </button>
      </p>
      Try
      <button
        v-for="t in TRY"
        :key="t"
        :class="$style.try"
        @click="
          query = t;
          input?.focus();
        "
      >
        {{ t }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import type { Hit, Kind } from "./find";
import { go, show } from "./nav";
import { useGoals } from "./use-goals";
import { useFind } from "./use-find";
import type { Page } from "./nav";
import { useNav } from "./use-nav";
import { loadSays } from "./says";

loadSays().catch((e) => console.warn("No words on what things do", e));

const emit = defineEmits<{ (e: "close"): void; (e: "opened"): void }>();

const TRY = [
  "whittling",
  "250 ex",
  "arbiter",
  "desecrate",
  "cold resistance",
  "blade of night",
  "my mana runs out",
];
const ICON: Record<Kind, string> = {
  Price: "fa-coins",
  Yours: "fa-user",
  Boss: "fa-skull",
  Farm: "fa-map",
  Path: "fa-map",
  Craft: "fa-hammer",
  Word: "fa-book",
  Tablet: "fa-scroll",
  Campaign: "fa-flag",
  Page: "fa-file",
  Help: "fa-question-circle",
  Gem: "fa-gem",
  Passive: "fa-project-diagram",
};

const { query, hits, looking } = useFind();
const at = shallowRef(0);
const now = computed(() => hits.value[at.value] ?? hits.value[0]);
watch(query, () => {
  at.value = 0;
});

const input = shallowRef<HTMLInputElement | null>(null);
onMounted(() => {
  looking.value = true;
  nextTick(focus);
});
onUnmounted(() => {
  looking.value = false;
});
function focus() {
  input.value?.focus();
  input.value?.select();
}
defineExpose({ focus });

const { add, has } = useGoals();
function save(h: Hit) {
  add({ name: h.name, about: "", ex: h.ex!, live: h.live, art: h.art });
  show({ tab: "character", view: "goal" });
  emit("opened");
}
const wears = computed(() => AppConfig().gloam.worn.length > 0);
function wear(h: Hit) {
  show({ tab: "character", view: "whatif" }, h.wear);
  emit("opened");
}
function open(h: Hit) {
  if (!h.to) return;
  show(h.to, h.show);
  emit("opened");
}
const { quick } = useNav();
function visit(p: Page) {
  go(p.to);
  emit("opened");
}
function key(e: KeyboardEvent) {
  const n = hits.value.length;
  if (e.key === "ArrowDown" && n) at.value = (at.value + 1) % n;
  else if (e.key === "ArrowUp" && n) at.value = (at.value + n - 1) % n;
  else if (e.key === "Enter" && now.value) open(now.value);
  else if (e.key === "Escape") emit("close");
  else return;
  e.preventDefault();
}
</script>

<style lang="postcss" module>
.box {
  width: 46rem;
  max-width: 100%;
  @apply rounded border text-sm text-gray-200;
  box-shadow: 0 1.5rem 4rem rgba(0, 0, 0, 0.75);
}
.field {
  @apply flex items-center gap-3 border-b border-gray-700 px-4 py-3;

  input {
    @apply min-w-0 flex-1 bg-transparent text-lg text-gray-100;
    outline: none !important;
    &::placeholder {
      @apply text-gray-500;
    }
  }
  kbd {
    font: inherit;
    @apply rounded border border-gray-700 px-1.5 text-xs text-gray-500;
  }
}
.found {
  display: grid;
  grid-template-columns: 3fr 2fr;
}
.list {
  max-height: 60vh;
  @apply overflow-y-auto p-1;
}
.hit {
  cursor: pointer;
  border-left: 2px solid transparent;
  @apply flex items-center gap-3 rounded-r px-2 py-1 leading-tight;

  &.on {
    border-left-color: theme("colors.ember.500");
    background: linear-gradient(
      to right,
      rgb(var(--e-500) / 0.16),
      transparent
    );
  }
}
.icon {
  width: 1.75rem;
  @apply shrink-0 text-center text-ember-600;
}
.answer {
  max-height: 60vh;
  @apply overflow-y-auto border-l border-gray-700 p-4;
}
.try {
  @apply ml-2 text-ember-400 underline;
  text-underline-offset: 3px;
}
</style>
