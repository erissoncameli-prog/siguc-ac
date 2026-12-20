// ── Visual do DIMA — Parte 3: janelas (js/janelas.js) e componentes da mesa ──
// Executar: npx playwright test tests/janelas.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE GUARDA TRAVA
// 1. Pilha (só em body.mesa): abrir leva o foco para dentro; Esc fecha SÓ a de cima, pelo
//    botão de fechar da própria janela (o código da tela roda uma vez), e o Esc da tela não
//    roda junto; Tab fica preso; ao fechar o foco volta a quem abriu.
// 2. Janela com data-esc="nao" não fecha no Esc; janela aberta por style.display também entra.
// 3. Fora de body.mesa a pilha não faz nada (as telas antigas seguem com o Esc delas).
// 4. sigucConfirmar: Confirmar = true, Cancelar/Esc/clique fora = false, foco em Cancelar
//    quando é perigo, texto SEMPRE escapado, foco devolvido. sigucAviso resolve ao fechar.
// 5. Telas reais: o layout.js carrega o janelas.js (sigucConfirmar existe na Visão Geral).
// 6. Número do topo na mesa sem a faixa colorida no alto.

const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const URL_H = `${BASE}/tests/fixtures/janelas-harness.html`
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

async function abrirH(page) {
  await page.route('**/fonts.googleapis.com/**', r => r.abort())
  await page.goto(URL_H)
  await page.waitForFunction(() => !!window.SigucJanelas)
}
const pilha = page => page.evaluate(() => SigucJanelas.pilha().map(e => e.id))

test('abrir leva o foco para dentro e põe role=dialog', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-a').click()
  await expect(page.locator('#a-campo')).toBeFocused()
  await expect(page.locator('#jan-a .modal')).toHaveAttribute('role', 'dialog')
  await expect(page.locator('#jan-a .modal')).toHaveAttribute('aria-modal', 'true')
  expect(await pilha(page)).toEqual(['jan-a'])
})

test('Esc fecha só a de cima, pelo botão da própria janela, e o Esc da tela não roda junto', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-a').click()
  await expect(page.locator('#a-campo')).toBeFocused()
  await page.locator('#abrir-b').click()
  await expect(page.locator('#b-campo')).toBeFocused()
  expect(await pilha(page)).toEqual(['jan-a', 'jan-b'])

  await page.keyboard.press('Escape')
  await expect(page.locator('#jan-b')).toBeHidden()
  await expect(page.locator('#jan-a')).toBeVisible()
  await expect(page.locator('#abrir-b')).toBeFocused()             // foco voltou a quem abriu B
  expect(await page.evaluate(() => window.__fechou)).toEqual({ 'jan-b': 1 })
  expect(await page.evaluate(() => window.__escDaTela)).toBe(0)

  await page.keyboard.press('Escape')
  await expect(page.locator('#jan-a')).toBeHidden()
  await expect(page.locator('#abrir-a')).toBeFocused()
  expect(await page.evaluate(() => window.__fechou)).toEqual({ 'jan-b': 1, 'jan-a': 1 })

  // sem janela aberta, o Esc volta a ser da tela
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => window.__escDaTela)).toBe(1)
})

test('Tab fica preso na janela de cima', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-a').click()
  await expect(page.locator('#a-campo')).toBeFocused()
  await page.locator('#a-ok').focus()
  await page.keyboard.press('Tab')
  const dentro = await page.evaluate(() => document.getElementById('jan-a').contains(document.activeElement))
  expect(dentro).toBe(true)
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('#a-ok')).toBeFocused()
})

