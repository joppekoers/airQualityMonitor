#!/usr/bin/env bash
set -euo pipefail

RPI_HOST="${RPI_HOST:-pi@raspberrypi.local}"
RPI_DIR="${RPI_DIR:-airQualityMonitor}"

cd "$(dirname "$0")"

rsync -avz --delete \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude 'data/' \
  --exclude '.env' \
  --exclude 'docs/' \
  ./ "$RPI_HOST:$RPI_DIR/"

ssh "$RPI_HOST" "$RPI_DIR/install.sh"

echo "Deployed to $RPI_HOST:$RPI_DIR"
