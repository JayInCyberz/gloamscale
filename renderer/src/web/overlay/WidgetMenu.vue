<template>
  <widget
    :config="config"
    :hideable="false"
    :removable="false"
    move-handles="corners"
    v-slot="{ isEditing }"
  >
    <div ref="box" class="widget-default-style gs-frame">
      <div class="flex items-center gap-1 p-1 text-base">
        <i
          class="fas fa-grip-vertical px-1 text-gray-600"
          style="cursor: move; touch-action: none"
          title="Drag to move"
          @pointerdown="grab"
        />
        <button
          v-for="tab in hubTabs"
          :key="tab.id"
          :title="tab.name"
          @click="openHub(tab.id)"
          class="whitespace-nowrap rounded border bg-gray-800 p-2 leading-none text-gray-100 hover:bg-gray-700"
          :class="
            hub?.wmWants === 'show' && hubTab === tab.id
              ? 'border-ember-500'
              : 'border-gray-700'
          "
        >
          <i class="fas mr-1 text-xs text-ember-500" :class="tab.icon" />{{
            tab.name
          }}
        </button>
        <template v-for="widget in widgets" :key="widget.wmId">
          <button
            @click="toggle(widget)"
            :class="
              widget.wmWants === 'show' ? 'border-ember-500' : 'border-gray-700'
            "
            class="whitespace-nowrap rounded border bg-gray-800 p-2 leading-none text-gray-100 hover:bg-gray-700"
          >
            <i
              v-if="widget.icon"
              class="fas align-bottom"
              :class="widget.icon"
            />
            <template v-if="widget.title">{{ widget.title }}</template>
          </button>
        </template>
        <ui-popover>
          <template #target>
            <button class="rounded px-2 py-1 leading-none text-gray-600">
              <i class="fas fa-ellipsis-h"></i>
            </button>
          </template>
          <template #content>
            <div class="flex flex-col justify-center text-base">
              <div
                class="select-none whitespace-nowrap px-1 text-sm text-gray-600"
              >
                {{ t(":add") }}
              </div>
              <button
                v-for="spec in instantiableWidgets"
                :key="spec.type"
                class="whitespace-nowrap rounded px-1 text-left hover:bg-gray-700"
                @click="createOfType(spec.type)"
              >
                {{ t(spec.trNameKey ?? spec.type) }}
              </button>
            </div>
          </template>
        </ui-popover>
      </div>
      <div v-if="isEditing" class="whitespace-nowrap px-2 pb-1 text-gray-100">
        <ui-toggle v-model="config.alwaysShow">{{
          t(":always_show")
        }}</ui-toggle>
      </div>
      <div v-else class="px-1 pb-1">
        <textarea
          class="block w-full resize-none rounded border border-gray-700 bg-gray-800 px-2 py-1.5 text-gray-100"
          rows="1"
          spellcheck="false"
          :placeholder="t(':price_check')"
          @input="handleItemPaste"
        ></textarea>
      </div>
    </div>
  </widget>
</template>

<script lang="ts">
import { defineComponent, PropType, computed, inject, shallowRef } from "vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import UiPopover from "@/web/ui/Popover.vue";
import {
  Widget as IWidget,
  WidgetManager,
  WidgetMenu,
  WidgetSpec,
} from "./interfaces";
import { registry } from "./widget-registry";
import { Host } from "@/web/background/IPC";
import Widget from "./Widget.vue";
import { useI18nNs } from "@/web/i18n";
import { startDrag } from "@/web/gloam/drag";
import { saveConfig } from "@/web/Config";
import { AREAS } from "@/web/gloam/nav";
import { useNav } from "@/web/gloam/use-nav";

export default defineComponent({
  widget: {
    type: "menu",
    instances: "single",
    initInstance: (): WidgetMenu => {
      return {
        wmId: 0,
        wmType: "menu",
        wmTitle: "",
        wmWants: "show",
        wmZorder: 1,
        wmFlags: ["invisible-on-blur", "menu::skip"],
        anchor: {
          pos: "tl",
          x: 5,
          y: 5,
        },
        alwaysShow: false,
      };
    },
  } satisfies WidgetSpec,
  components: { Widget, UiToggle, UiPopover },
  props: {
    config: {
      type: Object as PropType<WidgetMenu>,
      required: true,
    },
  },
  setup(props) {
    const wm = inject<WidgetManager>("wm")!;

    const widgets = computed(() => {
      return wm.widgets.value
        .filter(
          (widget) =>
            !widget.wmFlags.includes("menu::skip") &&
            (props.config.alwaysShow || widget.wmWants === "hide"),
        )
        .map((widget) => {
          const regexMatch = widget.wmTitle.match(
            /^(?:\{icon=(?<icon>[^}]+)\}\s*)?(?<title>.*)$/,
          );
          return {
            wmId: widget.wmId,
            wmWants: widget.wmWants,
            title:
              regexMatch?.groups!.title ||
              (!regexMatch?.groups!.icon ? `#${widget.wmId}` : undefined),
            icon: regexMatch?.groups!.icon,
          };
        });
    });

    const { t } = useI18nNs("widget_menu");
    const hub = computed(() =>
      wm.widgets.value.find((w) => w.wmType === "gloam-hub"),
    );

    const { here, spot, openArea } = useNav();
    const hubTab = computed(() => spot.value?.area.id ?? here.value);

    const box = shallowRef<HTMLElement | null>(null);

    return {
      t,
      box,
      grab(e: PointerEvent) {
        if (!box.value) return;
        startDrag(
          e,
          box.value,
          ({ x, y }) => Object.assign(props.config.anchor, { pos: "tl", x, y }),
          saveConfig,
        );
      },
      widgets,
      hub,
      hubTabs: [{ id: "home", name: "Home", icon: "fa-home" }, ...AREAS],
      hubTab,
      openHub(id: string) {
        const shown = hub.value!.wmWants === "show";
        if (shown && hubTab.value === id) {
          wm.hide(hub.value!.wmId);
        } else {
          // on the page you left it at, a second press there closes it
          if (hubTab.value !== id) openArea(id);
          wm.show(hub.value!.wmId);
        }
      },
      instantiableWidgets: computed(() => {
        return registry.widgets
          .filter(({ widget }) => widget.instances === "multi")
          .map(({ widget }) => widget);
      }),
      createOfType(type: string) {
        wm.create(type);
      },
      toggle(widget: Pick<IWidget, "wmId" | "wmWants">) {
        if (widget.wmWants === "hide") {
          wm.show(widget.wmId);
        } else {
          wm.hide(widget.wmId);
        }
      },
      handleItemPaste(e: Event) {
        const target = e.target as HTMLInputElement;
        const inputRect = target.getBoundingClientRect();
        Host.selfDispatch({
          name: "MAIN->CLIENT::item-text",
          payload: {
            clipboard: target.value,
            position: {
              x: window.screenX + inputRect.x + inputRect.width / 2,
              y: window.screenY + inputRect.y + inputRect.height / 2,
            },
            focusOverlay: true,
            target: "price-check",
          },
        });
        target.value = "";
      },
    };
  },
});
</script>
