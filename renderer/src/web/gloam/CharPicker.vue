<template>
  <div ref="box" class="relative" @pointerdown.stop>
    <button
      :class="$style.now"
      :aria-expanded="open"
      title="Your characters"
      data-test="char-now"
      @click="open = !open"
    >
      <span class="truncate text-gray-100">{{ titleOf(me) }}</span>
      <span class="tnum whitespace-nowrap text-gray-400">{{ about(me) }}</span>
      <i
        v-if="asked"
        :class="$style.dot"
        title="A new name in the game's log"
      />
      <i class="fas fa-chevron-down text-xs text-gray-500" />
    </button>
    <div v-if="open" :class="$style.menu" data-test="char-menu">
      <div v-if="asked" :class="$style.ask">
        <p class="text-gray-100">
          The game says {{ asked.name }} ({{ asked.className }}) reached level
          {{ asked.level }}. Is that you?
        </p>
        <div class="mt-1 flex flex-wrap gap-1">
          <button
            v-if="!me.name"
            class="btn"
            data-test="char-me"
            @click="thatsMe(asked)"
          >
            Yes, the one shown now
          </button>
          <button class="btn" data-test="char-new" @click="add(asked)">
            {{ me.name ? "Yes, add it" : "Another one of mine" }}
          </button>
          <button class="btn" @click="notMine(asked.name)">
            No, someone else
          </button>
        </div>
      </div>

      <ul>
        <li v-for="r in rows" :key="r.id" :class="{ [$style.on]: r.now }">
          <form
            v-if="editing === r.id"
            class="flex w-full items-center gap-1 p-1"
            @submit.prevent="keep(r.id)"
          >
            <input
              v-model="name"
              :class="$style.field"
              placeholder="Name in the game"
              aria-label="Name in the game"
              data-test="char-name"
            />
            <select v-model="cls" :class="$style.field" aria-label="Class">
              <option value="">Class</option>
              <option v-for="c in CLASSES" :key="c">{{ c }}</option>
            </select>
            <button class="btn" data-test="char-keep">Save</button>
          </form>
          <template v-else>
            <button
              class="flex min-w-0 flex-1 items-baseline gap-2 p-2 text-left"
              :data-char="r.id"
              @click="pick(r.id)"
            >
              <i
                class="fas fa-check w-3 text-xs"
                :class="r.now ? 'text-ember-500' : 'invisible'"
              />
              <span class="truncate text-gray-100">{{ titleOf(r) }}</span>
              <span class="tnum text-gray-400">{{ about(r) }}</span>
            </button>
            <button :class="$style.small" title="Rename" @click="change(r)">
              <i class="fas fa-pen" />
            </button>
            <button
              v-if="!r.now"
              :class="$style.small"
              :title="gone === r.id ? 'Press again to delete it' : 'Delete'"
              @click="drop(r.id)"
            >
              <span v-if="gone === r.id" class="text-red-400">Sure?</span>
              <i v-else class="fas fa-trash" />
            </button>
          </template>
        </li>
      </ul>

      <form
        v-if="editing === 'new'"
        class="flex flex-wrap items-center gap-1 border-t border-gray-700 p-2"
        @submit.prevent="create"
      >
        <input
          v-model="name"
          :class="$style.field"
          placeholder="Name in the game"
          aria-label="Name in the game"
          data-test="char-name"
        />
        <select
          v-model="cls"
          :class="$style.field"
          aria-label="Class"
          data-test="char-class"
        >
          <option value="" disabled>Class</option>
          <option v-for="c in CLASSES" :key="c">{{ c }}</option>
        </select>
        <input
          v-model.number="level"
          type="number"
          min="1"
          max="100"
          :class="$style.field"
          style="width: 4rem"
          aria-label="Level"
          data-test="char-level"
        />
        <button class="btn" :disabled="!cls" data-test="char-add">Add</button>
      </form>
      <button
        v-else
        class="w-full border-t border-gray-700 p-2 text-left text-gray-300 hover:text-gray-100"
        data-test="char-more"
        @click="change(null)"
      >
        <i class="fas fa-plus mr-2 text-xs" />Add a character
      </button>
      <label
        class="flex items-start gap-2 border-t border-gray-700 p-2 leading-snug text-gray-400"
      >
        <input v-model="AppConfig().readClientLog" type="checkbox" />
        <span
          >Switch by itself when the game says one of them leveled up. Reads the
          game's own log file.</span
        >
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef, watch } from "vue";
import { onClickOutside } from "@vueuse/core";
import { AppConfig } from "../Config";
import { CLASSES } from "./kit";
import { CharRow, titleOf } from "./profiles";
import { useProfiles } from "./use-profiles";

const { rows, me, asked, turnTo, add, thatsMe, notMine, edit, remove } =
  useProfiles();
const open = shallowRef(false);
const box = shallowRef<HTMLElement | null>(null);
onClickOutside(box, () => {
  open.value = false;
});

const about = (r: CharRow) =>
  `${r.name && r.className ? `${r.className} ` : ""}${r.level}`;

const editing = shallowRef<string | null>(null);
const gone = shallowRef("");
const name = shallowRef("");
const cls = shallowRef("");
const level = shallowRef(1);
watch(open, () => {
  editing.value = null;
  gone.value = "";
});

function change(r: CharRow | null) {
  editing.value = r?.id ?? "new";
  name.value = r?.name ?? "";
  cls.value = (r && baseOf(r.id)) ?? "";
  level.value = 1;
}
const baseOf = (id: string) =>
  AppConfig().gloam.chars.find((c) => c.id === id)?.className;
function keep(id: string) {
  edit(id, { name: name.value.trim(), className: cls.value });
  editing.value = null;
}
function create() {
  if (!cls.value) return;
  add({
    name: name.value,
    className: cls.value,
    level: Math.max(1, Math.min(100, Math.round(level.value) || 1)),
  });
  open.value = false;
}
function pick(id: string) {
  turnTo(id);
  open.value = false;
}
function drop(id: string) {
  if (gone.value === id) remove(id);
  gone.value = gone.value === id ? "" : id;
}
</script>

<style lang="postcss" module>
.now {
  max-width: 17rem;
  @apply flex items-baseline gap-2 rounded px-2 py-1.5 leading-none;
  &:hover {
    @apply bg-gray-800;
  }
}
.dot {
  @apply h-2 w-2 shrink-0 self-center rounded-full bg-ember-500;
}
.menu {
  position: absolute;
  top: calc(100% + 0.25rem);
  right: 0;
  z-index: 50;
  width: 24rem;
  cursor: default;
  @apply rounded border border-gray-700 bg-gray-900 text-sm text-gray-200;
  box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.6);

  li {
    @apply flex items-center;
    &:hover {
      @apply bg-gray-800;
    }
  }
}
.on {
  @apply bg-gray-800;
}
.ask {
  @apply border-b border-gray-700 p-2;
}
.small {
  @apply px-2 text-xs text-gray-500;
  &:hover {
    @apply text-gray-100;
  }
}
.field {
  min-width: 0;
  flex: 1;
  @apply rounded border border-gray-700 bg-gray-800 px-2 py-1 text-gray-100;
}
</style>
