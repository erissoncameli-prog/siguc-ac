// ── SIGUC-AC · Fundo Amazônia — relatório técnico em Word (prefixo famRel) ──
// Usado por pages/fundo-amazonia.html (aba Relatório). Depende de
// js/fundo-amazonia.js (contas) — nenhum número é calculado de outro jeito aqui.
//
// Emitido na hora, no navegador, a partir de fa_dados():
//  • número, tabela, gráfico, prazo e situação saem do sistema;
//  • análise sai dos blocos fa_relatorio_textos, cada um com a data da posição;
//  • foto sai do bucket privado (fa_evidencias), figura sem foto não entra.
// O que estiver desatualizado é AVISADO antes de emitir e escrito no próprio
// relatório (seção 1.1 e apêndice). Nunca bloqueia, nunca some calado.

const FAM_REL_LIB = '../js/vendor/docx-9.19.0.min.js'
const FAM_REL_DIAS_TEXTO = 30   // texto sem revisão
const FAM_REL_DIAS_CORTE = 30   // último pagamento importado

// [secao, rótulo na tela, dica do editor]
const FAM_REL_SECOES = [
  ['introducao', 'Introdução', 'Contexto e finalidade. Os dias que faltam para os prazos entram sozinhos.'],
  ['fontes', 'Fontes e data de corte', 'De onde vieram as informações escritas à mão. As datas do SICAF entram sozinhas.'],
  ['projeto', 'O projeto e a participação da SEMA', 'A tabela de produtos entra sozinha.'],
  ['execucao', 'Execução física e financeira', 'Análise dos números. Valores e percentuais entram sozinhos, evite repetir.'],
  ['liberacao', 'Liberação dos recursos', ''],
  ['prazos', 'Prazos', 'A tabela de prazos entra sozinha.'],
  ['contratacoes', 'Contratações em andamento', 'A tabela de processos entra sozinha.'],
  ['atencao', 'Pontos de atenção', 'O que o sistema não sabe. Os alertas do painel entram sozinhos.'],
  ['conclusao', 'Conclusão', ''],
  ['conferir', 'Informações a conferir', 'Uma linha por divergência: Assunto | Divergência | Tratamento.'],
  ['referencias', 'Referências', 'Uma por parágrafo, com o título entre **asteriscos**. As relações do SICAF entram sozinhas.'],
  ['siglas', 'Abreviaturas e siglas', 'Uma por linha: SIGLA: significado.'],
]

const _frMeses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const _frNum = (v, casas = 2) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(Number(v || 0))
const _frRS = v => `R$ ${_frNum(v)}`
const _frPct = v => `${_frNum(v, 1)}%`
const _frMes = d => `${_frMeses[+d.slice(5, 7) - 1]} de ${d.slice(0, 4)}`
const _frData = d => `${+d.slice(8, 10) === 1 ? '1º' : +d.slice(8, 10)} de ${_frMes(d)}`
const _frPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const _frLista = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)

// O que o leitor precisa saber antes de confiar no número. Uma frase cada.
function famRelAvisos(c, d, hoje = famHoje()) {
  const a = [], ano = hoje.slice(0, 4), fontes = famFontes(d.importacoes)
  const doAno = d.importacoes.filter(i => String(i.exercicio) === ano)
  if (!doAno.length) a.push(`Nenhum relatório do SICAF de ${ano} foi importado. O valor pago está incompleto.`)
  else {
    if (new Set(doAno.map(i => i.fonte)).size === 1) a.push(`Só a fonte ${doAno[0].fonte} do SICAF foi importada em ${ano}. Se houver outra fonte, o valor pago está incompleto.`)
    for (const f of fontes) if (f.atrasada) a.push(`A fonte ${f.fonte} do SICAF só vai até ${famDataBr(f.ate)}.`)
    const dias = famDias(c.corte, hoje)
    if (dias > FAM_REL_DIAS_CORTE) a.push(`O último relatório do SICAF importado tem ${dias} dias.`)
  }
  if (c.total.semItem) a.push(`${_frRS(c.total.semItem)} pagos estão em empenhos sem item do Plano de Trabalho. Entram no total e ficam fora dos produtos.`)
  const anos = new Set(d.importacoes.map(i => i.exercicio))
  const dobro = c.itens.filter(i => Number(i.pago_anterior) > 0 && anos.has(i.pago_anterior_ano)).map(i => i.codigo)
  if (dobro.length) a.push(`Pagamentos informados à mão podem estar contados duas vezes nos itens ${_frLista(dobro)}.`)
  const velhos = (d.textos || []).filter(t => t.texto && !['siglas', 'referencias'].includes(t.secao) && famDias(t.posicao, hoje) > FAM_REL_DIAS_TEXTO)
  if (velhos.length) a.push(`${_frPlural(velhos.length, 'texto não é revisado', 'textos não são revisados')} há mais de ${FAM_REL_DIAS_TEXTO} dias.`)
  const semFoto = (d.evidencias || []).flatMap(e => e.fotos).filter(f => !f.url).length
  if (semFoto) a.push(`${_frPlural(semFoto, 'foto ainda não foi enviada e fica', 'fotos ainda não foram enviadas e ficam')} fora do relatório.`)
  return a
}

