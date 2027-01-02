-- Gloamscale's side of Path of Building: open a build, say what each skill does,
-- and say what other gear would change. In and out go as JSON.
local dkjson = require("dkjson")
local calcs = build.calcsTab.calcs
local SLOT = {
	["Set I main hand"] = "Weapon 1", ["Set I off hand"] = "Weapon 2",
	["Set II main hand"] = "Weapon 1 Swap", ["Set II off hand"] = "Weapon 2 Swap",
	["Set III main hand"] = "Weapon 1 Set 3", ["Set III off hand"] = "Weapon 2 Set 3",
	["Body armour"] = "Body Armour", ["Left ring"] = "Ring 1", ["Right ring"] = "Ring 2",
}
local CALL = "ancestral_call_spirit_strike_interval_ms"
local body
local function finite(n)
	return type(n) == "number" and n == n and n < 1e300 and n > -1e300 and n or 0
end

-- --------------------------------------------------------------- Darkness

-- Path of Building has nothing on Darkness yet. What adds to it on gear and on
-- passive points is read in prelude.lua.
data.skillStatMap["skill_buff_grants_skills_count_as_consuming_darkness_amount_+%"] = {
	modLib.createMod("Multiplier:DarknessCounts", "BASE", nil, "", 0, 0, { type = "GlobalEffect", effectType = "Buff" }),
}
data.skillStatMap["skill_count_as_consuming_darkness_amount_+%_final"] = {
	modLib.createMod("Multiplier:DarknessKept", "BASE", nil, "", 0, 0),
}

--- While Eclipse lasts, each attack counts as used from stealth, so it ambushes, and
--- as spending all the Darkness you can have, for 2% more damage a point. One that
--- something else sets off isn't used, and some never leave stealth. You aren't in
--- stealth yourself, so this says nothing on how fast you walk.
local shades
local function eclipse(config)
	local list = config.modList
	local function add(...) list:NewMod(...) end
	local stealth = { type = "Condition", var = "InStealth" }
	add("Condition:InStealth", "FLAG", true, "Eclipse",
		{ type = "SkillType", skillType = SkillType.Attack },
		{ type = "SkillType", skillType = SkillType.Triggered, neg = true },
		{ type = "SkillType", skillType = SkillType.DoesNotBreakStealth, neg = true })
	-- the dash of Shadow Assault's Shades is part of the strike that you ambush with
	add("Condition:InStealth", "FLAG", true, "Eclipse", { type = "SkillName", skillName = "Shade Dash" })
	add("Multiplier:Darkness", "BASE", 30, "Base")
	add("Multiplier:DarknessSpent", "BASE", 30, "Eclipse")
	add("Multiplier:DarknessCounts", "BASE", 100, "Base")
	add("Multiplier:DarknessKept", "BASE", 100, "Base")
	add("Damage", "MORE", 0.0002, "Darkness", stealth, { type = "Multiplier", var = "Darkness" },
		{ type = "Multiplier", var = "DarknessCounts" }, { type = "Multiplier", var = "DarknessKept" })
	-- your Shades don't run out then, and each that stands by the enemy repeats your
	-- melee attacks for half the damage: all you can have, or as many as you said
	add("Multiplier:Shades", "BASE", 3, "Base")
	add("DPS", "MORE", 50, "Shades", stealth, { type = "SkillType", skillType = SkillType.Melee },
		{ type = "SkillName", skillNameList = { "Shadow Assault", "Shade Dash" }, neg = true },
		{ type = "Multiplier", var = "Shades", limit = shades })
