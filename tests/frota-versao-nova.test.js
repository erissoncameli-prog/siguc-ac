// App Frota no navegador e no iPhone: a versão nova se instala por trás, e a pessoa precisa saber. Service worker de verdade, num
// servidor próprio (ele exige o cabeçalho Service-Worker-Allowed). O Android está em frota-atualiza.test.js.
const { test, expect } = require('@playwright/test')
const http = require('http'), fs = require('fs'), path = require('path')
const RAIZ = path.join(__dirname, '..')
const TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

let srv, site
test.beforeEach(async () => {
  site = { versao: 9001, fora: false, pediuSw: 0 }
  srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(RAIZ, u)
    if (u === '/pwa/sw.js') site.pediuSw++
    if (site.fora) return q.socket.destroy()
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    let corpo = fs.readFileSync(f)
    if (u === '/pwa/sw.js') corpo = corpo.toString().replace(/frota: \d+/, 'frota: ' + site.versao)
    s.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream', 'service-worker-allowed': '/', 'cache-control': 'no-store' })
    s.end(corpo)
  })
  await new Promise(ok => srv.listen(0, ok))
})
test.afterEach(() => { srv.closeAllConnections?.(); srv.close() })

const guardadas = page => page.evaluate(() => caches.keys()).catch(() => [])
const faixa = page => page.locator('.fm-nova button')
const montar = page => page.evaluate(() => { document.getElementById('tela-login-frota')?.setAttribute('hidden', ''); montarShell('motorista') })
const perfilDiz = page => page.evaluate(async () => { document.getElementById('fm-cfg-versao')?.remove(); const d = document.createElement('i'); d.id = 'fm-cfg-versao'; document.body.append(d); await atualizarVersaoFrota(); return d.textContent })
const botaoDiz = page => page.evaluate(async () => { const m = []; window.toast = x => m.push(x); await verificarUpdateWebFrota(); return m })
// Já usa o app (versão 9001 no aparelho) e o site passa a ter a 9002.
async function abrirDesatualizado(page) {
  await page.goto(`http://localhost:${srv.address().port}/pages/frota-app.html`, { waitUntil: 'domcontentloaded' })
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
  const voltar = min => page.evaluate(m => {
    const por = v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')) }
    const agora = Date.now; por(true); Date.now = () => agora() + m * 60e3; por(false); Date.now = agora
  }, min)
  await page.waitForTimeout(800)
  site.versao = 9003; const antes = site.pediuSw
  await voltar(5); await page.waitForTimeout(400); expect(site.pediuSw).toBe(antes)
  await voltar(90)
  await expect(faixa(page)).toHaveText('Versão nova pronta. Toque para usar.', { timeout: 15000 })
})
