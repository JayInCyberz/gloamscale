<template>
  <div class="flex flex-col gap-4" data-test="damage-view">
    <section v-if="!cfg.character">
      <h3 class="font-poe-sc text-lg text-gray-100">Your damage</h3>
      <p class="text-gray-300">
        Read in your character under
        <button class="text-ember-400 hover:underline" @click="toFix">
          What to fix</button
        >, or read your gear and skills in there and press "Make it". Then this
        page shows what every skill of yours does.
      </p>
    </section>
    <section v-else-if="!cfg.character.code" data-test="damage-old">
      <h3 class="font-poe-sc text-lg text-gray-100">Your damage</h3>
      <p class="text-gray-300">
        Your character was read in by an older version, which didn't keep what
        this needs. Read it in once more under
        <button class="text-ember-400 hover:underline" @click="toFix">
          What to fix</button
        >.
      </p>
    </section>
    <template v-else>
      <section>
        <div class="flex flex-wrap items-end gap-x-6 gap-y-2">
          <h3 class="font-poe-sc text-lg text-gray-100">Your damage</h3>
          <label class="flex items-center gap-2 text-gray-400"
            >against
            <select v-model="enemy" :class="$style.field" data-test="enemy">
              <option v-for="[id, name] in ENEMIES" :key="id" :value="id">
                {{ name }}
              </option>
            </select>
          </label>
        </div>
        <p v-if="cfg.character.made != null" class="mt-1 text-gray-400">
          Made from what you read in{{
            lent.length ? `, with a guide's ${lent.join(" and ")}` : ""
          }}. What a change adds is close to the truth; the damage in all can be
          a few times too high or low.
        </p>
        <p v-if="!opened" class="mt-1 text-gray-300" data-test="damage-wait">
          <template v-if="engine.error">
            {{ sayTrouble() }} Until then the pages use the simpler estimate.
            <span
              v-if="!engine.error.startsWith(MADE_FOR)"
              class="block text-gray-500"
              >{{ firstLine }}</span
            >
          </template>
          <template v-else>
            Working it out. The first time takes some seconds.
          </template>
        </p>
        <p v-else-if="!skill" class="mt-1 text-gray-300">
          None of your skills does damage that can be worked out.
        </p>
        <template v-else>
          <p class="mt-2 text-gray-400">
            {{ nameOf(skill) }}, the skill your damage comes from
          </p>
          <p class="tnum text-3xl text-gray-100" data-test="damage-total">
            {{ num(Math.round(totalOf(skill, cfg))) }}
            <span class="text-base text-gray-400">{{ per(skill) }}</span>
          </p>
          <p v-if="stronger" class="mt-1 max-w-xl text-gray-300">
            {{ nameOf(stronger.skill) }} does {{ one(stronger.times) }} times as
            much by these numbers. All advice in the app goes by one skill, so
            pick that one if it is what you fight with.
            <button
              class="btn ml-1"
              data-test="go-by-stronger"
              @click="goBy(gemOf(stronger!.skill))"
            >
              Go by {{ nameOf(stronger.skill) }}
            </button>
          </p>
          <p v-if="skill.minion" class="mt-1 flex items-center gap-2">
            <label class="text-gray-400"
              >You have
              <input
                v-model.lazy.number="minions"
                type="number"
                min="1"
                max="99"
                :class="[$style.field, 'w-16']"
                data-test="minions"
              />
              of them,</label
            >
            <span class="text-gray-300"
              >{{ num(Math.round(skill.minion)) }} each</span
            >
          </p>
          <table class="tnum mt-2" :class="$style.table">
            <tr v-for="r in parts" :key="r.name">
              <td class="text-gray-400">{{ r.name }}</td>
              <td class="text-right text-gray-100">{{ r.value }}</td>
            </tr>
          </table>
        </template>
        <p
          v-if="opened?.ambush"
          class="mt-2 max-w-xl text-gray-400"
          data-test="damage-ambush"
        >
          Worked out with Eclipse on: the attacks you use count as ambushing and
          as spending all the Darkness you can have, 2% more damage a point.
          Each Shade beside the enemy repeats a melee attack for half its
          damage.
          <template v-if="skill?.name === 'Shadow Assault'">
            Shadow Assault goes straight to its Final Strike, and the Shade it
            makes and every other one you have dash at the enemy at full damage.
          </template>
          <span v-if="lasts" class="block" data-test="eclipse-lasts">
            Eclipse lasts about {{ lasts.toFixed(1) }} seconds on your
            {{ darkness }} maximum Darkness, and longer for the Darkness you
            gain meanwhile.<template v-if="!hasRenown">
              A Rune of Renown in your gloves{{ renownEx }} fills Glory 50%
              faster, so it is back sooner. No number here counts
              that.</template
            >
            <span v-if="!hasGirdle" class="block" data-test="girdle">
              Meginord's Girdle{{ girdleEx }} fills Glory by itself, 10 of the
              100 each second for four seconds after a life flask. You give up
              what your belt does now, so copy one in the game and look at the
              Item page first.
            </span>
          </span>
          <label v-if="opened.shades" class="mt-1 block text-gray-300"
            >Count
            <select v-model="shades" :class="$style.field" data-test="shades">
              <option v-for="n in opened.shades" :key="n" :value="n - 1">
                {{ n - 1 || "none" }}
              </option>
              <option :value="null">
                all {{ opened.shades }} you can have
              </option>
            </select>
            of them</label
          >
        </p>
        <p
          v-if="silent.length"
          class="mt-2 max-w-xl text-gray-400"
          data-test="silent"
        >
          Not in any number, because Path of Building doesn't know it:
          <template v-for="(x, i) in silent" :key="x.name"
            >{{ i ? " " : "" }}{{ x.name }}, “{{ x.lines.join("” and “") }}”.
          </template>
          The price tag reminds you when a find would take its place.
        </p>
        <p v-if="opened?.unread.length" class="mt-2 text-ember-400">
          Left out, because it could not be read:
          {{ opened.unread.map(slotWords).join(", ") }}.
        </p>
      </section>

      <section v-if="holds.length" data-test="holds-up">
        <h3 class="font-poe-sc text-lg text-gray-100">How you hold up</h3>
        <p v-for="l in holds" :key="l" class="tnum max-w-xl text-gray-300">
          {{ l }}
        </p>
        <button
          v-if="opened && opened.stats.spiritLeft <= -1"
          class="btn mt-2"
          data-test="to-buff-fit"
          @click="go({ tab: 'character', view: 'gems' })"
        >
          Which buffs to leave out
        </button>
      </section>

      <FightStates v-if="skill" />

      <section v-if="skill" data-test="what-adds">
        <h3 class="font-poe-sc text-lg text-gray-100">
          What one more good mod adds
        </h3>
        <table class="tnum w-full" :class="$style.table">
          <tr v-for="l in adds" :key="l.line">
            <td class="text-gray-100">
              {{ l.line }}
              <span class="block text-gray-500">{{ l.on }}</span>
            </td>
            <td
              class="whitespace-nowrap text-right"
              :class="l.more! > 0.0005 ? 'text-green-400' : 'text-gray-500'"
            >
              {{ l.more! > 0.0005 ? signed(l.more!) : "nothing" }}
            </td>
          </tr>
        </table>
        <p v-if="waiting" class="text-gray-400">Working it out.</p>
      </section>

      <section v-if="others.length" data-test="other-skills">
        <h3 class="font-poe-sc text-lg text-gray-100">Your other skills</h3>
        <table class="tnum w-full" :class="$style.table">
          <tr v-for="s in others" :key="`${s.group}.${s.active}`">
            <td class="text-gray-100">
              {{ nameOf(s) }}
              <span v-if="s.set > 1" class="text-gray-500">
                weapon set {{ s.set }}</span
              >
            </td>
            <td class="text-right">
              <button
                v-if="mine.has(gemOf(s)) && gemOf(s) !== gemOf(skill!)"
                class="text-ember-400 hover:underline"
                data-test="go-by"
                @click="goBy(gemOf(s))"
              >
                Go by this one
              </button>
            </td>
            <td class="whitespace-nowrap text-right text-gray-300">
              {{ num(Math.round(totalOf(s, cfg))) }} {{ per(s) }}
            </td>
          </tr>
        </table>
        <p class="mt-1 text-gray-500">
          Each on its own. They don't add up, because you can't use them all at
          once. All advice in the app goes by the one at the top.
        </p>
      </section>

      <why-box title="How this is worked out">
        <p>
          With the rules of Path of Building, which runs inside the app: your
          tree, gems, supports, jewels, gear, damage over time and minions are
          all in it. Pieces you saved after reading in your character count too.
        </p>
        <p>
          It is the damage while you keep hitting. Buffs, charges and enemy
          states count as they are set in the build you read in, so ones you
          only have in a fight can be missing. That changes the total more than
          it changes the comparison between two pieces.
        </p>
        <p>
          The skill is the one under Character, Priorities, How you play. To see
          what a piece changes, use Gear what-if or check it in the game.
        </p>
      </why-box>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { darknessOf, eclipseLasts, loadLevels } from "./gem-levels";
