// What a player can be short of, in the words people use for it, and what helps.
// The words of the tips are by hand, from the game's own texts (skill-data.ts) and
// the rules in mechanics.ts; how much each thing does for you is worked out on your
// own build in answer.ts. No Vue here, so it can be tested alone.
import { aOrAn } from "./words";
import type { EngineVitals } from "@ipc/engine";
import type { Element } from "./config";
import type { Place } from "./nav";
import type { PlayStyle } from "./style";

export const WHERE = [
  "Skills and gems",
  "Gear",
  "Passive tree",
  "Flasks and charms",
  "How you play",
] as const;
export type Where = (typeof WHERE)[number];

export type Hurt = Element | "physical";
export type Ailment =
  "freeze" | "shock" | "ignite" | "bleed" | "poison" | "curse" | "slow";

export interface Tip {
  where: Where;
  text: string;
  why?: string;
}
/** What the tips can go by */
export interface About {
  style: PlayStyle;
  level: number;
  res: Partial<Record<Element, number | null>>;
  /** the gems you have, supports too */
  gems: Set<string>;
  /** Spirit to spare, null when not known */
  spirit: number | null;
  hurt?: Hurt;
  ailment?: Ailment;
}
/** A number of yours that the problem is about; more is better */
export interface Measure {
  of: (v: EngineVitals) => number;
  say: (v: EngineVitals) => string;
  /** how much counts as twice as good, when yours is near nothing */
  scale?: (v: EngineVitals) => number;
}
export interface Trouble {
  id: string;
  name: string;
  /** how somebody would put it, for the buttons */
  ask: string;
  words: Array<[RegExp, number]>;
  /** it isn't this one when these are there */
  unless?: RegExp;
  measure?: (a: About) => Measure;
  /** supports to try on the skill */
  supports?: string[];
  /** every support that adds damage */
  allSupports?: true;
  /** supports that go on a buff that is always on */
  onBuff?: string[];
  /** try it without each support it has, and at a lower level */
  lighter?: true;
  /** groups of mods in craft.json, with a word on those no number shows */
  mods?: (a: About) => Array<[group: string, unseen?: string]>;
  /** mods by how you hit */
  damageMods?: true;
  tree?: (a: About) => RegExp;
  /** Spirit gems that help */
  buffs?: (a: About) => string[];
  /** the steps of What to fix that are about it */
  steps?: RegExp;
  tips: (a: About) => Tip[];
  links: Array<[name: string, to: Place]>;
}

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const one = (n: number) => String(Math.round(n * 10) / 10);

// ------------------------------------------------------------ the numbers

/** what comes back a second while you fight */
export const manaBack = (v: EngineVitals) =>
  v.manaRegen + v.manaLeech + v.manaHit;
/** how long a full pool lasts while you keep using the skill, in seconds */
export const manaFor = (v: EngineVitals) => {
  const net = v.spend - manaBack(v);
  return net > 0.05 ? v.mana / net : Infinity;
};
const lifeBack = (v: EngineVitals) =>
  v.lifeRegen + v.lifeLeech + v.lifeHit - v.lifeSpend;
/** energy shield you have back this long after the last hit */
const AFTER = 6;
const shieldBack = (v: EngineVitals) =>
  Math.min(
    v.shield,
    Math.max(0, AFTER - v.delay) * v.recharge +
      AFTER * (v.shieldRegen + v.shieldLeech),
  );
const HIT: Record<Hurt, keyof EngineVitals> = {
  physical: "maxPhys",
  fire: "maxFire",
  cold: "maxCold",
  lightning: "maxLightning",
  chaos: "maxChaos",
};
const weakest = (v: EngineVitals) =>
  (Object.entries(HIT) as Array<[Hurt, keyof EngineVitals]>)
    .filter(([, k]) => v[k] > 0)
    .sort((a, b) => v[a[1]] - v[b[1]])[0]?.[0] ?? "physical";

const MANA: Measure = {
  // past the point where it never runs out, what is left over counts
  of: (v) => {
    const t = manaFor(v);
    return t < 1000 ? t : 1000 + manaBack(v) - v.spend;
  },
  say: (v) => {
    const t = manaFor(v);
    if (t >= 1000) return "never runs out";
    return t < 300 ? `lasts ${one(t)} s` : "lasts over 5 minutes";
  },
};
const POOL: Measure = {
  of: (v) => v.pool,
  say: (v) => `${whole(v.pool)} damage to kill you`,
};
const hitOf = (hurt?: Hurt): Measure => ({
  of: (v) => v[HIT[hurt ?? weakest(v)]],
  say: (v) => {
    const kind = hurt ?? weakest(v);
    return `a ${kind} hit of ${whole(v[HIT[kind]])} kills you`;
  },
});
const LIFE: Measure = {
  of: lifeBack,
  say: (v) => `${one(lifeBack(v))} life a second`,
  scale: (v) => Math.max(Math.abs(lifeBack(v)), v.life * 0.03),
};
const SHIELD: Measure = {
  of: shieldBack,
  say: (v) => `${whole(shieldBack(v))} back ${AFTER} s after a hit`,
  scale: (v) => Math.max(shieldBack(v), 50),
};
const simple = (
  key: keyof EngineVitals,
  say: (n: number) => string,
): Measure => ({ of: (v) => v[key], say: (v) => say(v[key]) });
const SPIRIT: Measure = {
  of: (v) => v.spiritLeft,
  say: (v) =>
    v.spiritLeft < 0
      ? `${whole(Math.ceil(-v.spiritLeft))} Spirit short`
      : `${whole(Math.floor(v.spiritLeft))} Spirit free`,
  scale: (v) => Math.max(Math.abs(v.spiritLeft), 30),
};
const DAMAGE = simple("damage", (n) => `${whole(n)} damage`);

// -------------------------------------------------------------- shorthand

