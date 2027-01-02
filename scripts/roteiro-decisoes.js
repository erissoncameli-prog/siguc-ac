// A trava dos Primeiros cadastros: todo módulo e toda tabela nova precisa de uma decisão em docs/roteiro/decisoes.json.
// Decisão = virou pergunta (passo), virou aviso no sino, não precisa de nada, falta programar (proposta) ou espera o dono (pendente).
// Quem decide é o agente .claude/agents/primeiros-cadastros.md.
//   node scripts/roteiro-decisoes.js           confere; sai com 1 se faltar decisão
//   node scripts/roteiro-decisoes.js --lista   mostra também o que está em aberto, as colunas novas e o que mexe no roteiro, para o agente olhar
//   node scripts/roteiro-decisoes.js --ronda   o mesmo, só do que entrou na main nos últimos oito dias; sai com 2 se a cópia não tem histórico para isso
// Roda em scripts/guardrails.sh (GitHub) e em .claude/hooks/antes-de-publicar.mjs (antes do envio para a main).
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const SAIDAS = ['passo', 'aviso', 'nada', 'proposta', 'pendente']
const num = nome => +(/^\d+/.exec(nome) || [Infinity])[0]   // migration sem número conta como nova
const limpo = sql => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n\r]*/g, ' ')
const achar = (s, re) => [...s.matchAll(re)]

