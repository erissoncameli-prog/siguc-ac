// Brigadas, Biomonitor e Qualidade da Água: a pessoa fica sabendo da versão nova, e o botão nunca diz que está em dia com a tela antiga
// (js/app-versao.js). No navegador, service worker de verdade; no Android, o endereço do site que responde por um app só.
const { test, expect } = require('@playwright/test')
const fs = require('fs'), path = require('path')
const { siteSw, voltarDepois } = require('./fixtures/site-sw')
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const APPS = [
  { app: 'brigadas', pagina: '/pages/brigada.html', faixa: '#update-banner', rotulo: '#app-versao', nome: 'Sigabio Brigadas', build: 'BRIGADA_BUILD' },
  { app: 'biomonitor', pagina: '/pages/biomonitor.html', faixa: '#bio-update-banner', rotulo: '#bio-app-versao', nome: 'Biomonitor Quelônios', build: 'BIO_BUILD' },
  { app: 'agua', pagina: '/pages/agua-app.html', faixa: '#update-banner', rotulo: '#app-versao', nome: 'Sigabio Qualidade da Água', build: 'AGUA_BUILD' },
]
const botaoDiz = page => page.evaluate(async () => { const m = []; _av.dizer = x => m.push(x); await avProcurar(); return m.slice(1) })
const guardadas = page => page.evaluate(() => caches.keys()).catch(() => [])

for (const a of APPS) test.describe(a.app, () => {
  let site
  test.beforeEach(async () => { site = await siteSw(a.app) })
  test.afterEach(() => site.fechar())
  // Já usa o app (versão 9001 no aparelho) e o site passa a ter a 9002, que se instala por trás da tela aberta.
  async function abrirDesatualizado(page) {
    await page.goto(site.url(a.pagina), { waitUntil: 'domcontentloaded' })
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20000 }).toBe(true)
    await expect(page.locator(a.faixa)).toBeHidden()
    site.versao = 9002
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect.poll(() => guardadas(page), { timeout: 20000 }).toEqual([`siguc-${a.app}-v9002`])
  }

  test('navegador: a faixa avisa, o rodapé diz a versão da tela, e um toque abre a nova', async ({ page }) => {
    await abrirDesatualizado(page)
    await expect(page.locator(a.faixa)).toBeVisible()
    await expect(page.locator(a.rotulo)).toHaveText(`${a.nome} · versão 9001. Há uma nova`)
    const usar = page.locator(a.faixa + ' button').first()
    expect((await usar.boundingBox()).height).toBeGreaterThanOrEqual(44)
    await Promise.all([page.waitForEvent('load'), usar.click()])
    await expect(page.locator(a.rotulo)).toHaveText(`${a.nome} · versão 9002`)
    await expect(page.locator(a.faixa)).toBeHidden()
  })

  test('navegador: o botão abre a nova já instalada, baixa a seguinte e é honesto sem servidor; voltar depois de horas procura', async ({ page }) => {
    await abrirDesatualizado(page)
    await expect(page.locator(a.faixa)).toBeVisible()
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => { avProcurar() })])
    await expect(page.locator(a.rotulo)).toHaveText(`${a.nome} · versão 9002`)
    expect(await botaoDiz(page)).toEqual(['Você já está na versão mais nova.'])
    site.fora = true
    expect(await botaoDiz(page)).toEqual(['Não deu para conferir agora. Tente mais tarde.'])
    site.fora = false; site.versao = 9003
    await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.evaluate(() => { avProcurar() })])
    await expect(page.locator(a.rotulo)).toHaveText(`${a.nome} · versão 9003`)
    await page.waitForTimeout(500)
    site.versao = 9004; const antes = site.pediuSw
    await voltarDepois(page, 5); await page.waitForTimeout(400); expect(site.pediuSw).toBe(antes)
    await voltarDepois(page, 90)
    await expect(page.locator(a.faixa)).toBeVisible({ timeout: 20000 })
  })

  test('Android: pergunta ao site por este app, avisa a cada abertura e baixa o arquivo certo', async ({ page }) => {
    let resposta = { versao: '1.2.10', apk: 'x' }; const pediu = []
    await page.route('https://siguc-ac.vercel.app/**', r => {
      pediu.push(r.request().url())
      return resposta ? r.fulfill({ json: resposta, headers: { 'access-control-allow-origin': '*' } }) : r.abort()
    })
    await page.route('https://api.github.com/**', r => { pediu.push(r.request().url()); return r.abort() })
    await page.addInitScript(b => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} }; window[b] = 'v1.2.9 (app)'; window.open = u => { window._abriu = u } }, a.build)
    await page.goto(site.url(a.pagina), { waitUntil: 'domcontentloaded' })
    await expect(page.locator(a.faixa)).toBeVisible()
    await expect(page.locator(a.rotulo)).toHaveText(`${a.nome} · versão 1.2.9. Há uma nova`)
    await page.locator(a.faixa).getByRole('button', { name: 'Baixar' }).click()
    expect(await page.evaluate(() => window._abriu)).toBe(`https://siguc-ac.vercel.app/api/apk-latest?app=${a.app}`)
    await page.locator(a.faixa).getByRole('button', { name: 'Depois' }).click()
    await expect(page.locator(a.faixa)).toBeHidden()
    expect(pediu.filter(u => u.includes('apk-latest'))).toEqual([`https://siguc-ac.vercel.app/api/apk-latest?app=${a.app}&info=1`])
    expect(pediu.filter(u => u.includes('github'))).toEqual([])
    resposta = null // sem servidor, a próxima abertura ainda avisa: a versão ficou anotada no aparelho
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator(a.faixa)).toBeVisible()
    expect(await botaoDiz(page)).toEqual(['Não deu para conferir agora. Tente mais tarde.'])
    resposta = { versao: '1.2.9', apk: 'x' }
    expect(await botaoDiz(page)).toEqual(['Você já está na versão mais nova (1.2.9).'])
  })
})

test('nenhum app pergunta a versão à lista do GitHub', () => {
  const raiz = path.join(__dirname, '..')
  for (const dir of ['pages', 'js']) for (const f of fs.readdirSync(path.join(raiz, dir)).filter(f => /\.(html|js)$/.test(f)))
    expect(fs.readFileSync(path.join(raiz, dir, f), 'utf8'), f).not.toContain('api.github.com/repos')
})
