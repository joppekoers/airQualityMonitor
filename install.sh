#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

BUN="$(command -v bun || echo "$HOME/.bun/bin/bun")"
if [ ! -x "$BUN" ]; then
  echo "Bun not found. Install it on the Pi: curl -fsSL https://bun.sh/install | bash" >&2
  exit 1
fi

"$BUN" install --production --frozen-lockfile

sed -e "s#__USER__#$(id -un)#g" -e "s#__DIR__#$PWD#g" -e "s#__BUN__#$BUN#g" airqualitymonitor.service \
  | sudo tee /etc/systemd/system/airqualitymonitor.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable airqualitymonitor
sudo systemctl restart airqualitymonitor
systemctl --no-pager --lines=0 status airqualitymonitor
