# Gloamscale 1.372

Price check, market, XP and build fit overlay for Path of Exile 2. Built on
[Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2).

## Start

1. Close Exiled Exchange 2 and any older Gloamscale. Two apps can't share the same keys.
2. Unzip the whole folder and run `Gloamscale.exe`. Windows may warn that the publisher is unknown, because the app isn't signed: More info, then Run anyway.
3. A small window shows what it is waiting for. Start the game in **Windowed Fullscreen**.
4. The first time, your browser opens **Setup**: league, character, keys and loot filter, about three minutes. You can put it off, and open it again from Home.
5. If that window says the game runs as administrator, quit and run Gloamscale as administrator too.

## What it reads, what it sends, and GGG's rules

**It reads**

- The item text the game puts on the clipboard, once per press of your key.
- One picture of the game window, once per press of Ctrl + 0 or Ctrl + 9. The text is read on your PC and the picture is thrown away.
- The game's own log file and settings file. The log only if you turn on "read client log".

It never reads the game's memory, changes game files other than writing its own loot filter, or clicks for you. The only thing it can type is one line of chat per press, to answer a buyer or to reload the loot filter.

**It stays on your PC:** your characters, gear, prices you checked, sales and settings. There is no account, no server of ours and no tracking. It answers only this PC, unless you turn on the phone view.

**It asks these sites:** the official trade site (the item's mods you search for, on your press), poe.ninja directly and through the relay of Exiled Exchange 2's author (currency prices), GGG's public exchange feed, GitHub (updates, and the pictures GGG's image server gives no address for), GGG's image server (item pictures), and the build link you paste. It never asks for your password or a session cookie. If you sign in to the trade site inside the app, that sign-in stays in the app's own browser storage and goes only to that site.

**The rules, as they are**

- GGG's [developer page](https://www.pathofexile.com/developer/docs) lets a separate app read the screen, clipboard or log when you know about it, screen and clipboard once per key press, and do one game action per press. Gloamscale is built to that.
- **Live trade listings are not covered.** They use the trade site's own calls, which GGG doesn't document and doesn't allow apps to rely on. Exiled Exchange 2 does the same. So there is some risk to your account, and GGG can close this at any time.
- GGG doesn't approve or check apps like this one. Use it at your own risk. Without a key press or a click, no trade search is made.

## Updates

When a newer version is out, the start window and the menu say so. Click **Update**: it downloads, restarts and is done in about a minute. Most updates are about 6 MB, because only the app's own part is replaced. When the engine it runs on (Electron) changes too, or the small one doesn't fit, it takes the full download. Your settings stay, because they live outside the app folder.

- It asks GitHub for the newest version when it starts and every 6 hours. Nothing is downloaded until you click.
- The download is checked against the release before it is used. If anything goes wrong the old version is put back.
- "Windows does not allow changes in its folder" means it sits somewhere protected, such as Program Files. Move the folder to your Documents or Desktop.

## Keys

Every key can be changed: Settings, Hotkeys, click a key and press the new one. It warns when a key is set twice or belongs to the game.

| Key                       | What it does                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Ctrl + 0                  | Which reward pays most at an Expedition Remnant, what a Ritual favour is worth, and what sold in Sales History |
| Ctrl + = on an item       | Small tag at the cursor, full sheet on the browser page. Also starts check mode                                |
| Ctrl + K                  | Search everything, in the game and on the browser page                                                         |
| Ctrl + 9                  | On a piece you wear: reads it in. On your open character panel: your resistances and level                     |
| Ctrl + Alt + D on an item | The full card over the game, stays open, for when you have one screen                                          |
| Shift + Space             | Menu: Home, Character, Farm, Market, Loot, Setup, and the overlay's settings                                   |
| Esc                       | Back to the game                                                                                               |

## In the game a glance, in the browser the details

**In the game** Ctrl + = shows one small tag at the cursor: a call (List it, Keep or Skip), one price and a short reason. It goes when you move away.

**In the browser**, on your other screen, the same press opens the full sheet by itself on the **Item** page:

- The call and why, the price to list at, the quick sale price and how sure it is.
- Every mod with its tier, where it rolled inside that tier, and whether it is good, average or bad to sell and for your build. Open prefixes and suffixes too.
- **Crafting for you**: whether it is worth it, which mods to look for, which orbs in which order, the cost, the rough chance and when to stop.
- **Crafting to sell**, when it has two good mods: which way, what a finished one should sell for, and what that leaves per try after the misses. When it doesn't clearly pay it says to sell it as it is. **What do finished ones sell for?** checks that with one trade search.
- **Other ways, and why not**: the runners-up with their chance, cost and risk.
- The listings it was compared with, stat by stat against the piece you wear, your recent checks and what you have on sale.

**Every call has its reason.** Click **Why list it**, **Why this price**, **Why these orbs** or **Where the fit score comes from** on the sheet, or **Why this** beside a fix on the Character page. **What the words mean** explains tier, roll, increased and more, and the rest.

The page opens in your browser when Gloamscale starts, unless one is open already or you are in the game. Drag it to your other screen once. Chances are estimates: the game doesn't publish how often each mod comes up.

**Back to the old way:** Settings, Hotkeys, untick **Small tag in the game, full sheet in the browser**, or press the button at the bottom of the Item page. Ctrl + = then opens the full card again and Ctrl + - shows the tag.

**Will it make you stronger?** When an item would, the tag has a line for it, such as "+12% damage, −3% survival vs your left ring". Damage is worked out for your whole build, survival from life, energy shield and resistances. It needs your character read in once.

**Can you wear it?** A piece that beats yours says when you lack the level, Strength, Dexterity or Intelligence for it, such as "beats your boots, once you have 32 more Dexterity". It also says what it does to the attributes your gems and gear need: "With it on you have 86 of the 98 Dexterity you need, 12 short."

## It follows you

With "read client log" on, the app knows which area you are in.

- **Home** starts with it: the boss, whether you get full XP, the campaign bonuses to pick up there, and a clock for the map.
- **Boss sheets** open by themselves on the browser page when you walk into the fight, and close when you leave. Turn that off under Farm, Bosses.
- **Your map times**, under Farm, Profit per hour, show which maps are quick, slow or deadly for you. Time in town and away doesn't count. "Quick" is a fifth under your usual time, "slow" a quarter over it, both from three runs on.

## Search everything

Press **Ctrl + K** in the game or on the browser page and type. Two or three letters are enough, and a small typo is fine.

- **Prices**: any currency, rune, omen or unique poe.ninja has a price for, with what a crafting item does.
- **Sums**: `250 ex` or `3 div in chaos` gives the same amount in the other currencies.
- **Bosses, farms, tablets and campaign bonuses**, with the attacks to watch for or the first steps.
- **Crafting and combat words**, such as desecrate, item level or crit bonus, in plain words.
- **Your listings and counted stash**, and every page of the app.

The answer shows right there. Enter opens its page, Esc or the same key goes back to the game. It searches what the app already has, so it never asks the trade site.

## The look

