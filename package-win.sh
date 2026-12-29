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
mv "$work/win/Gloamscale-win32-x64" "$work/$name"
find "$work/$name/locales" -type f ! -name en-US.pak -delete
cp README.md "$work/$name/"; cp LICENSE "$work/$name/LICENSE-Gloamscale.txt"
rm -f "$out/$name-windows.zip"
(cd "$work" && zip -qrD -X "$out/$name-windows.zip" "$name")
rm -rf "$work"
[ -z "$GITHUB_OUTPUT" ] || echo "version=$version" >> "$GITHUB_OUTPUT"
ls -l "$out/$name-windows.zip"
