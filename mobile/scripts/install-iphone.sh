#!/bin/bash
# Expo's USB installer fails on iOS 26 with InvalidHostID.
# The native build is already done; this puts that .app on the phone.
set -euo pipefail

APP=$(ls -d "$HOME"/Library/Developer/Xcode/DerivedData/Edge-*/Build/Products/Debug-iphoneos/Edge.app 2>/dev/null | head -1)
if [[ -z "${APP:-}" || ! -d "$APP" ]]; then
  echo "No Sleepa build found. Run: pnpm --filter mobile exec expo run:ios --device"
  exit 1
fi

JSON=$(mktemp)
trap 'rm -f "$JSON"' EXIT
xcrun devicectl list devices --json-output "$JSON" >/dev/null

DEVICE=$(python3 - "$JSON" <<'PY'
import json, sys
data = json.load(open(sys.argv[1]))
for d in data.get("result", {}).get("devices", []):
  props = d.get("deviceProperties") or {}
  conn = d.get("connectionProperties") or {}
  name = props.get("name") or ""
  ident = d.get("identifier")
  if ident and "iPhone" in name and conn.get("pairingState") == "paired":
    print(ident)
    break
else:
  raise SystemExit("No paired iPhone found. Plug it in, unlock it, and trust this Mac.")
PY
)

echo "Installing Sleepa on $DEVICE"
xcrun devicectl device install app --device "$DEVICE" "$APP"
xcrun devicectl device process launch --device "$DEVICE" app.edge.sleep || true
echo "If the phone is locked, unlock it and tap Sleepa. Everyday run: pnpm phone"
