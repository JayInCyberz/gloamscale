#!/bin/sh
# usage: assemble.sh <outdir>: the files that go in the package
set -e
cd "$(dirname "$0")"; out=$1; rm -rf "$out"; mkdir -p "$out/node_modules"
cp main/dist/main.js main/dist/vision.js main/dist/engine.js "$out/"
cp -r renderer/dist/. "$out/"; find "$out" -name '*.map' -delete
# not in the package: the other languages (the app's own pages are English
# only), and fonts there is a smaller copy of
for d in "$out"/data/*/; do case $(basename "$d") in en|gloam) ;; *) rm -rf "$d";; esac; done
rm -f "$out"/assets/fa-*.ttf
cp LICENSE "$out/"
cp -r main/ocr "$out/ocr"
mkdir "$out/pob"; cp main/pob/engine.br main/pob/lua.wasm main/pob/*.txt "$out/pob/"
for m in electron-overlay-window uiohook-napi node-gyp-build throttle-debounce; do [ -d main/node_modules/$m ] && cp -r main/node_modules/$m "$out/node_modules/"; done
node -e 'const p=require("./main/package.json");delete p.devDependencies;delete p.optionalDependencies;delete p.scripts;delete p.overrides;delete p.allowScripts;p.main="main.js";require("fs").writeFileSync(process.argv[1]+"/package.json",JSON.stringify(p,null,2))' "$out"
rm -rf "$out/node_modules/uiohook-napi/libuiohook" "$out/node_modules/uiohook-napi/src"