// Rubrica digitada de dois jeitos conta uma vez só.
function famRelPorRubrica(c) {
  const m = new Map()
  for (const i of c.itens) {
    const nome = (i.rubrica || 'Sem rubrica').trim().replace(/^rh\b/i, 'Recursos humanos')
    const k = nome.toLowerCase()
    if (!m.has(k)) m.set(k, { nome, total: 0, produtos: {} })
    const r = m.get(k), v = _famCent(i.pago)
    r.total += v; r.produtos[i.produto] = (r.produtos[i.produto] || 0) + v
  }
  return [...m.values()].filter(r => r.total).sort((a, b) => b.total - a.total)
    .map(r => ({ ...r, total: r.total / 100, produtos: Object.fromEntries(Object.entries(r.produtos).map(([k, v]) => [k, v / 100])) }))
}

// Contratação pendente = processo em aberto + item sem contrato e sem processo.
function famRelPendentes(c) {
  const item = new Map(c.itens.map(i => [i.codigo, i]))
  const abertos = c.processos.filter(p => !['execucao', 'concluido'].includes(p.etapa))
  const comProcesso = new Set(abertos.map(p => p.item))
  return [
    ...abertos.map(p => ({ item: p.item, produto: item.get(p.item)?.produto, objeto: p.assunto, valor: item.get(p.item)?.valor,
      situacao: `${FAM_ETAPAS[p.etapa]}${p.com_quem ? `, com ${p.com_quem}` : ''}, desde ${famDataBr(p.desde)}` })),
    ...c.itens.filter(i => ['nao_iniciado', 'em_contratacao'].includes(i.situacao) && !comProcesso.has(i.codigo))
      .map(i => ({ item: i.codigo, produto: i.produto, objeto: i.descricao, valor: i.valor, situacao: `${FAM_SITUACOES[i.situacao]}${i.observacao ? `. ${i.observacao}` : ''}` })),
  ].sort((a, b) => a.item.localeCompare(b.item, 'pt-BR', { numeric: true }))
}

// ── Desenho do gráfico (vai como imagem) ──────────────────────────
function _frGrafico(produtos) {
  const cv = document.createElement('canvas'), w = 1500, lin = 150, h = 110 + produtos.length * lin
  cv.width = w; cv.height = h
  const x = cv.getContext('2d'), esq = 250, larg = w - esq - 190
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h)
  const maior = Math.max(10, ...produtos.map(p => Math.max(p.pct, Number(p.fisico_pct) || 0)))
  const legenda = [['#2F9E5B', 'Execução física'], ['#F59E0B', 'Valor pago']]
  x.font = '30px Arial'; x.textBaseline = 'middle'
  legenda.forEach(([cor, r], i) => { const px = esq + i * 330; x.fillStyle = cor; x.fillRect(px, 26, 30, 30); x.fillStyle = '#000'; x.fillText(r, px + 44, 42) })
  produtos.forEach((p, i) => {
    const y = 95 + i * lin
    x.fillStyle = '#000'; x.fillText(`Produto ${p.codigo.replace(/^P/, '')}`, 20, y + 54)
    ;[[p.fisico_pct, '#2F9E5B'], [p.pct, '#F59E0B']].forEach(([v, cor], j) => {
      const yy = y + j * 54, l = v == null ? 0 : Math.max(2, Number(v) / maior * larg)
      x.fillStyle = cor; x.fillRect(esq, yy, l, 46)
      x.fillStyle = '#000'; x.fillText(v == null ? 'sem informação' : `${_frNum(v, Number.isInteger(Number(v)) ? 0 : 1)}%`, esq + l + 14, yy + 24)
    })
  })
  x.strokeStyle = '#555'; x.lineWidth = 2; x.beginPath(); x.moveTo(esq, 85); x.lineTo(esq, h - 20); x.stroke()
  return new Promise(ok => cv.toBlob(async b => ok({ dados: await b.arrayBuffer(), w, h, tipo: 'png' }), 'image/png'))
}

async function _frImagem(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`imagem ${r.status}`)
  const b = await r.blob(), bmp = await createImageBitmap(b)
  const im = { dados: await b.arrayBuffer(), w: bmp.width, h: bmp.height, tipo: /png/.test(b.type) ? 'png' : 'jpg' }
  bmp.close()
  return im
}

function _frCarregarLib() {
  if (window.docx) return Promise.resolve()
  return new Promise((ok, erro) => {
    const s = document.createElement('script')
    s.src = FAM_REL_LIB; s.onload = ok; s.onerror = () => { s.remove(); erro(new Error('Não foi possível carregar o gerador do Word.')) }
    document.head.appendChild(s)
  })
}

