<template>
  <div class="flex flex-col gap-5" :class="$style.page" data-test="why-view">
    <header class="flex flex-col gap-2">
      <build-pick v-if="whose === 'guide'" />
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 class="font-poe-sc text-xl text-gray-100">{{ title }}</h3>
        <span v-if="now?.character" class="text-gray-400">
          {{ now.character.ascendancy || now.character.className }}, level
          {{ now.character.level }}
        </span>
        <button
          v-if="guide && cfg.character"
          class="btn ml-auto"
          data-test="why-switch"
          @click="whose = whose === 'guide' ? 'mine' : 'guide'"
        >
          {{
            whose === "guide"
              ? "Explain my own character"
              : "Explain the build I follow"
          }}
        </button>
      </div>
    </header>

    <p v-if="!guide && !cfg.character" class="text-gray-300">
      Pick a build and this page explains it: where its damage comes from, how
      its skills feed each other, and what every support, passive and unique is
      there for.
      <span class="mt-2 flex flex-wrap gap-2">
        <button
          class="btn-main"
          @click="go({ tab: 'character', view: 'ideas' })"
        >
          Builds to try
        </button>
        <button class="btn" @click="go({ tab: 'character', view: 'planner' })">
          Paste a build
        </button>
        <button class="btn" @click="go({ tab: 'character', view: 'fix' })">
          Read in my character
        </button>
      </span>
    </p>
    <p v-else-if="whyFailed || failed" class="text-red-400">
      The game texts could not be loaded.
      <button class="btn ml-1" @click="load">Try again</button>
    </p>
    <p v-else-if="!whyData || !data || !now" class="text-gray-400">
      Reading the build.
    </p>
    <p v-else-if="!style?.main" class="text-gray-300">
      The app knows none of the skills in this build that do damage, so it can't
      say how it works.
    </p>

    <template v-else>
      <section data-test="why-short">
        <h4>In short</h4>
        <div class="flex gap-3">
          <item-art :named="style.main" category="Gem" :size="3" />
          <div :class="$style.text">
            <p v-for="t in short" :key="t">{{ t }}</p>
          </div>
        </div>
      </section>

      <section v-if="feeds.length" data-test="why-feeds">
        <h4>How the skills feed each other</h4>
        <ul class="flex flex-col gap-3">
          <li v-for="f in feeds" :key="f.what + f.to[0]" :class="$style.text">
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <template v-if="!f.loose">
                <span
                  v-for="n in f.from"
                  :key="n"
                  class="flex items-center gap-1 text-gray-100"
                  ><item-art :named="n" :size="1.5" quiet bare />{{ n }}</span
                >
                <span v-if="f.missing" class="text-ember-400"
                  >Nothing here</span
                >
                <b v-if="f.trigger" class="text-ember-400">{{
                  f.from.length > 1 ? "set off" : "sets off"
                }}</b>
                <span v-else class="text-gray-400"
                  >{{ f.from.length > 1 ? "make" : "makes" }}
                  <b class="text-ember-400">{{ thing(f.what) }}</b>, used
                  by</span
                >
              </template>
              <span v-else class="text-gray-400"
                ><b class="text-ember-400">{{ upper(thing(f.what)) }}</b> from
                {{ f.from[0] }}, used by</span
              >
              <span
                v-for="n in f.to"
                :key="n"
                class="flex items-center gap-1 text-gray-100"
                ><item-art :named="n" :size="1.5" quiet bare />{{ n }}</span
              >
            </p>
            <p
              v-if="feeds.find((x) => x.says === f.says) === f"
              class="text-gray-400"
            >
              {{ f.says }}
            </p>
          </li>
        </ul>
      </section>

      <section data-test="why-skills">
        <h4>What each skill is for</h4>
        <article
          v-for="s in shownSkills"
          :key="s.name"
          :class="$style.skill"
          data-test="why-skill"
        >
          <item-art :named="s.name" category="Gem" :size="2.25" />
          <div class="min-w-0 flex-1">
            <p>
              <b class="text-gray-100">{{ s.name }}</b>
              <span class="text-gray-400">{{
                s.role ? `, ${s.role.toLowerCase()}` : ""
              }}</span>
            </p>
            <p :class="$style.text">{{ s.text }}</p>
            <table v-if="s.main && s.supports.length" class="mt-1 w-full">
              <tr v-for="u in s.supports" :key="u.name" :class="$style.row">
                <td>
                  <p class="text-gray-100">
                    {{ u.name
                    }}<span class="text-gray-400">{{
                      u.job ? `, ${u.job.toLowerCase()}` : ""
                    }}</span>
                  </p>
                  <p class="text-gray-400">
                    {{ u.text }}
                  </p>
                </td>
                <td class="tnum text-right">{{ without(u.name) }}</td>
              </tr>
            </table>
            <why-box
              v-else-if="s.supports.length"
              :title="`Supports: ${s.supports.map((u) => u.name).join(', ')}`"
            >
              <p v-for="u in s.supports" :key="u.name">
                <b class="text-gray-100">{{ u.name }}</b>{{
                  u.job ? `, ${u.job.toLowerCase()}` : ""
                }}.
                {{ u.text }}
              </p>
            </why-box>
          </div>
        </article>
        <button
          v-if="skills.length > FEW"
          class="btn mt-2"
          @click="allSkills = !allSkills"
        >
          {{ allSkills ? "Fewer" : `All ${skills.length} skills` }}
        </button>
      </section>

      <section v-if="tree" data-test="why-tree">
        <h4>The passive tree</h4>
        <p :class="$style.text">{{ sayThemes(tree) }}</p>
        <article
          v-for="k in tree.keystones"
          :key="k.id"
          :class="$style.skill"
          data-test="why-keystone"
        >
          <passive-art :node="k.id" :size="2.5" />
          <div class="min-w-0 flex-1" :class="$style.text">
            <p>
              <b class="text-ember-400">{{ k.name }}</b>
              <span class="text-gray-400">, keystone{{ inSet(k.set) }}</span>
            </p>
            <p class="text-gray-400">{{ whole(k.stats).join(". ") }}</p>
            <p>{{ k.why }}</p>
          </div>
        </article>
        <template v-if="tree.ascendancy.length">
          <h5>From the ascendancy</h5>
          <table class="w-full">
            <tr v-for="p in tree.ascendancy" :key="p.id" :class="$style.row">
              <td class="flex gap-2">
                <passive-art :node="p.id" :size="1.75" />
                <span class="min-w-0"
                  ><span class="text-gray-100">{{ p.name }}</span>
                  <span class="block text-gray-400">{{
                    whole(p.stats).join(". ")
                  }}</span></span
                >
              </td>
              <td class="tnum text-right">{{ lost(p) }}</td>
            </tr>
          </table>
        </template>
        <template v-if="notables.length">
          <h5>Big points, the most damage first</h5>
          <table class="w-full">
            <tr
              v-for="p in allPoints ? notables : notables.slice(0, FEW)"
              :key="p.id"
              :class="$style.row"
            >
              <td class="flex gap-2">
                <passive-art :node="p.id" :size="1.75" />
                <span class="min-w-0"
                  ><span class="text-gray-100">{{ p.name }}</span
                  ><span class="text-gray-400">{{ inSet(p.set) }}</span>
                  <span class="block text-gray-400">{{
                    whole(p.stats).join(". ")
                  }}</span></span
                >
              </td>
              <td class="tnum text-right">{{ lost(p) }}</td>
            </tr>
          </table>
          <button
            v-if="notables.length > FEW"
            class="btn mt-2"
            @click="allPoints = !allPoints"
          >
            {{ allPoints ? "Fewer" : `All ${notables.length} of them` }}
          </button>
        </template>
      </section>

      <section
        v-if="gear.uniques.length || gear.common.length"
        data-test="why-gear"
      >
        <h4>The gear</h4>
        <article v-for="u in gear.uniques" :key="u.slot" :class="$style.skill">
          <item-art :named="u.name" rarity="Unique" :size="2.5" />
          <div class="min-w-0 flex-1" :class="$style.text">
            <p>
              <b class="text-gray-100">{{ u.name }}</b><span
                class="text-gray-400"
                >, {{ u.slot }}</span
              >
            </p>
            <p class="text-gray-400">
              {{
                whole(u.lines).join(". ") ||
                "The app doesn't know what this one does."
              }}
            </p>
          </div>
        </article>
        <template v-if="gear.common.length">
          <h5>What the other pieces share</h5>
          <table class="w-full">
            <tr v-for="c in gear.common" :key="c.name" :class="$style.row">
              <td>
                <span class="text-gray-100">{{ c.name }}</span>
                <span class="block text-gray-400">{{ c.why }}</span>
              </td>
              <td class="tnum text-right" :title="c.slots.join(', ')">
                {{ c.slots.length }} pieces
              </td>
            </tr>
          </table>
        </template>
      </section>

      <section v-if="opened" data-test="why-alive">
        <h4>How it stays alive</h4>
        <table class="w-full">
          <tr v-for="l in layers" :key="l.name" :class="$style.row">
            <td>
              <span class="text-gray-100">{{ l.name }}</span>
              <span class="block text-gray-400">{{ l.says }}</span>
            </td>
            <td class="tnum text-right">{{ l.value }}</td>
          </tr>
        </table>
        <p v-if="weakTo(opened.stats)" :class="$style.text" class="mt-1">
          {{ weakTo(opened.stats) }}
        </p>
      </section>
      <p v-else class="text-gray-400" data-test="why-wait">
        {{
          engine.error
            ? "The damage engine can't work this build out, so the numbers are missing."
            : "Working out the numbers. The first time takes some seconds."
        }}
      </p>

      <section v-if="keep.length || free.length" data-test="why-room">
        <h4>What to keep, and where you can play around</h4>
        <div :class="$style.text">
          <p v-if="keep.length">
            It leans on {{ keep.join(", ") }}. Change those and it is another
            build.
          </p>
          <p v-if="free.length">
            It would hardly do less damage without {{ free.join(", ") }}. They
            may be there for comfort or safety, but that is where to try
            something of your own.
          </p>
          <p v-else-if="keep.length && lead !== THORNS">
            Every support on the main skill adds a good deal, so experiment with
            the passives and the other skills first.
          </p>
        </div>
      </section>

      <section data-test="why-rules">
        <h4>The rules behind it</h4>
        <why-box v-for="r in rules" :key="r.id" :title="r.name">
          <p>{{ r.says }}</p>
          <p v-if="r.example" class="text-gray-400">{{ r.example }}</p>
          <p>{{ r.so }}</p>
        </why-box>
        <button
          class="btn mt-2"
          @click="go({ tab: 'character', view: 'rules' })"
        >
          How the game works
        </button>
      </section>

      <why-box title="Where this comes from">
        <p>
          What skills, supports and passives do is the game's own text of patch
          {{ whyData.patch }}. Percentages are worked out with the rules of Path
          of Building, by taking one thing out of the whole build.
        </p>
        <p>
          They are damage only. A point can be worth it for speed, comfort or
          staying alive and still show nothing, and so can one that only counts
          under a condition. What a skill leaves behind is read from its
          description, so a combination that only players found out can be
          missing.
        </p>
      </why-box>
    </template>
  </div>