test('data-esc="nao" não fecha no Esc; janela por style.display entra na pilha', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-c').click()
  await expect(page.locator('#c-ok')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#jan-c')).toBeVisible()
  await page.locator('#c-ok').click()
  await expect(page.locator('#jan-c')).toBeHidden()

  await page.locator('#abrir-d').click()
  await expect(page.locator('#d-campo')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#jan-d')).toBeHidden()
  await expect(page.locator('#abrir-d')).toBeFocused()
})

test('fora de body.mesa a pilha não age (telas antigas seguem com o Esc delas)', async ({ page }) => {
  await abrirH(page)
  await page.evaluate(() => document.body.classList.remove('mesa'))
  await page.locator('#abrir-a').click()
  await page.waitForTimeout(100)
  await expect(page.locator('#abrir-a')).toBeFocused()             // não puxou o foco
  await page.keyboard.press('Escape')
  await expect(page.locator('#jan-a')).toBeVisible()               // não fechou
  expect(await page.evaluate(() => window.__escDaTela)).toBe(1)    // o Esc foi da tela
})

test('sigucConfirmar: Confirmar, Cancelar, Esc e clique fora; foco em Cancelar no perigo; foco devolvido', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-a').focus()
  let r = page.evaluate(() => sigucConfirmar({ titulo: 'Excluir ponto?', texto: 'Some da lista.', ok: 'Excluir', perigo: true }))
  const dlg = page.locator('.jan-dialogo')
  await expect(dlg).toBeVisible()
  await expect(dlg.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await expect(dlg.getByRole('button', { name: 'Excluir' })).toHaveClass(/btn-danger/)
  await dlg.getByRole('button', { name: 'Excluir' }).click()
  expect(await r).toBe(true)
  await expect(dlg).toHaveCount(0)
  await expect(page.locator('#abrir-a')).toBeFocused()

  r = page.evaluate(() => sigucConfirmar({ texto: 'Seguir?' }))
  await expect(dlg.getByRole('button', { name: 'Confirmar' })).toBeFocused()
  await page.keyboard.press('Escape')
  expect(await r).toBe(false)
  expect(await page.evaluate(() => window.__escDaTela)).toBe(0)    // o Esc foi só da confirmação

  r = page.evaluate(() => sigucConfirmar({ texto: 'Seguir?' }))
  await dlg.click({ position: { x: 5, y: 5 } })                    // fora da caixa
  expect(await r).toBe(false)

  r = page.evaluate(() => sigucConfirmar({ texto: 'Seguir?' }))
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
  expect(await r).toBe(false)
})

test('sigucConfirmar escapa o texto (nada de HTML de quem chama) e mantém parágrafos', async ({ page }) => {
  await abrirH(page)
  const r = page.evaluate(() => sigucConfirmar({ titulo: '<b>x</b>', texto: 'linha 1\n\n<img src=x onerror="window.__xss=1">' }))
  const dlg = page.locator('.jan-dialogo')
  await expect(dlg.locator('img')).toHaveCount(0)
  await expect(dlg.locator('.jan-texto p')).toHaveCount(2)
  await expect(dlg.locator('.modal-title')).toHaveText('<b>x</b>')
  expect(await page.evaluate(() => window.__xss)).toBeUndefined()
  await page.keyboard.press('Escape')
  expect(await r).toBe(false)
})

test('sigucAviso resolve ao fechar e fica acima de uma janela aberta', async ({ page }) => {
  await abrirH(page)
  await page.locator('#abrir-a').click()
  const r = page.evaluate(() => sigucAviso({ titulo: 'Salvo', texto: 'Tudo certo.' }))
  const dlg = page.locator('.jan-dialogo')
  await expect(dlg).toBeVisible()
  const z = await page.evaluate(() => [getComputedStyle(document.querySelector('.jan-dialogo')).zIndex, getComputedStyle(document.getElementById('jan-a')).zIndex].map(Number))
  expect(z[0]).toBeGreaterThan(z[1])
  await dlg.getByRole('button', { name: 'Entendi' }).click()
  await r
  await expect(page.locator('#jan-a')).toBeVisible()                // a janela de baixo segue aberta
})

test('número do topo na mesa sem faixa colorida no alto; cor só no número', async ({ page }) => {
  await abrirH(page)
  const k = await page.locator('#kpi').evaluate(e => ({ topo: getComputedStyle(e).borderTopWidth, num: getComputedStyle(e.querySelector('.kpi-valor')).color }))
  expect(k.topo).toBe('1px')
  expect(k.num).toBe('rgb(180, 35, 24)')     // --erro do tema claro
})

test('telas reais carregam o janelas.js pelo layout (sigucConfirmar na Visão Geral)', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(BASE).origin ? route.continue() : route.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.goto(`${BASE}/pages/dashboard.html`)
  await page.waitForFunction(() => typeof window.sigucConfirmar === 'function', null, { timeout: 15_000 })
  expect(await page.locator('script[src*="janelas.js"]').count()).toBe(1)
})

test('gaveta (.mesa-gaveta) fechada não entra na pilha; aberta entra, Esc fecha e o foco volta', async ({ page }) => {
  await abrirH(page)
  await page.evaluate(() => {
    const g = document.createElement('div')
    g.id = 'gav'; g.className = 'mesa-ov mesa-gaveta'
    // gaveta de verdade: sempre no DOM e visível, só deslocada para fora da tela
    g.style.cssText = 'position:fixed;top:0;right:0;width:300px;height:100vh;transform:translateX(100%)'
    g.innerHTML = '<button type="button" data-fechar onclick="this.parentElement.classList.remove(\'aberto\')">Fechar</button><button type="button" id="gav-b">Ação</button>'
    const abre = document.createElement('button')
    abre.id = 'gav-abre'; abre.textContent = 'Abrir gaveta'
    abre.onclick = () => g.classList.add('aberto')
    document.body.append(abre, g)
  })
  await page.waitForTimeout(100)
  expect(await pilha(page)).not.toContain('gav')          // fechada: fora da pilha
  expect(await page.evaluate(() => document.getElementById('gav').contains(document.activeElement))).toBe(false)

  await page.locator('#gav-abre').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => pilha(page)).toContain('gav')
  await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('gav-b')
  await page.keyboard.press('Escape')
  await expect.poll(() => pilha(page)).not.toContain('gav')
  await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('gav-abre')
})
