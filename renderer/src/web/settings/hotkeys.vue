<template>
  <div class="max-w-md p-2">
    <div class="mb-2 rounded bg-gray-700 px-2 py-1 leading-none">
      <i class="fas fa-info-circle"></i> {{ t("settings.clear_hotkey") }}
    </div>
    <div class="mb-8 flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <UiCheckbox v-model="glance"
          >Small tag in the game, full sheet in the browser</UiCheckbox
        >
        <p class="text-gray-500">
          Turn it off to get the full card over the game again. The keys for the
          tag and the card then swap back too.
        </p>
        <UiCheckbox v-if="glance" v-model="openPage"
          >Open the browser page when Gloamscale starts</UiCheckbox
        >
      </div>
      <HotkeysGeneric :hotkeys="hotkeys" />
      <p
        v-for="line in clashes"
        :key="line"
        class="text-red-400"
        role="alert"
        data-test="clash"
      >
        {{ line }}
      </p>
      <div class="flex flex-col gap-2">
        <UiCheckbox v-model="checkMode"
          >Price check key also starts check mode</UiCheckbox
        >
        <p class="text-gray-500">
          Then each item takes one press with no Ctrl held. Esc ends it, and so
          does a minute without a check.
        </p>
        <label class="flex" :class="{ 'opacity-50': !checkMode }">
          <span class="flex-1">Mouse button in check mode</span>
          <select
            v-model="checkButton"
            :disabled="!checkMode"
            class="w-48 rounded bg-gray-900 px-1 py-0.5"
          >
            <option :value="3">Middle click</option>
            <option :value="4">Back (side button)</option>
            <option :value="5">Forward (side button)</option>
            <option :value="null">None</option>
          </select>
        </label>
      </div>
      <label class="flex items-center gap-2">
        <span class="flex-1">Overlay transparency</span>
        <input
          v-model.number="opacity"
          type="range"
          min="0.3"
          max="1"
          step="0.05"
          class="w-40"
        />
        <span class="tnum w-8 text-right"
          >{{ Math.round(opacity * 100) }}%</span
        >
      </label>
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "settings.hotkeys",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import {
  configProp,
  configModelValue,
  _configModelValue,
  findWidget,
} from "./utils";
import { PriceCheckWidget } from "@/web/overlay/interfaces";
import { ItemCheckWidget } from "../item-check/widget.js";

import { clashing } from "./clashing";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";

const props = defineProps(configProp());
const { t } = useI18n();

const glance = configModelValue(() => props.config.gloam, "glance");
const hotkeys = computed<HotkeySchema[]>(() => {
  const priceCheckWidget = findWidget<PriceCheckWidget>(
    "price-check",
    props.config,
  )!;
  const itemCheckWidget = findWidget<ItemCheckWidget>(
    "item-check",
    props.config,
  )!;
  return [
    {
      translationKey: "price_check.name",
      items: [
        {
          translationKey: glance.value
            ? "price_check.hotkey_glance"
            : "price_check.hotkey",
          config: {
            modKey: _configModelValue(priceCheckWidget, "hotkeyHold"),
            nonModKey: _configModelValue(priceCheckWidget, "hotkey"),
          },
        },
        {
          translationKey: "price_check.hotkey_locked",
          config: _configModelValue(priceCheckWidget, "hotkeyLocked"),
        },
        ...(glance.value
          ? []
          : [
              {
                translationKey: "price_check.hotkey_quick",
                config: _configModelValue(props.config.gloam, "quickKey"),
              },
            ]),
        {
          translationKey: "price_check.hotkey_screen",
          config: _configModelValue(props.config.gloam, "screenKey"),
        },
        {
          translationKey: "price_check.hotkey_sheet",
          config: _configModelValue(props.config.gloam, "sheetKey"),
        },
        {
          translationKey: "price_check.hotkey_find",
          config: _configModelValue(props.config.gloam, "findKey"),
        },
        {
          translationKey: "price_check.hotkey_reload",
          config: _configModelValue(props.config.gloam, "reloadKey"),
        },
      ],
    },
    {
      translationKey: "price_check.trade",
      items: [
        {
          translationKey: "price_check.trade_invite",
          config: _configModelValue(props.config.gloam.trade, "inviteKey"),
        },
        {
          translationKey: "price_check.trade_trade",
          config: _configModelValue(props.config.gloam.trade, "tradeKey"),
        },
        {
          translationKey: "price_check.trade_thanks",
          config: _configModelValue(props.config.gloam.trade, "thanksKey"),
        },
        {
          translationKey: "price_check.trade_wait",
          config: _configModelValue(props.config.gloam.trade, "waitKey"),
        },
        {
          translationKey: "price_check.trade_hideout",
          config: _configModelValue(props.config.gloam.trade, "hideoutKey"),
        },
        {
          translationKey: "price_check.trade_dismiss",
          config: _configModelValue(props.config.gloam.trade, "dismissKey"),
        },
      ],
    },
    {
      translationKey: "settings.overlay",
      config: _configModelValue(props.config, "overlayKey"),
      required: true,
    },
    {
      translationKey: "map_check.name",
      config: _configModelValue(itemCheckWidget, "hotkey"),
    },
    {
      translationKey: "item.info",
      config: _configModelValue(itemCheckWidget, "hotkey"),
    },
  ];
});

const clashes = computed(() =>
  clashing(
    hotkeys.value
      .flatMap((h) => ("items" in h ? h.items : [h]))
      // one key with two names
      .filter((h) => h.translationKey !== "item.info")
      .map(({ translationKey, config }) => ({
        name: t(translationKey),
        key:
          "value" in config
            ? config.value
            : config.modKey.value && config.nonModKey.value
              ? `${config.modKey.value} + ${config.nonModKey.value}`
              : null,
      })),
  ),
);

const openPage = configModelValue(() => props.config.gloam, "openPage");
const checkMode = configModelValue(() => props.config.gloam, "checkMode");
const checkButton = configModelValue(() => props.config.gloam, "checkButton");

const opacity = configModelValue(() => props.config.gloam, "opacity");
</script>
