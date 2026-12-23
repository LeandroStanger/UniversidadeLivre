#!/usr/bin/env bash
set -euo pipefail

if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  sudo -v
  privileged=(sudo)
else
  privileged=()
fi

if [ -e /proc/sys/fs/binfmt_misc/qemu-aarch64 ]; then
  "${privileged[@]}" sh -c 'echo -1 > /proc/sys/fs/binfmt_misc/qemu-aarch64'
fi

"${privileged[@]}" docker run --privileged --rm tonistiigi/binfmt --install arm64

for attempt in {1..30}; do
  if "${privileged[@]}" docker run --rm --platform linux/arm64 debian:bookworm-slim uname -m 2>/dev/null | grep -qx 'aarch64'; then
    echo "ARM64 emulation configured and verified."
    exit 0
  fi
  sleep 1
done

echo "ARM64 emulation could not be verified." >&2
exit 1
