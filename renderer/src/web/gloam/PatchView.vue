<template>
  <div class="flex flex-col gap-6" data-test="patch">
    <section>
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 class="font-poe-sc text-lg text-gray-100">
          {{ patch ? `Patch ${patch}` : "What a patch changed for you" }}
        </h3>
        <span v-if="kept" class="tnum text-gray-400"
          >{{ sayDay(day) }}, the game is at {{ kept.now.version }}</span
        >
        <button class="btn" :disabled="busy" @click="check">
          {{ busy ? "Reading…" : kept ? "Look again" : "Read the game's data" }}
        </button>
      </div>
      <p v-if="error" class="mt-1 text-red-400">{{ error }}</p>
      <p v-if="!kept && !error" class="mt-1 text-gray-400">
        {{
          busy
            ? "Reading what the game says about every gem and passive. That takes up to a minute after a patch."
            : "It compares every gem and passive before and after the patch, and shows the ones you use first."
        }}
      </p>
      <template v-if="kept">
        <p
          class="mt-1 text-xl leading-tight text-gray-100"
          data-test="patch-sum"
        >
          {{ summary }}
        </p>
        <p v-if="!kept.before" class="text-gray-400">
          There is nothing older to compare with yet. From the next patch on,
          the changes show up here.
        </p>
        <p v-else-if="!known" class="text-gray-400">
          <button
            class="underline hover:text-gray-100"
            @click="go({ tab: 'character', view: 'fix' })"
          >
            Read in your character
          </button>
          or follow a build, and this shows what changed for you.
        </p>
        <change-list :changes="forYou" class="mt-2" data-test="patch-mine" />
      </template>
    </section>

    <section v-if="kept && todo.length">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">After this patch</h3>
      <button
        v-for="t in todo"
        :key="t.title"
        :class="$style.todo"
        @click="go(t.to)"
      >
        <span class="min-w-0 flex-1">
          <span class="block text-gray-100">{{ t.title }}</span>
          <span class="block text-gray-400">{{ t.why }}</span>
        </span>
        <i class="fas fa-chevron-right text-xs text-gray-600" />
      </button>
    </section>

    <section class="flex flex-col gap-2">
      <h3 class="font-poe-sc text-lg text-gray-100">
        The patch notes, only what matters to you
      </h3>
      <p class="text-gray-400">
        Uniques, farms and orbs aren't in that data. Copy the
        <a
          class="underline hover:text-gray-100"
          href="https://www.pathofexile.com/forum/view-forum/2212"
          target="_blank"
          rel="noopener"
          >official patch notes</a
        >
        and paste them here to see the lines about what you use.
      </p>
      <textarea
        v-model="notes"
        rows="3"
        placeholder="Paste the patch notes"
        class="rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100"
        data-test="patch-notes"
      />
      <template v-if="notes.trim()">
        <p v-if="!found.length" class="text-gray-300">
          Nothing in there names what you use, wear, farm or keep.
        </p>
        <div v-for="g in groups" :key="g" data-test="patch-group">
          <p class="text-gray-400">{{ g }}</p>
          <ul>
            <li
              v-for="n in found.filter((x) => x.group === g)"
              :key="n.line"
              :class="$style.note"
            >
              {{ n.line }}
            </li>
          </ul>
        </div>
      </template>
    </section>

    <section v-if="kept">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
        How fresh this app's own data is
      </h3>
      <table class="tnum w-full">
        <tbody>
          <tr v-for="p in parts" :key="p.name" :class="$style.row">
            <td class="text-gray-100">
              {{ p.name }}
              <span class="block text-gray-500">{{ p.use }}</span>
            </td>
            <td
              class="text-right"
              :class="p.state === 'old' ? 'text-ember-400' : 'text-gray-300'"
            >
              {{ p.say }}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-1 text-gray-500">
        Older data isn't always wrong, because a patch changes only a part.
        Updates to this app bring newer data. Prices, trade searches and the
        base of the loot filter are always read fresh.
      </p>
    </section>

    <details v-if="others.length || fresh.length">
      <summary class="cursor-pointer text-gray-300 hover:text-gray-100">
        Everything else that changed ({{ others.length + fresh.length }})
      </summary>
      <p v-if="fresh.length" class="mt-2 text-gray-300">
        New gems: {{ fresh.join(", ") }}.
      </p>
      <change-list :changes="others" class="mt-2" />
    </details>
    <p v-if="kept" class="text-gray-500">
      Gems are compared at level 20, passives by their raw numbers. Changes
      without a number or a text, such as fixed bugs, don't show. The data is
      read from the game's files by the
      <a
        class="underline hover:text-gray-100"
        href="https://github.com/repoe-fork/poe2"
        target="_blank"
        rel="noopener"
        >RePoE project</a
      >.
    </p>
  </div>
</template>

