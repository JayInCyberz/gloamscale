// Which passives, uniques and mods of yours bring a fight state about, going by
// the words of their lines: "Enemies are Intimidated when you Immobilise them".
import type { GloamConfig, TreeSpec } from "./config";
import { slotWords } from "./config";
import { linesOf } from "./line-gains";
import { ownTree } from "./own-tree";
import { classOf, describe, type TreeData } from "./tree";

/** by the word why.json has for it */
const DOES: Record<string, RegExp> = {
  "Shock":
    /to Shock\b|^All Damage .*Contributes to Shock|create\w* Shocked Ground|^Drop Shocked Ground/i,
  "Chill":
    /to Chill\b|^All Damage .*Contributes to Chill|create\w* Chilled Ground/i,
  "Freeze": /to Freeze\b|^All Damage .*Contributes to Freeze/i,
  "Ignite": /to Ignite\b|^All Damage .*Contributes to (?:Ignite|Flammab)/i,
  "Electrocute": /Contributes to Electrocut/i,
  "Bleeding": /(?:inflicts?|causes?) Bleeding(?! on you)/i,
  "Poison": /to Poison\b|Always Poison on Hit/i,
  "Blind": /to Blind\b|^Blind (?:Enemies|Targets)/i,
  "Curse": /^Curse Enemies with/i,
  "Intimidate": /to Intimidate\b|^Intimidate Enemies|are Intimidated/i,
  "Critical Weakness": /(?:inflicts?|appl(?:y|ies)) .*Critical Weakness/i,
  "Broken Armour":
    /\bBreaks? (?:\d[\d.]* )?Armour (?:on Hit|equal to)|\bBreaks? \d[\d.]* Armour$/i,
  "Maim": /to Maim\b|are Maimed/i,
  "Hinder": /to Hinder\b|are Hindered/i,
  "Pin": /Contributes to Pin|builds? Pin\b/i,
  "Heavy Stun": /^Heavy Stuns targets/i,
  "Power Charge": /gain an? (?:random |Power )Charge (?:on|when|every|if)/i,
  "Frenzy Charge": /gain an? (?:random |Frenzy )Charge (?:on|when|every|if)/i,
  "Endurance Charge":
    /gain an? (?:random |Endurance )Charge (?:on|when|every|if)/i,
  "Onslaught": /(?:gain|have) Onslaught/i,
};
/** what happens to you, your friends or nobody */
const NOT =
  /\bimmune\b|\bon you\b|\bto you\b|cannot|does not|instead|companion|\ballies\b|minion|totem|increased|reduced|\bless\b/i;

export const bringsAbout = (word: string, line: string) =>
  !!DOES[word]?.test(line) && !NOT.test(line);

export interface OwnLines {
  name: string;
  lines: string[];
}
/** The lines of all you wear and of your passives, by what they are on */
export function ownLines(
  cfg: GloamConfig,
  tree: TreeData | undefined,
): OwnLines[] {
  const pieces = cfg.worn.map((w) => ({
    name: w.rarity === "Unique" ? w.name : `your ${slotWords(w.slot)}`,
    lines: w.text ? linesOf(w.text) : w.mods.map((m) => m.text),
  }));
  const jewels = (cfg.character?.jewels ?? []).map((j) => ({
    name: j.name || j.base,
    lines: j.lines,
  }));
  return [...pieces, ...jewels, ...passives(treeOf(cfg), tree)];
}
/** the one the numbers go by: your own, or the guide's yours was made with */
const treeOf = (cfg: GloamConfig): TreeSpec | null => {
  const t = cfg.targetTree;
  return cfg.character?.made
    ? (ownTree(cfg) ?? t?.specs[t.pick] ?? null)
    : (cfg.myTree?.spec ?? null);
};
function passives(spec: TreeSpec | null, tree: TreeData | undefined) {
  if (!spec || !tree) return [];
  const mine = classOf(tree, spec).name;
  return [...new Set(spec.nodes)].flatMap((id) => {
    const node = tree.nodes.get(id);
    if (!node) return [];
    const { name, stats } = describe(node, mine, spec);
    return [{ name, lines: stats }];
  });
}
