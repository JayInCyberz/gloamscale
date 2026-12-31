<template>
  <div class="flex flex-col gap-4" data-test="rules-view">
    <div class="flex flex-wrap items-center gap-2">
      <input
        v-model="text"
        type="search"
        :class="$style.field"
        placeholder="Search the rules"
        aria-label="Search the rules"
        data-test="rules-search"
      />
      <button
        v-for="g in GROUPS"
        :key="g"
        :class="[$style.pick, { [$style.on]: !text && g === group }]"
        :aria-pressed="!text && g === group"
        @click="
          text = '';
          group = g;
        "
      >
        {{ g }}
      </button>
    </div>
    <p v-if="!shown.length" class="text-gray-300">
      No rule has those words in it. Try one word, such as armour or crit.
    </p>
    <article
      v-for="r in shown"
      :id="`rule-${r.id}`"
      :key="r.id"
      :class="$style.rule"
      data-test="rule"
    >
      <h3 class="font-poe-sc text-lg text-gray-100">{{ r.name }}</h3>
      <p>{{ r.says }}</p>
      <p v-if="r.example" class="text-gray-400">{{ r.example }}</p>
      <p class="text-gray-100">
        {{ r.so }}
        <span v-if="r.thumb" class="text-gray-400">(A rule of thumb.)</span>
      </p>
      <why-box
        v-if="whyData && r.words.length"
        title="In the game's own words"
      >
        <p v-for="w in r.words" :key="w">
          <b class="text-gray-100">{{ whyData.words[w]?.[0] }}</b>
          <span class="block whitespace-pre-line">{{
            whyData.words[w]?.[1]
          }}</span>
        </p>
      </why-box>
    </article>
    <why-box title="Where this comes from">
      <p>
        The rules are from {{ SOURCES.words }}, and the numbers those leave out
        are from {{ SOURCES.pob }}{{
          whyData ? `, both for patch ${whyData.patch}` : ""
        }}. What to do with a rule, in the brighter line, is this app's advice.
      </p>
    </why-box>
  </div>
</template>

<script setup lang="ts">
// The rules of combat, one group at a time or by a word in them.
import { computed, nextTick, onMounted, shallowRef, watch } from "vue";
import { type Group, RULES, SOURCES } from "./mechanics";
import { wanted } from "./nav";
import { loadWhyData, whyData } from "./why-data";
import WhyBox from "./WhyBox.vue";

const GROUPS = [...new Set(RULES.map((r) => r.group))];
const group = shallowRef<Group>(GROUPS[0]);
const text = shallowRef("");
const shown = computed(() => {
  const words = text.value.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length
    ? RULES.filter((r) => {
        const all = [r.name, r.says, r.so, r.also, r.group]
          .join(" ")
          .toLowerCase();
        return words.every((w) => all.includes(w));
      })
    : RULES.filter((r) => r.group === group.value);
});
onMounted(() => void loadWhyData());

/** opened from the search with one rule in mind */
watch(
  () => wanted.asked,
  async () => {
    const rule = RULES.find((r) => r.id === wanted.rule);
    if (!rule) return;
    wanted.rule = "";
    text.value = "";
    group.value = rule.group;
    await nextTick();
    document
      .getElementById(`rule-${rule.id}`)
      ?.scrollIntoView({ block: "start" });
  },
  { immediate: true },
);
</script>

<style lang="postcss" module>
.rule {
  max-width: 44rem;
  @apply flex flex-col gap-1 border-t border-gray-700 pt-3 text-gray-300;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.pick {
  @apply rounded border border-gray-700 px-3 py-1 text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-400 text-gray-100;
}
</style>
