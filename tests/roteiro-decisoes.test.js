// A trava dos Primeiros cadastros: módulo ou tabela nova sem decisão não vai ao ar (scripts/roteiro-decisoes.js, .claude/hooks/antes-de-publicar.mjs).
const { test, expect } = require('@playwright/test')
const { spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { novidades, tabelasLidas, conferir, ler, semana } = require('../scripts/roteiro-decisoes.js')

const RAIZ = path.join(__dirname, '..'), HOOK = path.join(RAIZ, '.claude/hooks/antes-de-publicar.mjs')
const CONTA = { nome: '476_roteiro.sql', sql: "CREATE OR REPLACE FUNCTION _rot_conta(p text) RETURNS int AS $$ SELECT count(*) FROM frota_veiculos v JOIN brigadas b ON true $$;\nCREATE OR REPLACE FUNCTION ct_rotina() RETURNS int AS $$ SELECT 1 $$;" }
const NOVA = { nome: '490_x.sql', sql: 'CREATE TABLE IF NOT EXISTS x_bens (id int);\nCREATE TABLE x_usos (id int);' }
const conf = (decisoes, migrations = [CONTA, NOVA]) => conferir({ migrations, passos: ['veiculo', 'setor'], d: { desde: 480, decisoes } })
const dec = (itens, x) => ({ de: '490_x', itens, saida: 'nada', motivo: 'Nasce do uso, ninguém precisa cadastrar antes.', ...x })

test.describe('o que conta como novidade', () => {
  test('tabela, módulo e coluna; comentário e tabela temporária não', () => {
    const r = novidades(`-- CREATE TABLE fantasma (id int);
      /* CREATE TABLE outra (id int); */
      CREATE TEMP TABLE _x AS SELECT 1; CREATE TABLE public.Bens (id int); CREATE UNLOGGED TABLE fila (id int);
      INSERT INTO modulos (chave, nome) VALUES ('um', 'Um (teste)'), ('dois', 'Dois') ON CONFLICT DO NOTHING;
      INSERT INTO modulos (chave, nome) SELECT 'tres', 'Três' WHERE true;
      INSERT INTO modulo_unidades (modulo_id) VALUES ('não é módulo');
      ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS apelido text, ADD COLUMN ramal text; ALTER TABLE bens ADD COLUMN cor text;`)
    expect(r.itens.sort()).toEqual(['bens', 'fila', 'modulo:dois', 'modulo:tres', 'modulo:um'])
    expect(r.colunas).toEqual(['usuarios.apelido', 'usuarios.ramal'])
  })
  test('mexer no que o roteiro lê', () => {
    const lidas = new Set(['frota_veiculos'])
    expect(novidades('ALTER TABLE frota_veiculos DROP COLUMN placa;', lidas).itens).toEqual(['muda:frota_veiculos'])
    expect(novidades('ALTER TABLE frota_veiculos RENAME TO carros;', lidas).itens).toEqual(['muda:frota_veiculos'])
    expect(novidades('DROP TABLE IF EXISTS frota_veiculos;', lidas).itens).toEqual(['muda:frota_veiculos'])
    expect(novidades('ALTER TABLE frota_veiculos ALTER COLUMN placa DROP NOT NULL; ALTER TABLE frota_veiculos RENAME CONSTRAINT a TO b; ALTER TABLE outra DROP COLUMN x;', lidas).itens).toEqual([])
  })
  test('linha nova no que o roteiro conta e função do roteiro trocada aparecem, sem travar', () => {
    const r = novidades("INSERT INTO frota_veiculos (placa) VALUES ('x'); INSERT INTO outra VALUES (1); SELECT pg_get_functiondef('_rot_conta(text)'::regprocedure);", new Set(['frota_veiculos']))
    expect(r.itens).toEqual([]); expect(r.mexe).toEqual(['linhas em frota_veiculos', '_rot_conta'])
  })
  test('as tabelas lidas por uma função que a conta chama também valem', () => {
    const l = tabelasLidas([{ nome: '463_p.sql', sql: 'CREATE OR REPLACE FUNCTION _pat_plano() RETURNS int AS $$ SELECT 1 FROM asl_nomes $$;' }, { nome: '476_r.sql', sql: 'CREATE OR REPLACE FUNCTION _rot_conta(p text) RETURNS int AS $$ SELECT count(*) FROM _pat_plano() x JOIN cargos c ON true $$;' }])
    expect([...l].sort()).toEqual(['asl_nomes', 'cargos'])
  })
  test('as tabelas lidas saem da versão mais nova da função', () => {
    expect([...tabelasLidas([CONTA])].sort()).toEqual(['brigadas', 'frota_veiculos'])
    expect([...tabelasLidas([CONTA, { nome: '480_y.sql', sql: 'CREATE OR REPLACE FUNCTION _rot_conta(p text) RETURNS int AS $$ SELECT 1 FROM setores -- JOIN nada\n $$;' }])]).toEqual(['setores'])
  })
})

test.describe('a decisão', () => {
  test('sem decisão, recusa e diz o que falta; migration antiga não é cobrada', () => {
    expect(conf([]).faltam).toEqual([{ de: '490_x', itens: ['x_bens', 'x_usos'] }])
    expect(conf([dec(['x_bens'])]).faltam).toEqual([{ de: '490_x', itens: ['x_usos'] }])
    expect(conf([], [CONTA, { ...NOVA, nome: '470_x.sql' }]).faltam).toEqual([])
    expect(conf([], [CONTA, { ...NOVA, nome: 'sem_numero.sql' }]).faltam).toHaveLength(1)
  })
  test('as cinco saídas valem', () => {
    const r = conf([dec(['x_bens'], { saida: 'passo', passos: ['veiculo'], motivo: undefined }), dec(['x_usos'], { saida: 'aviso', rotina: 'ct_rotina' })])
    expect(r.faltam).toEqual([]); expect(r.erros).toEqual([]); expect(r.abertas).toEqual([])
    const p = conf([dec(['x_bens'], { saida: 'pendente', motivo: 'Espera o dono dizer quem cuida.' }), dec(['x_usos'], { saida: 'proposta', motivo: 'Quem cuida? Ao Super Admin.' })])
    expect(p.faltam).toEqual([]); expect(p.erros).toEqual([]); expect(p.abertas.map(x => x.saida)).toEqual(['pendente', 'proposta'])
  })
  test('coluna nova não trava; com decisão, sai da lista', () => {
    const m = [CONTA, { nome: '490_x.sql', sql: 'ALTER TABLE usuarios ADD COLUMN apelido text, ADD COLUMN ramal text;' }]
    expect(conf([], m)).toMatchObject({ faltam: [], erros: [], colunas: [{ de: '490_x', colunas: ['usuarios.apelido', 'usuarios.ramal'] }] })
    expect(conf([dec(['usuarios.ramal'])], m)).toMatchObject({ faltam: [], erros: [], colunas: [{ de: '490_x', colunas: ['usuarios.apelido'] }] })
  })
  for (const [nome, x, frase] of [
    ['pergunta que não existe', { saida: 'passo', passos: ['inventada'] }, 'não existe em ROT_PASSOS'], ['passo sem dizer qual', { saida: 'passo' }, 'diga em "passos"'], ['sem motivo', { motivo: 'não' }, 'escreva o motivo'],
    ['aviso sem rotina', { saida: 'aviso' }, 'diga em "rotina"'], ['rotina que não existe', { saida: 'aviso', rotina: 'outra_rotina' }, 'diga em "rotina"'], ['saída inventada', { saida: 'talvez' }, 'a saída é uma destas'],
  ]) test(`com erro: ${nome}`, () => { const r = conf([dec(['x_bens', 'x_usos'], x)]); expect(r.erros.join('\n')).toContain(frase) })
  test('com erro: item repetido ou que a migration não cria', () => {
    expect(conf([dec(['x_bens', 'x_usos']), dec(['x_bens'])]).erros.join()).toContain('duas decisões')
    expect(conf([dec(['x_bens', 'x_usos', 'x_sumiu'])]).erros.join()).toContain('nome errado?')
    expect(conf([dec([])]).erros.join()).toContain('sem itens')
  })
  test('no projeto de verdade: tudo decidido, e a conferência roda', () => {
    const r = conferir(ler(RAIZ)); expect(r.faltam).toEqual([]); expect(r.erros).toEqual([])
    expect(spawnSync('node', ['scripts/roteiro-decisoes.js', '--lista'], { cwd: RAIZ, encoding: 'utf8' }).status).toBe(0)
    expect(fs.readFileSync(path.join(RAIZ, 'scripts/guardrails.sh'), 'utf8')).toContain('node scripts/roteiro-decisoes.js')
    expect(fs.readFileSync(path.join(RAIZ, '.claude/settings.json'), 'utf8')).toContain('antes-de-publicar.mjs')
  })
})

test.describe('a ronda da semana', () => {
  const projeto = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ronda-')), cria = (f, t = 'x') => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t) }
    const git = (a, dias = 0) => { const em = new Date(Date.now() - dias * 864e5).toISOString(), r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@exemplo.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd: d, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: em, GIT_COMMITTER_DATE: em } }); expect(r.status, r.stderr).toBe(0) }
    git(['init', '-q', '-b', 'main']); return { d, cria, salva: (dias, f) => { cria(f, f + dias); git(['add', '-A']); git(['commit', '-q', '-m', f], dias) }, git }
  }
  test('só o que entrou nos últimos oito dias', () => {
    const p = projeto(); p.salva(30, 'supabase/migrations/470_velha.sql'); p.salva(9, 'pages/velha.html'); p.salva(7, 'supabase/migrations/490_nova.sql'); p.salva(7, 'supabase/migrations/470_velha.sql'); p.salva(1, 'pages/nova.html')
    expect(semana(p.d, 8, 'main')).toMatchObject({ commits: 3, migrations: ['490_nova'], paginas: ['pages/nova.html'] }); fs.rmSync(p.d, { recursive: true })
  })
  test('toda consulta pronta da ronda passa sem pedir permissão', async () => {
    const { consultaSoLeitura } = await import('file://' + path.join(RAIZ, '.claude/hooks/consulta-banco.mjs')), agente = fs.readFileSync(path.join(RAIZ, '.claude/agents/primeiros-cadastros.md'), 'utf8')
    const daRonda = [...agente.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]), abertas = ler(RAIZ).d.decisoes.filter(x => ['proposta', 'pendente'].includes(x.saida))
    expect(daRonda.length).toBeGreaterThan(0); for (const q of daRonda) expect(consultaSoLeitura(q), q).toBeTruthy()
    for (const x of abertas) { expect(x.quando, x.de).toBeTruthy(); if (!/^Fato de fora: /.test(x.quando)) expect(consultaSoLeitura(x.quando), x.quando).toBeTruthy() }
  })
  test('histórico curto: diz que não dá, em vez de tratar tudo como novo', () => {
    const p = projeto(); p.salva(30, 'supabase/migrations/470_velha.sql'); p.salva(1, 'supabase/migrations/490_nova.sql')
    const curta = p.d + '-curta'; expect(spawnSync('git', ['clone', '-q', '--depth', '1', 'file://' + p.d, curta]).status).toBe(0)
    expect(semana(curta)).toBe(null)
    spawnSync('git', ['fetch', '-q', '--unshallow'], { cwd: curta }); expect(semana(curta).migrations).toEqual(['490_nova'])
    fs.rmSync(p.d, { recursive: true }); fs.rmSync(curta, { recursive: true })
  })
})

