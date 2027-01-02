// O HTML único precisa abrir com dois cliques (file://), sem internet, e baixar Word e mapas.
const t = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { chromium } = require('playwright')
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'prada-un-')), H = path.join(S, 'prada.html'); let nav
t.before(async () => { execFileSync(process.execPath, [path.join(__dirname, '../ferramentas/arquivo-unico.cjs'), H]); nav = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined }) }); t.after(async () => { await nav?.close(); fs.rmSync(S, { recursive: true, force: true }) })
t('abre sem rede, baixa Word e PDF e lê GeoTIFF, sem pedir nada de fora', async () => {
  const p = await (await nav.newContext({ offline: true, acceptDownloads: true })).newPage(), erros = [], fora = []; p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && erros.push(m.text())); p.on('request', r => /^(https?|file):/.test(r.url()) && fora.push(r.url()))
  await p.goto('file://' + H); await p.waitForFunction(() => window.prtEstado?.()?.imovel.municipio); await p.waitForSelector('#mapa-vista svg'); await p.click('#passos [data-ir=conferir]')
  for (const [b, min] of [['#b-word2', 1e6], ['#corpo #b-pdf', 1e6]]) { const [d] = await Promise.all([p.waitForEvent('download'), p.click(b)]), f = path.join(S, d.suggestedFilename()); await d.saveAs(f); a.ok(fs.statSync(f).size > min, d.suggestedFilename()) }
  await p.click('#passos [data-ir=mapas]'); await p.setInputFiles('#gt-atual', path.join(__dirname, 'fixtures/utm.tif')); await p.waitForFunction(() => /Imagem lida/.test(document.querySelector('#aviso').textContent))
  a.deepEqual(erros, []); a.equal(fora.length, 1, 'só a própria página: ' + fora.join(', '))
})
