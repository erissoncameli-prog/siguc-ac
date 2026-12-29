// ── SIGUC Brigadas — monta o www/ do app nativo ───────────────
// Fonte única: os mesmos arquivos servidos em siguc-ac.vercel.app.
// Diferenças aplicadas para o app:
//   1. Supabase JS embarcado (sem CDN — funciona offline desde o 1º uso)
//   2. Fontes DM Sans / DM Mono / Fraunces embarcadas (sem Google Fonts)
//   3. Sem manifest PWA (o shell nativo substitui o service worker)

import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP  = dirname(dirname(fileURLToPath(import.meta.url)))   // app/
const RAIZ = dirname(APP)                                        // raiz do repo
const WWW  = join(APP, 'www')

rmSync(WWW, { recursive: true, force: true })
mkdirSync(join(WWW, 'css'),          { recursive: true })
mkdirSync(join(WWW, 'js'),           { recursive: true })
mkdirSync(join(WWW, 'vendor/fonts'), { recursive: true })

// ── JS compartilhado (idêntico ao site) ───────────────────────
for (const f of ['config.js', 'foto-otimizar.js', 'fotos-privadas.js', 'avatar-foto.js', 'foto-ajuste.js', 'pin-baralho.js', 'luz-nav.js', 'logo-justa.js', 'app-versao.js', 'guia-app.js', 'brigada-guias.js', 'lgpd.js', 'lgpd-campo.js', 'qrcode-generator.js', 'brigada-offline.js', 'brigada-sync.js', 'brigada-captura.js', 'brigada-area.js', 'brigada-fauna.js', 'brigada-participantes.js']) {
  cpSync(join(RAIZ, 'js', f), join(WWW, 'js', f))
}

// ── Mascote (faixa institucional, telas de bloqueio e vídeo) ──
mkdirSync(join(WWW, 'pwa/icons'), { recursive: true })
cpSync(join(RAIZ, 'pwa/icons/mascote.png'), join(WWW, 'pwa/icons/mascote.png'))
cpSync(join(RAIZ, 'pwa/icons/mascote-copa.png'), join(WWW, 'pwa/icons/mascote-copa.png'))
cpSync(join(RAIZ, 'pwa/icons/cbmac.jpg'), join(WWW, 'pwa/icons/cbmac.jpg'))
cpSync(join(RAIZ, 'pwa/mascote-video.mp4'), join(WWW, 'pwa/mascote-video.mp4'))

// ── Figuras da fauna amazônica (seletor de classe) ────────────
mkdirSync(join(WWW, 'pwa/icons/fauna'), { recursive: true })
for (const f of ['mamifero', 'ave', 'reptil', 'anfibio', 'peixe', 'invertebrado']) {
  cpSync(join(RAIZ, `pwa/icons/fauna/${f}.png`), join(WWW, `pwa/icons/fauna/${f}.png`))
}

// ── Municípios do Acre (município no card de GPS, offline) ────
mkdirSync(join(WWW, 'data'), { recursive: true })
cpSync(join(RAIZ, 'data/municipios_acre.geojson'), join(WWW, 'data/municipios_acre.geojson'))

