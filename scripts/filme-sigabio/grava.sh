#!/bin/sh
# grava.sh <projeto> <quadros por segundo: 30 na prévia, 60 na final> <de> <ate>: grava o filme em pedaços curtos, 4 por vez, em <projeto>/tr. Pedaço que já existe não é refeito.
A=$(cd "$(dirname "$0")" && pwd); P=$1 Q=$2; mkdir -p "$P/tr"; python3 - "$3" "$4" <<'PY' | xargs -P 4 -L 1 sh -c '[ -f "$0/tr/$3.mp4" ] || QPS=$1 CHROMIUM=${CHROMIUM:-/opt/pw-browsers/chromium} node "$2" "$0" "$0/tr/$3.mp4" "$4" "$5"' "$P" "$Q" "$A/../filme-pesquisa/filme/grava.js"
import sys
a, b = map(float, sys.argv[1:]); i = 0; t = a
while t < b - 1e-6: f = min(b, t + 10); print(f'{round(t * 10):05d} {t:.3f} {f:.3f}'); t = f
PY
