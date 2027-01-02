// Reads a Path of Building (PoE2) export code: base64url of zlib-compressed XML.
// Items are turned into the game's own copy text, so the normal item parser reads them.
import { actPenalty, PENALTY_LEVEL } from "@ipc/engine";
import { ITEM_BY_REF } from "@/assets/data";
import { ParsedItem, parseClipboard } from "@/parser";
import { ItemCategory } from "@/parser/meta";
import { magicBasetype } from "@/parser/magic-name";
import { SKILL_ROWS, SUPPORT_ROWS } from "./skill-data";
import { placeLine } from "./tiers";
import type {
  CharacterInfo,
  GuideBuild,
  SkillInfo,
  TreeSpec,
  BeltItem,
  WornJewel,
} from "./config";

// ---------------------------------------------------------------- the code

export class PobError extends Error {}
/** The build is on poe.ninja, which lets no app fetch it: you copy its code */
export class CopyFirst extends PobError {
  constructor(
    readonly link: string,
    /** other builds on the page the link was on */
    readonly others: string[] = [],
  ) {
    super("Open the page on poe.ninja, copy the code there and paste it.");
  }
}
const BAD_CODE =
  "That is not a Path of Building code. In Path of Building open Import/Export Build, press Generate, then Copy.";
/** a normal build is well under 1 MB; stops a hostile code from filling memory */
const MAX_XML = 20_000_000;

export async function decodePob(input: string): Promise<string> {
  const text = input.trim();
  if (text.startsWith("<?xml") || text.startsWith("<PathOfBuilding")) {
    return checkRoot(text);
  }
  const code = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (code.length < 40 || !/^[A-Za-z0-9+/]+=*$/.test(code)) {
    throw new PobError(BAD_CODE);
  }
  let xml = "";
  try {
    const bytes = Uint8Array.from(atob(code.replace(/=+$/, "")), (c) =>
      c.charCodeAt(0),
    );
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"))
      .getReader();
    const utf8 = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      xml += utf8.decode(value, { stream: true });
      if (xml.length > MAX_XML) {
        await reader.cancel();
        throw new Error("too large");
      }
    }
  } catch {
    throw new PobError(
      "The code is cut off or damaged. Copy the whole code and paste it again.",
    );
  }
  return checkRoot(xml);
}

function checkRoot(xml: string) {
  if (/<PathOfBuilding2[\s>]/.test(xml)) return xml;
  if (/<PathOfBuilding[\s>]/.test(xml)) {
    throw new PobError("That build is for Path of Exile 1.");
  }
  throw new PobError(BAD_CODE);
}

// ----------------------------------------------------------------- the XML

export interface Node {
  tag: string;
  attr: Record<string, string>;
  text: string;
  kids: Node[];
}

const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
};
const unescape = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? all;
    const n = dec ? Number(dec) : parseInt(hex, 16);
    return n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });

export function parseXml(xml: string): Node {
  const root: Node = { tag: "", attr: {}, text: "", kids: [] };
  const stack = [root];
  const token =
    /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const m of xml.matchAll(token)) {
    const top = stack[stack.length - 1];
    if (m[5]) top.text += unescape(m[5]);
    else if (m[2] && m[1]) {
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      const attr: Record<string, string> = {};
      for (const a of m[3].matchAll(
        /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
      )) {
        attr[a[1]] = unescape(a[2] ?? a[3]);
      }
      const node: Node = { tag: m[2], attr, text: "", kids: [] };
      top.kids.push(node);
      if (!m[4]) stack.push(node);
    }
  }
  return root;
}

export const kid = (n: Node | undefined, tag: string) =>
  n?.kids.find((k) => k.tag === tag);
export const kids = (n: Node | undefined, tag: string) =>
  n?.kids.filter((k) => k.tag === tag) ?? [];

// --------------------------------------------------------------- the items

