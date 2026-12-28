// App Frota no navegador e no iPhone: a versão nova se instala por trás, e a pessoa precisa saber. Service worker de verdade
// (tests/fixtures/site-sw.js). O Android está em frota-atualiza.test.js; os outros três apps, em app-versao.test.js.
const { test, expect } = require('@playwright/test')
const { siteSw, voltarDepois } = require('./fixtures/site-sw')
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

let site
test.beforeEach(async () => { site = await siteSw('frota') })
test.afterEach(() => site.fechar())

const guardadas = page => page.evaluate(() => caches.keys()).catch(() => [])
const faixa = page => page.locator('.fm-nova button')
const montar = page => page.evaluate(() => { document.getElementById('tela-login-frota')?.setAttribute('hidden', ''); montarShell('motorista') })
const perfilDiz = page => page.evaluate(async () => { document.getElementById('fm-cfg-versao')?.remove(); const d = document.createElement('i'); d.id = 'fm-cfg-versao'; document.body.append(d); await atualizarVersaoFrota(); return d.textContent })
const botaoDiz = page => page.evaluate(async () => { const m = []; window.toast = x => m.push(x); await verificarUpdateWebFrota(); return m })
// Já usa o app (versão 9001 no aparelho) e o site passa a ter a 9002.
async function abrirDesatualizado(page) {
  await page.goto(site.url('/pages/frota-app.html'), { waitUntil: 'domcontentloaded' })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15000 }).toBe(true)
  site.versao = 9002
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect.poll(() => guardadas(page), { timeout: 15000 }).toEqual(['siguc-frota-v9002'])
  await montar(page)
}

test('a faixa avisa, o Perfil diz a versão da tela, e um toque abre a nova', async ({ page }) => {
  await abrirDesatualizado(page)
  await expect(faixa(page)).toHaveText('Versão nova pronta. Toque para usar.')
  expect((await faixa(page).boundingBox()).height).toBeGreaterThanOrEqual(44)
  expect(await perfilDiz(page)).toBe('Versão 9001. Há uma nova pronta para usar')
  await Promise.all([page.waitForEvent('load'), faixa(page).click()])
  await montar(page)
  await expect(faixa(page)).toHaveCount(0)
  expect(await perfilDiz(page)).toBe('Versão 9002')
})

test('"Procurar atualização" com a nova já instalada abre a nova, e nunca diz que está em dia', async ({ page }) => {
  await abrirDesatualizado(page)
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { verificarUpdateWebFrota() })])
  await montar(page)
  await expect(faixa(page)).toHaveCount(0)
  expect(await botaoDiz(page)).toEqual(['Você já está na versão mais nova.'])
  site.fora = true
  expect(await botaoDiz(page)).toEqual(['Não deu para conferir agora. Tente mais tarde.'])
  site.fora = false; site.versao = 9003 // com o app aberto, o botão baixa e já abre na nova
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.evaluate(() => { verificarUpdateWebFrota() })])
  expect(await perfilDiz(page)).toBe('Versão 9003')
})

test('app que ficou horas em segundo plano procura versão nova ao voltar', async ({ page }) => {
  await abrirDesatualizado(page)
  await page.reload({ waitUntil: 'domcontentloaded' }); await montar(page)
  await page.waitForTimeout(800)
  site.versao = 9003; const antes = site.pediuSw
  await voltarDepois(page, 5); await page.waitForTimeout(400); expect(site.pediuSw).toBe(antes)
  await voltarDepois(page, 90)
  await expect(faixa(page)).toHaveText('Versão nova pronta. Toque para usar.', { timeout: 15000 })
})
