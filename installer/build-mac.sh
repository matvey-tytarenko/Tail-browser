#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "Run on macOS"; exit 1; }
arch="${TAIL_MAC_ARCH:-$(node -p process.arch)}"
[[ "$arch" == arm64 || "$arch" == x64 ]] || exit 1
version="$(node -p "require('./package.json').version")"
out="$PWD/dist/macos"
name="Tail-$version-$arch.dmg"
npx --yes electron-builder@26.18.0 --mac dir "--$arch" --config electron-builder.mac.cjs --publish never
bundle="$out/mac/Tail.app"
if [[ "$arch" == arm64 ]]; then bundle="$out/mac-arm64/Tail.app"; fi
lipo "$bundle/Contents/MacOS/Tail" -verify_arch "${arch/x64/x86_64}"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
stage="$(mktemp -d)"
ditto "$bundle" "$stage/Tail.app"
ln -s /Applications "$stage/Applications"
hdiutil create -ov -format UDZO -fs HFS+ -volname Tail -srcfolder "$stage" "$out/$name"
hdiutil verify "$out/$name"
shasum -a 256 "$out/$name"