</template>

<script setup lang="ts">
import { whole } from "./words";
import { keeps, WAITS } from "./support-catch";
// Why a build is the way it is, for the one you follow or your own character.
import { computed, onMounted, shallowRef } from "vue";
import { AppConfig } from "../Config";
import ItemArt from "../ui/ItemArt.vue";
import PassiveArt from "../ui/PassiveArt.vue";
import BuildPick from "./BuildPick.vue";
import {
  feedsOf,
  grantedBy,
  gearWhy,
  layersOf,
  type Point,
  rulesFor,
  sayDamage,
  sayThemes,
  sayTypes,
  skillsWhy,
  treeWhy,
  weakTo,
} from "./explain";
import {
  engine,
  gemAdds,
  nameOf,
  pickSkill,
  pointsAdd,
  skillsOf,
  totalOf,
} from "./full-damage";
import { RULES } from "./mechanics";
import { go } from "./nav";
import { styleOf } from "./style";
import { classOf } from "./tree";
import { THORNS } from "./what-adds";
import { usePlanner } from "./use-planner";
import { useTree } from "./use-tree";
import { num } from "./useMoney";
import { loadWhyData, whyData, whyFailed } from "./why-data";
import { whose } from "./why-whose";
import WhyBox from "./WhyBox.vue";

