// Linha do Tempo do Mapa das UCs: o que se diz de cada ano e de cada dia (js/mapa-linha-tempo.js, funções puras; não precisa
// de servidor). A tela é conferida em tests/mapa-tempo.test.js.
//
// O QUE ESTE TESTE TRAVA:
//  - o que o Sigabio não tem sai como "—" com o motivo, nunca como zero; consulta que falhou diz que falhou;
//  - ano corrente sai como temporada em curso só até 4 de novembro;
//  - zero de verdade (nenhum foco no dia) continua sendo zero;
//  - nas barras, trecho sem dado sai sombreado, e o centro da barra cai no lugar da bolinha da régua.
const path = require('node:path')
const { test, expect } = require('@playwright/test')
const M = {}
test.beforeAll(() => { global.window = M; require(path.join(__dirname, '..', 'js', 'mapa-linha-tempo.js')); delete global.window })

const HOJE = new Date('2026-09-23T12:00:00')
const F = { 2010: { ano: 2010, focos: 10393, periodo_fim: '2010-11-04' }, 2024: { ano: 2024, focos: 47805, periodo_fim: '2024-11-04' }, 2026: { ano: 2026, focos: 1660, periodo_fim: '2026-09-23' } }
const P = { 2024: { ano: 2024, poligonos: 5699, area_ha: '41135' }, 2025: { ano: 2025, poligonos: 5096, area_ha: '27546' } }
const ano = (a, o) => M.tlDescreverAno(a, F[a], P[a], { hoje: HOJE, ...o })

test('ano fechado: os números do banco e o período de cada um', () => {
  const d = ano(2024)
  expect(d.desmat).toEqual({ n: 41135, texto: '41.135 ha', detalhe: '5.699 áreas, 08/2023 a 07/2024' })
  expect(d.focos).toEqual({ n: 47805, texto: '47.805', detalhe: 'Temporada de 01/07 a 04/11' })
  expect(d.avisos).toEqual([])
})

test('sem dado: diz o motivo, e falha de consulta não vira "ainda não publicou"', () => {
  expect(ano(2025).focos).toEqual({ n: null, texto: '—', detalhe: 'Sem registro neste ano' })
  expect(ano(2026).desmat).toEqual({ n: null, texto: '—', detalhe: 'O INPE ainda não publicou' })
  expect(ano(2005).desmat.detalhe).toBe('O INPE conta por ano desde 2008')
  const e = ano(2025, { erroFocos: true, erroProdes: true })
  expect(e.focos.detalhe).toBe('Não foi possível consultar'); expect(e.desmat.texto).toBe('27.546 ha')
  expect(M.tlDescreverAno(2026, null, null, { erroProdes: true }).desmat.detalhe).toBe('Não foi possível consultar')
})

test('temporada em curso só até 4 de novembro; antes de 2012, o aviso de que não se compara', () => {
  expect(ano(2026).focos.detalhe).toBe('Temporada em curso, até 23/09')
  expect(ano(2026, { hoje: new Date('2026-11-05T08:00:00') }).focos.detalhe).toBe('Temporada de 01/07 a 04/11')
  expect(ano(2010).avisos.join(' ')).toContain('não compare os focos com os de 2012 em diante')
})

test('dia: zero é zero, e o que falta diz por quê', () => {
  const dia = (chave, s, o) => M.tlDescreverDia({ chave, focos: null, alertas: null, desmat: null, ...s }, { hoje: '2026-12-29', ...o })
  expect(dia('2026-12-10', { focos: 0, alertas: 0, desmat: 0 })).toMatchObject({ desmat: { n: 0, texto: '0 ha', detalhe: 'Nenhum alerta do DETER' }, focos: { n: 0, texto: '0', detalhe: 'Nenhum neste dia' } })
  expect(dia('2026-12-10', { focos: 3, alertas: 1, desmat: 12.5 })).toMatchObject({ desmat: { texto: '12,5 ha', detalhe: '1 alerta do DETER' }, focos: { texto: '3' } })
  expect(dia('2026-12-28', { focos: 1 }).desmat.detalhe).toBe('O INPE ainda não publicou este dia')
  expect(dia('2023-03-10').desmat.detalhe).toBe('Por dia, só desde 08/2024')
  expect(dia('2023-03-10').focos).toMatchObject({ texto: '—', detalhe: 'Antes de 2026, só de 01/07 a 04/11' })
  expect(dia('2026-12-29', { focos: 0 }).focos.detalhe).toBe('Até agora, hoje')
  expect(dia('2026-12-10', {}, { erro: true }).focos.detalhe).toBe('Não foi possível consultar')
})

test('séries e barras: sem dado é null e sai sombreado; o centro da barra segue a régua', () => {
  const s = M.tlSerieAnos(2001, 2026, { focos: F, prodes: P }, HOJE)
  expect(s).toHaveLength(26)
  expect(s[23]).toMatchObject({ chave: 2024, desmat: 41135, focos: 47805, antigo: false }); expect(s[25]).toMatchObject({ desmat: null, focos: 1660, aberto: true }); expect(s[9].antigo).toBe(true)
  const h = M.tlBarrasHTML(s, 'desmat', x => x.rotulo).split('</span>')
  expect(h[0]).toContain('tl-nulo'); expect(h[0]).not.toContain('<i'); expect(h[23]).toContain('height:100.0%')
  expect(h[23]).toContain(`left:${+(23 / 25 * 100).toFixed(3)}%`)
  expect(M.tlMarcas(s, 'anos').map(m => m.texto)).toEqual(['2001', '2005', '2010', '2015', '2020', '2026'])
  const d = M.tlSerieDias('2026-12-01', '2026-12-05', [['2026-12-01', 0, null, null], ['2026-12-03', 4, 2, 31.5]])
  expect(d.map(x => x.focos)).toEqual([0, null, 4, null, null]); expect(d[2]).toMatchObject({ rotulo: '03/12/2026', alertas: 2, desmat: 31.5 })
  expect(M.tlBarrasHTML(d, 'focos', () => '').split('</span>')[0]).toContain('height:0%')       // zero não é sombreado
  expect(M.tlSerieAnos(2001, 2003, null).every(x => x.focos === null && x.desmat === null)).toBe(true)
})