The palette button at the top right changes it, in the browser and in the game at once.

- **Eclipse** is black and gold, **Vaal** dried blood and embers, **Gloam** the teal of earlier versions.
- Items show their picture and their rarity color on the cursor tag, the item sheet, the market lists and your gear.
- Pictures load from GGG's own image server while you look at them, and where that gives no address, from the RePoE and Path of Building projects on GitHub. None of them are in the app. An item without a published picture shows a grey one of the same kind. Turn **Game pictures** off under the palette button and you get plain drawings instead, which also stand in when a picture can't load.

## Your characters

Your character's name sits at the top right. Click it to switch, add, rename or remove one.

- Each character keeps its own level, resistances, gear, passive tree, build to follow, priorities, upgrade budget, crafting goals and loot filter settings. Prices, sales, alerts and keys are shared.
- A new character starts with priorities for its class. Once you read it in, they follow its skills, until you move a slider yourself. They are a rule of thumb.
- **How you play**, under Character, Priorities: the skill your damage comes from, self-found or trade, softcore or hardcore. Each character has its own. Every page goes by it: the item sheet, waystones, upgrades, gems, jewels, search text and the tree.
- **Self-found** means no trade searches, and no advice to buy or sell.
- Once you follow a build, **Set them from the build I follow** under Character, Priorities fits them to it.
- Turn on "read client log" in Settings and it switches by itself when the game says one of your characters gained a level. The game's log doesn't say who you log in with, so before the first level up you pick it yourself.
- A name it doesn't know could be a party member, so it asks before it adds one.
- The log also ticks off campaign resistance bonuses as you get them.

## Read your character panel

Open your character panel in the game and press **Ctrl + 9**. The resistances near its top are what it reads, so there is no need to scroll. Or paste a screenshot on the browser page's Character tab with Ctrl + V, or choose a picture there.

- It reads the four resistances, and your level when it is in the picture. Everything that depends on them follows: price checks, fixes, the gear plan and the loot filter. **Undo** puts the old numbers back.
- What it can't read it says, and leaves as it was. It reads English only. The picture stays on your PC and is not saved.

**Your gear, with the same key.** Open your inventory, hold the cursor on a piece you wear and press **Ctrl + 9**. The piece goes to the slot it is in, left or right ring and weapon set I or II included, and the tag at the cursor says which one and what is still missing. After new gear, press it on that piece alone.

- It takes flasks, charms, jewels, skill gems and Prospero's Coins too. On something in your bag or stash it asks for a second press, so a find never ends up on your character by mistake.
- With the character panel open beside your bag, the first press reads the panel, and the next one reads the gem, jewel or item under the cursor.
- **Character > What to fix** shows what was read in, slot by slot. Press a slot there to move a piece or take it off.
- One press copies one item, the way the price key does. Nothing is searched and nothing is clicked for you.

## League

The league sits at the top of the main window and the browser page. Pick another and every price follows it. Prices from one league are never used in another.

## When the trade site says wait

The site limits how often anyone may search, and the game's own market most likely counts toward the same limit. Gloamscale therefore stops at two thirds of it, or at the share you pick on the line at the top of the browser page, and stops altogether for as long as the site asks. The overlay and the browser page share one count.

- Until then you get the price from your own last check of that item, at most a day old, marked with its age. Without one you get the call from its mods and how long to wait.
- After a short break it tries once more by itself for the item you are looking at.
- Beside a price it says how sure it is and from how many sellers: sure, fairly sure or rough.
- Several cheap listings that can't be bought on the spot, far under ones that can, look like price fixing and are left out. It says how many.

## Why a search is short now

Since 30 December 2026 the trade site gives every search points and refuses the ones above a limit ("Query is too complex"). That hit every price tool. Gloamscale stays under it:

- One check sends one or two short searches, or up to five when hardly anything like it is up, each for some of the mods buyers pay for, and compares every listing with your item on all of them.
- What doesn't fit, such as "not corrupted" or your level, is checked on the listings that come back.
- If the site lowers its limit, the app tries once more with a smaller search and remembers it.
- When something does fail, the message says what: refused, too slow, no connection or a break.
- Weapons on a rarely sold base tend to come out a little low, because there are few like them to compare.

## White bases

Check a white (common) item like any other. It is compared only with the same base, white and uncorrupted, listed in the past 24 hours.

- **Heavy Belt and Utility Belt** are looked up at any item level. Buyers use Orbs of Chance on them, hoping for Headhunter or Mageblood, so sell them white and untouched.
- **Other bases** are looked up by themselves from item level 75, or with extra quality or sockets. Item level is asked for first, then any level if few are up.
- **Lower ones** get a price when you press Look up.

## Check mode: no Ctrl needed

Press Ctrl + = once. A bar at the top of the screen shows that check mode is on. While it is on:

- **=** or **middle click** on an item shows the small tag at the cursor and fills the sheet in the browser.
- **Esc** ends it, and so does Ctrl + = on an empty spot or on the same item again, or a minute without a check.

The = key only stops reaching the game while the bar is showing. A left click would pick the item up, so that button is left alone. Pick another mouse button, or turn check mode off, under Settings, Hotkeys. Outside check mode you can still hold Ctrl and tap = from item to item.

- What has no average, such as a Prospero's Coin, a Wombgift or a trial key, is looked up on the trade site by name, and a coin by its two mods. Where most bring nothing (relics, flasks, low gems, weak gear) the tag says "Press again for a price": a second press within a minute looks it up.
- Stacks show the poe.ninja average for the whole stack at once. Uniques show it until the live listings are in.
- Rares and magic items get a live search, one to three seconds. Only gear you wear (press twice for its price) and a piece without any wanted mod are called without one, which saves the trade site's search limit.
- An item you looked at in the last ten minutes comes back at once.
- Everything you check is added up under Market, **Checked**, with a price for each, until you close the app.
- It needs a press per item on purpose. GGG lets a tool read the screen or clipboard only once per key press.

## Home: what to do next

The app and the browser page open on **Home**. It lists what needs you, most pressing first: price alerts that went off, listings to reprice, your next upgrade, your next passive points, campaign resistance you may have missed, and where to farm. Click a line to go there. It shows the first four and anything that can't wait; **Show more** has the rest.

**Your pages** are the ones you pinned with the Pin button at the top right of a page, then the ones you used last. **All pages** unfolds the whole menu.

**Edit** beside "Do next" takes your level, resistances and highest waystone tier, for when nothing reads them for you.

**Tonight's plan** sits on top of Home. Say how long you have and whether you want currency, XP or an upgrade, and it lists what to sell, buy and run, with minutes that fit. Tick a step off when it's done. The income is a guess until you time a session with **Start the clock**; then it uses your own numbers. The plan clears itself after 12 hours.

The menu has a button for each area: Character, Farm, Market, Loot and Setup. The row under it shows the parts of that area. A menu button brings you back to the part you left open there; press it again for the first part. In a wide browser window a page shows two things side by side, such as what to fix and your upgrade goals; in a small window and in the game you switch between them. Ctrl + K finds every one by name.

