// How to play the build, in the order you press things. Written from guides read
// on 30 and 31 December 2026. Where only one of them says something, it is not a
// step but a tip, except the Winter's Bite opener, which is Kami-Labs' alone. For a build nobody wrote up here it says so.
import { needsThawing } from "./charms";
import type { Source } from "./farms";
import { RES_CAP, type GloamConfig, type SkillInfo } from "./config";
import { baseClass } from "./kit";
import { classNow } from "./profiles";

export const COACH_SOURCES = {
  scorpius: {
    name: "Mobalytics, Scorpius",
    url: "https://mobalytics.gg/poe-2/builds/scorpius-shadow-league-starter",
    date: "2026-12-29",
  },
  siahz: {
    name: "Mobalytics, SiahZ",
    url: "https://mobalytics.gg/poe-2/builds/siahz-s-perma-eclipse-shadow-league-starter",
    date: "2026-12-09",
  },
  ninth: {
    name: "Ninth Sky Games",
    url: "https://ninthskygames.com/en/poe2/guides/shadow-assault-assassin",
    date: "2026-12-23",
  },
  cc: {
    name: "ConquestCapped",
    url: "https://conquestcapped.com/guides/path-of-exile-2/eclipse-assassin-build/",
    date: "2026-12-16",
  },
  kami: {
    name: "Kami-Labs",
    url: "https://kami-labs.fr/en/path-of-exile-2/builds-path-of-exile-2/build-ombre-freeze-eclipse-assassin-saison-1-0/",
    date: "2026-12-22",
  },
  exp: {
    name: "ExpCarry",
    url: "https://expcarry.com/poe-2-blade-of-night-assassin-build",
    date: "2026-12-20",
  },
  maxroll: {
    name: "Maxroll",
    url: "https://maxroll.gg/poe2/build-guides/eclipse-blade-of-night-assassin",
    date: "2026-12-30",
  },
} satisfies Record<string, Source>;

export interface PlayStep {
  skill: string;
  /** what to press and when */
  do: string;
  why: string;
  /** how to get it, when your character was read in without it */
  missing?: string;
  /** you may have it: only the gems you read in off the game are known */
  unread?: true;
}
export interface Coach {
  maps: PlayStep[];
  bosses: PlayStep[];
  /** where the two differ */
  differ: Array<{ what: string; maps: string; bosses: string }>;
  swap: { title: string; lines: string[] };
  mistakes: Array<{ text: string; why: string }>;
}

/** gems that say you play this build; a read-in character shows them */
const OWN: Record<string, string> = {
  "Blade of Night": "Cut it from an uncut skill gem, from level 6.",
  "Shadow Assault": "Cut it from an uncut skill gem, from level 14.",
  "Ethereal Knives": "Cut it from an uncut skill gem.",
  "Eclipse": "Needs a level 13 uncut skill gem, from about level 52.",
};
/** the ones to look for on it; others use Shroud too */
const GEMS: Record<string, string> = {
  ...OWN,
  "Shroud": "Cut it from an uncut skill gem.",
  "Whirling Blades": "Cut it from an uncut skill gem.",
};

/** the Assassin's ascendancy point that grants Bloodstalker, in passive-tree.json */
export const FIRST_BLOOD = 19530;

export const has = (skills: SkillInfo[], name: string) =>
  skills.some((s) => s.name === name);

export function isEclipse(cfg: GloamConfig): boolean {
  const cls = classNow(cfg);
  if (cls && baseClass(cls) !== "Shadow") return false;
  const who = cfg.character;
  if (who?.ascendancy === "Infiltrator") return false;
  const skills = who?.skills ?? cfg.readSkills ?? [];
  // a Shadow without any of the build's skills plays something else
  return (
    (!skills.length && Boolean(cls)) ||
    Object.keys(OWN).some((g) => has(skills, g))
  );
}

const list = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Which weapon set each of your skills uses, as saved in your character */
export function setsOf(skills: SkillInfo[]) {
  const only = (n: number) =>
    skills
      .filter((s) => s.sets.includes(n) && !s.sets.includes(3 - n))
      .map((s) => s.name);
  return {
    one: only(1),
    two: only(2),
    both: skills
      .filter((s) => s.sets.includes(1) === s.sets.includes(2))
      .map((s) => s.name),
  };
}

