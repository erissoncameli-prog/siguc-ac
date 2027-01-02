// ── Sigabio — PRADA: desenho (prefixo `prg`) ────────────────────────────
// Divide as áreas por etapa, lê arquivo do técnico e desenha o mapa em SVG (o mesmo da tela e do Word).
// Depende de turf 6.5. Nada sai do navegador.

// Área e comprimento no ELIPSOIDE do SIRGAS 2000 (GRS 80). O turf mede numa esfera e, na latitude do Acre, dá ~0,6% a mais
// na área: não serve para planta. Área = projeção cilíndrica equivalente (exata); comprimento = raios de curvatura do lugar.
const PRG_A = 6378137, PRG_F = 1 / 298.257222101, PRG_E2 = PRG_F * (2 - PRG_F), _prgRad = Math.PI / 180
function _prgQ(lat) { const e = Math.sqrt(PRG_E2), s = Math.sin(lat * _prgRad); return (1 - PRG_E2) * (s / (1 - PRG_E2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e)) }
function _prgAnel(r) { let s = 0; const x0 = r[0][0], y0 = _prgQ(r[0][1]), p = r.map(([x, y]) => [(x - x0) * _prgRad, _prgQ(y) - y0]); for (let i = 1; i < p.length; i++) s += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1]; return Math.abs(s) * PRG_A * PRG_A / 4 }
const _prgPolis = f => { const g = f.geometry || f; return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [] }
const prgArea = f => _prgPolis(f).reduce((s, p) => s + p.reduce((v, r, i) => v + (i ? -1 : 1) * _prgAnel(r), 0), 0)
const prgHa = f => prgArea(f) / 1e4
function prgDistancia(a, b) { const m = (a[1] + b[1]) / 2 * _prgRad, w = 1 - PRG_E2 * Math.sin(m) ** 2, M = PRG_A * (1 - PRG_E2) / w ** 1.5, N = PRG_A / Math.sqrt(w); return Math.hypot((b[0] - a[0]) * _prgRad * N * Math.cos(m), (b[1] - a[1]) * _prgRad * M) }
const prgPerimetro = f => _prgPolis(f).reduce((s, p) => s + p.reduce((v, r) => v + r.slice(1).reduce((x, c, i) => x + prgDistancia(r[i], c), 0), 0), 0)

// Divide um polígono em faixas com as partes pedidas da área (ex.: [.2,.2,.2,.2,.2]), cortando no sentido do comprimento.
// O corte acompanha o lado do menor retângulo em volta da área, para a faixa ficar paralela à divisa (cerca e plantio).
// Cada faixa volta com a área MEDIDA no desenho, nunca a ideal.
function prgDividir(feat, partes) {
  const f = turf.multiPolygon(feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates), total = prgArea(f)
  const [x0, y0] = turf.centroid(f).geometry.coordinates, k = Math.cos(y0 * Math.PI / 180)
  const loc = ([x, y]) => [(x - x0) * k, y - y0], pts = turf.coordAll(f).map(loc), casco = turf.coordAll(turf.convex(f)).map(loc)
  let melhor = null
  for (let i = 1; i < casco.length; i++) {
    const g = Math.atan2(casco[i][1] - casco[i - 1][1], casco[i][0] - casco[i - 1][0]), c = Math.cos(g), s = Math.sin(g), p = casco.map(([x, y]) => x * c + y * s), q = casco.map(([x, y]) => y * c - x * s)
    const L = Math.max(...p) - Math.min(...p), A = Math.max(...q) - Math.min(...q); if (!melhor || L * A < melhor.m) melhor = { m: L * A, ang: L >= A ? g : g + Math.PI / 2 }
  }
  const ux = Math.cos(melhor.ang), uy = Math.sin(melhor.ang)
  const us = pts.map(([x, y]) => x * ux + y * uy), u0 = Math.min(...us), u1 = Math.max(...us), R = 2 * Math.max(...pts.map(([x, y]) => Math.hypot(x, y)))
  const ponto = (u, v) => [x0 + (u * ux - v * uy) / k, y0 + u * uy + v * ux]
  const faixa = (p, q) => { try { return turf.intersect(f, turf.polygon([[ponto(p, -R), ponto(q, -R), ponto(q, R), ponto(p, R), ponto(p, -R)]])) } catch (e) { return null } }
  const ini = u0 - (u1 - u0) * .01, fim = u1 + (u1 - u0) * .01, soma = partes.reduce((s, v) => s + v, 0), cortes = [ini]; let ac = 0
  for (let i = 0; i < partes.length - 1; i++) {
    ac += partes[i]; const alvo = total * ac / soma; let lo = cortes[i], hi = fim
    for (let j = 0; j < 26; j++) { const m = (lo + hi) / 2, g = faixa(ini, m); if ((g ? prgArea(g) : 0) < alvo) lo = m; else hi = m }
    cortes.push((lo + hi) / 2)
  }
  cortes.push(fim)
  return partes.map((_, i) => { const g = faixa(cortes[i], cortes[i + 1]); return g && turf.feature(g.geometry, { etapa: i + 1, ha: prgHa(g) }) }).filter(Boolean)
}

