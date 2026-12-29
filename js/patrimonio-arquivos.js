// Patrimônio — PDF, Excel e etiquetas. Prefixo pat. As bibliotecas só carregam no clique (js/baixar-arquivo.js).
// Termo e comprovante não têm linha para assinar à mão: quem recebe confirmou com a senha, e o papel mostra quem, quando e o código de verificação.
// A relação de um projeto é para a prestação de contas: não leva nome de pessoa. A etiqueta não leva nome nem valor.

const PAT_ETIQUETAS = {
  placa:   { nome: 'Placa de 6 × 8 cm', dica: 'folha adesiva inteira, 9 por folha, cortar nas marcas', w: 60, h: 80, col: 3, lin: 3, topo: 28.5, lado: 15, vao: 0, corte: true },
  media:   { nome: 'Etiqueta de 99,1 × 67,7 mm', dica: 'folha já cortada, 8 por folha', w: 99.1, h: 67.7, col: 2, lin: 4, topo: 13.1, lado: 4.65, vao: 2.5 },
  pequena: { nome: 'Etiqueta de 63,5 × 38,1 mm', dica: 'folha já cortada, 21 por folha, para bem pequeno', w: 63.5, h: 38.1, col: 3, lin: 7, topo: 15.15, lado: 7.25, vao: 2.5 },
}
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

// ── Etiquetas ──
function patEtiquetas(bens) {
  const irmaos = bens.length === 1 && bens[0].entrada ? PAT.d.bens.filter(b => b.compra && bens[0].compra && patProjeto(b.compra) === patProjeto(bens[0].compra) && patVivo(b)) : []
  const j = imtJanela('Etiquetas com QR', `<p class="imt-nota imt-nota-1">O QR abre a ficha para quem tem acesso. A etiqueta não leva nome nem valor. Imprima em tamanho real (100%).</p>${_patOpcoes('Tamanho', Object.entries(PAT_ETIQUETAS).map(([k, e]) => [k, e.nome, e.dica]))}
    ${irmaos.length > 1 ? `<label class="imt-check imt-mt"><input type="checkbox" id="pat-irmaos"> <span>Os ${irmaos.length} bens da mesma compra</span></label>` : ''}
    <div class="imt-curto">${imtRot('pat-pular', 'Começar na posição')}<input class="form-control" type="number" id="pat-pular" min="1" max="21" step="1" value="1"></div><p class="imt-nota">Para aproveitar uma folha já começada.</p>`, 'Baixar', 480, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const m = PAT_ETIQUETAS[j.el.querySelector('input:checked').value], todos = j.el.querySelector('#pat-irmaos'), l = todos && todos.checked ? irmaos : bens, de = Math.min(m.col * m.lin, Math.max(1, parseInt(j.el.querySelector('#pat-pular').value) || 1))
    if (await imtGravar(j.ok, async () => { await arqLibs('pdf'); await patEtiquetasPdf(l, m, de - 1); return {} }, 'Etiquetas baixadas.')) j.fechar()
  })
}
async function patEtiquetasPdf(bens, m, pular) {
  bens = [...bens].sort((a, b) => a.codigo.localeCompare(b.codigo))
  await _agpdfCarregarLibs()
  const pdf = _agpdfNovoDocumento(), cab = await getCabecalhoRelatorio('patrimonio'), base = location.origin + location.pathname.replace(/[^/]*$/, 'patrimonio.html'), porFolha = m.col * m.lin
  const logos = m.h > 40 ? [await _agpdfBuscarDataURL(cab.logoGoverno), await _agpdfBuscarDataURL(cab.logoSecr)].filter(Boolean) : []
  const frase = b => { const p = b.compra && PAT.d.projetos.find(x => x.codigo === b.compra.projeto); return p ? p.frase_etiqueta || `Adquirido com recursos do projeto ${p.nome}` : '' }
  const texto = (t, x, y, tam, peso, larg, max, alinha) => { pdf.setFont('DMSans', peso); pdf.setFontSize(tam); const l = pdf.splitTextToSize(t, larg); const s = l.slice(0, max); if (l.length > max) s[max - 1] = s[max - 1].replace(/.{2}$/, '…'); pdf.text(s, x, y, { align: alinha }); return s.length * tam * .4 }
  // QR em quadrados cheios, uma faixa por vez: sai nítido em qualquer tamanho
  const qr = (t, x, y, lado) => {
    const q = qrcode(0, 'M'); q.addData(t); q.make()
    const n = q.getModuleCount(), u = lado / n
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (q.isDark(i, k)) { let f = k; while (f + 1 < n && q.isDark(i, f + 1)) f++; pdf.rect(x + k * u, y + i * u, (f - k + 1) * u + .01, u + .01, 'F'); k = f }
  }
  bens.forEach((b, i) => {
    const pos = (i + pular) % porFolha
    if (i && !pos) pdf.addPage()
    const x = m.lado + (pos % m.col) * (m.w + m.vao), y = m.topo + Math.floor(pos / m.col) * m.h, meio = x + m.w / 2, f = frase(b)
    pdf.setFillColor(0, 0, 0); pdf.setTextColor(0, 0, 0)
    if (m.corte) { pdf.setDrawColor(150); pdf.setLineWidth(.1); for (const [cx, dx] of [[x, 1], [x + m.w, -1]]) for (const [cy, dy] of [[y, 1], [y + m.h, -1]]) { pdf.line(cx, cy, cx + dx * 3, cy); pdf.line(cx, cy, cx, cy + dy * 3) } }
    if (m.h > m.w) {   // em pé: logos, QR, número, nome
      logos.forEach((l, k) => { const g = _relpdfEncaixarLogo(pdf, l), e = 8 / Math.max(g.h, g.w * .5); pdf.addImage(l, g.fmt, k ? x + m.w - 5 - g.w * e : x + 5, y + 4, g.w * e, g.h * e) })
      qr(`${base}?bem=${b.codigo}`, meio - 17, y + 14, 34)
      texto(b.codigo, meio, y + 54.5, 14, 'bold', m.w - 6, 1, 'center')
      const h = texto(patNome(b), meio, y + 60, 8, 'normal', m.w - 8, 2, 'center')
      if (f) texto(f, meio, y + 63 + h, 6.5, 'normal', m.w - 8, 2, 'center')
    } else {
      const g = m.h > 50, lado = g ? 40 : 25, x0 = x + (g ? 6 : 3.5), tx = x0 + lado + (g ? 5 : 3), larg = x + m.w - tx - 3
      if (g) logos.forEach((l, k) => { const z = _relpdfEncaixarLogo(pdf, l), e = 8 / Math.max(z.h, z.w * .5); pdf.addImage(l, z.fmt, k ? x + m.w - 6 - z.w * e : tx, y + 6, z.w * e, z.h * e) })
      qr(`${base}?bem=${b.codigo}`, x0, y + (m.h - lado) / 2, lado)
      const y0 = y + (g ? 24 : 10), a = texto(b.codigo, tx, y0, g ? 14 : 10, 'bold', larg, 1), h = texto(patNome(b), tx, y0 + a + (g ? 1 : .5), g ? 8.5 : 6.5, 'normal', larg, g ? 3 : 2)
      if (f) texto(f, tx, y0 + a + h + (g ? 5 : 2.5), g ? 7 : 5.5, 'normal', larg, 3)
    }
  })
  arqBaixar(pdf.output('arraybuffer'), arqNome(bens.length === 1 ? `etiqueta ${bens[0].codigo}` : `etiquetas ${bens[0].codigo} e mais ${bens.length - 1}`, 'pdf'))
}
