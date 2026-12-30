<template>
  <div class="flex max-w-md flex-col gap-4 p-4 leading-relaxed">
    <div>
      <p class="font-poe-sc text-2xl text-gray-100">Gloamscale</p>
      <p class="text-gray-500">{{ t("app.version", [version]) }}</p>
    </div>
    <p>
      Built on
      <a
        class="border-b"
        href="https://github.com/Kvan7/Exiled-Exchange-2"
        target="_blank"
        >Exiled Exchange 2</a
      >
      by Kvan7, itself a fork of Awakened PoE Trade by Alexander Drozdov (MIT
      licence, included as LICENSE). This is a changed copy, so don't report its
      problems to them.
    </p>
    <div v-if="update.state !== 'off'" class="flex items-center gap-3">
      <span class="flex-1">{{ news }}</span>
      <button
        v-if="update.state === 'ready'"
        class="btn"
        @click="askUpdate('install')"
      >
        Update
      </button>
      <button v-else class="btn" @click="askUpdate('check')">Check now</button>
    </div>
    <p class="text-gray-400">
      It looks for a new version on GitHub, and installs it only when you click
      Update. It sends something to the game only when you press for it: the
      copy of an item, a search text, or one line in the chat.
    </p>
    <p class="text-gray-500">
      This product isn't affiliated with or endorsed by Grinding Gear Games in
      any way.
    </p>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";
import { askUpdate, updateText } from "@/web/gloam/update";

export default defineComponent({
  name: "settings.about",
  inheritAttrs: false,
  setup() {
    const { t } = useI18n();
    const update = Host.updateInfo;
    const news = computed(
      () =>
        updateText(update.value) ||
        (update.value.state === "unreachable"
          ? "GitHub did not answer."
          : "You have the newest version."),
    );
    return { t, version: Host.version, update, news, askUpdate };
  },
});
</script>
