// Pulso da Equipe — baixar o resultado: PDF, PowerPoint ou Excel. Prefixo pue. Migration 447.
// Só sai o que a tela já mostra, e cada download fica registrado: os dados vêm de pulso_exportar, que confere quem pode e grava
// antes de devolver. Nunca há resposta de uma pessoa aqui. As bibliotecas só carregam no clique.

const PUE_LIBS = {
  xlsx: ['../js/vendor/exceljs-4.4.0.bare.min.js'],
  pptx: ['../js/vendor/pptxgenjs-4.0.1.bundle.js'],
  pdf: ['../js/config-sistema.js', '../js/biomonitor-pdf-fonts.js', '../js/relatorio-cabecalho-pdf.js', '../js/agua-relatorio-pdf.js'],
}
const PUE_FORMATOS = { pdf: ['PDF', 'para arquivar e enviar'], pptx: ['PowerPoint', 'para mostrar à equipe, com gráficos que dá para editar'], xlsx: ['Excel', 'para fazer outras contas'] }
const PUE_COR = { 1: 'A8471F', 2: 'EE9E72', 3: 'D5D8DC', 4: '7EA9D9', 5: '1F5AA0', verde: '1D5A3C', cinza: '56655C', texto: '0E1A13' }

const _pueCarregados = {}
const pueLib = src => _pueCarregados[src] ||= new Promise((ok, falha) => {
  const s = document.createElement('script')
  s.src = src
  s.onload = ok
  s.onerror = () => { delete _pueCarregados[src]; falha(new Error('O gerador do arquivo não carregou. Confira a internet e tente de novo.')) }
  document.head.append(s)
})
const pueNome = (titulo, ext) => `sigabio-${imtNorm(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}.${ext}`
function pueBaixar(conteudo, nome) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([conteudo]))
  a.href = url; a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function pueForm(d) {
  const j = PU.tela.formulario('Baixar o resultado', `<div role="radiogroup" aria-label="Formato">${Object.entries(PUE_FORMATOS).map(([k, [nome, para]], i) => `<label class="imt-check pu-formato"><input type="radio" name="pu-formato" value="${k}"${i ? '' : ' checked'}> <span><b>${nome}</b>, ${para}</span></label>`).join('')}</div><p class="imt-nota">Fica registrado quem baixou e quando. O arquivo não tem resposta individual.</p>`, 'Baixar')
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (await imtGravar(j.ok, async () => {
      for (const src of PUE_LIBS[f]) await pueLib(src)
      const r = await puRpc('exportar', { p_ciclo: d.id, p_formato: f })
      if (!r.error) await { pdf: puePdf, pptx: puePptx, xlsx: pueXlsx }[f](r.data)
      return r
    }, 'Arquivo baixado.')) j.fechar()
  })
}

const pueRodape = d => `Exportado por ${d.exportado_por} em ${imtDataHora(d.exportado_em)}. Sem nome, data ou hora de quem respondeu; setor com menos de ${PUL_MINIMO} respostas sai somado a outros; comentários fora de ordem.`
const pueInfo = (d, q) => {
  const m = d.geral.por_pergunta[q.chave] || {}, esp = d.expectativa && d.expectativa[q.chave]
  return !m.n ? 'Ninguém respondeu' : q.tipo === 'escala' ? `Média ${pulNum(m.media)} de 5 · ${pulDispersao(m.dispersao)}${esp == null ? '' : ` · esperavam ${pulNum(esp)}`}${q.invertida ? ' · aqui, concordar é ruim' : ''}`
    : q.tipo === 'nps' ? `Nota média ${pulNum(m.media)} · ${pulPartesNota(m.conta).map(([r, n]) => `${r}: ${n}`).join(' · ')}` : pulQtd(m.n, q.tipo === 'texto' ? 'comentário' : 'resposta', q.tipo === 'texto' ? 'comentários' : 'respostas')
}
const pueIndices = d => [['Comprometimento', d.geral.comprometimento, 'de 0 a 100'], ['Sintonia', d.geral.sintonia, 'de 0 a 100'], ['Recomendaria', d.geral.enps == null ? null : pulSinal(d.geral.enps), 'de −100 a +100'], ['Respostas', d.n, pulParticipacao(d)]].filter(x => x[1] != null)
const pueEscalas = d => d.perguntas.filter(q => q.tipo === 'escala')
const pueTextos = d => d.perguntas.filter(q => q.tipo === 'texto').map(q => [q, (d.textos || {})[q.chave] || []])

