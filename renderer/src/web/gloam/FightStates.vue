<template>
  <section data-test="fight-states">
    <h3 class="font-poe-sc text-lg text-gray-100">In a fight</h3>
    <p class="max-w-xl text-gray-400">
      Tick what is usually so when you fight. Until you do, none of it counts,
      and passives or mods that need it look worth nothing. It counts everywhere
      in the app.
    </p>
    <p v-if="!parts" class="mt-1 text-gray-300">
      Trying what each would do for you.
    </p>
    <div v-for="p in parts" v-else :key="p.name" class="mt-2">
      <h4 class="text-gray-200">{{ p.name }}</h4>
      <p v-if="!p.rows.length" class="text-gray-400">
        Nothing here would change your numbers.
      </p>
      <label
        v-for="r in p.rows"
        :key="r.id"
        class="tnum flex max-w-xl items-baseline gap-2"
      >
        <input
          type="checkbox"
          :checked="r.on"
          :data-test="`state-${r.id}`"
          @change="tick(r.id)"
        />
        <span class="flex-1 text-gray-100">{{ r.says }}</span>
        <span :class="r.on ? 'text-green-400' : 'text-gray-400'">{{
          sayGain(r.gain)
        }}</span>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, watchEffect } from "vue";
import { ENEMY_IS, type StateRow, statesFor, YOU_HAVE } from "./fight-states";
import { sayGain } from "./gains";
import { playOf } from "./style";
import { AppConfig, saveConfig } from "../Config";

const cfg = computed(() => AppConfig().gloam);

const now = computed(() => {
  const enemy = statesFor(cfg.value, ENEMY_IS);
  const you = statesFor(cfg.value, YOU_HAVE);
  return enemy && you
    ? [
        { name: "The enemy is", rows: enemy },
        { name: "You have", rows: you },
      ]
    : undefined;
});
/** after a tick all of them are tried again; the list stays until then */
const parts = shallowRef<Array<{ name: string; rows: StateRow[] }>>();
watchEffect(() => {
  if (now.value) parts.value = now.value;
});

function tick(id: string) {
  const play = playOf(cfg.value);
  const was = play.states ?? [];
  const states = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
  cfg.value.play = { ...play, states: states.length ? states : undefined };
  saveConfig();
}
</script>
