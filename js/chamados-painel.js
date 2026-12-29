// Chamados de TI, painel de quem atende — filtros e contas (puros, sem tela nem banco). Prefixo chp. Migration 472. Depois de js/reunioes.js (período e somas).
// O banco manda uma linha por chamado (chamados_painel), com o tempo já medido no expediente e sem o nome de quem pediu.
//
// Duas contagens, e cada número diz qual é: "chegaram" vale pelo dia do pedido; "resolvidos", tempo, prazo e nota valem pelo dia em que ficou pronto.
// "Pede atenção" é sobre agora: não olha o período.

const CHP_PRI = { critica: 'Crítica', alta: 'Alta', normal: 'Normal', baixa: 'Baixa' }
const CHP_ORIGEM = { conta: 'Pelo Sigabio', qr: 'Pelo QR Code' }
const CHP_SEM = '-'   // no endereço e nos filtros: sem setor, sem ninguém

// campo da linha → filtro no endereço. `nome` escreve o valor.
const CHP_COMPARA = {
  cat: { rotulo: 'Assunto', nome: (d, k) => d.categorias[k] || k },
  setor: { rotulo: 'Setor', nome: (d, k) => k || 'Sem setor' },
  pri: { rotulo: 'Prioridade', nome: (d, k) => CHP_PRI[k] || k, ordem: Object.keys(CHP_PRI) },
  quem: { rotulo: 'Quem atendeu', nome: (d, k) => k ? d.pessoas[k] || 'Conta apagada' : 'Ninguém ainda' },
  origem: { rotulo: 'Como pediram', nome: (d, k) => CHP_ORIGEM[k] || k },
}
const chpValores = (d, k) => [...new Set(d.chamados.map(r => r[k]))].sort((a, b) => CHP_COMPARA[k].ordem ? CHP_COMPARA[k].ordem.indexOf(a) - CHP_COMPARA[k].ordem.indexOf(b) : CHP_COMPARA[k].nome(d, a).localeCompare(CHP_COMPARA[k].nome(d, b), 'pt-BR'))

const chpAberto = r => ['recebido', 'analise', 'atendimento'].includes(r.situacao)
// frase: depois do número, no singular e no plural
const CHP_ATENCAO = {
  ninguem: { vale: r => r.situacao === 'recebido', frase: ['espera alguém assumir', 'esperam alguém assumir'] },
  venceu: { vale: r => r.venceu && r.situacao !== 'recebido', frase: ['passou do prazo', 'passaram do prazo'] },
  parado: { vale: r => !!r.parado && r.parado_dias >= 5, frase: ['parado há 5 dias úteis ou mais', 'parados há 5 dias úteis ou mais'] },
  confirmar: { vale: r => r.situacao === 'resolvido', frase: ['espera quem pediu confirmar', 'esperam quem pediu confirmar'] },
}

// Valor estranho no endereço (setor que sumiu, link antigo) é ignorado
function chpFiltro(p, d) {
  const dia = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : '', per = p.per in REU_PERIODOS ? p.per : '12m', f = { per, de: per === 'datas' ? dia(p.de) : '', ate: per === 'datas' ? dia(p.ate) : '', pede: p.pede in CHP_ATENCAO ? p.pede : '' }
  for (const k of Object.keys(CHP_COMPARA)) f[k] = p[k] && chpValores(d, k).includes(p[k] === CHP_SEM ? '' : p[k]) ? p[k] : ''
  return f
}
// Desde quando pedir ao banco. O 1º de janeiro do ano passado cobre todos os períodos prontos; o resto pede tudo.
function chpDesde(f, hoje) {
  const base = `${+hoje.slice(0, 4) - 1}-01-01`
  return f.per === 'tudo' || (f.per === 'datas' && (!f.de || f.de < base)) ? null : base
}
const chpNoPeriodo = (dia, f, hoje) => { const { de, ate } = reuPeriodo(f, hoje); return !!dia && (!de || dia >= de) && (!ate || dia <= ate) }
// Todos os filtros, menos o período. `menos`: o campo que está sendo comparado mostra também os outros valores.
const chpFiltrar = (d, f, menos) => d.chamados.filter(r => Object.keys(CHP_COMPARA).every(k => k === menos || !f[k] || r[k] === (f[k] === CHP_SEM ? '' : f[k])))