test.describe('antes de publicar', () => {
  let vai
  test.beforeAll(async () => { vai = (await import('file://' + HOOK)).vaiParaMain })
  test('reconhece o envio para a main', () => {
    for (const c of ['git push origin main', 'git push origin HEAD:main', 'git push origin HEAD:claude/x HEAD:main 2>&1 | tail -3', 'git add . && git commit -m "uma frase" && git push -u origin claude/x:main', 'git push origin +HEAD:refs/heads/main', 'git -C /tmp/x push origin main',
      'git -C "/tmp/com espaço" push origin main', 'git push --all', 'git push \\\n  origin main', "git push origin 'HEAD:main'", 'git commit -q -F - <<\'E\'\nMensagem\nE\ngit push origin HEAD:main', 'gh api -X PUT repos/a/b/pulls/12/merge', 'gh pr merge 12']) expect(vai(c, 'claude/x'), c).toBe(true)
    for (const c of ['git push', 'git push origin', 'git push -q', 'git push origin HEAD']) expect(vai(c, 'main'), c).toBe(true)
  })
  test('ramo de trabalho, outros comandos e texto citado passam', () => {
    for (const c of ['git push', 'git push -u origin claude/x', 'git push origin HEAD:claude/main-nova', 'git push origin HEAD:main --dry-run', 'git log origin/main', 'git fetch origin main && git push origin claude/x', 'git stash push main.js', 'gh api repos/a/b/pulls/12', 'git merge origin/main', '',
      'git commit -m "explica o git push origin main"', "echo 'git push origin main'", "cat > x.js <<'E'\nvai('git push origin main')\nE\nnode x.js", 'cat <<E\n"aspas sem par\ngit push origin main\nE']) expect(vai(c, 'claude/x'), c).toBe(false)
  })
  // Um projeto de mentira, com uma conferência que responde o que o teste quer
  const roda = (comando, conferencia) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'trava-')); fs.mkdirSync(path.join(d, 'scripts')); if (conferencia !== null) fs.writeFileSync(path.join(d, 'scripts/roteiro-decisoes.js'), conferencia)
    const r = spawnSync('node', [HOOK], { input: typeof comando === 'string' ? JSON.stringify({ tool_input: { command: comando } }) : 'isto não é json', encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: d } })
    fs.rmSync(d, { recursive: true }); return r
  }
  const FALTA = "console.log('Sem decisão em 490_x: x_bens'); process.exit(1)"
  test('recusa só quando falta decisão, e diz o que fazer', () => {
    const r = roda('git push origin HEAD:main', FALTA); expect(r.status).toBe(2); expect(r.stderr).toContain('Envio para a main recusado'); expect(r.stderr).toContain('490_x: x_bens')
    expect(roda('git push origin HEAD:claude/x', FALTA).status).toBe(0); expect(roda('git push origin HEAD:main', 'process.exit(0)').status).toBe(0)
  })
  test('defeito da própria conferência não trava o trabalho', () => {
    expect(roda('git push origin HEAD:main', "throw new Error('quebrou')").status).toBe(0); expect(roda('git push origin HEAD:main', null).status).toBe(0); expect(roda(null, FALTA).status).toBe(0)
  })
})
