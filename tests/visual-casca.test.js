// ── Guarda da migração visual (Parte 0 do plano docs/visual/plano.md) ──
// Executar (com o servidor estático na raiz: python3 -m http.server 5500):
//   npx playwright test tests/visual-casca.test.js
//   ATUALIZAR_BASE=1 npx playwright test tests/visual-casca.test.js   (regrava a linha de base)
//
// Abre AS 52 telas de mesa (todas as páginas que chamam gerarLayout) com um
// Supabase falso vazio (tests/fixtures/supabase-falso.js, usuário super_admin)
// e, em computador (1280 px) e celular (390 px), confere:
//   1. a casca desenhou: menu lateral (#sidebar) e barra de cima (.topbar);
//   2. NADA rola para o lado: largura do documento − largura da janela.
// Compara com tests/visual/linha-base.json (como as telas estavam ANTES da
// migração): tela que abria e parou de abrir reprova; tela que passa a
// transbordar MAIS que na linha de base reprova. Assim cada parte do plano
// pode mexer no menu, no tema e nas telas sem piorar nenhuma em silêncio.
//
// Fotos de cada tela ficam em tests/visual/saida/ (fora do git) para
// comparar antes × depois a olho. O teste NÃO compara pixel: com o banco
// vazio e bibliotecas de CDN bloqueadas, pixel seria só ruído.

const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { paginasDeMesa } = require('../scripts/inventario-visual.js')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

const DIR = path.join(__dirname, 'visual')
const ARQ_BASE = path.join(DIR, 'linha-base.json')
const SAIDA = path.join(DIR, 'saida')
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const ATUALIZAR = process.env.ATUALIZAR_BASE === '1'
const TOLERANCIA = 2   // px: arredondamento de sub-pixel entre execuções

const LARGURAS = [
  { nome: 'computador', viewport: { width: 1280, height: 800 } },
  { nome: 'celular', viewport: { width: 390, height: 844 } },
]
const PAGINAS = paginasDeMesa().map(f => path.basename(f, '.html'))
const linhaBase = fs.existsSync(ARQ_BASE) ? JSON.parse(fs.readFileSync(ARQ_BASE, 'utf8')) : {}
const resultado = {}

test.describe.configure({ mode: 'serial' })
test.setTimeout(60_000)

async function abrir(page, pagina) {
  // Tudo que não é deste servidor fica de fora (determinístico e rápido),
  // menos as fontes do design system: sem elas a foto não serve de comparação.
  await page.route('**/*', route => {
    const u = new URL(route.request().url())
    const local = u.origin === new URL(BASE).origin
    const fonte = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)
    if (local || fonte) return route.continue()
    // Leaflet e Chart.js de CDN vêm da cópia local dos testes: telas de mapa e de gráfico
    // montam como em produção (os plugins de Leaflet ficam de fora — a casca não depende deles).
    const vendor = /unpkg\.com\/leaflet@[^/]+\/dist\/leaflet\.(js|css)$/.test(u.href) ? 'leaflet.' + RegExp.$1
      : /chart\.js@[^/]+\/dist\/chart\.umd(\.min)?\.js$/.test(u.href) ? 'chart-4.5.1.umd.min.js' : null
    if (vendor) return route.fulfill({ path: path.join(__dirname, 'fixtures', 'vendor', vendor) })
    return route.abort()
  })
  await page.addInitScript({ path: FALSO })
  await page.goto(`${BASE}/pages/${pagina}.html`, { waitUntil: 'domcontentloaded' })
  const abriu = await page.locator('#sidebar').first().waitFor({ state: 'attached', timeout: 15_000 })
    .then(() => true, () => false)
  // deixa a página terminar o que faz sem rede (consultas vazias, gráficos sem dado)
  await page.waitForTimeout(800)
  return abriu
}

async function medir(page) {
  return page.evaluate(() => {
    const doc = document.documentElement
    const transborda = Math.max(0, Math.max(doc.scrollWidth, document.body.scrollWidth) - window.innerWidth)
    const visivel = sel => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
    return { transborda, topbar: visivel('.topbar') }
  })
}

for (const pagina of PAGINAS) {
  test(`casca e largura: ${pagina}`, async ({ browser }) => {
    resultado[pagina] = {}
    for (const l of LARGURAS) {
      const ctx = await browser.newContext({ viewport: l.viewport, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      const abriu = await abrir(page, pagina)
      const m = abriu ? await medir(page) : { transborda: 0, topbar: false }
      fs.mkdirSync(SAIDA, { recursive: true })
      await page.screenshot({ path: path.join(SAIDA, `${pagina}-${l.nome}.png`) }).catch(() => {})
      await ctx.close()

      resultado[pagina][l.nome] = { abre: abriu && m.topbar, transborda: m.transborda }
      if (ATUALIZAR) continue
      const antes = linhaBase[pagina]?.[l.nome]
      if (!antes) continue   // tela nova: entra na base na próxima atualização
      if (antes.abre) expect(abriu && m.topbar, `${pagina} (${l.nome}) deixou de desenhar menu/topo`).toBe(true)
      expect(m.transborda, `${pagina} (${l.nome}) passou a rolar mais para o lado (antes ${antes.transborda}px)`)
        .toBeLessThanOrEqual(antes.transborda + TOLERANCIA)
    }
  })
}

test.afterAll(() => {
  if (!ATUALIZAR) return
  const ordenado = Object.fromEntries(Object.keys(resultado).sort().map(k => [k, resultado[k]]))
  fs.mkdirSync(DIR, { recursive: true })
  fs.writeFileSync(ARQ_BASE, JSON.stringify(ordenado, null, 2) + '\n')
})