// Faixas de uma área conforme o cronograma dela. Regeneração e carência isolam tudo de uma vez: não se dividem.
const _prgCache = new Map()
function prgEtapas(a, dataTca) {
  if (!a.geom) return []
  const cr = prdCronograma(a, dataTca), ch = JSON.stringify([a.id, a.ha, cr.map(e => e.ha), a.geom.coordinates[0]?.length, a.geom.coordinates[0]?.[0]])
  if (!_prgCache.has(ch)) {
    const com = cr.filter(e => e.ha > 0), d = com.length > 1 ? prgDividir(turf.feature(a.geom), com.map(e => e.ha)) : [turf.feature(a.geom, { ha: prgHa(turf.feature(a.geom)) })]
    d.forEach((f, i) => { f.properties.etapa = com[i].n }); if (_prgCache.size > 200) _prgCache.clear(); _prgCache.set(ch, d)
  }
  return _prgCache.get(ch)
}

// ── Leitura de arquivo: GeoJSON, KML ou shapefile (.zip) ────────────────
// forma: 'Polygon' ou 'LineString' (rios)
async function prgLer(arquivo, forma = 'Polygon') {
  const nome = arquivo.name.toLowerCase(); let g
  if (nome.endsWith('.zip')) { const r = await shp(await arquivo.arrayBuffer()); g = { features: (Array.isArray(r) ? r : [r]).flatMap(x => x.features) } }
  else if (nome.endsWith('.kml')) g = toGeoJSON.kml(new DOMParser().parseFromString(await arquivo.text(), 'text/xml'))
  else if (/\.(geo)?json$/.test(nome)) { const j = JSON.parse(await arquivo.text()); g = j.type === 'FeatureCollection' ? j : { features: [j.type === 'Feature' ? j : { type: 'Feature', properties: {}, geometry: j }] } }
  else throw new Error('Use GeoJSON, KML ou shapefile em .zip.')
  const serve = f => f?.geometry && new RegExp(forma + '$').test(f.geometry.type)
  const fs = (g.features || []).filter(serve).map(f => turf.truncate(turf.feature(f.geometry, f.properties || {}), { precision: 7, coordinates: 2 }))
  if (!fs.length) throw new Error(forma === 'Polygon' ? 'O arquivo não tem nenhum polígono.' : 'O arquivo não tem nenhuma linha.')
  const [x, y] = turf.coordAll(fs[0])[0]
  if (Math.abs(x) > 180 || Math.abs(y) > 90) throw new Error('O arquivo está em metros (UTM). Exporte em graus: SIRGAS 2000, EPSG 4674.')
  return fs
}

// No arquivo único (ferramentas/arquivo-unico.cjs) os dados vêm dentro da página; na pasta, são arquivos soltos.
const prgArquivo = c => window.PRADA_ARQUIVOS?.[c] || c

// Município e zona do ZEE pelo desenho do imóvel (limites simplificados: perto da divisa, conferir)
let _prgBases = null
const prgBases = () => _prgBases ||= Promise.all(['municipios', 'zee2'].map(n => fetch(prgArquivo(`dados/${n}.json`)).then(r => { if (!r.ok) throw new Error(n); return r.json() }))).then(([mun, zee]) => ({ mun, zee }))
async function prgOnde(limite) {
  const { mun, zee } = await prgBases(), c = turf.centerOfMass(limite), pts = [c, ...turf.coordAll(limite).filter((_, i, v) => i % Math.ceil(v.length / 40) === 0).map(p => turf.point(p))]
  const m = mun.features.find(f => turf.booleanPointInPolygon(c, f)), z = new Set()
  for (const p of pts) { const f = zee.features.find(f => turf.booleanPointInPolygon(p, f)); if (f) z.add(f.properties.cod) }
  return { municipio: m?.properties.nome || '', zona: [...z].sort().join(' e ') }
}

const _prgE = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
function prgPng(svg, escala = 2) {
  return new Promise((ok, falha) => { const i = new Image(), m = /width="(\d+)" height="(\d+)"/.exec(svg), w = +m[1], h = +m[2]
    i.onload = () => { const c = document.createElement('canvas'); c.width = w * escala; c.height = h * escala; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); c.toBlob(async b => b ? ok({ dados: new Uint8Array(await b.arrayBuffer()), w, h }) : falha(new Error('imagem')), 'image/png') }
    i.onerror = () => falha(new Error('imagem')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) })
}
// Áreas por etapa, para abrir no QGIS ou no SICAR
function prgGeojson(p) {
  const f = p.areas.flatMap(a => { const cr = prdCronograma(a, p.imovel.dataTca); return prgEtapas(a, p.imovel.dataTca).map(x => { const e = cr.find(c => c.n === x.properties.etapa)
    return turf.feature(x.geometry, { area: a.nome, tipo: PRD_TIPOS[a.tipo].nome, periodo: a.periodo, metodo: PRD_METODO[a.metodo].nome, modelo: a.metodo === 'saf' ? 'SAF ' + a.saf : '', etapa: x.properties.etapa, inicio: e?.ini || '', fim: e?.fim || '', ha_medido: +x.properties.ha.toFixed(4) }) }) })
  return { type: 'FeatureCollection', name: 'prada_areas_por_etapa', crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4674' } }, features: f }
}
if (typeof module !== 'undefined') module.exports = { prgDividir, prgHa, prgPerimetro }
