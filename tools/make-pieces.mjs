// What the build planner knows of bases and uniques, from Path of Building's tables
// (MIT): what a base needs, what it has built in, and the mods of every unique.
//
//   git clone --depth 1 https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2
//   node tools/make-pieces.mjs PathOfBuilding-PoE2/src renderer/public/data/gloam/pieces.json
//
// Run it again after each patch, after make-craft.py.
import fs from "node:fs";
import path from "node:path";

const [src, out] = process.argv.slice(2);
const read = (dir) =>
  fs
    .readdirSync(path.join(src, "Data", dir))
    .filter((f) => f.endsWith(".lua"))
    .sort()
    .map((f) => fs.readFileSync(path.join(src, "Data", dir, f), "latin1"))
    .map((text) => Buffer.from(text, "latin1").toString("utf8"));

/** what a character can wear and the planner has a slot for */
const KINDS =
  /^(Amulet|Belt|Body Armour|Boots|Buckler|Claw|Crossbow|Bow|Dagger|Flail|Focus|Gloves|Helmet|One Hand \w+|Two Hand \w+|Quarterstaff|Staff|Warstaff|Quiver|Ring|Sceptre|Shield|Targe|Tower Shield|Crest Shield|Spear|Talisman|Wand)$/;

const num = (block, key) =>
  Number(new RegExp(`\\b${key} = (-?[\\d.]+)`).exec(block)?.[1] ?? 0);
const bases = {};
for (const text of read("Bases")) {
  for (const block of text.split("\nitemBases[").slice(1)) {
    const field = (k) => new RegExp(`\\n\\t${k} = "([^"]*)"`).exec(block)?.[1];
    const part = (k) =>
      new RegExp(`\\n\\t${k} = \\{(.*)\\}`).exec(block)?.[1] ?? "";
    const name = field("name");
    const kind = field("type");
    if (!name || !KINDS.test(kind) || bases[name]) continue;
    if (/not_for_sale = true/.test(block)) continue;
    const req = part("req");
    const armour = part("armour");
    const weapon = part("weapon");
    const has = (from, keys) => keys.map((k) => num(from, k));
    bases[name] = [
      kind,
      num(req, "level"),
      has(req, ["str", "dex", "int"]),
      (field("implicit") ?? "").split("\\n").filter(Boolean),
      armour
        ? has(armour, ["Armour", "Evasion", "EnergyShield"])
        : weapon
          ? [
              (num(weapon, "PhysicalMin") + num(weapon, "PhysicalMax")) / 2 +
                ["Fire", "Cold", "Lightning", "Chaos"].reduce(
                  (a, e) =>
                    a + (num(weapon, `${e}Min`) + num(weapon, `${e}Max`)) / 2,
                  0,
                ),
              num(weapon, "CritChanceBase"),
              num(weapon, "AttackRateBase"),
            ]
          : [],
    ];
  }
}

/** lines that describe the item and are no mods */
const ABOUT =
  /^(Version|Variant|League|Source|Implicits|Selected [\w ]+|Has Alt Variant[\w ]*|Requires Level \d+|LevelReq|Limited to|Sockets|Radius|Base Type Id|Crafted|Allow Duplicate Variants|Quality|Unreleased|Item Level)\b:? ?(.*)$/;
const uniques = [];
let skipped = 0;
for (const text of read("Uniques")) {
  for (const [, raw] of text.matchAll(/\[\[\n?([\s\S]*?)\]\]/g)) {
    const [name, ...rest] = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const count = (k) => rest.filter((l) => l.startsWith(`${k}: `)).length;
    // the newest state of it; of several kinds the last one listed
    const last = { version: count("Version"), variant: count("Variant") };
    const lists = (l) =>
      ["version", "variant"].every((k) => {
        const only = new RegExp(`\\{${k}:([\\d,]+)\\}`).exec(l)?.[1];
        return !only || !last[k] || only.split(",").includes(String(last[k]));
      });
    // a base that a patch changed stands there once for each version, and not
    // always on the second line
    const plain = (l) => l.replace(/\{[^}]*\}/g, "").trim();
    const isBase = (l) => plain(l) in bases;
    const base = rest.filter(isBase).filter(lists).map(plain).at(-1);
    if (!base) {
      skipped += 1;
      continue;
    }
    let implicits = 0;
    let level = bases[base][1];
    const own = [];
    for (const l of rest) {
      const about = l.startsWith("{") ? null : ABOUT.exec(l);
      if (about?.[1] === "Implicits") implicits = Number(about[2]) || 0;
      const asks = /^(?:Requires Level|LevelReq:?) (\d+)/.exec(l)?.[1];
      if (asks) level = Number(asks);
      if (!about && !isBase(l)) own.push(l);
    }
    const clean = (list) =>
      list
        .filter(lists)
        .map(plain)
        .filter(Boolean);
    uniques.push([
      name,
      base,
      level,
      clean(own.slice(0, implicits)),
      clean(own.slice(implicits)),
      ...(last.variant > 1 ? [1] : []),
    ]);
  }
}
fs.writeFileSync(out, JSON.stringify({ bases, uniques }));
console.log(
  `${Object.keys(bases).length} bases, ${uniques.length} uniques, ${skipped} skipped, ${(fs.statSync(out).size / 1e3).toFixed(0)} KB`,
);
