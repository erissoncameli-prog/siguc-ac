// Leitura do CSV de ASV do IBAMA (supabase/functions/sincronizar-sinaflor/asv.ts). Dados inventados.
const { test, expect } = require('@playwright/test')
const { registrosDoAcre } = require('../supabase/functions/sincronizar-sinaflor/asv.ts')

const CAB = 'NRO_REGISTRO;DATA_DE_EMISSAO;NRO_AUTORIZACAO;DATA_DE_VALIDADE;UF;MUNICIPIO;NOME_DETENTOR;LATITUDE_PONTO_CENTR_EMPREEND;NOME_DO_RT;AREA_TOTAL_PROJ;SITUACAO'
const linha = (aut, uf, rt, sit = 'Autorização Emitida', nome = 'Teste') =>
  `1;18/06/2026;${aut};18/06/2028;${uf};RIO BRANCO;${nome};-9,529977;${rt};9.592;${sit}`

test('cabeçalho em maiúsculas com BOM: acha o Acre e converte data, área e coordenada', () => {
  const { registros } = registrosDoAcre('\uFEFF' + [CAB, linha('A1', 'AC', 'x'), linha('B1', 'SP', 'x')].join('\r\n'))
  expect(registros).toHaveLength(1)
  expect(registros[0]).toMatchObject({ fonte_id: 'A1', data_emissao: '2026-06-18', data_validade: '2028-06-18', area_ha: 9.592, lat: -9.529977, status: 'vigente' })
})

test('cabeçalho antigo, em minúsculas, continua valendo', () => {
  expect(registrosDoAcre([CAB.toLowerCase(), linha('A1', 'AC', 'x')].join('\n')).registros).toHaveLength(1)
})

test('mesma autorização com dois responsáveis técnicos vira um registro só', () => {
  const r = registrosDoAcre([CAB, linha('A1', 'AC', 'x'), linha('A1', 'AC', 'y'), linha('A2', 'AC', 'x', 'Autorização Suspensa')].join('\n'))
  expect(r.linhas).toBe(3)
  expect(r.registros.map(x => [x.fonte_id, x.status])).toEqual([['A1', 'vigente'], ['A2', 'suspensa']])
})

test('ponto e vírgula dentro de aspas não desloca as colunas', () => {
  const { registros } = registrosDoAcre([CAB, linha('A1', 'AC', 'x', undefined, '"Fazenda; ""Boa"""')].join('\n'))
  expect(registros[0]).toMatchObject({ nome_detentor: 'Fazenda; "Boa"', area_ha: 9.592 })
})

test('layout desconhecido ou Acre vazio é erro, nunca sucesso calado', () => {
  expect(() => registrosDoAcre('ESTADO;NUMERO\nAC;1')).toThrow(/uf/)
  expect(() => registrosDoAcre([CAB, linha('B1', 'SP', 'x')].join('\n'))).toThrow(/Acre/)
})