import { type EngineSkill, MADE_FOR } from "@ipc/engine";
import { AppConfig, saveConfig } from "../Config";
import FightStates from "./FightStates.vue";
import { slotWords } from "./config";
import {
  ENEMIES,
  engine,
  enemyOf,
  lineAdds,
  minionsOf,
  nameOf,
  pickSkill,
  skillsOf,
  strongerThan,
  totalOf,
  sayTrouble,
} from "./full-damage";
import { holdsUp } from "./explain";
import { signed } from "./gains";
import { go } from "./nav";
import { freshWeights, mySkills, playOf, styleOf } from "./style";
import { untouched } from "./kit";
import { bareSkills } from "./my-supports";
import { classNow } from "./profiles";
import { num, useMoney } from "./useMoney";
import { linesFor } from "./what-adds";
import WhyBox from "./WhyBox.vue";

const { itemEx, uniqueEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const opened = computed(() => skillsOf(cfg.value));
/** what a made character has from a guide */
const lent = computed(() => [
  ...(cfg.value.character?.made ? ["tree"] : []),
  ...(bareSkills(cfg.value).length ? ["supports"] : []),
]);
/** life, resistances, Spirit and weak spot, from the same numbers */
const holds = computed(() =>
  opened.value ? holdsUp(opened.value.stats, true) : [],
);
const skill = computed(
  () => opened.value && pickSkill(opened.value.skills, cfg.value),
);
const others = computed(() =>
  (opened.value?.skills ?? [])
    .filter((s) => s !== skill.value && totalOf(s, cfg.value) > 0)
    .sort((a, b) => totalOf(b, cfg.value) - totalOf(a, cfg.value)),
);
const stronger = computed(
  () =>
    skill.value &&
    strongerThan(
      skill.value,
      others.value.filter((s) => mine.value.has(gemOf(s))),
      cfg.value,
    ),
);
/** what only your uniques do and nobody counts */
const silent = computed(() =>
  Object.entries(opened.value?.silent ?? {}).map(([slot, lines]) => ({
    name: cfg.value.worn.find((w) => w.slot === slot)?.name || slotWords(slot),
    lines,
  })),
);
const enemy = computed({
  get: () => enemyOf(cfg.value),
  set: (enemy) => {
    cfg.value.play = { ...playOf(cfg.value), enemy };
    saveConfig();
  },
});
const minions = computed({
  get: () => (skill.value ? minionsOf(skill.value, cfg.value) : 1),
  set: (n) => {
    const play = playOf(cfg.value);
    const count = Math.min(99, Math.max(1, Math.round(Number(n)) || 1));
    cfg.value.play = {
      ...play,
      minions: { ...play.minions, [nameOf(skill.value!)]: count },
    };
    saveConfig();
  },
});

const darkness = computed(() => darknessOf(cfg.value));
/** seconds of Eclipse when no Darkness comes in */
const lasts = computed(() => {
  const gem = mySkills(cfg.value).find((s) => s.name === "Eclipse");
  return gem?.level ? eclipseLasts(darkness.value, gem.level) : null;
});
onMounted(loadLevels);
const shades = computed({
  get: () => playOf(cfg.value).shades ?? null,
  set: (n: number | null) => {
    cfg.value.play = { ...playOf(cfg.value), shades: n ?? undefined };
    saveConfig();
  },
});

const mine = computed(
  () => new Set((cfg.value.character?.skills ?? []).map((s) => s.name)),
);
const per = (s: EngineSkill) => (s.once ? "a use" : "a second");
const gemOf = (s: EngineSkill) => s.gem ?? nameOf(s);
function goBy(main: string) {
  const c = cfg.value;
  // the priorities follow the skill until you set them yourself
  const was = untouched(c, classNow(c));
  c.play = { ...playOf(c), main };
  freshWeights(c, was);
  saveConfig();
}

const one = (n: number) => String(Math.round(n * 10) / 10);
/** the rune that brings Eclipse back sooner */
const hasRenown = computed(() =>
  /Glory generation/.test(
    cfg.value.worn.find((w) => w.slot === "Gloves")?.text ?? "",
  ),
);
/** the belt that fills it without any Darkness */
const hasGirdle = computed(() =>
  cfg.value.worn.some((w) => w.text?.includes("Meginord's Girdle")),
);
const girdleEx = computed(() => {
  const ex = playOf(cfg.value).ssf
    ? null
    : uniqueEx("Meginord's Girdle", "Rawhide Belt");
  return ex ? ` (${fmtEx(ex)})` : "";
});
const renownEx = computed(() => {
  const ex = playOf(cfg.value).ssf ? null : itemEx("Rune of Renown");
  return ex ? ` (${fmtEx(ex)})` : "";
});
/** what Eclipse makes of each hit: without it the lines don't add up to the total */
const times = computed(() => {
  const s = skill.value!;
  if (!opened.value?.ambush || s.once || !s.hit || !s.speed) return null;
  const dots = Object.values(s.dots).reduce((a, n) => a + n, 0);
  const n = (s.own - dots) / (s.hit * s.speed);
  return n > 1.1 ? n : null;
});
const parts = computed(() => {
  const s = skill.value!;
  const kinds = Object.entries(s.types).sort((a, b) => b[1] - a[1]);
  const sum = kinds.reduce((a, [, n]) => a + n, 0);
  return [
    s.hit && ["Average hit, crits and misses in it", num(Math.round(s.hit))],
    s.hit && s.speed && !s.once && ["Hits a second", one(s.speed)],
    times.value && [
      "Times that, by your other dagger and the Shades",
      `×${one(times.value)}`,
    ],
    s.hit && ["Chance to hit", `${Math.round(s.chance)}%`],
    s.hit && s.crit && ["Crit chance", `${one(s.crit)}%`],
    s.hit && s.crit && ["A crit does this much more", `${one(s.bonus)}%`],
    kinds.length > 0 && [
      "Made of",
      kinds
        .map(([k, n]) => `${Math.round((100 * n) / sum)}% ${k.toLowerCase()}`)
        .join(", "),
    ],
    ...Object.entries(s.dots).map(([k, n]) => [
      `${k[0].toUpperCase()}${k.slice(1)}, a second`,
      num(Math.round(n)),
    ]),
  ]
    .filter((r): r is string[] => Array.isArray(r))
    .map(([name, value]) => ({ name, value }));
});

const tries = computed(() =>
  skill.value
    ? linesFor(
        styleOf(cfg.value),
        skill.value ? nameOf(skill.value) : undefined,
      ).map((l) => ({
        ...l,
        more: lineAdds(cfg.value, skill.value!, l.line),
      }))
    : [],
);
const adds = computed(() =>
  tries.value
    .filter((l) => typeof l.more === "number")
    .sort((a, b) => b.more! - a.more!),
);
const waiting = computed(() => tries.value.some((l) => l.more === undefined));
const firstLine = computed(() => engine.error.split("\n")[0].slice(0, 200));
const toFix = () => go({ tab: "character", view: "fix" });
</script>

<style lang="postcss" module>
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.table td {
  @apply border-t border-gray-700 py-1 pr-6 align-top;
  &:last-child {
    @apply pr-0;
  }
}
</style>
