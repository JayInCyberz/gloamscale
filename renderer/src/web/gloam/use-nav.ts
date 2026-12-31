// Where you are in this window, where you were, and the pages you pinned
import { computed, reactive, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import {
  AREAS,
  go,
  type Group,
  keyOf,
  type Page,
  type Place,
  quickPages,
  spotOf,
  views,
} from "./nav";
import { useAlerts } from "./use-alerts";
import { useSales } from "./use-sales";

const KEEP = "gloam.recent";
/** this long on a page counts as using it */
const STAY_MS = 5000;
/** pages of this window's browser storage; without it they last until you close it */
function readRecent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEEP) ?? "[]") as unknown;
    return Array.isArray(list)
      ? list.filter((k): k is string => typeof k === "string")
      : [];
  } catch {
    return [];
  }
}

export const useNav = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  /** "market/flips", "tree", "home" or "item" */
  const here = computed(() => {
    const { tab } = cfg.value;
    return tab in views
      ? keyOf({ tab, view: views[tab as keyof typeof views] } as Place)
      : tab;
  });
  const spot = computed(() => spotOf(here.value));

  // a menu button brings you back to the page you had open there
  const last = reactive(new Map<string, string>());
  const recent = shallowRef(readRecent());
  function used(key: string) {
    recent.value = [key, ...recent.value.filter((k) => k !== key)].slice(0, 12);
    try {
      localStorage.setItem(KEEP, JSON.stringify(recent.value));
    } catch {
      // full or not allowed: nothing depends on it
    }
  }
  let stay: ReturnType<typeof setTimeout> | undefined;
  watch(
    here,
    (key) => {
      clearTimeout(stay);
      const at = spotOf(key);
      if (!at) return;
      last.set(at.area.id, key);
      last.set(`${at.area.id}/${at.group.name}`, key);
      // passing through is not using it, and Setup is no place to return to
      if (at.area.id !== "setup") stay = setTimeout(() => used(key), STAY_MS);
    },
    { immediate: true, flush: "sync" },
  );
  const open = (key: string) => {
    const at = spotOf(key);
    if (at) go(at.page.to);
    else cfg.value.tab = key;
  };
  /** a second press goes to its first page */
  function openArea(id: string) {
    const area = AREAS.find((a) => a.id === id);
    if (!area) return open(id);
    const first = area.groups[0].pages[0].key;
    open(spot.value?.area === area ? first : (last.get(id) ?? first));
  }
  function openGroup(g: Group) {
    open(last.get(`${spot.value!.area.id}/${g.name}`) ?? g.pages[0].key);
  }

  const { open: sales } = useSales();
  const { alerts } = useAlerts();
  const badges = computed<Record<string, number>>(() => ({
    "market/selling": sales.value.filter((s) => s.nudge.act).length,
    "market/alerts": alerts.value.filter((a) => a.hit).length,
  }));
  const badgeOf = (pages: Page[]) =>
    pages.reduce((n, p) => n + (badges.value[p.key] ?? 0), 0);

  // in a browser the list of checked items stands on the item sheet
  const shows = (p: Page) => p.key !== "market/checked" || !Host.isBrowserTab;
  const areas = AREAS.map((a) => ({
    ...a,
    groups: a.groups.map((g) => ({ ...g, pages: g.pages.filter(shows) })),
  }));
  const groups = computed(
    () => areas.find((a) => a.id === spot.value?.area.id)?.groups ?? [],
  );
  const group = computed(() =>
    groups.value.find((g) => g.name === spot.value?.group.name),
  );

  const quick = computed(() =>
    quickPages(cfg.value.pins, recent.value).filter(shows),
  );
  const isPinned = (key: string) => cfg.value.pins.includes(key);
  function pin(key: string) {
    cfg.value.pins = isPinned(key)
      ? cfg.value.pins.filter((k) => k !== key)
      : [...cfg.value.pins, key];
    saveConfig();
  }

  return {
    here,
    spot,
    areas,
    groups,
    group,
    open,
    openArea,
    openGroup,
    badges,
    badgeOf,
    quick,
    isPinned,
    pin,
  };
});

/** In a browser every page has its own address, so Back, Forward, reload and
 * bookmarks work. `start` is the page to begin with. */
export function followAddress(start: string, known: (key: string) => boolean) {
  const { here, open } = useNav();
  const asked = () => decodeURIComponent(window.location.hash.slice(1));
  const address = (key: string) =>
    key === "home" ? window.location.pathname : `#${key}`;
  open(start);
  window.history.replaceState(null, "", address(here.value));
  watch(
    here,
    (key) => {
      if ((asked() || "home") !== key)
        window.history.pushState(null, "", address(key));
    },
    { flush: "sync" },
  );
  window.addEventListener("popstate", () => {
    const key = asked() || "home";
    if (known(key)) open(key);
  });
}
