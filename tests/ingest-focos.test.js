// ── Coleta diária de focos (supabase/functions/ingest-focos/janela.ts) · dados inventados, sem rede ──
// De julho a dezembro de 2026 a rotina apagava 72 horas e regravava 3 dias corridos: todo dia sumia a passagem da tarde.
const { test, expect } = require('@playwright/test')
const J = require('../supabase/functions/ingest-focos/janela.ts')

// banco de mentira com o que a rotina usa (inclusive o corte da API em 1.000 linhas)
function banco(linhas = []) {
  const t = linhas.map((l, i) => ({ id: i + 1, ...l })); let id = t.length
  const consulta = (acao) => {
    const f = []; let faixa = [0, 999]
    const q = { eq: (c, v) => (f.push(l => l[c] === v), q), in: (c, v) => (f.push(l => v.includes(l[c])), q), order: () => q, range: (a, b) => ((faixa = [a, Math.min(b, a + 999)]), q),
      gte: (c, v) => (f.push(l => Date.parse(l[c]) >= Date.parse(v)), q), lt: (c, v) => (f.push(l => Date.parse(l[c]) < Date.parse(v)), q),
      then: r => { const s = t.filter(l => f.every(g => g(l))); if (acao === 'apagar') { s.forEach(l => t.splice(t.indexOf(l), 1)); return r({ error: null }) } r({ data: s.slice(faixa[0], faixa[1] + 1), error: null }) } }
    return q
  }
  return { t, falhaGravar: false, from() { const b = this; return { select: () => consulta('ler'), delete: () => consulta('apagar'),
    insert: async l => { if (b.falhaGravar) return { error: { message: 'cheio' } }; l.forEach(x => t.push({ id: ++id, ...x })); return { error: null } } } } }
}
const foco = (dia, hora, i = 0, satelite = 'N20') => ({ lat: -9 - i / 1000, lon: -70, data_hora: `${dia}T${hora}:00Z`, satelite, fonte: 'FIRMS', frp: 1, confianca: 'n' })

test('dia após dia, nenhuma passagem se perde: nem a da tarde, nem com a mesma coleta repetida', async () => {
  const db = banco(), dias = Array.from({ length: 8 }, (_, i) => J.somaDias('2026-09-01', i))
  const fonte = dias.flatMap(d => [foco(d, '05:40'), foco(d, '18:10'), foco(d, '18:10', 1)])
  for (const hoje of dias) for (let vez = 0; vez < 2; vez++) {
    const { desde, ate } = J.janela({}, hoje, 3)
    // às 09h15 UTC a tarde do próprio dia ainda não existe na fonte
    const veio = fonte.filter(f => f.data_hora >= desde + 'T00' && f.data_hora < hoje + 'T09:15')
    await J.gravar(db, 'FIRMS', ['N20'], desde, J.diasEntre(desde, ate), veio)
  }
  const tarde = db.t.filter(f => f.data_hora.includes('T18:10'))
  expect(tarde).toHaveLength(7 * 2)
  expect(db.t).toHaveLength(8 + 7 * 2)
  expect(new Set(db.t.map(f => f.id)).size).toBe(db.t.length)
  expect(db.t.find(f => f.data_hora === '2026-09-01T05:40:00Z').id, 'o foco guardado não troca de id').toBe(1)
})

