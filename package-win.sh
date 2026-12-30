#!/bin/sh
# usage: package-win.sh <outdir>: the zip people download, after both builds
set -e
cd "$(dirname "$0")"; mkdir -p "$1"; out=$(cd "$1" && pwd)
version=$(node -p 'require("./main/package.json").version')
work=$(mktemp -d)
./assemble.sh "$work/app"
# the native parts for Windows only
for m in electron-overlay-window uiohook-napi; do
  test -f "$(ls "$work/app/node_modules/$m/prebuilds/win32-x64/"*.node)"
  find "$work/app/node_modules/$m/prebuilds" -mindepth 1 -maxdepth 1 ! -name win32-x64 -exec rm -rf {} +
done
(cd "$work" && npm init -y >/dev/null && npm i --silent @electron/packager@20.3.1)
NODE_PATH="$work/node_modules" node package-win.cjs "$work/app" "$work/win"
name=Gloamscale-$version
full=$work/$name
mv "$work/win/Gloamscale-win32-x64" "$full"
find "$full/locales" -type f ! -name en-US.pak -delete
# only for WebGPU, which nothing here uses
rm -f "$full/dxcompiler.dll" "$full/dxil.dll"
cp README.md "$full/"; cp LICENSE "$full/LICENSE-Gloamscale.txt"
# what a small update has to find around the app's own files
electron=$(node -e '
const fs=require("fs"),dir=process.argv[1],file=dir+"/resources/app/package.json",p=require(file);
p.parts=fs.readdirSync(dir).filter(n=>!/^(README\.md|LICENSE-Gloamscale\.txt)$/.test(n));
fs.writeFileSync(file,JSON.stringify(p,null,2));
console.log(fs.readFileSync(dir+"/version","utf8").trim().replace(/^v/,""))' "$full")
rm -f "$out/$name-windows.zip" "$out/$name-update-"*.zip
(cd "$work" && zip -9qrD -X "$out/$name-windows.zip" "$name")
# the app alone, for who already has this Electron
mkdir "$work/small"; cp -r "$full/resources/app" "$work/small/$name"
(cd "$work/small" && zip -9qrD -X "$out/$name-update-$electron.zip" "$name")
rm -rf "$work"
[ -z "$GITHUB_OUTPUT" ] || echo "version=$version" >> "$GITHUB_OUTPUT"
ls -l "$out/$name-"*.zip
