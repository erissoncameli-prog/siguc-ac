const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path')
const S = __dirname, M = { '/r/': path.join(S, '../../'), '/c/': S + '/out/' }
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]), f = S + u; for (const k in M) if (u.startsWith(k)) f = M[k] + u.slice(3); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d) }) }).listen(5611, async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('response', r => r.status() > 399 && console.log(r.status(), r.url()))
  await p.goto('http://localhost:5611/quadros.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(700)
  const so = process.argv.slice(2); for (const s of await p.$$('.q')) { const id = await s.getAttribute('id'); if (so.length && !so.includes(id)) continue; await s.screenshot({ path: `${S}/out/${id}.png` }) } await b.close(); srv.close() })