// O que uma migration traz de novo. `lidas` = tabelas que o roteiro consulta: apagar ou renomear algo nelas quebra a tela de todos.
function novidades(sql, lidas = new Set()) {
  const s = limpo(sql), itens = new Set(), colunas = [], mexe = new Set()
  for (const m of achar(s, /\bCREATE\s+(?:UNLOGGED\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?"?(\w+)/gi)) itens.add(m[1].toLowerCase())
  for (const m of achar(s, /\bINSERT\s+INTO\s+(?:public\.)?modulos\s*\(\s*(\w+)[^)]*\)\s*(?:VALUES\s*([\s\S]*?)|SELECT\s+([\s\S]*?));/gi)) {
    if (m[1].toLowerCase() !== 'chave') continue
    for (const c of m[2] ? achar(m[2], /(?:^|\)\s*,)\s*\(\s*'([\w-]+)'/g) : achar(m[3], /^\s*'([\w-]+)'/g)) itens.add('modulo:' + c[1])
  }
  for (const m of achar(s, /\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:public\.)?"?(\w+)"?([^;]*)/gi)) {
    const t = m[1].toLowerCase()
    for (const c of achar(m[2], /\bADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)/gi)) if (!itens.has(t)) colunas.push(`${t}.${c[1]}`)
    if (lidas.has(t) && /\bDROP\s+COLUMN\b|\bRENAME\s+(?:COLUMN|TO)\b/i.test(m[2])) itens.add('muda:' + t)
  }
  for (const m of achar(s, /\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?"?(\w+)/gi)) if (lidas.has(m[1].toLowerCase())) itens.add('muda:' + m[1].toLowerCase())
  // Não trava, mas o agente olha: linha nova em tabela que o roteiro conta muda o que falta, e a função do roteiro pode ter sido trocada
  for (const m of achar(s, /\bINSERT\s+INTO\s+(?:public\.)?"?(\w+)/gi)) if (lidas.has(m[1].toLowerCase())) mexe.add(`linhas em ${m[1].toLowerCase()}`)
  for (const m of achar(s, /(?<!\w)(_rot_\w+|roteiro_passos|_renova_itens|renovacoes_rotina|_pes_renova)(?!\w)/g)) mexe.add(m[1])
  return { itens: [...itens], colunas, mexe: [...mexe] }
}

// Tabelas que a conta dos passos e a dos avisos leem, também pelas funções que elas chamam: a última versão escrita por inteiro de cada uma
function tabelasLidas(migrations) {
  const lidas = new Set(), vistas = new Set(), fila = ['_rot_conta', '_renova_itens', '_pes_renova']
  while (fila.length) {
    const f = fila.pop()
    if (vistas.has(f)) continue
    vistas.add(f)
    const re = new RegExp(`CREATE OR REPLACE FUNCTION (?:public\\.)?${f}\\s*\\([\\s\\S]*?AS (\\$\\w*\\$)([\\s\\S]*?)\\1`, 'i')
    const corpo = migrations.map(m => m.sql.includes(f) ? re.exec(m.sql) : null).filter(Boolean).pop()
    if (!corpo) continue
    const c = limpo(corpo[2])
    for (const t of achar(c, /\b(?:FROM|JOIN)\s+([a-z]\w+)(?!\w|\s*\()/gi)) lidas.add(t[1].toLowerCase())
    for (const x of achar(c, /(?<!\w)(_\w+)\s*\(/g)) fila.push(x[1])
  }
  return lidas
}

// migrations: [{ nome, sql }] · passos: nomes em ROT_PASSOS · d: o conteúdo de decisoes.json
function conferir({ migrations, passos, d }) {
  const erros = [], faltam = [], colunas = [], mexe = [], lidas = tabelasLidas(migrations), dono = new Map(), tudo = migrations.map(m => m.sql).join('\n')
  const novas = migrations.filter(m => num(m.nome) > d.desde).map(m => ({ nome: m.nome.replace(/\.sql$/, ''), ...novidades(m.sql, lidas) }))
  for (const x of d.decisoes) {
    const onde = `${x.de}: ${(x.itens || []).join(', ')}`
    if (!Array.isArray(x.itens) || !x.itens.length) { erros.push(`${x.de}: decisão sem itens`); continue }
    if (!SAIDAS.includes(x.saida)) erros.push(`${onde} — a saída é uma destas: ${SAIDAS.join(', ')}`)
    if (x.saida === 'passo') {
      if (!(x.passos || []).length) erros.push(`${onde} — diga em "passos" qual pergunta cobre isto`)
      for (const p of x.passos || []) if (!passos.includes(p)) erros.push(`${onde} — a pergunta "${p}" não existe em ROT_PASSOS (js/roteiro.js)`)
    } else if (String(x.motivo || '').trim().length < 15) erros.push(`${onde} — escreva o motivo, em uma frase`)
    if (x.saida === 'aviso' && !(/^\w+$/.test(x.rotina || '') && new RegExp(`FUNCTION\\s+(?:public\\.)?${x.rotina}\\s*\\(`, 'i').test(tudo))) erros.push(`${onde} — diga em "rotina" a função do banco que avisa`)
    for (const i of x.itens) { const k = `${x.de}|${i}`; if (dono.has(k)) erros.push(`${onde} — "${i}" tem duas decisões`); dono.set(k, x) }
  }
  const usados = new Set()
  for (const m of novas) {
    const sem = m.itens.filter(i => { const k = `${m.nome}|${i}`; usados.add(k); return !dono.has(k) })
    if (sem.length) faltam.push({ de: m.nome, itens: sem })
    const soltas = m.colunas.filter(c => { const k = `${m.nome}|${c}`; usados.add(k); return !dono.has(k) })   // coluna pode ter decisão, mas não é obrigada
    if (soltas.length) colunas.push({ de: m.nome, colunas: soltas })
    if (m.mexe.length) mexe.push({ de: m.nome, mexe: m.mexe })
  }
  for (const k of dono.keys()) if (!usados.has(k)) erros.push(`${k.replace('|', ': ')} — está na lista, mas essa migration não cria isto (nome errado?)`)
  return { faltam, erros, colunas, mexe, abertas: d.decisoes.filter(x => ['proposta', 'pendente'].includes(x.saida)) }
}

function ler(raiz) {
  raiz = path.resolve(raiz)
  const dir = path.join(raiz, 'supabase/migrations')
  return {
    migrations: fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort((a, b) => num(a) - num(b) || (a < b ? -1 : 1)).map(nome => ({ nome, sql: fs.readFileSync(path.join(dir, nome), 'utf8') })),
    passos: Object.keys(require(path.join(raiz, 'js/roteiro.js')).ROT_PASSOS),
    d: JSON.parse(fs.readFileSync(path.join(raiz, 'docs/roteiro/decisoes.json'), 'utf8')),
  }
}

// O que entrou na main nos últimos dias. Compara com a cópia daquele dia, e não com a lista de commits: a sessão na nuvem baixa um histórico curto, e nele
// o Git dá a cópia inteira como novidade. Sem um commit daquela época, devolve null em vez de chutar.
function semana(raiz, dias = 8, ramo = 'origin/main') {
  const git = (...a) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8', maxBuffer: 1e8 }).trim()
  const base = git('log', '-1', '--first-parent', `--before=${dias} days ago`, '--format=%H', ramo)
  if (!base) return null
  const novos = pasta => git('diff', '--diff-filter=A', '--name-only', '--no-renames', base, ramo, '--', pasta).split('\n').filter(Boolean)
  return { base, dia: git('log', '-1', '--format=%cs', base), commits: +git('rev-list', '--count', `${base}..${ramo}`), migrations: novos('supabase/migrations').map(f => path.basename(f, '.sql')), paginas: novos('pages') }
}

module.exports = { novidades, tabelasLidas, conferir, ler, semana }

if (require.main === module) {
  const raiz = path.join(__dirname, '..'), tudo = ler(raiz), r = conferir(tudo), ronda = process.argv.includes('--ronda'), lista = ronda || process.argv.includes('--lista')
  if (ronda) {
    const s = semana(raiz)
    if (!s) { console.log('Histórico curto demais para a ronda. Rode: git fetch --shallow-since="10 days ago" origin main (se não bastar, 30 days ago)'); process.exit(2) }
    const novas = s.migrations.filter(m => num(m) > tudo.d.desde)
    console.log(`Desde ${s.dia} (${s.base.slice(0, 8)}): commits ${s.commits}, migrations novas ${s.migrations.length}, ${novas.length} delas com decisão (a lista começa depois da ${tudo.d.desde}). Páginas novas: ${s.paginas.join(', ') || 'nenhuma'}.`)
    for (const x of tudo.d.decisoes) if (novas.includes(x.de)) console.log(`  ${x.saida} · ${x.de}: ${x.itens.join(', ')}${x.passos ? ` → ${x.passos.join(', ')}` : ''}`)
    for (const k of ['colunas', 'mexe']) r[k] = r[k].filter(x => novas.includes(x.de))
  }
  for (const f of r.faltam) console.log(`Sem decisão em ${f.de}: ${f.itens.join(', ')}`)
  for (const e of r.erros) console.log(`Decisão com erro: ${e}`)
  if (r.faltam.length || r.erros.length) console.log('Chame o agente primeiros-cadastros (.claude/agents/primeiros-cadastros.md). Ele decide, ajusta o roteiro e escreve em docs/roteiro/decisoes.json.')
  if (r.abertas.length) console.log(`Em aberto: ${r.abertas.length} ${r.abertas.length === 1 ? 'decisão' : 'decisões'}${lista ? '' : ' (node scripts/roteiro-decisoes.js --lista)'}.`)
  if (lista) {
    for (const p of r.abertas) console.log(`  ${p.saida === 'proposta' ? 'Falta programar' : 'Espera o dono'} · ${p.de}: ${p.itens.join(', ')} — ${p.motivo}\n    Já pode andar? ${p.quando || 'sem consulta pronta'}`)
    for (const c of r.colunas) console.log(`Colunas novas em ${c.de}: ${c.colunas.join(', ')}`)
    for (const m of r.mexe) console.log(`Mexe no roteiro, ${m.de}: ${m.mexe.join(', ')}`)
  }
  process.exit(r.faltam.length || r.erros.length ? 1 : 0)
}