export function coachFor(cfg: GloamConfig): Coach | null {
  if (!isEclipse(cfg)) return null;
  const skills = cfg.character?.skills ?? [];
  const known = skills.length > 0;
  const made = cfg.character?.made != null;
  const got = (name: string) => !known || has(skills, name);
  // Bloodstalker comes from the tree, not a gem
  const tree = cfg.myTree?.spec.nodes;
  const noBlood = tree != null && !tree.includes(FIRST_BLOOD);
  const step = (skill: string, what: string, why: string): PlayStep => ({
    skill,
    do: what,
    why,
    ...(!got(skill) &&
      GEMS[skill] && { missing: GEMS[skill], ...(made && { unread: true }) }),
    ...(skill === "Bloodstalker" &&
      noBlood && {
        missing: "Take the ascendancy point First Blood, which grants it.",
      }),
  });

  const second = cfg.worn.filter((w) => w.slot.startsWith("Set II "));
  const bite = second.some((w) => /^Winter's Bite$/i.test(w.name));

  const maps = [
    step(
      "Shroud",
      "Press it beside the pack, not into it.",
      "It puts you in Stealth. Touch a monster and Stealth is gone, and your dagger skills lose their bonus.",
    ),
    step(
      "Blade of Night",
      "Dash through the pack.",
      "It is the clearing skill. What it hits and kills drops Darkness, and a kill brings Shroud back.",
    ),
    step(
      "Bloodstalker",
      "Use it when Shroud isn't back yet, then Blade of Night again.",
      "It is your second way into Stealth, from the ascendancy point First Blood.",
    ),
    step(
      "Eclipse",
      "Press it once Glory is full and a pack is in front of you. Then only Blade of Night.",
      "While it runs every attack counts as made from Stealth, so you can skip Shroud.",
    ),
    step(
      "Shadow Assault",
      "For a rare that is still standing: Shroud first, then this.",
      "From Stealth it jumps straight to its strongest hit, and your Shades repeat it.",
    ),
  ];

  const opener = bite
    ? [
        step(
          "Blade of Night",
          "One hit.",
          "It puts Darkness on the boss, which feeds your Glory.",
        ),
        step(
          "Whirling Blades",
          "Swap to weapon set II and dash through the boss.",
          "It stacks Impale. Set II holds your Winter's Bite, which is there for this only.",
        ),
        step(
          "Winter's Bite",
          "Hit with it until the boss freezes.",
          "A frozen boss can't move out of your Eclipse.",
        ),
      ]
    : [
        step(
          "Blade of Night",
          "One hit.",
          "It puts Darkness on the boss, which feeds your Glory.",
        ),
        step(
          "Shroud",
          "Back into Stealth.",
          "The next skills hit harder from there.",
        ),
        step(
          "Ethereal Knives",
          "Throw twice.",
          "They stack Impale, which makes the hits after them hurt more.",
        ),
      ];
  const bosses = [
    ...opener,
    step(
      "Eclipse",
      "With full Glory, and only when the boss can be hit.",
      "The first 3 seconds cost no Darkness, and after that it drains faster and faster. Opened while the boss talks or changes phase, those seconds are gone.",
    ),
    step(
      "Shadow Assault",
      "Keep pressing it until Eclipse ends.",
      "Each last strike sends all your Shades through the boss again.",
    ),
    step(
      "Shroud",
      "Step out with it or Bloodstalker, and start over.",
      "Going into Stealth and landing crits fills Darkness and Glory again.",
    ),
  ];

  const knives = got("Ethereal Knives");
  const sets = setsOf(skills);
  const swap = bite
    ? {
        title: "Set II is for bosses only",
        lines: [
          "Set I: your two daggers, for everything in maps.",
          "Set II: Winter's Bite with Whirling Blades, to freeze a boss before Eclipse.",
          "Since patch 1.0.1 its sure freeze works once on each enemy. Keep it until your Glory is full and Eclipse is ready.",
        ],
      }
    : knives
      ? {
          title: "You never swap by hand",
          lines: [
            "Set I: Blade of Night, Shroud, Shadow Assault and Eclipse.",
            "Set II: Ethereal Knives. The same two daggers can sit in both sets.",
            "Tie each skill to its set in the skill menu. The game then swaps by itself when you press it, and each skill gets that set's passive points.",
            ...(known &&
            has(skills, "Ethereal Knives") &&
            sets.both.includes("Ethereal Knives")
              ? ["Yours is free to use either set now. Tie it to set II."]
              : []),
          ],
        }
      : {
          title: "Stay on set I for now",
          lines: [
            made
              ? "The swap is there for Ethereal Knives, which you haven't read in. Without it one set is enough."
              : "The swap is there for Ethereal Knives, and you don't have it yet. Until then one set is enough.",
          ],
        };
  if (known && (sets.one.length || sets.two.length)) {
    swap.lines.push(
      `Now: ${[
        sets.one.length && `${list(sets.one)} on set I`,
        sets.two.length && `${list(sets.two)} on set II`,
      ]
        .filter(Boolean)
        .join(", ")}.`,
    );
  }

  const cold = cfg.res.cold;
  const freeze =
    cold == null
      ? "With low cold resistance you freeze often, and a frozen Shadow is an easy target."
      : `Your cold resistance is ${cold}%, so you freeze often, and a frozen Shadow is an easy target.`;

  return {
    maps,
    bosses,
    differ: [
      {
        what: "Main skill",
        maps: "Blade of Night, for reach",
        bosses: "Shadow Assault, for one target",
      },
      {
        what: "Eclipse",
        maps: "As soon as Glory is full and there is a pack",
        bosses: bite
          ? "Hold it until the boss is frozen"
          : "Hold it until Impale is up and the boss can be hit",
      },
      {
        what: "Weapon set",
        maps: "Set I",
        bosses: bite
          ? "Set II to freeze, then back to set I"
          : knives
            ? "Set II for the knives, by itself"
            : "Set I",
      },
      {
        what: "When it goes wrong",
        maps: "No kill, no Shroud: use Bloodstalker or walk off",
        bosses: "Step out in Stealth and refill Glory, don't stand and hit",
      },
    ].filter((d) => d.maps !== d.bosses),
    swap,
    mistakes: [
      {
        text: "Shrouding onto the pack",
        why: "They see you at once, and the hit from Stealth is lost.",
      },
      {
        text: "Fighting a pack without Stealth",
        why: "Hit, then go straight back into it. The dagger bonuses hang on it.",
      },
      {
        text: "Blade of Night in a narrow corridor",
        why: "It may swing on the spot instead of dashing. Use Shadow Assault there.",
      },
      {
        text: "Eclipse on a boss with no Shades out",
        why: "Use Shadow Assault a few times first. Every Shade repeats your hits, so the free seconds of Eclipse do more.",
      },
      ...(has(skills, "Nightmare")
        ? [
            {
              text: "Nightmare in maps",
              why: "Minions take you out of Stealth when they hit something. Keep it for bosses.",
            },
          ]
        : []),
      // where your charms aren't known: capped, the charm is not what you miss
      ...((needsThawing(cfg) ?? (cold == null || cold < RES_CAP))
        ? [{ text: "No charm against freeze", why: freeze }]
        : []),
    ],
  };
}