const gems = (text: string, why?: string): Tip => ({
  where: "Skills and gems",
  text,
  why,
});
const gear = (text: string, why?: string): Tip => ({
  where: "Gear",
  text,
  why,
});
const tree = (text: string, why?: string): Tip => ({
  where: "Passive tree",
  text,
  why,
});
const flask = (text: string, why?: string): Tip => ({
  where: "Flasks and charms",
  text,
  why,
});
const play = (text: string, why?: string): Tip => ({
  where: "How you play",
  text,
  why,
});
const FIX: [string, Place] = ["What to fix", { tab: "character", view: "fix" }];
const GEMS: [string, Place] = [
  "Gems and jewels",
  { tab: "character", view: "gems" },
];
const TREE: [string, Place] = ["Passive tree", { tab: "tree" }];
const DEATHS: [string, Place] = [
  "Deaths",
  { tab: "character", view: "deaths" },
];
const DMG: [string, Place] = [
  "Your damage",
  { tab: "character", view: "damage" },
];
const PLAY: [string, Place] = [
  "How to play",
  { tab: "character", view: "play" },
];
const RES_GROUP: Record<Element, string> = {
  fire: "FireResistance",
  cold: "ColdResistance",
  lightning: "LightningResistance",
  chaos: "ChaosResistance",
};
/** resistances under the cap, the lowest first */
const open = (a: About, only?: Hurt) =>
  (Object.keys(RES_GROUP) as Element[])
    .filter((el) => (!only || el === only) && !(a.style.ci && el === "chaos"))
    .filter((el) => (a.res[el] ?? 75) < 75)
    .sort((x, y) => (a.res[x] ?? 0) - (a.res[y] ?? 0));
const defences = (a: About): Array<[string, string?]> => [
  ...open(a, a.hurt === "physical" ? undefined : a.hurt)
    .slice(0, a.hurt === "physical" ? 0 : 2)
    .map((el): [string] => [RES_GROUP[el]]),
  ...(a.style.ci ? [] : [["IncreasedLife"] as [string]]),
  ...(a.style.noShield ? [] : [["EnergyShield"] as [string]]),
  ...(a.style.evades
    ? [
        ["EvasionAppliesToDeflection"] as [string],
        ["EvasionRating"] as [string],
      ]
    : []),
];
const DEFENCE = (a: About) =>
  new RegExp(
    [
      "maximum Life",
      ...(a.style.noShield ? [] : ["maximum Energy Shield"]),
      ...(a.style.evades ? ["Evasion Rating", "Deflection"] : []),
      ...(a.style.armoured ? ["Armour"] : []),
      ...(a.hurt && a.hurt !== "physical"
        ? [`${a.hurt}.* Resistance`, "Elemental Resistances"]
        : ["Resistance"]),
      ...(a.hurt === "physical" ? ["Physical Damage taken"] : []),
    ].join("|"),
    "i",
  );
const SPARK: Record<Element, [charm: string, gives: string]> = {
  fire: ["Ruby Charm", "+25% fire resistance for 4 seconds after a fire hit"],
  cold: [
    "Sapphire Charm",
    "+25% cold resistance for 4 seconds after a cold hit",
  ],
  lightning: [
    "Topaz Charm",
    "+25% lightning resistance for 4 seconds after a lightning hit",
  ],
  chaos: [
    "Amethyst Charm",
    "+18% chaos resistance for 4 seconds after a chaos hit",
  ],
};
const layersTip = (a: About): Tip[] =>
  a.hurt === "physical"
    ? [
        gear(
          a.style.evades
            ? "More evasion and deflection, then life"
            : "More armour on your pieces, then life or energy shield",
          "No resistance works against physical hits. Armour does much against small hits and little against a boss's slam.",
        ),
      ]
    : [];

/** what each of them needs: the charm, when it works, and a support for a buff */
const AILMENTS: Record<
  Ailment,
  {
    name: string;
    charm: string;
    does: string;
    support?: string;
    mod?: string;
    tree: RegExp;
    tip?: Tip[];
  }
> = {
  freeze: {
    name: "You get chilled or frozen",
    charm: "Thawing Charm",
    does: "It works the moment you are frozen and keeps you from freezing for 3 seconds.",
    support: "Warm Blooded",
    mod: "ReducedFreezeDuration",
    tree: /(Freeze|Chill) (Threshold|Duration on you)|Effect of Chill on you|Ailment Threshold|Cannot be Frozen/i,
  },
  shock: {
    name: "You get shocked",
    charm: "Grounding Charm",
    does: "It works the moment you are shocked and keeps shock off for 3 seconds.",
    support: "Strong Hearted",
    mod: "ReducedShockDuration",
    tree: /effect of Shock on you|Shock duration on you|Ailment Threshold/i,
  },
  ignite: {
    name: "You get ignited",
    charm: "Dousing Charm",
    does: "It works the moment you are ignited and keeps ignite off for 3 seconds.",
    support: "Cool Headed",
    mod: "ReducedBurnDuration",
    tree: /Ignite on you|Ignite Duration on you|Ailment Threshold/i,
  },
  bleed: {
    name: "You bleed",
    charm: "Staunching Charm",
    does: "It works when you start bleeding and keeps it off for 3 seconds.",
    mod: "ReducedBleedDuration",
    tree: /Bleeding on You|duration of Ailments on you/i,
    tip: [
      play(
        "Stand still or walk less until it stops, when the fight lets you",
        "Bleeding does double damage while you move, and it goes around energy shield.",
      ),
    ],
  },
  poison: {
    name: "You get poisoned",
    charm: "Antidote Charm",
    does: "It works the moment you are poisoned and keeps poison off for 3 seconds.",
    mod: "ReducedPoisonDuration",
    tree: /Poison Duration on you|duration of Ailments on you/i,
    tip: [
      gear(
        "Chaos resistance on rings, amulet, belt and armour",
        "Poison is chaos damage and goes around energy shield.",
      ),
    ],
  },
  curse: {
    name: "You get cursed",
    charm: "Cleansing Charm",
    does: "It works the moment you are cursed and keeps curses off for 3 seconds.",
    tree: /Curses? on you|effect of Curses/i,
  },
  slow: {
    name: "You get slowed",
    charm: "Silver Charm",
    does: "It works when something slows you, and for 3 seconds slows do nothing.",
    tree: /Slowing Potency/i,
  },
};

// -------------------------------------------------------------- the list

