<template>
  <div class="flex flex-col gap-5" data-test="coach">
    <template v-if="coach">
      <p class="text-gray-400">
        Eclipse Assassin with daggers.
        {{
          who?.made != null
            ? plays.every((p) => p.steps.every((x) => !x.unread))
              ? ""
              : `Skills you haven't read in are marked. Hold the cursor on a gem and press ${cfg.sheetKey || "the key for your character panel"}, or add all of your guide's under Gems and jewels.`
            : who
              ? "Skills you don't have yet are marked."
              : "Read in your character and it marks what you still miss."
        }}
      </p>
      <div :class="$style.cols">
        <section v-for="p in plays" :key="p.name" :data-test="p.test">
          <h3 class="font-poe-sc text-lg text-gray-100">{{ p.name }}</h3>
          <ol>
            <li v-for="(s, i) in p.steps" :key="i" :class="$style.step">
              <span class="tnum" :class="$style.num">{{ i + 1 }}</span>
              <item-art :named="s.skill" :size="2.25" quiet />
              <div>
                <p>
                  <b :class="s.missing ? 'text-gray-400' : 'text-gray-100'">{{
                    s.skill
                  }}</b>
                </p>
                <p class="text-gray-300">{{ s.do }}</p>
                <p class="text-gray-500">{{ s.why }}</p>
                <p v-if="s.unread" class="text-gray-400">
                  Not read in yet. If you don't have it:
                  {{ s.missing![0].toLowerCase() + s.missing!.slice(1) }}
                </p>
                <p v-else-if="s.missing" class="text-red-400">
                  You don't have it yet. {{ s.missing }}
                </p>
              </div>
            </li>
          </ol>
        </section>
      </div>

      <section>
        <h3 class="font-poe-sc text-lg text-gray-100">Maps and bosses apart</h3>
        <table class="mt-1 w-full" :class="$style.table">
          <tr>
            <th></th>
            <th>Maps</th>
            <th>Bosses</th>
          </tr>
          <tr v-for="d in coach.differ" :key="d.what">
            <td class="text-gray-400">{{ d.what }}</td>
            <td class="text-gray-100">{{ d.maps }}</td>
            <td class="text-gray-100">{{ d.bosses }}</td>
          </tr>
        </table>
        <button class="btn mt-2" @click="go({ tab: 'farm', view: 'bosses' })">
          What each boss does
        </button>
      </section>

      <div :class="$style.cols">
        <section data-test="coach-swap">
          <h3 class="font-poe-sc text-lg text-gray-100">Weapon sets</h3>
          <p class="text-gray-100">{{ coach.swap.title }}</p>
          <p v-for="l in coach.swap.lines" :key="l" class="text-gray-400">
            {{ l }}
          </p>
        </section>
        <section>
          <h3 class="font-poe-sc text-lg text-gray-100">What goes wrong</h3>
          <p v-for="m in coach.mistakes" :key="m.text" class="mb-1">
            <span class="text-gray-100">{{ m.text }}.</span>
            {{ " " }}<span class="text-gray-400">{{ m.why }}</span>
          </p>
        </section>
      </div>

      <p class="text-gray-500">
        From guides read on 30 and 31 December 2026:
        <template v-for="(s, i) in SOURCES" :key="s.url"
          ><template v-if="i">, </template
          ><button class="underline hover:text-gray-100" @click="open(s.url)">
            {{ s.name }}
          </button></template
        >. A patch can change this.
      </p>
    </template>

    <template v-else>
      <template v-if="roles.length">
        <p class="text-gray-100">
          Your skills by the part they play.
          <span class="block text-gray-400"
            >Sorted by the game's own data and in its words. It is no guide: it
            doesn't know the tricks of your build, only what each skill is
            for.</span
          >
        </p>
        <div :class="$style.cols">
          <section v-for="r in roles" :key="r.name" data-test="role">
            <h3 class="font-poe-sc text-lg text-gray-100">{{ r.name }}</h3>
            <p class="text-gray-400">{{ r.how }}</p>
            <div v-for="s in r.skills" :key="s.name" :class="$style.step">
              <item-art :named="s.name" :size="2.25" quiet />
              <div>
                <p>
                  <b class="text-gray-100">{{ s.name }}</b>
                </p>
                <p v-if="s.text" class="text-gray-400">{{ s.text }}</p>
                <p v-if="s.needs" class="text-red-400">
                  You don't hold what it needs: {{ s.needs }}.
                </p>
              </div>
            </div>
          </section>
        </div>
        <button
          class="btn self-start"
          @click="go({ tab: 'farm', view: 'bosses' })"
        >
          What each boss does
        </button>
      </template>
      <p v-else class="text-gray-100">
        Name your skills first, so this page can go by them.
        <span class="block text-gray-400"
          >Pick them here, or paste your poe.ninja link or a Path of Building
          code under What to fix, which brings their supports too.</span
        >
      </p>
      <skill-picker v-if="!who" />
      <section v-if="who?.skills.length">
        <h3 class="font-poe-sc text-lg text-gray-100">Weapon sets</h3>
        <table class="mt-1 w-full" :class="$style.table">
          <tr v-for="r in mySets" :key="r.name">
            <td class="w-40 text-gray-400">{{ r.name }}</td>
            <td class="text-gray-100">{{ r.skills.join(", ") }}</td>
          </tr>
        </table>
      </section>
      <button
        class="btn self-start"
        @click="go({ tab: 'character', view: 'build' })"
      >
        Follow a build
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import SkillPicker from "./SkillPicker.vue";
import { computed } from "vue";
import { AppConfig } from "../Config";
import { COACH_SOURCES, coachFor, setsOf } from "./coach";
import { go } from "./nav";
import { rolesOf } from "./roles";

const SOURCES = Object.values(COACH_SOURCES);
const cfg = computed(() => AppConfig().gloam);
const who = computed(() => cfg.value.character);
const coach = computed(() => coachFor(cfg.value));
const roles = computed(() => rolesOf(cfg.value));
const plays = computed(() => [
  { name: "In maps", steps: coach.value!.maps, test: "coach-maps" },
  { name: "On bosses", steps: coach.value!.bosses, test: "coach-bosses" },
]);
const mySets = computed(() => {
  const s = setsOf(who.value?.skills ?? []);
  return [
    { name: "Set I only", skills: s.one },
    { name: "Set II only", skills: s.two },
    { name: "Either set", skills: s.both },
  ].filter((r) => r.skills.length);
});
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.cols {
  @apply grid items-start gap-x-10 gap-y-5;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
}
.step {
  @apply flex gap-3 border-t border-gray-700 py-2 leading-snug;
}
.num {
  @apply w-5 shrink-0 text-right text-lg leading-tight text-ember-400;
}
.table {
  th {
    @apply pr-4 text-left font-normal text-gray-500;
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
}
</style>
