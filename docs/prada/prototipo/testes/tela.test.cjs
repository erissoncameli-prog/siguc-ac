const t = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { abrir } = require('./navegador.cjs')
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'prada-')), PASSOS = ['imovel', 'areas', 'cronograma', 'insumos', 'mapas', 'conferir']
let N, p, prj
t.before(async () => { N = await abrir(); p = await N.pagina() }); t.after(async () => { await N?.fechar(); fs.rmSync(S, { recursive: true, force: true }) })
const ir = (q, x) => q.click(`#passos [data-ir=${x}]`), zerar = async () => { await p.click('#b-novo'); await p.click('dialog [value=s]') }
const baixa = async sel => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]), f = path.join(S, d.suggestedFilename()); await d.saveAs(f); return f }

t('nada rola de lado: computador, janela estreita, celular e tema escuro', async () => {
  for (const o of [{}, { viewport: { width: 720, height: 900 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { colorScheme: 'dark' }]) { const q = await N.pagina(o); for (const x of PASSOS) { await ir(q, x); a.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(o) + ' ' + x) } await q.context().close() }
})
t('digitar não perde o cursor, e o resultado muda', async () => {
  await ir(p, 'imovel'); await p.click('[id="imovel.vegAtual"]'); await p.keyboard.press('Control+A'); await p.keyboard.type('30,5', { delay: 10 }); a.equal(await p.inputValue('[id="imovel.vegAtual"]'), '30,5'); a.match(await p.textContent('[data-d=rl]'), /30,50 ha/)
  await p.fill('[id="imovel.vegAtual"]', '233,63'); await p.fill('[id="imovel.titular"]', 'Fulana <b>de</b> Tal'); await p.fill('[id="imovel.car"]', 'AC-1200013-' + '0A'.repeat(16)); await p.fill('[id="rt.nome"]', 'Técnica de Teste'); await p.fill('[id="rt.registro"]', 'CREA 000')
})
t('trocar o método, usar a sugestão e a calculadora de faixa', async () => {
  await ir(p, 'areas'); await p.selectOption('[id="areas.1.metodo"]', 'regeneracao'); a.ok(await p.isVisible('[id="areas.1.justificativa"]')); await p.click('[data-sugere="1"]'); a.equal(await p.evaluate(() => prtEstado().areas[1].metodo), 'plantio')
  await p.click('summary:has-text("largura da APP")'); a.match(await p.textContent('#fx-r'), /20 m, de uma APP de 30 m/)
})
t('baixa Word, PDF, planilha, áreas e projeto', async () => {
  await ir(p, 'conferir'); const [w, pdf, csv, geo] = [await baixa('#b-word'), await baixa('#corpo #b-pdf'), await baixa('#b-csv'), await baixa('#b-geo')]; prj = await baixa('#b-salvar')
  a.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), '%PDF-'); a.equal((fs.readFileSync(pdf, 'latin1').match(/\/Type \/Page\b(?!s)/g) || []).length, 4); a.match(fs.readFileSync(csv, 'utf8'), /Cronograma \(ha\)/); a.ok(JSON.parse(fs.readFileSync(geo)).features.length > 4)
  const z = await require('jszip').loadAsync(fs.readFileSync(w)), x = await z.file('word/document.xml').async('string'); for (const s of ['Anexo I. Mapas', 'Anexo II. Vértices do imóvel', 'Folha de conferência', 'Landsat 5', 'Fulana &lt;b&gt;de&lt;/b&gt; Tal']) a.ok(x.includes(s), s); a.equal((x.match(/w:orient="landscape"/g) || []).length, 4); a.equal(Object.keys(z.files).filter(f => /media\/.+\.jpg$/.test(f)).length, 4)
  a.ok(x.includes('cx="10692000"') || x.includes('cx="10692130"') || /cx="1069\d{4}"/.test(x), 'a folha não está em 297 mm')
})
t('reabre o projeto salvo e importa limite, áreas e vegetação', async () => {
  await zerar(); a.equal(await p.evaluate(() => prtEstado().areas.length), 0); await p.setInputFiles('#f-projeto', prj); await p.waitForFunction(() => prtEstado().areas.length === 4); a.equal(await p.evaluate(() => prtEstado().imovel.titular), 'Fulana <b>de</b> Tal')
  const ex = JSON.parse(fs.readFileSync(prj)), g = (n, x) => { const f = path.join(S, n); fs.writeFileSync(f, x); return f }; await zerar(); await ir(p, 'areas')
  await p.setInputFiles('#f-limite', g('lim.geojson', JSON.stringify(ex.geo.limite))); await p.waitForFunction(() => prtEstado().imovel.municipio === 'Rio Branco'); a.equal(await p.evaluate(() => prtEstado().imovel.area), 354.58)
  const k = ex.areas[0].geom.coordinates[0].map(c => c.join(',')).join(' '); await p.setInputFiles('#f-areas', g('a.kml', `<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Margem &lt;img src=x onerror=alert(1)&gt;</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${k}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`)); await p.waitForFunction(() => prtEstado().areas.length === 1); a.equal(await p.evaluate(() => document.querySelectorAll('img').length), 0)
  const s = p.locator('#c-mata'); await s.setInputFiles(g('mata.geojson', JSON.stringify({ type: 'Feature', properties: {}, geometry: ex.geo.contexto.find(x => x.tipo === 'mata').geometry }))); await p.waitForFunction(() => prtEstado().geo.contexto.length === 1); a.ok(Math.abs(await p.evaluate(() => prtEstado().imovel.vegAtual) - 233.63) < .02)
  await p.setInputFiles('#f-areas', g('utm.geojson', JSON.stringify({ type: 'Polygon', coordinates: [[[6e5, 889e4], [601e3, 889e4], [601e3, 8891e3], [6e5, 889e4]]] }))); await p.waitForSelector('#aviso.erro'); a.match(await p.textContent('#aviso'), /UTM/)
})
t('nenhum erro na página', () => a.deepEqual(N.erros, []))
