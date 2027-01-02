<template>
  <section v-if="cfg.character" data-test="support-ranks">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h3 class="font-poe-sc text-lg text-gray-100">Supports by damage</h3>
      <select
        v-if="choices.length > 1"
        v-model="picked"
        :class="$style.field"
        aria-label="Skill"
        data-test="support-skill"
      >
        <option v-for="s in choices" :key="keyOf(s)" :value="keyOf(s)">
          {{ nameOf(s) }}
        </option>
      </select>
    </div>
    <p v-if="!cfg.character.code" class="text-gray-300">
      Read your character in again under Upgrades, What to fix. Older versions
      didn't keep what this needs.
    </p>
    <p v-else-if="!skill" class="text-gray-400">
      {{
        opened
          ? "None of your skills does damage that can be worked out."
          : engine.error
            ? sayTrouble()
            : "Working it out. The first time takes some seconds."
      }}
    </p>
    <template v-else>
      <template v-if="own.length">
        <p class="mt-1 text-gray-400">
          {{
            cfg.character.made == null || yours
              ? "What yours add now"
              : "What the guide's supports add. The app can't see which ones you use"
          }}
        </p>
        <ul>
          <li
            v-for="s in own"
            :key="s.name"
            :class="$style.row"
            data-test="support-own"
          >
            <item-art :named="s.name" category="Gem" :size="1.75" />
            <span class="flex-1 text-gray-100"
              >{{ s.name
              }}<span
                v-if="s === weakest && own.length > 1"
                class="text-gray-500"
                >, does the least</span
              ><span v-if="noteOf(s)" class="block text-gray-500">{{
                noteOf(s)
              }}</span></span
            >
            <span
              class="tnum"
              :class="s.more > 0.0005 ? 'text-green-400' : 'text-gray-500'"
              >{{ say(s.more) }}</span
            >
          </li>
        </ul>
      </template>
      <p class="mt-3 text-gray-400">
        What others would add{{
          weakest ? `, in a free socket or in place of ${weakest.name}` : ""
        }}
      </p>
      <p v-if="!found" class="text-gray-400">
        Trying every support that fits. This takes some seconds.
      </p>
      <p v-else-if="!parts.length" class="text-gray-100">
        No other support adds damage to it.
      </p>
      <table
        v-for="part in parts"
        v-else
        :key="part.id"
        class="tnum w-full"
        :class="$style.table"
      >
        <caption
          v-if="part.says"
          class="pb-1 pt-4 text-left text-gray-400"
          data-test="support-changes"
        >
          {{
            part.says
          }}
        </caption>
        <thead v-if="weakest">
          <tr class="text-right text-gray-500">
            <th />
            <th>free socket</th>
            <th>in its place</th>
            <th>costs</th>
          </tr>
        </thead>
        <tr v-for="r in part.rows" :key="r.name" :data-test="part.id">
          <td>
            <item-art
              class="float-left mr-2"
              :named="r.name"
              category="Gem"
              :size="2.25"
            />
            <b class="text-gray-100">{{ r.name }}</b>
            <span v-if="r.lineage" class="text-ember-400"> one of a kind</span>
            <span v-if="r.over" class="text-gray-500">
              takes the place of {{ r.over }}</span
            >
            <span
              v-for="c in r.catches"
              :key="c"
              class="block text-ember-400"
              >{{ c }}</span
            >
            <span class="block text-gray-500"
              >{{ textOf(r.name)
              }}{{
                r.mana > 0 ? ` The skill costs ${r.mana}% more mana.` : ""
              }}</span
            >
          </td>
          <td class="whitespace-nowrap text-right text-green-400">
            {{ r.over ? "" : say(r.more) }}
          </td>
          <td
            v-if="weakest"
            class="whitespace-nowrap text-right"
            :class="(r.swap ?? 0) > 0.0005 ? 'text-green-400' : 'text-gray-500'"
          >
            {{ r.swap === undefined ? "" : say(r.swap) }}
          </td>
          <td class="whitespace-nowrap text-right text-gray-300">
            {{ r.ex == null ? "no price yet" : fmtEx(r.ex) }}
            <span v-if="!r.lineage" class="block text-gray-500">{{
              buyOf(r.name)
            }}</span>
          </td>
        </tr>
      </table>
      <button v-if="most > SHORT" class="btn mt-2" @click="more = !more">
        {{ more ? "Show fewer" : `Show ${Math.min(most, LONG)}` }}
      </button>
      <why-box title="How this is worked out" class="mt-2">
        <p>
          The app puts every support that fits {{ nameOf(skill) }} into your
          build, one at a time, and works out the damage with Path of Building's
          rules. You see the lowest tier of those that do the most. Two together
          can do less than their numbers say.
        </p>
        <p>
          The numbers count damage only. A support that makes the skill wait for
          something, stops your hits from freezing or shocking, or takes area or
          life away stands in the second list, unless your build's guide has it
          on this skill. Execute counts for the last 35% of an enemy's life.
          Others that work only in some moments can show less than they give.
        </p>
        <p>
          Supports that aren't cut from an uncut gem are left out, except the
          ones of a kind, which are sold by name.
        </p>
      </why-box>
    </template>
  </section>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, shallowRef } from "vue";
