// ── Visual do DIMA — Parte 1: base de cores (css/mesa.css) e tema (js/tema.js) ──
// Executar: npx playwright test tests/mesa-tema.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE GUARDA TRAVA
// 1. O tema já está no <html> ANTES de o corpo pintar (sem piscar branco no escuro).
// 2. Contraste mínimo (WCAG AA) de texto, botões, selos e avisos NOS DOIS temas —
//    medido no navegador a partir da cor calculada, não lido do CSS.
// 3. Fora de body.mesa nada muda: a página que ainda não foi convertida fica igual,
//    mesmo com o tema escuro escolhido.
// 4. O menu lateral (.sidebar) fica fora do escopo dos tokens.
// 5. Seletor Claro | Escuro: grava, pinta, marca aria-pressed, avisa quem ouve e
//    repinta as OUTRAS abas (evento storage).
// 6. Pergunta da 1ª visita: aparece só sem escolha e só em body.mesa; Esc e
//    "Continuar" fecham e gravam; foco preso na janela.
// 7. Dentro da mesa a fonte é DM Sans (Fraunces só no nome do menu).

const { test, expect } = require('@playwright/test')
const fs = require('node:fs')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const URL_H = `${BASE}/tests/fixtures/mesa-harness.html`
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

async function abrir(page, tema) {
  await page.route('**/fonts.googleapis.com/**', r => r.abort())
  if (tema) await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  await page.goto(URL_H)
}

// razão de contraste do texto do elemento contra o fundo efetivo (sobe pelos pais;
// fundo translúcido é composto sobre o de baixo)
async function contraste(page, sel) {
  return page.evaluate(sel => {
    const rgba = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1] }
    const sobre = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1)
    const el = document.querySelector(sel)
    const pilha = []
    for (let n = el; n; n = n.parentElement) pilha.push(rgba(getComputedStyle(n).backgroundColor))
    let fundo = [255, 255, 255, 1]
    for (let i = pilha.length - 1; i >= 0; i--) fundo = sobre(pilha[i], fundo)
    const cor = sobre(rgba(getComputedStyle(el).color), fundo)
    const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
    const [a, b] = [lum(cor), lum(fundo)].sort((x, y) => y - x)
    return +((a + 0.05) / (b + 0.05)).toFixed(2)
  }, sel)
}

const fundo = (page, sel) => page.evaluate(s => getComputedStyle(document.querySelector(s)).backgroundColor, sel)

test('o tema já está no <html> antes de o corpo pintar', async ({ page }) => {
  await abrir(page)
  expect(await page.evaluate(() => window.__temaNoInicio)).toBe('claro')       // padrão = claro

  const p2 = await page.context().newPage()
  await abrir(p2, 'escuro')
  expect(await p2.evaluate(() => window.__temaNoInicio)).toBe('escuro')
  expect(await fundo(p2, '.main-content')).toBe('rgb(11, 18, 14)')
  expect(await p2.evaluate(() => document.querySelector('meta[name=theme-color]').content)).toBe('#0B120E')
})

for (const tema of ['claro', 'escuro']) {
  test(`contraste mínimo no tema ${tema}`, async ({ page }) => {
    await abrir(page, tema)
    const casos = {
      '#t1': 7, '#t2': 4.5, '#t3': 3,                       // texto, secundário, terciário (só rótulo/placeholder)
      '#titulo': 7, '#th': 4.5, '#td': 4.5,
      '#bp': 4.5, '#bs': 4.5, '#bd': 4.5, '#in': 4.5,
      '#bg-verde': 4.5, '#bg-teal': 4.5, '#bg-blue': 4.5, '#bg-ouro': 4.5, '#bg-erro': 4.5, '#bg-roxo': 4.5, '#bg-cinza': 4.5, '#bg-critica': 4.5,
      '#kpi-v': 3,                                            // número grande do topo (texto grande: 3:1)
      '#al-w': 4.5, '#al-d': 4.5, '#al-s': 4.5, '#al-i': 4.5,
    }
    const falhas = []
    for (const [sel, min] of Object.entries(casos)) {
      const c = await contraste(page, sel)
      if (c < min) falhas.push(`${sel} ${c} < ${min}`)
    }
    expect(falhas, `contraste abaixo do mínimo no tema ${tema}`).toEqual([])
  })
}

