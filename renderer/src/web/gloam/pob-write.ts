// Writes the build on the planner as a Path of Building code. A build that came
// from a code keeps what the planner doesn't show, such as jewels and settings.
import type { GuideBuild, TreeSpec } from "./config";
import {
  decodePob,
  ITEM_CLASS,
  kid,
  kids,
  type Node,
  parseXml,
  SLOT,
} from "./pob";

const node = (
  tag: string,
  attr: Record<string, string> = {},
  children: Node[] = [],
  text = "",
): Node => ({ tag, attr, text, kids: children });

const MARKS: Record<string, string> = {
  "<": "&lt;",
  ">": "&gt;",
  "&": "&amp;",
  '"': "&quot;",
  "\n": "&#10;",
};
const escape = (s: string, attr = false) =>
  s.replace(attr ? /[<>&"\n]/g : /[<>&]/g, (c) => MARKS[c]);
function write(n: Node): string {
  const attr = Object.entries(n.attr)
    .map(([k, v]) => ` ${k}="${escape(v, true)}"`)
    .join("");
  const inside = escape(n.text.trim()) + n.kids.map(write).join("");
  return inside
    ? `<${n.tag}${attr}>${inside}</${n.tag}>`
    : `<${n.tag}${attr}/>`;
}

const EMPTY = () =>
  node("PathOfBuilding2", {}, [
    node("Build", { viewMode: "ITEMS", targetVersion: "0_1" }),
    node("Skills", {}, []),
    node("Items", {}, []),
    node("Tree", {}, []),
  ]);

function skillNodes(set: GuideBuild["skillSets"][number]) {
  // one group a skill; a guide can list a support twice when a group had two skills
  return set.skills.map((s) =>
    node(
      "Skill",
      {
        enabled: "true",
        mainActiveSkill: "1",
        ...Object.fromEntries(
          [1, 2, 3].map((n) => [
            `set${n}`,
            String(!s.sets.length || s.sets.includes(n)),
          ]),
        ),
      },
      [
        node("Gem", {
          nameSpec: s.name,
          level: String(s.level),
          quality: String(s.quality),
          enabled: "true",
          count: "1",
        }),
        ...s.supports.map((name) =>
          node("Gem", {
            nameSpec: name,
            level: "1",
            quality: "0",
            enabled: "true",
            count: "1",
          }),
        ),
      ],
    ),
  );
}

export interface Planned {
  guide: GuideBuild;
  tree: TreeSpec | null;
  level: number;
  /** jewels for the tree's sockets, in Path of Building's own text */
  jewels?: Array<{ node: number; text: string }>;
  /** lines that count on top of everything */
  extra?: string[];
}
export async function planXml({ guide, tree, level, jewels, extra }: Planned) {
  let root = EMPTY();
  if (guide.code) {
    // a code that no longer reads is no reason to lose the plan
    const old = await decodePob(guide.code).then(
      (xml) => kid(parseXml(xml), "PathOfBuilding2"),
      () => undefined,
    );
    if (old) root = old;
  }
  const part = (tag: string) => {
    let n = kid(root, tag);
    if (!n) root.kids.push((n = node(tag)));
    return n;
  };

  const build = part("Build");
  build.attr.level = String(level);
  build.attr.characterLevelAutoMode = "false";
  if (guide.className) build.attr.className = guide.className;
  build.attr.ascendClassName = guide.ascendancy || "None";

  if (extra?.length) {
    const config = part("Config");
    config.attr.activeConfigSet = "1";
    config.kids = [
      node("ConfigSet", { id: "1", title: "Default" }, [
        node(
          "CustomModifierBlock",
          { title: "Default", enabled: "true" },
          [],
          extra.join("\n"),
        ),
      ]),
    ];
  }

  // ---- skills
  const skills = part("Skills");
  const set = guide.skillSets[guide.skillPick];
  if (set) {
    const all = kids(skills, "SkillSet");
    let to = set.at == null ? undefined : all[set.at];
    if (!to || set.own) {
      const made = node(
        "SkillSet",
        { id: to?.attr.id ?? freeId(all), title: set.title },
        [
          ...skillNodes(set),
          // skills that come with an item stay with it
          ...kids(to, "Skill").filter((g) => g.attr.source),
        ],
      );
      if (to) skills.kids[skills.kids.indexOf(to)] = made;
      else skills.kids.push(made);
      to = made;
    }
    skills.attr.activeSkillSet = to.attr.id;
    const main = set.main[0];
    const at = kids(to, "Skill").findIndex((g) =>
      kids(g, "Gem").some((x) => x.attr.nameSpec === main),
    );
    if (main && at !== -1) build.attr.mainSocketGroup = String(at + 1);
    else if (set.own) build.attr.mainSocketGroup = "1";
  }

  // ---- gear
  const items = part("Items");
  const gear = guide.gearSets[guide.gearPick];
  if (gear) {
    const all = kids(items, "ItemSet");
    let to = gear.at == null ? undefined : all[gear.at];
    if (!to) {
      to = node("ItemSet", { id: freeId(all), title: gear.title });
      items.kids.push(to);
    }
    items.attr.activeItemSet = to.attr.id;
    let next =
      Math.max(0, ...kids(items, "Item").map((i) => Number(i.attr.id) || 0)) +
      1;
    for (const [name, slot] of Object.entries(SLOT)) {
      const piece = gear.gear.find((g) => g.slot === slot);
      const there = kids(to, "Slot").find((s) => s.attr.name === name);
      if (piece && there && !piece.own) continue;
      // one that could not be read is still in the build
      if (!piece && gear.unread.some((u) => u.startsWith(slot))) continue;
      if (there) to.kids.splice(to.kids.indexOf(there), 1);
      if (!piece?.text) continue;
      const id = String(next++);
      items.kids.splice(
        items.kids.findIndex((k) => k.tag !== "Item"),
        0,
        node("Item", { id }, [], pobItem(piece.text)),
      );
      to.kids.push(node("Slot", { name, itemId: id }));
    }
  }

  // ---- passive tree
  if (tree) {
    const trees = part("Tree");
    const all = kids(trees, "Spec");
    // the one it was read from, so its jewels stay in their sockets
    const share = (s: Node) => {
      const own = new Set((s.attr.nodes ?? "").split(",").map(Number));
      return tree.nodes.filter((id) => own.has(id)).length;
    };
    const like = [...all]
      .filter(
        (s) =>
          Number(s.attr.classInternalId) === tree.classId &&
          (tree.nodes.length < 3 || share(s) > 0),
      )
      .sort((a, b) => share(b) - share(a))[0];
    const spec = like ?? node("Spec", { title: tree.title });
    if (!like) trees.kids.push(spec);
    Object.assign(spec.attr, {
      treeVersion: tree.version,
      classInternalId: String(tree.classId),
      ascendancyInternalId: tree.ascendancy,
      nodes: tree.nodes.join(","),
    });
    // ids of the older format would win over the ones above
    delete spec.attr.classId;
    delete spec.attr.ascendClassId;
    spec.kids = spec.kids.filter(
      (k) => !/^(WeaponSet\d|Overrides|URL)$/.test(k.tag),
    );
    for (const n of [1, 2, 3] as const)
      if (tree.sets[n]?.length)
        spec.kids.push(
          node(`WeaponSet${n}`, { nodes: tree.sets[n].join(",") }),
        );
    const having = (name: string) =>
      Object.entries(tree.attrs)
        .filter(([, v]) => v === name)
        .map(([id]) => id)
        .join(",");
    spec.kids.push(
      node("Overrides", {}, [
        node("AttributeOverride", {
          strNodes: having("Strength"),
          dexNodes: having("Dexterity"),
          intNodes: having("Intelligence"),
        }),
      ]),
    );
    if (jewels?.length) {
      let id = Math.max(
        0,
        ...kids(items, "Item").map((i) => Number(i.attr.id) || 0),
      );
      const sockets = jewels.map(({ node: at, text }) => {
        items.kids.unshift(node("Item", { id: String(++id) }, [], text));
        return node("Socket", { nodeId: String(at), itemId: String(id) });
      });
      spec.kids = spec.kids.filter((k) => k.tag !== "Sockets");
      spec.kids.push(node("Sockets", {}, sockets));
    }
    trees.attr.activeSpec = String(kids(trees, "Spec").indexOf(spec) + 1);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${write(root)}`;
}
const freeId = (all: Node[]) =>
  String(Math.max(0, ...all.map((s) => Number(s.attr.id) || 0)) + 1);

const CLASSES = new Set(Object.values(ITEM_CLASS));
/** Path of Building's own way to write an item, from the game's copy text */
export function pobItem(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  // both open with the rarity, and the game's "Item Class" line is what it skips
  const itemClass = /^Item Class: (.+)$/.exec(lines[0])?.[1];
  const body = itemClass && CLASSES.has(itemClass) ? lines.slice(1) : lines;
  return toPob(body);
}
function toPob(lines: string[]) {
  const head: string[] = [];
  const about: string[] = [];
  const built: string[] = [];
  const own: string[] = [];
  let side = "";
  let mods = false;
  let first = true;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^-{8}$/.test(line)) {
      first = false;
      continue;
    }
    if (first) {
      head.push(
        line.replace(
          /^Rarity: (\w+)$/,
          (_, r: string) => `Rarity: ${r.toUpperCase()}`,
        ),
      );
      continue;
    }
    const mod = /^\{ (\w+(?: \w+)*?) Modifier/.exec(line)?.[1];
    if (line.startsWith("{")) {
      side = /Prefix/.test(mod ?? "")
        ? "{prefix}"
        : /Suffix/.test(mod ?? "")
          ? "{suffix}"
          : "";
      mods = true;
      continue;
    }
    const tag = / \((implicit|rune|enchant)\)$/.exec(line)?.[1];
    const said = line
      .replace(/ \((implicit|rune|enchant|desecrated|fractured|crafted)\)$/, "")
      .replace(/(\d)\([^)]*\d[^)]*\)/g, "$1");
    if (tag) {
      built.push(`${tag === "implicit" ? "" : `{${tag}}`}${said}`);
      if (tag !== "implicit") continue;
    } else if (/^(Item Level|Base Type Id): /.test(line)) {
      about.push(line);
      mods = true;
    } else if (/^Quality: \+?(\d+)/.test(line))
      about.push(`Quality: ${/\d+/.exec(line)![0]}`);
    else if (/^Sockets: /.test(line)) about.push(line);
    else if (/^(Corrupted|Mirrored)$/.test(line)) own.push(line);
    else if (mods && !/^(Requires|Note)\b/.test(line)) own.push(side + said);
  }
  return [
    ...head,
    ...about,
    `Implicits: ${built.length}`,
    ...built,
    ...own,
  ].join("\n");
}

export async function encodePob(xml: string): Promise<string> {
  const stream = new Blob([xml])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_");
}
