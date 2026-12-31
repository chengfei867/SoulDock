#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "A macOS host is required." >&2; exit 1; }
if [[ ! -x node_modules/.bin/esbuild ]]; then npm ci --ignore-scripts --no-fund; fi
npm run web
configuration=release
name=SoulDock
if [[ "${1:-}" == '--test' ]]; then
  configuration=debug
  name=SoulDockChecks
fi
if [[ "$configuration" == "debug" ]]; then
  swift build -c debug --product SoulDock -Xswiftc -DSOULDOCK_TEST
else
  swift build -c release --product SoulDock
fi
bin="$(swift build -c "$configuration" --show-bin-path)"
dest="dist/$name.app"
mkdir -p "$dest/Contents/MacOS" "$dest/Contents/Resources/web"
cp "$bin/SoulDock" "$dest/Contents/MacOS/SoulDock"
if [[ "$configuration" == "release" ]]; then
  # Keep the local build root and developer identity out of the published binary.
  xcrun strip -S -x "$dest/Contents/MacOS/SoulDock"
fi
cp resources/Info.plist "$dest/Contents/"
cp resources/portraits.json docs/PORTRAITS.md docs/VOICES.md resources/synthesize.py resources/transcribe.py resources/SoulDock.icns LICENSE "$dest/Contents/Resources/"
cp dist/web/index.html dist/web/app.js dist/web/app.css "$dest/Contents/Resources/web/"
if [[ -f THIRD_PARTY_NOTICES.md ]]; then cp THIRD_PARTY_NOTICES.md "$dest/Contents/Resources/"; fi
if [[ "$name" == "SoulDockChecks" ]]; then
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier app.souldock.checks" "$dest/Contents/Info.plist"
  cp Tests/native.js "$dest/Contents/Resources/"
fi
plutil -lint "$dest/Contents/Info.plist"
codesign --force --sign "${SIGN_IDENTITY:--}" --timestamp=none "$dest"
codesign --strict --verify --verbose=1 "$dest"
echo "Built $dest"