test('fora de body.mesa nada muda, mesmo com o tema escuro', async ({ page }) => {
  await abrir(page, 'escuro')
  const comMesa = await fundo(page, '#card')
  expect(comMesa).toBe('rgb(19, 28, 23)')
  await page.evaluate(() => document.body.classList.remove('mesa'))
  expect(await fundo(page, '#card')).toBe('rgb(255, 255, 255)')                 // .card do global.css
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#card')).getPropertyValue('--branco').trim())).toBe('#FFFFFF')
  expect(await fundo(page, '.topbar')).toBe('rgb(255, 255, 255)')
})

test('o menu lateral fica fora do escopo dos tokens', async ({ page }) => {
  await abrir(page, 'escuro')
  const fora = await page.evaluate(() => getComputedStyle(document.querySelector('#sb')).getPropertyValue('--sup').trim())
  expect(fora).toBe('')
  const dentro = await page.evaluate(() => getComputedStyle(document.querySelector('#card')).getPropertyValue('--sup').trim())
  expect(dentro).toBe('#131C17')
})

test('todo selo tingido tem fundo visível (token que aponta para si mesmo anula a cor)', async ({ page }) => {
  for (const tema of ['claro', 'escuro']) {
    await abrir(page, tema)
    const sem = await page.evaluate(() => [...document.querySelectorAll('.badge')]
      .filter(b => /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(b).backgroundColor)).map(b => b.id))
    expect(sem, `selos sem fundo no tema ${tema}`).toEqual([])
  }
})

for (const tema of ['claro', 'escuro']) test(`botão desligado não parece ligado, e o que está em espera mantém a cor (${tema})`, async ({ page }) => {
  await abrir(page, tema)
  const cor = id => page.evaluate(id => { const c = getComputedStyle(document.getElementById(id)); return c.backgroundColor + c.color }, id)
  await page.addStyleTag({ content: '*{transition:none!important}' })
  for (const id of ['bp', 'bs', 'bd']) {
    const ligado = await cor(id)
    await page.evaluate(id => { document.getElementById(id).disabled = true }, id)
    expect(await cor(id), id).not.toBe(ligado)
  }
  const fundo = id => page.evaluate(id => getComputedStyle(document.getElementById(id)).backgroundColor, id)
  expect(await fundo('bp')).toBe(await fundo('bd'))
  await page.evaluate(() => document.getElementById('bp').classList.add('carregando'))
  expect(await fundo('bp')).not.toBe(await fundo('bd'))
})

test('janela no <body> (fora da página) também segue o tema', async ({ page }) => {
  await abrir(page, 'escuro')
  expect(await fundo(page, '#modal-caixa')).toBe('rgb(19, 28, 23)')
})

test('seletor Claro | Escuro grava, pinta, avisa e repinta as outras abas', async ({ page, context }) => {
  await abrir(page)
  const outra = await context.newPage()
  await outra.goto(URL_H)
  await page.evaluate(() => {
    document.getElementById('slot-tema').innerHTML = SigucTema.seletorHTML()
    window.__mudou = []
    SigucTema.aoMudar(t => window.__mudou.push(t))
  })
  await expect(page.locator('.mesa-tema [data-tema="claro"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.mesa-tema [data-tema="escuro"]').click()
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe('escuro')
  expect(await page.evaluate(() => localStorage.getItem('siguc_tema'))).toBe('escuro')
  await expect(page.locator('.mesa-tema [data-tema="escuro"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.mesa-tema [data-tema="claro"]')).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => window.__mudou)).toEqual(['escuro'])
  await expect.poll(() => outra.evaluate(() => document.documentElement.dataset.tema)).toBe('escuro')
  expect(await fundo(outra, '#card')).toBe('rgb(19, 28, 23)')
})

