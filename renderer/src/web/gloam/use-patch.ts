import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { DATA_URLS, digest, Digest, VERSION_URL } from "./game-data";
import {
  changesOf,
  isVersion,
  Kept,
  Mine,
  newGems,
  patchOf,
  shift,
} from "./patch";

const STORE = "gloamscale-game";
const KEY = "/game-data";
/** days that are known; for others it is the day the app first saw the patch */
const DAYS: Record<string, string> = { "1.0.1": "2026-12-23" };
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

const ask = async (url: string) => {
  const res = await Host.proxy(url, { signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res;
};

export const usePatch = createGlobalState(() => {
  const cfg = computed(() => AppConfig().gloam);
  const kept = shallowRef<Kept | null>(null);
  const busy = shallowRef(false);
  const error = shallowRef("");
  const checkedAt = shallowRef(0);

  const patch = computed(() =>
    kept.value ? patchOf(kept.value.now.version) : "",
  );
  const day = computed(
    () =>
      DAYS[patch.value] ??
      (cfg.value.patch?.patch === patch.value
        ? dayOf(cfg.value.patch.at)
        : dayOf(Date.now())),
  );

  async function look() {
    const store = await caches.open(STORE).catch(() => null);
    if (!kept.value) {
      const hit = await store?.match(KEY);
      kept.value = hit ? ((await hit.json()) as Kept) : null;
    }
    const version = (await (await ask(VERSION_URL)).text()).trim();
    if (!isVersion(version)) throw new Error("no version");
    checkedAt.value = Date.now();
    if (kept.value?.now.version === version) return;
    // one after the other: the first holds 37 MB once unpacked
    const skills = await (await ask(DATA_URLS.skills)).json();
    const gems = await (await ask(DATA_URLS.gems)).json();
    const tree = await (await ask(DATA_URLS.tree)).json();
    const next = digest(version, skills, gems, tree);
    // half a file would look like half the game was removed
    if (
      Object.keys(next.gems).length < 500 ||
      Object.keys(next.passives).length < 2000
    )
      throw new Error("incomplete");
    const bundled = kept.value
      ? null
      : await fetch(`${import.meta.env.BASE_URL}data/gloam/game-before.json`)
          .then(async (r) => (await r.json()) as Digest)
          .catch(() => null);
    kept.value = shift(kept.value, next, bundled);
    await store
      ?.put(KEY, new Response(JSON.stringify(kept.value)))
      .catch(() => {});
    if (cfg.value.patch?.patch !== patchOf(version)) {
      cfg.value.patch = {
        patch: patchOf(version),
        at: Date.now(),
        seen: false,
      };
      saveConfig();
    }
  }
  async function check() {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
      await look();
    } catch (e) {
      console.warn("Game data not read", e);
      error.value = "The game's data did not load. Try again in a while.";
    } finally {
      busy.value = false;
    }
  }
  // not in the game's window: reading it takes a second of work
  if (Host.isBrowserTab) {
    setTimeout(check, 6_000);
    setInterval(check, 6 * 36e5);
  }

  const mine = computed((): Mine => {
    const c = cfg.value;
    const gems = new Map<string, string>();
    const passives = new Map<number, string>();
    const guide = c.guide?.skillSets[c.guide.skillPick]?.skills ?? [];
    for (const [list, whose] of [
      [c.character?.skills ?? [], "Your skill"],
      [guide, "In the build you follow"],
    ] as const) {
      for (const s of list) {
        if (!gems.has(s.name)) gems.set(s.name, whose);
        for (const x of s.supports)
          if (!gems.has(x))
            gems.set(
              x,
              whose === "Your skill"
                ? `On your ${s.name}`
                : `On ${s.name} in the build you follow`,
            );
      }
    }
    for (const id of c.myTree?.spec.nodes ?? [])
      passives.set(id, "On your tree");
    const t = c.targetTree;
    for (const id of t?.specs[t.pick]?.nodes ?? [])
      if (!passives.has(id)) passives.set(id, "On the tree you follow");
    return { gems, passives };
  });
  const all = computed(() =>
    kept.value ? changesOf(kept.value, mine.value) : [],
  );
  const forYou = computed(() => all.value.filter((c) => c.mine));
  const others = computed(() => all.value.filter((c) => !c.mine));
  const fresh = computed(() => (kept.value ? newGems(kept.value) : []));

  function saw() {
    if (!cfg.value.patch || cfg.value.patch.seen) return;
    cfg.value.patch = { ...cfg.value.patch, seen: true };
    saveConfig();
  }
  return {
    kept,
    patch,
    day,
    busy,
    error,
    checkedAt,
    mine,
    forYou,
    others,
    fresh,
    check,
    saw,
  };
});