export const ITEM_CLASS: Partial<Record<ItemCategory, string>> = {
  [ItemCategory.Helmet]: "Helmets",
  [ItemCategory.BodyArmour]: "Body Armours",
  [ItemCategory.Gloves]: "Gloves",
  [ItemCategory.Boots]: "Boots",
  [ItemCategory.Amulet]: "Amulets",
  [ItemCategory.Belt]: "Belts",
  [ItemCategory.Ring]: "Rings",
  [ItemCategory.Jewel]: "Jewels",
  [ItemCategory.Dagger]: "Daggers",
  [ItemCategory.Claw]: "Claws",
  [ItemCategory.Bow]: "Bows",
  [ItemCategory.Crossbow]: "Crossbows",
  [ItemCategory.Spear]: "Spears",
  [ItemCategory.Flail]: "Flails",
  [ItemCategory.Wand]: "Wands",
  [ItemCategory.Staff]: "Staves",
  [ItemCategory.Warstaff]: "Quarterstaves",
  [ItemCategory.Sceptre]: "Sceptres",
  [ItemCategory.Talisman]: "Talismans",
  [ItemCategory.OneHandedSword]: "One Hand Swords",
  [ItemCategory.TwoHandedSword]: "Two Hand Swords",
  [ItemCategory.OneHandedAxe]: "One Hand Axes",
  [ItemCategory.TwoHandedAxe]: "Two Hand Axes",
  [ItemCategory.OneHandedMace]: "One Hand Maces",
  [ItemCategory.TwoHandedMace]: "Two Hand Maces",
  [ItemCategory.Quiver]: "Quivers",
  [ItemCategory.Focus]: "Foci",
  [ItemCategory.Buckler]: "Bucklers",
  [ItemCategory.Targe]: "Targes",
  [ItemCategory.TowerShield]: "Tower Shields",
  [ItemCategory.CrestShield]: "Crest Shields",
  [ItemCategory.AssassinCoin]: "Prospero's Coins",
  [ItemCategory.Relic]: "Relics",
  [ItemCategory.Charm]: "Charms",
};

export interface PlainItem {
  rarity: string;
  name: string;
  base: string;
  itemLevel?: number;
  quality?: number;
  sockets: number;
  defences: string[];
  implicits: string[];
  runes: string[];
  enchants: string[];
  explicits: Array<{ line: string; kind?: "p" | "s" }>;
  corrupted: boolean;
}

/** The game's advanced copy text for an item that never came through the clipboard */
export function toClipboard(it: PlainItem): string | null {
  const category = ITEM_BY_REF("ITEM", it.base)?.[0]?.craftable?.category;
  const itemClass = category && ITEM_CLASS[category as ItemCategory];
  if (!itemClass) return null;
  const rarity = it.rarity[0].toUpperCase() + it.rarity.slice(1).toLowerCase();
  const head = [`Item Class: ${itemClass}`, `Rarity: ${rarity}`, it.name];
  if (rarity === "Rare" || rarity === "Unique") head.push(it.base);
  const mods = it.explicits.flatMap(({ line, kind }) => {
    if (rarity === "Unique") return ["{ Unique Modifier }", line];
    const place = placeLine(itemClass, line);
    const side = (kind ?? place?.kind) === "s" ? "Suffix" : "Prefix";
    const tier = place ? ` (Tier: ${place.tier})` : "";
    return [`{ ${side} Modifier ""${tier} }`, line];
  });
  const sections = [
    head,
    [...(it.quality ? [`Quality: +${it.quality}%`] : []), ...it.defences],
    it.sockets ? [`Sockets: ${"S ".repeat(it.sockets)}`] : [],
    it.itemLevel ? [`Item Level: ${it.itemLevel}`] : [],
    it.enchants.map((l) => `${l} (enchant)`),
    it.runes.map((l) => `${l} (rune)`),
    it.implicits.flatMap((l) => ["{ Implicit Modifier }", `${l} (implicit)`]),
    mods,
    it.corrupted ? ["Corrupted"] : [],
  ];
  return (
    sections
      .filter((s) => s.length)
      .map((s) => s.join("\n"))
      .join("\n--------\n") + "\n"
  );
}

/** what the game and the trade site copy starts like this */
export const isItemText = (text: string) =>
  /^\s*(?:Item Class|Rarity): \S/.test(text);

const BREAK = "--------";
/** the same item with that price tag */
export const withNote = (text: string, note: string) =>
  text
    .replace(/\r\n/g, "\n")
    .trimEnd()
    .replace(/(?:\n-+)?\nNote: [^\n]*/g, "") + `\n${BREAK}\nNote: ${note}\n`;
const TAGGED = / \((implicit|rune|enchant|desecrated|fractured|crafted)\)$/;
/**
 * A plain Ctrl + C copy, or the trade site's, leaves out which line is what kind
 * of mod, and the parser then sees none. This puts the headings back.
 */
