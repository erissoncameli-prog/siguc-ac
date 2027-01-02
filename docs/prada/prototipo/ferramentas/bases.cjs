// Versões leves dos limites municipais e do ZEE Fase II para o protótipo, a partir de data/ do Sigabio.
// Na tela integrada isto sai: ela já tem o mapa e js/zee-imovel.js. Uso: node ferramentas/bases.cjs
const fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '../../../..'), sai = path.join(__dirname, '../dados')
const turf = require(path.join(raiz, 'js/vendor/turf-6.5.0.min.js')), ler = f => JSON.parse(fs.readFileSync(path.join(raiz, 'data', f)))
const ha = f => turf.area(f) / 1e4   // só para descartar lascas
const mun = ler('municipios_acre.geojson').features.map(f => ({ type: 'Feature', properties: { nome: f.properties.nome }, geometry: turf.truncate(turf.simplify(f, { tolerance: .0004, highQuality: true }), { precision: 4, coordinates: 2 }).geometry }))
const zee = ler('zee/fase2_gestao.geojson').features.map(f => ({ type: 'Feature', properties: { cod: f.properties.zona_cod, nome: f.properties.zona }, geometry: { type: 'MultiPolygon', coordinates: turf.flatten(f).features.filter(p => ha(p) > 60)
  .map(p => { const g = p.geometry.coordinates; return turf.simplify(turf.polygon([g[0], ...g.slice(1).filter(r => ha(turf.polygon([r])) > 60)]), { tolerance: .0025, highQuality: true }).geometry.coordinates.filter(r => r.length >= 4).map(r => r.map(c => c.map(v => +v.toFixed(4)))) }).filter(p => p.length) } }))
for (const [n, f] of [['municipios', mun], ['zee2', zee]]) { fs.writeFileSync(path.join(sai, n + '.json'), JSON.stringify({ type: 'FeatureCollection', features: f })); console.log(n, f.length, 'feições', fs.statSync(path.join(sai, n + '.json')).size, 'bytes') }
