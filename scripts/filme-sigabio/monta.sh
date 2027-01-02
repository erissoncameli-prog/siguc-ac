#!/bin/sh
# monta.sh <projeto> <node_modules com three e esbuild>: junta imagens, dados e código do vídeo do Sigabio. O projeto já traz t/ (telas.js), sat/ (satelite.py), logos/ e DMSans.ttf.
A=$(cd "$(dirname "$0")" && pwd); R="$A/../.."; P=$1; mkdir -p "$P/a" "$P/d"; cp "$P"/sat/uc*.webp "$P/a/"; cp "$P/sat/ucs.json" "$R/data/pesquisas/voo.json" "$P/d/"; cp "$R/data/pesquisas/voo/acre.webp" "$R/pwa/marca/mapa-nome.svg" "$R/pwa/marca/descricao.svg" "$P/DMSans.ttf" "$P/a/"
cp "$A/index.html" "$A/filme.css" "$P/"; cp "$P"/logos/logo*.png "$R/scripts/filme-pesquisa/"; python3 "$R/scripts/filme-pesquisa/unidades/logos.py" "$P/a" >/dev/null; rm -f "$R"/scripts/filme-pesquisa/logo*.png
node -e "const d=require('$R/tests/fixtures/organograma.js').dados().setores;require('fs').writeFileSync('$P/d/setores.json',JSON.stringify(d.map(({id,sigla,nome,pai})=>({id,sigla,nome,pai}))))"
[ -f "$P/palavras.json" ] && python3 "$A/tempo.py" "$P/d" "$P/palavras.json" || python3 "$A/tempo.py" "$P/d"
NODE_PATH="$2" "$2/.bin/esbuild" "$A/src/filme.js" --bundle --format=iife --minify-syntax --outfile="$P/filme.js" --log-level=warning
