// ── SIGUC-AC · Fundo Amazônia — regras de cálculo (prefixo fam) ───────
// Usado por pages/fundo-amazonia.html. Só conta: nada de tela aqui.
// Dado vem de fa_dados() (migrations 384 e 385).

const FAM_ETAPAS = {
  instrucao: 'Instrução na SEMA', seplan_ugp: 'Análise SEPLAN/UGP', selic: 'Licitação (SELIC)', pge: 'Parecer da PGE',
  contratacao: 'Assinatura e publicação', execucao: 'Em execução', concluido: 'Concluído', suspenso: 'Suspenso',
}
const FAM_SITUACOES = {
  nao_iniciado: 'Não iniciado', em_contratacao: 'Em contratação', em_execucao: 'Em execução', concluido: 'Concluído', cancelado: 'Cancelado',
}
const FAM_DIAS_PARADO = 30   // processo sem mudar de etapa ou de mão
const FAM_DIAS_AVISO = 60    // prazo que entra em "Pede atenção"

// Processo em execução, concluído ou suspenso não está "parado em análise".
const famTramitando = p => !['execucao', 'concluido', 'suspenso'].includes(p.etapa)

function famHoje() { return new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10) }   // hora do Acre
function famDias(de, ate) { return Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000) }
function famDataBr(d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—' }
const _famCent = v => Math.round(Number(v || 0) * 100)   // soma em centavos: float não acumula erro

function famCalcular(d, hoje = famHoje()) {
  const itemDoEmpenho = new Map(d.empenhos.map(e => [e.empenho, e.item]))
  const pagoItem = {}
  let semItem = 0, total = 0
  const pagamentos = d.pagamentos.map(g => {
    const item = itemDoEmpenho.get(g.empenho) || null
    const c = _famCent(g.valor) - _famCent(g.valor_anulado)
    total += c
    if (item) pagoItem[item] = (pagoItem[item] || 0) + c
    else semItem += c
    return { ...g, item, liquido: c / 100 }
  })
  const itens = d.itens.map(i => {
    total += _famCent(i.pago_anterior)
    const pago = ((pagoItem[i.codigo] || 0) + _famCent(i.pago_anterior)) / 100
    return { ...i, valor: Number(i.valor), pago, saldo: (_famCent(i.valor) - _famCent(pago)) / 100 }
  })
  const produtos = d.produtos.map(p => {
    const seus = itens.filter(i => i.produto === p.codigo)
    const pago = seus.reduce((s, i) => s + _famCent(i.pago), 0)
    const valor = _famCent(p.valor)
    return { ...p, valor: valor / 100, pago: pago / 100, saldo: (valor - pago) / 100, pct: valor ? pago / valor * 100 : 0, itens: seus.length }
  })
  const processos = d.processos.map(p => ({ ...p, dias: Math.max(0, famDias(p.desde, hoje)) }))
  const orcado = produtos.reduce((s, p) => s + _famCent(p.valor), 0)
  return {
    produtos, itens, processos, pagamentos,
    prazos: d.prazos.map(z => ({ ...z, dias: famDias(hoje, z.data) })),
    total: { orcado: orcado / 100, pago: total / 100, semItem: semItem / 100, saldo: (orcado - total) / 100, pct: orcado ? total / orcado * 100 : 0 },
    corte: d.importacoes.reduce((m, i) => (i.periodo_fim > m ? i.periodo_fim : m), ''),
  }
}

// Data de corte por fonte: relatório de uma fonte só (o erro que já
// aconteceu) aparece como fonte atrasada em relação à outra.
function famFontes(importacoes) {
  const m = new Map()
  for (const i of importacoes) if (!m.has(i.fonte) || m.get(i.fonte) < i.periodo_fim) m.set(i.fonte, i.periodo_fim)
  const maior = [...m.values()].sort().pop()
  return [...m].map(([fonte, ate]) => ({ fonte, ate, atrasada: ate < maior })).sort((a, b) => a.fonte.localeCompare(b.fonte))
}

// "Pede atenção": o que precisa de decisão, do mais grave ao menos.
function famAlertas(c, d) {
  const a = []
  for (const z of c.prazos) {
    // Encaminhamento (migration 385) só alerta depois de vencido.
    if (z.concluido_em || z.dias > (z.tipo === 'encaminhamento' ? -1 : FAM_DIAS_AVISO)) continue
    a.push({ grave: z.dias < 0, aba: 'prazos', texto: z.titulo, detalhe: z.dias < 0 ? `venceu há ${-z.dias} ${z.dias === -1 ? 'dia' : 'dias'}` : z.dias === 0 ? 'vence hoje' : `vence em ${z.dias} ${z.dias === 1 ? 'dia' : 'dias'}` })
  }
  for (const i of c.itens) if (i.saldo < 0) a.push({ grave: true, aba: 'itens', texto: `${i.codigo} ${i.descricao}`, detalhe: 'pago acima do previsto no item' })
  for (const p of c.processos) if (famTramitando(p) && p.dias >= FAM_DIAS_PARADO) a.push({ grave: p.dias >= 2 * FAM_DIAS_PARADO, aba: 'processos', texto: p.assunto, detalhe: `${p.dias} dias em ${FAM_ETAPAS[p.etapa]}` })
  // Pago lançado à mão num exercício que depois foi importado = conta em dobro.
  const anos = new Set(d.importacoes.map(i => i.exercicio))
  for (const i of c.itens) if (Number(i.pago_anterior) > 0 && anos.has(i.pago_anterior_ano)) a.push({ grave: true, aba: 'itens', texto: `${i.codigo} ${i.descricao}`, detalhe: `pago de ${i.pago_anterior_ano} pode estar contado duas vezes` })
  const semItem = d.empenhos.filter(e => !e.item).length
  if (semItem) a.push({ grave: false, aba: 'pagamentos', texto: `${semItem} ${semItem === 1 ? 'empenho' : 'empenhos'} sem item do Plano de Trabalho`, detalhe: 'fora do pago por produto' })
  for (const f of famFontes(d.importacoes)) if (f.atrasada) a.push({ grave: false, aba: 'pagamentos', texto: `Fonte ${f.fonte} desatualizada`, detalhe: `relatório só até ${famDataBr(f.ate)}` })
  return a.sort((x, y) => y.grave - x.grave)
}