// ── PDF ─────────────────────────────────────────────────────────────
// Primitivos de js/agua-relatorio-pdf.js: o mesmo timbre e a mesma tabela dos outros relatórios.
async function puePdf(d) {
  await _agpdfCarregarLibs()
  // o Pulso é da Secretaria toda: as linhas de diretoria e departamento do timbre dizem o que é o documento
  const cab = { ...await getCabecalhoRelatorio(), diretoria: 'Pulso da Equipe', siglaDiret: 'Pulso da Equipe', departamento: 'Resultado somado' }
  const pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, `PULSO-${String(d.id).slice(0, 8).toUpperCase()}`), larg = ctx.W - AGPDF_M * 2
  const logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }
  const rgb = c => _agpdfHexRGB('#' + PUE_COR[c])
  ctx.linhaModulo = 'sem identificar quem respondeu'
  ctx.y = 36
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(15); pdf.setTextColor(...AGPDF_COR.texto)
  const t = pdf.splitTextToSize(d.titulo, larg)
  pdf.text(t, AGPDF_M, ctx.y); ctx.y += t.length * 6 + 1
  _agpdfParagrafo(ctx, `Encerrado em ${formatData(d.encerrado_em)}. Criado por ${d.autor || 'pessoa removida'}${d.do_setor ? ` (${d.do_setor.sigla})` : ''}.`)
  const l = pulLeitura(d), ind = pueIndices(d), col = larg / ind.length
  ctx.y += 4
  ind.forEach(([r, v, s], i) => {
    const x = AGPDF_M + i * col
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.muted); pdf.text(r, x, ctx.y); pdf.text(s, x, ctx.y + 12)
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(18); pdf.setTextColor(...AGPDF_COR.texto); pdf.text(String(v), x, ctx.y + 8)
  })
  ctx.y += 20
  if (l) {
    _agpdfParagrafo(ctx, l.titulo + '.', { bold: true })
    _agpdfParagrafo(ctx, `${l.texto} ${l.pontos}`)
  }
  ctx.y += 2
  _agpdfTitulo(ctx, 'O que cada pergunta mostrou')
  const quadro = (cor, x, w, txt) => { pdf.setFillColor(...rgb(cor)); pdf.rect(x, ctx.y, w, 5, 'F'); if (txt && w > 9) { pdf.setFont('DMSans', 'bold'); pdf.setFontSize(7); pdf.setTextColor(...([1, 5].includes(cor) ? [255, 255, 255] : AGPDF_COR.texto)); pdf.text(txt, x + w / 2, ctx.y + 3.5, { align: 'center' }) } }
  const barra = partes => { const n = partes.reduce((s, p) => s + p[1], 0); let x = AGPDF_M; for (const [, v, cor] of partes) if (v) { const w = larg * v / n; quadro(cor, x, Math.max(.4, w - .5), pulPct(v, n) + '%'); x += w } ctx.y += 9 }
  if (pueEscalas(d).length) {
    let x = AGPDF_M
    PUL_ESCALA.forEach((r, i) => { pdf.setFillColor(...rgb(i + 1)); pdf.rect(x, ctx.y - 2.4, 3, 3, 'F'); pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(...AGPDF_COR.muted); pdf.text(r, x + 4.2, ctx.y); x += pdf.getTextWidth(r) + 9 })
    ctx.y += 6
  }
  d.perguntas.forEach((q, i) => {
    const m = d.geral.por_pergunta[q.chave] || {}, linhas = pdf.splitTextToSize(`${i + 1}. ${q.texto}`, larg)
    const pag = pdf.internal.getNumberOfPages()
    _agpdfGarantirEspaco(ctx, linhas.length * 4.2 + 18 + (q.tipo === 'escolha' ? q.opcoes.length * 5.2 : 0))
    if (pdf.internal.getNumberOfPages() > pag) ctx.y += 4
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(9); pdf.setTextColor(...AGPDF_COR.texto); pdf.text(linhas, AGPDF_M, ctx.y)
    ctx.y += linhas.length * 4.2
    if (m.n && q.tipo === 'escala') barra(m.conta.map((n, k) => ['', n, k + 1]))
    else if (m.n && q.tipo === 'nps') barra(pulPartesNota(m.conta))
    else if (m.n && q.tipo === 'escolha') {
      q.opcoes.forEach((o, k) => {
        pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.texto); pdf.text(pdf.splitTextToSize(o, 62)[0], AGPDF_M, ctx.y + 3)
        pdf.setFillColor(...rgb(5)); pdf.rect(AGPDF_M + 65, ctx.y + .4, Math.max(.3, 85 * m.conta[k] / m.n), 3.2, 'F'); pdf.text(`${pulPct(m.conta[k], m.n)}% (${m.conta[k]})`, AGPDF_M + 154, ctx.y + 3)
        ctx.y += 5.2
      })
      ctx.y += 3
    } else ctx.y += 1
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.muted); pdf.text(pueInfo(d, q), AGPDF_M, ctx.y)
    ctx.y += 8
  })
  if (d.pergunta_setor) {
    _agpdfTitulo(ctx, 'Por setor')
    if (d.por_setor.length) _agpdfTabela(ctx, { head: [['Setor', 'Respostas', 'Comprom.', 'Sintonia', ...pueEscalas(d).map(q => q.tema)]], body: d.por_setor.map(s => [pulSetor(d, s.setor).curto, s.n, s.comprometimento ?? '—', s.sintonia ?? '—', ...pueEscalas(d).map(q => pulNum((s.por_pergunta[q.chave] || {}).media))]) })
    else _agpdfParagrafo(ctx, 'Não dá para separar por setor sem expor quem respondeu.')
  }
  for (const [q, l] of pueTextos(d)) {
    _agpdfTitulo(ctx, `${q.tema} (${l.length})`)
    _agpdfParagrafo(ctx, q.texto, { bold: true })
    for (const x of l.length ? l : ['Nenhum comentário.']) _agpdfParagrafo(ctx, l.length ? '• ' + x : x)
  }
  _agpdfParagrafo(ctx, pueRodape(d), { muted: true })
  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  pueBaixar(pdf.output('arraybuffer'), pueNome(d.titulo, 'pdf'))
}