export function withHeadings(text: string): string {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (/^\{ /m.test(clean)) return clean;
  const itemClass = /^Item Class: (.+)$/m.exec(clean)?.[1];
  const rarity = /^Rarity: (.+)$/m.exec(clean)?.[1];
  if (!itemClass || !/^(Magic|Rare|Unique)$/.test(rarity ?? "")) return clean;
  const parts = clean.split(`\n${BREAK}\n`).map((p) => p.split("\n"));
  const level = parts.findIndex((p) => p.some((l) => /^Item Level: /.test(l)));
  if (level === -1) return clean;
  // the first block after the item level that isn't runes or implicits
  const own = parts.findIndex(
    (p, i) =>
      i > level &&
      !p.every((l) => /\((implicit|rune|enchant)\)$/.test(l)) &&
      !/^(Corrupted|Unidentified|Mirrored|Note: .*|Grants Skill: .*)$/.test(
        p[0],
      ),
  );
  return parts
    .map((p, i) =>
      i <= level
        ? p
        : p.flatMap((line) => {
            if (line.endsWith(" (implicit)"))
              return ["{ Implicit Modifier }", line];
            if (i !== own) return [line];
            if (rarity === "Unique") return ["{ Unique Modifier }", line];
            const place = placeLine(itemClass, line.replace(TAGGED, ""));
            const side = place?.kind === "s" ? "Suffix" : "Prefix";
            const tier = place ? ` (Tier: ${place.tier})` : "";
            return [`{ ${side} Modifier ""${tier} }`, line];
          }),
    )
    .map((p) => p.join("\n"))
    .join(`\n${BREAK}\n`)
    .concat("\n");
}

/** "{range:0.5}+(20-30)% to Cold Resistance" becomes "+25% to Cold Resistance" */
export function settleRolls(line: string): string {
  const range = Number(/\{range:([\d.]+)/.exec(line)?.[1] ?? 0.5);
  return line
    .replace(/\{[^}]*\}/g, "")
    .replace(
      /(\d)?\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g,
      (all, rolled, a: string, b: string) => {
        if (rolled) return rolled; // "+24(20-30)" already says what it rolled
        const digits = Math.max(
          ...[a, b].map((x) => x.split(".")[1]?.length ?? 0),
        );
        const value = Number(a) + (Number(b) - Number(a)) * range;
        return String(Number(value.toFixed(digits)));
      },
    )
    .trim();
}

interface PobItem extends PlainItem {
  emptySockets: number;
  open?: { prefixes: number; suffixes: number };
}

const FIELD =
  /^(Unique ID|Item Level|Quality|Sockets|Rune|LevelReq|Implicits|Crafted|Prefix|Suffix|Catalyst|CatalystQuality|Armour|Evasion|Energy Shield|Runic Ward|Spirit|Charm Slots|League|Unreleased|Base Type Id|Version|Selected Version|Base Variant|Selected Base Variant|Variant|Selected Variant|Selected Variant Group|Has Alt Variant[\w ]*|Selected Alt Variant[\w ]*|Allow Duplicate Variants|Radius|Limited to|Talisman Tier|Cluster Jewel[\w ]*): ?(.*)$/;

export function readPobItem(raw: string): PobItem | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rarity = /^Rarity: (\w+)/.exec(lines.shift() ?? "")?.[1];
  if (!rarity || !lines.length) return null;
  const named = rarity === "RARE" || rarity === "UNIQUE";
  const name = lines.shift()!;
  const base = named
    ? (lines.shift() ?? "")
    : rarity === "MAGIC"
      ? (magicBasetype(name) ?? name)
      : name.replace(/^(Superior|Exceptional) /, "");
  const it: PobItem = {
    rarity,
    name,
    base,
    sockets: 0,
    emptySockets: 0,
    defences: [],
    implicits: [],
    runes: [],
    enchants: [],
    explicits: [],
    corrupted: false,
  };
  let implicitsLeft = -1;
  let variant = "";
  let tagged = true;
  for (const line of lines) {
    const field = line.startsWith("{") ? null : FIELD.exec(line);
    // once the mods begin only these can still be fields
    if (field && implicitsLeft === -1) {
      const [, key, value] = field;
      if (key === "Item Level") it.itemLevel = Number(value);
      else if (key === "Quality") it.quality = Number(value);
      else if (key === "Sockets") it.sockets += value.split("S").length - 1;
      else if (key === "Rune") it.emptySockets += value === "None" ? 1 : 0;
      else if (key === "Selected Variant") variant = value;
      else if (key === "Evasion") it.defences.push(`Evasion Rating: ${value}`);
      else if (key === "Armour" || key === "Energy Shield") {
        it.defences.push(`${key}: ${value}`);
      } else if (key === "Implicits") implicitsLeft = Number(value) || 0;
      continue;
    }
    if (/^(Twice )?Corrupted$/.test(line)) {
      it.corrupted = true;
      continue;
    }
    if (/^(Mirrored|Sanctified|Requires Class .*)$/.test(line)) continue;
    if (implicitsLeft === -1) continue;
    const forVariant = /\{variant:([\d,]+)\}/.exec(line)?.[1];
    const applies =
      !forVariant || !variant || forVariant.split(",").includes(variant);
    const text = settleRolls(line);
    if (implicitsLeft > 0) {
      implicitsLeft -= 1;
      if (!applies || /^Grants Skill/i.test(text)) continue;
      if (line.includes("{rune}")) it.runes.push(text);
      else if (line.includes("{enchant}")) it.enchants.push(text);
      else it.implicits.push(text);
      continue;
    }
    if (!applies) continue;
    const kind = line.includes("{prefix}")
      ? "p"
      : line.includes("{suffix}")
        ? "s"
        : undefined;
    if (!kind) tagged = false;
    it.explicits.push({ line: text, kind });
  }
  if (rarity === "RARE" && tagged && it.explicits.length) {
    const used = (k: string) =>
      lines.filter((l) => l.startsWith(`${k}: `) && !l.endsWith(": None"))
        .length;
    const p = used("Prefix");
    const s = used("Suffix");
    if (p + s) {
      it.open = { prefixes: Math.max(0, 3 - p), suffixes: Math.max(0, 3 - s) };
    }
  }
  return it;
}

