// Servidor da raiz do repositório + navegador, para os testes de tela. Playwright é o do repositório; se ele não achar o
// Chromium dele, diga onde está: PW_CHROMIUM=/caminho/do/chromium
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), raiz = path.join(__dirname, '../../../..')
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg' }
exports.abrir = async () => {
  const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])), a = f.endsWith(path.sep) ? f + 'index.html' : f; if (!a.startsWith(raiz) || !fs.existsSync(a)) { r.writeHead(404).end(); return } r.writeHead(200, { 'Content-Type': TIPO[path.extname(a)] || 'application/octet-stream' }); fs.createReadStream(a).pipe(r) })
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok))
  const nav = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined }), erros = []
  const pagina = async (o = {}) => { const c = await nav.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 }, ...o }), p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text()) && erros.push(m.text()))
    await p.route(/googleapis|gstatic/, r => r.abort()); await p.goto(`http://127.0.0.1:${srv.address().port}/docs/prada/prototipo/`); await p.waitForFunction(() => window.prtEstado?.()?.imovel.municipio); await p.waitForSelector('#mapa-vista svg'); return p }
  return { pagina, erros, fechar: async () => { await nav.close(); srv.close() } }
}
