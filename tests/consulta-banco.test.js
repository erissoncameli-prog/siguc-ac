// Consulta ao banco aprovada sozinha (.claude/hooks/consulta-banco.mjs): só leitura passa; o resto continua pedindo confirmação.
const { test, expect } = require('@playwright/test')
const { execFileSync } = require('child_process')
const path = require('path')

const HOOK = path.join(__dirname, '..', '.claude', 'hooks', 'consulta-banco.mjs')
const roda = query => { const r = execFileSync('node', [HOOK], { input: JSON.stringify({ tool_input: { project_id: 'x', query } }), encoding: 'utf8' }); return r.trim() ? JSON.parse(r).hookSpecificOutput : null }

test('consulta passa, e vai ao banco travada para leitura', () => {
  for (const q of ['select 1', 'SELECT * FROM usuarios WHERE ativo;', 'with a as (select 1) select * from a', "select 'update usuarios; drop table x' as texto", 'explain select 1', 'show timezone',
    'select criado_em, updated_at from t -- delete depois\nlimit 5', "select $$insert into t$$ as t", 'set transaction read only; select 2', 'select "update" from t']) {
    const r = roda(q)
    expect(r, q).toBeTruthy()
    expect(r.permissionDecision).toBe('allow')
    expect(r.updatedInput.project_id).toBe('x')
    expect(r.updatedInput.query).toMatch(/^set transaction read only;\n/)
    expect(r.updatedInput.query.match(/set transaction/g)).toHaveLength(1)
  }
})

test('gravação, mais de um comando e truque de aspas continuam pedindo confirmação', () => {
  for (const q of ['update usuarios set ativo = false', 'select 1; delete from t', 'with a as (delete from t returning *) select * from a', 'select 1 into nova; create table x()', 'commit; select 1', 'set transaction read only; commit; delete from t',
    "select E'\\'; delete from t; --'", "select 'aberta; delete from t", 'select pg_terminate_backend(1)', "select set_config('role','x',true)", 'select * from vault.decrypted_secrets', 'do $$ begin end $$', 'begin; select 1; rollback', '', 'select 1 as a$x$ ; commit; delete from t; select 1 as b$x$', 'select 1 -- x\r; commit; delete from t', 'select /* a /* b */ ; delete from t */ 1'])
    expect(roda(q), q).toBeNull()
})

test('pedido ilegível não aprova nada', () => {
  expect(execFileSync('node', [HOOK], { input: 'isto não é json', encoding: 'utf8' }).trim()).toBe('')
})