// ----------------------------------------------------------- the character

export const SLOT: Record<string, string> = {
  "Weapon 1": "Set I main hand",
  "Weapon 2": "Set I off hand",
  "Weapon 1 Swap": "Set II main hand",
  "Weapon 2 Swap": "Set II off hand",
  "Weapon 1 Set 3": "Set III main hand",
  "Weapon 2 Set 3": "Set III off hand",
  "Helmet": "Helmet",
  "Body Armour": "Body armour",
  "Gloves": "Gloves",
  "Boots": "Boots",
  "Amulet": "Amulet",
  "Belt": "Belt",
  "Ring 1": "Left ring",
  "Ring 2": "Right ring",
};

export interface PobGear {
  slot: string;
  item: ParsedItem;
  emptySockets: number;
  open?: { prefixes: number; suffixes: number };
}
export interface PobCharacter {
  info: CharacterInfo;
  gear: PobGear[];
  res: Partial<Record<"cold" | "chaos" | "lightning" | "fire", number>>;
  /** null when no points are in the code */
  tree: TreeSpec | null;
}

const ids = (text = "") =>
  text
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

/** "^7" and "^xFFAA00" are Path of Building's color marks */
const clean = (title = "") => title.replace(/\^(x[\da-f]{6}|\d)/gi, "").trim();

function treesOf(root: Node) {
  const tree = kid(root, "Tree");
  const all = kids(tree, "Spec");
  const active = all[Number(tree?.attr.activeSpec ?? 1) - 1] ?? all[0];
  // a build that never had points still has one empty tree
  const used = all.filter((s) => ids(s.attr.nodes).length > 2);
  const specs = used.map<TreeSpec>((s, i) => {
    const sets: TreeSpec["sets"] = {};
    for (const n of [1, 2, 3] as const) {
      const own = ids(kid(s, `WeaponSet${n}`)?.attr.nodes);
      if (own.length) sets[n] = own;
    }
    const attrs: TreeSpec["attrs"] = {};
    const picked = kid(kid(s, "Overrides"), "AttributeOverride")?.attr;
    for (const [key, name] of [
      ["strNodes", "Strength"],
      ["dexNodes", "Dexterity"],
      ["intNodes", "Intelligence"],
    ] as const) {
      for (const id of ids(picked?.[key])) attrs[id] = name;
    }
    return {
      title: clean(s.attr.title) || `Tree ${i + 1}`,
      version: s.attr.treeVersion ?? "",
      classId: Number(s.attr.classInternalId ?? s.attr.classId) || 0,
      ascendancy: s.attr.ascendancyInternalId ?? "",
      nodes: [...new Set(ids(s.attr.nodes))],
      sets,
      attrs,
    };
  });
  return { specs, active: Math.max(0, used.indexOf(active)) };
}

/** The passive trees in a code. Many guides keep one for each stage of leveling. */
export async function readTrees(input: string) {
  const root = kid(parseXml(await decodePob(input)), "PathOfBuilding2");
  if (!root) throw new PobError(BAD_CODE);
  const found = treesOf(root);
  if (!found.specs.length) {
    throw new PobError("This build has no passive points in it.");
  }
  return found;
}

