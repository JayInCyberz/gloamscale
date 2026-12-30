<template>
  <div class="max-w-md p-2">
    <input
      class="mb-2 w-48 rounded bg-gray-900 px-1"
      :placeholder="t('widget.title')"
      v-model="title"
    />
    <div class="flex flex-col gap-y-2">
      <div
        v-for="(entry, i) in entries"
        :key="entry.id"
        class="grid gap-0.5"
        style="grid-template-columns: auto 1fr auto auto"
      >
        <button
          class="h-6 w-6 rounded-l bg-gray-700 leading-none"
          title="Move up"
          :disabled="!i"
          @click="moveUp(i)"
        >
          <i class="fas fa-arrow-up text-gray-400" />
        </button>
        <input
          v-model="entry.text"
          :placeholder="t('stash_search.search_text')"
          class="col-span-2 px-1 leading-6"
          :class="entry.text.length > 250 ? 'bg-red-800' : 'bg-gray-900'"
        />
        <button
          class="h-6 w-6 rounded-r bg-gray-700 leading-none"
          @click="removeEntry(entry.id)"
        >
          <i class="fas fa-times text-gray-400" />
        </button>
        <input
          v-model="entry.name"
          :placeholder="t('stash_search.friendly_name')"
          class="col-start-2 rounded bg-gray-900 px-1 leading-6"
        />
        <hotkey-input v-model="entry.hotkey" />
      </div>
    </div>
    <button class="btn mt-2" style="min-width: 6rem" @click="addEntry">
      {{ t("Add") }}
    </button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { useI18n } from "vue-i18n";
import HotkeyInput from "../settings/HotkeyInput.vue";
import { configProp, configModelValue } from "../settings/utils.js";
import type { StashSearchWidget } from "./widget.js";

export default defineComponent({
  name: "stash_search.name",
  components: { HotkeyInput },
  props: configProp<StashSearchWidget>(),
  setup(props) {
    const { t } = useI18n();

    return {
      t,
      title: configModelValue(() => props.configWidget, "wmTitle"),
      entries: configModelValue(() => props.configWidget, "entries"),
      moveUp(i: number) {
        const { entries } = props.configWidget;
        entries.splice(i - 1, 0, ...entries.splice(i, 1));
      },
      removeEntry(id: number) {
        props.configWidget.entries = props.configWidget.entries.filter(
          (_) => _.id !== id,
        );
      },
      addEntry() {
        props.configWidget.entries.push({
          id: Math.max(0, ...props.configWidget.entries.map((_) => _.id)) + 1,
          text: "",
          name: "",
          hotkey: null,
        });
      },
    };
  },
});
</script>
