// What fills Eclipse on your character: gear as the game words it, tree and gems
import { computed, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import { fuelsOf, type Piece } from "./eclipse-fuel";
import { wornText } from "./open-item";
import { mySkills } from "./style";
import { useTree } from "./use-tree";

export function useEclipse() {
  const cfg = computed(() => AppConfig().gloam);
  const uses = computed(() =>
    mySkills(cfg.value).some((s) => s.name === "Eclipse"),
  );
  const { data, mine, open } = useTree();
  const worn = shallowRef<Piece[] | null>(null);
  watch(
    () =>
      uses.value
        ? JSON.stringify([
            cfg.value.worn.map((w) => [w.slot, w.name, w.text]),
            cfg.value.character?.importedAt,
          ])
        : "",
    async (key, _, stop) => {
      let old = false;
      stop(() => (old = true));
      if (!key) return;
      const [all] = await Promise.all([
        Promise.all(
          cfg.value.worn.map(async ({ slot, name }) => ({
            slot,
            name,
            text: (await wornText(cfg.value, slot).catch(() => null)) ?? "",
          })),
        ),
        open(),
      ]);
      if (!old) worn.value = all;
    },
    { immediate: true },
  );
  /** null while your tree isn't read in */
  const tree = computed(() => {
    const nodes = data.value?.nodes;
    return nodes && mine.value
      ? mine.value.nodes.flatMap((id) => nodes.get(id)?.stats ?? [])
      : null;
  });
  /** with another piece in its slot; null when you don't use Eclipse */
  const fuelsWith = (piece?: Piece) => {
    if (!uses.value || !worn.value) return null;
    const gear = piece
      ? [...worn.value.filter((w) => w.slot !== piece.slot), piece]
      : worn.value;
    return fuelsOf(cfg.value, tree.value ?? [], gear);
  };
  return { cfg, tree, fuels: computed(() => fuelsWith()), fuelsWith };
}