export interface Found {
  code: string;
  /** what holds the code, null when the code itself was pasted */
  link: string | null;
  /** other builds on the same page */
  others: string[];
}
type Get = (url: string) => Promise<Response>;

/** Takes a code, a share link or a guide page. Throws CopyFirst for poe.ninja */
export async function findCode(text: string, get: Get): Promise<Found> {
  const asked = text.trim();
  if (!/^https?:/.test(asked)) return { code: text, link: null, others: [] };
  let link = asked;
  let others: string[] = [];
  if (byCopy(asked)) throw new CopyFirst(asked);
  if (!rawCodeUrl(asked)) {
    if (!isGuidePage(asked)) {
      throw new PobError(
        "That link is not one this can open. Paste the code itself.",
      );
    }
    [link, ...others] = await linksOn(asked, get);
    if (!link) {
      throw new PobError(
        "That page has no Path of Building link this can read. Look for one on it, or paste the code itself.",
      );
    }
  }
  if (byCopy(link)) throw new CopyFirst(link, others);
  try {
    const res = await get(rawCodeUrl(link)!);
    if (!res.ok) throw new Error(String(res.status));
    const code = (await res.text()).trim();
    await decodePob(code);
    return { code, link, others };
  } catch {
    throw new PobError(
      "Could not open that link. Paste the code itself instead.",
    );
  }
}

/** Takes a code or a share link, gives back the code */
export const codeFrom = async (text: string, get: Get): Promise<string> =>
  (await findCode(text, get)).code;

/** a list of sets and the one in use; old codes have no set around them */
function pickSet(all: Node[], id: string | undefined) {
  return {
    sets: all,
    active: Math.max(
      0,
      all.findIndex((s) => s.attr.id === id),
    ),
  };
}
function gearSetsOf(root: Node) {
  const items = kid(root, "Items");
  return pickSet(kids(items, "ItemSet"), items?.attr.activeItemSet);
}
function skillSetsOf(root: Node) {
  const skills = kid(root, "Skills");
  return pickSet(kids(skills, "SkillSet"), skills?.attr.activeSkillSet);
}
const setTitle = (s: Node, i: number) =>
  clean(s.attr.title) || (i ? `Set ${i + 1}` : "Default");

function readGear(root: Node, set: Node | undefined) {
  const byId = new Map(
    kids(kid(root, "Items"), "Item").map((n) => [n.attr.id, n.text]),
  );
  const gear: PobGear[] = [];
  const unread: string[] = [];
  for (const { attr } of kids(set, "Slot")) {
    const slot = SLOT[attr.name];
    const raw = byId.get(attr.itemId);
    if (!slot || !raw) continue;
    const plain = readPobItem(raw);
    const text = plain && toClipboard(plain);
    const parsed = text ? parseClipboard(text) : null;
    if (!plain || !parsed?.isOk()) {
      unread.push(plain ? `${slot} (${plain.name})` : slot);
      continue;
    }
    gear.push({
      slot,
      item: parsed.value,
      emptySockets: plain.emptySockets,
      open: plain.corrupted ? undefined : plain.open,
    });
  }
  return { gear, unread };
}

/** What an Assassin's two coins do */
function readCoins(root: Node, set: Node | undefined): string[][] {
  const byId = new Map(
    kids(kid(root, "Items"), "Item").map((n) => [n.attr.id, n.text]),
  );
  return kids(set, "Slot").flatMap(({ attr }) => {
    const raw = /^Prospero's Coin \d$/.test(attr.name) && byId.get(attr.itemId);
    const it = raw && readPobItem(raw);
    return it ? [it.explicits.map((m) => m.line)] : [];
  });
}

/** A magic one has its base inside its name */
const BELT_BASE = /\w+ (?:(?:Life|Mana) Flask|Charm)\b/;
function readBelt(root: Node, set: Node | undefined): BeltItem[] {
  const byId = new Map(
    kids(kid(root, "Items"), "Item").map((n) => [n.attr.id, n.text]),
  );
  return kids(set, "Slot").flatMap(({ attr }) => {
    const raw = /^(Flask|Charm) \d$/.test(attr.name) && byId.get(attr.itemId);
    const [head = "", name = "", next = ""] = raw
      ? raw
          .trim()
          .split(/\r?\n/)
          .map((l) => clean(l))
      : [];
    const unique = /UNIQUE/i.test(head);
    const base = BELT_BASE.exec(unique ? next : name)?.[0];
    return base ? [{ base, ...(unique && { unique: name }) }] : [];
  });
}