## Why a build works

**Character > Play > Why it works** explains the build you follow or your own character: where the damage comes from, which skills feed each other, what each support, passive and unique is there for, how it stays alive, and what you can change without breaking it. **How the game works**, beside it, has the rules of combat. **Character > Build > Builds to try** has ten builds few people play, each played to the endgame by someone, and tries other skills on the gear you have.

After a patch, run `tools/make-coins.py` for the mods of Prospero's Coins and, once the tree and the engine are new, `tools/make-anoints.mjs` for the Liquid Emotions.

After a patch, run `tools/make-why.py` and look over `mechanics.ts` and `offmeta.ts`, which are written by hand.

## Build planner

**Character > Build > Build planner** is where you make a build, or paste one, and work towards it.

- **Start** from a Path of Building code or link, from a copy of your own character, or from nothing with a class. "Fill the gear with the best rares" picks bases and mods by your priorities, or by the class when it isn't yours, caps the elemental resistances first, rolls Strength, Dexterity or Intelligence when the build lacks it for a skill or an item, and Spirit when its buffs ask for more. A belt's own line suits the weapon in hand.
- **Gear** is laid out like in the game: what you wear now, what to wear on the way, and the goal. Hover a slot for the item. The corner shows how many of its mods you already have.
- **Press a slot** for the way there. Each of the three steps says whether to buy or craft and why. The craft tells you at every step when to go on, stop, list it or throw it away. Its odds are rough: the game doesn't publish them, so every tier counts as equally likely.
- **How it holds up:** under the goal build's damage, its life and energy shield, the resistances under the cap, Spirit it lacks and its weak spot, worked out by Path of Building.
- **What to get next** lists the goal pieces you lack, the biggest gain first. A piece you can't wear yet says from which level, and how much more Strength, Dexterity or Intelligence it needs once yours is off.
- **Find one** makes one trade search and reads the ten cheapest. Nothing is searched without a press.
- **Skills** and **Passive tree** can be changed too. When the goal build lacks an attribute at its level, the planner says what that switches off, and a gem whose level the build can't use yet says which character level it needs.
- **Several builds:** a character can have twelve. The open one is what the checklist, the passive tree and the priorities go by.
- **Loot filter:** each build keeps its own filter settings. When you open another build, its filter is written while the overlay runs, and you reload it in the game. The filter also lights up the uniques the build is missing and the white bases for its rares.

Bases and uniques come from Path of Building for PoE2 (MIT). How to refresh them after a patch is at the top of `tools/make-pieces.mjs`.

## Build checklist

**Character > Build > Build checklist** puts your skills, supports and gear beside SiahZ's build and lists what is missing or different, most important first. Read in your character, then press **Load SiahZ's build**, or paste any Path of Building (PoE2) code.

- If the build can't be loaded, the app says so and keeps what you had. Press **Open the page**, copy the code in your browser and paste it.
- Guides often hold several stages. Pick yours at the top.
- Tick what you have done. Ticks clear when you read in your character again.
- Rare gear is compared by its kinds of mods, not by exact rolls. The order is a rule of thumb: main skill first, then your Priorities.
- A build made for an older patch is named as such, since parts of it may be gone from the game and its damage can't be worked out. Look for one made for 1.0.

**Follow a link.** Paste the link of the build you follow at the top: pobb.in, a poe.ninja character, a poebuilds.cc or Mobalytics page, or another page that holds a Path of Building link.

- A build on poe.ninja opens in your browser: copy the Path of Building code there and come back, and Gloamscale reads it from the clipboard. Its rules let no app fetch it, so **Check now** does the same again.
- Every other page Gloamscale looks at once a day and on **Check now**. When it changed, it lists what: gear, skills, supports and passives. You choose **Follow the new version** or keep yours.
- A page that hides its Path of Building link can't be followed. The app says so. Paste the code itself instead.

## Most for your money

Character, **What to fix**. Everything the gear plan and **Find one** turn up is ranked by the damage and survival it adds for each exalted, or for each divine once it costs one. **Try runes, catalysts and the point on my amulet** puts those in the same list, tried on your whole build.

- **Survival** is how much raw damage it takes to kill you: life and energy shield over what your resistances let through, for equal parts physical, fire, cold, lightning and chaos. Read in your character to have your life in it.
- **Damage** is that of your whole build, see **Your damage** below. When that isn't known, it is your weapon's hits with the new piece's flat damage, attack speed, crit and melee levels in place of the old one's.
- A piece that costs you 5% or more of either is left out of the ranking.
- With your whole build worked out, armour, evasion, block and energy shield of the piece itself count too, and a piece with empty sockets is counted with the runes you have in the old one.
- Until then they are rougher estimates, which leave out armour, evasion, runes, base defences and special effects.

## Flips: currency trades sized to your money

**Market > Deals > Flips.** Type in the currency you have. The same amount counts under Upgrade goals.

- Each flip orders something with one currency, offers it for another and changes that back. It says how many, for how many whole coins, and what is left: in a bad case first, then at the newest prices.
- **These are orders that wait.** The prices are averages of finished trades. Buying and selling on the spot costs more than the gap brings.
- **Risk** comes with its reasons. Those marked too risky, too big for your money or too small to pay are folded under "Not for you now".
- One flip gets at most a quarter of your money, about half that with some risk, and all deals together half. Below 150 exalted it is twice that, and three quarters together. These are rules of thumb.
- **Gold** for the whole round is shown where the fee is known, from guides of December 2026. Type in your gold and it stays within it.
- **Your deals:** press **I bought these**, and **Sold** with what you got. After five finished ones of a kind, a bad record counts as a risk for the next.

No flip is certain. An order can sit unfilled, and prices can turn while you wait.

**Put together and sell**, on the same page: things that bring more in one piece than their parts cost, today and on nearly every day of the past week, such as a Shattered Triskelion. You do the combining in between.

## Bargains: underpriced items on a button press

**Market > Deals > Bargains.** Choose **Flip** and a kind of item, or **Wear** for what your gear needs most, set the most you want to spend, and press **Look for bargains**.

- It reads the cheapest offers, compares the three best with what other sellers ask for the same stats in the past 24 hours, and says **Underpriced**, **Fair price**, **Too dear** or **Can't say**, with the reason.
- "Underpriced" needs enough similar offers and a margin that survives a quick sale. Most presses find none, and that is normal.
- With **Flip**, each find lists what can go wrong, such as being up for hours while others passed, and says when it takes too much of your money. **I bought it** adds it to your deals.
- It searches only when you press, and waits when the trade site's limit is near. Asking prices are not sales, so check an item with your price key before you resell it.

## How to play your build

**Character > Play > How to play** gives the skill order in maps and on bosses side by side, when to use the second weapon set, and what usually goes wrong, each with its reason.

- For the Eclipse Assassin with daggers it is written from six guides that are linked on the page. For another build it says so and sorts your skills by the part they play, in the game's own words.
- With your character read in, it marks the skills you don't have yet. With Winter's Bite in set II the boss order changes to match.