export const TROUBLES: Trouble[] = [
  {
    id: "mana",
    name: "Your mana runs out",
    ask: "My mana runs out too fast",
    words: [[/\b(mana|oom)\b/, 6]],
    measure: () => MANA,
    lighter: true,
    supports: ["Efficiency I", "Efficiency II", "Mana Leech"],
    onBuff: ["Clarity I", "Clarity II"],
    mods: () => [
      ["ManaRegeneration"],
      ["IncreasedMana"],
      ["ManaLeechPermyriad"],
      [
        "ManaGainedFromEnemyDeath",
        "Not in the numbers: it pays per kill, so it is good in maps and does nothing on a boss.",
      ],
      [
        "PercentDamageGoesToMana",
        "Not in the numbers: it gives mana back over 8 seconds when you are hit.",
      ],
    ],
    tree: () =>
      /Mana (Regeneration|Cost Efficiency|Leeched)|maximum Mana|Mana on Kill|Mana Costs? /i,
    buffs: () => ["Mana Remnants"],
    tips: () => [
      gems(
        "Mind the level of skills you only use for their effect",
        "A higher gem level costs more mana each time. A skill that only hides, moves or buffs you can stay low.",
      ),
      flask(
        "Carry one mana flask, the highest your level can use, and press it before you are empty",
        "It refills from kills. On a belt, “increased Flask Charges gained” and “Flasks gain charges per Second” keep it going.",
      ),
      play(
        "Use the cheap skill on what is nearly dead",
        "Attack and cast speed spend mana faster too. That is the price of speed.",
      ),
    ],
    links: [GEMS, TREE],
  },
  {
    id: "die",
    name: "You die too easily",
    ask: "I keep dying",
    words: [
      [
        /\b(die|dies|dying|dieing|fragile|flimsy|glassy|died|dead|deaths?|squishy|tanky|tankier|surviv\w*|defen[cs]es?|defensive|killed|glass cannon|paper)\b/,
        6,
      ],
      [/\bkill(s|ing)? me\b/, 6],
      [/\b(hits?|hitting) (me )?(way |far )?(too|so|very|really) hard\b/, 6],
      [/\btoo much damage\b|\b(take|taking) .*damage\b/, 6],
      [/\blow (life|hp|health)\b|\b(life|hp|health) .*\blow\b/, 5],
      [
        /\b(more|lack\w*|need|little|short (of|on)|no) (life|hp|health|evasion|armou?r|deflect\w*|block)\b/,
        5,
      ],
      [/\boutheal\b/, 8],
      [
        /\b(evasion|armou?r|deflect\w*|block)\b.*\b(low|enough|bad|useless|work\w*)\b/,
        5,
      ],
    ],
    // they die, not you
    unless:
      /\b(monsters?|enem(y|ies)|things?|boss(es)?|rares?|mobs?|packs?|they|nothing)\b (\w+ ){0,5}(die|dies|dying)\b/,
    measure: (a) => (a.hurt ? hitOf(a.hurt) : POOL),
    mods: defences,
    tree: DEFENCE,
    buffs: (a) => [
      ...(a.style.evades ? ["Wind Dancer"] : []),
      ...(a.style.evades && !a.style.noShield ? ["Ghost Dance"] : []),
      ...(a.style.eclipse ? ["Cloak of Darkness"] : []),
    ],
    steps: /^(campaign-|req-|rune-(?!Set)|gear-)/,
    tips: (a) => [
      ...open(a, a.hurt)
        .slice(0, 1)
        .map((el) =>
          gear(
            `Get ${el} resistance from ${a.res[el]}% toward 75% first`,
            `At ${a.res[el]}% a ${el} hit does ${one((100 - a.res[el]!) / 25)} times what it does at 75%. Nothing else on gear gives this much safety.`,
          ),
        ),
      ...layersTip(a),
      ...(a.hurt && a.hurt !== "physical"
        ? [
            flask(
              `Wear ${aOrAn(SPARK[a.hurt][0])}`,
              `It gives ${SPARK[a.hurt][1]}.`,
            ),
          ]
        : []),
      flask(
        "Keep a life flask of your level, and press it before you are low",
        "A flask that is two tiers behind heals far less than your life asks for.",
      ),
      play(
        "Look at what kills you under Deaths",
        "One kind of damage is often behind most of them, and then one fix helps most.",
      ),
    ],
    links: [DEATHS, FIX, ["Bosses", { tab: "farm", view: "bosses" }]],
  },
  {
    id: "oneshot",
    name: "One big hit kills you",
    ask: "I get one-shot",
    words: [
      [/\b(one|1) ?shot\w*|\bone hit\b|\bfull (life|hp|health)\b/, 9],
      [/\b(die|kills?|killed|dead)\b.*\b(instantly|instant)\b/, 9],
      [/\b(instantly|burst|big hits?|slams?)\b/, 4],
      [/\b(deleted?|blown up|nuked|oneshots?|(one|1) ?(taps?|tapped))\b/, 7],
    ],
    measure: (a) => hitOf(a.hurt),
    mods: defences,
    tree: DEFENCE,
    steps: /^(campaign-|rune-(?!Set)|gear-)/,
    tips: (a) => [
      ...open(a, a.hurt)
        .slice(0, 1)
        .map((el) =>
          gear(
            `Get ${el} resistance from ${a.res[el]}% toward 75%`,
            "It makes every hit of that kind smaller, the big ones too.",
          ),
        ),
      gear(
        "Life, energy shield and resistances, not evasion or regeneration",
        "A hit that lands at full size has to fit into your pool. What heals you comes too late for it.",
      ),
      play(
        "Learn the two or three attacks that do it",
        "Attacks with a red glow can't be blocked. Bosses, under Farm, says how to get out of each.",
      ),
    ],
    links: [["Bosses", { tab: "farm", view: "bosses" }], DEATHS, FIX],
  },
  {
    id: "life",
    name: "Your life doesn't come back",
    ask: "I don't heal enough",
    words: [
      [
        /\b(life|hp|health)\b.*\b(regen\w*|recover\w*|back|heal\w*|leech\w*|refill\w*|sustain\w*|drain\w*)\b/,
        8,
      ],
      [
        /\b(regen\w*|recover\w*|leech\w*|sustain\w*|drain\w*) .*\b(life|hp|health)\b/,
        8,
      ],
      [/\b(life|hp|health)\b.*\b(drops?|goes|going|falls?|fast\w*)\b/, 7],
      [/\b(heal|heals|healing|regen\w*|leech\w*|sustain)\b/, 5],
    ],
    unless: /\b(mana|energy shield|es)\b/,
    measure: () => LIFE,
    supports: ["Life Leech I", "Life Leech II"],
    onBuff: ["Vitality I", "Vitality II"],
    mods: () => [
      ["LifeLeechPermyriad"],
      ["LifeRegeneration"],
      [
        "DamageTakenGainedAsLife",
        "Not in the numbers: it gives life back over 8 seconds after a hit.",
      ],
      [
        "BeltFlaskLifeRecoveryRate",
        "Not in the numbers: your life flask fills you faster.",
      ],
    ],
    tree: () =>
      /Life (Regeneration|Leeched|Recovery)|Recouped as Life|maximum Life (per second|on Kill)|Recover .*Life/i,
    buffs: () => ["Time of Need"],
    tips: () => [
      flask(
        "Carry a life flask of your level and use it early",
        "For most builds it is the biggest heal there is. On a belt, “increased Flask Charges gained” keeps it full.",
      ),
      gems(
        "Leech comes from physical attack damage",
        "Only one leech works at a time, so one big hit heals more than many small ones.",
      ),
      play(
        "Step out for a moment when you are low",
        "Neither leech nor regeneration saves you from a hit bigger than what you have left.",
      ),
    ],
    links: [GEMS, DEATHS],
  },
  {
    id: "shield",
    name: "Your energy shield doesn't come back",
    ask: "My energy shield stays empty",
    words: [[/\b(energy shield|es|recharge|shields?)\b/, 8]],
    measure: () => SHIELD,
    mods: () => [
      ["EnergyShieldRegeneration"],
      ["EnergyShield"],
      ["GlobalEnergyShieldPercent"],
    ],
    tree: () =>
      /Energy Shield Recharge|maximum Energy Shield|as Energy Shield|recover .*Energy Shield/i,
    buffs: (a) => ["Convalescence", ...(a.style.evades ? ["Ghost Dance"] : [])],
    tips: () => [
      tree(
        "Take “faster start of Energy Shield Recharge” before more shield",
        "The shield waits 4 seconds without damage before it fills. In a fight you rarely get those 4 seconds.",
      ),
      gear(
        "Chaos resistance",
        "Chaos damage takes twice as much energy shield, and bleeding and poison go around it.",
      ),
      play(
        "Break off for a moment instead of trading hits",
        "Any damage starts the wait over.",
      ),
    ],
    links: [TREE, FIX],
  },
  {
    id: "damage",
    name: "You don't do enough damage",
    ask: "Bosses take too long to kill",
    words: [
      [/\b(dps|dmg|damage)\b/, 5],
      [/\bcrit\w* (damage|dmg|multi\w*|bonus)\b/, 10],
      [
        /\b(boss(es)?|rares?|uniques?)\b.*\b(slow\w*|long\w*|forever|ages|tanky|hard)\b/,
        7,
      ],
      [/\bkill\w* .*\b(slow\w*|fast\w*|long\w*|boss\w*|rares?)\b/, 6],
      [/\b(weak|hit like|hit harder|tickle\w*)\b/, 5],
      [/\bsingle target\b/, 8],
      [
        /\b(monsters?|enem(y|ies)|things?|boss(es)?|rares?|mobs?|packs?|they|nothing)\b (\w+ ){0,5}(die|dies|dying)\b/,
        7,
      ],
    ],
    unless:
      /\b(tak(e|es|ing)|from|mana|too much)\b.*\bdamage\b|\bdamage (taken|from)\b/,
    measure: () => DAMAGE,
    allSupports: true,
    damageMods: true,
    tree: () => /damage|critical|speed|penetrat/i,
    steps:
      /^(req-|weapon-|points|coins|rune-Set|gem-|support-|quality|gear-Set)/,
    tips: (a) => [
      ...(a.style.way === "attack"
        ? [
            gear(
              "A better weapon comes before anything else on gear",
              "An attack starts from the weapon's own damage, so everything else multiplies it.",
            ),
          ]
        : [
            gear(
              `Levels for your ${a.style.way === "minion" ? "minion" : "spell"} skills come before anything else on gear`,
              "They start from the gem's own damage, and the damage on your weapon does nothing for them.",
            ),
          ]),
      gems(
        "Exposure, a curse or a mark on the boss",
        "They raise everything you do to it. Bosses take only half of a curse, which is still more than most supports give.",
      ),
      ...(a.style.eclipse
        ? [
            play(
              "Open from Stealth, and hold Eclipse until the boss can be hit",
              "An attack out of Stealth spends all your Darkness for 2% more damage a point.",
            ),
          ]
        : []),
    ],
    links: [DMG, GEMS, PLAY],
  },
  {
    id: "clear",
    name: "You clear packs too slowly",
    ask: "Clearing maps is slow",
    words: [
      [/\b(clear\w*|packs?|aoe|area|trash (packs?|mobs?)|mobs?)\b/, 6],
      [/\bmaps?\b.*\b(slow\w*|long|faster)\b/, 5],
    ],
    measure: () => ({
      ...simple("reach", (n) => `reaches ${one(n)} m`),
      scale: (v) => Math.max(v.reach, 1),
    }),
    supports: ["Magnified Area I", "Magnified Area II"],
    tree: () => /Area of Effect|Magnitude of .*Herald|Herald/i,
    buffs: (a) => [
      ...(a.style.attacks
        ? ["Herald of Ice", "Herald of Thunder", "Herald of Ash"]
        : []),
    ],
    tips: () => [
      gems(
        "Put reach on the skill you clear with, damage on the one for bosses",
        "Area, chain, pierce and fork supports do nothing on a single target.",
      ),
      gear(
        "Movement speed on your boots",
        "Most of a map is running. 30% does more for its time than any damage mod.",
      ),
      play(
        "Leave stragglers behind",
        "Under Farm, Profit per hour you see which maps go quickly for you.",
      ),
    ],
    links: [
      GEMS,
      ["Profit per hour", { tab: "farm", view: "pace" }],
      ["Where to farm", { tab: "farm", view: "where" }],
    ],
  },
  {
    id: "miss",
    name: "Your attacks miss",
    ask: "My attacks miss a lot",
    words: [
      [
        /\b(miss|misses|missing|missed|(dont|doesnt|wont|never|not) (hit|land|connect)|accura\w*|hit chance|chance to hit)\b/,
        8,
      ],
    ],
    measure: () => simple("chance", (n) => `hits ${one(n)}% of the time`),
    supports: ["Heightened Accuracy I", "Heightened Accuracy II"],
    onBuff: ["Precision I", "Precision II"],
    mods: () => [["IncreasedAccuracy"]],
    tree: () => /Accuracy/i,
    tips: () => [
      gear(
        "Dexterity counts too: 6 accuracy for each point",
        "Above about 90% chance to hit, other mods do more.",
      ),
      play(
        "Get closer",
        "Accuracy drops with distance: nothing is lost within 2 metres, and up to 90% beyond 9 metres. Spells never miss this way.",
      ),
    ],
    links: [DMG, GEMS],
  },
  {
    id: "crit",
    name: "You don't crit enough",
    ask: "I hardly ever crit",
    words: [[/\bcrit\w*\b/, 8]],
    measure: () => simple("crit", (n) => `crits ${one(n)}% of the time`),
    supports: ["Pinpoint Critical"],
    mods: (a) =>
      a.style.way === "spell"
        ? [["SpellCriticalStrikeChance"]]
        : [["CriticalStrikeChance"], ["AttackCriticalStrikeChance"]],
    tree: () => /Critical Hit Chance/i,
    tips: () => [
      gear(
        "A weapon with a high base crit chance",
        "“Increased crit chance” multiplies the base of the weapon or spell: 100% increased takes 7% to 14%.",
      ),
      tree(
        "Chance first, crit damage after",
        "A big bonus does little when you seldom crit.",
      ),
    ],
    links: [DMG, TREE],
  },
  {
    id: "speed",
    name: "You attack or cast too slowly",
    ask: "My attacks feel slow",
    words: [
      [
        /\b(attack\w*|cast\w*|skill|swing\w*)\b.*\b(slow\w*|fast\w*|speed|sluggish|clunky)\b/,
        8,
      ],
      [/\b(slow\w*|clunky|sluggish)\b.*\b(attack\w*|cast\w*|swing\w*)\b/, 8],
      [/\b(clunky|sluggish)\b/, 4],
    ],
    measure: () => simple("speed", (n) => `${one(n)} a second`),
    supports: [
      "Rapid Attacks I",
      "Rapid Attacks II",
      "Rapid Casting I",
      "Rapid Casting II",
    ],
    mods: (a) =>
      a.style.way === "spell"
        ? [["IncreasedCastSpeed"]]
        : [["IncreasedAttackSpeed"]],
    tree: (a) =>
      a.style.way === "spell"
        ? /Cast Speed|Skill Speed/i
        : /Attack Speed|Skill Speed/i,
    tips: (a) => [
      gear(
        a.style.way === "spell"
          ? "Cast speed on a wand, staff, focus, ring or amulet"
          : "A weapon with more attacks per second",
        "Attack, cast and skill speed all add up in one sum.",
      ),
      play(
        "Watch your mana when you get faster",
        "More uses a second cost more mana a second.",
      ),
    ],
    links: [DMG, GEMS],
  },
  {
    id: "move",
    name: "You move too slowly",
    ask: "I run too slowly",
    words: [
      [
        /\b(mov(e|es|ing|ement)|runs?|running|walk\w*|sprint\w*)\b.*\b(slow\w*|speed|fast\w*)\b/,
        8,
      ],
      [/\b(slow\w*)\b.*\b(mov(e|ing|ement)|running|walk\w*)\b/, 8],
      [
        /\b(im|i am|my character( is)?|char( is)?) (way |far |just |really )?(too |so )?slow\b|\bsnails?\b/,
        7,
      ],
      [/\bfast\w* boots\b/, 7],
      [/\b(boots?|ms)\b/, 3],
    ],
    unless: /\b(runs?|running|ran) (out|dry|low|empty)\b|\bmana\b/,
    measure: () =>
      simple("move", (n) =>
        n >= 1
          ? `${Math.round((n - 1) * 100)}% faster than bare`
          : `${Math.round((1 - n) * 100)}% slower than bare`,
      ),
    mods: () => [["MovementVelocity"]],
    tree: () => /Movement Speed/i,
    supports: ["Mobility"],
    buffs: () => ["Blink"],
    tips: () => [
      gear(
        "Boots first: nothing else gives as much",
        "It is the one mod that boots have for themselves.",
      ),
      flask(
        "A Silver Charm, when it is chill and slows that hold you",
        "For 3 seconds your speed is unaffected by slows.",
      ),
    ],
    links: [FIX, TREE],
  },
  {
    id: "stun",
    name: "You get stunned",
    ask: "I keep getting stunned",
    words: [[/\b(stun(ned|s|lock\w*)?|interrupt\w*|knocked)\b/, 8]],
    unless:
      /\b(cant|can not|cannot|dont|doesnt|wont) stun\b|\bstun (bosses|enemies|monsters|the boss)\b/,
    measure: () => simple("stun", (n) => `stun threshold ${whole(n)}`),
    mods: () => [["StunThreshold"], ["IncreasedLife"]],
    // "for each time you were stunned" comes too late
    tree: () => /^(?!.*for each time).*(Stun Threshold|Cannot be Stunned)/i,
    tips: (a) => [
      flask(
        "Wear a Stone Charm",
        "It works when you are stunned, and for 3 seconds you can't be stunned again.",
      ),
      ...(a.style.shield || a.style.ci
        ? [
            tree(
              "A point that adds a part of your energy shield to the stun threshold",
              "The threshold starts from your life alone, and energy shield doesn't count for it.",
            ),
          ]
        : [
            gear(
              "Life helps twice",
              "Your stun threshold starts from your maximum life.",
            ),
          ]),
      play(
        "Don't stand in many small hits",
        "Each fills the bar for a heavy stun a little more. Evading or dodging fills nothing.",
      ),
    ],
    links: [TREE, FIX],
  },
  {
    id: "ailment",
    name: "An ailment gets you",
    ask: "I keep getting frozen",
    words: [
      [
        /\b(frozen|froze|chilled|freezes? me|freezing me|shocked|shocks? me|ignited|burning|on fire|bleed(s|ing)?|corrupted blood|poison(ed|s)?|curse[ds]?|slowed|ailments?)\b/,
        8,
      ],
      [/\b(burns? me|(ground|on the ground) (fire|ice)|burning ground)\b/, 8],
      [/\b(freeze|freezing|chill|shock|ignite|bleed|poison|hinder)\b/, 4],
    ],
    mods: (a) => {
      const m = a.ailment && AILMENTS[a.ailment].mod;
      return m
        ? [[m, "Not in the numbers: it ends sooner, but still happens."]]
        : [];
    },
    onBuff: [],
    tree: (a) =>
      a.ailment
        ? AILMENTS[a.ailment].tree
        : /Ailment Threshold|Ailments on you/i,
    buffs: () => ["Time of Need"],
    tips: (a) => {
      const it = AILMENTS[a.ailment ?? "freeze"];
      const el = (
        {
          freeze: "cold",
          shock: "lightning",
          ignite: "fire",
          poison: "chaos",
        } as Partial<Record<Ailment, Element>>
      )[a.ailment ?? "freeze"];
      const now = el && a.res[el];
      return [
        flask(`Wear ${aOrAn(it.charm)}`, it.does),
        ...(el && el !== "chaos" && now != null && now < 75
          ? [
              gear(
                `Raise your ${el} resistance, now ${now}%`,
                "The size of the hit that gets through decides how easily the ailment lands.",
              ),
            ]
          : []),
        ...(el && el !== "chaos"
          ? [
              a.style.shield || a.style.ci
                ? tree(
                    "A point that adds a part of your energy shield to the ailment threshold",
                    "The threshold is half of your life, and energy shield doesn't count for it.",
                  )
                : gear(
                    "More life makes it rarer",
                    "Your ailment threshold is half of your maximum life.",
                  ),
            ]
          : []),
        ...(it.support
          ? [
              gems(
                `${it.support} on a buff that is always on`,
                `It makes the ${a.ailment ?? "freeze"} end sooner while the buff runs.`,
              ),
            ]
          : []),
        ...(it.tip ?? []),
      ];
    },
    links: [DEATHS, FIX],
  },
  {
    id: "freezing",
    name: "You don't freeze enemies enough",
    ask: "I can't freeze bosses",
    words: [
      [
        /\b(cant|cannot|can not|dont|doesnt|not|wont|never|hardly|hard to) freez(e|ing)\b/,
        12,
      ],
      [
        /\bfreeze (isnt|is not|doesnt|does not|wont|never|not) (work\w*|happen\w*|land\w*)\b/,
        12,
      ],
      [
        /\bfreeze (build\w*|chance|more|less)|\bfreez(e|es|ing) (the )?(boss\w*|enem\w*|monster\w*|rares?|packs?|more|longer|faster|them)\b/,
        12,
      ],
    ],
    supports: ["Freeze"],
    mods: () => [
      [
        "FreezeDamageIncrease",
        "Not in the numbers: the freeze bar fills faster.",
      ],
    ],
    tree: () => /Freeze Buildup/i,
    buffs: () => ["Overwhelming Presence"],
    tips: (a) => [
      gems(
        "Freeze on the skill that does the most cold in one hit",
        "Only the cold part of the hit fills the bar, and one big hit fills more than many small ones.",
      ),
      gear(
        "Flat cold damage on rings, gloves and weapon",
        "The more cold in the hit, the faster the bar fills. That works for an attack; a spell wants cold spell damage.",
      ),
      ...(a.style.eclipse
        ? [
            gear(
              "Winter's Bite in weapon set II with Whirling Blades",
              "One of the written guides for your build freezes the boss with it before Eclipse. Since patch 1.0.1 its sure freeze works once on each enemy, so open with it only when Eclipse is ready. See How to play.",
            ),
          ]
        : []),
      play(
        "Hit without a break while the bar fills",
        "Bosses need far more than packs, and skills that “consume freeze” end it early.",
      ),
    ],
    links: [PLAY, GEMS],
  },
  {
    id: "spirit",
    name: "You are short of Spirit",
    ask: "I need more Spirit",
    words: [
      [/\b(spirit|auras?|heralds?|persistent|reserv\w*)\b/, 8],
      [
        /\b(buffs?|gems?)\b.*\b(turned off|turns? off|switched off|wont turn on|cant turn on|disabled)\b/,
        8,
      ],
    ],
    measure: () => SPIRIT,
    mods: () => [
      ["BaseSpirit", "It pays for buffs, and does nothing by itself."],
    ],
    tree: () => /Spirit/,
    steps: /^(spirit|campaign-)/,
    tips: () => [
      gear(
        "Spirit on the amulet or body armour",
        "Those two and sceptres can have it. The campaign gives some as well: see XP and campaign.",
      ),
      gems(
        "Take out the buff you would miss least",
        "Some supports raise what a buff takes, so look at those first.",
      ),
    ],
    links: [GEMS, ["XP and campaign", { tab: "xp" }]],
  },
  {
    id: "attributes",
    name: "You lack Strength, Dexterity or Intelligence",
    ask: "I can't use a gem, not enough Intelligence",
    words: [
      [/\b(attributes?|strength|dexterity|intelligence|requirements?)\b/, 8],
      [/\b(str|dex|int)\b/, 7],
      [/\b(cant|cannot|can not) (use|wear|equip|socket)\b/, 6],
    ],
    mods: () => [["AllAttributes", "Helps with all three at once."]],
    steps: /^req-/,
    tips: () => [
      tree(
        "Switch an attribute point on your tree to the one you lack",
        "Every travel point of the +5 kind can be any of the three, and changing one costs only gold.",
      ),
      gear(
        "A ring, amulet or an Adept, Resolve or Robust rune with it",
        "An attribute adds no damage by itself, so get what your gear and gems ask for and no more.",
      ),
      gems(
        "Or keep the gem a level or two lower",
        "Each level asks for more, and a gem you can't carry is switched off.",
      ),
    ],
    links: [FIX, TREE],
  },
  {
    id: "res",
    name: "Your resistances are low",
    ask: "My resistances are too low",
    words: [[/\b(res|resis\w*|uncapped|cap(ped)?)\b/, 8]],
    measure: (a) => hitOf(a.hurt),
    mods: (a) => [
      ...open(a, a.hurt === "physical" ? undefined : a.hurt).map(
        (el): [string] => [RES_GROUP[el]],
      ),
      ["AllResistances"],
    ],
    tree: () => /Resistance/i,
    steps: /^(campaign-|rune-(?!Set)|gear-)/,
    tips: (a) => [
      gear(
        "Runes in the empty sockets of helmet, body armour, gloves and boots",
        "A rune costs far less than a new piece. What to fix names the one for your worst gap.",
      ),
      play(
        "Take the campaign's permanent resistances",
        "Some quests give 10% for good, and they are easy to walk past.",
      ),
      ...(open(a).length
        ? []
        : [play("Yours are at the cap of 75%, as far as the app knows")]),
    ],
    links: [FIX, ["XP and campaign", { tab: "xp" }]],
  },
  {
    id: "flask",
    name: "Your flasks run empty",
    ask: "My flasks are always empty",
    words: [[/\b(flasks?|potions?|charms?)\b/, 8]],
    mods: () => [
      ["BeltIncreasedFlaskChargesGained", "More from every kill."],
      ["AllFlaskChargeGeneration", "Works on bosses too, where nothing dies."],
      ["BeltReducedFlaskChargesUsed", "More sips from a full flask."],
      ["BeltIncreasedCharmChargesGained", "The same for charms."],
    ],
    tree: () => /Flask(s)? (Charges|gain)|Flask Charges|Charm Charges/i,
    buffs: () => ["Alchemist's Boon"],
    tips: () => [
      gems(
        "Life Bounty or Mana Bounty on the skill that kills packs",
        "Enemies it kills give more charges to that flask.",
      ),
      flask(
        "Save a full flask for the boss",
        "Nothing dies there, so only charges that come by the second refill it.",
      ),
    ],
    links: [["Craft a piece", { tab: "character", view: "craft" }], FIX],
  },
  {
    id: "cooldown",
    name: "A skill isn't ready often enough",
    ask: "My cooldowns are too long",
    words: [[/\b(cooldowns?|cd|not ready|off cooldown)\b/, 8]],
    measure: () => ({
      of: (v) => -v.cooldown,
      say: (v) => `${one(v.cooldown)} s cooldown`,
    }),
    supports: ["Cooldown Recovery I", "Cooldown Recovery II"],
    tree: () => /Cooldown Recovery/i,
    tips: (a) => [
      ...([...a.gems].some((g) => /^Second Wind/.test(g))
        ? []
        : [
            gems(
              "Second Wind gives another use of the same cooldown",
              "It doesn't work on instant skills.",
            ),
          ]),
      gear(
        "Attack or cast speed does nothing here",
        "Only cooldown recovery makes it come back sooner.",
      ),
    ],
    links: [GEMS, TREE],
  },
  {
    id: "lasts",
    name: "An effect ends too soon",
    ask: "My buff runs out too soon",
    words: [
      [/\b(duration|uptime|expires?|falls? off|lasts? longer)\b/, 8],
      [/\b(runs? out|ends?|wears? off|gone)\b/, 4],
      [/\b(too soon|too short|too early)\b/, 4],
    ],
    unless:
      /\b(mana|flasks?|money|currency|stealth|darkness|eclipse|shroud|energy shield)\b/,
    measure: () => simple("lasts", (n) => `lasts ${one(n)} s`),
    supports: ["Prolonged Duration I", "Prolonged Duration II"],
    tree: () => /Skill Effect Duration|Buffs on you expire/i,
    tips: () => [
      gems(
        "Take Compressed Duration, Overabundance or Swift Affliction off that skill",
        "All three make it shorter in exchange for something else.",
      ),
    ],
    links: [GEMS, TREE],
  },
  {
    id: "stealth",
    name: "Stealth, Darkness or Eclipse runs out",
    ask: "My Eclipse ends too fast",
    words: [
      [
        /\b(stealth|darkness|eclipse|shroud|glory|shades?|detected|see me|sees me|bloodstalker)\b/,
        9,
      ],
    ],
    // one of these skills by name, with something else wrong
    unless: /\b(cooldowns?|cd|mana|miss(es)?|crits?|damage|dps)\b/,
    tree: () => /^(?!.*Traps? Triggered).*(Darkness|Stealth|Shade|Detection)/i,
    buffs: () => ["Grim Bargain"],
    tips: () => [
      play(
        "Open Eclipse only when the target can be hit",
        "The first 3 seconds cost no Darkness, and after that it drains faster and faster.",
      ),
      play(
        "See what fills it again under Your damage",
        "It lists every source of Glory, which ones you have, and how many seconds each of the others saves.",
      ),
      play(
        "Have Shades out before you press it",
        "Each one repeats your hits, so a few uses of Shadow Assault first make the free seconds count.",
      ),
      play(
        "Shroud beside a pack, not into it",
        "Touch a monster and Stealth is gone. Bloodstalker is the second way in.",
      ),
      gems(
        "Conceal on Shroud and Bloodstalker",
        "It gives Darkness each time the skill puts you into Stealth.",
      ),
      gems(
        "Beguiling Shades on the same skills",
        "It gives up your nearest Shade when you are about to be seen, and you stay hidden a little longer.",
      ),
    ],
    links: [DMG, PLAY, GEMS],
  },
  {
    id: "minions",
    name: "Your minions die or do too little",
    ask: "My minions keep dying",
    words: [
      [
        /\b(minions?|skeletons?|zombies?|spectres?|companions?|pets?|summon\w*|golems?)\b/,
        9,
      ],
    ],
    mods: () => [
      ["MinionLife", "For the minions only."],
      [
        "GlobalIncreaseMinionSpellSkillGemLevel",
        "Raises their life and damage at once.",
      ],
    ],
    tree: () => /(?<!non-)Minions?/,
    tips: () => [
      gems(
        "Levels first: of the gem, and “+ to Level of all Minion Skills” on gear",
        "A level raises both their life and their damage. The damage on your weapon does nothing for them.",
      ),
      gems(
        "Meat Shield on the ones that should stand in front",
        "They take less damage and do less. Leave it off those that do the killing.",
      ),
      gems(
        "Last Gasp on minions that come back by themselves",
        "They keep fighting for a moment after a deadly hit.",
      ),
    ],
    links: [GEMS, TREE],
  },
  {
    id: "money",
    name: "You are short of currency",
    ask: "I'm broke",
    words: [
      [
        /\b(money|currency|poor|broke|divs?|divines?|exalts?|profit|rich|gold)\b/,
        7,
      ],
      [/\b(afford|too expensive)\b/, 7],
    ],
    tips: (a) => [
      ...(a.style.ssf
        ? []
        : [
            play(
              "List what you have picked up first",
              "Stash value counts a tab, and Selling says what to reprice.",
            ),
          ]),
      play(
        "Run what your character clears without dying",
        "A farm a step too hard earns less than an easy one. Where to farm sorts them by what you can do now.",
      ),
      ...(a.style.ssf
        ? []
        : [
            play(
              "Then let it work: Flips shows currency trades for the money you have",
            ),
          ]),
    ],
    links: [
      ["Where to farm", { tab: "farm", view: "where" }],
      ["Stash value", { tab: "market", view: "stash" }],
      ["Flips", { tab: "market", view: "flips" }],
    ],
  },
  {
    id: "xp",
    name: "You level too slowly",
    ask: "Leveling takes forever",
    words: [
      [
        /\b(xp|exp|experience|levell?ing|level up|levels? (too |so |very )?slow\w*|stuck (at|on) (level|lvl))\b/,
        7,
      ],
    ],
    unless: /\bgem\b/,
    tips: () => [
      play(
        "Run the highest tier you clear quickly and don't die in",
        "From maps on a death takes experience away, so one tier lower is often faster.",
      ),
      play("Fix what kills you before you go up a tier"),
    ],
    links: [["XP and campaign", { tab: "xp" }], DEATHS],
  },
  {
    id: "loot",
    name: "Too much or too little drops for you",
    ask: "Too much junk on the ground",
    words: [
      [/\b(loot|filter|drops?|junk|clutter|rarity)\b/, 6],
      [/\bitems?\b.*\b(ground|floor|screen)\b/, 6],
    ],
    unless: /\b(life|hp|health|mana|es|shield|dps|damage|fps) drops?\b/,
    tips: () => [
      play(
        "Write your loot filter anew from today's prices",
        "It hides what isn't worth a slot in your bag, and keeps what your build needs.",
      ),
      gear(
        "Rarity of items found on rings, amulet, gloves, boots and helmet",
        "Only once you don't die: it takes the place of a resistance or life.",
      ),
    ],
    links: [
      ["Loot filter", { tab: "loot" }],
      ["Tablets", { tab: "farm", view: "tablets" }],
    ],
  },
];

