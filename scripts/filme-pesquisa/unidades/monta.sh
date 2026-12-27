#!/bin/sh
# monta.sh <projeto> <pasta do satélite> <DMSans.ttf> <pasta .bin com esbuild, ao lado do three>: junta imagens, dados e código do vídeo das unidades
A=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1/a" "$1/d"; cp "$2"/uc*.webp "$1/a/"; cp "$2/ucs.json" "$A/dados.json" "$A/tempo.json" "$A/../../../data/pesquisas/voo.json" "$1/d/"; cp "$A/../../../data/pesquisas/voo/acre.webp" "$1/a/"; cp "$3" "$1/a/DMSans.ttf"; cp "$A/index.html" "$1/"; python3 "$A/logos.py" "$1/a"
NODE_PATH="$4/.." "$4/esbuild" "$A/unidades.js" --bundle --format=iife --minify-syntax --outfile="$1/unidades.js" --log-level=warning