## Gems and jewels: what to buy next

**Character > Build > Gems and jewels** lists gem levels and supports worth buying, with the price and the reason. What helps most for its price comes first, what is over your budget last.

- Supports come from the build you follow, or for the Eclipse Assassin from guides linked on the page. For other builds they are the ones that add the most damage, or the ones the game itself suggests while that isn't known.
- **Supports by damage** tries every support that fits a skill in your own build: what it adds in a free socket, and in place of the support that does the least. Those that make the skill wait for something, stop it from freezing or take its area away stand in a list of their own, with what they change. Lineage supports are marked "one of a kind".
- When a skill may have no free socket, it adds the price of the Jeweller's Orb.
- It counts your jewel sockets, finds the empty ones, and names the jewel to replace first. **Find one** searches the trade site once, for a jewel with rolls you can use.
- **Which rolls are best for me?** tries every roll of a new Emerald, Sapphire and Ruby on your build, for damage and for survival. To roll one yourself, each jewel says how many tries it takes on average to beat your weakest one, what that costs, and when to go on or take the next one. If a finished one costs less, buy that.
- **Prospero's Coins**, for the two slots the ascendancy point Prospero's Blade opens: **Which mods are best for me?** tries every prefix and suffix a coin can have on your build, and the page says when a coin slot is empty.
- **Runes and soul cores**: **Which are best in what I wear?** puts each one you can pay for into each piece, in place of the rune you would miss least.
- **A passive point on your amulet**: **Which point is best for me?** tries every notable that three Liquid Emotions can put on it, with the emotions in order and what they cost. A corrupted amulet can't take one, so that list is for your next.
- **Quality for your rings and amulet**: **Which catalysts are best for me?** tries every catalyst on each of them.
- All of these are ranked by damage and survival on your whole build, with the price beside them.
- What a gem does besides damage is a rule of thumb. Check the attributes a gem asks for before you buy it.

## Deaths: what keeps killing you

**Character > Play > Deaths.** After you die, press the bar chart button beside "Resurrect at Checkpoint" to open the game's Death Summary, then press **Ctrl + 9** or paste a screenshot of it on the page.

- It keeps the damage by type, how long it took and how many hits, names the type that does the most over your last ten deaths, and gives the cheapest fix it knows a price for.
- The game's log says that you died and where, never what killed you. The app doesn't guess: it comes from the summary, or you pick the type yourself.
- With "read client log" on, each death is noted by itself with the map.

## Gear what-if: several swaps at once

**Character > Upgrades > Gear what-if** is a copy of your character. Paste items, or pick from what your searches found, for as many slots as you like. Damage, survival, resistances, attributes and the total price change together.

- It warns when an attribute drops under what your gear needs or a resistance falls.
- Your saved gear stays as it is. On a checked item, **Try it with other swaps** brings it here.
- Damage and survival are estimates to compare with, not what the game shows.

## Upgrade goals: what to save for

**Character > Upgrades > Upgrade goals** shows how close you are to your next upgrade, what is left to earn, and about how many hours of farming that takes.

- **Pick a goal** with "Save up for it": beside the offers under What to fix, on an item you checked, or in the search. Or type a name and a price.
- **What you have** is the currency in your counted stash tabs plus what you type in. What you could still sell is shown apart, because it only counts once it sells.
- **The hours** come from your own timed sessions of the past two weeks (Farm > Profit per hour). Until you have 20 minutes of those, it uses a tenth to a third of what strong players report for your best farm. That is a rule of thumb, and the page says so.
- Runes, currency and uniques follow the price on poe.ninja. Other pieces keep the price from the day you set them, so look them up again before you pay.

## Cheapest gear plan

Character tab. It finds the cheapest mix of new pieces and runes that brings cold to 75% and chaos to 30%, without letting fire or lightning fall below 75%, or below where they are now if that is lower.

- Runes come first: it shows at once what your free sockets can do, at poe.ninja prices.
- **Search the market** runs one trade search per slot, one after the other, up to seven, and waits when the site's limit is near. Nothing is searched until you press it.
- Set how much to spend in all. When half the money gets you most of the way, it offers that plan too.
- It counts the runes you lose with an old piece, and says which other stats you give up. Uniques stay on.
- It only sees the 10 cheapest fitting listings per slot, so a better deal can exist. Price check each piece before you pay.

## Move the windows

Drag a window by its title bar. The price check, Settings, the main window, the menu (by its dots) and the start window all move, and stay where you put them. The round arrow puts the price check and Settings back. For the main window, double-click an empty part of its title bar.

## In your browser, on another screen

Press the globe in the price check or the main window, or **Open in browser** in the start window or the tray menu. Move that browser window to any screen.

- It follows you: check an item in the game and its sheet opens there. Every page is there too, each with its own address, so Back, Forward, reload and bookmarks work. Settings stay in the overlay.
- To keep even the small tag off the game, turn off "Show the small tag in the game" at the bottom of the Item page. They come back over the game when the browser page is closed or out of sight.
- The address is `http://localhost:47817`, so you can bookmark it. That address works only on this PC and while Gloamscale runs. Other websites are refused: they can't read from it or control it.

## On your phone

Open **Setup > Phone**. It shows the item you just checked, what you have on sale and what you checked before, on a phone on the same Wi-Fi.

- **It is off until you turn it on.** While off, nothing on your network can reach Gloamscale.
- **Pairing:** press Pair a phone and point the phone's camera at the square, or type the six numbers. A code is good for one phone and five minutes, and five wrong tries end it.
- **What opens:** one address on your home network, port 47818, with that one page. A phone can look, never change or press anything. Settings, characters, seller and account names, whispers and copied item text are never sent. Item pictures load from GGG's image server and GitHub.
- The connection isn't encrypted. Someone on the same network could read along or copy a phone's pairing, and would see what the phone sees. Use it at home, not on public Wi-Fi.
- **Remove** a phone at any time. It stops at once. Turning the view off closes the address.
- Windows asks once whether Gloamscale may use your network. Allow private networks only.

## Prices on another screen

Open it with the arrow button in the menu (Shift + Space) or at the top of a price check, or from the tray icon: Price window. Drag it by its top bar and resize it at the bottom right corner.

- It shows the last item you checked: price, stats with tiers, the listings it was compared with, and everything you checked before. Click an older item to bring it back.
- **Refresh** fetches the listings again. Nothing refreshes by itself.
- Clicking in it leaves the keyboard with the game. The pin keeps it above other windows.
- Untick **Also show prices over the game** to keep the game clear. Ctrl + Alt + D still opens the full price check there.
- It remembers its place. If that screen is unplugged it moves to the one you have left, and goes back when the screen returns.

**Transparency:** the slider in the menu is for everything over the game, the slider in the price window is for that window. The Settings page always stays solid.

## Currency rates

The browser page shows them at the top of every tab: 1 divine in chaos and in exalted, 1 chaos in exalted, how each moved since yesterday and over the week, and when they were updated. In the game they are on the menu's Home and Market.

