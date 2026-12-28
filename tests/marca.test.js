// Nome e logo do sistema (docs/marca/troca.md). Executar: npx playwright test tests/marca.test.js
// 1. Nenhum texto visível volta a dizer SIGUC (comentário e nome interno podem). 2. As logos usadas nas telas existem.
// 3. O menu mostra a logo e continua dizendo o nome a quem usa leitor de tela.
const { test, expect } = require('@playwright/test')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs'), path = require('node:path')
const RAIZ = path.join(__dirname, '..'), BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'

test('nenhum texto visível usa o nome antigo', () => {
  let saida = ''
  try { saida = execFileSync('node', ['scripts/marca/trocar-nome.mjs', '--conferir'], { cwd: RAIZ, encoding: 'utf8' }) } catch (e) { saida = e.stdout }
  expect(saida.trim().split('\n').pop()).toBe('0 lugares com o nome antigo, em 0 arquivos')
})

test('toda imagem de logo citada nas telas, nos manifestos e no service worker existe', () => {
  const lista = [...fs.readdirSync(path.join(RAIZ, 'pages')).map(f => 'pages/' + f), ...fs.readdirSync(path.join(RAIZ, 'pwa')).map(f => 'pwa/' + f), 'css/global.css', 'css/portal.css', 'index.html'].filter(f => /\.(html|json|js|css)$/.test(f))
  const falta = new Set()
  for (const f of lista) for (const [, u] of fs.readFileSync(path.join(RAIZ, f), 'utf8').matchAll(/(pwa\/(?:icons|marca)\/[\w./-]+\.(?:png|svg|jpg))/g)) if (!fs.existsSync(path.join(RAIZ, u))) falta.add(`${f}: ${u}`)
  expect([...falta]).toEqual([])
})

test('o menu mostra a logo com o nome lido pelo leitor de tela', async ({ page }) => {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript(() => localStorage.setItem('siguc_tema', 'claro'))
  await page.goto(`${BASE}/pages/dashboard.html`)
  const logo = page.getByRole('img', { name: 'Sigabio' })
  await expect(logo).toBeVisible()
  expect(await logo.evaluate(e => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage)).toContain('/pwa/marca/mapa-nome.svg')
})