export const nameOfTrouble = (t: Trouble, ailment?: Ailment) =>
  t.id === "ailment" && ailment ? AILMENTS[ailment].name : t.name;

// ----------------------------------------------------------- reading the words

/** the ones worth putting right when a letter is off */
const WORDS = (
  "mana damage energy shield flask flasks accuracy missing critical crits attack attacks casting " +
  "movement moving running walking stunned interrupted frozen freeze freezing chilled shocked shock ignited " +
  "burning bleeding poison poisoned cursed slowed ailments spirit strength dexterity intelligence attributes " +
  "resistance resistances resist cooldown cooldowns duration stealth darkness eclipse shroud minions minion " +
  "skeletons companion currency money experience leveling dying killed survive squishy recharge regenerate " +
  "regeneration recovery leech healing physical lightning chaos bosses clearing clear packs slowly slow faster speed health"
).split(" ");
const KNOWN = new Set(WORDS);
/** fine as they are, though a letter away from one above */
const LEAVE = new Set(
  "many main mane stun make made more leave chase cheap close short shook store speak clean heals heal level killer flash slower".split(
    " ",
  ),
);

/** One letter wrong, missing, extra or swapped */
export function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  if (a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i))
    return true;
  return (
    a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
  );
}
export function tidy(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9+%]+/g, " ")
    .trim()
    .split(" ")
    .map((w) =>
      w.length < 4 || KNOWN.has(w) || LEAVE.has(w)
        ? w
        : (WORDS.find((k) => k[0] === w[0] && near(w, k)) ?? w),
    )
    .join(" ");
}

