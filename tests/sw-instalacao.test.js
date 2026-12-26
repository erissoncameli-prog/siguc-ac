// Service worker dos apps de campo: atualização com sinal fraco nunca deixa o app sem abrir.
// Sobe um servidor próprio (o SW precisa do cabeçalho Service-Worker-Allowed, que o http.server não manda).
const { test, expect } = require('@playwright/test')
const http = require('http'), fs = require('fs'), path = require('path')
const RAIZ = path.join(__dirname, '..')
const TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }

test('versão nova incompleta não substitui a antiga; completa, substitui', async ({ page }) => {
  let versao = 9001, falha = () => false
  const pedidos = []
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(RAIZ, u)
    pedidos.push(u)
    if (falha(u)) return q.socket.destroy()
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    let corpo = fs.readFileSync(f)
    if (u === '/pwa/sw.js') corpo = corpo.toString().replace(/agua: \d+/, 'agua: ' + versao)
    s.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream', 'service-worker-allowed': '/', 'cache-control': 'no-store' })
    s.end(corpo)
  })
  await new Promise(ok => srv.listen(0, ok))
  try {
    const app = `http://localhost:${srv.address().port}/pages/agua-app.html`
    const caches_ = () => page.evaluate(() => caches.keys())
    const atualizar = () => page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update().catch(() => {}) })
    await page.goto(app, { waitUntil: 'domcontentloaded' })
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active), { timeout: 15000 }).toBe(true)
    expect(await caches_()).toEqual(['siguc-agua-v9001'])

    versao = 9002; falha = u => /agua-sync\.js|config\.js$/.test(u)            // sinal fraco: 2 arquivos não chegam
    await atualizar()
    await expect.poll(() => pedidos.filter(u => u.endsWith('agua-sync.js')).length).toBeGreaterThan(2)
    await page.waitForTimeout(500)
    expect(await caches_()).toContain('siguc-agua-v9001')
    falha = () => true                                                          // agora sem sinal nenhum
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('#tela-login')).toBeVisible()

    falha = () => false; pedidos.length = 0
    await atualizar()
    await expect.poll(caches_, { timeout: 15000 }).toEqual(['siguc-agua-v9002'])
    expect(pedidos.filter(u => u.endsWith('agua-offline.js'))).toHaveLength(0)  // só busca o que faltava
  } finally { srv.closeAllConnections?.(); srv.close() }
})
