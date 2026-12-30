/* The little that JavaScript needs of Lua: hand it files, run a function, read a string. */
#include <stdlib.h>
#include <emscripten.h>
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

static lua_State *L;
static const luaL_Reg libs[] = {
  {"_G", luaopen_base}, {LUA_COLIBNAME, luaopen_coroutine}, {LUA_TABLIBNAME, luaopen_table},
  {LUA_OSLIBNAME, luaopen_os}, {LUA_STRLIBNAME, luaopen_string}, {LUA_BITLIBNAME, luaopen_bit32},
  {LUA_MATHLIBNAME, luaopen_math}, {LUA_DBLIBNAME, luaopen_debug}, {LUA_LOADLIBNAME, luaopen_package},
  {NULL, NULL}};

static int trace(lua_State *S) {
  luaL_traceback(S, S, luaL_tolstring(S, 1, NULL), 1);
  return 1;
}

EMSCRIPTEN_KEEPALIVE void start(void) {
  L = luaL_newstate();
  for (const luaL_Reg *l = libs; l->func; l++) {
    luaL_requiref(L, l->name, l->func, 1);
    lua_pop(L, 1);
  }
  lua_newtable(L);
  lua_setglobal(L, "FILES");
}

/* takes over both buffers */
EMSCRIPTEN_KEEPALIVE void file(char *name, char *data, size_t len) {
  lua_getglobal(L, "FILES");
  lua_pushlstring(L, data, len);
  lua_setfield(L, -2, name);
  lua_pop(L, 1);
  free(name);
  free(data);
}

/* runs the code with one string as its argument; 0 when it went well */
EMSCRIPTEN_KEEPALIVE int run(char *code, size_t clen, char *arg, size_t alen) {
  lua_settop(L, 0);
  lua_pushcfunction(L, trace);
  int bad = luaL_loadbuffer(L, code, clen, "=host");
  if (!bad) {
    lua_pushlstring(L, arg, alen);
    bad = lua_pcall(L, 1, 1, 1);
  }
  free(code);
  free(arg);
  return bad;
}
EMSCRIPTEN_KEEPALIVE const char *result(void) { return lua_tolstring(L, -1, NULL); }
EMSCRIPTEN_KEEPALIVE size_t size(void) { size_t n = 0; lua_tolstring(L, -1, &n); return n; }
