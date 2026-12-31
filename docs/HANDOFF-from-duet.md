# Handoff: Gloamscale work from Claude Duet

Jay moved the nonstop Gloamscale work to a Claude Duet thread on 31 December 2026, while the "Keep improving Gloamscale nonstop" session in the PoE2 - Helper project is on halt. This file says where that work stands, so whoever picks it up next can carry on from here. The newest entry comes first.

How this work runs, as Jay set it: small finished versions, one pull request each, stacked on the one before while the earlier ones wait to be merged. Jay merges and presses Run workflow himself. None of these versions has been tried on Windows or in the game.

## Where we are

- **On main:** 1.159 (merged 31 Dec, Jay's yes). Published is still 1.156 until Jay presses Run workflow.
- **Merging:** Jay said yes on 31 Dec to merging each version once its tests pass. Publishing stays his press.
- **Tests:** packages are installed in the Duet session now; build and the full vitest suite (1,490 tests) passed before each merge.
- **Pull requests are now tested on GitHub too** (#109), so a red test shows before a merge.
- **Next:** app fixes again, found by reading items and pages the way the nonstop session did.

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