end
--- Is Eclipse on? Sees to what hangs on it when that has changed.
local function ambush()
	local gems, on, hides = {}, false, false
	for _, g in ipairs(build.skillsTab.socketGroupList) do
		for _, gem in ipairs(g.gemList or {}) do
			if gem.gemData then
				gems[#gems + 1] = gem
				on = on or g.enabled and gem.enabled and gem.gemData.name == "Eclipse"
				hides = hides or g.enabled and gem.enabled and gem.gemData.grantedEffect.skillTypes ~= nil
					and gem.gemData.grantedEffect.skillTypes[SkillType.GrantsStealth] or false
			end
		end
	end
	-- a skill that does something else then, such as Blade of Night, does that
	for _, gem in ipairs(gems) do
		local id = gem.gemData.grantedEffect.id
		for i, set in ipairs(gem.gemData.grantedEffect.statSets or {}) do
			if set.label == "Ambushing" then
				gem.statSet = gem.statSet or {}
				if on and (gem.statSet[id] or 1) == 1 then gem.statSet[id], gem.ambushes = i, true
				elseif not on and gem.ambushes then gem.statSet[id], gem.ambushes = 1, nil end
			end
		end
	end
	local config = build.configTab
	if not config.ambush then
		config.ambush = { on = false, hides = false }
		local was = config.BuildModList
		config.BuildModList = function(self)
			was(self)
			if self.ambush.on then eclipse(self) end
			-- going into stealth puts all around you on High Alert for 8 seconds
			if self.ambush.hides then self.modList:NewMod("Condition:HighAlert", "FLAG", true, "Stealth") end
		end
	end
	if config.ambush.on ~= on or config.ambush.hides ~= hides then
		config.ambush.on, config.ambush.hides = on, hides
		config:BuildModList()
	end
	return on
end

-- ---------------------------------------------------------------- one skill

--- What only your Shades have, such as "increased damage with Shades", goes for the
--- part of the damage they do: with it on everything that part is known.
local function echoes(env, over)
	local s, o = env.player.mainSkill, env.player.output
	if not build.configTab.ambush.on or not s.skillTypes[SkillType.Melee] then return end
	local more = s.skillModList:Sum("INC", s.skillCfg, "ShadeDamage")
	if s.activeEffect.grantedEffect.id:match("^ShadowAssault") then return end
	if more == 0 or not s.skillModList:Flag(s.skillCfg, "Condition:InStealth") then return end
	local n = math.min(s.skillModList:Sum("BASE", s.skillCfg, "Multiplier:Shades"), shades or 99)
	local list = build.configTab.modList
	list:NewMod("Damage", "INC", more, "Shades")
	local ok, with = pcall(function()
		local env = calcs.initEnv(build, "CALCULATOR", over)
		env.triggerSourceCache = {}
		calcs.perform(env, true)
		return env.player.output
	end)
	list[#list] = nil
	if not ok then return end
	local part = n * 0.5 / (1 + n * 0.5)
	for _, key in ipairs{ "CombinedDPS", "AverageDamage" } do
		if o[key] and with[key] then o[key] = o[key] + (with[key] - o[key]) * part end
	end
end
--- Ancestral Call boosts one strike every few seconds, and Path of Building lets
--- what hangs on a boost count for every strike. This counts it for its share.
local function seldom(env, over)
	local o = env.player.output
	local part = o.AncestralCallUptimeRatio
	if not part or part >= 100 then return end
	local kept = {}
	for _, gem in ipairs(env.player.mainSkill.effectList) do
		for _, set in ipairs(gem.grantedEffect.support and gem.grantedEffect.statSets or {}) do
			local map = set.statMap[CALL]
			if map and #map > 1 then
				kept[#kept + 1] = { map, map[2] }
				map[2] = nil
			end
		end
	end
	if #kept == 0 then return end
	local ok, plain = pcall(function()
		local env = calcs.initEnv(build, "CALCULATOR", over)
		env.triggerSourceCache = {}
		calcs.perform(env, true)
		return env.player.output
	end)
	for _, k in ipairs(kept) do k[1][2] = k[2] end
	if not ok then return end
	for _, key in ipairs{ "CombinedDPS", "AverageDamage" } do
		if o[key] and plain[key] then o[key] = plain[key] + (o[key] - plain[key]) * part / 100 end
	end
end
--- Shadow Assault goes straight to its Final Strike when it ambushes. That one hits with
--- both weapons and makes a Shade that dashes at the enemy, and every other Shade you have
--- repeats the dash, at its full damage: "ignores the inherent damage penalty" is among
--- its stats, and with both weapons too. A Shade can't dash again before its last dash is over.
local function final(env, over, group)
	local s, o = env.player.mainSkill, env.player.output
	if s.activeEffect.grantedEffect.id ~= "ShadowAssaultPlayer" or not build.configTab.ambush.on then return end
	local g = build.skillsTab.socketGroupList[group]
	local at, dash = 0, nil
	for _, x in ipairs(env.player.activeSkillList) do
		if x.socketGroup == g then
			at = at + 1
			if x.activeEffect.grantedEffect.id == "ShadowAssaultShadeStabPlayer"
				and x.activeEffect.srcInstance == s.activeEffect.srcInstance then dash = at end
		end
	end
	if not dash then return end
	local n = math.max(1, math.min(s.skillModList:Sum("BASE", s.skillCfg, "Multiplier:Shades"), shades or 99))
	local list, was = build.configTab.modList, g.mainActiveSkill
	list:NewMod("Damage", "INC", s.skillModList:Sum("INC", s.skillCfg, "ShadeDamage"), "Shades")
	g.mainActiveSkill = dash
	local ok, with = pcall(function()
		local env = calcs.initEnv(build, "CALCULATOR", over)
		env.triggerSourceCache = {}
		calcs.perform(env, true)
		seldom(env, over)
		return env.player.output
	end)
	g.mainActiveSkill = was
	list[#list] = nil
	if not ok then return end
	local both = finite((o.MainHand or {}).AverageDamage) > 0 and finite((o.OffHand or {}).AverageDamage) > 0
	local hands = both and 2 or 1
	local speed = finite(o.Speed)
	local often = speed > 0 and math.min(1, finite(with.Speed) / speed) or 0
	for key, per in pairs{ CombinedDPS = speed, TotalDPS = speed, AverageDamage = 1 } do
		if o[key] then o[key] = (o[key] + finite(with.AverageDamage) * n * often * per) * hands end
	end
end
--- Everything a skill does a second: hits, ailments, damage over time, its minions.
--- `set`: with those weapons, instead of the ones it is used with; `with`: other passive points;
--- `hurt`: what it takes to kill you as well, which costs more time
local function work(group, active, set, with, hurt)
	ambush()
	local g = build.skillsTab.socketGroupList[group]
	local was = g.mainActiveSkill
	g.mainActiveSkill = active
	local ok, env = pcall(function()
		local over = { weaponSet = set or g.usingSkillSet, mainSocketGroup = group }
		for k, v in pairs(with or {}) do over[k] = v end
		local env = calcs.initEnv(build, "CALCULATOR", over)
		env.triggerSourceCache = {}
		calcs.perform(env, not hurt)
		seldom(env, over)
		echoes(env, over)
		final(env, over, group)
		return env
	end)
	g.mainActiveSkill = was
	if not ok then return nil, env end
	return env
end
local function own(o) return finite(o.CombinedDPS) end
local function both(env, minions)
	local o = env.player.output
	return own(o) + (o.Minion and own(o.Minion) * (minions or 1) or 0)
end

--- `skill`: as the build lists it, when it was opened
local function about(group, active, skill, set)
	local env = work(group, active, set)
	if not env then return nil end
	local o, s = env.player.output, env.player.mainSkill
	skill = skill or s
	local m = o.Minion
	local count = calcs.getActiveSkillCount(s)
	local from = m and own(m) > 0 and m or o
	local out = {
		name = skill.activeEffect.grantedEffect.name,
		gem = (skill.activeEffect.srcInstance or {}).nameSpec,
		group = group, active = active,
		set = build.skillsTab.socketGroupList[group].usingSkillSet,
		own = own(o), minion = m and own(m) or 0,
		count = count, limit = m and finite(o.ActiveMinionLimit) or 0,
		hit = finite(from.AverageDamage), speed = finite(from.Speed),
		crit = finite(from.CritChance), bonus = (finite(from.CritMultiplier) - 1) * 100,
		chance = finite(from.HitChance),
		hits = finite(from.TotalDPS), cooldown = finite(from.Cooldown),
		-- one use of it, for skills you don't repeat: "own" is then what a use does
		once = ((m and own(m) > 0 and env.minion.mainSkill or s).skillData or {}).showAverage and true or nil,
		dots = {}, types = {}, supports = {},
	}
	for name, key in pairs{ bleeding = "BleedDPS", ignite = "IgniteDPS", poison = "PoisonDPS",
		["damage over time"] = "TotalDot", decay = "DecayDPS" } do
		if finite(from[key]) > 0 then out.dots[name] = from[key] end
	end
	for _, kind in ipairs{ "Physical", "Fire", "Cold", "Lightning", "Chaos" } do
		local key, n = kind .. "HitAverage", 0
		-- with two weapons each hand has its own
		for _, o in ipairs{ from, from.MainHand or {}, from.OffHand or {} } do n = n + finite(o[key]) end
		if n > 0 then out.types[kind] = n end
	end
	for _, gem in ipairs(build.skillsTab.socketGroupList[group].gemList) do
		if gem.enabled and gem.gemData and gem.gemData.grantedEffect.support then
			out.supports[#out.supports + 1] = gem.nameSpec
		end
	end
	setmetatable(out.supports, { __jsontype = "array" })
	setmetatable(out.dots, { __jsontype = "object" })
	setmetatable(out.types, { __jsontype = "object" })
	return out, s
end

-- -------------------------------------------------------------- kinds of mod

local function bare(line)
	return (line:gsub("%(%-?[%d%.]+%-%-?[%d%.]+%)", "#"):gsub("%d+%.?%d*", "#"):gsub("\n", " "):lower())
end
local kinds
--- The kinds a line on this item belongs to (life, attack, critical ...), by the game's own list
local function kindsOf(line, item)
	if not kinds then
		kinds = {}
		for _, list in ipairs{ "Item", "Jewel", "Desecrated", "Exclusive", "Corruption", "Prospero's Coin" } do
			for _, m in pairs(data.itemMods[list] or {}) do
				for _, l in ipairs(m) do
					l = bare(l)
					kinds[l] = kinds[l] or {}
					table.insert(kinds[l], m)
				end
			end
		end
	end
	local sure, shared
	for _, m in ipairs(kinds[bare(line)] or {}) do
		local fits = false
		for i, key in ipairs(m.weightKey or {}) do
			if (m.weightVal[i] or 0) > 0 and item.base.tags[key] then fits = true end
		end
		if fits then sure = sure or m.modTags end
		-- a line that several mods write is of the kinds they all have
		local both = {}
		for _, tag in ipairs(shared or m.modTags) do
			if not shared or isValueInArray(m.modTags, tag) then both[#both + 1] = tag end
		end
		shared = both
	end
	return sure or shared
end
--- Many build codes and copied items leave the kinds out. Bonuses "per equipped item with a
--- critical modifier" and the like then count for nothing, so they are added when read, and
--- left out again when written: the engine takes them there for lines it has yet to boost.
local Item = common.classes.Item
local parse, write = Item.ParseRaw, Item.BuildRaw
function Item:ParseRaw(...)
	parse(self, ...)
	if not self.base or not self.base.tags then return end
	for _, l in ipairs(self.explicitModLines or {}) do
		if #(l.modTags or {}) > 0 then return end
	end
	for _, l in ipairs(self.explicitModLines or {}) do
		local own = kindsOf(l.line, self)
		if own and #own > 0 then l.modTags, l.kindsByUs = own, true end
	end
	for i, l in ipairs(self.implicitModLines or {}) do
		local own = (self.base.implicitModTypes or {})[i]
		if own and #own > 0 and #(l.modTags or {}) == 0 then l.modTags, l.kindsByUs = own, true end
	end
end
function Item:BuildRaw(...)
	local kept = {}
	for _, list in ipairs{ self.implicitModLines or {}, self.explicitModLines or {} } do
		for _, l in ipairs(list) do
			if l.kindsByUs then kept[l], l.modTags = l.modTags, {} end
		end
	end
	local raw = write(self, ...)
	for l, own in pairs(kept) do l.modTags = own end
	return raw
end

-- -------------------------------------------------------------------- gear

--- The piece as it would be on you: at the quality yours has, since that is cheap
--- to add, and with your runes when you say you move them over
local function made(text, old, runes)
	text = text:gsub("\r", "")
	if runes and old and #(old.runeModLines or {}) > 0 then
		local lines = {}
		for _, l in ipairs(old.runeModLines) do
			if not l.line:match("^Bonded") then lines[#lines + 1] = l.line .. " (rune)" end
		end
		text = text:gsub("[^\n]+ %(rune%)\n", ""):gsub("Sockets: [^\n]*\n", "")
		text = text:gsub("(Item Level: %d+\n)", function(l)
			return "Sockets: " .. ("S "):rep(math.max(#(old.sockets or {}), 1)) .. "\n--------\n" .. l
				.. "--------\n" .. table.concat(lines, "\n") .. "\n"
		end, 1)
	end
	local item = new("Item"):Item(text)
	if not item.base then return nil end
	if old and (old.quality or 0) > (item.quality or 0) and not item.corrupted
		and (item.base.weapon or item.base.armour) then
		item.quality = math.min(20, old.quality)
	end
	item:BuildAndParseRaw()
	return item.base and item
end

--- Puts pieces on, and gives back what takes them off again; nil when one can't be read
local function wear(pieces)
	local tab, undo = build.itemsTab, {}
	local function back()
		for i = #undo, 1, -1 do undo[i]() end
	end
	for _, p in ipairs(pieces) do
		local slot = tab.slots[SLOT[p.slot] or p.slot]
		if not slot then back() return nil end
		local was = slot.selItemId
		local item
		if p.text and p.text ~= "" then
			local ok, new = pcall(made, p.text, tab.items[was], p.runes)
			if not ok or not new then back() return nil end
			item = new
			tab:AddItem(item, true)
		end
		slot:SetSelItemId(item and item.id or 0)
		undo[#undo + 1] = function()
			slot:SetSelItemId(was)
			if item then
				tab.items[item.id] = nil
				for i, id in ipairs(tab.itemOrderList) do
					if id == item.id then table.remove(tab.itemOrderList, i) break end
				end
			end
		end
	end
	return back
end

--- What you wear in a slot
local function worn(slot)
	local at = build.itemsTab.slots[SLOT[slot] or slot]
	return at and build.itemsTab.items[at.selItemId], at
end
local CATALYSTS = {}
for i, name in ipairs{ "Flesh", "Neural", "Carapace", "Uul-Netol's", "Xoph's", "Tul's", "Esh's",
	"Chayula's", "Reaver", "Sibilant", "Skittering", "Adaptive", "Necrotic" } do CATALYSTS[name] = i end
--- Your own piece on another base, with its mods, quality and runes: { slot, name }.
--- What is built into the base comes at the middle of its roll.
local function rebase(p)
	local tab = build.itemsTab
	local old, slot = worn(p.slot)
	if not old or old.rarity == "UNIQUE" or old.rarity == "RELIC" then return nil end
	local base = data.itemBases[p.name] or (data.itemBasesByName[p.name] or {})[1]
	if not base then return nil end
	local lines, left, n = {}, nil, 0
	local name, seen = (old.namePrefix or "") .. old.baseName .. (old.nameSuffix or ""), false
	for line in (old:BuildRaw() .. "\n"):gmatch("([^\n]*)\n") do
		if not seen and (line == old.baseName or line == name) then
			seen, line = true, p.name
		elseif line:match("^Implicits: ") then
			left, line = tonumber(line:match("%d+")), nil
			lines[#lines + 1] = "Implicits: 0"
			n = #lines
		elseif left and left > 0 then
			left = left - 1
			if not line:match("{enchant}") and not line:match("{rune}") then line = nil end
			if line then lines[n] = "Implicits: " .. (tonumber(lines[n]:match("%d+")) + 1) end
			if left == 0 and base.implicit then
				-- after the runes, where they are read first
				if line then lines[#lines + 1] = line line = nil end
			end
		elseif line:match("^LevelReq") or line:match("^Base Type Id") or line:match("^Unique ID")
			or line:match("^Armour: ") or line:match("^Evasion: ") or line:match("^Energy Shield: ") then
			line = nil
		end
		if line then lines[#lines + 1] = line end
	end
	if not seen or n == 0 then return nil end
	local at = n + tonumber(lines[n]:match("%d+"))
	for l in ((base.implicit or "") .. "\n"):gmatch("([^\n]+)\n") do
		at = at + 1
		table.insert(lines, at, "{range:0.5}" .. l)
		lines[n] = "Implicits: " .. (tonumber(lines[n]:match("%d+")) + 1)
	end
	local item = new("Item"):Item(table.concat(lines, "\n"))
	if not item.base or item.baseName ~= p.name then return nil end
	item:BuildAndParseRaw()
	tab:AddItem(item, true)
	slot:SetSelItemId(item.id)
	return function()
		slot:SetSelItemId(old.id)
		tab.items[item.id] = nil
		for i, id in ipairs(tab.itemOrderList) do
			if id == item.id then table.remove(tab.itemOrderList, i) break end
		end
	end
end
--- A ring or your amulet at 20% quality of one kind of catalyst: { slot, name }
local function catalyse(p)
	local tab = build.itemsTab
	local old, slot = worn(p.slot)
	if not old or old.corrupted or not CATALYSTS[p.name] then return nil end
	local item = new("Item"):Item(old:BuildRaw())
	for _, list in ipairs{ item.implicitModLines, item.explicitModLines } do
		for _, l in ipairs(list) do
			-- boosted already, and by how much each line was can't be told
			if l.kindsByUs and (old.catalystQuality or 0) > 0 then return nil end
			l.kindsByUs = nil
		end
	end
	item.catalyst = CATALYSTS[p.name]
	item.catalystQuality = math.max(20, old.catalystQuality or 0)
	item:BuildAndParseRaw()
	tab:AddItem(item, true)
	slot:SetSelItemId(item.id)
	return function()
		slot:SetSelItemId(old.id)
		tab.items[item.id] = nil
		for i, id in ipairs(tab.itemOrderList) do
			if id == item.id then table.remove(tab.itemOrderList, i) break end
		end
	end
end
--- Your amulet with another passive point instilled, by its name; "" for none
local function instil(name)
	local tab = build.itemsTab
	local old, slot = worn("Amulet")
	if not old or name ~= "" and not build.spec.tree.notableMap[name:lower()] then return nil end
	local item = new("Item"):Item(old:BuildRaw())
	for i = #item.enchantModLines, 1, -1 do
		if item.enchantModLines[i].line:match("^Allocates ") then table.remove(item.enchantModLines, i) end
	end
	if name ~= "" then
		table.insert(item.enchantModLines, { line = "Allocates " .. name, enchant = true, modTags = {} })
	end
	item:BuildAndParseRaw()
	tab:AddItem(item, true)
	slot:SetSelItemId(item.id)
	return function()
		slot:SetSelItemId(old.id)
		tab.items[item.id] = nil
		for i, id in ipairs(tab.itemOrderList) do
			if id == item.id then table.remove(tab.itemOrderList, i) break end
		end
	end
end
--- How a fight usually goes, as Path of Building's own ticks have it: one more of
--- them, or one less if it is ticked
local function state(var)
	local config = build.configTab
	local was = config.input[var]
	config.input[var] = not was or nil
	config:BuildModList()
	return function()
		config.input[var] = was
		config:BuildModList()
	end
end

--- The runes in its sockets, "None" where there is none; for an amulet the
--- passive points instilled in it
local function inside(slot)
	local item = worn(slot)
	local out = {}
	if slot == "Amulet" then
		for _, l in ipairs(item and item.enchantModLines or {}) do
			out[#out + 1] = l.line:match("^Allocates (.+)")
		end
		return out
	end
	for i = 1, item and item.itemSocketCount or 0 do out[i] = item.runes[i] or "None" end
	return out
end
--- A rune in an empty socket of what you wear: { slot, rune }, or in the place of
--- the one in socket `at`; "None" takes that one out. `more`: a socket is added first
local function rune(p)
	local tab = build.itemsTab
	local old, slot = worn(p.slot)
	if not old or p.rune ~= "None" and not data.itemMods.Runes[p.rune] then return nil end
	local item = new("Item"):Item(old:BuildRaw())
	if p.more then item.itemSocketCount = (item.itemSocketCount or 0) + 1 end
	local free = p.at
	for i = p.at and 0 or item.itemSocketCount or 0, 1, -1 do
		if not item.runes[i] or item.runes[i] == "None" then free = i end
	end
	if not free or free > (item.itemSocketCount or 0) then return nil end
	for i = 1, free do item.runes[i] = item.runes[i] or "None" end
	item.runes[free] = p.rune
	item:UpdateRunes()
	item:BuildAndParseRaw()
	tab:AddItem(item, true)
	slot:SetSelItemId(item.id)
	return function()
		slot:SetSelItemId(old.id)
		tab.items[item.id] = nil
		for i, id in ipairs(tab.itemOrderList) do
			if id == item.id then table.remove(tab.itemOrderList, i) break end
		end
	end
end

-- -------------------------------------------------------- gems and points

local function gemCalled(name)
	for id, gem in pairs(data.gems) do
		if gem.name == name and not gem.grantedEffect.legacy then return id, gem end
	end
end
--- One gem in, one out, or one at another level or quality: { group, off, on, level, quality }
local function socket(p, group)
	local g = build.skillsTab.socketGroupList[p.group or group]
	if not g then return nil end
	local goes = p.level or p.quality
	local was, list, found = g.gemList, {}, not (p.off or goes)
	for _, gem in ipairs(was) do
		if p.off and not found and gem.nameSpec == p.off then
			found = true
		elseif goes and not found and gem.nameSpec == p.on then
			local copy = copyTable(gem, true)
			copy.level, copy.quality = p.level or gem.level, p.quality or gem.quality
			copy.displayEffect, found = nil, true
			list[#list + 1] = copy
		else
			list[#list + 1] = gem
		end
	end
	if not found then return nil end
	if p.on and not goes then
		local id, gem = gemCalled(p.on)
		if not gem then return nil end
		list[#list + 1] = { level = 1, quality = 0, count = 1, enabled = true, enableGlobal1 = true,
			enableGlobal2 = true, gemId = id, nameSpec = gem.name, skillId = gem.grantedEffectId }
	end
	g.gemList = list
	build.skillsTab:ProcessSocketGroup(g)
	return function()
		g.gemList = was
		build.skillsTab:ProcessSocketGroup(g)
	end
end

--- Points taken or given back: { on = { { id, weapon set } }, off = { id } }
local function points(p)
	local with, undo = { addNodes = {}, removeNodes = {} }, {}
	for _, x in ipairs(p.on or {}) do
		local node = build.spec.nodes[x[1]]
		if not node then return nil end
		if not node.alloc then
			undo[#undo + 1] = { node, node.allocMode }
			node.allocMode = x[2]
			with.addNodes[node] = true
		end
	end
	for _, id in ipairs(p.off or {}) do
		local node = build.spec.nodes[id]
		if not node then return nil end
		with.removeNodes[node] = true
	end
	return function() for _, u in ipairs(undo) do u[1].allocMode = u[2] end end, with
end
--- Your tree as you keep it in the app, when it moved on since the build was read in
local function grow(list, class)
	local spec, want = build.spec, {}
	-- the tree in the app can be for another class
	if (spec.tree.classIntegerIdMap[class] or class) ~= spec.curClassId then return end
	for _, x in ipairs(list) do want[x[1]] = x[2] end
	for id, node in pairs(spec.nodes) do
		local plain = node.type ~= "ClassStart" and node.type ~= "AscendClassStart" and not node.isFreeAllocate
		if want[id] and plain then
			node.alloc, node.allocMode = true, want[id]
			spec.allocNodes[id] = node
		elseif plain and node.alloc and spec.allocNodes[id] then
			node.alloc = false
			spec.allocNodes[id] = nil
		end
	end
end

--- Several changes on top of each other: { { "wear", piece }, { "rune", swap }, ... }
local CHANGE = { wear = function(p) return wear({ p }) end, rune = rune, catalyse = catalyse,
	instil = instil, socket = socket }
local function together(list, group)
	local undo = {}
	local function back()
		for i = #undo, 1, -1 do undo[i]() end
	end
	for _, c in ipairs(list) do
		local off = CHANGE[c[1]](c[2], group)
		if not off then back() return nil end
		undo[#undo + 1] = off
	end
	return back
end

-- ----------------------------------------------------------- staying alive

--- What keeps you alive, as the build's own page of numbers has it
function body()
	local o = build.calcsTab.mainOutput or {}
	local out = {}
	for key, from in pairs{ life = "Life", shield = "EnergyShield", mana = "Mana", ward = "Ward",
		armour = "Armour", evasion = "Evasion", evade = "EvadeChance", deflect = "DeflectChance",
		block = "EffectiveBlockChance", phys = "PhysicalDamageReduction",
		fire = "FireResist", cold = "ColdResist", lightning = "LightningResist", chaos = "ChaosResist",
		maxPhys = "PhysicalMaximumHitTaken", maxFire = "FireMaximumHitTaken", maxCold = "ColdMaximumHitTaken",
		maxLightning = "LightningMaximumHitTaken", maxChaos = "ChaosMaximumHitTaken",
		pool = "TotalEHP", regen = "LifeRegenRecovery", spirit = "Spirit", spiritLeft = "SpiritUnreserved" } do
		out[key] = finite(o[from])
	end
	return setmetatable(out, { __jsontype = "object" })
end

-- ----------------------------------------------------------- requirements

--- What is switched off because you lack an attribute, the furthest off first
local function lacking(env)
	env = env or build.calcsTab.mainEnv
	local o, out = env.player.output, {}
	for _, attr in ipairs{ "Str", "Dex", "Int" } do
		local have, need, off = finite(o[attr]), finite(o["Req" .. attr]), {}
		if need > have then
			for _, r in ipairs(env.requirementsTable) do
				if finite(r[attr]) > have then
					off[#off + 1] = { r[attr], r.source == "Item" and r.sourceItem.name
						or r.source == "Gem" and r.sourceGem.nameSpec or "Support gems" }
				end
			end
			table.sort(off, function(x, y) return x[1] > y[1] or x[1] == y[1] and x[2] < y[2] end)
		end
		local names = {}
		for i, x in ipairs(off) do names[i] = x[2] end
		out[attr] = { have = have, need = need, off = setmetatable(names, { __jsontype = "array" }), nodes = 0 }
	end
	-- points you gave to one attribute can go to another
	for _, node in pairs(build.spec.allocNodes) do
		for attr, name in pairs{ Str = "Strength", Dex = "Dexterity", Int = "Intelligence" } do
			if node.isAttribute and node.dn == name then out[attr].nodes = out[attr].nodes + 1 end
		end
	end
	return out
end

--- What only a unique you wear does and nobody counts: { slot = lines }
local function silent()
	local out = {}
	local function look(slot, at)
		local item = worn(at)
		if not item or item.rarity ~= "UNIQUE" and item.rarity ~= "RELIC" then return end
		local lines = setmetatable({}, { __jsontype = "array" })
		for _, l in ipairs(item.explicitModLines or {}) do
			if l.extra and l.extra:match("%S") and not l.line:match("^<") then
				lines[#lines + 1] = itemLib.applyRange(l.line, l.range or main.defaultItemAffixQuality or 0.5, l.valueScalar)
			end
		end
		if #lines > 0 then out[slot] = lines end
	end
	for slot, at in pairs(SLOT) do look(slot, at) end
	for _, slot in ipairs{ "Helmet", "Gloves", "Boots", "Amulet", "Belt" } do look(slot, slot) end
	return setmetatable(out, { __jsontype = "object" })
end

-- ---------------------------------------------------------------- commands

local base = {}
--- damage counted along with what it takes to kill you, which is asked for next
local aside = {}
local DO = {}

function DO.open(a)
	base, aside = {}, {}
	shades = a.shades
	loadBuildFromXML(a.xml, "Gloamscale")
	ambush()
	if a.enemy then
		build.configTab.input.enemyIsBoss = a.enemy
		-- "!conditionEnemyShocked": not so, though the build says it is
		for _, var in ipairs(a.states or {}) do
			local off = var:match("^!(.+)")
			build.configTab.input[off or var] = not off or nil
		end
		build.configTab:BuildModList()
	end
	local unread = {}
	for _, p in ipairs(a.worn or {}) do
		if not wear({ p }) then unread[#unread + 1] = p.slot end
	end
	if a.tree and #a.tree > 0 then grow(a.tree, a.class) end
	build.buildFlag = true
	runCallback("OnFrame")
	-- it keeps an error to itself, and shows an empty build
	if launch.promptMsg then
		local said = launch.promptMsg:gsub("%^%d", "")
		launch.promptMsg = nil
		error(said, 0)
	end
	local list = {}
	for i, g in ipairs(build.skillsTab.socketGroupList) do
		if g.enabled and g.source ~= "Default Attack" then
			for j, skill in ipairs(g.displaySkillList or {}) do
				list[#list + 1] = (about(i, j, skill))
			end
		end
	end
	local so = setmetatable({}, { __jsontype = "array" })
	for var, v in pairs(build.configTab.input) do
		if v == true then so[#so + 1] = var end
	end
	table.sort(so)
	return { skills = list, unread = unread, ambush = ambush(), states = so, silent = silent(),
		shades = ambush() and build.calcsTab.mainEnv.player.modDB:Sum("BASE", nil, "Multiplier:Shades") or nil,
		darkness = ambush() and build.calcsTab.mainEnv.player.modDB:Sum("BASE", nil, "Multiplier:Darkness") or nil,
		enemy = build.configTab.input.enemyIsBoss or "Pinnacle",
		level = build.characterLevel, stats = body(), attributes = lacking() }
end

--- How much raw damage it takes to kill you: armour, evasion, block and all
local function tough(env) return finite(env.player.output.TotalEHP) end

--- How much more the skill does with each set of pieces, 0.1 = 10% more;
--- `hurt`: how much more it takes to kill you instead
local function now(a, hurt)
	local key = a.group .. "/" .. a.active .. "/" .. (hurt and "hurt" or a.minions or 1) .. "/" .. (a.set or 0)
	if not base[key] then
		local env = work(a.group, a.active, a.set, nil, hurt)
		base[key] = { env and (hurt and tough(env) or not hurt and both(env, a.minions)) or 0,
			env and env.player.mainSkill.activeEffect.grantedEffect.name }
	end
	return base[key][1], base[key][2]
end
--- The last part of every fight is against an enemy on low life, which the supports
--- named Execute wait for: this share of its life
local LAST = 0.35
--- is one of those put in or taken out, and isn't it counted as so all the time?
local function dying(x)
	return not build.configTab.input.conditionEnemyLowLife and dkjson.encode(x):find('"Execute I') ~= nil
end
--- The same once the enemy is on low life
local function atLast(a, with)
	local back = state("conditionEnemyLowLife")
	local env = work(a.group, a.active, a.set, with)
	back()
	return env and both(env, a.minions) or 0
end
--- `change` puts something on and gives back what undoes it
local function each(a, change, hurt)
	local was, name = now(a, hurt)
	local out, wasLast, ends = {}, nil, nil
	local what = table.concat({ tostring(change), a.group, a.active, a.set or 0, a.minions or 1 }, "/")
	for i, x in ipairs(a.list) do
		out[i] = false
		local key = what .. dkjson.encode(x)
		local back, with
		if not hurt and aside[key] then
			out[i] = aside[key]
		elseif was > 0 then
			local last = (change == socket or change == together) and dying(x)
			wasLast = last and not hurt and (wasLast or atLast(a)) or wasLast
			back, with = change(x, a.group)
			ends = last
		end
		if back then
			local env = work(a.group, a.active, a.set, with, hurt)
			local nowLast = ends and not hurt and atLast(a, with)
			back()
			-- a gem can bring a skill of its own; only the same one can be compared
			if env and hurt then
				out[i] = tough(env) / was - 1
				local hits, skill = now(a, false)
				if hits > 0 and not ends and env.player.mainSkill.activeEffect.grantedEffect.name == skill then
					aside[key] = both(env, a.minions) / hits - 1
				end
			elseif env and env.player.mainSkill.activeEffect.grantedEffect.name == name then
				local is = both(env, a.minions)
				out[i] = is / was - 1
				-- by the time the whole enemy takes, not by the damage alone
				if nowLast and nowLast > 0 and is > 0 and wasLast > 0 then
					out[i] = ((1 - LAST) / was + LAST / wasLast) / ((1 - LAST) / is + LAST / nowLast) - 1
				end
			end
		end
	end
	return out
end
function DO.compare(a) return each(a, wear) end
function DO.guard(a) return each(a, wear, true) end
--- What pieces would switch off, for want of an attribute that they take away or ask
--- for themselves. Only what gets worse: { { attr, have, need, off } }
function DO.lacks(a)
	local env = work(a.group, a.active, a.set, nil, true)
	local was, out = env and lacking(env), {}
	for i, pieces in ipairs(a.list) do
		out[i] = false
		local back = was and wear(pieces)
		if back then
			local with, list = work(a.group, a.active, a.set, nil, true), {}
			back()
			for _, attr in ipairs{ "Str", "Dex", "Int" } do
				local x, y, old = with and lacking(with)[attr], was[attr], {}
				if x and x.need > x.have and x.need - x.have > math.max(0, y.need - y.have) then
					for _, name in ipairs(y.off) do old[name] = true end
					local new = setmetatable({}, { __jsontype = "array" })
					for _, name in ipairs(x.off) do if not old[name] then new[#new + 1] = name end end
					list[#list + 1] = { attr = attr, have = x.have, need = x.need, off = new, before = math.max(0, y.need - y.have) }
				end
			end
			out[i] = setmetatable(list, { __jsontype = "array" })
		end
	end
	return out
end
function DO.gems(a) return each(a, socket) end
function DO.points(a) return each(a, points) end
function DO.pointsGuard(a) return each(a, points, true) end
function DO.runes(a) return each(a, rune) end
function DO.runesGuard(a) return each(a, rune, true) end
function DO.instil(a) return each(a, instil) end
function DO.instilGuard(a) return each(a, instil, true) end
function DO.states(a) return each(a, state) end
function DO.statesGuard(a) return each(a, state, true) end
function DO.rebase(a) return each(a, rebase) end
function DO.rebaseGuard(a) return each(a, rebase, true) end
function DO.catalyse(a) return each(a, catalyse) end
function DO.catalyseGuard(a) return each(a, catalyse, true) end
function DO.together(a) return each(a, together) end
function DO.togetherGuard(a) return each(a, together, true) end
function DO.inside(a)
	local out = {}
	for i, slot in ipairs(a.list) do out[i] = inside(slot) end
	return out
end

--- Every support that fits the skill and what it adds in a socket of its own
function DO.supports(a)
	local env = work(a.group, a.active, a.set)
	if not env then return { {} } end
	local on = { env.player.mainSkill, env.minion and env.minion.mainSkill }
	local own = {}
	for _, gem in ipairs(build.skillsTab.socketGroupList[a.group].gemList) do own[gem.nameSpec] = true end
	local names, lineage = {}, {}
	for _, gem in pairs(data.gems) do
		local e = gem.grantedEffect
		local need = e.levels and e.levels[1] and e.levels[1].levelRequirement or 0
		if e.support and not (e.legacy or e.fromItem or e.fromTree or e.hideFromSideBar or own[gem.name])
			and need <= build.characterLevel then
			for _, skill in pairs(on) do
				if calcLib.canGrantedEffectSupportActiveSkill(e, skill) then
					names[#names + 1] = gem.name
					lineage[gem.name] = e.isLineage and true or nil
					break
				end
			end
		end
	end
	table.sort(names)
	-- a part at a time, so that something quick can go in between
	local part = type(a.list[1]) == "table" and a.list[1]
	if part then
		local some = {}
		for i, name in ipairs(names) do if i % part.of == part.at then some[#some + 1] = name end end
		names = some
	end
	a.list = {}
	for i, name in ipairs(names) do a.list[i] = { on = name } end
	local more, out = each(a, socket), {}
	for i, name in ipairs(names) do
		if more[i] and math.abs(more[i]) > 0.0005 then
			out[#out + 1] = { name = name, more = more[i], lineage = lineage[name] }
		end
	end
	table.sort(out, function(x, y) return x.more > y.more or x.more == y.more and x.name < y.name end)
	return { setmetatable(out, { __jsontype = "array" }) }
end

--- What other skills would do in place of this one, with its supports, on the same
--- gear and tree. A support that doesn't fit does nothing, and is counted out.
function DO.skills(a)
	local g = build.skillsTab.socketGroupList[a.group]
	local was, main = g.gemList, build.mainSocketGroup
	local mine = g.displaySkillList and g.displaySkillList[a.active]
	local old = mine and mine.activeEffect.srcInstance
	local out = {}
	for i, name in ipairs(a.list) do
		out[i] = false
		local id, gem = gemCalled(name)
		if id and old then
			local list = {}
			for _, x in ipairs(was) do
				list[#list + 1] = x == old and { level = old.level, quality = old.quality or 0, count = 1, enabled = true,
					enableGlobal1 = true, enableGlobal2 = true, gemId = id, nameSpec = gem.name, skillId = gem.grantedEffectId } or x
			end
			pcall(function()
				g.gemList = list
				build.skillsTab:ProcessSocketGroup(g)
				local best, last
				for j = 1, 5 do
					local x, skill = about(a.group, j, nil, a.set)
					-- past the last one it gives the last again
					if not x or skill.activeEffect.grantedEffect == last then break end
					last = skill.activeEffect.grantedEffect
					if x.gem == gem.name and not x.once and (not best or x.own > best.own) then
						x.fits = 0
						for _, e in ipairs(skill.effectList or {}) do
							if e.grantedEffect.support and e.srcInstance then x.fits = x.fits + 1 end
						end
						best = x
					end
				end
				if best and best.own > 0 then
					out[i] = { name = name, own = best.own, fits = best.fits, cooldown = best.cooldown,
						types = best.types, dots = best.dots }
				end
			end)
			g.gemList = was
			build.skillsTab:ProcessSocketGroup(g)
			build.mainSocketGroup = main
		end
	end
	work(a.group, a.active, a.set)
	return out
end

--- What a buff that is always on would do, in a group of its own at the highest level
--- you can use. false when it asks for more than `spirit`, or for attributes you are short of.
function DO.buffs(a)
	local groups, main = build.skillsTab.socketGroupList, build.mainSocketGroup
	local dealt, name = now(a)
	local held = now(a, true)
	local first = work(a.group, a.active, a.set)
	local was = first and first.player.output or {}
	local had = finite(was.SpiritUnreserved)
	local out = {}
	for i, p in ipairs(a.list) do
		out[i] = false
		local id, gem = gemCalled(p.on)
		if id and dealt > 0 then
			local level = 1
			for n, l in ipairs(gem.grantedEffect.levels or {}) do
				if n <= 20 and (l.levelRequirement or 0) <= build.characterLevel then level = n end
			end
			local g = { label = "", enabled = true, gemList = { { level = level, quality = 0, count = 1, enabled = true,
				enableGlobal1 = true, enableGlobal2 = true, gemId = id, nameSpec = gem.name, skillId = gem.grantedEffectId } } }
			pcall(function()
				groups[#groups + 1] = g
				build.skillsTab:ProcessSocketGroup(g)
				local env = work(a.group, a.active, a.set, nil, true)
				local o = env and env.player.output
				if not o or env.player.mainSkill.activeEffect.grantedEffect.name ~= name then return end
				local left = finite(o.SpiritUnreserved)
				for _, k in ipairs{ "Str", "Dex", "Int" } do
					-- what you were short of before is no fault of this one
					if finite(o["Req" .. k]) > math.max(finite(o[k]), finite(was["Req" .. k])) then return end
				end
				if had - left > p.spirit then return end
				out[i] = { name = gem.name, level = level, spirit = had - left, more = both(env, a.minions) / dealt - 1,
					tougher = held > 0 and tough(env) / held - 1 or 0 }
			end)
			if groups[#groups] == g then groups[#groups] = nil end
			build.mainSocketGroup = main
		end
	end
	work(a.group, a.active, a.set)
	return out
end

--- The build without the buffs of each list of names, and the Spirit that frees.
--- "Ghost Dance/Direstrike II" switches off that support on that buff alone.
--- false when none of them is there or the skill goes with them.
function DO.without(a)
	local dealt, name = now(a)
	local held = now(a, true)
	local first = work(a.group, a.active, a.set)
	local had = first and finite(first.player.output.SpiritUnreserved) or 0
	local main, out = build.mainSocketGroup, {}
	for i, names in ipairs(a.list) do
		out[i] = false
		local off, groups = {}, {}
		for _, g in ipairs(build.skillsTab.socketGroupList) do
			local function called(gem) return gem.gemData and gem.enabled and gem.gemData.name or "" end
			for _, gem in ipairs(g.gemList) do
				local hit = isValueInArray(names, called(gem))
				for _, other in ipairs(g.gemList) do
					hit = hit or isValueInArray(names, called(other) .. "/" .. called(gem))
				end
				if hit then
					gem.enabled = false
					off[#off + 1], groups[g] = gem, true
				end
			end
		end
		if #off > 0 and dealt > 0 then
			pcall(function()
				for g in pairs(groups) do build.skillsTab:ProcessSocketGroup(g) end
				local env = work(a.group, a.active, a.set, nil, true)
				local o = env and env.player.output
				if not o or env.player.mainSkill.activeEffect.grantedEffect.name ~= name then return end
				out[i] = { spirit = finite(o.SpiritUnreserved) - had, more = both(env, a.minions) / dealt - 1,
					tougher = held > 0 and tough(env) / held - 1 or 0 }
			end)
		end
		for _, gem in ipairs(off) do gem.enabled = true end
		for g in pairs(groups) do build.skillsTab:ProcessSocketGroup(g) end
		build.mainSocketGroup = main
	end
	work(a.group, a.active, a.set)
	return out
end

--- The same for a mod, as if one more like it were on your gear. One with several
--- lines counts with those that can be read.
local function mod(text)
	local config, all = build.configTab, {}
	for line in text:gmatch("[^\n]+") do
		local mods, rest = modLib.parseMod(line)
		if mods and not (rest and rest:match("%S")) then
			for _, m in ipairs(mods) do all[#all + 1] = m end
		end
	end
	if #all == 0 then return nil end
	config:BuildModList()
	for _, m in ipairs(all) do config.modList:AddMod(modLib.setSource(m, "Gloamscale")) end
	return function() config:BuildModList() end
end
function DO.lines(a) return each(a, mod) end
function DO.linesGuard(a) return each(a, mod, true) end

--- What runs out, comes back and moves you, with one change at a time:
--- { line } one more mod, { gem } as in socket, { points } as in points, or none of them
local VITALS = { life = "LifeUnreserved", shield = "EnergyShield", mana = "ManaUnreserved", spiritLeft = "SpiritUnreserved",
	cost = "ManaCost", spend = "ManaPerSecondCost", lifeSpend = "LifePerSecondCost",
	manaRegen = "ManaRegenRecovery", manaLeech = "ManaLeechGainRate", manaHit = "ManaOnHitRate",
	lifeRegen = "LifeRegenRecovery", lifeLeech = "LifeLeechGainRate", lifeHit = "LifeOnHitRate",
	recharge = "EnergyShieldRecharge", delay = "EnergyShieldRechargeDelay",
	shieldRegen = "EnergyShieldRegenRecovery", shieldLeech = "EnergyShieldLeechGainRate",
	move = "MovementSpeedMod", stun = "StunThreshold", pool = "TotalEHP",
	speed = "Speed", crit = "CritChance", chance = "HitChance", cooldown = "Cooldown", lasts = "Duration",
	reach = "AreaOfEffectRadiusMetres", evade = "EvadeChance",
	maxPhys = "PhysicalMaximumHitTaken", maxFire = "FireMaximumHitTaken", maxCold = "ColdMaximumHitTaken",
	maxLightning = "LightningMaximumHitTaken", maxChaos = "ChaosMaximumHitTaken" }
function DO.vitals(a)
	local _, name = now(a)
	local out = {}
	for i, x in ipairs(a.list) do
		out[i] = false
		local back, with
		if x.line then back = mod(x.line)
		elseif x.gem then back = socket(x.gem, a.group)
		elseif x.points then back, with = points(x.points)
		else back = function() end end
		if back then
			local env = work(a.group, a.active, a.set, with, true)
			back()
			if env and env.player.mainSkill.activeEffect.grantedEffect.name == name then
				local o, v = env.player.output, {}
				for key, from in pairs(VITALS) do v[key] = finite(o[from]) end
				v.damage = both(env, a.minions)
				out[i] = v
			end
		end
	end
	return out
end

--- For the tests: a piece as Path of Building reads it
function DO.read(a)
	local item = made(a.text, a.old and made(a.old), a.runes)
	local w = item and item.weaponData and item.weaponData[1] or {}
	return { name = item and item.name, quality = item and item.quality, min = w.PhysicalMin, max = w.PhysicalMax,
		speed = w.AttackRate, crit = w.CritChance, runes = item and #item.runeModLines }
end

function ASK(text)
	local a = assert(dkjson.decode(text))
	return dkjson.encode(DO[a["do"]](a))
end
