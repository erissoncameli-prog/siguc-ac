// Painel de reuniões — filtros e contas (puros, sem tela nem banco). Prefixo reu. Migration 458.
// O banco manda uma linha por reunião (reunioes_painel), sem nome de ninguém: presencas = [pessoa, de onde, foi chamada].
// O período e as contas soltas (reuPeriodo, reuMes, reuPct…) servem também ao painel dos Chamados de TI (js/chamados-painel.js).
// Quem vê cada reunião e o público (gênero, cor e idade) é decidido no banco.

const REU_PERIODOS = { mes: 'Este mês', '3m': 'Últimos 3 meses', '12m': 'Últimos 12 meses', ano: 'Este ano', passado: 'Ano passado', tudo: 'Desde o começo', datas: 'Escolher as datas' }
const REU_SEM = '-'   // no endereço e nos filtros: sem setor, sem projeto
const REU_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const reuMes = (mes, n) => { const x = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1)); return x.toISOString().slice(0, 7) }   // UTC dos dois lados: não há fuso
const reuBr = dia => dia.split('-').reverse().join('/')

// Período que chega até hoje não tem fim: a reunião marcada para o mês que vem também pede atenção.
function reuPeriodo(f, hoje) {
  const ano = +hoje.slice(0, 4), mes = hoje.slice(0, 7)
  return { mes: { de: mes + '-01' }, '3m': { de: reuMes(mes, -2) + '-01' }, '12m': { de: reuMes(mes, -11) + '-01' }, ano: { de: `${ano}-01-01` }, passado: { de: `${ano - 1}-01-01`, ate: `${ano - 1}-12-31` }, tudo: {},
    datas: { de: f.de || undefined, ate: f.ate || undefined } }[f.per]
}
function reuPeriodoNome(f, hoje) {
  const { de, ate } = reuPeriodo(f, hoje)
  return !de && !ate ? 'desde a primeira reunião registrada' : de && ate ? `de ${reuBr(de)} a ${reuBr(ate)}` : de ? `de ${reuBr(de)} a ${reuBr(hoje)}` : `até ${reuBr(ate)}`
}
// Valor estranho no endereço (setor que saiu, link antigo) é ignorado
function reuFiltro(p, d) {
  const dia = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : '', per = p.per in REU_PERIODOS ? p.per : '12m'
  return { per, de: per === 'datas' ? dia(p.de) : '', ate: per === 'datas' ? dia(p.ate) : '', setor: p.setor === REU_SEM || d.setores.some(s => s.id === p.setor) ? p.setor : '',
    projeto: p.projeto === REU_SEM || (d.projetos || []).includes(p.projeto) ? p.projeto : '', pede: p.pede in REU_ATENCAO ? p.pede : '' }
}
function reuFiltrar(d, f, { semSetor } = {}) {
  const { de, ate } = reuPeriodo(f, d.hoje), quer = v => v === REU_SEM ? '' : v
  return d.reunioes.filter(r => (!de || r.dia >= de) && (!ate || r.dia <= ate) && (semSetor || !f.setor || (r.setor || '') === quer(f.setor)) && (!f.projeto || r.projeto === quer(f.projeto)))
}
// O que a função do público recebe: os mesmos filtros
function reuParametros(f, hoje) {
  const { de, ate } = reuPeriodo(f, hoje), manda = v => !v ? null : v === REU_SEM ? '' : v
  return { p_de: de || null, p_ate: ate || null, p_setor: manda(f.setor), p_projeto: manda(f.projeto) }
}

// Cada reunião pode cair em mais de uma. `frase`: depois do número, no singular e no plural.
const REU_ATENCAO = {
  decidir: { vale: r => r.estado === 'realizada' && !r.decidida, frase: ['terminou sem o registro do que foi decidido', 'terminaram sem o registro do que foi decidido'] },
  vencida: { vale: r => r.vencidas > 0, frase: ['tem tarefa vencida', 'têm tarefa vencida'] },
  lista: { vale: r => r.estado === 'realizada' && !r.presencas.length, frase: ['aconteceu e ninguém assinou a lista', 'aconteceram e ninguém assinou a lista'] },
  convite: { vale: r => r.estado === 'marcada' && r.sem_resposta > 0, frase: ['está marcada, com convite sem resposta', 'estão marcadas, com convite sem resposta'] },
}

const reuSoma = (l, f) => l.reduce((s, x) => s + f(x), 0)
const reuPct = (a, b) => b ? Math.round(a / b * 100) : null
const reuDaLista = r => r.presencas.filter(p => p[2]).length
const reuDeFora = r => r.presencas.length - reuDaLista(r)
const reuRealizadas = l => l.filter(r => r.estado === 'realizada')
// Reunião em que ninguém assinou fica fora do comparecimento: não dá para saber quem foi
const reuComparecimento = l => { const x = reuRealizadas(l).filter(r => r.presencas.length); return reuPct(reuSoma(x, reuDaLista), reuSoma(x, r => r.chamados)) }
function reuContas(l) {
  const f = reuRealizadas(l), feitas = reuSoma(f, r => r.feitas), abertas = reuSoma(f, r => r.abertas)
  return { realizadas: f.length, marcadas: l.filter(r => r.estado === 'marcada').length, canceladas: l.filter(r => r.estado === 'cancelada').length, presencas: reuSoma(f, r => r.presencas.length), pessoas: new Set(f.flatMap(r => r.presencas.map(p => p[0]))).size,
    comparecimento: reuComparecimento(l), feitas, abertas, vencidas: reuSoma(f, r => r.vencidas), tarefas: feitas + abertas, concluidas: reuPct(feitas, feitas + abertas) }
}