function chpMediana(l) {
  if (!l.length) return null
  const x = [...l].sort((a, b) => a - b), m = x.length >> 1
  return x.length % 2 ? x[m] : Math.round((x[m - 1] + x[m]) / 2)
}
const _chpConta = (l, sim) => [l.filter(sim).length, l.length]
// As medidas de um conjunto de chamados, já com os filtros
function chpMedidas(l, f, hoje) {
  const chegaram = l.filter(r => chpNoPeriodo(r.dia, f, hoje)), prontos = l.filter(r => r.solucao != null && chpNoPeriodo(r.fim, f, hoje)), notas = prontos.filter(r => r.nota), atendidos = chegaram.filter(r => r.resposta != null)
  return { chegaram: chegaram.length, cancelados: chegaram.filter(r => r.situacao === 'cancelado').length, abertos: chegaram.filter(chpAberto).length, qr: chegaram.filter(r => r.origem === 'qr').length,
    resolvidos: prontos.length, tempo: chpMediana(prontos.map(r => r.solucao)), prazo: _chpConta(prontos, r => r.solucao_ok), resposta: chpMediana(atendidos.map(r => r.resposta)), prazoResposta: _chpConta(atendidos, r => r.resposta_ok),
    nota: notas.length ? reuSoma(notas, r => r.nota) / notas.length : null, notas: [1, 2, 3, 4, 5].map(n => notas.filter(r => r.nota === n).length), reabertos: _chpConta(prontos, r => r.reaberto) }
}
const chpContas = (d, f) => chpMedidas(chpFiltrar(d, f), f, d.hoje)
// Uma linha por valor do campo, do que mais chegou para o que menos chegou (prioridade: na ordem dela)
function chpCompara(d, f, k) {
  const l = chpFiltrar(d, f, k), c = CHP_COMPARA[k]
  const x = [...new Set(l.map(r => r[k]))].map(v => ({ id: v, nome: c.nome(d, v), ...chpMedidas(l.filter(r => r[k] === v), f, d.hoje) })).filter(y => y.chegaram || y.resolvidos)
  return x.sort((a, b) => c.ordem ? c.ordem.indexOf(a.id) - c.ordem.indexOf(b.id) : b.chegaram - a.chegaram || a.nome.localeCompare(b.nome, 'pt-BR'))
}
// Do primeiro mês com chamado até o último do período. Mais de 18 meses vira por ano: não cabe.
function chpMeses(d, f) {
  const l = chpFiltrar(d, f), chegou = l.filter(r => chpNoPeriodo(r.dia, f, d.hoje)).map(r => r.dia), pronto = l.filter(r => r.solucao != null && chpNoPeriodo(r.fim, f, d.hoje)).map(r => r.fim), dias = [...chegou, ...pronto].sort()
  if (!dias.length) return []
  const { ate } = reuPeriodo(f, d.hoje), fim = (ate && ate < d.hoje ? ate : d.hoje).slice(0, 7), todos = []
  for (let m = dias[0].slice(0, 7); m <= fim; m = reuMes(m, 1)) todos.push(m)
  const porAno = todos.length > 18, chaves = porAno ? [...new Set(todos.map(m => m.slice(0, 4)))] : todos, n = (x, k) => x.filter(y => y.startsWith(k)).length
  return chaves.map(k => ({ chave: k, rotulo: porAno ? k : REU_MESES[+k.slice(5) - 1], ano: !porAno && (k.slice(5) === '01' || k === todos[0]) ? k.slice(0, 4) : '', chegaram: n(chegou, k), resolvidos: n(pronto, k) }))
}
// Equipamentos com mais de um chamado no período. Cancelado não conta como defeito.
function chpEquipamentos(d, f) {
  const n = new Map()
  for (const r of chpFiltrar(d, f)) if (r.situacao !== 'cancelado' && chpNoPeriodo(r.dia, f, d.hoje)) for (const id of r.eq) n.set(id, [...(n.get(id) || []), r])
  return [...n].filter(([id, l]) => l.length > 1 && d.equipamentos[id]).map(([id, l]) => ({ ...d.equipamentos[id], id, n: l.length, ultimo: l.map(r => r.dia).sort().pop(), abertos: l.filter(chpAberto).length })).sort((a, b) => b.n - a.n || b.ultimo.localeCompare(a.ultimo))
}
// As linhas da tabela: os que chegaram no período; com um "pede atenção" marcado, os de agora
function chpLinhas(d, f) { const l = chpFiltrar(d, f), a = CHP_ATENCAO[f.pede]; return a ? l.filter(a.vale) : l.filter(r => chpNoPeriodo(r.dia, f, d.hoje)) }

// ── Como se escreve ──
// "45 min", "3 h 20 min", "2 dias e 3 h": dias de expediente, não de calendário
function chpTempo(min, diaMin = 480) {
  if (min == null) return '—'
  if (min < 1) return 'menos de 1\u00a0min'
  const dias = Math.floor(min / diaMin), resto = min - dias * diaMin, h = Math.floor(resto / 60), m = resto % 60
  const u = (n, x) => `${n}\u00a0${x}`   // o número não se separa da unidade na quebra de linha
  if (dias) return u(dias, dias === 1 ? 'dia' : 'dias') + (h && dias < 10 ? ` e ${u(h, 'h')}` : '')
  return h ? u(h, 'h') + (m ? ` ${u(m, 'min')}` : '') : u(m, 'min')
}
// Com menos de 5, porcentagem engana: "3 de 4". De 5 em diante, "80%".
const chpParte = ([a, b]) => !b ? '—' : b < 5 ? `${a} de ${b}` : `${reuPct(a, b)}%`
const chpNota = n => n == null ? '—' : n.toFixed(1).replace('.', ',')
const chpSituacao = r => r.parado ? { pessoa: 'esperando quem pediu', peca: 'esperando peça', assistencia: 'na assistência' }[r.parado] : { recebido: 'sem ninguém atendendo', analise: 'em análise', atendimento: 'em atendimento', resolvido: 'falta confirmar', encerrado: 'encerrado', cancelado: 'cancelado' }[r.situacao]

if (typeof module !== 'undefined') module.exports = { CHP_ATENCAO, CHP_COMPARA, chpFiltro, chpDesde, chpFiltrar, chpMediana, chpMedidas, chpContas, chpCompara, chpMeses, chpEquipamentos, chpLinhas, chpTempo, chpParte, chpNota, chpSituacao, chpValores }
