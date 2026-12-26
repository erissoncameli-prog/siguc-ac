// ── SIGUC · Ajuda guiada nos apps de campo e no Portal do Pesquisador (fase 5) ──
// Executar: npx playwright test tests/ajuda-campo.test.js   (servidor estático na raiz, porta 5500)
// AJUDA_FOTOS=<pasta> guarda uma foto de cada passo.
//
// O QUE ESTE TESTE TRAVA
// 1. Conteúdo: alvo existe na página, ícone existe, até 8 passos.
// 2. Funciona sem internet e no APK: os arquivos estão no cache do service worker e nas listas dos builds nativos.
// 3. Na página real: botão de ajuda aparece só dentro do app (nunca no login), todo guia abre e vai até o fim em 390 px,
//    o botão não fica por cima da barra de baixo e fechar o guia não muda de tela nem apaga o que foi digitado.
// 4. Frota: cada perfil vê só os guias dele.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const VENDOR = path.join(__dirname, 'fixtures', 'vendor')
const RAIZ = path.join(__dirname, '..')
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8')
const catalogo = (arq, nome) => new Function('window', `${ler('js/' + arq)}; return ${nome}`)({})

const APPS = {
  brigadas: { pagina: 'brigada', arq: 'brigada-guias.js', cat: 'BRIGADA_GUIAS', nav: '#pill-nav', build: 'app',
    entrar: () => { App.brigadista = { id: 'b1', nome_completo: 'Pessoa de Teste' }; App.brigada = { nome: 'Brigada de Teste' }; return entrarHome() } },
  frota: { pagina: 'frota-app', arq: 'frota-guias.js', cat: 'FROTA_GUIAS', nav: '.fm-abas', build: 'app-frota', js: ['casca', 'motorista', 'solicitante', 'gestor'].map(x => `js/frota-${x}.js`) },
  socio: { pagina: 'socio-app', arq: 'socio-guias.js', cat: 'SOCIO_GUIAS', nav: '#pill-nav', entrar: () => { App.usuario = { id: 'u1', nome: 'Pessoa de Teste' }; return entrarHome() } },
  projetos: { pagina: 'projeto-campo', arq: 'projeto-campo-guias.js', cat: 'PROJETOS_GUIAS', nav: '#pill-nav', js: 'js/projeto-campo.js', entrar: () => { App.usuario = { id: 'u1', nome: 'Pessoa de Teste' }; return entrarHome() } },
  pesquisa: { pagina: 'pesquisa-campo', arq: 'pesquisa-campo-guias.js', cat: 'PESQUISA_GUIAS', nav: '#pill-nav', js: 'js/pesquisa-campo.js', entrar: () => { App.usuario = { id: 'u1', nome: 'Pessoa de Teste' }; return home() } },
}