/** Jewels belong to the tree in use, not to a gear set */
function readJewels(root: Node): WornJewel[] {
  const tree = kid(root, "Tree");
  const all = kids(tree, "Spec");
  const spec = all[Number(tree?.attr.activeSpec ?? 1) - 1] ?? all[0];
  const byId = new Map(
    kids(kid(root, "Items"), "Item").map((n) => [n.attr.id, n.text]),
  );
  return kids(kid(spec, "Sockets"), "Socket").flatMap(({ attr }) => {
    const raw = byId.get(attr.itemId);
    const it = raw && readPobItem(raw);
    if (!it) return [];
    return [
      {
        node: Number(attr.nodeId),
        name: it.name,
        base: it.base,
        rarity: it.rarity,
        lines: [
          ...it.enchants,
          ...it.implicits,
          ...it.explicits.map((m) => m.line),
        ],
      },
    ];
  });
}

const SUPPORTS = new Set(SUPPORT_ROWS.map(([name]) => name));
function readSkills(set: Node | undefined) {
  // `at` counts every group, as the build's main group does
  return kids(set, "Skill").flatMap<{ at: number; skills: SkillInfo[] }>(
    (group, at) => {
      // skills that come from an item or are the plain weapon attack have a source
      if (
        group.attr.enabled === "false" ||
        group.attr.removed ||
        group.attr.source
      )
        return [];
      const gems = kids(group, "Gem").filter((g) => g.attr.enabled !== "false");
      // a code this app wrote has names only
      const isSupport = (g: Node) =>
        g.attr.gemId
          ? /\/SupportGem/.test(g.attr.gemId)
          : SUPPORTS.has(g.attr.nameSpec) &&
            (g !== gems[0] || !SKILL_ROWS[g.attr.nameSpec]);
      const supports = gems.filter(isSupport).map((g) => g.attr.nameSpec);
      const skills = gems
        .filter((g) => !isSupport(g) && g.attr.nameSpec)
        .map((g) => ({
          name: g.attr.nameSpec,
          level: Number(g.attr.level) || 1,
          quality: Number(g.attr.quality) || 0,
          supports,
          sets: [1, 2, 3].filter((n) => group.attr[`set${n}`] !== "false"),
        }));
      return [{ at, skills }];
    },
  );
}

export interface PobBuild {
  className: string;
  ascendancy: string;
  level: number;
  skillSets: GuideBuild["skillSets"];
  skillPick: number;
  gearSets: Array<{
    title: string;
    gear: PobGear[];
    unread: string[];
    at: number;
  }>;
  gearPick: number;
}
/** Skills and gear of someone else's build, every stage of it; empty lists when it has none */
export async function readBuild(input: string): Promise<PobBuild> {
  const root = kid(parseXml(await decodePob(input)), "PathOfBuilding2");
  if (!root) throw new PobError(BAD_CODE);
  const build = kid(root, "Build");
  const mainAt = Number(build?.attr.mainSocketGroup ?? 1) - 1;

  const skills = skillSetsOf(root);
  const skillSets = skills.sets.map((s, i) => {
    const groups = readSkills(s);
    return {
      at: i,
      title: setTitle(s, i),
      skills: groups.flatMap((g) => g.skills),
      // the number belongs to the set in use, so other stages don't have one
      main:
        i === skills.active
          ? (groups.find((g) => g.at === mainAt)?.skills.map((x) => x.name) ??
            [])
          : [],
      active: i === skills.active,
    };
  });
  const usedSkills = skillSets.filter((s) => s.skills.length);
  const items = gearSetsOf(root);
  const gearSets = items.sets.map((s, i) => ({
    at: i,
    title: setTitle(s, i),
    ...readGear(root, s),
    active: i === items.active,
  }));
  const usedGear = gearSets.filter((s) => s.gear.length);
  return {
    className: build?.attr.className ?? "",
    ascendancy: build?.attr.ascendClassName ?? "",
    level: Number(build?.attr.level) || 1,
    skillSets: usedSkills.map(({ title, skills, main, at }) => ({
      at,
      title,
      skills,
      main,
    })),
    skillPick: Math.max(
      0,
      usedSkills.findIndex((s) => s.active),
    ),
    gearSets: usedGear.map(({ title, gear, unread, at }) => ({
      at,
      title,
      gear,
      unread,
    })),
    gearPick: Math.max(
      0,
      usedGear.findIndex((s) => s.active),
    ),
  };
}