<script setup lang="ts">
// What the last game update did to your build, and what is out of date here
import { computed, onMounted, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import { Host } from "../background/IPC";
import { ATLAS_SOURCES } from "./atlas";
import { PATH_SOURCES } from "./endgame";
import { BOSS_SOURCES } from "./bosses";
import ChangeList from "./ChangeList.vue";
import { COACH_SOURCES } from "./coach";
import { FARMS, SOURCES } from "./farms";
import { useFarms } from "./use-farms";
import { go, type Place } from "./nav";
import { agedOf, Part, readNotes, Term } from "./patch";
import { classNow } from "./profiles";
import { useLedger } from "./use-ledger";
import { usePatch } from "./use-patch";

const {
  kept,
  patch,
  day,
  busy,
  error,
  mine,
  forYou,
  others,
  fresh,
  check,
  saw,
} = usePatch();
const cfg = computed(() => AppConfig().gloam);
const { tabs } = useLedger();
const farms = useFarms();
onMounted(() => {
  if (!kept.value && Host.isBrowserTab) check();
});
watch(kept, (k) => k && saw(), { immediate: true });

const known = computed(
  () => mine.value.gems.size > 0 || mine.value.passives.size > 0,
);
const summary = computed(() => {
  if (!kept.value?.before) return "This is the first look.";
  const n = forYou.value.length;
  if (!known.value) {
    return others.value.length === 1
      ? "1 gem or passive changed."
      : `${others.value.length} gems and passives changed.`;
  }
  return n
    ? `${n} thing${n === 1 ? "" : "s"} you use changed.`
    : `None of your ${[
        mine.value.gems.size &&
          `${mine.value.gems.size} gem${mine.value.gems.size === 1 ? "" : "s"}`,
        mine.value.passives.size &&
          `${mine.value.passives.size} passive${mine.value.passives.size === 1 ? "" : "s"}`,
      ]
        .filter(Boolean)
        .join(" and ")} changed.`;
});
const sayDay = (d: string) =>
  new Date(`${d}T12:00`).toLocaleDateString([], {
    day: "numeric",
    month: "long",
  });

const todo = computed(() => {
  const from = Date.parse(day.value);
  const c = cfg.value;
  const out: Array<{ title: string; why: string; to: Place }> = [];
  if (c.character && c.character.importedAt < from)
    out.push({
      title: "Read in your character again",
      why: "Your numbers here are from before the patch.",
      to: { tab: "character", view: "fix" },
    });
  if (c.loot.saved && c.loot.saved.at < from)
    out.push({
      title: "Save the loot filter again",
      why: "New items may be missing from the one in your game's folder.",
      to: { tab: "loot" },
    });
  if (c.follow && c.follow.checkedAt < from)
    out.push({
      title: "See if the build you follow changed",
      why: "Guides are often redone in the days after a patch.",
      to: { tab: "character", view: "build" },
    });
  if (forYou.value.some((x) => x.kind === "passive"))
    out.push({
      title: "Look at your passive tree",
      why: "Points of yours give something else now.",
      to: { tab: "tree" },
    });
  return out;
});

// ---- the notes
const notes = shallowRef("");
const terms = computed((): Term[] => {
  const c = cfg.value;
  const farm = FARMS.find((f) => f.id === c.atlas.farm) ?? farms.value[0].farm;
  const of = (group: string, words: Array<string | undefined>): Term[] =>
    words.flatMap((word) => (word ? [{ group, word }] : []));
  return [
    ...of("Your skills and supports", [
      // "Rapid Attacks II" is often only named by its family
      ...[...mine.value.gems.keys()].flatMap((g) => [
        g,
        g.replace(/ (I|II|III|IV|V)$/, ""),
      ]),
    ]),
    ...of("Your class", [
      c.character?.ascendancy,
      classNow(c),
      ...(classNow(c) === "Shadow" ? ["Darkness", "Shade", "Glory"] : []),
    ]),
    ...of("What you wear", [
      ...c.worn.filter((w) => w.rarity === "Unique").map((w) => w.name),
      ...c.worn.map((w) => w.base),
      ...c.worn.filter((w) => w.slot.includes("hand")).map((w) => w.category),
    ]),
    ...of("What you farm", [
      ...[
        "Essence",
        "Expedition",
        "Abyss",
        "Breach",
        "Ritual",
        "Trial of Chaos",
      ].filter((w) => farm?.name.includes(w)),
      "Waystone",
      "Tablet",
    ]),
    ...of("What you save for or keep", [
      ...c.goals.map((g) => g.name),
      ...tabs.value.flatMap((t) => t.list.map((r) => r.name)),
    ]),
  ];
});
const found = computed(() => readNotes(notes.value, terms.value));
const groups = computed(() => [...new Set(found.value.map((n) => n.group))]);

// ---- this app's data
const dates = (s: Record<string, { date: string }>) =>
  Object.values(s).map((x) => x.date);
const PARTS: Part[] = [
  {
    name: "Items and mods",
    use: "Reading and price checking items",
    dates: ["2026-12-29"],
  },
  {
    name: "Passive tree and damage rules",
    use: "Your next points, damage and survival",
    dates: ["2026-12-30"],
  },
  {
    name: "Gems, jewels and crafting",
    use: "What to buy next, and what a craft costs",
    dates: ["2026-12-30"],
  },
  {
    name: "Atlas tree",
    use: "Your next atlas points",
    dates: dates(ATLAS_SOURCES),
  },
  {
    name: "Endgame paths",
    use: "What to focus on, masters and hives",
    dates: dates(PATH_SOURCES),
  },
  { name: "Where to farm", use: "Farms and tablets", dates: dates(SOURCES) },
  {
    name: "How to play",
    use: "Skill order and swaps",
    dates: dates(COACH_SOURCES),
  },
  { name: "Boss sheets", use: "Deadly attacks", dates: dates(BOSS_SOURCES) },
];
const parts = computed(() => PARTS.map((p) => agedOf(p, day.value)));
</script>

<style lang="postcss" module>
.todo {
  @apply flex w-full items-center gap-3 border-t border-gray-700 px-1 py-2 text-left leading-snug;
  &:hover {
    @apply bg-gray-900;
  }
}
.note {
  @apply border-t border-gray-700 py-1 leading-snug text-gray-100;
}
.row td {
  @apply border-t border-gray-700 py-1 pr-3 align-top;
  &:last-child {
    @apply pr-0;
  }
}
</style>
