#!/usr/bin/env bash
set -euo pipefail

RPI_HOST="${RPI_HOST:-pi@raspberrypi.local}"
RPI_DIR="${RPI_DIR:-airQualityMonitor}"

cd "$(dirname "$0")"

rsync -avz --delete \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude 'docs/' \
  ./ "$RPI_HOST:$RPI_DIR/"

echo "Synced to $RPI_HOST:$RPI_DIR"
