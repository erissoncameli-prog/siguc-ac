// Toda tela de mesa aberta sem login vai para a página de entrada, sem pedir nada ao banco.
// Seis telas ficavam abertas e vazias (27/12/2026): chamavam carregarUsuario() e não olhavam a resposta.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { paginasDeMesa } = require('../scripts/inventario-visual.js')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
test.describe.configure({ mode: 'parallel' })
test.setTimeout(60_000)

const PAGINAS = paginasDeMesa().map(f => path.basename(f))
const PARTES = 4

const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')

for (let parte = 0; parte < PARTES; parte++) {
  const minhas = PAGINAS.filter((_, i) => i % PARTES === parte)
  test(`sem login, vai para a página de entrada (parte ${parte + 1} de ${PARTES})`, async ({ page }) => {
    const ficaram = [], pedidos = []
    let atual = ''
    await page.exposeFunction('__AO_PEDIR', nome => { pedidos.push(`${atual}: ${nome}`) })
    await page.addInitScript(() => { window.__SEM_SESSAO = true })
    await page.addInitScript({ path: FALSO })
    await page.route('**/*', r => {
      const u = new URL(r.request().url())
      if (u.origin !== new URL(BASE).origin) return r.abort()
      return u.pathname === '/index.html' ? r.fulfill({ contentType: 'text/html', body: '<title>entrada</title>' }) : r.continue()
    })
    for (atual of minhas) {
      await page.goto(`${BASE}/pages/${atual}`, { waitUntil: 'commit' })
      await page.waitForURL('**/index.html', { timeout: 6000, waitUntil: 'commit' }).catch(() => ficaram.push(atual))
    }
    expect(ficaram).toEqual([])
    expect(pedidos).toEqual([])
  })
}

test('as seis telas que ficavam abertas estão na lista conferida', () => {
  expect(PAGINAS).toEqual(expect.arrayContaining(['asl.html', 'dashboard-executivo.html', 'fundo-amazonia.html', 'painel-fogo-desmatamento.html', 'painel-gestor.html', 'painel-ucs.html']))
})
