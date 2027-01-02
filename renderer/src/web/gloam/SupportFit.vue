<template>
  <section v-if="does" data-test="support-fit">
    <h2>What it does</h2>
    <p class="text-gray-300">{{ does }}</p>
    <p v-if="cut !== name" class="text-gray-300">
      Cut from an {{ cut }}{{ cutEx ? `, about ${fmtEx(cutEx)}` : "" }}.
      {{
        fact
          ? "Only quality and more sockets make it worth more."
          : "It is worth no more than that."
      }}
    </p>
    <p v-if="fact && AT_20[name]" class="text-gray-300" data-test="at-20">
      At 20% quality, on top: {{ AT_20[name].join(", ") }}.
    </p>
    <p v-if="fact && withWeapons(fact)" class="text-gray-300">
      {{ withWeapons(fact) }}
    </p>
    <p v-if="WAITS[name]" class="text-gray-300">{{ WAITS[name] }}.</p>
    <p v-for="c in catches" :key="c" class="text-ember-400" data-test="catch">
      {{ c }}
    </p>
    <p v-if="alone" class="text-gray-300">
      The app didn't try it on your skills, because it only works where no other
      support is.
    </p>
    <template v-else-if="!cfg.character?.code && !fact">
      <p v-if="wants.length" class="text-gray-100">
        The game suggests it for your {{ sayList(wants) }}.
      </p>
      <p v-else-if="mySkills(cfg).length" class="text-gray-400">
        The game doesn't suggest it for any skill you named. It can still work
        on one: in the game, a support that can't is refused.
      </p>
      <p v-else class="text-gray-400">
        Name your skills under Character, Play, and this says which of them it
        is for.
      </p>
    </template>
    <p v-if="mineNow" class="text-gray-100">{{ mineNow }}</p>
    <template v-if="cfg.character?.code && !fact && !alone">
      <p v-if="has.length" class="text-gray-100">
        You have it on {{ sayList(has) }}.
      </p>
      <p v-if="engine.error && !rows" class="text-gray-400">
        {{ sayTrouble() }}
      </p>
      <p v-else-if="!rows" class="text-gray-400">Trying it on your skills.</p>
      <p v-else-if="!rows.length && !has.length" class="text-gray-400">
        It adds no damage to your skills that the app can work out.
      </p>
      <table v-else-if="rows.length" class="tnum w-full">
        <tr v-for="r in rows" :key="r.key" data-test="support-fit-row">
          <td class="py-1 pr-3 align-top">
            <span class="text-gray-100">{{ r.name }}</span>
            <span v-if="r.off" class="block text-gray-400">
              in place of {{ r.off }}</span
            >
          </td>
          <td class="whitespace-nowrap py-1 text-right align-top">
            <span class="text-green-400">{{ signed(r.more) }}</span>
            <span
              v-if="r.swap !== undefined"
              class="block"
              :class="r.swap > SOME ? 'text-green-400' : 'text-gray-400'"
              >{{
                Math.abs(r.swap) > SOME ? signed(r.swap) : "no difference"
              }}</span
            >
          </td>
        </tr>
      </table>
      <p v-if="rows?.length" class="mt-1 text-gray-400">
        Damage in a free socket, tried on your whole build.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import {
  engine,
  gemAdds,
  gemTried,
  sayTrouble,
  nameOf,
  skillsOf,
  supportsOf,
  totalOf,
  toSwap,
} from "./full-damage";
import { signed } from "./gains";
import { buyOf, suggestedFor, textOf } from "./gems";
import { catchOf, WAITS } from "./support-catch";
import { AT_20 } from "./quality-data";
import { uncutFor } from "./spirit-gems";
import { factsOf, mySkills, withWeapons } from "./style";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string; level?: number }>();
const SOME = 0.005;
const cfg = computed(() => AppConfig().gloam);
/** a skill gem, not a support */
const fact = computed(() =>
  props.level && !textOf(props.name) ? factsOf(props.name) : null,
);
const does = computed(() => textOf(props.name) || (fact.value?.text ?? ""));
const { itemEx, fmtEx } = useMoney();
const cut = computed(() =>
  fact.value ? uncutFor(props.name, props.level!) : buyOf(props.name),
);
const cutEx = computed(() => itemEx(cut.value));
const alone = computed(() => /no other Support Gems/.test(does.value));
const catches = computed(() =>
  fact.value ? [] : catchOf(cfg.value, props.name),
);
const wants = computed(() => suggestedFor(props.name, cfg.value));
/** a skill gem next to the one you have */
const mineNow = computed(() => {
  const own =
    fact.value && mySkills(cfg.value).find((s) => s.name === props.name);
  if (!own || !own.level || !props.level) return "";
  return props.level > own.level
    ? `Yours is level ${own.level}, so this one is an upgrade.`
    : props.level === own.level
      ? "Yours is the same level."
      : `Yours is level ${own.level} already.`;
});
const skills = computed(() => {
  if (!does.value || fact.value || alone.value || !cfg.value.character?.code)
    return undefined;
  return skillsOf(cfg.value)?.skills;
});
const sayList = (names: string[]) =>
  names.join(", ").replace(/, ([^,]*)$/, " and $1");
const has = computed(() => [
  ...new Set(
    (skills.value ?? [])
      .filter((s) => s.supports.includes(props.name))
      .map((s) => nameOf(s)),
  ),
]);
/** your three strongest skills that gain from it; none until all are tried */
const rows = computed(() => {
  if (!skills.value) return undefined;
  const mine = skills.value
    .filter(
      (s) =>
        !s.once &&
        totalOf(s, cfg.value) > 0 &&
        !s.supports.includes(props.name),
    )
    .sort((a, b) => totalOf(b, cfg.value) - totalOf(a, cfg.value))
    .slice(0, 3);
  const tried = mine.map((s) => gemTried(cfg.value, s, { on: props.name }));
  if (tried.includes(undefined)) return undefined;
  return mine.flatMap((s, i) => {
    if ((tried[i] ?? 0) <= SOME) return [];
    const off = toSwap(cfg.value, s, supportsOf(cfg.value, s))?.name;
    return [
      {
        key: `${s.group}.${s.active}`,
        name: nameOf(s),
        more: tried[i]!,
        off,
        swap: off ? gemAdds(cfg.value, s, { off, on: props.name }) : undefined,
      },
    ];
  });
});
</script>
