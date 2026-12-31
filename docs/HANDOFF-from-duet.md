# Handoff from the Duet session

Jay had a Claude Duet thread keep Gloamscale going while this project's session was paused (31 Dec). This file is overwritten each time, not added to.

## Where we are

- **On main:** 1.181. Published is still 1.156 until Jay presses Run workflow.
- **Merging:** Jay said yes to merging each version once its tests pass. Publishing stays his press.
- **Pull requests are tested on GitHub** (#109): build and tests, no packaging.
- **Jay's wishes (31 Dec):** fewer, bigger versions that a player notices; no README-only or wording-only pull requests; short messages.

## What the Duet session did, 1.157 to 1.181

- 1.157 to 1.159: README brought up to date with the app.
- 1.160 to 1.162: plural, "a/an" (new `words.ts` `aOrAn`) and Patch page wording.
- 1.163: Build planner warns when the goal build lacks an attribute (`shortLines` in suggest.ts, `plannedShort` in use-planner.ts), and `roughly()` no longer says "1 in Infinity".
- 1.164: Build planner skills say when a gem's level needs a higher character level (`gemNeeds` in gems.ts; `SKILL_GEMS` now made by tools/make-gems.py).
- 1.165: Build planner says how the goal build holds up (`holdsUp` in explain.ts, `plannedHolds` in use-planner.ts).
- 1.166: Your damage shows `holdsUp(stats, true)`; What to fix has a "spirit-short" step from the import's SpiritUnreserved.
- 1.167: `fillSlots` in planner.ts weighs a lacking attribute at `LACK_WEIGHT` until the new pieces make it up; `addSkill` starts at `maxGemLevel` of the plan level.
- 1.168: `fillSlots` takes `wantsOf(attributes, stats)` (need and have, Spirit included); `bestBase` skips a base whose implicit is for another weapon (`usedWith` in pieces.ts).
- 1.169: `wearOf` in build.ts gives `fit.lacks` and `fit.wear` from `item.requires` and the character's Str/Dex/Int; `verdict` adds `fit.wear` to a KEEP, BUY or CHECK for an upgrade; `brief` adds "once you have N more ...". Note: plain Ctrl+C text has no mods for the parser; only the advanced copy reads.
- 1.170: `attrsShort` and `attrsOff` in build.ts; the planner's road shows `lacks`; `buildRequest` takes `worn` so the replaced piece's attributes come off the requirement filter.

- 1.171: `GEM_ATTRS` in gem-data.ts (tools/make-gems.py now reads reqStr/reqDex/reqInt); `gemAttrs` and `gemAsks` in suggest.ts use PoB's `getGemStatRequirement`; the What to fix gem step and `gemBuys` use them.
- 1.172: `spareAttrs`, `keptAttrs` and `sayKept` in suggest.ts: a gear step's `want.must` keeps the attributes the replaced piece gives when you have none to spare (engine attributes, else ReqX from the import).
- 1.173: `actPenalty` and `PENALTY_LEVEL` in ipc/engine.ts; below level 65 with no `resistancePenalty` input, `campaignPenalty` in pob.ts shifts the imported resistances (`info.penalty`, a note on the Character tab) and `inCampaign` in main/src/pob/engine.ts adds the input for the engine.
- 1.174: `info.treePoints` (set on import in TabCharacter.vue by `countPoints`, main plus the most-used weapon set); `pointsAt` and `questPoints` in suggest.ts (Path of Building's acts table) give a "points" step after the attribute steps.
- 1.175: `whyThisSlot` takes the target's `els`; it speaks of `els[0]` (the search's must) first and names `els[1]` as optional.
- 1.176: craft.ts says "once you have ..." from `fit.lacks`; `wantedFrom` relabels colliding labels with `kindsOf` (flat / % / deflection).
- 1.177: style.ts `mainDefence` (ES counts x4, floor 300) sets `evades`/`armoured`; `noShield` sets the es weight to 0. Eclipse keeps DEFAULT_WEIGHTS.
- 1.178: `attributeSteps` counts empty sockets across `cfg.worn` and offers `ceil(short / adds)` attribute runes only when they fit; each attribute uses up the sockets its runes would fill.
- 1.179: `coachFor` gives the freeze mistake only when `cfg.res.cold` is null or under `RES_CAP`, with the number when known; `differ` drops rows where maps and bosses match; `GEMS` has Whirling Blades.
- 1.180: `emptySockets(cfg, treeData)` (jewel-gains.ts) counts held jewel sockets without a jewel; `jewelFit` takes it and sets `first` when one is free. live.ts and ItemSheet pass it.
- 1.181: coach.ts `FIRST_BLOOD` (19530): the Bloodstalker step is missing when `cfg.myTree` lacks it.

## Next

Real features found by reading items and pages with a real build, as before the pause.
