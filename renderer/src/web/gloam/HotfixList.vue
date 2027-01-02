<template>
  <section data-test="hotfixes">
    <h3 class="font-poe-sc text-lg text-gray-100">GGG's notes</h3>
    <p v-if="!notes.length" class="text-gray-400">
      {{
        busy
          ? "Reading the newest ones."
          : failed
            ? "They couldn't be read just now."
            : ""
      }}
      <a
        v-if="failed && !busy"
        class="underline hover:text-gray-100"
        href="https://poe2db.tw/us/news"
        target="_blank"
        rel="noopener"
        >Open the list</a
      >
    </p>
    <p v-else class="text-gray-400">
      Patches and hotfixes, as poe2db keeps them. Lines with a mark name
      something you use, wear, farm or keep.
    </p>
    <div
      v-for="n in all ? notes : notes.slice(0, FIRST)"
      :key="n.id"
      class="mt-2 border-t border-gray-700 pt-1"
      data-test="hotfix"
    >
      <p class="flex flex-wrap items-baseline gap-x-3">
        <a
          class="text-gray-100 hover:underline"
          :href="n.link"
          target="_blank"
          rel="noopener"
          >{{ n.title }}</a
        >
        <span class="text-gray-500">{{ sayDay(n.day) }}</span>
      </p>
      <ul>
        <li
          v-for="l in linesOf(n)"
          :key="l"
          class="py-0.5 leading-snug"
          :class="n.yours.has(l) ? 'text-gray-100' : 'text-gray-400'"
        >
          <i
            v-if="n.yours.has(l)"
            class="fas fa-caret-right mr-1 text-ember-400"
            title="Names something of yours"
          />{{ l }}
        </li>
      </ul>
      <p v-if="n.lines.length > LONG" class="text-gray-500">
        {{
          n.yours.size
            ? `Only the ${n.yours.size} that name something of yours, out of ${n.lines.length} lines.`
            : `Nothing in its ${n.lines.length} lines names something of yours.`
        }}
      </p>
    </div>
    <button
      v-if="!all && notes.length > FIRST"
      class="btn mt-2"
      @click="all = true"
    >
      Show {{ notes.length - FIRST }} older
    </button>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from "vue";
import { LONG, type Notes } from "./hotfix";
import { useNotes } from "./use-notes";

const FIRST = 3;
const all = shallowRef(false);
const { notes, busy, failed } = useNotes();
const linesOf = (n: Notes & { yours: Set<string> }) =>
  n.lines.length > LONG ? n.lines.filter((l) => n.yours.has(l)) : n.lines;
const sayDay = (d: string) =>
  new Date(`${d}T12:00`).toLocaleDateString([], {
    day: "numeric",
    month: "long",
  });
</script>