// ── PowerPoint ──────────────────────────────────────────────────────
async function puePptx(d) {
  const p = new PptxGenJS(), F = 'Calibri', C = PUE_COR
  p.layout = 'LAYOUT_WIDE'; p.title = d.titulo; p.company = 'SEMA/AC'
  const slide = (titulo, sub) => {
    const s = p.addSlide()
    s.addText(titulo, { x: .6, y: .35, w: 12.1, h: 1, fontFace: F, fontSize: 26, bold: true, color: C.texto, valign: 'top', fit: 'shrink' })
    if (sub) s.addText(sub, { x: .6, y: 1.35, w: 12.1, h: .4, fontFace: F, fontSize: 14, color: C.cinza })
    s.addText(`${d.titulo} · SEMA/AC`, { x: .6, y: 7, w: 12.1, h: .3, fontFace: F, fontSize: 10, color: C.cinza })
    return s
  }
  const capa = p.addSlide()
  capa.background = { color: C.verde }
  capa.addText('Pulso da Equipe', { x: .8, y: 2.1, w: 11.7, h: .5, fontFace: F, fontSize: 18, color: 'E3F1E8' })
  capa.addText(d.titulo, { x: .8, y: 2.6, w: 11.7, h: 1.3, fontFace: F, fontSize: 40, bold: true, color: 'FFFFFF', valign: 'top', fit: 'shrink' })
  capa.addText(`${pulQtd(d.n, 'resposta', 'respostas')}, encerrado em ${formatData(d.encerrado_em)}\nSecretaria de Estado do Meio Ambiente do Acre`, { x: .8, y: 4.1, w: 11.7, h: .9, fontFace: F, fontSize: 16, color: 'E3F1E8' })

  const l = pulLeitura(d), ind = pueIndices(d), geral = slide('Resultado geral')
  ind.forEach(([r, v, s], i) => geral.addText([{ text: r, options: { fontSize: 14, color: C.cinza, breakLine: true } }, { text: String(v), options: { fontSize: 44, bold: true, color: C.texto, breakLine: true } }, { text: s, options: { fontSize: 12, color: C.cinza } }], { x: .6 + i * 12.1 / ind.length, y: 1.5, w: 12.1 / ind.length, h: 1.9, fontFace: F, valign: 'top' }))
  if (l) geral.addText([{ text: l.titulo, options: { fontSize: 24, bold: true, color: C.texto, breakLine: true } }, { text: l.texto, options: { fontSize: 18, color: C.cinza, breakLine: true } },
    ...(l.pontos ? [{ text: l.pontos, options: { fontSize: 16, color: C.texto } }] : [])], { x: .6, y: 3.9, w: 12.1, h: 2.6, fontFace: F, valign: 'top' })

  d.perguntas.forEach(q => {
    const m = d.geral.por_pergunta[q.chave] || {}
    if (q.tipo === 'texto') return
    const s = slide(q.texto, pueInfo(d, q))
    if (!m.n) return
    const [rotulos, cores] = q.tipo === 'escala' ? [PUL_ESCALA, [1, 2, 3, 4, 5].map(k => C[k])] : q.tipo === 'nps' ? [m.conta.map((_, k) => String(k)), m.conta.map((_, k) => C[k < 7 ? 1 : k < 9 ? 3 : 5])] : [q.opcoes, [C[5]]]
    s.addChart(p.ChartType.bar, [{ name: 'Respostas', labels: rotulos, values: m.conta }], { x: .6, y: 1.9, w: 12.1, h: 4.9, barDir: q.tipo === 'nps' ? 'col' : 'bar', catAxisOrientation: q.tipo === 'nps' ? 'minMax' : 'maxMin', chartColors: cores, barGapWidthPct: 40,
      showValue: true, dataLabelFontFace: F, dataLabelFontSize: 14, dataLabelFormatCode: '0;;', catAxisLabelFontFace: F, catAxisLabelFontSize: 14, valAxisHidden: true, valGridLine: { style: 'none' }, showLegend: false })
  })
  if (d.por_setor.length) {
    const cel = (t, o) => ({ text: String(t), options: { fontFace: F, fontSize: 13, color: C.texto, ...o } }), esc5 = pueEscalas(d).slice(0, 7), h = t => cel(t, { bold: true, color: 'FFFFFF', fill: { color: C.verde }, fontSize: esc5.length > 5 ? 11 : 13 })
    slide('Por setor', `Média de 1 a 5 em cada pergunta. Setor com menos de ${PUL_MINIMO} respostas entra em “Demais setores”.${pueEscalas(d).length > 7 ? ' As outras perguntas estão no Excel.' : ''}`).addTable([[h('Setor'), h('Respostas'), h('Comprometimento'), h('Sintonia'), ...esc5.map(q => h(q.tema))],
      ...d.por_setor.map(s => [cel(pulSetor(d, s.setor).curto, { bold: true }), cel(s.n), cel(s.comprometimento ?? '—'), cel(s.sintonia ?? '—'), ...esc5.map(q => cel(pulNum((s.por_pergunta[q.chave] || {}).media)))])], { x: .6, y: 1.95, w: 12.1, colW: [1.6, 1.15, 1.85, 1.1, ...esc5.map(() => 6.4 / esc5.length)], border: { type: 'solid', pt: .5, color: 'D5D8DC' } })
  }
  for (const [q, l] of pueTextos(d)) for (let i = 0; i < l.length; i += 6)
    slide(q.texto, 'Comentários fora de ordem e sem o setor').addText(l.slice(i, i + 6).map(t => ({ text: t, options: { bullet: true, breakLine: true } })), { x: .6, y: 1.9, w: 12.1, h: 4.9, fontFace: F, fontSize: 16, color: C.texto, valign: 'top', paraSpaceAfter: 8, fit: 'shrink' })
  slide('Nossa conversa').addText(['O que mais surpreendeu?', 'Onde enxergamos o trabalho de jeitos diferentes, e por quê?', 'Até 3 mudanças, cada uma com responsável e prazo.'].map(t => ({ text: t, options: { bullet: { type: 'number' }, breakLine: true } })), { x: .6, y: 1.6, w: 12.1, h: 3, fontFace: F, fontSize: 24, color: C.texto, valign: 'top', paraSpaceAfter: 14 })
  await p.writeFile({ fileName: pueNome(d.titulo, 'pptx') })
}

