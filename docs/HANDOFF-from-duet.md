# Handoff: Gloamscale work from Claude Duet

Jay moved the nonstop Gloamscale work to a Claude Duet thread on 31 December 2026, while the "Keep improving Gloamscale nonstop" session in the PoE2 - Helper project is on halt. This file says where that work stands, so whoever picks it up next can carry on from here. The newest entry comes first.

How this work runs, as Jay set it: small finished versions, one pull request each. Since 31 Dec the Duet thread merges each one once its tests pass, on Jay's yes; Jay presses Run workflow himself. None of these versions has been tried on Windows or in the game.

## Where we are

- **On main:** 1.161 (merged 31 Dec, Jay's yes). Published is still 1.156 until Jay presses Run workflow.
- **Waiting to merge:** 1.162 (#112), made in a refresh with nobody there, so it waits for the next merge on Jay's yes.
- **Merging:** Jay said yes on 31 Dec to merging each version once its tests pass. Publishing stays his press.
- **Tests:** packages are installed in the Duet session now; build and the full vitest suite (1,490 tests) passed before each merge.
- **Pull requests are now tested on GitHub too** (#109), so a red test shows before a merge.
- **Next:** app fixes again, found by reading items and pages the way the nonstop session did.

## 1.162: Nothing you use changed (#112)

- The Patch page's top line moved out of `PatchView.vue` into `patchSummary` in `patch.ts`, tested in `patch.test.ts`. With nothing of yours changed it says "Nothing you use changed: 1 gem and 41 passives looked at." in place of "None of your 1 gem changed."

## 1.161: An Invoker, not a Invoker (#111)

- New `words.ts` with `aOrAn(word)`: "an" before a vowel sound, also "an 8 s" and "an 11 s"; "a unique", "a one hand mace". Tested in `words.test.ts`.
- Used where a filled-in name followed a fixed "a": class names (`BuildCheck.vue`, `TabCharacter.vue`, `use-sheet.ts`, `style.ts`, `AimEditor.vue`, `lacks.ts`), charms (`belt.ts`), runes and orbs (`suggest.ts`, `GearPlan.vue`, `GemView.vue`), bases (`SlotPlan.vue`, `unidentified.ts`, `suggest.ts`), fates (`keys-gems.ts`), the trade site's break (`live.ts`, `SearchesLeft.vue`).
- Left as they were, since they already check the first letter: `guide.ts` `aOr`, `style.ts` line ~363, `suggest.ts` ~170, `JewelNext.vue`, `JewelRanks.vue`.

## 1.160: One map, one piece (#110)

- Counts of one now take the singular: the farm session's loot line (`SessionView.vue`), Your gear (`TabCharacter.vue`), the slot planner's listing count (`SlotPlan.vue`), white bases' sockets (`whiteBasis` in `bases.ts`, tested in `bases.test.ts`), Flips' hours, Patch's gem and passive counts, Deaths' seconds.
- Found by listing every `${n} words` in `renderer/src/web/gloam` and checking which counts can be 1. Ones that can't were left (rates' span is 2 days or more, combos 4 days or more, "What the other pieces share" 2 or more).
- Also tried: random items of every kind through the verdict, crafting and mod rows with two builds; nothing read wrong. `adviseCraft` takes about half a second for a body armour or amulet (Monte Carlo in `bench.ts`, cached per item in `use-craft.ts`); left as is.

## Tests on every pull request (#109)

- `publish.yml` runs on `pull_request` too. Builds and tests only; packing, uploading and releasing stay for main and Run workflow. No version change, since nothing in the app changed.

## 1.159: The README catches up on Market, Bosses and your character (#108)

- README: Put together and sell (`CombineBox.vue`, on Flips), what the stash count names, what one try at a boss costs (`BossSheets.vue`), How far you came (`ProgressLine.vue`, on Character) and the older-patch line on the Build checklist (`OldPatch.vue`).

## 1.158: The README says what Gems and jewels and Most for your money do now (#107)

- README "Most for your money": the button for runes, catalysts and the amulet point, and that armour, evasion, block and runes count once the whole build is worked out (as `BestBuys.vue` says). The old line said they never count.
- README "Gems and jewels": Which rolls are best for me, Prospero's Coins, Runes and soul cores, the amulet point and catalysts, with their button names from `JewelRanks.vue`, `CoinRanks.vue`, `RuneSwaps.vue`, `AmuletPoint.vue` and `CatalystRanks.vue`.

## 1.157: The README knows what the app does now (#106)

- README title 1.41 to 1.157, and a test (`renderer/specs/gloam/readme.test.ts`) that fails when the README's first line or the top of NOTES.md doesn't match `main/package.json`. **When you raise the version, change the README's first line too.**
- New README section "Not gear: what the Item page says about everything else", from the NOTES of 1.91 to 1.156.
- README: where prices come from when poe.ninja is down or has none.
