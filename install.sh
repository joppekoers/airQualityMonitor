#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

npm install --no-audit --no-fund

sed -e "s#__USER__#$(id -un)#g" -e "s#__DIR__#$PWD#g" airqualitymonitor.service \
  | sudo tee /etc/systemd/system/airqualitymonitor.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable airqualitymonitor
sudo systemctl restart airqualitymonitor
systemctl --no-pager --lines=0 status airqualitymonitor