// ── Excel ───────────────────────────────────────────────────────────
function _pueAba(wb, nome, colunas, linhas) {
  const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = colunas.map(([header, width]) => ({ header, width, style: { alignment: { vertical: 'top', wrapText: width > 24 } } }))
  linhas.forEach(l => ws.addRow(l))
  ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + PUE_COR.verde } } })
  return ws
}
async function pueXlsx(d) {
  const wb = new ExcelJS.Workbook(), l = pulLeitura(d)
  wb.creator = 'Sigabio'
  _pueAba(wb, 'Resumo', [['Item', 26], ['Valor', 90]], [['Questionário', d.titulo], ['Criado por', d.autor], ['Setor', d.do_setor ? d.do_setor.nome : ''], ['Encerrado em', formatData(d.encerrado_em)], ['Comprometimento (0 a 100)', d.geral.comprometimento], ['Sintonia (0 a 100)', d.geral.sintonia], ['Recomendaria (−100 a +100)', d.geral.enps], ['Respostas', d.n], ['Pessoas esperadas', d.esperados], ...(l ? [['Leitura', `${l.titulo}. ${l.texto} ${l.pontos}`]] : []), ['Observação', pueRodape(d)]])
  _pueAba(wb, 'Perguntas', [['Nº', 6], ['Pergunta', 70], ['Tema', 20], ['Respostas', 11], ['Média', 9], ['Dispersão', 11], ['Esperavam', 11], ['Observação', 26]], d.perguntas.map((q, i) => {
    const m = d.geral.por_pergunta[q.chave] || {}
    return [i + 1, q.texto, q.tema, m.n || 0, m.media, m.dispersao, d.expectativa && d.expectativa[q.chave], q.invertida ? 'Concordar é ruim' : '']
  }))
  _pueAba(wb, 'Contagem', [['Pergunta', 70], ['Resposta', 34], ['Quantas', 10], ['%', 8]], d.perguntas.filter(q => q.tipo !== 'texto').flatMap(q => {
    const m = d.geral.por_pergunta[q.chave] || {}
    return (m.conta || []).map((n, k) => [q.texto, q.tipo === 'escala' ? PUL_ESCALA[k] : q.tipo === 'nps' ? `Nota ${k}` : q.opcoes[k], n, pulPct(n, m.n)])
  }))
  if (d.por_setor.length) _pueAba(wb, 'Por setor', [['Setor', 40], ['Respostas', 11], ['Comprometimento', 17], ['Sintonia', 10], ['Recomendaria', 14], ...pueEscalas(d).map(q => [q.tema, 14])], d.por_setor.map(s => [pulSetor(d, s.setor).nome, s.n, s.comprometimento, s.sintonia, s.enps, ...pueEscalas(d).map(q => (s.por_pergunta[q.chave] || {}).media)]))
  const textos = pueTextos(d).flatMap(([q, l]) => l.map(t => [q.texto, t]))
  if (textos.length) _pueAba(wb, 'Comentários', [['Pergunta', 50], ['Comentário', 100]], textos)
  pueBaixar(await wb.xlsx.writeBuffer(), pueNome(d.titulo, 'xlsx'))
}

async function pueLista(b) {
  await imtGravar(b, async () => {
    await pueLib(PUE_LIBS.xlsx[0])
    const r = await puRpc('exportar_lista')
    if (r.error) return r
    const wb = new ExcelJS.Workbook()
    wb.creator = 'Sigabio'
    _pueAba(wb, 'Questionários', [['Questionário', 50], ['Criado por', 30], ['Setor', 14], ['Criado em', 12], ['Situação', 26], ['Encerrado em', 14], ['Perguntas', 10], ['Respostas', 10], ['Esperadas', 10], ['Comprometimento', 17], ['Sintonia', 10], ['Recomendaria', 14]],
      r.data.map(d => { const x = d.indices || {}; return [d.titulo, d.autor, d.do_setor ? d.do_setor.sigla : '', formatData(d.criado_em), PUL_SITUACAO[pulSituacao(d)].rotulo, d.encerrado_em ? formatData(d.encerrado_em) : '', d.n_perguntas, d.n, d.esperados, x.comprometimento, x.sintonia, x.enps] }))
    pueBaixar(await wb.xlsx.writeBuffer(), `sigabio-pulso-lista-${imtDia()}.xlsx`)
    return r
  }, 'Planilha baixada.')
}
