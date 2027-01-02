const t = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), vm = require('vm')
const ctx = vm.createContext({ console, Map, Set, module: undefined, setTimeout })
ctx.turf = require('../../../../js/vendor/turf-6.5.0.min.js')
for (const f of ['regras', 'geo', 'exemplo']) vm.runInContext(fs.readFileSync(__dirname + `/../js/prada-${f}.js`, 'utf8'), ctx)
const R = s => vm.runInContext(s, ctx)
t('divide em partes iguais, sem perder área, com a área medida', () => {
  R('globalThis.P=prdExemplo()')
  for (const id of ['a1', 'a2', 'a3', 'a4']) for (const n of [2, 5, 10]) {
    const d = R(`prgDividir(turf.feature(P.areas.find(a=>a.id==='${id}').geom), Array(${n}).fill(1))`), tot = R(`P.areas.find(a=>a.id==='${id}').ha`)
    a.equal(d.length, n); const s = d.reduce((x, f) => x + f.properties.ha, 0); a.ok(Math.abs(s - tot) / tot < 1e-3, `${id}/${n}: ${s} x ${tot}`)
    d.forEach(f => a.ok(Math.abs(f.properties.ha - tot / n) / (tot / n) < .005, `${id}/${n} faixa ${f.properties.etapa}: ${f.properties.ha} x ${tot / n}`))
  }
})
t('partes desiguais seguem a proporção pedida', () => { const d = R(`prgDividir(turf.feature(P.areas[2].geom), [1,3])`); a.ok(Math.abs(d[1].properties.ha / d[0].properties.ha - 3) < .03) })
t('o exemplo fecha: mata + áreas abertas cabem no imóvel, e a RL prevista cobre o déficit', () => {
  const r = R('prdReservaLegal(P.imovel,P.areas)')
  a.ok(R('P.imovel.area') > 70); a.ok(Math.abs(R(`P.geo.contexto.filter(x=>x.tipo!=='rio').reduce((s,x)=>s+prgHa(turf.feature(x.geometry)),0)`) - R('P.imovel.area')) < .05); a.ok(r.deficit > 0); a.ok(R(`prdSoma(P.areas.filter(a=>a.tipo==='RL'))`) >= r.foraApp - .01)
  a.ok(!R('prdConferir(P)').some(x => x.nivel === 'erro'))
})
t('o arquivo de áreas por etapa soma a área do projeto', () => { const g = R('prgGeojson(P)'); const s = g.features.reduce((x, f) => x + f.properties.ha_medido, 0); a.ok(Math.abs(s - R('prdSoma(P.areas)')) < .01); a.ok(g.features.every(f => f.properties.inicio && f.properties.fim)) })
