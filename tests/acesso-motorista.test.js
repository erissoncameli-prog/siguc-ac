// Acesso do motorista (supabase/functions/gerar-login-motorista): conta que já tem dono nunca é aproveitada. Dados inventados.
// Executar: npx playwright test tests/acesso-motorista.test.js
const { test, expect } = require('@playwright/test')
const { recusaDaConta } = require('../supabase/functions/gerar-login-motorista/conta.ts')

// tabelas: { usuarios: [{ id: 'conta' }], … }; falha: tabela cuja consulta dá erro
const banco = (tabelas = {}, falha) => ({
  from: tabela => {
    const f = []
    const q = {
      select: () => q, eq: (c, v) => (f.push(x => x[c] === v), q), neq: (c, v) => (f.push(x => x[c] !== v), q),
      limit: async n => tabela === falha ? { data: null, error: { message: 'fora do ar' } } : { data: (tabelas[tabela] || []).filter(x => f.every(g => g(x))).slice(0, n), error: null },
    }
    return q
  },
})
const recusa = (tabelas, { cpf = false, falha } = {}) => recusaDaConta(banco(tabelas, falha), 'conta', 'mot-1', cpf)

test('conta sem dono pode ser aproveitada', async () => {
  expect(await recusa({ usuarios: [{ id: 'outra' }] })).toBe(null)
})

for (const [quem, tabelas] of Object.entries({
  'usuário do SIGUC': { usuarios: [{ id: 'conta' }] },
  brigadista: { brigadistas: [{ usuario_id: 'conta' }] },
  'monitor do Biomonitor': { monitores_biodiversidade: [{ usuario_id: 'conta' }] },
  pesquisador: { pesquisadores: [{ user_id: 'conta' }] },
})) test(`conta de ${quem} é recusada, com o que fazer`, async () => {
  expect(await recusa(tabelas)).toMatch(/ligue o motorista à conta que já existe/)
})

test('conta de outro motorista é recusada, mesmo no login por CPF', async () => {
  expect(await recusa({ frota_motoristas: [{ id: 'mot-2', usuario_id: 'conta' }] }, { cpf: true })).toMatch(/outro motorista/)
})

test('login do próprio CPF que parou no meio é retomado', async () => {
  expect(await recusa({ usuarios: [{ id: 'conta' }] }, { cpf: true })).toBe(null)
  expect(await recusa({ usuarios: [{ id: 'conta' }], brigadistas: [{ usuario_id: 'conta' }] }, { cpf: true })).toMatch(/já é a conta/)
})

test('consulta que falha recusa, nunca libera', async () => {
  await expect(recusa({}, { falha: 'pesquisadores' })).rejects.toThrow(/Tente de novo/)
})