export async function readCharacter(input: string): Promise<PobCharacter> {
  const root = kid(parseXml(await decodePob(input)), "PathOfBuilding2");
  const build = kid(root, "Build");
  if (!root || !build) throw new PobError(BAD_CODE);

  const stats: Record<string, number> = {};
  for (const { attr } of kids(build, "PlayerStat")) {
    const n = Number(attr.value);
    if (Number.isFinite(n)) stats[attr.stat] = n;
  }

  const bonuses = addCampaign(root, Number(build.attr.level) || 1, stats);
  const penalty = campaignPenalty(root, Number(build.attr.level) || 1, stats);

  const { sets, active } = gearSetsOf(root);
  const { gear, unread } = readGear(root, sets[active]);
  const skillSets = skillSetsOf(root);
  const groups = readSkills(skillSets.sets[skillSets.active]);
  const skills = groups.flatMap((g) => g.skills);
  const mainAt = Number(build.attr.mainSocketGroup ?? 1) - 1;

  if (!gear.length && !skills.length) {
    throw new PobError(
      "This build has no gear or skills in it. In Path of Building import your character's Items and Skills first.",
    );
  }

  const res: PobCharacter["res"] = {};
  for (const [el, key] of [
    ["cold", "ColdResist"],
    ["chaos", "ChaosResist"],
    ["lightning", "LightningResist"],
    ["fire", "FireResist"],
  ] as const) {
    if (stats[key] != null)
      res[el] = stats[key] + (stats[`${key}OverCap`] ?? 0);
  }

  const trees = treesOf(root);
  return {
    gear,
    res,
    tree: trees.specs[trees.active] ?? null,
    info: {
      importedAt: Date.now(),
      level: Number(build.attr.level) || 1,
      className: build.attr.className ?? "",
      ascendancy: build.attr.ascendClassName ?? "",
      stats: Object.fromEntries(
        KEPT_STATS.filter((k) => stats[k] != null).map((k) => [k, stats[k]]),
      ),
      skills,
      main: groups.find((g) => g.at === mainAt)?.skills.map((s) => s.name),
      unread,
      ...(!Object.keys(res).length && { noRes: true as const }),
      jewels: readJewels(root),
      belt: readBelt(root, sets[active]),
      coins: readCoins(root, sets[active]),
      ...(bonuses && { bonuses: true as const }),
      ...(penalty != null && { penalty }),
    },
  };
}

/** What the campaign gives everyone and the numbers of a build can lack. The
 * engine adds the same, see withCampaign in main/src/pob/engine.ts. */
const LACKED: Record<string, number> = {
  ColdResist: 10,
  FireResist: 10,
  LightningResist: 10,
  Spirit: 100,
  SpiritUnreserved: 100,
};
/**
 * Some codes come with every campaign bonus switched off, which nobody can be at
 * that level: SiahZ's has 94 more spirit in use than there is. Then they are added.
 */
function addCampaign(
  root: Node,
  level: number,
  stats: Record<string, number>,
): boolean {
  if (level < 65) return false;
  const config = kid(root, "Config");
  const sets = kids(config, "ConfigSet");
  const used =
    sets.find((s) => s.attr.id === config?.attr.activeConfigSet) ?? config;
  const quests = kids(used, "Input").filter(
    (n) => n.attr.boolean && /^quest/.test(n.attr.name),
  );
  if (quests.length < 9 || quests.some((q) => q.attr.boolean !== "false")) {
    return false;
  }
  for (const [key, more] of Object.entries(LACKED)) {
    if (stats[key] != null) stats[key] += more;
  }
  return true;
}

/**
 * A code for a character in the campaign that names no resistance penalty was
 * left at Path of Building's default, the endgame's 60%. Count the one for its
 * act instead. The penalty counted, or null when the code's own one stands.
 */
function campaignPenalty(
  root: Node,
  level: number,
  stats: Record<string, number>,
): number | null {
  if (level >= PENALTY_LEVEL) return null;
  const config = kid(root, "Config");
  const sets = kids(config, "ConfigSet");
  const used =
    sets.find((s) => s.attr.id === config?.attr.activeConfigSet) ?? config;
  if (kids(used, "Input").some((n) => n.attr.name === "resistancePenalty"))
    return null;
  const penalty = actPenalty(level);
  for (const key of ["FireResist", "ColdResist", "LightningResist"]) {
    if (stats[key] != null) stats[key] += penalty + 60;
  }
  return penalty;
}

const KEPT_STATS = [
  "Life",
  "EnergyShield",
  "Evasion",
  "Armour",
  "Spirit",
  "SpiritUnreserved",
  "Str",
  "ReqStr",
  "Dex",
  "ReqDex",
  "Int",
  "ReqInt",
  "CritChance",
  "CritMultiplier",
];

