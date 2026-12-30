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
local function finite(n)
	return type(n) == "number" and n == n and n < 1e300 and n > -1e300 and n or 0
end

-- ---------------------------------------------------------------- one skill

--- Everything a skill does a second: hits, ailments, damage over time, its minions.
--- `set`: with those weapons, instead of the ones it is used with
local function work(group, active, set)
	local g = build.skillsTab.socketGroupList[group]
	local was = g.mainActiveSkill
	g.mainActiveSkill = active
	local ok, env = pcall(function()
		local env = calcs.initEnv(build, "CALCULATOR",
			{ weaponSet = set or g.usingSkillSet, mainSocketGroup = group })
		env.triggerSourceCache = {}
		calcs.perform(env, true)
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

local function about(group, active, skill)
	local env = work(group, active)
	if not env then return nil end
	local o, s = env.player.output, env.player.mainSkill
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
		dots = {}, types = {},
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
	setmetatable(out.dots, { __jsontype = "object" })
	setmetatable(out.types, { __jsontype = "object" })
	return out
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

-- ---------------------------------------------------------------- commands

local base = {}
local DO = {}

function DO.open(a)
	base = {}
	loadBuildFromXML(a.xml, "Gloamscale")
	if a.enemy then
		build.configTab.input.enemyIsBoss = a.enemy
		build.configTab:BuildModList()
	end
	local unread = {}
	for _, p in ipairs(a.worn or {}) do
		if not wear({ p }) then unread[#unread + 1] = p.slot end
	end
	build.buildFlag = true
	runCallback("OnFrame")
	local list = {}
	for i, g in ipairs(build.skillsTab.socketGroupList) do
		if g.enabled and g.source ~= "Default Attack" then
			for j, skill in ipairs(g.displaySkillList or {}) do
				list[#list + 1] = about(i, j, skill)
			end
		end
	end
	return { skills = list, unread = unread, enemy = build.configTab.input.enemyIsBoss or "Pinnacle",
		level = build.characterLevel }
end

--- How much more the skill does with each set of pieces, 0.1 = 10% more
local function now(a)
	local key = a.group .. "/" .. a.active .. "/" .. (a.minions or 1) .. "/" .. (a.set or 0)
	if not base[key] then
		local env = work(a.group, a.active, a.set)
		base[key] = env and both(env, a.minions) or 0
	end
	return base[key]
end
--- `change` puts something on and gives back what undoes it
local function each(a, list, change)
	local was, out = now(a), {}
	for i, x in ipairs(list) do
		out[i] = false
		local back = was > 0 and change(x)
		if back then
			local env = work(a.group, a.active, a.set)
			back()
			if env then out[i] = both(env, a.minions) / was - 1 end
		end
	end
	return out
end
function DO.compare(a) return each(a, a.sets, wear) end

--- The same for single lines, as if one more mod like it were on your gear
function DO.lines(a)
	local config = build.configTab
	return each(a, a.lines, function(line)
		local mods, rest = modLib.parseMod(line)
		if not mods or (rest and rest:match("%S")) then return nil end
		config:BuildModList()
		for _, mod in ipairs(mods) do
			config.modList:AddMod(modLib.setSource(mod, "Gloamscale"))
		end
		return function() config:BuildModList() end
	end)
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
