const t = require('node:test'), a = require('node:assert/strict'), R = require('../js/prada-regras.js')
const im = o => ({ area: 80, mf: 1.1, familiar: true, zona: '1', car: 'AC-1200013-' + 'A'.repeat(32), titular: 'X', dataTca: '2027-03-01', vegAtual: 50, veg2008: 62, pctRL: 80, ...o })
const ar = o => ({ nome: 'A', tipo: 'APP_CURSO', periodo: 'AA', ha: 3, sit: 'limpo', terreno: 'firme', metodo: 'plantio', ...o })
const pj = (i, as) => ({ imovel: im(i), rt: { nome: 'T', registro: '1' }, param: { replantio: 10 }, areas: as })
const tem = (p, n, re) => R.prdConferir(p).some(x => x.nivel === n && re.test(x.texto))

t('os 12 modelos somam a densidade do catálogo', () => {
  a.equal(R.PRD_SAFS.length, 12)
  for (const s of R.PRD_SAFS) { a.equal(s.plantas.reduce((x, p) => x + p[1], 0), s.dens, 'SAF ' + s.id); s.plantas.forEach(p => a.ok(R.PRD_ESPECIES[p[0]], p[0])) }
})
t('APP: 5 etapas de 2 anos, 1/5 cada, 10 anos; RL: 10 etapas, 1/10, 20 anos', () => {
  const c = R.prdCronograma(ar({ ha: 7 }), '2027-03-01'); a.equal(c.length, 5); a.equal(c[4].fim, '2037-03-01'); a.equal(c[4].acum, 7)
  c.forEach((e, i) => a.ok(e.acum >= 7 * (i + 1) / 5 - 1e-3))
  const r = R.prdCronograma(ar({ tipo: 'RL', ha: 12.3457 }), '2027-03-01'); a.equal(r.length, 10); a.equal(r[9].fim, '2047-03-01')
  a.ok(Math.abs(r.reduce((s, e) => s + e.ha, 0) - 12.3457) < 1e-6)
})
t('carência: 1ª etapa sem plantio e fim ainda em 10 anos; não vale para RL', () => {
  const c = R.prdCronograma(ar({ carencia: true, ha: 4 }), '2027-03-01'); a.equal(c.length, 5); a.equal(c[0].ha, 0); a.equal(c[1].ha, 1); a.equal(c[4].fim, '2037-03-01')
  a.ok(tem(pj({}, [ar({ tipo: 'RL', carencia: true })]), 'erro', /carência/))
})
t('menos etapas que o máximo é permitido; mais, não', () => {
  a.equal(R.prdCronograma(ar({ nEtapas: 2 }), '2027-03-01').length, 2); a.equal(R.prdNEtapas(ar({ nEtapas: 9 })), 5); a.equal(R.prdNEtapas(ar({ nEtapas: 9, carencia: true })), 4)
})
t('faixas de APP cheia e mínima (arts. 4º e 61-A)', () => {
  const f = (o) => R.prdFaixaApp({ tipo: 'APP_CURSO', largura: 5, mf: 1, consolidada: true, ...o }).minima
  a.equal(f({}), 5); a.equal(f({ mf: 1.1 }), 8); a.equal(f({ mf: 4 }), 15); a.equal(f({ mf: 6 }), 20); a.equal(f({ mf: 6, largura: 80 }), 40); a.equal(f({ mf: 12 }), 30); a.equal(f({ mf: 12, largura: 500 }), 100)
  a.equal(f({ consolidada: false }), 30); a.equal(f({ consolidada: false, largura: 10 }), 50); a.equal(f({ consolidada: false, largura: 700 }), 500)
  a.equal(R.prdFaixaApp({ tipo: 'APP_NASCENTE', consolidada: true }).minima, 15); a.equal(R.prdFaixaApp({ tipo: 'APP_LAGO', largura: 30, mf: 9, consolidada: true }).minima, 30)
})
t('Reserva Legal: até 4 módulos vale 2008 (art. 67); acima, o percentual', () => {
  let r = R.prdReservaLegal(im()); a.equal(r.exigida, 62); a.equal(r.deficit, 12)
  r = R.prdReservaLegal(im({ veg2008: 79 })); a.equal(r.exigida, 64)
  r = R.prdReservaLegal(im({ area: 1000, mf: 14, vegAtual: 600 })); a.equal(r.deficit, 200)
  r = R.prdReservaLegal(im({ area: 1000, mf: 14, vegAtual: 600, pctRL: 50 })); a.equal(r.deficit, 0); a.equal(r.excedente, 100)
  a.equal(R.prdReservaLegal(im(), [ar({ ha: 2 })]).foraApp, 10)
  a.ok(R.prdReservaLegal(im({ veg2008: '' })).sem2008)
})
t('mudas: densidade × área × replantio, por etapa', () => {
  const i = R.prdInsumos(pj({}, [ar({ metodo: 'saf', saf: '02', ha: 5 })])); const b = i.mudas.find(x => x.especie === 'Banana')
  a.equal(b.total, 5 * Math.ceil(417 * 1.1 - 1e-6)); a.equal(i.porEtapa.length, 5); a.equal(i.cerca, 2000); a.equal(i.arame, 10000)
  a.equal(R.prdPlantasHa(ar({ metodo: 'plantio', esp: [3, 2] }))[0][1], 1667); a.equal(R.prdInsumos(pj({}, [ar({ metodo: 'regeneracao' })])).total, 0)
  const an = R.prdInsumos(pj({}, [ar({ metodo: 'saf', saf: '01B', ha: 1, terreno: 'baixada' })])); a.ok(!an.mudas.some(x => x.origem === 'anual')); a.equal(an.anuais.length, 1)
})
t('conferência: o que a regra proíbe vira erro', () => {
  a.ok(tem(pj({ mf: 6 }, [ar({ metodo: 'saf', saf: '02' })]), 'erro', /pequena propriedade/)); a.ok(!tem(pj({}, [ar({ metodo: 'saf', saf: '02' })]), 'erro', /./))
  a.ok(tem(pj({ car: 'AC-1' }, [ar()]), 'erro', /formato/)); a.ok(tem(pj({}, [ar({ ha: 200 })]), 'erro', /mais do que o imóvel/))
  a.ok(tem(pj({}, [ar({ metodo: 'regeneracao' })]), 'falta', /viável/)); a.ok(tem(pj({}, [ar({ metodo: 'saf', saf: '07' })]), 'atencao', /80% das plantas/))
  a.ok(tem(pj({}, [ar({ metodo: 'saf', saf: '06' })]), 'atencao', /não indica/)); a.ok(tem(pj({ pctRL: 50 }, [ar()]), 'atencao', /Jurídico/))
  a.ok(tem(pj({}, [ar()]), 'atencao', /não suspende/)); a.ok(tem(pj({}, [ar({ ha: 2 })]), 'atencao', /Faltam 10,00 ha/))
})
t('números e datas em português', () => {
  a.equal(R.prdNum('1.234,56'), 1234.56); a.equal(R.prdNum('0,8'), .8); a.equal(R.prdNum('1.5'), 1.5); a.equal(R.prdNum('12.345'), 12345); a.equal(R.prdNum(''), 0)
  a.equal(R.prdSomaAnos('2028-02-29', 2), '2030-02-28'); a.equal(R.prdSomaAnos('2028-02-29', 4), '2032-02-29'); a.ok(R.prdCarOk('AC-1200013-' + '0F'.repeat(16)))
})