/** Links that Path of Building's Share button makes, and where the bare code sits. */
const SITES: Array<[RegExp, (id: string) => string]> = [
  [/^https:\/\/pobb\.in\/([\w-]+)/, (id) => `pobb.in/pob/${id}`],
  [/^https:\/\/pob\.codes\/b\/([\w-]+)/, (id) => `api.pob.codes/${id}/raw`],
  [
    /^https:\/\/maxroll\.gg\/poe2\/pob\/([\w-]+)/,
    (id) => `maxroll.gg/poe2/api/pob/${id}`,
  ],
  [/^https:\/\/poe2db\.tw\/pob\/([\w-]+)/, (id) => `poe2db.tw/pob/${id}/raw`],
];
/** A character page on poe.ninja: from a profile, or from the list of builds */
export function ninjaCharacter(text: string) {
  const at = /^https:\/\/poe\.ninja\/poe2\/([^?#]+)/.exec(text.trim())?.[1];
  if (!at) return null;
  let s: string[];
  try {
    s = at.replace(/\/$/, "").split("/").map(decodeURIComponent);
  } catch {
    return null;
  }
  if (s.some((x) => !x || /^\.+$|[/\\]/.test(x))) return null;
  if (s.length === 5 && s[0] === "profile" && s[3] === "character") {
    return { account: s[1].replace("#", "-"), league: s[2], name: s[4] };
  }
  if (s.length === 5 && s[0] === "builds" && s[2] === "character") {
    return { account: s[3].replace("#", "-"), league: s[1], name: s[4] };
  }
  return null;
}

/** Any page of yours on poe.ninja, as a whole link: your profile and your account
 * lead to the character as well. null for a shared build, which is not a page of
 * yours, and for everything else */
export function ninjaPage(text: string): string | null {
  const at = /^(?:https?:\/\/)?(?:www\.)?poe\.ninja(\/\S*)?$/i.exec(
    text.trim(),
  );
  const path = at?.[1] ?? "/account";
  return at && !/^\/(?:poe2\/)?pob\//.test(path)
    ? `https://poe.ninja${path}`
    : null;
}

/** Builds on poe.ninja: its API is closed to other apps but for prices, see
 * poe.ninja/docs/api, so the code comes by your clipboard */
export const byCopy = (link: string) =>
  ninjaCharacter(link) != null ||
  /^https:\/\/poe\.ninja\/(?:poe2\/)?pob\/[\w-]+/.test(link.trim());

const PAGES =
  /^https:\/\/(www\.poebuilds\.cc\/poe2\/|poebuilds\.cc\/poe2\/|maxroll\.gg\/poe2\/(?!planner)|mobalytics\.gg\/poe-2\/)/;
export const isGuidePage = (text: string) => PAGES.test(text.trim());
/** Whether the build behind it can change: a share link always holds the same one */
export const canChange = (link: string) =>
  ninjaCharacter(link) != null || (isGuidePage(link) && !rawCodeUrl(link));

async function linksOn(page: string, get: Get): Promise<string[]> {
  let html = "";
  try {
    const res = await get(
      page
        .replace(/^https:\/\/(www\.)?poebuilds\.cc/, "www.poebuilds.cc")
        .replace(/^https:\/\//, ""),
    );
    if (res.ok) html = await res.text();
  } catch {
    // said below
  }
  if (!html) {
    throw new PobError(
      "Could not open that page. Copy the Path of Building link from it and paste that.",
    );
  }
  return linksIn(html);
}
/** Build links in a page, those that open by themselves first */
export function linksIn(html: string): string[] {
  const text = html.replace(/\\u002F|\\\//gi, "/").replace(/&amp;/g, "&");
  const all = [...text.matchAll(/https:\/\/[^\s"'<>\\)\]]+/g)]
    .map((m) => m[0].replace(/[.,;]+$/, ""))
    .filter((u) => rawCodeUrl(u) || byCopy(u));
  const once = [...new Set(all.map((u) => u.replace(/[?#].*$/, "")))];
  return [
    ...once.filter((u) => !byCopy(u)),
    ...once.filter((u) => byCopy(u)),
  ].slice(0, 12);
}

/** "pobb.in/abc", or the character's name */
export const linkName = (link: string) =>
  ninjaCharacter(link)?.name ??
  link
    .trim()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[?#].*$/, "");

/** The address of the raw code behind a share link, null when the text is not such a link */
export function rawCodeUrl(text: string): string | null {
  for (const [re, url] of SITES) {
    const m = re.exec(text.trim());
    if (m) return url(m[1]);
  }
  return null;
}
