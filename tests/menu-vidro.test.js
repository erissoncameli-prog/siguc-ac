// ── Visual do DIMA — Parte 2: menu de vidro, cores do menu, trilho e topo ──
// Executar: npx playwright test tests/menu-vidro.test.js   (servidor estático na raiz, porta 5500)
//
// Páginas REAIS (dashboard, usuarios…) com o Supabase falso de tests/fixtures/supabase-falso.js.
//
// O QUE ESTE GUARDA TRAVA
// 1. Sem escolha, o menu nasce "Verde da marca" (decisão de 19/12/2026) e a cor de destaque
//    (--acao-*) acompanha. A cor escolhida vale ANTES de o menu aparecer (sem piscar a padrão).
// 2. Texto do menu legível (≥ 4,5:1) nas 6 cores, inclusive o item ativo na aba.
// 3. Trilho: recolhe para 72 px, o conteúdo acompanha, rótulos somem mas ficam no title,
//    o acordeão de grupos continua abrindo, e a escolha vale antes do 1º desenho.
//    No celular o trilho não se aplica.
// 4. Menu da conta (foto no topo): abre, foco no 1º item, Esc fecha e devolve o foco,
//    clique fora fecha.
// 5. Seletor Claro | Escuro só aparece em tela com body.mesa (as demais não mudariam).
// 6. Prévia do menu na troca de tela: só da mesma pessoa, já no 1º quadro, e sai quando o
//    menu de verdade chega (com o item da página nova ativo).
// 7. Barra de cima não passa da largura do celular, mesmo com título comprido.

const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const UID = '00000000-0000-4000-8000-000000000001'

async function preparar(page, { local = {}, sessao = false, mesa = false } = {}) {
  await page.route('**/*', route => {
    const u = new URL(route.request().url())
    if (u.origin === new URL(BASE).origin) {
      // simula uma tela já convertida (Parte 4): body.mesa + js/tema.js no <head>
      if (mesa && u.pathname.endsWith('/pages/dashboard.html')) {
        return route.fetch().then(r => r.text()).then(html => route.fulfill({
          contentType: 'text/html',
          body: html.replace('</head>', '<link rel="stylesheet" href="../css/mesa.css"><script src="../js/tema.js"></script></head>')
                    .replace('<body>', '<body class="mesa">'),
        }))
      }
      return route.continue()
    }
    return route.abort()
  })
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(([loc, sessao, uid]) => {
    // tema já escolhido: telas da mesa (Visão Geral desde a Onda B) perguntam o tema na 1ª visita
    // (siguc_tema: null = sem escolha, para o teste da pergunta)
    if (!('siguc_tema' in loc)) localStorage.setItem('siguc_tema', 'claro')
    for (const [k, v] of Object.entries(loc)) if (v !== null) localStorage.setItem(k, v)
    // sessão como o supabase-js grava (sessionStorage): é dela que sai o "de quem é" a prévia
    if (sessao) sessionStorage.setItem('sb-falso-auth-token', JSON.stringify({ user: { id: sessao === true ? uid : sessao } }))
    // o que o <html> e a página tinham no instante em que o menu de verdade apareceu
    new MutationObserver((_, mo) => {
      if (!document.getElementById('sidebar')) return
      mo.disconnect()
      window.__noMenu = {
        cor: document.documentElement.getAttribute('data-menu-cor'),
        trilho: document.documentElement.classList.contains('sb-trilho'),
      }
    }).observe(document, { childList: true, subtree: true })
    // a prévia entrou na página ANTES do menu de verdade? (com o banco falso o menu chega
    // muito rápido e a prévia sai logo — por isso se registra a entrada, não o estado no fim)
    window.__previaNoInicio = false
    new MutationObserver((_, mo) => {
      if (document.getElementById('sidebar-previa') && !document.getElementById('sidebar')) { window.__previaNoInicio = true; mo.disconnect() }
      if (document.getElementById('sidebar')) mo.disconnect()
    }).observe(document, { childList: true, subtree: true })
  }, [local, sessao, UID])
}

async function abrir(page, pagina) {
  await page.goto(`${BASE}/pages/${pagina}.html`)
  await page.locator('#sidebar').waitFor({ state: 'attached', timeout: 15_000 })
}

const varDe = (page, sel, nome) => page.evaluate(([s, n]) => getComputedStyle(document.querySelector(s)).getPropertyValue(n).trim(), [sel, nome])

test('sem escolha o menu é o Verde da marca e o destaque acompanha', async ({ page }) => {
  await preparar(page)
  await abrir(page, 'dashboard')
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-menu-cor'))).toBeNull()
  expect(await varDe(page, '#sidebar', '--menu-bg')).toBe('#2A6139')
  expect(await varDe(page, 'html', '--acao-700')).toBe('#1D5A3C')
  await expect(page.locator('.sb-cor[data-cor="verde"]')).toHaveAttribute('aria-pressed', 'true')
})

