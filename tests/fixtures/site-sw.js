// O site servido de verdade, com o service worker (ele exige o cabeçalho Service-Worker-Allowed). `site.versao` é a versão publicada do
// app em teste; `site.fora = true` derruba a internet; `site.pediuSw` conta quantas vezes o aparelho procurou versão nova.
const http = require('http'), fs = require('fs'), path = require('path')
const RAIZ = path.join(__dirname, '../..')
const TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.geojson': 'application/json' }

async function siteSw(app) {
  const site = { versao: 9001, fora: false, pediuSw: 0 }
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(RAIZ, u)
    if (u === '/pwa/sw.js') site.pediuSw++
    if (site.fora) return q.socket.destroy()
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    let corpo = fs.readFileSync(f)
    if (u === '/pwa/sw.js') corpo = corpo.toString().replace(new RegExp(`\\b${app}: \\d+`), `${app}: ${site.versao}`)
    s.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream', 'service-worker-allowed': '/', 'cache-control': 'no-store' })
    s.end(corpo)
  })
  await new Promise(ok => srv.listen(0, ok))
  site.url = pagina => `http://localhost:${srv.address().port}${pagina}`
  site.fechar = () => { srv.closeAllConnections?.(); srv.close() }
  return site
}
// O app foi para o segundo plano e voltou `min` minutos depois.
const voltarDepois = (page, min) => page.evaluate(m => {
  const por = v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')) }
  const agora = Date.now; por(true); Date.now = () => agora() + m * 60e3; por(false); Date.now = agora
}, min)
module.exports = { siteSw, voltarDepois }