// ── Montagem ──────────────────────────────────────────────────────
// opts: { cab (getCabecalhoRelatorio), autor: {nome, cargo}, urlFoto: async url => endereço que o fetch abre, hoje, hora }
// Devolve { blob, nome, faltas } — faltas = fotos que existiam e não abriram.
async function famRelGerar(c, d, opts = {}) {
  await _frCarregarLib()
  const D = window.docx, hoje = opts.hoje || famHoje(), ano = hoje.slice(0, 4), cab = opts.cab || {}
  const hora = opts.hora || new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(11, 16)
  const faltas = [], t = c.total, LARG = 9071   // área útil em twips (16 cm)
  const bloco = s => (d.textos || []).find(x => x.secao === s)
  const textoDe = s => bloco(s)?.texto || ''
  const avisos = famRelAvisos(c, d, hoje)
  const semSicafDoAno = !d.importacoes.some(i => String(i.exercicio) === ano)
  const ate = c.corte ? `Até ${_frData(c.corte)}` : 'Pelos lançamentos do sistema'
  const tituloDoc = `Situação do Projeto Rumo ao Desmatamento Ilegal Zero no Estado do Acre (Fundo Amazônia, Fase II) na SEMA em ${_frMes(hoje)}`

  // — peças —
  const runs = (txt, o = {}) => String(txt).split(/\*\*(.+?)\*\*/g).map((s, i) => (s ? new D.TextRun({ text: s, ...o, ...(i % 2 ? { bold: true } : {}) }) : null)).filter(Boolean)
  const p = (txt, o = {}, r = {}) => new D.Paragraph({ children: runs(txt, r), ...o })
  const corpo = txt => p(txt, { style: 'Corpo' })
  let nLista = 0
  const alineas = itens => { nLista++; return itens.map(x => p(x, { style: 'Alinea', numbering: { reference: 'alineas', level: 0, instance: nLista } })) }
  const pontuar = l => l.map((x, i) => x.replace(/[.;]$/, '') + (i === l.length - 1 ? '.' : ';'))
  const texto = txt => String(txt || '').replace(/\r/g, '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).flatMap(s => {
    const linhas = s.split('\n').map(x => x.trim()).filter(Boolean), saida = []
    let sol = []
    const fecha = () => { if (sol.length) saida.push(corpo(sol.join(' '))); sol = [] }
    let al = []
    for (const l of linhas) {
      if (/^- /.test(l)) { fecha(); al.push(l.slice(2)) }
      else { if (al.length) saida.push(...alineas(pontuar(al))); al = []; sol.push(l) }
    }
    fecha(); if (al.length) saida.push(...alineas(pontuar(al)))
    return saida
  })
  let n1 = 0, n2 = 0, nFig = 0, nTab = 0
  const h1 = s => { n1++; n2 = 0; return p(`${n1} ${s.toUpperCase()}`, { heading: D.HeadingLevel.HEADING_1, pageBreakBefore: n1 > 1 }) }
  const h2 = s => { n2++; return p(`${n1}.${n2} ${s}`, { heading: D.HeadingLevel.HEADING_2 }) }
  const fonte = s => p(`Fonte: ${s.replace(/\.$/, '')}.`, { style: 'Fonte' })

  const linha = { style: D.BorderStyle.SINGLE, size: 6, color: '000000' }, nada = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  // colunas: [título, largura relativa, 'n' = número à direita]; total = última linha em negrito
  const tabela = (legenda, colunas, linhas, fnt, { total = false } = {}) => {
    nTab++
    const soma = colunas.reduce((s, x) => s + x[1], 0), larg = colunas.map(x => Math.round(x[1] / soma * LARG))
    const cel = (v, j, o = {}) => new D.TableCell({
      width: { size: larg[j], type: D.WidthType.DXA }, margins: { top: 50, bottom: 50, left: 70, right: 70 },
      borders: { left: nada, right: nada, top: o.topo ? linha : nada, bottom: o.base ? linha : nada },
      children: [p(v ?? '–', { style: 'Celula', keepNext: !!o.junto, alignment: colunas[j][2] === 'n' ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT }, o.negrito ? { bold: true } : {})],
    })
    // tabela curta não se parte; na longa, as duas últimas linhas seguem com a fonte
    const ult = linhas.length - 1, junto = i => linhas.length <= 12 || i >= ult - 1
    return [
      p(`Tabela ${nTab} – ${legenda}`, { style: 'LegendaTabela' }),
      new D.Table({
        width: { size: LARG, type: D.WidthType.DXA }, columnWidths: larg, layout: D.TableLayoutType.FIXED,
        borders: { top: linha, bottom: linha, left: nada, right: nada, insideHorizontal: nada, insideVertical: nada },
        rows: [new D.TableRow({ tableHeader: true, cantSplit: true, children: colunas.map((x, j) => cel(x[0], j, { topo: true, base: true, negrito: true, junto: true })) }),
          ...linhas.map((l, i) => new D.TableRow({ cantSplit: true, children: l.map((v, j) => cel(v, j, { topo: total && i === ult, base: i === ult, negrito: total && i === ult, junto: junto(i) })) }))],
      }),
      fonte(fnt),
    ]
  }
  // 1 foto: até 16 cm. 2 a 4: duas por linha, com a mesma altura.
  const figura = (legenda, imgs, fnt) => {
    nFig++
    const PXCM = 96 / 2.54, larguraMax = 15.8 * PXCM, folga = 0.25 * PXCM, alt = `Figura ${nFig}: ${legenda}`, saida = []
    for (let i = 0; i < imgs.length; i += 2) {
      const par = imgs.slice(i, i + 2)
      const altura = Math.min((par.length === 1 ? 9 : 7) * PXCM, (larguraMax - folga * (par.length - 1)) / par.reduce((s, m) => s + m.w / m.h, 0))
      const fotos = par.flatMap((m, j) => [...(j ? [new D.TextRun({ text: ' ' })] : []),
        new D.ImageRun({ type: m.tipo, data: m.dados, transformation: { width: Math.floor(altura * m.w / m.h), height: Math.floor(altura) }, altText: { name: alt, title: alt, description: legenda } })])
      saida.push(new D.Paragraph({ style: 'Figura', keepNext: true, children: fotos }))
    }
    return [p(`Figura ${nFig} – ${legenda}`, { style: 'LegendaFigura', keepNext: true }), ...saida, fonte(fnt)]
  }
  const evidencias = async textoId => {
    const saida = []
    for (const e of (d.evidencias || []).filter(x => x.texto_id === textoId)) {
      const imgs = (await Promise.all(e.fotos.filter(f => f.url).map(async f => {
        try { return await _frImagem(opts.urlFoto ? await opts.urlFoto(f.url) : f.url) }
        catch (err) { console.error(err); faltas.push(f.arquivo || e.legenda); return null }
      }))).filter(Boolean)
      if (imgs.length) saida.push(...figura(e.legenda, imgs, e.fonte))
    }
    return saida
  }

  // — referências automáticas do SICAF: uma por fonte e exercício, a mais nova —
  const rel = new Map()
  for (const i of d.importacoes) { const k = `${i.exercicio}|${i.fonte}`; if (!rel.has(k) || rel.get(k).periodo_fim < i.periodo_fim) rel.set(k, i) }
  const relacoes = [...rel.values()].sort((a, b) => a.exercicio - b.exercicio || a.fonte.localeCompare(b.fonte))
  const anoRef = relacoes.map(r => { const irmas = relacoes.filter(x => x.exercicio === r.exercicio); return `${r.exercicio}${irmas.length > 1 ? 'abcdefgh'[irmas.indexOf(r)] : ''}` })
  const citaSicaf = relacoes.length ? `SICAF (${anoRef.join(', ')})` : ''
  const temAnterior = c.itens.some(i => Number(i.pago_anterior) > 0)
  const fonteFin = `elaborado pelo SIGUC a partir de ${_frLista([...(citaSicaf ? [citaSicaf] : []), ...(temAnterior ? ['pagamentos de anos anteriores informados pela SEMA'] : []), 'do Plano de Trabalho'])}`.replace('de do ', 'do ')
  const fonteSiguc = `SIGUC, módulo Fundo Amazônia, em ${famDataBr(hoje)}`
  const num = cod => cod.replace(/^P/, '')

  // ═══ Corpo ═══
  const corpoDoc = []
  const add = (...x) => corpoDoc.push(...x.flat())
  const abertos = c.prazos.filter(z => !z.concluido_em && z.tipo !== 'encaminhamento')
  const encaminhamentos = c.prazos.filter(z => !z.concluido_em && z.tipo === 'encaminhamento')

  add(h1('Introdução'), texto(textoDe('introducao')))
  const prox = abertos.find(z => z.dias >= 0)
  if (prox) add(corpo(prox.dias === 0 ? `O próximo prazo vence hoje: ${prox.titulo}.` : `Na data deste relatório ${prox.dias === 1 ? 'falta 1 dia' : `faltam ${prox.dias} dias`} para o próximo prazo, que vence em ${_frData(prox.data)}: ${prox.titulo}.`))
  add(h2('Fontes e data de corte'), corpo(`Este relatório foi emitido pelo SIGUC em ${_frData(hoje)}, às ${hora}. Valores, percentuais, tabelas, situação dos itens, processos e prazos são os registrados no sistema nesse momento.`))
  if (relacoes.length) add(corpo(`Os valores pagos vêm da relação de pagamentos do SICAF: ${_frLista(relacoes.map(r => `fonte ${r.fonte}, exercício de ${r.exercicio}, até ${famDataBr(r.periodo_fim)}`))}.${temAnterior ? ' A eles se somam os pagamentos de anos sem relatório importado, informados pela SEMA em cada item.' : ''}`))
  else if (temAnterior) add(corpo('Nenhuma relação de pagamentos do SICAF foi importada. Os valores pagos são só os de anos anteriores, informados pela SEMA em cada item.'))
  const fisicos = [...new Set(c.produtos.filter(x => x.fisico_pct != null).map(x => `${x.fisico_fonte}, posição de ${famDataBr(x.fisico_data)}`))]
  if (fisicos.length) add(corpo(`A execução física é a de ${_frLista(fisicos)}.`))
  add(texto(textoDe('fontes')))
  const analise = (d.textos || []).filter(x => x.texto && !['siglas', 'referencias'].includes(x.secao)).map(x => x.posicao).sort()
  if (analise.length) add(corpo(analise[0] === analise[analise.length - 1] ? `Os textos de análise refletem a posição de ${_frData(analise[0])}.` : `Os textos de análise foram revisados entre ${_frData(analise[0])} e ${_frData(analise[analise.length - 1])}. O Apêndice A traz a data de cada um.`))
  if (avisos.length) add(corpo('Antes de usar os números, considere:'), alineas(pontuar(avisos)))

  add(h1('O projeto e a participação da SEMA'), texto(textoDe('projeto')),
    tabela('Produtos sob responsabilidade da SEMA', [['Produto', 1], ['Objetivo', 6], ['Orçamento (R$)', 2, 'n']],
      [...c.produtos.map(x => [num(x.codigo), x.nome, _frNum(x.valor)]), ['Total', '', _frNum(t.orcado)]], 'Plano de Trabalho do projeto', { total: true }))

  add(h1(`Situação geral em ${_frMes(hoje)}`), h2('Execução física e financeira'))
  add(corpo(`${ate}, foram pagos ${_frRS(t.pago)}, ou ${_frPct(t.pct)} do orçamento de ${_frRS(t.orcado)}. Restam ${_frRS(t.saldo)}.${semSicafDoAno ? ` Esse valor está incompleto, porque os pagamentos de ${ano} ainda não foram importados do SICAF.` : ''}${t.semItem ? ` Do total, ${_frRS(t.semItem)} ainda não têm item do Plano de Trabalho e por isso não aparecem nas linhas dos produtos.` : ''}`))
  add(tabela('Execução financeira e física por produto', [['Produto', 1.3], ['Orçado (R$)', 2, 'n'], ['Pago (R$)', 2, 'n'], ['Pago (%)', 1.2, 'n'], ['Saldo (R$)', 2, 'n'], ['Física (%)', 1.3, 'n']],
    [...c.produtos.map(x => [num(x.codigo), _frNum(x.valor), _frNum(x.pago), _frNum(x.pct, 1), _frNum(x.saldo), x.fisico_pct == null ? '–' : _frNum(x.fisico_pct, Number.isInteger(Number(x.fisico_pct)) ? 0 : 1)]),
      ...(t.semItem ? [['Sem item', '–', _frNum(t.semItem), '–', '–', '–']] : []),
      ['Total', _frNum(t.orcado), _frNum(t.pago), _frNum(t.pct, 1), _frNum(t.saldo), '–']], fonteFin, { total: true }))
  add(texto(textoDe('execucao')), figura('Execução física e valor pago, por produto', [await _frGrafico(c.produtos)], fonteFin))
  const rub = famRelPorRubrica(c)
  if (rub.length) {
    const base = rub.reduce((s, r) => s + _famCent(r.total), 0) / 100
    add(corpo(`Pela classificação do Plano de Trabalho, a maior rubrica é ${rub[0].nome.toLowerCase()}, com ${_frRS(rub[0].total)}, ou ${_frPct(rub[0].total / base * 100)} do que foi pago nos itens.`),
      tabela('Pagamentos acumulados por tipo de despesa, em reais', [['Despesa', 2.6], ...c.produtos.map(x => [`Produto ${num(x.codigo)}`, 1.7, 'n']), ['Total', 1.7, 'n']],
        [...rub.map(r => [r.nome, ...c.produtos.map(x => (r.produtos[x.codigo] ? _frNum(r.produtos[x.codigo]) : '–')), _frNum(r.total)]), ['Total', ...c.produtos.map(x => _frNum(x.pago)), _frNum(base)]], fonteFin, { total: true }))
  }
  if (textoDe('liberacao')) add(h2('Liberação dos recursos'), texto(textoDe('liberacao')))
  if (abertos.length || textoDe('prazos')) {
    add(h2('Prazos'), texto(textoDe('prazos')))
    if (abertos.length) add(tabela(`Prazos em aberto em ${famDataBr(hoje)}`, [['Prazo', 5], ['Data', 1.6], ['Situação', 2]],
      abertos.map(z => [z.titulo, famDataBr(z.data), z.dias < 0 ? `Vencido há ${_frPlural(-z.dias, 'dia', 'dias')}` : z.dias === 0 ? 'Vence hoje' : z.dias === 1 ? 'Falta 1 dia' : `Faltam ${z.dias} dias`]), fonteSiguc))
  }

  for (const prod of c.produtos) {
    const blocos = (d.textos || []).filter(x => x.secao === 'produto' && x.produto === prod.codigo)
    const itens = c.itens.filter(i => i.produto === prod.codigo)
    add(h1(`Produto ${num(prod.codigo)}: ${prod.area || prod.nome}`))
    for (const b of blocos.filter(x => !x.titulo)) add(texto(b.texto), await evidencias(b.id))
    for (const b of blocos.filter(x => x.titulo)) add(h2(b.titulo), texto(b.texto), await evidencias(b.id))
    const conta = Object.entries(FAM_SITUACOES).map(([k, r]) => { const n = itens.filter(i => i.situacao === k).length; return [n, r.toLowerCase().replace(/([ia]do)$/, n > 1 ? '$1s' : '$1')] }).filter(x => x[0])
    add(h2('Situação dos itens'), corpo(`O Produto ${num(prod.codigo)} tem ${_frPlural(itens.length, 'item', 'itens')} no Plano de Trabalho: ${_frLista(conta.map(([n, r]) => `${n} ${r}`))}. Foram pagos ${_frRS(prod.pago)} de ${_frRS(prod.valor)}.`),
      tabela(`Itens do Produto ${num(prod.codigo)}`, [['Item', 0.8], ['Descrição', 4.2], ['Situação', 1.8], ['Previsto (R$)', 1.7, 'n'], ['Pago (R$)', 1.7, 'n']],
        [...itens.map(i => [i.codigo, i.descricao, FAM_SITUACOES[i.situacao], _frNum(i.valor), _frNum(i.pago)]), ['Total', '', '', _frNum(itens.reduce((s, i) => s + _famCent(i.valor), 0) / 100), _frNum(prod.pago)]], fonteFin, { total: true }))
  }

  const pend = famRelPendentes(c)
  if (pend.length || textoDe('contratacoes')) {
    add(h1('Contratações em andamento'), texto(textoDe('contratacoes')))
    if (pend.length) add(tabela(`Contratações pendentes em ${famDataBr(hoje)}`, [['Item', 0.8], ['Objeto', 3.2], ['Previsto (R$)', 1.6, 'n'], ['Situação', 4]],
      pend.map(x => [x.item, x.objeto, x.valor == null ? '–' : _frNum(x.valor), x.situacao]), fonteSiguc))
  }

  const alertas = famAlertas(c, d)
  if (alertas.length || textoDe('atencao')) {
    add(h1('Pontos de atenção'), texto(textoDe('atencao')))
    if (alertas.length) add(corpo(`Alertas registrados pelo sistema em ${famDataBr(hoje)}:`), alineas(pontuar(alertas.map(a => `${a.texto}: ${a.detalhe}`))))
  }
  if (encaminhamentos.length) add(h1('Encaminhamentos propostos'), corpo('As datas são sugestões da equipe técnica e dependem de validação da gestão.'),
    tabela('Encaminhamentos para decisão da gestão', [['Nº', 0.5], ['Ação', 5], ['Responsável', 2], ['Prazo', 1.6]],
      encaminhamentos.map((z, i) => [String(i + 1), z.titulo, z.responsavel || 'A definir', `${famDataBr(z.data)}${z.dias < 0 ? ' (vencido)' : ''}`]), fonteSiguc))

  add(h1('Conclusão'), texto(textoDe('conclusao')))
  const uso = abertos.find(z => z.dias >= 0)
  add(corpo(`${ate}, a SEMA pagou ${_frPct(t.pct)} do orçamento e tem ${_frRS(t.saldo)} a executar.${uso ? ` O próximo prazo vence em ${_frData(uso.data)}.` : ''}${semSicafDoAno ? ' O percentual deve subir quando os pagamentos do ano forem importados.' : ''}`))

  // — referências, apêndice —
  const refs = [...String(textoDe('referencias')).split(/\n+/).map(s => s.trim()).filter(Boolean),
    ...relacoes.map((r, i) => `SICAF. **Relação de pagamentos**: fonte ${r.fonte}, exercício de ${r.exercicio}, até ${famDataBr(r.periodo_fim)}. Rio Branco: SICAF, ${anoRef[i]}.`)]
    .sort((a, b) => a.replace(/\*/g, '').localeCompare(b.replace(/\*/g, ''), 'pt-BR'))
  const solto = (s, quebra = true) => p(s, { heading: D.HeadingLevel.HEADING_1, alignment: D.AlignmentType.CENTER, pageBreakBefore: quebra })
  if (refs.length) add(solto('REFERÊNCIAS'), refs.map(r => p(r, { style: 'Referencia' })))
  add(solto('APÊNDICE A – INFORMAÇÕES A CONFERIR'))
  add(avisos.length ? [corpo('Avisos do sistema na emissão:'), ...alineas(pontuar(avisos))] : corpo('O sistema não registrou avisos sobre os dados na emissão.'))
  const div = textoDe('conferir').split('\n').map(l => l.split('|').map(s => s.trim())).filter(l => l.length === 3)
  if (div.length) add(tabela(`Divergências entre as fontes, posição de ${famDataBr(bloco('conferir').posicao)}`, [['Assunto', 2], ['Divergência', 4], ['Tratamento', 2.4]], div, 'elaboração própria'))
  const rotulo = Object.fromEntries(FAM_REL_SECOES.map(s => [s[0], s[1]]))
  const revisados = (d.textos || []).filter(x => x.texto && !['siglas', 'referencias'].includes(x.secao))
  if (new Set(revisados.map(x => x.posicao)).size > 1) add(tabela('Data da posição de cada texto', [['Texto', 5], ['Posição', 2]],
    revisados.map(x => [x.secao === 'produto' ? `Produto ${num(x.produto)}: ${x.titulo || 'abertura'}` : rotulo[x.secao], famDataBr(x.posicao)]), fonteSiguc))

  // ═══ Pré-textuais ═══
  const centro = { alignment: D.AlignmentType.CENTER }
  const pre = (s, quebra = true) => p(s, { style: 'PreTextual', pageBreakBefore: quebra })
  const orgaos = ['GOVERNO DO ESTADO DO ACRE', (cab.secretaria || 'Secretaria de Estado do Meio Ambiente').replace(/ do Acre$/i, '').toUpperCase(), (cab.diretoria || 'Diretoria de Meio Ambiente').toUpperCase()]
  const logo = async (url, alt, descricao) => { try { const m = await _frImagem(url); return new D.ImageRun({ type: m.tipo, data: m.dados, transformation: { width: Math.round(alt * m.w / m.h), height: alt }, altText: { name: descricao, title: descricao, description: descricao } }) } catch (e) { console.error(e); return null } }
  const [lgGov, lgSema, lgFa] = await Promise.all([cab.logoGoverno && logo(cab.logoGoverno, 62, 'Governo do Estado do Acre'), cab.logoSecr && logo(cab.logoSecr, 62, 'SEMA'), logo('../data/logos/fundo-amazonia.png', 58, 'Fundo Amazônia')])
  const cidade = [p('Rio Branco, Acre', centro), p(ano, centro)]
  const capa = [
    new D.Paragraph({ ...centro, spacing: { after: 300 }, children: [lgGov, lgGov && lgSema && new D.TextRun('          '), lgSema].filter(Boolean) }),
    ...orgaos.map(s => p(s, centro, { bold: true })),
    p('RELATÓRIO TÉCNICO', { ...centro, spacing: { before: 2600, after: 300 } }, { bold: true, size: 32 }),
    p(tituloDoc, { ...centro, spacing: { after: 2400, line: 360 } }, { size: 28 }),
    new D.Paragraph({ ...centro, spacing: { after: 1500 }, children: [lgFa].filter(Boolean) }), ...cidade,
  ]
  const autor = opts.autor?.nome ? `${opts.autor.nome}${opts.autor.cargo ? `, ${opts.autor.cargo}` : ''}` : 'Secretaria de Estado do Meio Ambiente'
  const recuo = { indent: { left: 4536 }, alignment: D.AlignmentType.JUSTIFIED, spacing: { after: 160 } }
  const rosto = [
    p(orgaos[1], { ...centro, spacing: { after: 2400 } }, { bold: true }),
    p('RELATÓRIO TÉCNICO', { ...centro, spacing: { after: 300 } }, { bold: true, size: 28 }), p(tituloDoc, { ...centro, spacing: { after: 1200, line: 360 } }),
    p(`Relatório técnico sobre a execução física e financeira dos Produtos ${_frLista(c.produtos.map(x => num(x.codigo)))} do projeto sob responsabilidade da Secretaria de Estado do Meio Ambiente (SEMA), com recursos do Fundo Amazônia.`, recuo, { size: 20 }),
    p(`Emitido por ${autor}.`, recuo, { size: 20 }), p(`Dados do SIGUC em ${_frData(hoje)}, às ${hora}.${c.corte ? ` Pagamentos do SICAF até ${_frData(c.corte)}.` : ''}`, { ...recuo, spacing: { after: 3000 } }, { size: 20 }), ...cidade,
  ]
  const resumo = [pre('RESUMO'), p([
    `Este relatório apresenta a situação, em ${_frMes(hoje)}, dos ${c.produtos.length === 4 ? 'quatro' : c.produtos.length} produtos do Projeto Rumo ao Desmatamento Ilegal Zero no Estado do Acre sob responsabilidade da Secretaria de Estado do Meio Ambiente (SEMA).`,
    `Os números foram lidos do SIGUC em ${_frData(hoje)}.`, `${ate}, foram pagos ${_frRS(t.pago)}, o que corresponde a ${_frPct(t.pct)} dos ${_frRS(t.orcado)} previstos.`,
    semSicafDoAno ? `O valor pago está incompleto, porque falta importar os pagamentos de ${ano}.` : '',
    pend.length ? `${pend.length === 1 ? 'Há 1 contratação pendente' : `Há ${pend.length} contratações pendentes`}.` : '', prox ? `O próximo prazo vence em ${_frData(prox.data)}.` : '',
    'O relatório reúne as evidências das entregas, os pontos de atenção e os encaminhamentos propostos.',
  ].filter(Boolean).join(' '), { alignment: D.AlignmentType.JUSTIFIED, spacing: { line: 360, after: 240 } }),
  p('**Palavras-chave**: Fundo Amazônia. Monitoramento ambiental. Unidades de conservação. Zoneamento Ecológico-Econômico. Execução financeira.', { spacing: { line: 360 } })]
  const siglas = textoDe('siglas').split('\n').map(l => l.match(/^\s*([^:]+):\s*(.+)$/)).filter(Boolean).map(m => [m[1].trim(), m[2].trim()]).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  const indice = (alias, o) => new D.TableOfContents(alias, { hyperlink: true, ...o })
  const preliminares = [...resumo,
    pre('LISTA DE ILUSTRAÇÕES'), indice('Lista de ilustrações', { stylesWithLevels: [new D.StyleLevel('LegendaFigura', 1)] }),
    pre('LISTA DE TABELAS'), indice('Lista de tabelas', { stylesWithLevels: [new D.StyleLevel('LegendaTabela', 1)] }),
    ...(siglas.length ? [pre('LISTA DE ABREVIATURAS E SIGLAS'), ...siglas.map(([a, b]) => new D.Paragraph({ style: 'Sigla', children: [new D.TextRun(a), new D.TextRun({ children: [new D.Tab(), b] })] }))] : []),
    pre('SUMÁRIO'), indice('Sumário', { headingStyleRange: '1-2' }),
  ]

  // ═══ Documento ═══
  const pagina = { size: { width: 11906, height: 16838 }, margin: { top: 1701, left: 1701, right: 1134, bottom: 1134, header: 1134, footer: 600 } }
  const J = D.AlignmentType.JUSTIFIED, est = (id, paragraph, run = {}) => ({ id, name: id, basedOn: 'Normal', next: 'Corpo', quickFormat: true, paragraph, run })
  const doc = new D.Document({
    title: 'Relatório técnico: Fundo Amazônia na SEMA', description: tituloDoc, creator: opts.autor?.nome || 'SIGUC-AC', language: { value: 'pt-BR' },
    pageNumbers: D.estimatePageNumbers,
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 24, language: { value: 'pt-BR' } } },
        heading1: { run: { bold: true, size: 24, color: '000000', font: 'Arial' }, paragraph: { spacing: { after: 300, line: 360 }, keepNext: true } },
        heading2: { run: { bold: true, size: 24, color: '000000', font: 'Arial' }, paragraph: { spacing: { before: 360, after: 200, line: 360 }, keepNext: true } },
      },
      paragraphStyles: [
        est('Corpo', { alignment: J, spacing: { line: 360 }, indent: { firstLine: 709 } }), est('Alinea', { alignment: J, spacing: { line: 360 } }),
        est('LegendaFigura', { alignment: D.AlignmentType.CENTER, keepNext: true, spacing: { before: 280, after: 80 } }, { size: 20 }),
        est('LegendaTabela', { keepNext: true, spacing: { before: 280, after: 80 } }, { size: 20 }),
        est('Figura', { alignment: D.AlignmentType.CENTER, spacing: { after: 60 } }), est('Fonte', { spacing: { before: 60, after: 280 } }, { size: 20 }),
        est('Celula', { spacing: { line: 240 } }, { size: 18 }), est('Referencia', { spacing: { after: 240 } }),
        est('PreTextual', { alignment: D.AlignmentType.CENTER, spacing: { after: 360 } }, { bold: true }),
        est('Sigla', { spacing: { line: 300 }, indent: { left: 1700, hanging: 1700 }, tabStops: [{ type: D.TabStopType.LEFT, position: 1700 }] }),
      ],
    },
    numbering: { config: [{ reference: 'alineas', levels: [{ level: 0, format: D.LevelFormat.LOWER_LETTER, text: '%1)', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 1134, hanging: 425 } } } }] }] },
    sections: [
      { properties: { page: pagina }, children: capa },
      { properties: { page: { ...pagina, pageNumbers: { start: 1, formatType: D.NumberFormat.DECIMAL } } }, headers: { default: new D.Header({ children: [new D.Paragraph('')] }) }, children: [...rosto, ...preliminares] },
      { properties: { page: pagina }, headers: { default: new D.Header({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ children: [D.PageNumber.CURRENT], size: 20 })] })] }) }, children: corpoDoc },
    ],
  })
  return { blob: await D.Packer.toBlob(doc), nome: `Relatorio_Tecnico_Fundo_Amazonia_${hoje}.docx`, faltas }
}
