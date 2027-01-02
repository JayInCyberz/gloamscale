-- What Path of Building expects of its own Lua (LuaJIT 2.1) and of its window.
function __safe(it, method, ...) if it ~= nil then return it[method](it, ...) end end
unpack = unpack or table.unpack
arg = {}
do
	local b = bit32
	local function signed(n) return n >= 2147483648 and n - 4294967296 or n end
	local function s(f) return function(...) return signed(f(...)) end end
	bit = { band = s(b.band), bor = s(b.bor), bxor = s(b.bxor), bnot = s(b.bnot),
		lshift = function(a, n) return signed(b.lshift(a, n % 32)) end,
		rshift = function(a, n) return signed(b.rshift(a, n % 32)) end,
		arshift = function(a, n) return signed(b.arshift(a, n % 32)) end,
		rol = s(b.lrotate), ror = s(b.rrotate) }
	bit.tobit = function(a) return signed(b.band(a, 0xFFFFFFFF)) end
	package.preload.bit = function() return bit end
end
jit = { opt = { start = function() end }, off = function() end, on = function() end, version = "" }
package.preload.jit = function() return jit end
-- no C library to inflate with: what it would read isn't in the app
package.preload.ffi = function()
	return { cdef = function() end, load = function() error("no C libraries") end }
end
package.preload["lua-utf8"] = function() return setmetatable({}, { __index = string }) end
local function clean(n)
	n = n:gsub("^%./", "")
	repeat local k; n, k = n:gsub("[^/]+/%.%./", "", 1) until k == 0
	return n
end
local function read(name)
	return FILES[clean(name)]
end
io = { stderr = { write = function() end } }
function io.write() end
function io.open(name, mode)
	if mode and mode:find("[wa]") then return nil, "read only" end
	local text = read(name)
	if not text then return nil, name .. ": No such file or directory" end
	local at = 1
	local f = {}
	function f:read(how)
		how = tostring(how or "*l"):gsub("%*", "")
		if how:sub(1, 1) == "a" then local r = text:sub(at); at = #text + 1; return r end
		if type(how) == "number" or tonumber(how) then
			if at > #text then return nil end
			local r = text:sub(at, at + how - 1); at = at + how; return r
		end
		if at > #text then return nil end
		local e = text:find("\n", at, true) or #text + 1
		local r = text:sub(at, e - 1); at = e + 1
		return r
	end
	function f:lines() return function() return f:read("*l") end end
	function f:close() return true end
	function f:seek() return 0 end
	return f
end
function io.lines(name) return assert(io.open(name)):lines() end
-- Lines Path of Building can't read yet, or reads in part. What an attack does with
-- the Darkness it spends, and when enemies are on High Alert, is in bridge.lua.
local function tag(var, neg) return { type = "Condition", var = var, neg = neg } end
local OURS = {
	{ "^%+([%d%.]+) to maximum darkness$", function(n)
		return { { "Multiplier:Darkness", "BASE", tonumber(n) } } end },
	{ "^skills that consume darkness count as consuming ([%d%.]+)%% increased amount of darkness$", function(n)
		return { { "Multiplier:DarknessCounts", "BASE", tonumber(n) } } end },
	{ "^([%d%.]+)%% increased chaos damage per darkness spent in the last 8 seconds up to ([%d%.]+)%%$", function(n, most)
		return { { "ChaosDamage", "INC", tonumber(n), "",
			{ type = "Multiplier", var = "DarknessSpent", limit = tonumber(most), limitTotal = true } } } end },
	{ "^%+(%d+) to shade limit$", function(n)
		return { { "Multiplier:Shades", "BASE", tonumber(n) } } end },
	{ "^([%d%.]+)%% increased damage with shades$", function(n)
		return { { "ShadeDamage", "INC", tonumber(n) } } end },
	{ "^boosted skills deal ([%d%.]+)%% increased damage$", function(n)
		return { { "Damage", "INC", tonumber(n), "", tag("LunarisBoosted") } } end },
	-- it turns physical damage to cold by itself, but leaves out that the strike is Empowered
	{ "^ambushing strikes are lunaris boosted$", function()
		return { { "Condition:LunarisBoosted", "FLAG", true, "",
			{ type = "SkillType", skillType = SkillType.Strike }, tag("InStealth") } } end },
	-- other boosts come every few strikes, so this is for those that each strike has
	{ "^empowered attacks gain ([%d%.]+)%% of (%a*) ?damage as extra (%a+) damage$", function(n, from, to)
		local function big(w) return w:sub(1, 1):upper() .. w:sub(2) end
		return { { big(from) .. "DamageGainAs" .. big(to), "BASE", tonumber(n), "", ModFlag.Attack, 0, tag("LunarisBoosted") } } end },
	-- life lost to other damage is doubled until that much is gone: the other dagger
	-- sees to that, unless its hits leave Corrupted Blood too
	{ "^ambushing hits with this weapon inflict corrupted blood on hit equal to ([%d%.]+)%% of damage dealt$", function(n)
		return { { "Damage", "MORE", tonumber(n), "", ModFlag.Hit, 0, tag("{Hand}Attack"), tag("InStealth"), tag("DualWielding"),
				{ type = "MultiplierThreshold", var = "BloodDaggers", threshold = 1, upper = true } },
			{ "Multiplier:BloodDaggers", "BASE", 1 } } end },
}
local function withOurs(parse, cache)
	return function(line, ...)
		local low = line:lower()
		for _, o in ipairs(OURS) do
			local got = { low:match(o[1]) }
			if got[1] then
				local mods = o[2](unpack(got))
				for i, m in ipairs(mods) do mods[i] = modLib.createMod(unpack(m)) end
				return mods
			end
		end
		local said = low:match("^(.+) against high alert enemies$")
		if said then
			local mods, rest = parse(line:sub(1, #said), ...)
			for _, m in ipairs(mods or {}) do m[#m + 1] = tag("HighAlert") end
			return mods, rest
		end
		return parse(line, ...)
	end, cache
end
function loadfile(name)
	local text = read(name)
	if not text then return nil, "cannot open " .. name end
	local chunk, wrong = load(text, "@" .. name)
	if chunk and clean(name) == "Modules/ModParser.lua" then
		return function(...) return withOurs(chunk(...)) end
	end
	return chunk, wrong
end
function dofile(name) return assert(loadfile(name))() end
loadstring = load
package.searchers[2] = function(name)
	local p = name:gsub("%.", "/")
	for _, at in ipairs{ p .. ".lua", "lua/" .. p .. ".lua", "lua/" .. p .. "/init.lua" } do
		if FILES[at] then return assert(loadfile(at)) end
	end
	return "\n\tno file " .. name
end
package.searchers[3], package.searchers[4] = nil, nil