const HURT: Array<[RegExp, Hurt]> = [
  [/\b(phys|physical|melee)\b/, "physical"],
  [/\b(fire|burn\w*)\b/, "fire"],
  [/\b(cold|ice)\b/, "cold"],
  [/\b(lightning|electric\w*)\b/, "lightning"],
  [/\b(chaos|poison\w*)\b/, "chaos"],
];
const AILS: Array<[RegExp, Ailment]> = [
  [/\b(froze\w*|freez\w*|chill\w*)\b/, "freeze"],
  [/\bshock\w*\b/, "shock"],
  [/\b(ignit\w*|burn\w*|on fire)\b/, "ignite"],
  [/\b(bleed\w*|corrupted blood)\b/, "bleed"],
  [/\bpoison\w*\b/, "poison"],
  [/\bcurse\w*\b/, "curse"],
  [/\b(slowed|slows?|hinder\w*)\b/, "slow"],
];

export interface Heard {
  trouble: Trouble;
  hurt?: Hurt;
  ailment?: Ailment;
}
/** from here on it is what you mean */
const SURE = 4;
/** What somebody is short of, the likeliest first; empty when nothing fits */
export function hear(text: string): Heard[] {
  const said = tidy(text);
  if (!said) return [];
  const hurt = HURT.find(([r]) => r.test(said))?.[1];
  const ailment = AILS.find(([r]) => r.test(said))?.[1];
  const found = TROUBLES.map((trouble) => {
    const points = trouble.unless?.test(said)
      ? 0
      : trouble.words
          .filter(([r]) => r.test(said))
          .map(([, n]) => n)
          .sort((a, b) => b - a)
          // the same thing said twice is only a little surer
          .reduce((sum, n, i) => sum + (i ? 1 : n), 0);
    return { trouble, points };
  }).filter((x) => x.points >= SURE);
  // "I die to chaos" is about chaos, and nothing else is said of it
  if (!found.length && hurt && /\b(hurts?|hits?|from|to|against)\b/.test(said))
    found.push({
      trouble: TROUBLES.find((t) => t.id === "die")!,
      points: SURE,
    });
  return found
    .sort((a, b) => b.points - a.points)
    .map(({ trouble }) => ({
      trouble,
      ...(hurt && { hurt }),
      ...(trouble.id === "ailment" && ailment && { ailment }),
    }));
}
