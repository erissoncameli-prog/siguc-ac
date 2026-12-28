// ── Barra de botões dos 4 apps de campo (css/barra-vidro.css) ──
// Executar: npx playwright test tests/barra-vidro.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA, na página real de cada app
// 1. Todo botão é um CÍRCULO, do mesmo tamanho nos quatro apps, e a luz também para em círculo. O nome cabe dentro dele.
// 2. A barra tem a mesma altura e a mesma distância do pé da tela nos quatro.
// 3. É vidro: a cor do que passa atrás aparece. E a letra branca continua legível sobre qualquer fundo.
// 4. A barra inteira responde ao toque.
// 5. O arquivo está no cache de cada app e no build do Android.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const RAIZ = path.join(__dirname, '..')
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8')
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')

const APPS = {
  brigadas: { pagina: 'brigada', build: 'app', entrar: () => { App.brigadista = { id: 'b1', nome_completo: 'Pessoa de Teste' }; App.brigada = { nome: 'Brigada de Teste' }; return entrarHome() } },
  biomonitor: { pagina: 'biomonitor', build: 'app-biomonitor', entrar: async () => { await bioOfflineInit(); BioApp.monitor = { id: 'm1', nome_completo: 'Pessoa de Teste', grupo_id: 'g1', grupo_nome: 'Grupo de Teste' }; BioApp._avisoCampoFeito = true; await bioEntrarNaHome() } },
  frota: { pagina: 'frota-app', build: 'app-frota', semSessao: true, entrar: () => { document.getElementById('tela-login-frota').hidden = true; _usuario = { id: 'u1', nome_completo: 'Pessoa de Teste' }; _papeis = ['gestor']; _modoAtivo = 'gestor'; montarShell('gestor'); fmAba('inicio') } },
  agua: { pagina: 'agua-app', build: 'app-agua', entrar: async () => { await aOfflineInit(); App.coletor = { id: 'c1', nome_completo: 'Pessoa de Teste' }; App.pontos = []; await entrarHome() } },
}

async function abrir(page, app, largura = 393) {
  await page.setViewportSize({ width: largura, height: 780 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.origin !== new URL(BASE).origin) return r.abort()
    return u.pathname === '/api/env' ? r.fulfill({ json: { supabaseUrl: 'https://stub.supabase.co', supabaseKey: 'k' } }) : r.continue()
  })
  if (!app.semSessao) await page.addInitScript({ path: FALSO })
  await page.goto(`${BASE}/pages/${app.pagina}.html`)
  await page.waitForFunction(() => [...document.querySelectorAll('.lock:not([hidden]), .lock-screen:not([hidden]), .fm-login-tela:not([hidden]), .bio-lock-screen:not([hidden]), #tela-login, #tela-bloqueio')].some(e => e.checkVisibility()), null, { timeout: 15000 })
  await page.waitForTimeout(400)
  await page.evaluate(app.entrar)
  await page.locator('.barra-vidro').waitFor()
  await page.evaluate(() => document.querySelectorAll('.lgpd-gate-ov, .lgpd-campo-ov, #guia-convite, #guia-fab, #guia-fab-balao, .video-mascote-overlay').forEach(x => x.remove()))
}

// Botões, nomes, luz e barra, medidos no navegador
const medir = page => page.evaluate(() => {
  const nav = document.querySelector('.barra-vidro'), n = nav.getBoundingClientRect(), luz = nav.querySelector('.luz-nav-nucleo')
  const botoes = [...nav.querySelectorAll('button')].map(b => {
    const r = b.getBoundingClientRect(), s = b.querySelector('span:not([class])'), v = { nome: s?.textContent || '', w: r.width, h: r.height, raio: parseFloat(getComputedStyle(b).borderRadius), dentro: true }
    if (s) {
      const g = document.createRange(); g.selectNodeContents(s); const t = g.getBoundingClientRect(), px = parseFloat(getComputedStyle(s).fontSize)
      // Da altura da maiúscula até a linha de base; os cantos precisam ficar dentro do círculo, com 1 px de sobra da luz.
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, meio = t.top + t.height / 2
      v.dentro = [t.left, t.right].every(x => [meio - px * .36, meio + px * .36].every(y => Math.hypot(x - cx, y - cy) <= r.width / 2 - 1))
    }
    return v
  })
  return { altura: n.height, pe: innerHeight - n.bottom, esq: n.left, dir: innerWidth - n.right, botoes, luz: [+luz.getAttribute('width'), +luz.getAttribute('height')], rola: document.documentElement.scrollWidth - innerWidth }
})