/** rows before "all of them" */
const FEW = 6;
/** a part of the build that does this much of its damage carries it */
const CARRIES = 0.12;
const IDLE = 0.03;

const cfg = computed(() => AppConfig().gloam);
const { planned, open, failed } = usePlanner();
const { data, target } = useTree();
const guide = computed(() => cfg.value.guide);
if (!guide.value) whose.value = "mine";
else if (!cfg.value.character) whose.value = "guide";

const load = () => Promise.all([open(), loadWhyData()]);
onMounted(load);

const now = computed(() =>
  whose.value === "guide" ? planned.value : cfg.value.character && cfg.value,
);
const title = computed(() =>
  whose.value === "guide"
    ? (guide.value?.name ?? "Why it works")
    : cfg.value.character
      ? "Your own character"
      : "Why it works",
);
const style = computed(() => now.value && styleOf(now.value));

const opened = computed(() => now.value && skillsOf(now.value));
const main = computed(
  () => opened.value && now.value && pickSkill(opened.value.skills, now.value),
);
const lead = computed(() => (main.value ? nameOf(main.value) : undefined));
const short = computed(() => {
  const out = style.value ? sayDamage(style.value, lead.value) : [];
  const m = main.value;
  if (!m || !now.value) return out;
  const types = sayTypes(m.types);
  return [
    ...out,
    ...(types && !m.minion ? [types] : []),
    `Worked out for this build, ${nameOf(m)} does about ${num(
      Math.round(totalOf(m, now.value)),
    )} damage ${m.once ? "a use" : "a second"} against the enemy set under Your damage.${
      whose.value === "mine" && cfg.value.character?.made != null
        ? " That is for the character made from what you read in, so it can be a few times off."
        : ""
    }`,
  ];
});
const feeds = computed(() =>
  now.value && whyData.value
    ? feedsOf(
        now.value,
        whyData.value,
        data.value ? grantedBy(data.value, spec.value) : [],
      )
    : [],
);
const skills = computed(() =>
  now.value && whyData.value ? skillsWhy(now.value, whyData.value) : [],
);
const thing = (what: string) =>
  what.toLowerCase().replace(/(charge|infusion|corpse)$/, "$1s");
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
const allSkills = shallowRef(false);
const shownSkills = computed(() =>
  allSkills.value ? skills.value : skills.value.slice(0, FEW),
);

