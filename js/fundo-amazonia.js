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

// Falta relatório do SICAF? Devolve o aviso, ou '' quando o pago do ano está completo.
function famFaltaSicaf(d, hoje = famHoje()) {
  const ano = hoje.slice(0, 4), fontes = new Set(d.importacoes.filter(i => String(i.exercicio) === ano).map(i => i.fonte))
  if (!fontes.size) return `Nenhum relatório do SICAF de ${ano} foi importado. O valor pago está incompleto.`
  if (fontes.size === 1) return `Só a fonte ${[...fontes][0]} do SICAF foi importada em ${ano}. Se houver outra fonte, o valor pago está incompleto.`
  return ''
}

// Próximo prazo do projeto em aberto. Encaminhamento é tarefa interna, não prazo.
function famPrazoFinal(c) {
  return c.prazos.filter(z => !z.concluido_em && z.tipo !== 'encaminhamento').sort((a, b) => a.data.localeCompare(b.data))[0] || null
}

// Pago por mês: até 12 meses, terminando no mês do último relatório. Não começa
// antes do primeiro exercício importado (mês sem relatório não é mês sem pagamento).
function famMeses(c, d) {
  if (!c.corte) return []
  const soma = {}, inicio = Math.min(...d.importacoes.map(i => Number(i.exercicio))) * 12
  for (const g of c.pagamentos) { const m = String(g.data).slice(0, 7); soma[m] = (soma[m] || 0) + _famCent(g.liquido) }
  const ano = Number(c.corte.slice(0, 4)), mes = Number(c.corte.slice(5, 7)), fim = ano * 12 + mes - 1
  const fechou = Number(c.corte.slice(8, 10)) === new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const l = []
  for (let n = Math.max(inicio, fim - 11); n <= fim; n++) {
    const chave = `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`
    l.push({ mes: chave, valor: (soma[chave] || 0) / 100, parcial: n === fim && !fechou })
  }
  return l
}

// Média paga por mês fechado × o necessário para usar o saldo até o prazo.
function famRitmo(c, meses, prazo) {
  const fechados = meses.filter(m => !m.parcial)
  if (!prazo || prazo.dias <= 0 || c.total.saldo <= 0 || !fechados.length) return null
  const media = fechados.reduce((s, m) => s + _famCent(m.valor), 0) / 100 / fechados.length
  const preciso = c.total.saldo / Math.max(1, prazo.dias / 30.4375)
  return { media, preciso, vezes: media > 0 ? preciso / media : null, de: fechados[0].mes, ate: fechados.at(-1).mes }
}

// Mapa de áreas ("squarified treemap"): lista em ordem decrescente de `a` →
// retângulos {i, x, y, w, h} que cobrem w × h, o mais quadrados possível.
function famArranjo(lista, w, h) {
  const out = [], soma = l => l.reduce((t, i) => t + i.a, 0)
  let resto = lista.filter(i => i.a > 0), x = 0, y = 0
  while (resto.length && w > 0 && h > 0) {
    const lado = Math.min(w, h), k = w * h / soma(resto)
    const pior = r => { const s = soma(r) * k; return Math.max(...r.map(i => Math.max(lado * lado * i.a * k / (s * s), s * s / (lado * lado * i.a * k)))) }
    let n = 1
    while (n < resto.length && pior(resto.slice(0, n + 1)) <= pior(resto.slice(0, n))) n++
    const faixa = resto.slice(0, n), esp = soma(faixa) * k / lado, deitado = w >= h
    let d = 0
    for (const i of faixa) {
      const t = i.a * k / esp
      out.push(deitado ? { i, x, y: y + d, w: esp, h: t } : { i, x: x + d, y, w: t, h: esp })
      d += t
    }
    if (deitado) { x += esp; w -= esp } else { y += esp; h -= esp }
    resto = resto.slice(n)
  }
  return out
}

const FAM_FOTOS_CAPA = ['fig15_1.jpg']   // preferidas na capa do produto, pelo nome do arquivo

// Foto de cada produto: a preferida ou a primeira já enviada, na ordem do relatório. A de
// abertura é outra foto do último produto que tiver mais de uma na figura.
function famFotos(d) {
  const texto = new Map(d.textos.map(t => [t.id, t])), produtos = {}
  const capa = e => e.fotos.some(f => f.url && FAM_FOTOS_CAPA.includes(f.arquivo))
  let abertura = null
  const evid = d.evidencias.filter(e => texto.get(e.texto_id)?.produto)
    .sort((a, b) => capa(b) - capa(a) || texto.get(a.texto_id).ordem - texto.get(b.texto_id).ordem || a.ordem - b.ordem)
  for (const p of d.produtos) for (const e of evid) {
    if (produtos[p.codigo] || texto.get(e.texto_id).produto !== p.codigo) continue
    const fotos = e.fotos.filter(f => f.url)
    if (!fotos.length) continue
    produtos[p.codigo] = { url: fotos[0].url, legenda: e.legenda }
    abertura = { url: fotos.at(-1).url, legenda: e.legenda }
  }
  return { produtos, abertura }
}

// "Pede atenção": o que precisa de decisão, do mais grave ao menos.
function famAlertas(c, d) {
  const a = []
  for (const z of c.prazos) {
    // Encaminhamento (migration 385) só alerta depois de vencido.
    if (z.concluido_em || z.dias > (z.tipo === 'encaminhamento' ? -1 : FAM_DIAS_AVISO)) continue
    a.push({ grave: z.dias < 0, aba: 'prazos', produto: z.produto, texto: z.titulo, detalhe: z.dias < 0 ? `venceu há ${-z.dias} ${z.dias === -1 ? 'dia' : 'dias'}` : z.dias === 0 ? 'vence hoje' : `vence em ${z.dias} ${z.dias === 1 ? 'dia' : 'dias'}` })
  }
  for (const i of c.itens) if (i.saldo < 0) a.push({ grave: true, aba: 'itens', produto: i.produto, texto: `${i.codigo} ${i.descricao}`, detalhe: 'pago acima do previsto no item' })
  for (const p of c.processos) if (famTramitando(p) && p.dias >= FAM_DIAS_PARADO) a.push({ grave: p.dias >= 2 * FAM_DIAS_PARADO, aba: 'processos', produto: c.itens.find(i => i.codigo === p.item)?.produto, texto: p.assunto, detalhe: `${p.dias} dias em ${FAM_ETAPAS[p.etapa]}` })
  // Pago lançado à mão num exercício que depois foi importado = conta em dobro.
  const anos = new Set(d.importacoes.map(i => i.exercicio))
  for (const i of c.itens) if (Number(i.pago_anterior) > 0 && anos.has(i.pago_anterior_ano)) a.push({ grave: true, aba: 'itens', produto: i.produto, texto: `${i.codigo} ${i.descricao}`, detalhe: `pago de ${i.pago_anterior_ano} pode estar contado duas vezes` })
  const semItem = d.empenhos.filter(e => !e.item).length
  if (semItem) a.push({ grave: false, aba: 'pagamentos', texto: `${semItem} ${semItem === 1 ? 'empenho' : 'empenhos'} sem item do Plano de Trabalho`, detalhe: 'fora do pago por produto' })
  for (const f of famFontes(d.importacoes)) if (f.atrasada) a.push({ grave: false, aba: 'pagamentos', texto: `Fonte ${f.fonte} desatualizada`, detalhe: `relatório só até ${famDataBr(f.ate)}` })
  return a.sort((x, y) => y.grave - x.grave)
}