test('nos quatro apps: círculos do mesmo tamanho, barra na mesma altura, nome dentro do círculo', async ({ browser }) => {
  test.setTimeout(90000)
  const tudo = await Promise.all(Object.entries(APPS).map(async ([nome, app]) => {
    const c = await browser.newContext(), p = await c.newPage()
    await abrir(p, app); const m = await medir(p); await c.close(); return [nome, m]
  }))
  for (const [nome, m] of tudo) {
    expect(m.altura, nome).toBe(70); expect(m.pe, nome).toBe(12); expect(m.rola, nome).toBeLessThanOrEqual(0)
    expect(Math.abs(m.luz[0] - m.luz[1]), `${nome}: luz`).toBeLessThan(.5)
    for (const b of m.botoes) {
      expect(Math.abs(b.w - b.h), `${nome}: ${b.nome} não é círculo`).toBeLessThan(.1)
      expect(Math.abs(b.w - 60), `${nome}: ${b.nome} de tamanho diferente`).toBeLessThan(1)
      expect(b.dentro, `${nome}: "${b.nome}" passa do círculo`).toBe(true)
    }
  }
})

for (const [nome, app] of Object.entries(APPS)) {
  test(`${nome}: em tela de 320 px tudo cabe, continua redondo e a barra inteira responde ao toque`, async ({ page }) => {
    await abrir(page, app, 320)
    const m = await medir(page)
    expect(m.rola).toBeLessThanOrEqual(0); expect(m.esq).toBeGreaterThanOrEqual(8); expect(m.dir).toBeGreaterThanOrEqual(8)
    for (const b of m.botoes) { expect(Math.abs(b.w - b.h)).toBeLessThan(.1); expect(b.w).toBeGreaterThanOrEqual(44); expect(b.dentro, b.nome).toBe(true) }
    expect(await page.evaluate(() => {
      const nav = document.querySelector('.barra-vidro'), n = nav.getBoundingClientRect(), fora = []
      const bs = [...nav.querySelectorAll('button')].map(b => ({ b, x: b.getBoundingClientRect().left + b.offsetWidth / 2 }))
      for (let x = n.left + 12; x < n.right - 12; x += 4) for (const y of [n.top + 12, n.top + 35, n.bottom - 12]) {
        const e = document.elementFromPoint(x, y)?.closest('.barra-vidro > button')
        const perto = Math.min(...bs.map(o => Math.abs(o.x - x)))
        if (!e || Math.abs(bs.find(o => o.b === e).x - x) > perto + 6) fora.push(`${Math.round(x)},${Math.round(y)}`)
      }
      return fora
    })).toEqual([])
  })

  test(`${nome}: é vidro, e a letra se lê sobre qualquer fundo`, async ({ page }) => {
    await abrir(page, app)
    await page.addStyleTag({ content: '.barra-vidro > button > *, .luz-nav-svg { visibility: hidden !important } #fundo-teste { position: fixed; inset: 0; z-index: 990 }' })
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="fundo-teste"></div>'))
    const r = await page.locator('.barra-vidro').boundingBox()
    // faixa onde ficam os nomes, sem o botão de ação (letra escura sobre cor cheia)
    const ler = async cor => {
      await page.evaluate(c => { document.getElementById('fundo-teste').style.background = c }, cor); await page.waitForTimeout(80)
      const png = await page.screenshot({ clip: { x: r.x + 8, y: r.y + 20, width: r.width - 16, height: 34 } })
      return page.evaluate(async ([u, acao]) => {
        const i = new Image(); i.src = u; await i.decode()
        const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0)
        const lum = c => { const [a, b, d] = [...c].slice(0, 3).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * a + .7152 * b + .0722 * d }
        let pior = 99, soma = [0, 0, 0], n = 0
        for (let x = 0; x < i.width; x += 3) { if (acao && x > acao[0] && x < acao[1]) continue; for (let y = 0; y < i.height; y += 3) { const c = g.getImageData(x, y, 1, 1).data; pior = Math.min(pior, 1.05 / (lum(c) + .05)); soma = soma.map((s, q) => s + c[q]); n++ } }
        return { pior, media: soma.map(s => Math.round(s / n)) }
      }, ['data:image/png;base64,' + png.toString('base64'), await page.evaluate(() => { const b = document.querySelector('.bv-acao'), q = document.querySelector('.barra-vidro').getBoundingClientRect(); if (!b) return null; const t = b.getBoundingClientRect(); return [t.left - q.left - 14, t.right - q.left] })])
    }
    for (const cor of ['#ffffff', '#ef5b3c', '#ffd54a', '#7be0ae', '#7dd3fc', '#000000']) expect((await ler(cor)).pior, `sobre ${cor}`).toBeGreaterThanOrEqual(4.5)
    const quente = (await ler('#ff2a00')).media, frio = (await ler('#0040ff')).media
    expect(quente[0] - frio[0], 'o vermelho de trás não atravessa').toBeGreaterThan(15)
    expect(frio[2] - quente[2], 'o azul de trás não atravessa').toBeGreaterThan(15)
  })
}

test('o arquivo da barra está na página, no cache e no build do Android de cada app', () => {
  const sw = ler('pwa/sw.js')
  for (const [nome, a] of Object.entries(APPS)) {
    expect(ler(`pages/${a.pagina}.html`), nome).toContain('css/barra-vidro.css')
    expect(sw.match(new RegExp(`\\n  ${nome}: \\[([\\s\\S]*?)\\n  \\]`))[1], nome).toContain("'/css/barra-vidro.css'")
    expect(ler(`${a.build}/scripts/build-www.mjs`), nome).toContain('barra-vidro.css')
  }
})
