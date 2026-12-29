#!/bin/sh
# usage: assemble.sh <outdir>: the files that go in the package
set -e
cd "$(dirname "$0")"; out=$1; rm -rf "$out"; mkdir -p "$out/node_modules"
cp main/dist/main.js main/dist/vision.js "$out/"
cp -r renderer/dist/. "$out/"; find "$out" -name '*.map' -delete
cp LICENSE "$out/"
cp -r main/ocr "$out/ocr"
for m in electron-overlay-window uiohook-napi node-gyp-build throttle-debounce; do [ -d main/node_modules/$m ] && cp -r main/node_modules/$m "$out/node_modules/"; done
node -e 'const p=require("./main/package.json");delete p.devDependencies;delete p.optionalDependencies;delete p.scripts;delete p.overrides;delete p.allowScripts;p.main="main.js";require("fs").writeFileSync(process.argv[1]+"/package.json",JSON.stringify(p,null,2))' "$out"
