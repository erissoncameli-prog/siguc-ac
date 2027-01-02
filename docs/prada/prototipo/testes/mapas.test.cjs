// Exatidão dos mapas. Os valores de referência vieram de programas independentes (pyproj 3.7 e geomagnetism 0.2.0), anotados aqui.
const t = require('node:test'), a = require('node:assert/strict'), path = require('path'), { abrir } = require('./navegador.cjs')
let N, p
t.before(async () => { N = await abrir(); p = await N.pagina() }); t.after(async () => { await N?.fechar() })
const perto = (x, y, tol, m) => a.ok(Math.abs(x - y) <= tol, `${m}: ${x} × ${y}`)

t('UTM, área e convergência batem com o pyproj', async () => {
  const r = await p.evaluate(() => { const P = prtEstado(), c = prmCena(P); return { en: prmUtm(19).forward([-67.655004, -10.040572]), ha: prgHa(P.geo.limite), per: prgPerimetro(P.geo.limite), esf: turf.area(P.geo.limite) / 1e4, conv: prmConvergencia(c.centro[1], c.centro[0], 19), zona: c.zona } })
  perto(r.en[0], 647399.9989701235, .001, 'E'); perto(r.en[1], 8889800.04731056, .001, 'N'); perto(r.ha, 354.5797, .002, 'ha'); perto(r.per, 7951.02, .01, 'perímetro'); perto(r.conv, -.2363, .0005, 'convergência'); a.equal(r.zona, 19)
  a.ok(r.esf - r.ha > 2, 'o turf mede na esfera: se isto falhar, a biblioteca mudou e a correção pode sair')
})
t('declinação magnética bate com o pacote geomagnetism (WMM 2025)', async () => {
  for (const [la, lo, an, D] of [[-10.05, -67.64, 2027.2, -11.824], [-7.6, -73.6, 2026.5, -7.416], [-9.9, -67.8, 2029.1, -12.139], [60, 10, 2025.5, 4.529]]) perto(await p.evaluate(async v => prmDeclinacao(await prmBase(), ...v), [la, lo, an]), D, .002, `${la},${lo}`)
})
t('a escala escrita vale no papel, e é da série da NBR 8196', async () => {
  const r = await p.evaluate(async () => { const P = prtEstado(), f = await prmFolha(P, 'planta'), d = new DOMParser().parseFromString(f.svg, 'image/svg+xml'), c = [...d.querySelectorAll('path')].filter(x => x.getAttribute('stroke') === '#111111' && x.getAttribute('stroke-width') === '.55' && /Z$/.test(x.getAttribute('d')))[0].getAttribute('d').match(/[\d.]+ [\d.]+/g).map(x => x.split(' ').map(Number)), v = prmVertices(P).map(x => x.en), am = (q, k) => Math.max(...q.map(x => x[k])) - Math.min(...q.map(x => x[k])); return { denom: f.denom, W: f.W, H: f.H, w: /width="297mm" height="210mm"/.test(f.svg), mm: [am(c, 0), am(c, 1)], m: [am(v, 0), am(v, 1)] } })
  a.equal(r.denom, 20000); a.ok(r.w); for (const k of [0, 1]) perto(r.mm[k] * r.denom / 1000, r.m[k], .6, 'eixo ' + k)
  a.ok(await p.evaluate(() => PRM_ESCALAS.every(e => /^[125]0*$/.test(e)) && Math.max(...PRM_ESCALAS) === 50000))
})
t('as quatro folhas trazem todos os elementos, e nada passa por cima do rodapé', async () => {
  const fs = await p.evaluate(async () => (await prmFolhas(prtEstado())).map(f => ({ q: f.qual, e: f.elementos, s: f.svg.replace(/href="[^"]+"/g, ''), sobra: f.sobra }))); a.deepEqual(fs.map(f => f.q), ['local', '2008', 'atual', 'planta'])
  for (const f of fs) { for (const e of ['orgao', 'moldura', 'grade', 'titulo', 'escala', 'norte', 'legenda', 'referencia', 'fontes', 'responsavel', 'folha', ...(f.q === 'local' ? [] : ['localizacao']), ...(f.q === 'planta' ? [] : ['imagem'])]) a.ok(f.e.includes(e), f.q + ' sem ' + e); a.ok(!f.e.includes('apertada') && f.sobra > 0, f.q); for (const x of ['SIRGAS 2000', 'EPSG 31979', 'DEMONSTRAÇÃO', 'Declinação magnética']) a.ok(f.s.includes(x), f.q + ' sem ' + x) }
  a.match(fs[1].s, /17\/07\/2008/); a.match(fs[2].s, /CBERS-4A/); a.match(fs[3].s, /ponto de amarração/)
})
t('imóvel grande vai para A3; maior que isso, avisa', async () => {
  const r = await p.evaluate(async () => { const q = l => { const P = JSON.parse(JSON.stringify(prtEstado())); P.geo.limite = turf.bboxPolygon([-67.9, -10, -67.9 + l, -10 + l]); return P }; return [prmPlano(q(.02)), prmPlano(q(.1)), prmPlano(q(.5)), (await prmConferir(q(.5))).filter(x => x.nivel === 'erro').length] })
  a.deepEqual(r[0], { papel: 'A4', denom: 20000 }); a.deepEqual(r[1], { papel: 'A3', denom: 50000 }); a.equal(r[2].denom, null); a.equal(r[3], 1)
})
t('GeoTIFF enviado (UTM e graus) cai no lugar certo', async () => {
  const ver = () => p.evaluate(async () => { const P = prtEstado(), c = prmCena(P), i = await prmEscolhida(P, 'atual'), J = [c.cx[0] - 1500, c.cx[1] - 1500, c.cx[0] + 1500, c.cx[1] + 1500], im = new Image(); im.src = await prmRecorte(i, J, 200); await im.decode(); const k = document.createElement('canvas'); k.width = k.height = 200; const x = k.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 200, 200).data; return { e: !!i.enviada, v: Array.from({ length: 4e4 }, (_, n) => d[n * 4] + d[n * 4 + 1] + d[n * 4 + 2]) } })
  const corr = (A, B, dx, dy) => { let n = 0, sa = 0, sb = 0, ab = 0, aa = 0, bb = 0; for (let y = 20; y < 180; y++) for (let x = 20; x < 180; x++) { const u = A[y * 200 + x], v = B[(y + dy) * 200 + x + dx]; n++; sa += u; sb += v; ab += u * v; aa += u * u; bb += v * v } return (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n)) }
  const ref = await ver(); await p.click('#passos [data-ir=mapas]')
  for (const f of ['utm', 'graus']) { await p.evaluate(() => { document.querySelector('#aviso').textContent = '' }); await p.setInputFiles('#gt-atual', path.join(__dirname, 'fixtures', f + '.tif')); await p.waitForFunction(() => /Imagem lida/.test(document.querySelector('#aviso').textContent)); const r = await ver(); a.ok(r.e); let m = [-1]; for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const c = corr(ref.v, r.v, dx, dy); if (c > m[0]) m = [c, dx * 15, dy * 15] } a.ok(m[0] > .8, f + ' correlação ' + m[0]); a.ok(Math.abs(m[1]) <= 15 && Math.abs(m[2]) <= 15, `${f} deslocado ${m[1]}, ${m[2]} m (pixel de 30 m)`) }
})
t('nenhum erro na página', () => a.deepEqual(N.erros, []))