import type { EngineSkill } from "@ipc/engine";
import { AppConfig } from "../Config";
import {
  engine,
  gemAdds,
  nameOf,
  pickSkill,
  skillsOf,
  supportsFor,
  supportsOf,
  totalOf,
  toSwap,
  sayTrouble,
} from "./full-damage";
import { signed } from "./gains";
import { buyOf, textOf, worthHaving } from "./gems";
import { gemTier } from "./guide";
import { SUPPORT_MANA } from "./gem-data";
import { aboutNumber, catchOf, keeps, noCatch, WAITS } from "./support-catch";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const SHORT = 6;
const LONG = 20;
const cfg = computed(() => AppConfig().gloam);
const { itemEx, fmtEx } = useMoney();
const opened = computed(() => skillsOf(cfg.value));
const choices = computed(() =>
  (opened.value?.skills ?? []).filter(
    (s) => totalOf(s, cfg.value) > 0 && !s.once,
  ),
);
const keyOf = (s: EngineSkill) => `${s.group}.${s.active}`;
const chosen = shallowRef("");
const skill = computed(
  () =>
    choices.value.find((s) => keyOf(s) === chosen.value) ??
    (opened.value && pickSkill(opened.value.skills, cfg.value)),
);
const picked = computed({
  get: () => (skill.value ? keyOf(skill.value) : ""),
  set: (key) => {
    chosen.value = key;
  },
});

/** you named the supports of this skill */
const yours = computed(() => {
  const gem = skill.value && (skill.value.gem ?? nameOf(skill.value));
  return cfg.value.character?.skills.some(
    (s) => s.name === gem && s.supports.length > 0,
  );
});
const own = computed(() => supportsOf(cfg.value, skill.value!));
const weakest = computed(() =>
  skill.value ? toSwap(cfg.value, skill.value, own.value) : undefined,
);

const found = computed(() => supportsFor(cfg.value, skill.value!));
const all = computed(() => worthHaving(found.value ?? []));
const more = shallowRef(false);
const rowsOf = (list: typeof all.value) =>
  list.slice(0, more.value ? LONG : SHORT).map((s) => {
    const { family } = gemTier(s.name);
    // the next tier of one you have goes in the same socket
    const over = skill.value!.supports.find(
      (n) => gemTier(n).family === family,
    );
    const off = over ?? weakest.value?.name;
    return {
      ...s,
      over,
      swap: off
        ? gemAdds(cfg.value, skill.value!, { off, on: s.name })
        : undefined,
      ex: itemEx(buyOf(s.name)),
      catches: catchOf(cfg.value, s.name, skill.value!.types),
      mana: SUPPORT_MANA[s.name] ?? 0,
    };
  });
const gemOf = computed(() => skill.value!.gem ?? nameOf(skill.value!));
/** those that only add, then those that change how the skill works */
const split = computed(() => {
  const fine = (s: { name: string }) =>
    noCatch(cfg.value, gemOf.value, s.name, skill.value!.types);
  return [all.value.filter(fine), all.value.filter((s) => !fine(s))];
});
const most = computed(() => Math.max(...split.value.map((l) => l.length)));
const parts = computed(() =>
  [
    { id: "support-row", says: "", rows: rowsOf(split.value[0]) },
    {
      id: "support-change-row",
      says: "These change how the skill works, and can break your build. Take one only if you want to play that way",
      rows: rowsOf(split.value[1]),
    },
  ].filter((p) => p.rows.length),
);
const noteOf = (s: { name: string; more: number }) =>
  aboutNumber(cfg.value, s.name) ||
  // what it waits for is there, so its number says it all
  (WAITS[s.name] && s.more >= 0.005
    ? ""
    : keeps(cfg.value, gemOf.value, s.name, s.more));
const say = (n: number) => (Math.abs(n) > 0.0005 ? signed(n) : "no damage");
</script>

<style lang="postcss" module>
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.row {
  @apply flex gap-4 border-t border-gray-700 py-1;
}
.table {
  th {
    @apply py-1 pl-4 font-normal;
  }
  td {
    @apply border-t border-gray-700 py-1 pl-4 align-top leading-snug;
    &:first-child {
      @apply pl-0;
    }
  }
}
</style>
