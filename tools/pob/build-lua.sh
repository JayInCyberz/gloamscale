#!/bin/sh
# usage: build-lua.sh <folder of lua-5.2.4>: makes main/pob/lua.js and lua.wasm.
# Needs emscripten (apt install emscripten). Only when host.c changes; the
# result is kept in the repository, so nobody else needs a compiler.
#
# Path of Building runs on LuaJIT, which can't become WebAssembly. Lua 5.2 is the
# closest that can: it has goto, and numbers behave the same.
set -e
here=$(cd "$(dirname "$0")" && pwd); src=$(mktemp -d); cp "$1"/src/*.c "$1"/src/*.h "$src/"
# LuaJIT cuts 2.5 down for %d, Lua 5.2 refuses it
sed -i 's/luaL_argcheck(L, -1 < diff && diff < 1, arg,/luaL_argcheck(L, 1 || diff, arg,/' "$src/lstrlib.c"
rm "$src/lua.c" "$src/luac.c" "$src/liolib.c" "$src/linit.c"
# NANTRICK keeps every value in 8 bytes: 235 MB instead of 315
emcc -O3 -w -I"$src" -DLUA_COMPAT_ALL -DLUA_NANTRICK -DLUA_IEEE754TRICK -DLUA_IEEEENDIAN=0 \
  "$here/host.c" "$src"/*.c -o "$here/../../main/pob/lua.js" \
  -sMODULARIZE=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=2GB \
  -sTOTAL_STACK=1MB -sENVIRONMENT=node -sFILESYSTEM=0 \
  -sEXPORTED_FUNCTIONS=_malloc,_free --no-entry
rm -r "$src"
