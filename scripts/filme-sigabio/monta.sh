#!/bin/sh
# monta.sh <projeto> <node_modules com three e esbuild> [completa|curta] [em-pe]: junta imagens, dados e código do vídeo do Sigabio.
# O projeto já traz t/ (telas.js), sat/ (satelite.py), logos/, DMSans.ttf e, depois de gravada, voz/voz.mp3 e voz/palavras.json.
A=$(cd "$(dirname "$0")" && pwd); R="$A/../.."; P=$1; mkdir -p "$P/a" "$P/d"; cp "$P"/sat/uc*.webp "$P/a/"; cp "$P/sat/ucs.json" "$R/data/pesquisas/voo.json" "$P/d/"; cp "$R/data/pesquisas/voo/acre.webp" "$R/pwa/marca/mapa-nome.svg" "$R/pwa/marca/descricao.svg" "$P/DMSans.ttf" "$P/a/"
cp "$A/index.html" "$A/filme.css" "$P/"; cp "$P"/logos/logo*.png "$R/scripts/filme-pesquisa/"; python3 "$R/scripts/filme-pesquisa/unidades/logos.py" "$P/a" >/dev/null; rm -f "$R"/scripts/filme-pesquisa/logo*.png
node -e "const d=require('$R/tests/fixtures/organograma.js').dados().setores;require('fs').writeFileSync('$P/d/setores.json',JSON.stringify(d.map(({id,sigla,nome,pai})=>({id,sigla,nome,pai}))))"
if [ -f "$P/voz/palavras.json" ]; then python3 "$A/tempo.py" "$P/d" "${3:-completa}" "$P/voz/voz.mp3" "$P/voz/palavras.json"; else python3 "$A/tempo.py" "$P/d" "${3:-completa}"; fi
[ "$4" = em-pe ] && sed -i 's#<script src="filme.js">#<script>window.FORMATO={W:1080,H:1920};document.documentElement.className="pe";document.querySelectorAll("canvas").forEach(c=>{c.width=1080;c.height=1920})</script><script src="filme.js">#' "$P/index.html"
NODE_PATH="$2" "$2/.bin/esbuild" "$A/src/filme.js" --bundle --format=iife --minify-syntax --outfile="$P/filme.js" --log-level=warning
