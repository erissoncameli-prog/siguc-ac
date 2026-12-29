// Patrimônio — PDF, Excel e etiquetas. Prefixo pat. As bibliotecas só carregam no clique (js/baixar-arquivo.js).
// Termo e comprovante não têm linha para assinar à mão: quem recebe confirmou com a senha, e o papel mostra quem, quando e o código de verificação.
// A relação de um projeto é para a prestação de contas: não leva nome de pessoa. A etiqueta (js/etiqueta-bem.js) não leva nome nem valor.

const _patOpcoes = (nome, ops) => `<div role="radiogroup" aria-label="${esc(nome)}">${ops.map(([v, r, d], i) => `<label class="imt-check pat-op"><input type="radio" name="pat-op" value="${v}"${i ? '' : ' checked'}> <span><b>${esc(r)}</b>${d ? `, ${esc(d)}` : ''}</span></label>`).join('')}</div>`

// ── Escolher o que baixar ──
function patBaixar(projeto) {
  const p = projeto && PAT.d.projetos.find(x => x.codigo === projeto), naTela = PAT.tela.grupos.flatMap(g => g.itens).filter((d, i, l) => d.codigo && l.findIndex(x => x.id === d.id) === i)
  const j = imtJanela(p ? `Relação de bens: ${p.nome}` : 'Baixar', `<p class="imt-nota imt-nota-1">${p ? 'Os bens comprados pelo projeto, os que ele usa e o que ainda falta cadastrar. Sem nome de pessoa.' : `${patQtd(naTela.length, 'bem', 'bens')}, com os filtros da tela.`}</p>${
    _patOpcoes('O que baixar', [['xlsx', 'Planilha em Excel', 'com uma linha por bem'], ['pdf', 'Relação em PDF', 'com o timbre, para enviar'], ...(p ? [] : [['etiquetas', 'Etiquetas com QR', 'para colar nos bens']])])}`, 'Baixar', 460, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (!p && !naTela.length) { toast('Nenhum bem com estes filtros.', 'warning'); return }
    if (f === 'etiquetas') { j.fechar(); patEtiquetas(naTela); return }
    const ids = p ? null : new Set(naTela.map(d => d.id))
    if (await patBaixarRelacao(j.ok, projeto || null, f, ids)) j.fechar()
  })
}
const patBaixarRelacao = (botao, projeto, formato, ids) => imtGravar(botao, async () => {
  await arqLibs(formato)
  const r = await db.rpc('pat_relacao', { p_projeto: projeto })
  if (r.error) return r
  const rel = ids ? { ...r.data, bens: r.data.bens.filter(b => ids.has(b.id)) } : r.data
  await (formato === 'pdf' ? patRelacaoPdf : patRelacaoXlsx)(rel)
  return {}
}, 'Arquivo baixado.')