test('pergunta da 1ª visita: só sem escolha, foco preso, Esc e Continuar gravam', async ({ page }) => {
  await abrir(page)
  const r = page.evaluate(() => SigucTema.perguntar())
  const janela = page.locator('#mesa-escolha')
  await expect(janela).toBeVisible()
  await expect(page.locator('[data-op="claro"]')).toBeFocused()
  // Tab preso: do último volta ao primeiro
  await page.locator('[data-ok]').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-op="claro"]')).toBeFocused()
  await page.locator('[data-op="escuro"]').click()
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe('escuro')
  await page.locator('[data-ok]').click()
  expect(await r).toBe('escuro')
  await expect(janela).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('siguc_tema'))).toBe('escuro')

  // já escolhido: não pergunta de novo
  expect(await page.evaluate(() => SigucTema.perguntar())).toBe('escuro')
  await expect(janela).toHaveCount(0)

  // Esc também fecha e grava o que estiver marcado
  await page.evaluate(() => localStorage.removeItem('siguc_tema'))
  const r2 = page.evaluate(() => SigucTema.perguntar())
  await expect(janela).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await r2).toBe('escuro')
  await expect(janela).toHaveCount(0)
})

test('pergunta da 1ª visita não aparece fora de body.mesa', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => document.body.classList.remove('mesa'))
  expect(await page.evaluate(() => SigucTema.perguntar())).toBe('claro')
  await expect(page.locator('#mesa-escolha')).toHaveCount(0)
})

test('dentro da mesa a fonte é DM Sans (nunca Fraunces), inclusive no número do topo', async ({ page }) => {
  await abrir(page)
  const f = await page.evaluate(() => ({
    kpi: getComputedStyle(document.querySelector('#kpi-v')).fontFamily,
    display: getComputedStyle(document.querySelector('#card')).getPropertyValue('--font-display'),
    tabular: getComputedStyle(document.querySelector('#kpi-v')).fontVariantNumeric,
  }))
  expect(f.kpi).toMatch(/DM Sans/)
  expect(f.kpi).not.toMatch(/Fraunces/)
  expect(f.display).not.toMatch(/Fraunces/)
  expect(f.tabular).toBe('tabular-nums')
})

test('ilha clara: .mesa-claro e mapa Leaflet ficam claros no tema escuro (mapa e papel não escurecem)', async ({ page }) => {
  await abrir(page, 'escuro')
  const r = await page.evaluate(() => {
    const main = document.querySelector('.main-content')
    const ilha = document.createElement('div'); ilha.className = 'mesa-claro'
    const mapa = document.createElement('div'); mapa.className = 'leaflet-container'
    const solto = document.createElement('div')
    main.append(ilha, mapa, solto)
    const v = (el, n) => getComputedStyle(el).getPropertyValue(n).trim()
    return { ilha: v(ilha, '--branco'), mapa: v(mapa, '--sup'), solto: v(solto, '--sup'), txt: v(ilha, '--cinza-900') }
  })
  expect(r.ilha.toUpperCase()).toBe('#FFFFFF')
  expect(r.mapa.toUpperCase()).toBe('#FFFFFF')
  expect(r.txt.toUpperCase()).toBe('#0E1A13')
  expect(r.solto.toUpperCase()).toBe('#131C17')   // fora da ilha segue escuro
})

test('gaveta (.mesa-ov.mesa-gaveta) tem fundo de superfície, não o véu translúcido das janelas', async ({ page }) => {
  for (const [tema, cor] of [['claro', 'rgb(255, 255, 255)'], ['escuro', 'rgb(19, 28, 23)']]) {
    await abrir(page, tema)
    const r = await page.evaluate(() => {
      const g = document.createElement('div'); g.className = 'mesa-ov mesa-gaveta'
      const v = document.createElement('div'); v.className = 'mesa-ov'
      document.body.append(g, v)
      const c = el => getComputedStyle(el)
      return { gaveta: c(g).backgroundColor, blur: c(g).backdropFilter, veu: c(v).backgroundColor }
    })
    expect(r.gaveta, `gaveta no tema ${tema}`).toBe(cor)
    expect(r.blur).toBe('none')
    expect(r.veu).toBe('rgba(6, 14, 10, 0.45)')   // janela comum segue com o véu
  }
})

test('gavetas das telas convertidas levam .mesa-gaveta', async () => {
  const dir = require('path').join(__dirname, '..', 'pages')
  const faltam = []
  for (const arq of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(require('path').join(dir, arq), 'utf8')
    for (const m of html.matchAll(/class="([^"]*\bmesa-ov\b[^"]*)"/g)) {
      if (/gaveta|painel|detalhe|drawer/.test(m[1]) && !/\bmesa-gaveta\b/.test(m[1]) && !/overlay|sombra|modal-bg/.test(m[1])) faltam.push(`${arq}: ${m[1]}`)
    }
  }
  expect(faltam).toEqual([])
})
