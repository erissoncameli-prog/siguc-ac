// Coleta diária de focos (supabase/functions/ingest-focos/focos.ts). Dados inventados, sem rede.
//
// O QUE ESTE TESTE TRAVA: a coleta apagava as últimas 72 horas e pedia de volta três dias, então a tarde do dia mais antigo saía
// todo dia (em 2026 sumiram 9 de cada 10 focos). O que é apagado tem de ser exatamente o que foi pedido.
const { test, expect } = require('@playwright/test')
const { SENSORES, DIAS, diasDaColeta, focosDoCSV, publicadoAte, vistoAte, paraRegistrar } = require('../supabase/functions/ingest-focos/focos.ts')
const sim = () => true
const CAB = 'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight'

test('os dias regravados são inteiros e começam no primeiro dia pedido à NASA', () => {
  const dias = diasDaColeta(new Date('2027-08-10T09:15:00Z'))   // a hora do agendamento
  expect(dias.map(d => d.dia)).toEqual(['2027-08-08', '2027-08-09', '2027-08-10'])
  expect(dias).toHaveLength(DIAS)
  expect(dias[0].de).toBe('2027-08-08T00:00:00.000Z')
  dias.forEach((d, i) => { if (i) expect(d.de).toBe(dias[i - 1].ate) })     // sem buraco nem sobra
  expect(dias.at(-1).ate).toBe('2027-08-11T00:00:00.000Z')
  expect(diasDaColeta(new Date('2027-01-01T00:00:00Z'))[0].dia).toBe('2026-12-30')
})

test('trinta dias de coleta seguidos: nenhum foco da tarde se perde', () => {
  // Cada dia tem um foco de madrugada e um de tarde; a NASA devolve o que já aconteceu nos três dias pedidos
  const todos = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2027, 7, 1 + i)).toISOString().slice(0, 10)).flatMap(d => [`${d}T06:00:00.000Z`, `${d}T18:00:00.000Z`])
  let guardado = []
  for (let i = 0; i < 30; i++) {
    const agora = new Date(Date.UTC(2027, 7, 1 + i, 9, 15)), dias = diasDaColeta(agora)
    const nasa = todos.filter(t => t >= dias[0].de && t <= agora.toISOString())
    for (const d of dias) guardado = [...guardado.filter(t => t < d.de || t >= d.ate), ...nasa.filter(t => t >= d.de && t < d.ate)]
  }
  expect(guardado).toHaveLength(59)     // 30 dias × 2, menos a tarde de hoje, que ainda não aconteceu
})

test('o CSV vira linha: hora de três algarismos, só o Acre, e recusa da NASA não é "nenhum foco"', () => {
  const csv = `${CAB}\n-9.5,-68.1,300,1,1,2027-08-10,512,N20,VIIRS,n,2.0NRT,280,1.28,N\n-9.6,-75,300,1,1,2027-08-10,1812,N20,VIIRS,n,2.0NRT,280,,D\n`
  expect(focosDoCSV(csv, (lat, lon) => lon > -74)).toEqual([{ lat: -9.5, lon: -68.1, data_hora: '2027-08-10T05:12:00.000Z', satelite: 'N20', frp: 1.28, confianca: 'n' }])
  expect(focosDoCSV(CAB, sim)).toEqual([])
  for (const recusa of ['Invalid MAP_KEY.', 'Exceeding allowed transaction limit.', '']) expect(() => focosDoCSV(recusa, sim)).toThrow('resposta inesperada')
})

test('até quando a NASA publicou cada satélite', () => {
  const r = publicadoAte('data_id,min_date,max_date\nMODIS_NRT,2026-11-01,2026-12-29\nMODIS_SP,2000-11-01,2026-10-31\nVIIRS_SNPP_NRT,2026-10-01,2026-11-02\nBA_MODIS,2000-11-01,2026-10-01\nLANDSAT_NRT,2022-06-20,\n')
  expect(r.MODIS).toEqual({ ultimo_dia: '2026-12-29', definitivo_ate: '2026-10-31' })
  expect(r.VIIRS_SNPP).toEqual({ ultimo_dia: '2026-11-02' })
  expect(r.LANDSAT).toBeUndefined()
  expect(publicadoAte('<html>fora do ar</html>')).toEqual({})
})