const REU_MEDIDAS = {
  reunioes: { rotulo: 'Reuniões', conta: l => reuRealizadas(l).length }, presencas: { rotulo: 'Presenças', conta: l => reuSoma(reuRealizadas(l), r => r.presencas.length) },
  comparecimento: { rotulo: 'Comparecimento', conta: reuComparecimento, pct: true },
}
const reuSigla = (d, setor) => { const s = d.setores.find(x => x.id === setor); return s ? s.sigla : 'Sem setor' }
// Os setores com reunião realizada no período, do maior para o menor na medida escolhida. Sem o filtro de setor: aqui é a comparação.
function reuSetores(d, f, medida) {
  const l = reuRealizadas(reuFiltrar(d, f, { semSetor: true })), ids = [...new Set(l.map(r => r.setor || ''))]
  return ids.map(id => { const x = l.filter(r => (r.setor || '') === id); return { id, sigla: reuSigla(d, id), reunioes: x, valor: medida ? REU_MEDIDAS[medida].conta(x) : 0 } })
    .sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1) || a.sigla.localeCompare(b.sigla, 'pt-BR'))
}
// Do primeiro mês com reunião até o último do período. Mais de 18 meses vira por ano: não cabe.
function reuColunas(l, f, hoje) {
  const x = reuRealizadas(l)
  if (!x.length) return []
  const meses = x.map(r => r.dia.slice(0, 7)).sort(), fimPeriodo = reuPeriodo(f, hoje).ate, fim = (fimPeriodo && fimPeriodo < hoje ? fimPeriodo : hoje).slice(0, 7), todos = []
  for (let m = meses[0]; m <= fim || m <= meses[meses.length - 1]; m = reuMes(m, 1)) todos.push(m)
  const porAno = todos.length > 18, chaves = porAno ? [...new Set(todos.map(m => m.slice(0, 4)))] : todos
  return chaves.map(k => { const r = x.filter(y => y.dia.startsWith(k)); return { chave: k, rotulo: porAno ? k : REU_MESES[+k.slice(5) - 1], ano: !porAno && (k.slice(5) === '01' || k === todos[0]) ? k.slice(0, 4) : '', reunioes: r.length, presencas: reuSoma(r, y => y.presencas.length) } })
}
// De onde são: setores da SEMA e, à parte, os de fora. O que passa de 8 vira uma linha só.
function reuOrigens(d, l) {
  const n = d.origens.map(() => 0)
  for (const r of reuRealizadas(l)) for (const p of r.presencas) n[p[1]]++
  const lado = sema => {
    const x = d.origens.map((o, i) => ({ nome: o.nome === 'SEMA' && o.sema ? 'SEMA, sem setor' : o.nome, sema: o.sema, n: n[i] })).filter(o => o.n && o.sema === sema).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'))
    const resto = x.slice(8)
    return { total: reuSoma(x, o => o.n), todos: x, linhas: resto.length > 1 ? [...x.slice(0, 8), { nome: `Outros ${resto.length} lugares`, n: reuSoma(resto, o => o.n) }] : x }
  }
  return { sema: lado(true), fora: lado(false) }
}

// ── O público, já somado no banco ───────────────────────────────────
const REU_PUBLICO = {
  genero: ['Gênero', { mulher: 'Mulheres', homem: 'Homens', outro: 'Outro', nao_disse: 'Não informado' }],
  raca: ['Cor ou raça', { parda: 'Parda', preta: 'Preta', branca: 'Branca', indigena: 'Indígena', amarela: 'Amarela', nao_disse: 'Não informado' }],
  idade: ['Idade', { menos_18: 'Menos de 18', '18_29': '18 a 29', '30_50': '30 a 50', mais_50: 'Mais de 50', nao_disse: 'Não informado' }],
}
const reuPublicoLinhas = (p, k) => Object.entries(REU_PUBLICO[k][1]).map(([v, nome]) => ({ chave: v, nome, n: (p[k] || {})[v] || 0 }))
const reuQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
function reuPublicoTexto(p) {
  return [p.genero ? `${reuQtd(p.n, 'resposta', 'respostas')} em ${reuQtd(p.presencas, 'presença', 'presenças')}.` : p.n ? `Há só ${reuQtd(p.n, 'resposta', 'respostas')} com estes filtros. Os gráficos aparecem com 5 ou mais.` : 'Ainda não há respostas com estes filtros. Os gráficos aparecem com 5 ou mais.',
    p.sem_pergunta && `${reuQtd(p.sem_pergunta, 'reunião não perguntou', 'reuniões não perguntaram')}.`,
    p.fora && `${reuQtd(p.fora, 'resposta de quem não autorizou fica', 'respostas de quem não autorizou ficam')} de fora: só entram com a lista fechada e 5 ou mais delas na mesma reunião.`].filter(Boolean).join(' ')
}
const reuTarefas = r => { const n = r.feitas + r.abertas; return n ? `${r.feitas} de ${n}` : '—' }
// A situação de cada reunião na tabela: [texto, pede atenção]
function reuSituacao(r) {
  if (r.estado === 'cancelada') return ['cancelada', false]
  if (r.estado === 'marcada') return r.sem_resposta ? [`marcada, ${r.sem_resposta} sem responder`, true] : ['marcada', false]
  return r.decidida ? ['decisões registradas', false] : ['falta registrar as decisões', true]
}

if (typeof module !== 'undefined') module.exports = { REU_MESES, reuMes, reuBr, reuSoma, reuPct, reuQtd, REU_PERIODOS, REU_ATENCAO, REU_PUBLICO, reuPeriodo, reuPeriodoNome, reuFiltro, reuFiltrar, reuParametros, reuContas, reuComparecimento, reuSetores, reuColunas, reuOrigens, reuPublicoTexto, reuPublicoLinhas, reuSituacao }
