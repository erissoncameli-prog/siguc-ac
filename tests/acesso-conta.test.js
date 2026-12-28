// Acesso do motorista e do brigadista (supabase/functions/_shared/conta.ts): conta que já tem dono nunca é aproveitada. Dados inventados.
// Executar: npx playwright test tests/acesso-conta.test.js
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const { recusaDaConta } = require('../supabase/functions/_shared/conta.ts')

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
const PEDE = {
  motorista: { tabela: 'frota_motoristas', id: 'ficha', aceitaUsuario: () => false, saida: 'O que fazer.' },
  brigadista: { tabela: 'brigadistas', id: 'ficha', aceitaUsuario: p => p === 'brigadista', saida: 'O que fazer.' },
}
const recusa = (quem, tabelas, mais = {}, falha) => recusaDaConta(banco(tabelas, falha), 'conta', { ...PEDE[quem], ...mais })

for (const quem of ['motorista', 'brigadista']) {
  test(`${quem}: conta sem dono pode ser aproveitada, e a ligada à própria ficha também`, async () => {
    expect(await recusa(quem, { usuarios: [{ id: 'outra', perfil: 'gestor' }] })).toBe(null)
    expect(await recusa(quem, { [PEDE[quem].tabela]: [{ id: 'ficha', usuario_id: 'conta' }] })).toBe(null)
  })
  for (const [dono, tabelas] of Object.entries({
    'usuário do SIGUC': { usuarios: [{ id: 'conta', perfil: 'gestor' }] },
    'monitor que só usa o Biomonitor': { monitores_biodiversidade: [{ id: 'm', usuario_id: 'conta' }] },
    'outro brigadista': { brigadistas: [{ id: 'b', usuario_id: 'conta' }], usuarios: [{ id: 'conta', perfil: 'brigadista' }] },
    'outro motorista': { frota_motoristas: [{ id: 'x', usuario_id: 'conta' }] },
    pesquisador: { pesquisadores: [{ id: 'p', user_id: 'conta' }] },
  })) test(`${quem}: conta de ${dono} é recusada, com o que fazer`, async () => {
    expect(await recusa(quem, tabelas)).toMatch(/já é a conta de .* O que fazer\./)
  })
  test(`${quem}: consulta que falha recusa, nunca libera`, async () => {
    for (const t of ['usuarios', 'brigadistas', 'monitores_biodiversidade', 'pesquisadores', 'frota_motoristas']) await expect(recusa(quem, {}, {}, t)).rejects.toThrow(/Tente de novo/)
  })
}

test('tentativa que parou no meio é retomada', async () => {
  expect(await recusa('motorista', { usuarios: [{ id: 'conta', perfil: 'visualizador' }] }, { aceitaUsuario: () => true })).toBe(null)
  expect(await recusa('brigadista', { usuarios: [{ id: 'conta', perfil: 'brigadista' }] })).toBe(null)
})

test('as duas rotinas conferem o dono antes de trocar a senha', () => {
  for (const f of ['motorista', 'brigadista']) {
    const s = fs.readFileSync(require('node:path').join(__dirname, `../supabase/functions/gerar-login-${f}/index.ts`), 'utf8')
    expect(s.indexOf('if (recusa) throw')).toBeGreaterThan(s.indexOf('await recusaDaConta('))
    expect(s.indexOf('updateUserById(')).toBeGreaterThan(s.indexOf('if (recusa) throw'))
  }
})