test('Terra e Aqua no mesmo arquivo: para um deles, o outro segue, e a data do produto não esconde a parada', () => {
  const sul = [['Terra', '2026-11-30'], ['Aqua', '2026-11-30'], ['Terra', '2026-12-01'], ['Aqua', '2026-12-02'], ['Aqua', '2026-12-01']]
  const vistos = { MODIS: vistoAte([CAB, ...sul.map(([s, d]) => `-20.5,-50.1,300,1,1,${d},512,${s},MODIS,60,6.1NRT,280,1.28,N`)].join('\n')) }
  expect(vistos.MODIS).toEqual({ Terra: '2026-12-01', Aqua: '2026-12-02' })
  const ate = publicadoAte('data_id,min_date,max_date\nMODIS_NRT,2026-11-01,2026-12-03\nMODIS_SP,2000-11-01,2026-10-31\nVIIRS_NOAA20_NRT,2026-10-01,2026-12-03\nVIIRS_SNPP_SP,2012-01-20,2026-09-30')
  const c = (codigo, produto, erro = null) => ({ codigo, produto, coletou: !erro, erro })
  const r = paraRegistrar([c('N20', 'VIIRS_NOAA20'), c('Terra', 'MODIS'), c('Aqua', 'MODIS')], ate, vistos)
  expect(r.filter(x => x.codigo).map(x => [x.codigo, x.ultimo_dia])).toEqual([['N20', '2026-12-03'], ['Terra', '2026-12-01'], ['Aqua', '2026-12-02']])
  // o definitivo vai por produto, também o do satélite aposentado
  expect(r.filter(x => !x.codigo)).toEqual([{ produto: 'MODIS', definitivo_ate: '2026-10-31' }, { produto: 'VIIRS_SNPP', definitivo_ate: '2026-09-30' }])
  // sumiu dos três dias pedidos: vai sem dia novo, mesmo com a NASA dizendo que o MODIS está em dia
  expect(paraRegistrar([c('Terra', 'MODIS')], ate, { MODIS: { Aqua: '2026-12-03' } })[0].ultimo_dia).toBeUndefined()
  // a consulta grande falhou: isso é falha nossa, vale a data do produto
  expect(paraRegistrar([c('Aqua', 'MODIS', 'HTTP 500')], ate, {})[0]).toEqual({ codigo: 'Aqua', produto: 'MODIS', coletou: false, erro: 'HTTP 500', ultimo_dia: '2026-12-03' })
  expect(() => vistoAte('Exceeding allowed transaction limit.')).toThrow('resposta inesperada')
})

test('nenhuma coleta pede satélite aposentado: Suomi NPP (02/11/2026) e Terra (01/12/2026)', () => {
  expect(SENSORES.map(s => [s.produto, ...s.satelites])).toEqual([['VIIRS_NOAA20', 'N20'], ['MODIS', 'Aqua']])
  // produto que já trouxe mais de um satélite: a data dele não prova nada, tem de olhar um por um
  expect(SENSORES.find(s => s.produto === 'MODIS').juntos).toBe(true)
  const fs = require('node:fs')
  for (const f of ['ingest-focos/index.ts', 'monitorar-alertas/index.ts']) expect(fs.readFileSync(`supabase/functions/${f}`, 'utf8')).not.toContain('VIIRS_SNPP_NRT')
})

test('no desenho do painel do CAR, um VIIRS por vez: Suomi NPP até 1º/11/2026, NOAA-20 depois', () => {
  const vm = require('node:vm'), fs = require('node:fs')
  const linha = fs.readFileSync('js/mapa-car-dados.js', 'utf8').split('\n').find(l => l.startsWith('const cpnFocoDaSerie'))
  const vale = vm.runInNewContext(linha.replace('const cpnFocoDaSerie =', '').replace(/;$/, ''))
  const f = (satelite, data_hora) => vale({ satelite, data_hora })
  expect([f('N', '2026-11-01T18:00:00+00:00'), f('N20', '2026-11-01T18:00:00+00:00'), f('N20', '2026-11-02T06:00:00+00:00'), f('N', '2026-11-02T06:00:00+00:00')]).toEqual([true, false, true, false])
  expect([f('Terra', '2026-08-01T01:00:00+00:00'), f('Aqua', '2027-08-01T18:00:00+00:00')]).toEqual([true, true])
})
