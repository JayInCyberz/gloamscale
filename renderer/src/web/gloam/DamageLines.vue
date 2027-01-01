<template>
  <div
    v-if="mine || whole.length"
    class="tnum mt-2 border-t border-gray-700 pt-2"
    data-test="damage"
  >
    <template v-if="whole.length">
      <div data-test="whole-damage">
        <p
          v-for="r in whole"
          :key="r.slot"
          class="flex justify-between gap-4 py-0.5"
        >
          <span class="text-gray-400"
            >{{ r.skill }} with it as {{ slotWords(r.slot) }}</span
          >
          <b :class="color(r.more)">{{ signed(r.more) }}</b>
        </p>
      </div>
      <p v-if="against" class="mt-1 text-ember-400">{{ against }}</p>
    </template>
    <p v-else-if="!rows.length" class="leading-tight text-gray-400">
      Weapon damage about
      <b class="text-gray-100">{{ round(steps!.perSecond) }}</b> a second.
      {{
        unread
          ? "Your saved weapons are from an older version. Import your character again to compare."
          : "Save the weapons you wear to compare."
      }}
    </p>
    <template v-else>
      <table class="w-full">
        <tbody>
          <tr v-for="r in rows" :key="r.slot">
            <td class="text-gray-400">
              Your damage with it as {{ slotWords(r.slot) }}
            </td>
            <td class="w-16 text-right font-semibold" :class="color(r.more)">
              {{ signed(r.more) }}
            </td>
            <td class="w-52 text-right text-gray-400">{{ from(r) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="against" class="mt-1 text-ember-400">{{ against }}</p>
    </template>

    <why-box v-if="roomy" title="How the damage is worked out">
      <p v-if="whole.length" class="mb-2">
        The number for your whole build comes from Path of Building's own rules:
        tree, gems, supports, jewels and all your other gear are in it, with
        this piece at the quality yours has.
        <template v-if="mine"
          >Below is the weapon by itself, to see where it comes from.</template
        >
      </p>
      <table v-if="mine" class="w-full" data-test="damage-steps">
        <thead>
          <tr>
            <th></th>
            <th style="text-align: right">This one</th>
            <th v-for="r in rows" :key="r.slot" style="text-align: right">
              {{ slotWords(r.slot) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in lines" :key="line.name">
            <td :class="line.sum ? 'text-gray-100' : 'text-gray-400'">
              {{ line.name }}
            </td>
            <td
              v-for="(v, i) in line.values"
              :key="i"
              class="text-right"
              :class="{ 'font-semibold text-gray-100': line.sum }"
            >
              {{ v }}
            </td>
          </tr>
        </tbody>
      </table>
      <ul v-if="mine" class="mt-2 text-gray-400">
        <li>
          Physical damage is counted at 20% quality<template
            v-if="item.isCorrupted"
            >, except on this one, since it is corrupted</template
          >. Quality multiplies it after all “increased” is added up.
        </li>
        <li>
          {{
            crit.known
              ? `Crit uses your own character: ${num1(crit.scale)} times the weapon's chance, and ${num1(crit.boost)} times its bonus.`
              : "Crit uses the weapon alone. Import your character and it uses yours, which makes crit weapons look better, as they should."
          }}
        </li>
        <li v-if="rows.some((r) => r.two)">
          With two weapons most attacks take turns, so each does half the hits.
          That is why a much better one changes your total by about half as
          much.
        </li>
        <li v-if="levels">
          A skill level is counted as {{ perLevel }}% more damage, the usual
          step for these attacks. It counts for both hands.
        </li>
        <li v-if="item.weaponRELOAD">Reload time is not in it.</li>
        <li v-if="!whole.length">
          Not in it: what your tree and supports add to one kind of damage. If
          they favour cold, the cold on a weapon is worth more to you than it
          looks here. For one big opening hit, look at the average hit.
        </li>
      </ul>
    </why-box>
    <p v-else-if="rows.length && !whole.length" class="mt-1 text-gray-500">
      Estimate from the weapon alone, at 20% quality{{
        crit.known ? " and with your crit" : ""
      }}.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ItemCategory, type ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { slotWords } from "./config";
import {
  compareWeapons,
  critNow,
  damageOf,
  DamageRow,
  PER_LEVEL,
  stepsOf,
} from "./damage";
import { fullOf, nameOf, pickSkill, skillsOf } from "./full-damage";
import { slotsFor } from "./build";
import { styleOf } from "./style";
import WhyBox from "./WhyBox.vue";

const props = defineProps<{
  item: ParsedItem;
  /** show every step */
  roomy?: boolean;
  /** the verdict, to explain when damage and fit disagree */
  fit?: { score: number; wornScore: number | null };
}>();

const cfg = computed(() => AppConfig().gloam);
const mine = computed(() => {
  const s = styleOf(cfg.value);
  // spells and minions don't hit with your weapon
  return s.sure && !s.attacks ? null : damageOf(props.item);
});
const unread = computed(() =>
  cfg.value.worn.some((w) => w.category === props.item.category && !w.damage),
);
const crit = computed(() =>
  critNow(cfg.value.character?.stats, cfg.value.worn),
);
const steps = computed(() => mine.value && stepsOf(mine.value, crit.value));
/** A unique in the other weapon set does a job of its own, such as freezing, so
 * how hard your main skill would hit from there says nothing */
const special = (slot: string) => {
  const set = /^Set II /.exec(slot)?.[0];
  return Boolean(
    set &&
    cfg.value.worn.some((w) => w.slot.startsWith("Set I ")) &&
    cfg.value.worn.some((w) => w.slot.startsWith(set) && w.rarity === "Unique"),
  );
};
const rows = computed(() =>
  mine.value
    ? compareWeapons(
        mine.value,
        props.item.category,
        cfg.value.worn,
        crit.value,
      ).filter((r) => !special(r.slot))
    : [],
);
const perLevel =
  100 *
  (props.item.category === ItemCategory.Dagger
    ? PER_LEVEL.dagger
    : PER_LEVEL.other);
const all = computed(() => [mine.value!, ...rows.value.map((r) => r.worn)]);
const levels = computed(() => all.value.some((w) => w.levels));

const round = (n: number) => String(Math.round(n));
const num1 = (n: number) => String(Math.round(n * 10) / 10);
const lines = computed(() => {
  const s = all.value.map((w) => ({ ...w, ...stepsOf(w, crit.value) }));
  type Row = (typeof s)[number];
  const line = (
    name: string,
    of: (w: Row) => number,
    show: (n: number) => string = num1,
    sum = false,
  ) => ({ name, sum, any: s.some(of), values: s.map((w) => show(of(w))) });
  return [
    line("Physical a hit", (w) => w.phys),
    line("Fire, cold and lightning a hit", (w) => w.ele),
    line("Chaos a hit", (w) => w.chaos ?? 0),
    line("Together", (w) => w.hit, num1, true),
    line(
      "Crit chance",
      (w) => w.chance,
      (n) => `${num1(n)}%`,
    ),
    line(
      "A crit does this much more",
      (w) => w.bonus,
      (n) => `${round(n)}%`,
    ),
    line("Average hit with crits", (w) => w.average, num1, true),
    line(
      "Attacks a second",
      (w) => w.aps,
      (n) => String(Math.round(n * 100) / 100),
    ),
    line("Damage a second", (w) => w.perSecond, round, true),
    line(
      "Skill levels",
      (w) => w.levels ?? 0,
      (n) => `+${n}`,
    ),
  ].filter((l) => l.any);
});

const signed = (share: number) => {
  const pct = Math.round(share * 100);
  return pct > 0 ? `+${pct}%` : pct < 0 ? `−${-pct}%` : "same";
};
const color = (n: number) =>
  Math.abs(n) < 0.005
    ? "text-gray-300"
    : n > 0
      ? "text-green-400"
      : "text-red-400";
/** the two things that change the most */
const from = (r: DamageRow) =>
  (
    [
      ["hit", r.parts.hit],
      ["speed", r.parts.speed],
      ["crits", r.parts.crits],
      ["levels", r.parts.levels],
      ["other mods", r.parts.rest],
    ] as const
  )
    .filter(([, n]) => Math.abs(n) >= 0.015)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 2)
    .map(([name, n]) => `${name} ${signed(n)}`)
    .join(", ");

const whole = computed(() => {
  const c = cfg.value;
  const full = fullOf(c);
  const skills = skillsOf(c)?.skills;
  if (!skills) return [];
  return slotsFor(props.item, c).flatMap((slot) => {
    if (special(slot)) return [];
    const more = full([{ slot, text: props.item.rawText }]);
    const skill = pickSkill(
      skills,
      c,
      slot.startsWith("Set II ") ? 2 : undefined,
    );
    return more === undefined || !skill
      ? []
      : [{ slot, more, skill: nameOf(skill) }];
  });
});

const against = computed(() => {
  const f = props.fit;
  if (!mine.value) return "";
  const list = whole.value.length ? whole.value : rows.value;
  const best = Math.max(...list.map((r) => r.more));
  if (!f || f.wornScore == null) return "";
  if (f.score > f.wornScore * 1.1 && best <= -0.05)
    return "Its mods score higher for your build, but it hits softer. For a weapon the damage decides, so it is no upgrade.";
  if (f.score < f.wornScore && best >= 0.08)
    return "It hits harder, but gives up mods your build wants.";
  return "";
});
</script>