test('troca só o satélite e os dias pedidos; resposta vazia ou pela metade não apaga; falha ao gravar também não', async () => {
  const guardado = [foco('2026-09-01', '18:10'), foco('2026-09-02', '18:10'), foco('2026-09-02', '18:10', 5), foco('2026-09-02', '14:00', 0, 'Terra'), { ...foco('2026-09-02', '18:10', 9), fonte: 'BDQUEIMADAS' }]
  let db = banco(guardado)
  // a NASA corrigiu a posição de um dos dois
  expect(await J.gravar(db, 'FIRMS', ['N20'], '2026-09-02', 1, [foco('2026-09-02', '18:10'), foco('2026-09-02', '18:10', 6)])).toEqual({ incluidos: 1, retirados: 1, suspeita: false })
  expect(db.t.map(f => f.id).sort()).toEqual([1, 2, 4, 5, 6])
  db = banco(guardado)
  expect(await J.gravar(db, 'FIRMS', ['N20'], '2026-09-02', 1, [])).toEqual({ incluidos: 0, retirados: 0, suspeita: true })
  expect(db.t).toHaveLength(5)
  db.falhaGravar = true
  await expect(J.gravar(db, 'FIRMS', ['N20'], '2026-09-02', 1, [foco('2026-09-02', '18:10', 7), foco('2026-09-02', '18:10', 8)])).rejects.toThrow('gravação')
  expect(db.t).toHaveLength(5)
})

test('mais de 1.000 focos no período: a leitura vai em páginas e nada é gravado de novo', async () => {
  const muitos = Array.from({ length: 2300 }, (_, i) => foco('2026-09-10', '18:10', i)), db = banco(muitos)
  expect(await J.gravar(db, 'FIRMS', ['N20'], '2026-09-10', 1, muitos)).toEqual({ incluidos: 0, retirados: 0, suspeita: false })
  expect(db.t).toHaveLength(2300)
})

test('recarga: o conferido até onde existe, o recente depois; de 5 em 5 dias, sem pular nem repetir dia', () => {
  const sp = J.conferidoAte('data_id,min_date,max_date\nMODIS_NRT,2026-11-01,2026-12-29\nMODIS_SP,2000-11-01,2026-10-31\nVIIRS_NOAA20_SP,2018-04-01,2026-09-30\n')
  expect(sp).toEqual({ MODIS: '2026-10-31', VIIRS_NOAA20: '2026-09-30' })
  const p = J.pedidos('VIIRS_NOAA20', '2026-09-20', '2026-10-12', sp.VIIRS_NOAA20)
  expect(p.map(x => [x.produto.slice(13), x.desde, x.dias])).toEqual([['SP', '2026-09-20', 5], ['SP', '2026-09-25', 5], ['SP', '2026-09-30', 1], ['NRT', '2026-10-01', 5], ['NRT', '2026-10-06', 5], ['NRT', '2026-10-11', 2]])
  expect(J.pedidos('MODIS', '2026-12-27', '2026-12-29')).toEqual([{ produto: 'MODIS_NRT', desde: '2026-12-27', dias: 3 }])
  expect(J.janela(null, '2026-12-29', 3)).toEqual({ desde: '2026-12-27', ate: '2026-12-29', recarga: false })
  expect(J.janela({ desde: '2026-07-01', ate: '2026-07-31' }, '2026-12-29', 3).recarga).toBe(true)
  for (const ruim of [{ desde: '2026-07-01', ate: '2026-08-15' }, { desde: '2026-08-01', ate: '2026-07-01' }, { desde: '01/07/2026' }, { desde: '2027-01-01' }]) expect(() => J.janela(ruim, '2026-12-29', 3)).toThrow()
})

test('leitura da linha: hora sem zero à esquerda, satélite com outro nome, fora do Acre', () => {
  const r = J.linhas('MODIS', [{ latitude: '-9.1', longitude: '-70.2', acq_date: '2026-09-02', acq_time: '615', satellite: 'A', frp: '12.5', confidence: '80' },
    { latitude: '-9.1', longitude: '-60', acq_date: '2026-09-02', acq_time: '1810', satellite: 'Terra' }, { latitude: 'x', longitude: '1', acq_date: '2026-09-02' }], (la, lo) => lo < -66)
  expect(r).toEqual({ fora: 1, linhas: [{ lat: -9.1, lon: -70.2, data_hora: '2026-09-02T06:15:00Z', satelite: 'Aqua', fonte: 'FIRMS', frp: 12.5, confianca: '80' }] })
})
