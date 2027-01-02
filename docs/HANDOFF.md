# How this is worked on, and where it stands

For whoever takes over, Claude or human. Kept current with every version. The Duet session's own note is [HANDOFF-from-duet.md](HANDOFF-from-duet.md).

## Jay's rules

- Work nonstop, and go straight from one version to the next: look for what can be fixed or added that nobody asked for. Only "halt" from Jay stops it.
- Small, finished versions. Nothing half built is ever merged, because credits can run out at any moment.
- Merging needs no asking once every check passes. **Publishing (Actions, Run workflow) is always Jay's press.**
- Every finished change is listed for Jay in plain words.
- The overlay in the game stays tiny; details go on the browser page, into pages that exist already.
- Trade searches only on a press by the user, never in the background. The app never clicks or types in the game.
- The word "disenchant" is used nowhere. No game art and no loot filter of somebody else in the repo.

## One version, start to end

1. **Pick.** Faults before features. What finds most: load a real build, open every page, paste real items, and read what the app says as a player would. Hold advice against real exchange prices before believing it.
2. **Build.** Facts about the game come from its data ([repoe-fork/poe2](https://github.com/repoe-fork/poe2)), poe2db.tw or a dated guide, and the source is named in the app or the code. Tables are made by `tools/make-*.py`, never by hand where a tool exists.
3. **Look.** Open it in the packaged app, not only in tests.
4. **Number.** Fetch `main` first, since another thread may have merged, and take the next one: 1.187, 1.188. It stands in `main/package.json` and the first line of `README.md`. What changed goes on top of `NOTES.md`. That file is the text of every release and GitHub takes at most 125,000 characters, so a test stops it at 100,000: move the oldest versions to the top of `docs/older-notes.md` then.
5. **Check.** In `renderer`: `npx vue-tsc --noEmit` and `npx vitest run`. In `main`: `npx tsc --noEmit`. Everything has to pass, and the result is read before the next step.
6. **Merge.** One pull request per version, squashed. Its title is the version number and a plain phrase, such as "1.187: Every waystone mod is judged". Jay wants GitHub's list of runs to read like that (1 January 2027), not in few big versions. Then look at GitHub's own build. It runs once per version, on `main` after the merge (Jay, 2 January 2027: one row per version), so nothing but your own full tests stands before a merge, and a failed run on `main` is fixed at once.
7. **Tell.** One plain line for Jay's list: what changed and where in the app.

Redo the tables with each patch of the game: run every `tools/make-*.py` and `tools/add-*.py` (`make-alloys.py` after `make-craft.py` and `add-weights.py` after both, they write the same file), look at the pairs in `flux.ts` and compare `maps.ts` with the game's list of mods.

## Changing hands

Only one works on a thing at a time. The one who leaves finishes or drops the open version, brings "Where it stands" up to date in that same pull request, and stops. The one who comes reads this file, then the newest entries in `NOTES.md`, then fetches `main`. The way back is the same.

History: 1.1 to 1.156 this project, 1.157 to 1.181 the Duet session, from 1.182 this project again.

## Where it stands

- **This version:** 1.358, Your character from your poe.ninja page.
- **Last published:** 1.258 (2 January 2027). Later ones wait for Jay.
- **Half built:** nothing.
- **Also at work:** a second thread builds "Fix what my build lacks", a box to type a problem into. It merges on its own.
- **Audited on 2 January 2027:** every feature in the README was used in the packaged app, with real key presses over a stand-in game window.
- **poe.ninja:** its API page (poe.ninja/docs/api) closes everything but prices to other apps. Your own character therefore comes by a copied code (use-copied.ts). The build you follow (use-follow.ts) and pasted links to other players still fetch it.
- **Never checked:** anything on Windows or in the running game, and live trade searches. All checks are on Linux.
- **Next ideas:** go through the next balance patch on the day it lands, the enchantment lists in `vaal.ts` too.