test('conteúdo: alvos e ícones existem; arquivos no cache sem internet e nos builds nativos', () => {
  const icones = ler('js/config.js'), sw = ler('pwa/sw.js')
  const conferir = (cat, codigo, comIcone) => {
    expect(new Set(cat.guias.map(g => g.slug)).size).toBe(cat.guias.length)
    expect(cat.escopo).toMatch(/^[a-z0-9-]{3,40}$/)
    for (const g of cat.guias) {
      expect(g.passos.length, g.slug).toBeLessThanOrEqual(8)
      for (const p of g.passos) {
        if (comIcone) expect(icones, `ícone ${p.icone}`).toMatch(new RegExp(`['"]?${p.icone}['"]?\\s*:\\s*'`))
        if (!p.alvo) continue
        for (const m of p.alvo.matchAll(/[#.]([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)) expect(codigo, `${g.slug}: ${p.alvo}`).toContain(m[1] || (m[2] === 'data-tab' ? `['${m[3]}',` : m[3] ? `${m[2]}="${m[3]}"` : m[2]))
      }
    }
  }
  for (const [app, a] of Object.entries(APPS)) {
    conferir(catalogo(a.arq, a.cat), ler(`pages/${a.pagina}.html`) + [].concat(a.js || []).map(ler).join(''), true)
    const shell = sw.match(new RegExp(`\\n  ${app}: \\[([\\s\\S]*?)\\n  \\]`))[1]
    for (const f of ['/js/guia-app.js', '/css/guia-app.css', '/js/' + a.arq]) expect(shell, `${app}: ${f}`).toContain(`'${f}'`)
    if (a.build) for (const f of ['guia-app.js', 'guia-app.css', a.arq]) expect(ler(`${a.build}/scripts/build-www.mjs`), `${a.build}: ${f}`).toContain(f)
  }
  conferir(catalogo('portal-guias.js', 'PORTAL_GUIAS'), ler('pages/portal-pesquisador.html') + ler('pages/perfil-pesquisador.html'), false)
})

async function abrir(page, pagina, largura = 390, comSessao = true) {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.setViewportSize({ width: largura, height: 780 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.origin === new URL(BASE).origin) return r.continue()
    const f = /leaflet@1\.9\.4\/dist\/(leaflet\.(?:js|css))$/.exec(u.href)
    return f ? r.fulfill({ path: path.join(VENDOR, f[1]) }) : r.abort()
  })
  if (comSessao) await page.addInitScript({ path: FALSO })
  await page.goto(`${BASE}/pages/${pagina}.html`)
  return erros
}
// Login, senha ou PIN: o que o app mostrar primeiro, já parado
async function telaDeBloqueio(page) {
  await page.waitForFunction(() => document.querySelector('.lock:not([hidden]), .lock-screen:not([hidden])'), null, { timeout: 15000 })
  await page.waitForTimeout(400)
}
async function percorrer(page, nome) {
  const fotos = process.env.AJUDA_FOTOS
  const slugs = await page.evaluate(() => guiaCatalogo().guias.map(g => g.slug))
  for (const slug of slugs) {
    await page.evaluate(s => guiaAbrir(s), slug)
    const n = await page.evaluate(s => guiaCatalogo().guias.find(g => g.slug === s).passos.length, slug)
    for (let i = 0; i < n; i++) {
      const p = await page.locator('.guia-painel').boundingBox(), t = page.viewportSize()
      expect(p.x >= 0 && p.y >= 0 && p.x + p.width <= t.width && p.y + p.height <= t.height, `${slug} passo ${i + 1} fora da tela`).toBe(true)
      if (fotos) await page.screenshot({ path: `${fotos}/${nome}-${slug}-${i}.png` })
      await page.locator('[data-guia-prox]').click()
    }
    await expect(page.locator('.guia-lista')).toBeVisible()      // voltou para a lista, com o guia concluído
    await page.locator('.guia-fechar').click()
  }
  expect(await page.evaluate(() => guiaCatalogo().guias.every(g => guiaConcluido(g.slug)))).toBe(true)
}
async function botaoLivre(page, nav) {
  const f = await page.locator('#guia-fab').boundingBox(), n = await page.locator(nav).boundingBox()
  expect(f.y + f.height).toBeLessThanOrEqual(n.y)
}

for (const nome of ['brigadas', 'socio', 'projetos', 'pesquisa']) {
  test(`${nome}: ajuda dentro do app, todos os guias até o fim`, async ({ page }) => {
    const a = APPS[nome], erros = await abrir(page, a.pagina)
    await telaDeBloqueio(page)
    await expect(page.locator('#guia-fab')).toHaveCount(0)
    await page.evaluate(a.entrar)
    await page.evaluate(() => document.querySelectorAll('.lgpd-gate-ov, .lgpd-campo-ov').forEach(x => x.remove()))
    await expect(page.locator('#guia-fab')).toBeVisible()
    await expect(page.locator('#guia-convite')).toBeVisible()
    await botaoLivre(page, a.nav)
    if (process.env.AJUDA_FOTOS) await page.screenshot({ path: `${process.env.AJUDA_FOTOS}/${nome}-inicio.png` })
    await percorrer(page, nome)
    // Convite dispensado não volta; Configurações tem a Ajuda
    await page.locator('[data-guia-dispensar]').click()
    await expect(page.locator('#guia-convite')).toHaveCount(0)
    await page.locator(`${a.nav} [data-tela="tela-config"]`).click()
    await page.locator('#btn-ajuda').click()
    await expect(page.locator('.guia-lista')).toBeVisible()
    if (process.env.AJUDA_FOTOS) await page.screenshot({ path: `${process.env.AJUDA_FOTOS}/${nome}-lista.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect(erros).toEqual([])
  })
}

test('brigadas: ajuda no meio do registro destaca o campo e não apaga o que foi digitado', async ({ page }) => {
  await abrir(page, 'brigada')
  await telaDeBloqueio(page)
  await page.evaluate(APPS.brigadas.entrar)
  await page.evaluate(() => { mostrarTela('tela-form'); document.getElementById('f-obs').value = 'texto digitado' })
  await page.evaluate(() => guiaAbrir('registrar', { passo: 4 }))
  await expect(page.locator('.guia-spot')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#tela-form')).toBeVisible()
  await expect(page.locator('#f-obs')).toHaveValue('texto digitado')
  // rolando até o fim, o Salvar fica acima do botão de ajuda
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const s = await page.locator('#btn-salvar').boundingBox(), f = await page.locator('#guia-fab').boundingBox()
  expect(s.y + s.height).toBeLessThanOrEqual(f.y)
})

for (const modo of ['motorista', 'gestor', 'solicitante']) {
  test(`frota (${modo}): só os guias do perfil, até o fim`, async ({ page }) => {
    const erros = await abrir(page, 'frota-app', 390, false)
    await page.locator('#tela-login-frota').waitFor({ state: 'visible', timeout: 20000 })
    await expect(page.locator('#guia-fab')).toHaveCount(0)
    await page.evaluate(m => {
      document.getElementById('tela-login-frota').hidden = true
      _motorista = { id: 'm1', nome: 'Pessoa de Teste' }; _papeis = ['motorista', 'gestor']
      _usuario = { id: 'u1', nome_completo: 'Pessoa de Teste' }; _modoAtivo = m; _fmPronto = true
      montarShell(m); fmAba('inicio')
    }, modo)
    await expect(page.locator('#fm-conteudo [data-ajuda]')).toBeVisible()   // botão de ajuda no alto, nunca por cima do conteúdo
    const cat = catalogo('frota-guias.js', 'FROTA_GUIAS')
    expect(await page.evaluate(() => guiaCatalogo().guias.map(g => g.slug))).toEqual(cat.guias.filter(g => !g.modos || g.modos.includes(modo)).map(g => g.slug))
    if (process.env.AJUDA_FOTOS) await page.screenshot({ path: `${process.env.AJUDA_FOTOS}/frota-${modo}-inicio.png` })
    await percorrer(page, `frota-${modo}`)
    await page.locator('#fm-conteudo [data-ajuda]').click()
    await expect(page.locator('.guia-lista')).toBeVisible()
    await expect(page.locator('#guia-fab')).toHaveCount(0)
    expect(erros).toEqual([])
  })
}

for (const [pagina, largura] of [['portal-pesquisador', 1280], ['portal-pesquisador', 390], ['perfil-pesquisador', 390]]) {
  test(`${pagina} (${largura}px): guias até o fim`, async ({ page }) => {
    await abrir(page, pagina, largura)
    await page.waitForFunction(() => typeof portalGuiasIniciar === 'function')
    await page.waitForTimeout(500)
    await page.evaluate(() => { const l = document.getElementById('loading'); if (l) l.style.display = 'none'; portalGuiasIniciar() })
    await page.locator('#guia-fab').click()
    await expect(page.locator('.guia-item')).toHaveCount(3)
    if (process.env.AJUDA_FOTOS) await page.screenshot({ path: `${process.env.AJUDA_FOTOS}/${pagina}-${largura}-lista.png` })
    await page.locator('.guia-fechar').click()
    await percorrer(page, `${pagina}-${largura}`)
  })
}