const spec = computed(() =>
  whose.value === "guide" ? target.value : (cfg.value.myTree?.spec ?? null),
);
const tree = computed(() =>
  data.value && spec.value?.nodes.length
    ? treeWhy(data.value, spec.value, classOf(data.value, spec.value).name)
    : null,
);
const gear = computed(() =>
  now.value ? gearWhy(now.value) : { uniques: [], common: [] },
);
const layers = computed(() =>
  opened.value ? layersOf(opened.value.stats) : [],
);
const allPoints = shallowRef(false);
const inSet = (set: number) =>
  set ? `, only with weapon set ${set === 1 ? "I" : "II"}` : "";

// ------------------------------------------------------------ measured
/** the share of the damage that goes with it: 0.2 = 20% less without */
const supportLoss = (name: string) => {
  const m = main.value;
  if (!m || !now.value || (m.gem ?? nameOf(m)) !== style.value?.main)
    return undefined;
  const n = gemAdds(now.value, m, { off: name });
  return n === undefined ? undefined : -n;
};
const say = (n: number | undefined) =>
  n === undefined
    ? ""
    : n > 0.004
      ? `${Math.max(1, Math.round(n * 100))}% less damage without`
      : n < -0.004
        ? `${Math.round(-n * 100)}% more without, so there for something else`
        : "no change in damage";
const without = (name: string) => {
  const n = supportLoss(name);
  return n !== undefined && Math.abs(n) < 0.005 && WAITS[name]
    ? WAITS[name]
    : say(n);
};
const pointLoss = (p: Point) => {
  if (!now.value) return undefined;
  const n = pointsAdd(now.value, { off: [p.id] }, p.set === 2);
  return n === undefined ? undefined : -n;
};
const lost = (p: Point) => say(pointLoss(p));
const notables = computed(() =>
  (tree.value?.notables ?? [])
    .map((p) => ({ p, n: pointLoss(p) ?? 0 }))
    .sort((a, b) => b.n - a.n)
    .map((x) => x.p),
);

const mainSupports = computed(() =>
  // the supports of a skill do little where Thorns does the damage
  (lead.value === THORNS
    ? []
    : (skills.value.find((s) => s.main)?.supports ?? [])
  ).map((u) => ({
    name: u.name,
    job: u.job,
    n: supportLoss(u.name),
  })),
);
const keep = computed(() =>
  main.value
    ? [
        ...(lead.value === THORNS
          ? [THORNS]
          : style.value?.main
            ? [style.value.main]
            : []),
        ...(tree.value?.keystones ?? []).map((k) => k.name),
        ...mainSupports.value
          .filter((x) => (x.n ?? 0) >= CARRIES)
          .sort((a, b) => b.n! - a.n!)
          .map((x) => x.name),
      ]
    : [],
);
const free = computed(() =>
  mainSupports.value
    // damage that needs a condition can show nothing here
    .filter(
      (x) =>
        x.job !== "Damage" &&
        x.n !== undefined &&
        x.n < IDLE &&
        !keeps(now.value!, style.value?.main ?? "", x.name, x.n),
    )
    .map((x) => x.name),
);
const rules = computed(() =>
  (style.value ? rulesFor(style.value, feeds.value, tree.value) : []).flatMap(
    (id) => RULES.find((r) => r.id === id) ?? [],
  ),
);
</script>

<style lang="postcss" module>
.text {
  max-width: 44rem;
  @apply text-gray-300;
}
.skill {
  @apply flex gap-3 border-t border-gray-700 py-2;
}
.row td {
  @apply border-t border-gray-700 py-1 align-top text-gray-300;
  &:last-child {
    @apply pl-4;
    max-width: 14rem;
  }
}
.page {
  h4 {
    @apply font-poe-sc mb-1 text-lg text-gray-100;
  }
  h5 {
    @apply mb-1 mt-3 text-gray-400;
  }
}
</style>