test('escolher a cor no menu da conta grava e vale antes do menu aparecer na próxima tela', async ({ page }) => {
  await preparar(page)
  await abrir(page, 'dashboard')
  await page.locator('#sidebar-avatar').click()
  await page.locator('.sb-cor[data-cor="petroleo"]').click()
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-menu-cor'))).toBe('petroleo')
  expect(await page.evaluate(() => localStorage.getItem('siguc_menu_cor'))).toBe('petroleo')
  await expect(page.locator('.sb-cor[data-cor="petroleo"]')).toHaveAttribute('aria-pressed', 'true')
  expect(await varDe(page, 'html', '--acao-700')).toBe('#0E3A42')

  await abrir(page, 'usuarios')
  expect(await page.evaluate(() => window.__noMenu.cor)).toBe('petroleo')   // não piscou o verde
})

test('texto do menu legível nas 6 cores, inclusive o item ativo', async ({ page }) => {
  await preparar(page)
  await abrir(page, 'dashboard')
  const cores = await page.evaluate(() => SIGUC_MENU_CORES.map(c => c.id))
  expect(cores).toEqual(['verde', 'petroleo', 'floresta', 'grafite', 'musgo', 'claro'])
  const falhas = []
  for (const id of cores) {
    await page.evaluate(id => sigucMenuCor(id), id)
    await page.waitForTimeout(300)   // as cores do item mudam com transição de 0,15 s
    const r = await page.evaluate(() => {
      const hex = s => { s = s.trim(); if (s.startsWith('#')) return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const m = s.match(/[\d.]+/g).map(Number); return m.slice(0, 3) }
      const lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
      const ct = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
      const sb = getComputedStyle(document.getElementById('sidebar'))
      const item = document.querySelector('.sidebar .nav-item:not(.ativo)')
      const ativo = document.querySelector('.sidebar .nav-item.ativo')
      const tx = hex(getComputedStyle(item).color)
      return {
        item: Math.min(ct(tx, hex(sb.getPropertyValue('--menu-bg'))), ct(tx, hex(sb.getPropertyValue('--menu-bg-2')))),
        ativo: ct(hex(getComputedStyle(ativo).color), hex(getComputedStyle(ativo).backgroundColor)),
      }
    })
    if (r.item < 4.5) falhas.push(`${id}: item ${r.item.toFixed(2)}`)
    if (r.ativo < 4.5) falhas.push(`${id}: ativo ${r.ativo.toFixed(2)}`)
  }
  expect(falhas).toEqual([])
})

test('trilho: recolhe para 72 px, rótulos no title, acordeão continua e vale antes do 1º desenho', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await preparar(page)
  await abrir(page, 'dashboard')
  await page.locator('#sb-recolher').click()
  expect(await page.evaluate(() => document.documentElement.classList.contains('sb-trilho'))).toBe(true)
  await expect.poll(() => page.locator('#sidebar').evaluate(e => e.getBoundingClientRect().width)).toBe(72)
  await expect.poll(() => page.locator('.main-content').evaluate(e => e.getBoundingClientRect().left)).toBe(72)
  await expect(page.locator('#sb-recolher')).toHaveAttribute('aria-pressed', 'true')
  // rótulo some, nome segue no title
  const item = page.locator('.sidebar .nav-item').first()
  await expect(item.locator('span').last()).toBeHidden()
  expect(await item.getAttribute('title')).toBeTruthy()
  // acordeão: o grupo Sistema abre e fecha pelo botão de seta
  const sis = page.locator('.nav-grupo[data-grupo="sistema"] > .nav-section-toggle')
  await expect(sis).toHaveAttribute('title', 'Sistema')
  await sis.click()
  await expect(page.locator('.nav-grupo[data-grupo="sistema"]')).toHaveClass(/aberto/)
  expect(await page.evaluate(() => localStorage.getItem('siguc_menu_trilho'))).toBe('1')

  await abrir(page, 'usuarios')
  expect(await page.evaluate(() => window.__noMenu.trilho)).toBe(true)

  // celular: o trilho não se aplica — menu fora da tela e conteúdo na largura toda
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.locator('.main-content').evaluate(e => e.getBoundingClientRect().left)).toBe(0)
})