// ── Relação ──
const _patValor = v => v == null ? '' : Number(v)
const _patTitulo = rel => rel.projeto ? `Relação de bens: ${rel.projeto.nome}` : 'Relação de bens'
const _patPagou = b => b.compra ? patProjeto(b.compra) : PAT_ORIGEM[b.origem]
async function patRelacaoXlsx(rel) {
  const wb = new ExcelJS.Workbook(), valor = rel.bens.some(b => b.valor != null), pj = !!rel.projeto
  const ws = arqAba(wb, 'Bens', [['Número', 14], ['Tombamento', 16], ['Bem', 38], ['Marca', 16], ['Modelo', 18], ['Série', 20], ['Categoria', 26], ['Quem pagou', 34], ['Usado também por', 28], ['Situação', 16], ['Estado', 12], ['Setor', 12], ['Lugar', 26], ['Unidade', 26], ['Usado em', 30], ...(pj ? [] : [['Com quem está', 26]]), ['Chegou em', 12], ['Em uso desde', 12],
    ...(valor ? [['Valor (R$)', 14], ['Hoje vale (R$)', 14], ['Nota fiscal', 14], ['Data da nota', 12], ['Fornecedor', 30], ['Empenho', 16]] : []), ['Baixa', 40]],
    rel.bens.map(b => [b.codigo, b.tombamento, b.descricao, b.marca, b.modelo, b.serie, b.categoria_nome, _patPagou(b), b.usos.map(patProjeto).join('; '), patSit(b, patHojeISO()).rotulo, PAT_CONDICAO[b.condicao], b.setor, b.local, b.uc, b.uso ? [PAT_MODULO[b.uso.modulo].nome, b.uso.detalhe || 'falta completar lá'].join(', ') : '', ...(pj ? [] : [b.responsavel ? b.responsavel.nome : '']), patDia(b.adquirido_em), patDia(b.uso_desde),
      ...(valor ? [_patValor(b.valor), _patValor(b.valor_hoje), b.nf_numero, patDia(b.nf_data), b.fornecedor, b.empenho] : []), patVivo(b) ? '' : `${b.baixa.codigo}, ${patDia(b.baixa.em)}: ${PAT_BAIXA[b.baixa.motivo].toLowerCase()}`]))
  if (valor) { const c = pj ? 18 : 19; [c, c + 1].forEach(i => { ws.getColumn(i).numFmt = '#,##0.00' }) }
  if (rel.plano.length) arqAba(wb, 'Plano', [['Item', 10], ['O que é', 46], ['Previsto', 12], ['Com ficha', 12], ['Falta', 10], ['Previsto (R$)', 16], ['Pago (R$)', 16], ['Observação', 40]], rel.plano.map(p => [p.item, p.nome, p.quantidade, p.com_ficha, p.quantidade == null ? '' : patFalta(p), _patValor(p.previsto), _patValor(p.pago), p.fechado ? 'Nada mais a cadastrar: ' + p.fechado : p.comprado ? '' : 'Ainda não comprado']))
  arqAba(wb, 'Sobre', [['Relatório', 26], ['', 80]], [['Título', _patTitulo(rel)], ['Emitido por', rel.por], ['Emitido em', patQuando(rel.em)], ['Hoje vale', 'Depreciação em linha reta, por mês fechado, desde o início do uso. Vida útil da referência federal, a conferir com a contabilidade.']])
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(_patTitulo(rel), 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}

async function _patFolha(titulo, protocolo, deitada) {
  await _agpdfCarregarLibs()
  const c = await getCabecalhoRelatorio('patrimonio'), cab = { ...c, diretoria: c.departamento, siglaDiret: c.siglaDep, departamento: 'Patrimônio' }, pdf = _agpdfNovoDocumento()
  if (deitada) { pdf.addPage('a4', 'landscape'); pdf.deletePage(1) }
  const ctx = _agpdfCtx(pdf, cab, protocolo)
  ctx.linhaModulo = titulo; ctx.logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(14); pdf.setTextColor(...AGPDF_COR.texto); ctx.y = 34
  return ctx
}
const _patTituloPdf = (ctx, t) => { ctx.pdf.text(ctx.pdf.splitTextToSize(t, ctx.W - AGPDF_M * 2), AGPDF_M, ctx.y); ctx.y += 7 }
const _patFim = (ctx, nome) => { _agpdfAplicarCabecalhoRodapeGlobal(ctx, ctx.logos); arqBaixar(ctx.pdf.output('arraybuffer'), arqNome(nome, 'pdf')) }

async function patRelacaoPdf(rel) {
  const ctx = await _patFolha('Relação de bens', 'BENS-' + imtDia().replace(/-/g, ''), true), valor = rel.bens.some(b => b.valor != null), pj = !!rel.projeto, t = patSoma(rel)
  _patTituloPdf(ctx, _patTitulo(rel))
  _agpdfParagrafo(ctx, [t.texto + (valor ? `, por ${patBRL(t.valor)}; hoje valem ${patBRL(t.hoje)}` : ''), t.baixados && `${patQtd(t.baixados, 'já teve', 'já tiveram')} baixa`, t.tambem.replace(/\.$/, ''), rel.projeto && rel.projeto.contrato && `Contrato ${rel.projeto.contrato}`, rel.projeto && `Titularidade: ${PAT_DONO[rel.projeto.titularidade].toLowerCase()}`].filter(Boolean).join('. ') + '.')
  _agpdfTabela(ctx, { head: [['Número', 'Bem', 'Série', pj ? 'Item do plano' : 'Quem pagou', 'Situação', 'Setor e lugar', ...(pj ? [] : ['Com quem está']), ...(valor ? ['Nota', 'Valor', 'Hoje vale'] : [])]],
    body: rel.bens.map(b => [b.codigo + (b.tombamento ? `\n${b.tombamento}` : ''), patNome(b), b.serie || '', pj ? (b.compra && b.compra.projeto === rel.projeto.codigo ? b.compra.item || '' : 'usado pelo projeto') : _patPagou(b), patVivo(b) ? `${patSit(b, patHojeISO()).rotulo}, ${PAT_CONDICAO[b.condicao].toLowerCase()}` : `Com baixa em ${patDia(b.baixa.em)}, ${PAT_BAIXA[b.baixa.motivo].toLowerCase()} (${b.baixa.codigo})`, [b.setor, b.local].filter(Boolean).join(', '), ...(pj ? [] : [b.responsavel ? b.responsavel.nome : '']), ...(valor ? [b.nf_numero || '', patBRL(b.valor), patBRL(b.valor_hoje)] : [])]),
    rowPageBreak: 'avoid', columnStyles: { 0: { cellWidth: 26 } } })
  const falta = rel.plano.filter(p => patFalta(p) > 0)
  if (falta.length) {
    _agpdfTitulo(ctx, 'Comprado e ainda sem ficha')
    _agpdfTabela(ctx, { head: [['Item', 'O que é', 'Previsto', 'Com ficha', 'Falta']], body: falta.map(p => [p.item, p.nome, p.quantidade ?? 'a planilha não diz', p.com_ficha, p.quantidade == null ? 'conferir nas notas' : patFalta(p)]), rowPageBreak: 'avoid' })
  }
  if (valor) _agpdfParagrafo(ctx, '"Hoje vale" usa depreciação em linha reta, por mês fechado, desde o início do uso, com a vida útil da referência federal, a conferir com a contabilidade.', { muted: true })
  _agpdfParagrafo(ctx, `Emitido por ${rel.por} em ${patQuando(rel.em)}.`, { muted: true })
  _patFim(ctx, _patTitulo(rel))
}

// ── Termo e comprovante de devolução ──
async function patDocumento(tipo, id, botao) {
  await imtGravar(botao, async () => {
    const r = await patRpc('pat_documento', { p_tipo: tipo, p_id: id })
    if (r.error) return r
    if (!r.data) return { error: { message: 'documento não encontrado.' } }
    await arqLibs('pdf')
    await { termo: patTermoPdf, devolucao: patDevolucaoPdf, baixa: patBaixaPdf }[tipo](r.data)
    return {}
  }, 'Arquivo baixado.')
}
const _patAssinaturas = (ctx, linhas) => { _agpdfTitulo(ctx, 'Assinaturas'); _agpdfTabela(ctx, { head: [['', 'Quem', 'Como e quando']], body: linhas, columnStyles: { 0: { cellWidth: 34, fontStyle: 'bold' }, 1: { cellWidth: 58 } }, rowPageBreak: 'avoid' }) }
const _patVerifica = h => String(h || '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ').toUpperCase()

async function patTermoPdf(t) {
  const emp = t.tipo === 'emprestimo', nome = emp ? 'Termo de empréstimo' : 'Termo de responsabilidade', ctx = await _patFolha(nome, t.codigo)
  _patTituloPdf(ctx, `${nome} ${t.codigo}`)
  if (['aguardando', 'recusado', 'cancelado'].includes(t.situacao)) _agpdfParagrafo(ctx, t.situacao === 'aguardando' ? 'AINDA NÃO VALE: espera a pessoa aceitar com a senha.' : `NÃO VALE: termo ${t.situacao}${t.motivo ? `. Motivo: ${t.motivo}` : ''}`, { bold: true })
  _agpdfParagrafo(ctx, `Quem recebe: ${t.pessoa}${t.setor ? `, ${t.setor}` : ''}.${t.local ? ` Lugar: ${t.local}.` : ''}${emp ? ` Devolver até ${patDia(t.devolver_ate)}.` : ''}`)
  _agpdfParagrafo(ctx, t.texto)
  if (t.observacao) _agpdfParagrafo(ctx, 'Observação: ' + t.observacao)
  _agpdfTitulo(ctx, patQtd(t.bens.length, 'bem', 'bens'))
  const volta = t.bens.some(b => b.devolucao)
  _agpdfTabela(ctx, { head: [['Número', 'Bem', 'Série', 'Estado na entrega', ...(volta ? ['Devolvido'] : [])]], body: t.bens.map(b => [b.codigo, b.descricao, b.serie || '', PAT_CONDICAO[b.condicao], ...(volta ? [b.devolucao ? `${patDia(b.devolvido_em)}, ${PAT_CONDICAO[b.condicao_volta].toLowerCase()} (${b.devolucao})` : 'não'] : [])]), rowPageBreak: 'avoid' })
  const vale = ['aceito', 'encerrado'].includes(t.situacao)
  _patAssinaturas(ctx, [['Entregou', t.criado_por, `Emitiu o termo com a própria conta em ${patQuando(t.criado_em)}`], ['Recebeu', t.pessoa, vale ? `Aceitou com a senha em ${patQuando(t.decidido_em)}. Código de verificação ${_patVerifica(t.hash)}` : 'Ainda não aceitou']])
  if (vale) _agpdfParagrafo(ctx, t.integro ? 'O código de verificação confere com o termo guardado no Sigabio.' : 'ATENÇÃO: o código de verificação não confere com o termo guardado no Sigabio.', { muted: t.integro, bold: !t.integro })
  _patFim(ctx, `${nome} ${t.codigo}`)
}
async function patDevolucaoPdf(d) {
  const ctx = await _patFolha('Comprovante de devolução', d.codigo)
  _patTituloPdf(ctx, `Comprovante de devolução ${d.codigo}`)
  _agpdfParagrafo(ctx, `${d.pessoa} devolveu ${patQtd(d.bens.length, 'bem', 'bens')} e deixa de responder por ${d.bens.length === 1 ? 'ele' : 'eles'} a partir de ${patQuando(d.criado_em)}. Lugar: ${d.local}.`)
  if (d.observacao) _agpdfParagrafo(ctx, 'Observação: ' + d.observacao)
  _agpdfTitulo(ctx, 'Bens devolvidos')
  _agpdfTabela(ctx, { head: [['Número', 'Bem', 'Série', 'Termo', 'Na entrega', 'Na volta']], body: d.bens.map(b => [b.codigo, b.descricao, b.serie || '', b.termo, PAT_CONDICAO[b.condicao], PAT_CONDICAO[b.condicao_volta]]), rowPageBreak: 'avoid' })
  _patAssinaturas(ctx, [['Recebeu de volta', d.recebido_por, `Assinou com a senha em ${patQuando(d.criado_em)}. Código de verificação ${_patVerifica(d.hash)}`], ['Devolveu', d.pessoa, 'Recebeu o aviso no Sigabio']])
  _patFim(ctx, `Devolução ${d.codigo}`)
}

// Termo de baixa. Quem não consulta todos os bens recebe só os que lhe dizem respeito, sem o que não pode ver.
async function patBaixaPdf(x) {
  const ctx = await _patFolha('Termo de baixa', x.codigo), valor = x.bens.some(b => b.valor != null), bo = x.bens.some(b => b.boletim), com = x.bens.some(b => b.responsavel), parte = x.total - x.bens.length
  _patTituloPdf(ctx, `Termo de baixa ${x.codigo}`)
  if (x.situacao !== 'aprovada') _agpdfParagrafo(ctx, x.situacao === 'pedida' ? 'AINDA NÃO VALE: espera a decisão da chefia.' : `NÃO VALE: ${PAT_BAIXA_SIT[x.situacao]}${x.resposta ? `. ${x.resposta}` : ''}`, { bold: true })
  _agpdfParagrafo(ctx, [`Motivo: ${PAT_BAIXA[x.motivo].toLowerCase()}`, x.destino && `Destino: ${x.destino}`, x.processo && `Processo: ${x.processo}`].filter(Boolean).join('. ') + '.')
  _agpdfParagrafo(ctx, x.justificativa)
  _agpdfTitulo(ctx, patQtd(x.bens.length, 'bem', 'bens'))
  if (parte) _agpdfParagrafo(ctx, `Este termo tem ${patQtd(x.total, 'bem', 'bens')}; aqui ${x.bens.length === 1 ? 'aparece só o que diz' : 'aparecem só os que dizem'} respeito a quem baixou o arquivo.`, { muted: true })
  _agpdfTabela(ctx, { head: [['Número', 'Bem', 'Série', 'Estado', ...(com ? ['Quem respondia'] : []), ...(bo ? ['Boletim'] : []), ...(valor ? ['Valor da compra', 'Valor no dia'] : [])]],
    body: x.bens.map(b => [b.codigo, b.descricao + (b.desfeita_em ? `\nVoltou ao patrimônio em ${patDia(b.desfeita_em)}: ${b.desfeita_motivo}` : ''), b.serie || '', PAT_CONDICAO[b.condicao], ...(com ? [b.responsavel || ''] : []), ...(bo ? [b.boletim || ''] : []), ...(valor ? [patBRL(b.valor), b.valor_hoje == null ? '' : patBRL(b.valor_hoje)] : [])]), rowPageBreak: 'avoid' })
  const vale = x.situacao === 'aprovada'
  _patAssinaturas(ctx, [['Pediu', x.por, `Pediu com a própria conta em ${patQuando(x.pedido_em)}`], ['Aprovou', x.decidido_por && vale ? x.decidido_por : '', vale ? `Aprovou com a senha em ${patQuando(x.decidido_em)}. Código de verificação ${_patVerifica(x.hash)}` : 'Ainda não aprovado']])
  if (vale && x.resposta) _agpdfParagrafo(ctx, `Observação de quem aprovou: ${x.resposta}`)
  if (vale) _agpdfParagrafo(ctx, x.integro ? 'O código de verificação confere com o pedido guardado no Sigabio.' : 'ATENÇÃO: o código de verificação não confere com o pedido guardado no Sigabio.', { muted: x.integro, bold: !x.integro })
  _agpdfParagrafo(ctx, 'Este termo registra a baixa no controle de bens da Secretaria. Quando a norma exigir ato ou processo próprio do Estado, ele não o substitui.', { muted: true })
  _patFim(ctx, `Baixa ${x.codigo}`)
}

// ── Etiquetas: a folha e a janela estão em js/etiqueta-bem.js ──
function patEtiquetas(bens) {
  const irmaos = bens.length === 1 && bens[0].entrada ? PAT.d.bens.filter(b => b.compra && bens[0].compra && patProjeto(b.compra) === patProjeto(bens[0].compra) && patVivo(b)) : []
  const base = location.origin + location.pathname.replace(/[^/]*$/, 'patrimonio.html')
  const frase = b => { const p = b.compra && PAT.d.projetos.find(x => x.codigo === b.compra.projeto); return p ? p.frase_etiqueta || `Adquirido com recursos do projeto ${p.nome}` : '' }
  etbJanela({
    nota: 'O QR abre a ficha para quem tem acesso. No equipamento de informática, também serve para pedir ajuda à TI. A etiqueta não leva nome nem valor.', modulo: 'patrimonio',
    mais: irmaos.length > 1 ? `<label class="imt-check imt-mt"><input type="checkbox" id="pat-irmaos"> <span>Os ${irmaos.length} bens da mesma compra</span></label>` : '',
    itens: el => { const todos = el.querySelector('#pat-irmaos'); return (todos && todos.checked ? irmaos : bens).map(b => ({ url: `${base}?bem=${b.codigo}`, codigo: b.codigo, nome: patNome(b), frase: frase(b) })) },
  })
}
