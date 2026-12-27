// Alertas do DETER/INPE (supabase/functions/monitorar-alertas/deter.ts). Dados inventados.
const { test, expect } = require('@playwright/test')
const { linhasDETER } = require('../supabase/functions/monitorar-alertas/deter.ts')

const quadro = (x, y, l = .01) => [[[x, y], [x + l, y], [x + l, y + l], [x, y + l], [x, y]]]
const alerta = (gid, dia, x = -70, y = -9, classname = 'DESMATAMENTO_CR') =>
  ({ properties: { gid, classname, view_date: dia, municipality: 'Teste' }, geometry: { type: 'MultiPolygon', coordinates: [quadro(x, y)] } })
const sim = () => true

test('o mesmo alerta com outro gid tem a mesma chave; outra data ou outro lugar, não', () => {
  const chave = (...a) => linhasDETER([alerta(...a)], sim)[0].fonte_id
  expect(chave('49873_curr', '2026-12-01')).toBe(chave('49810_curr', '2026-12-01'))
  expect(chave('1_hist', '2026-12-01T00:00:00Z')).toBe(chave('49810_curr', '2026-12-01'))
  expect(chave('49810_curr', '2026-12-02')).not.toBe(chave('49810_curr', '2026-12-01'))
  expect(chave('49810_curr', '2026-12-01', -70.001)).not.toBe(chave('49810_curr', '2026-12-01'))
  expect(linhasDETER([alerta('1_curr', '2026-12-01'), alerta('2_curr', '2026-12-01')], sim)).toHaveLength(1)
})

test('a linha leva data da imagem, tipo, ponto e desenho; fora do Acre ou sem desenho não entra', () => {
  const [l] = linhasDETER([alerta('1_curr', '2026-12-01', -70, -9, 'CS_DESORDENADO')], sim)
  expect(l).toMatchObject({ fonte: 'DETER', tipo: 'degradacao', data_referencia: '2026-12-01', municipio: 'Teste' })
  expect(l.poligono).toMatch(/^MULTIPOLYGON\(\(\(-70 -9,/)
  expect(l).not.toHaveProperty('criado_em')
  expect(linhasDETER([alerta('1_curr', '2026-12-01')], () => false)).toHaveLength(0)
  expect(linhasDETER([{ properties: { view_date: '2026-12-01' }, geometry: null }], sim)).toHaveLength(0)
})

test('recarga de período antigo não conta como novidade', () => {
  const [l] = linhasDETER([alerta('1_hist', '2026-03-05')], sim, true)
  expect(l.criado_em).toBe('2026-03-05T12:00:00Z')
  expect(l.notificado_em).toBeTruthy()
})