- Click the line for the seven-day chart, the earlier rates and where savings kept their worth.
- **Add alert** there tells you over the game when a rate gets where you want it, such as 1 divine at 18 chaos.
- They are poe.ninja averages, looked up about every half hour. The exchange in the game has the live rate. For sums, press Ctrl + K and type "250 ex" or "3 div in chaos".
- When poe.ninja is down for long, or has no price for something the exchange trades, such as most support gems and Logbooks, the app works the price out itself from GGG's own record of finished exchange trades, and says so. Uniques aren't in that record, so they keep their last price for a day.

## Price alerts

Market > Prices > **Alerts**. Pick a currency, rune or unique, whether it should fall or rise, and your price. When it gets there a message shows over the game for 12 seconds, and in the browser page. The alert stays marked in the list until you press Watch again or remove it.

- Prices are poe.ninja averages, looked up about every half hour while Gloamscale runs. It doesn't search the trade site by itself, so rares can't be watched.

## Price trends: sell first or hold

**Market > Prices** lists the most traded currencies; tick **Only starred** for the ones you follow. **Market > Prices > Trends** shows what you have and starred first, then the week's biggest moves. Each has **Sell first**, **Hold**, **Either way** or **Can't say**; click a row for the chart and the reason. It holds the past three days of each thing against everything else, since that is what told something about the next three when tried on this league's exchange. A trend can turn at any time. Rares have none, because no two are the same.

## Crafting log: does it pay?

**Character > Craft > Crafting log.** Start a craft, press an orb each time you use one, and say how it ended: sold, kept, or came to nothing. Prices are locked in when you press. After five finished crafts it says whether crafting pays for you. The app can't see which orbs you use, so it only knows what you press.

## What your stash is worth

Market > **Stash**. Name a tab, press **Count this tab**, then check each stack in the game once: Ctrl + = to start, then = or middle click. The bar at the top of the game shows the running total. Or open the tab here and type the stacks in; every number can be changed.

- Currency follows the poe.ninja price from then on, so you only check a stack again when it changed. Gear keeps the price from its check.
- It adds what you have on sale and says how the total moved over the last days.
- It names what you hold that sells for more once put together, and how much more, and marks what your next steps need, so you keep it.
- An app can't read a whole tab at once: GGG has no such access for this game, and one press may read one item.

## Profit per hour

Farm > **Profit per hour**. Press **Start**, and every item you check counts as loot until you pause. Loot, minutes and maps can also be typed in, for a session you didn't time.

- Set what a map costs you: the waystone, and up to three tablets with their uses. Check one in the game and press **I use this** to fill it in.
- Maps count by themselves when "read client log" is on. Net profit is loot less maps, tablets and anything else you paid.
- Loot counts at asking prices. Gold and what you don't check are not in it.

## Session recap

Press **Finish and recap** when you stop farming (Farm > Profit per hour). You get a card with your profit, profit per hour, maps, best three drops and XP.

- **Save it** as a picture, or copy it as a picture or as text. It names your class and league, never your character.
- **XP** shows level-ups by itself. Type your XP bar at the start and at the end, and it shows parts of a level too.
- **Deaths** count when the app reads the game's log and knows your character's name.
- Your last 30 sessions stay in the list, so you can open an earlier one.

## Ritual: which favour to take

The Favours window shows pictures without names, so hold the cursor on one and press **Ctrl + 0**. The app reads the tooltip's name and the Tribute under the picture, and puts it on a board, best value for the Tribute first.

- Farm > Bosses and Ritual > **Ritual** has the whole board. Type your Tribute and it says what to take, what to defer and what to skip.
- **Add what I check** puts what you price check there too, for uniques and gear.
- Without a number it goes by what that omen usually costs, from a guide dated 27 December 2026.
- It was tested on drawn pictures, not on a real Favours window. If it misreads, type the number, and send me a screenshot.

## Buyers: whispers over the game

Turn on "read client log" (Market > Sell > **Buyers** has the button). When someone whispers you from the trade site, a small window shows who, what, the price and the stash tab, column and row.

- **Hold Ctrl and click** Invite, Trade, "ty", "one sec", Kick or Hideout. Without Ctrl your clicks go to the game, so it can't get in the way of a fight.
- Or give each one a key under Settings, Hotkeys. They have none until you choose.
- **One press sends one line** to the game's chat. Nothing is sent by itself, and the app can't type anything but those commands, the one that reloads your loot filter, and a whisper to that player. If you are typing in the chat, finish first: Enter sends what is there.
- When the item is under Selling and the offer is lower than your price, it says so. **Sold** marks it as sold.
- Whispers go after ten minutes. Items in merchant tabs are bought without a whisper, so they don't show up.

## Repricing what you sell

Check one of your own listings. If the copied text holds its price tag, you get "Lower to", "Raise to" or "Leave the price", and how many sellers are cheaper.

- Your own listing is left out of the comparison. Fill in your account name in Settings to be exact. Without it, one listing at your exact price is taken to be yours.
- Looking at other people's items? Untick **Items with a price tag are mine** in the price window, and you get Buy, Flip or Pass instead.
- Prices are remembered per item, so a later check says how far the price moved since.

## What you have on sale

Every listing of yours that you check is kept under **Market > Sell > Selling**, and in the price window, with its full name, main mods, price and how long it has been up. The ones to act on come first:

- "Lower to" or "Raise to" is what the last check found, and counts for a day.
- After a day it asks you to check the price again. After 3 days unsold it suggests 15% less, which is a rule of thumb.
- **Find one quickly:** press a type such as Belts or Helmets, search by words in the name or mods, or pick a mod and the least it must have. Tick several and press **Sold** once. **Undo** brings them back.
- **Let the app find what sold:** in the game open Sales History, the button at the top right of your merchant's window, keep the cursor off the list and press **Ctrl + 0**, once for each page. Your rares in it are marked as sold. What has namesakes, such as uniques, waits under **Probably sold** for your yes.
- Or open your [sales history on the trade site](https://www.pathofexile.com/trade2/history), copy the whole page and paste it under Selling. The app never asks for your sign-in there.
- A sale from a merchant tab isn't known to show up in the game's log, so nothing is marked until you do one of these. Pressing **Sold** yourself works as before and moves it to **Market > Sell > Sold**.
- **Add a listing** and **Add a sale** take what you type: name, type, price and day. **Edit** puts any of them right, and something removed by mistake comes back with **Undo**.
- Just priced something you checked? Press **Listed** beside it under Market > Sell > Checked if you used the suggested price, or check it once more in the game.

**Market > Sell > Sold** keeps your last 3,000 sales. Search them by name or mod, pick a type and a time, and sort by day or price; the total and the average follow. **Copy these as a table** pastes into a spreadsheet. Ctrl + K finds a sold item too. These are your own sales: the game shows nobody what other players sold.

### Prices that learn from your sales

The app aims at a price that sells within about a day. What you sell shows how close that was, and the next prices are corrected with it.

- It starts after three listings. Sold in an hour means the price was too low. Unsold for days means too high, so checking your listings now and then helps as much as pressing **Sold**.
- Each kind of item learns for itself: weapons, armour, jewellery, jewels, waystones and tablets. A kind you sold little of leans a bit on the others.
- One sale proves little, so it starts small, and it stays between 40% less and 50% more. It never asks more than something better is up for.
- Market > Sell > Selling shows what it learned, and Sold what the app said beside what you got. Took less for something? Press **Edit**. A gift or a favour? Press **Don't learn from it**. A sale you add by hand counts in the totals but teaches nothing, because the app can't know how long the item was up.
- The item sheet says when your sales moved a price, and why. Untick **Correct my prices with it** to go without.
- It all stays on your PC, in `sales.json`, and starts fresh with each league.

## Your character

**With poe.ninja:** sign in once at [poe.ninja/account](https://poe.ninja/account) so it knows your characters, then paste the link of your character's page into the Character tab and press **Open my page**. Copy the Path of Building code there and come back to Gloamscale: it takes the code from the clipboard and reads in your gear, gems, passives and resistances. After that **Update from poe.ninja** opens the page again. The app doesn't fetch your character by itself, because poe.ninja's [rules](https://poe.ninja/docs/api) don't allow apps to. What you copy is as old as poe.ninja's copy, so after new gear refresh your character there first, or press **Ctrl + 9** on the new piece in the game.

**With Path of Building:** Shift + Space, then **Character**. This uses [Path of Building for PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), which signs in to your account on GGG's own site:

1. In Path of Building open Import/Export Build and import your character: passive tree, then items and skills.
2. Press Generate, then Copy, and paste the code into the Character tab. Do it again after you change gear.

You get your resistances, every roll with its tier, your skills, and a ranked list of what to fix first. **Find one** searches the trade site for that piece within your budget (20 exalted until you change it under Character, Priorities). Without Path of Building, hold the cursor on each piece you wear in the game and press **Ctrl + 9**.

**How far you came.** Each time you read your character in, the numbers are kept, and the Character page says what changed since the time before, such as lightning 2% to 45% and level 84 to 86. Click it for every reading. Each character has its own list.

## Your passive tree beside a build

Shift + Space, then Tree.

- **Load SiahZ's build** opens their Path of Building code from 22 December 2026 (pobb.in/1Ud7KhI4otbi).
  Any other code or share link works too: paste it and press Follow this build.
- **Your own tree** comes along when you import your character in the Character tab. You can also paste
  a code and press This is my tree, or click points on the map to mark them as yours.
- **Take next** lists what to take, most damage and survival per point first, damage alone, or by your priorities, always joined to your tree. Click a row to see the
  way on the map, numbered. Press Took it once you have the points.
- **Set I and Set II** show what counts with each weapon set. Ascendancy points have their own list.
- **Most damage near you** shows the points within five of your tree that add the most damage for what they cost.
- **Resistance near you** shows the cheapest cold and chaos resistance around your tree.
- **Points to move** tries your own points on your whole build: which do little where they are, and which within five points would do more in their place. It never costs you noticeable damage or survival, an attribute you need or another strong skill of yours, and it leaves alone every point whose effect the numbers don't fully cover.
- **Not in the build** lists points to refund, in an order that cuts nothing off.
- The price window shows the next points as well.

Damage is worked out for your whole build, see **Your damage** below, and needs a character read in with 1.58 or later. Values come from your Priorities and are a rule of thumb. A mod marked "no use" does nothing for the skills you have. Your character
does not update by itself: import again, or use Took it.

## Your damage

**Character > Upgrades > Your damage** works out what each of your skills does, with the rules of Path of Building: tree, gems, supports, jewels, gear, damage over time and minions. Path of Building's own code does it, inside the app and without the internet.

- It needs a character read in with 1.58 or later. After an older version, read yours in once more. Until then the app uses the simpler estimate below.
- Pick the enemy it counts against, and how many minions you have. **Go by this one** picks the skill that all advice goes by.
- **How you hold up:** your life and energy shield, the resistances under the cap, Spirit your buffs lack and the kind of hit that would kill you soonest.
- **What one more good mod adds** tries a good roll of each mod that fits how you play, best first.
- The item sheet, best buys, bargains, gear plan and Gear what-if use the same numbers. A piece is counted at the quality yours has. Pieces you save with "I wear this" count from then on.
- Some skills show damage "a use", because you don't repeat them.
- Buffs, charges and enemy states count as they are set in the build you read in. So trust the comparison between two pieces more than the total.
- The first answer takes a few seconds. It uses about 300 MB of memory while it works and closes itself after five minutes.

## How much more damage is that weapon?

This is the estimate for when your whole build isn't known, and it shows where a weapon's damage comes from. Price check a weapon and it shows how your damage changes if it takes the place of the one you wear, both hands counted. It counts physical, elemental and chaos damage, attack speed, crit chance, crit damage and skill levels, at 20% quality. The rules follow Path of Building. **How the damage is worked out** on the browser page shows every step.

- Save your weapons first: import your character, or press "I wear this". Weapons other than daggers saved before 1.24 need that once more.
- After a character import it uses your own crit chance and crit damage. Without one it only knows the weapon's.
- It is an estimate. +Melee levels, and what your tree and gems do for physical or elemental damage, are not in it.

## Is it worth crafting on?

Price check a white, magic or rare piece. It plays out every way forward thousands of times with today's orb prices and shows the one that gains most: orbs in all three grades, essences, omens, bones from the Abyss and forgemarks.

- You get the steps in order with the omen for each, the average and highest cost, the chance, the mods to hope for and when to stop.
- **Every step says what to do next.** How often it lands, and what to do when it misses: go on, go on only from a certain fit, start over, or stop. After the last miss it looks for the best way on from there and gives that way's odds and cost.
- **Omens and bones (desecration) show their odds** even when a plain orb is the better buy, under "Other ways, and why not". When the pick uses an omen, it says how often it would work without it. Special mods that only bones bring are not in the odds.
- **Why these steps, and how to do them** says what each orb and omen does and why it is the one to use.
- It never plans past your upgrade budget (Priorities). What has no poe.ninja price is left out, since its cost is unknown.
- The game doesn't publish how often each mod comes up. Every mod that can land counts the same here, so the chances are rough.

**From a bare base:** Character, then **Craft a piece**. Pick a slot, base and item level. It shows the cheapest way to something better than you wear, and what that costs until one works, with the failed tries counted. **Find one** looks up what a finished piece that good costs, and it tells you to craft or to buy. It covers weapons, offhands, armour, rings, amulets and belts.

## Which Remnant reward to take

Press **Ctrl + 0** at a Remnant in an Expedition. It takes one picture of the game, reads the rewards in it and puts prices beside them. The picture never leaves your PC and is not saved. Nothing on the floor is priced: your loot filter marks what sells while you run.

- Click the Remnant, open its list of Runeshape Combinations, then press Ctrl + 0. Each reward shows its price for the whole stack.
- **Pays most** marks the one that brings in the most money. **Best for your build** marks the rune that helps your character most, by the resistance you lack most and your priorities. If it adds "cheaper to buy", take the money and buy that rune.
- Prices are what half of all sales on the game's Currency Exchange went for, over the last 4 to 12 hours, whatever they were paid with. If those sales don't load, it uses poe.ninja's prices and says so. A price you set yourself always wins.
- **Rarely sells** means less than one an hour is sold. The price is a guess then, and it is never marked as the best.
- Monsters get the effects of the runes you use. A red note warns when a rune is dangerous for your resistances, and a safer reward is marked if one is worth at least a quarter as much. Keep your resistances up to date under Character, Priorities.
- The rune in the gold frame also works on the Remnants after it. The note says what it passes on.
- Random uniques, skills and uncut gems without a level have no price. A rune it can't make out gets no warning, so have a look yourself.

It reads English names only. Notes on the runes follow a guide from [ConquestCapped](https://conquestcapped.com/guides/path-of-exile-2/expedition-remnants-runes/), 12 December 2026.

## Loot filter

Shift + Space, then Loot, then **Save filter to the game**. It writes one file, Gloamscale.filter, into
Documents\My Games\Path of Exile 2. No other filter is touched.

Switch it on once in the game: Options, Game, Item Filter. Press the reload button beside the list, pick
Gloamscale and save. After a later save the reload button is enough.

- The filter fits the character you play: weapons and armour for its class, and stricter as it levels.
- **Write it again by itself** is on once you have saved it: when you switch character, gain 5 levels, set a price of your own, or a drop clearly changes step (once an hour at most). A small message in the game says what changed.
- **Ctrl + 8 reloads it in the game.** One press types the game's own chat command, /reloaditemfilter. Nothing reloads by itself. The command comes from poe2db's list and was not tried in the real game yet; Options, Game always works. Change the key in Settings, Hotkeys.
- **Your own prices** win over the looked-up ones until you clear them. Press **Set my price** on the item sheet, or type a name under **Your own prices** in the Loot tab. A price on a white base counts for every white one of it. A price on a rare counts for that one item and not in the filter, because a filter can't see mods.
- **Only light up what can be worth 10 exalted or more** is on from the start, for maps (area level 65 and up). Change the number, or set 0 to switch it off and leave gear and junk to NeverSink's filter.
- Color, size and sound go up with the price: your number, then about a tenth of a divine, a third, 1 divine and 5 divine.
- Useful orbs, runes and other stackables under your number stay in small text, without sound or beam. A stack worth it as a whole lights up. Scrolls of Wisdom, shards and things that sell for under a tenth of an exalted are hidden, the last ones only in stacks under five.
- Tablets always show. Waystones more than one tier under the highest you set in Farm are hidden.
- Uniques always show. One lights up when the dearest on its base reaches your number, one step lower if it can be a cheaper one too. The others are small and silent.
- Unidentified gear has no price. It shows by the game's hidden tier: 4 or 5 of 5 on the best bases, 5 on others you can wear. This is a rule of thumb, not a price.
- White Heavy and Utility Belts always light up with a sound, in the campaign too. They count as 20 exalted until you price check one; that price then sets their step for three days, and a low one never hides them.
- The labels are like parchment, and the lighter and hotter the label, the more it is worth: purple or red ink on parchment, then amber, brown and nearly black. A green edge marks rares your build can wear and rings with a resistance you lack. A blue edge means only identifying can tell. Gems are teal, cheap uniques faded.
- **Strict: only my class and what sells** is on from the start. It hides weapons you and your build don't hold and pieces with armour, unless NeverSink's filter plays a sound for them, which it does for bases and rolls that can sell. Untick it to see everything again, then save.
- Everything else, and the campaign, follows NeverSink's filter. You choose how much that hides.
- Drops that neither knows stay visible.
- Prices move fast. The tab says when drops changed value since your last save.

A filter can't see what an unidentified item rolled, or which unique is on a base.

## Where to farm and which tablets

Shift + Space, then **Farm**. Set your highest waystone tier and check your resistances and budget.

- **Where to farm** splits farms into what you can do now and what to work toward, with cost, danger, tablets and steps. Every farm links its sources and shows how old they are.
- **Tablets** says what each type is for. Click one for the lines worth having. "Search my stash" builds the search text for the game's search box.
- **Profit per hour** counts maps and loot from the game's log file, once you turn on "read client log" in Settings.
- Price check a waystone to see if it is safe for your resistances. Tier 15 and up also get a live price, compared on item rarity, pack size, rare monsters and drop chance. Tablets get one when a line is worth something.
- On the Item page, press **Never run it** beside a waystone mod and every waystone with it says to skip it, on the tag too. **No bother** is for a mod the app warns about and your build doesn't mind.

The farm list was read from 1.0 guides on 29 December 2026 and does not update itself. The app warns you once it is over three weeks old. Income figures are what other players reported.

## Endgame paths: what to focus on, and why

Shift + Space, then **Farm > Endgame paths** for what to focus on: the next step in the Fortress, one league path, which atlas master to have active and why. Tick the steps you have done. The order goes by your resistances and waystone tier and is a rule of thumb; "Make this my focus" on any path overrules it.

- Doryani, Hilda and Jado can be switched for free before every map. Atlas points can't be taken back. The page marks which is which.
- The guides were read on 31 December 2026 and are linked with their dates. The app warns you once they are over three weeks old.

## Atlas tree: which point next

Shift + Space, then **Farm > Atlas tree**. Pick the farm you run and it lists the next points for that farm's own tree and for the main tree, with the option to choose where a point has one.

- Mark what you already have: click it on the map, and the way there is marked too. After that, tick each point as you take it. **Undo** takes back a wrong click.
- The game gives no atlas points back, so read a point before you spend it. Options inside a point can be switched any time.
- A few points open only after a certain boss or event. Press **Still locked for me** and the plan goes round them.
- The tree comes from the game's own data, version 1.0.1.2.2. The order follows guides dated 22 to 29 December 2026, linked with their dates at the bottom. Points no guide ranks come nearest first, which is a rule of thumb. The app warns you once the guides are over three weeks old.

## Boss cheat sheets

Shift + Space, then **Farm > Bosses and Ritual**. Click one of 16 endgame bosses for its deadly attacks, their damage types and what to do. If a resistance the boss uses is low on your character, the sheet says so first.

- **What one try costs**, from today's currency exchange prices, with each part of the way in. Where the parts cost less than the whole they make, it says so. While your resistances are short, it says to sell what you find of it instead.
- An attack is listed only when two guides describe it, at least one of them updated since 1.0. Every sheet links its guides with their dates.
- Where no guide states an attack's damage type, none is shown. Attacks only one guide mentions are left out, and so are campaign bosses.
- The guides were read on 29 December 2026. The app warns you once that is over three weeks ago.

## List it, Keep or Skip

Price check an item and press Search. The card gives the call and, when it is worth selling, a price to list at, a quick-sale price and how sure it is.

- **Only the past 24 hours count.** Older listings never set a price, not even when there is nothing else.
- **When nothing like yours is up,** and only then, the same press looks wider: up to three more searches, for ones with about 60% of what yours has, then for older ones of the past week, which are shown but not priced by. The sheet puts yours beside the nearest, number by number, with what the weaker and the better ones ask. Such a price is marked as rough.
- **Price is wrong** on the sheet keeps the item, the price, the listings used and what you say it sells for. **Show and copy** puts all of them in one text, without the sellers. Nothing is sent by itself.
- It searches for the mods buyers pay for, up to six, close copies first. With too few it searches again for looser matches, four searches at most.
- Each listing is marked for how much of that it shares with yours, shown as **Like yours**. Close copies count most in the average, and one with more on it than yours is counted down.
- It never asks more than a better one that is up for less. Dreamers far over the rest are left out, and so is bait: a cheap one that can't be bought on the spot.
- One that has been up for most of a day counts for a bit less than it asks, since the fair ones are gone by then.
- For weapons and armour the damage and defences count as on the item, not a second time through the mods behind them.
- **List it**: it sells for your minimum or more, or it has good mods and too few like it to compare. **Keep**: it beats what you wear, or a few orbs could make it. **Skip**: buyers don't look for its mods, or similar ones go for under your minimum. Change that minimum under Character, Priorities. Items other people sell get Buy, Flip or Pass. Flip needs at least three sellers of something close to it, and a profit even at the quick-sale price.
- With few or uneven listings it says so. Start at that price and drop it by a tenth each day it sits.
- Prices step up from exalted to chaos to divine at the live poe.ninja rates. The list price is always a whole number of the biggest currency that lands within 5% of the price. From five coins up it rounds.
- These are asking prices. Nobody outside GGG can see what items really sold for.

## Not gear: what the Item page says about everything else

Check anything with Ctrl + = and the Item page says what it is for you, not only what it is worth.

- **Currency, bones, omens and runes:** "Hold" or "Sell first", with the reason, or nothing when it can't tell. When your next steps need it, it says to keep it, how many and what for, and the stash count marks it too.
- **Runes, soul cores and idols:** what each does in the pieces you wear, against the rune it would replace.
- **Liquid Emotions:** the best points for your amulet that use one, with the other two emotions and what all three cost.
- **Jewels:** what one does for you next to your weakest jewel. With room for more, which orb adds the next mod, and with one press how many of the rolls it can get help your build.
- **Skill and support gems:** what the gem does and which uncut gem it is cut from, with the price. A support is tried on your three strongest skills. An uncut gem says whether your level can use it and which of your skills it would lift.
- **Flasks and charms:** a flask is held against the best one your level can use, a charm against your resistances.
- **Boss keys:** which boss it lets you in to, what else that takes, what one try costs, and to sell it while your resistances are too low for the fight.
- **Djinn Barya and Inscribed Ultimatum:** where it leads, how long it is, how many ascendancy points it can give, and which Fate it can end with and what that sells for.
- **Olroth's Saga and Expedition Logbooks:** what they are for.
- **Relics:** to look it up yourself, since the app knows none of a relic's mods, and to go for Honour resistance if you keep one.
- **Unidentified uniques:** everything it can turn out to be, with the prices, the dearest first.
- **Parts that sell for more put together,** such as a Shattered Triskelion: to do that first, and how much more it brings.
- **Prospero's Coins:** what a coin does for you, and whether it beats the coins you wear.

## Nothing shows for an item?

The app says why: a message appears in the game, and the start window (click the tray icon) shows the last step that worked. Then open **Check-up**.

## Check-up: does every part work on your PC?

**Check-up** in the start window or on the browser page tests each part with the game open: the window, hotkeys, price check, screen reading, whisper popup, prices, the game's log and the loot filter. Lines turn green as you try them, and a red one says what to do. Where only you can see it, it asks yes or no.

**Write a report** puts the results and the app's own log in one text. You see all of it first, and nothing is sent: you copy it and paste it where you want. Character and account names, whispers, folder names and full links are taken out. If the page doesn't open, **Report** in the start window does the same.

## Good to know

- Verdicts without listings are a guess from the mods. Press Search for real prices. Prices shift fast, so check the live trade site before you buy.
- Stat weights are a starting guess: for the dual-dagger Eclipse Shadow Assassin, and from the skills you use for other characters. Change them under Character, Priorities.
- Flips are hourly averages from GGG's public exchange feed, up to two hours old. Look at the open orders before you place yours.
- It sends two things to the game, each on a press of yours: the copy of an item, and one line of chat, to a buyer or to reload the loot filter. The original's stash scrolling and automatic search typing are removed.
- Pages you follow and build codes are fetched only from those sites, and nothing about you is sent but the link itself.
- Currency prices come from poe.ninja through the relay run by the author of Exiled Exchange 2.
- Settings are in `%APPDATA%\gloamscale-v1`.

## After a patch

Character > Build > **After a patch** compares every gem and passive in the game's data before and after the last patch, and lists the ones you or the build you follow use, with the old and the new numbers. Hotfixes count toward their patch. The browser page looks for a new version by itself every few hours, and Home tells you when something of yours changed.

- Uniques, farms and orbs aren't in that data. Paste the official patch notes and it keeps only the lines that name what you use, wear, farm or save for.
- Below that: what to do after the patch, and which of the app's own data is from before it.
- Gems are compared at level 20. Bug fixes and changes without a number or text don't show.

## Backup

Check-up > **Backup**, on the browser page. **Save a backup** puts your characters, builds, goals, prices, listings, sales, stash, crafts, deaths and settings in one file in your downloads. **Restore from a file** shows what is in it before anything changes, and **Undo** takes a restore back until you leave the page. Folders of this PC stay as they are. The file can hold your account name, so keep it to yourself.

## Credits and licence

MIT. Exiled Exchange 2 by Kvan7, a fork of Awakened PoE Trade, Copyright (c) 2020 Alexander Drozdov. See LICENSE. Mod tiers, item names, the atlas tree and what a patch changed from RePoE. Passive tree, crafting mods, bases, uniques and the damage engine from Path of Building (PoE2), Copyright (c) 2016 David Gowor; its licence and that of Lua, which it runs on, are in the `pob` folder. Base loot filter by NeverSink, Copyright (c) 2026 NeverSink. Finding the Remnant list on screen is adapted from Scalpel Expedition, Copyright (c) 2026 portlek. Rune shapes and how to compare them come from poe2pricer, Copyright (c) 2026 saxe78. Test pictures of the list from Scalpel Expedition and poe2-remnant-appraiser. All MIT. Text is read by Tesseract, Apache licence 2.0, in the `ocr` folder. What each part of a trade search costs was measured by ExileWorth, Copyright (c) 2026 ExileWorth contributors, MIT. The pairing square is drawn by qrcode-generator, Copyright (c) 2009 Kazuhiko Arase, MIT.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Build from source

`npm ci` in `renderer` and `main` (npm 11), `npm run build` in both, `npx vitest run` in `renderer` for the tests, then `./assemble.sh out` collects the app folder that Electron 40 runs.