test('menu da conta: abre, foco no 1º item, Esc fecha e devolve o foco, clique fora fecha', async ({ page }) => {
  await preparar(page)
  await abrir(page, 'dashboard')
  const btn = page.locator('#sidebar-avatar'), menu = page.locator('#tb-menu')
  await expect(menu).toBeHidden()
  await btn.click()
  await expect(menu).toBeVisible()
  await expect(btn).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.getByRole('menuitem', { name: 'Meu perfil' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.sb-cor').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(btn).toBeFocused()
  await expect(btn).toHaveAttribute('aria-expanded', 'false')
  await btn.click()
  await page.locator('.topbar-title').click()
  await expect(menu).toBeHidden()
  await expect(page.locator('#sidebar-nome')).toHaveText('Pessoa de Teste')
})

test('seletor Claro | Escuro só nas telas com body.mesa; aba do menu na cor do fundo da mesa', async ({ page }) => {
  await preparar(page)
  // tela ainda NÃO convertida (sem body.mesa). Trocar por outra quando a Onda C chegar ao Frota;
  // com as 52 convertidas, esta checagem sai.
  await abrir(page, 'frota-contratos')
  await expect(page.locator('.topbar .mesa-tema')).toHaveCount(0)
  await abrir(page, 'usuarios')                    // convertida na Onda A
  await expect(page.locator('.topbar .mesa-tema')).toHaveCount(1)

  const p2 = await page.context().newPage()
  await preparar(p2, { mesa: true, local: { siguc_tema: 'claro' } })
  await abrir(p2, 'dashboard')
  await expect(p2.locator('.topbar .mesa-tema')).toHaveCount(1)
  expect(await p2.locator('.sidebar .nav-item.ativo').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(243, 245, 243)')
  await p2.locator('.topbar .mesa-tema [data-tema="escuro"]').click()
  await p2.waitForTimeout(300)   // fundo do item muda com transição de 0,15 s
  expect(await p2.locator('.sidebar .nav-item.ativo').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(11, 18, 14)')
  expect(await p2.locator('.main-content').evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(11, 18, 14)')
})

test('tela convertida sem tema escolhido pergunta Claro ou Escuro na 1ª visita', async ({ page }) => {
  await preparar(page, { mesa: true, local: { siguc_tema: null } })
  await abrir(page, 'dashboard')
  await expect(page.locator('#mesa-escolha')).toBeVisible({ timeout: 5000 })
})

test('prévia do menu: só da mesma pessoa, no 1º quadro, e sai quando o menu chega', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await preparar(page, { sessao: true })
  await abrir(page, 'dashboard')
  await abrir(page, 'usuarios')                     // pagehide do dashboard guardou o menu
  expect(await page.evaluate(() => window.__previaNoInicio)).toBe(true)
  await expect(page.locator('#sidebar-previa')).toHaveCount(0)
  await expect(page.locator('#sidebar')).toHaveCount(1)
  await expect(page.locator('#sidebar .nav-item.ativo')).toHaveAttribute('href', /usuarios\.html$/)

  // menu guardado de OUTRA pessoa na mesma aba: nada de prévia. Parte de uma página sem
  // menu, senão a saída da tela anterior gravaria o menu de novo, já com a pessoa atual.
  const p2 = await context.newPage()
  await p2.setViewportSize({ width: 1280, height: 800 })
  await preparar(p2, { sessao: true })
  await p2.goto(`${BASE}/tests/fixtures/mesa-harness.html`)
  await p2.evaluate(() => sessionStorage.setItem('siguc_menu_previa', JSON.stringify({ uid: 'outra-pessoa', html: '<aside class="sidebar"></aside>' })))
  await abrir(p2, 'usuarios')
  expect(await p2.evaluate(() => window.__previaNoInicio)).toBe(false)
  // e a mesma conferência com a pessoa certa mostra a prévia (o teste não passa por acaso)
  await p2.goto(`${BASE}/tests/fixtures/mesa-harness.html`)
  await p2.evaluate(uid => sessionStorage.setItem('siguc_menu_previa', JSON.stringify({ uid, html: '<aside class="sidebar"></aside>' })), UID)
  await abrir(p2, 'usuarios')
  expect(await p2.evaluate(() => window.__previaNoInicio)).toBe(true)
})

test('rótulo comprido no menu termina em "…" dentro do menu, não cortado na borda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await preparar(page)
  await abrir(page, 'pesquisas')    // grupo Gestão aberto, com "Painel de Fogo e Desmatamento"
  const r = await page.locator('.sidebar a.nav-item[href*="painel-fogo"]').evaluate(a => {
    const s = a.querySelector('span:last-child'), sb = document.getElementById('sidebar')
    return { cortado: s.scrollWidth > s.clientWidth, dentro: a.getBoundingClientRect().right <= sb.getBoundingClientRect().right }
  })
  expect(r).toEqual({ cortado: true, dentro: true })
})

test('barra de cima não passa da largura do celular', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await preparar(page)
  await abrir(page, 'painel-fogo-desmatamento')     // título comprido
  const r = await page.locator('.topbar').evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth, dir: e.querySelector('.topbar-dir').getBoundingClientRect().right }))
  expect(r.sw).toBeLessThanOrEqual(r.cw)
  expect(r.dir).toBeLessThanOrEqual(360)
})

test('app de campo do Frota carrega o layout.js sem menu: nada de prévia nem animação travada', async ({ page }) => {
  await preparar(page, { sessao: true })
  await page.goto(`${BASE}/pages/frota-app.html`)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => ({
    semAnim: document.documentElement.classList.contains('sb-sem-anim'),
    previa: !!document.getElementById('sidebar-previa'),
  }))).toEqual({ semAnim: false, previa: false })
})
