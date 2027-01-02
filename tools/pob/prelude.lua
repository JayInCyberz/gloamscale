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
function loadfile(name)
	local text = read(name)
	if not text then return nil, "cannot open " .. name end
	return load(text, "@" .. name)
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