// ── CSS (remove @import do Google Fonts — fontes são locais) ──
let css = readFileSync(join(RAIZ, 'css', 'brigada.css'), 'utf8')
css = css.replace(/@import url\('https:\/\/fonts\.googleapis\.com[^']*'\);?\n?/g, '')
writeFileSync(join(WWW, 'css', 'brigada.css'), css)
cpSync(join(RAIZ, 'css', 'avatar-foto.css'), join(WWW, 'css', 'avatar-foto.css'))
cpSync(join(RAIZ, 'css', 'foto-ajuste.css'), join(WWW, 'css', 'foto-ajuste.css'))
cpSync(join(RAIZ, 'css', 'pin-baralho.css'), join(WWW, 'css', 'pin-baralho.css'))
cpSync(join(RAIZ, 'css', 'luz-nav.css'), join(WWW, 'css', 'luz-nav.css'))
cpSync(join(RAIZ, 'css', 'logos-app.css'), join(WWW, 'css', 'logos-app.css'))
cpSync(join(RAIZ, 'css', 'barra-vidro.css'), join(WWW, 'css', 'barra-vidro.css'))
cpSync(join(RAIZ, 'css', 'guia-app.css'), join(WWW, 'css', 'guia-app.css'))

// ── Vendor: Supabase UMD + fontes ──────────────────────────────
cpSync(join(APP, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), join(WWW, 'vendor/supabase.js'))

const FONTES = [
  ['@fontsource/dm-sans',  'dm-sans',  'DM Sans',  [400, 500, 600, 700]],
  ['@fontsource/dm-mono',  'dm-mono',  'DM Mono',  [400, 500]],
  ['@fontsource/fraunces', 'fraunces', 'Fraunces', [700]],
]
let fontsCss = '/* Fontes embarcadas — geradas por build-www.mjs */\n'
for (const [pkg, slug, familia, pesos] of FONTES) {
  for (const peso of pesos) {
    const arquivo = `${slug}-latin-${peso}-normal.woff2`
    cpSync(join(APP, 'node_modules', pkg, 'files', arquivo), join(WWW, 'vendor/fonts', arquivo))
    fontsCss += `@font-face{font-family:'${familia}';font-style:normal;font-weight:${peso};font-display:swap;src:url('/vendor/fonts/${arquivo}') format('woff2')}\n`
  }
}
writeFileSync(join(WWW, 'vendor/fonts.css'), fontsCss)

// ── HTML: brigada.html → index.html com rewrites do app ───────
let html = readFileSync(join(RAIZ, 'pages', 'brigada.html'), 'utf8')

const rewrites = [
  // manifest PWA não se aplica dentro do shell nativo
  [/\s*<link rel="manifest"[^>]*>/, ''],
  // Google Fonts → fontes locais
  [/\s*<link rel="preconnect"[^>]*fonts\.googleapis\.com[^>]*>/, ''],
  [/<link href="https:\/\/fonts\.googleapis\.com[^"]*"[^>]*>/, '<link rel="stylesheet" href="/vendor/fonts.css">'],
  // Supabase CDN → bundle embarcado
  [/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2"[^>]*>/, '<script src="/vendor/supabase.js">'],
]
for (const [padrao, sub] of rewrites) {
  if (!padrao.test(html)) {
    console.error(`ERRO: padrão não encontrado em brigada.html: ${padrao}`)
    process.exit(1)
  }
  html = html.replace(padrao, sub)
}

// Carimbo de versão (exibido na tela Config do app)
const versao = process.env.APP_VERSION_NAME ?? 'dev'
html = html.replace('</head>', `<script>window.BRIGADA_BUILD='v${versao} (app)'</script>\n</head>`)

writeFileSync(join(WWW, 'index.html'), html)

// ── Sanidade ───────────────────────────────────────────────────
for (const f of ['index.html', 'vendor/supabase.js', 'vendor/fonts.css', 'css/brigada.css', 'css/avatar-foto.css', 'css/foto-ajuste.css', 'css/pin-baralho.css', 'css/luz-nav.css', 'css/logos-app.css', 'css/barra-vidro.css', 'css/guia-app.css', 'js/config.js', 'js/avatar-foto.js', 'js/foto-ajuste.js', 'js/pin-baralho.js', 'js/luz-nav.js', 'js/logo-justa.js', 'js/app-versao.js']) {
  if (!existsSync(join(WWW, f))) { console.error(`ERRO: faltando www/${f}`); process.exit(1) }
}
const idxFinal = readFileSync(join(WWW, 'index.html'), 'utf8')
// Todo <script src="/js/…"> referenciado precisa ter sido embarcado — senão
// vira 404 silencioso na WebView e a funcionalidade morre em campo (ex.: o
// "Medir área" quando brigada-area.js ficou de fora da lista de cópia, ou a
// tela toda em branco quando lgpd.js/lgpd-campo.js ficaram de fora).
for (const m of idxFinal.matchAll(/<script src="\/js\/([^"]+)"/g)) {
  if (!existsSync(join(WWW, 'js', m[1]))) {
    console.error(`ERRO: index.html referencia /js/${m[1]}, mas o arquivo não foi embarcado (adicione à lista de cópia)`)
    process.exit(1)
  }
}
if (/cdn\.jsdelivr|fonts\.googleapis/.test(idxFinal)) {
  console.error('ERRO: index.html ainda referencia CDN externo')
  process.exit(1)
}
console.log('www/ montado com sucesso (offline-first, sem CDN).')
