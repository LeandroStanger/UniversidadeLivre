#!/usr/bin/env bash
set -euo pipefail

docker run --privileged --rm tonistiigi/binfmt --install arm64

for attempt in {1..30}; do
  if docker run --rm --platform linux/arm64 alpine uname -m | grep -qx 'aarch64'; then
    echo "ARM64 emulation configured and verified."
    exit 0
  fi
  sleep 1
done

echo "ARM64 emulation could not be verified." >&2
exit 1
