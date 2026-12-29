// Painel de Tarefas — os arquivos da lista de presença, no modelo de papel da SEMA: PDF deitado, Excel e a folha em branco para imprimir.
// Prefixo tr, depois de js/tarefas-reuniao.js. Migration 457. As bibliotecas só carregam no clique (js/baixar-arquivo.js).
// De quem não autorizou, o banco (presenca_exportar) já não manda contato, cor, idade e gênero: aqui não há o que esconder.

const TR_CIS = 'Cisgênero: pessoa que se identifica com o gênero designado ao nascer.'
const TR_PERFIL_NOME = { raca: 'Cor/Raça', idade: 'Idade', genero: 'Gênero' }
const _trOnde = x => [x.local, x.link && (x.local ? 'chamada pela internet' : 'Chamada pela internet')].filter(Boolean).join(' e ')
const _trDia = x => x.dia.split('-').reverse().join('/')
const _trNaoDisse = (k, v) => v === 'nao_disse' ? 'Não informado' : (TR_PERFIL[k][1][v] || '')
const _trAut = a => ({ sim: 'Sim', nao: 'Não', retirada: 'Retirou' }[a.compartilha] || 'Não perguntado')
// O que falta numa linha: quem disse não, quem não tem, ou não foi perguntado
const _trVazio = a => a.compartilha === 'nao' || a.compartilha === 'retirada' ? 'não autorizou' : '—'
const _trColunas = p => ['Nome', 'Lotação', 'E-mail', 'Telefone', 'Autorização de compartilhamento de dados', ...(p.perfil ? Object.values(TR_PERFIL_NOME) : [])]
const _trLinha = (p, a) => [a.nome, a.de_onde, a.email || _trVazio(a), a.telefone || _trVazio(a), _trAut(a), ...(p.perfil ? Object.keys(TR_PERFIL_NOME).map(k => _trNaoDisse(k, a[k]) || _trVazio(a)) : [])]
const TR_ORIGEM = { qr: 'pelo celular', painel: 'com a conta do Sigabio', manual: 'incluída por quem organizou' }
// "às 9h32, pelo celular"; em outro dia, com o dia
function _trAssinou(d, a) {
  const dia = new Date(a.assinada_em).toLocaleDateString('sv-SE', { timeZone: 'America/Rio_Branco' })
  return `${dia === d.dados.dia ? '' : `em ${dia.split('-').reverse().join('/')} `}às ${trHoraDe(a.assinada_em)}, ${TR_ORIGEM[a.origem]}`
}

function trBaixar(d) {
  const j = TF.tela.formulario('Baixar a lista de presença', '<div role="radiogroup" aria-label="Formato"><label class="imt-check tr-op"><input type="radio" name="tr-f" value="pdf" checked> <span><b>PDF</b>, para arquivar e enviar</span></label><label class="imt-check tr-op"><input type="radio" name="tr-f" value="xlsx"> <span><b>Excel</b>, para somar com outras listas</span></label></div><p class="imt-nota">O contato, a cor, a idade e o gênero vão só de quem autorizou. O download fica no histórico da reunião.</p>', 'Baixar')
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (await imtGravar(j.ok, async () => {
      await arqLibs(f)
      const r = await tfRpc('presenca_exportar', { p_tarefa: d.id, p_formato: f })
      if (!r.error) await (f === 'pdf' ? trPdf : trXlsx)(r.data)
      return r
    }, 'Arquivo baixado.')) { j.fechar(); tfReler(d.id) }
  })
}

// ── A folha: A4 deitada, com o timbre, o título e o pé do modelo ────
const TR_PE = 19   // mm reservados para o pé
async function _trFolha(d) {
  await _agpdfCarregarLibs()
  const cab = await getCabecalhoRelatorio(), pdf = _agpdfNovoDocumento()
  pdf.addPage('a4', 'landscape'); pdf.deletePage(1)
  return { ..._agpdfCtx(pdf, cab, d.codigo), d, logos: { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) } }
}
function _trTitulo(ctx) {
  const { pdf, d } = ctx, x = d.dados, campo = (rotulo, valor, em, largura) => {
    pdf.setFont('DMSans', 'bold'); pdf.text(rotulo, em, ctx.y)
    const l = pdf.getTextWidth(rotulo) + 1.6
    pdf.setFont('DMSans', 'normal')
    const linhas = pdf.splitTextToSize(valor, largura - l)
    pdf.text(linhas, em + l, ctx.y)
    return linhas.length
  }
  pdf.setTextColor(...AGPDF_COR.texto); pdf.setFont('DMSans', 'bold'); pdf.setFontSize(14)
  pdf.text('LISTA DE PRESENÇA', ctx.W / 2, 31, { align: 'center' })
  pdf.setFontSize(9.5); ctx.y = 38.5
  ctx.y += campo('REUNIÃO:', d.titulo, AGPDF_M, ctx.W - AGPDF_M * 2) * 4.4 + 1
  campo('DATA:', _trDia(x), AGPDF_M, 40); campo('HORÁRIO:', tarHoras(x), AGPDF_M + 42, 62)
  ctx.y += campo('LOCAL:', _trOnde(x), AGPDF_M + 108, ctx.W - AGPDF_M * 2 - 108) * 4.4 + 0.6
}
// Timbre e pé em todas as páginas, no fim: só então se sabe o total
function _trAcabamento(ctx, comCis) {
  const { pdf, cab, d } = ctx, total = pdf.internal.getNumberOfPages(), alto = pdf.internal.pageSize.getHeight()
  const fio = [[242, 194, 48], [47, 158, 91], [242, 194, 48]], n = 60, passo = (ctx.W - AGPDF_M * 2) / n
  const end = [cab.endereco, cab.cep && `CEP ${cab.cep}`, cab.telefone && `Fone ${cab.telefone}`].filter(Boolean).join(' · '), rede = [cab.email, cab.site.replace(/^https?:\/\//, '')].filter(Boolean).join(' · ')
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i)
    relatorioPdfDesenharCabecalho(pdf, { margem: AGPDF_M, corFloresta: AGPDF_COR.floresta, corMuted: AGPDF_COR.muted, corMuted2: AGPDF_COR.muted2, cab: { ...cab, diretoria: d.setor || '', departamento: 'Lista de presença' }, protocolo: d.codigo, logos: ctx.logos, nomePlataforma: 'Sigabio' })
    // o fio amarelo e verde do papel timbrado, por cima do fio comum
    for (let k = 0; k < n; k++) { const f = k / (n - 1) * 2, a = Math.min(Math.floor(f), 1); pdf.setFillColor(...fio[a].map((c, j) => Math.round(c + (fio[a + 1][j] - c) * (f - a)))); pdf.rect(AGPDF_M + k * passo, 21.5, passo + 0.1, 0.9, 'F') }
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7); pdf.setTextColor(...AGPDF_COR.muted)
    if (comCis) pdf.text(TR_CIS, AGPDF_M, alto - 13)
    pdf.text(`Página ${i} de ${total}`, AGPDF_M, alto - 9.5)
    pdf.text([end, rede].filter(Boolean), ctx.W - AGPDF_M, alto - 13, { align: 'right', lineHeightFactor: 1.42 })
  }
}
const TR_TABELA = { theme: 'grid', headStyles: { fillColor: [217, 224, 219], textColor: [27, 27, 27], fontStyle: 'bold', fontSize: 7.6, halign: 'left', valign: 'middle', lineColor: [125, 138, 131], lineWidth: 0.2, minCellHeight: 8 } }
const _trEstilo = mais => ({ font: 'DMSans', fontSize: 8.4, textColor: [27, 27, 27], lineColor: [125, 138, 131], lineWidth: 0.2, cellPadding: 1.4, valign: 'middle', overflow: 'linebreak', ...mais })

async function trPdf(d) {
  const ctx = await _trFolha(d), { pdf } = ctx, p = d.presenca, cinza = AGPDF_COR.muted, titulos = _trColunas(p)
  titulos[4] = 'Autorização de\ncompartilhamento\nde dados'   // sem isto a palavra parte no meio
  const larguras = p.perfil ? [9, 56, 35, 47, 29, 29, 20, 20, 22] : [9, 82, 58, 58, 31, 29]
  _trTitulo(ctx)
  pdf.autoTable({
    ...TR_TABELA, startY: ctx.y, margin: { left: AGPDF_M, right: AGPDF_M, top: 26, bottom: TR_PE }, rowPageBreak: 'avoid', styles: _trEstilo(),
    head: [['Nº', ...titulos]], body: p.lista.map((a, i) => [i + 1, ..._trLinha(p, a)]),
    columnStyles: Object.fromEntries(larguras.map((w, i) => [i, { cellWidth: w, ...(i ? {} : { halign: 'center', fontStyle: 'bold' }), ...(i === 1 ? { cellPadding: { top: 1.4, right: 1.4, bottom: 4.4, left: 1.4 } } : {}) }])),
    didParseCell: c => { if (c.section === 'body' && c.column.index > 2 && ['não autorizou', '—'].includes(c.cell.raw)) { c.cell.styles.textColor = cinza; c.cell.styles.fontSize = 7.4 } },
    // embaixo do nome, a hora e como a pessoa assinou
    didDrawCell: c => { if (c.section === 'body' && c.column.index === 1) { pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.6); pdf.setTextColor(...cinza); pdf.text(`assinou ${_trAssinou(d, p.lista[c.row.index])}`, c.cell.x + 1.4, c.cell.y + c.cell.height - 1.7) } },
  })
  _trSobre(ctx)
  _trAcabamento(ctx, p.perfil)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`presenca ${d.titulo}`, 'pdf'))
}
// A última folha: o resumo do público e a reunião. A lista fica só com a lista, como no papel.
function _trSobre(ctx) {
  const { pdf, d } = ctx, p = d.presenca, fim = trDecisao(d)
  pdf.addPage(); ctx.y = 32; ctx.H -= 5
  _agpdfTitulo(ctx, 'Sobre a reunião')
  _agpdfParagrafo(ctx, `${d.titulo}. ${tarMaiuscula(tarSemana(d.dados.dia))}, ${_trDia(d.dados)}, ${tarHoras(d.dados)}. ${_trOnde(d.dados)}.`)
  _agpdfParagrafo(ctx, `Organizada por ${d.criador ? d.criador.nome : 'conta apagada'}. ${tarMaiuscula(tarQtd(p.lista.length, 'pessoa assinou', 'pessoas assinaram'))}.`)
  if (p.totais && p.totais.n + p.totais.fora) {
    _agpdfTitulo(ctx, `Resumo do público (${tarQtd(p.totais.n, 'resposta', 'respostas')})`)
    const colunas = Object.entries(TR_PERFIL).map(([k, [, nomes]]) => Object.keys(nomes).map(v => [_trNaoDisse(k, v), p.totais[k][v] || 0])), altura = Math.max(...colunas.map(c => c.length))
    if (p.totais.n) {
      pdf.autoTable({ ...TR_TABELA, startY: ctx.y, margin: { left: AGPDF_M, right: AGPDF_M, bottom: TR_PE }, tableWidth: 170, styles: _trEstilo({ cellPadding: 1.1 }), head: [Object.values(TR_PERFIL_NOME).flatMap(n => [n, 'Pessoas'])],
        body: Array.from({ length: altura }, (_, i) => colunas.flatMap(c => c[i] || ['', ''])), columnStyles: Object.fromEntries([1, 3, 5].map(i => [i, { halign: 'right', cellWidth: 18 }])) })
      ctx.y = pdf.lastAutoTable.finalY + 6
    }
    if (p.totais.fora) _agpdfParagrafo(ctx, trPerfilFora(p), { muted: true })
  }
  if (p.faltaram.length) { _agpdfTitulo(ctx, 'Chamados que não assinaram'); _agpdfParagrafo(ctx, `${p.faltaram.join(', ')}.`) }
  if (d.dados.pauta) { _agpdfTitulo(ctx, 'Pauta'); _agpdfParagrafo(ctx, d.dados.pauta) }
  if (fim) { _agpdfTitulo(ctx, 'O que foi decidido'); _agpdfParagrafo(ctx, fim.texto) }
  if (p.imagem) {
    const quem = v => p.lista.filter(a => (a.imagem || '') === v).map(a => a.nome).join(', ')
    _agpdfTitulo(ctx, 'Uso de imagem')
    for (const [v, r] of [['sim', 'Autorizaram'], ['nao', 'Não autorizaram'], ['retirada', 'Retiraram a autorização'], ['', 'Não foi perguntado a']]) if (quem(v)) _agpdfParagrafo(ctx, `${r}: ${quem(v)}.`)
  }
  _agpdfParagrafo(ctx, `Baixado por ${d.exportado_por} em ${trDataHora(d.exportado_em)}. O contato, a cor, a idade e o gênero aparecem ao lado do nome só de quem autorizou.`, { muted: true })
}

async function trXlsx(d) {
  const wb = new ExcelJS.Workbook(), x = d.dados, p = d.presenca, larguras = [38, 32, 32, 20, 24, 16, 16, 16]
  wb.creator = 'Sigabio'
  arqAba(wb, 'Lista de presença', [['Nº', 6], ..._trColunas(p).map((c, i) => [c, larguras[i]]), ['Assinou', 40], ...(p.imagem ? [['Uso de imagem', 18]] : [])],
    p.lista.map((a, i) => [i + 1, ..._trLinha(p, a), _trAssinou(d, a), ...(p.imagem ? [{ sim: 'Autorizou', nao: 'Não autorizou', retirada: 'Retirou' }[a.imagem] || 'Não perguntado'] : [])]))
  arqAba(wb, 'Reunião', [['Item', 26], ['Valor', 90]], [['Reunião', d.titulo], ['Data', _trDia(x)], ['Horário', tarHoras(x)], ['Local', _trOnde(x)], ['Organizada por', d.criador ? d.criador.nome : ''], ['Assinaram', p.lista.length], ['Chamados que não assinaram', p.faltaram.join(', ')], ['Baixado por', `${d.exportado_por}, ${trDataHora(d.exportado_em)}`]])
  if (p.totais && p.totais.n) arqAba(wb, 'Resumo do público', [['Pergunta', 20], ['Resposta', 24], ['Pessoas', 10]], [...trPerfilLinhas(p).flatMap(([r, l]) => l.map(([nome, n]) => [r, nome, n])), ...(p.totais.fora ? [['Fora destes totais', trPerfilFora(p), p.totais.fora]] : [])])
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`presenca ${d.titulo}`, 'xlsx'))
}

// ── A folha em branco, para onde não há internet ────────────────────
// Cada folha leva o texto da autorização e a instrução: ela passa de mão em mão. Não tem dado de ninguém, então não vai para o histórico.
const TR_POR_FOLHA = 9
function trBranco(d) {
  const j = TF.tela.formulario('Lista em branco para imprimir', `<p class="imt-nota imt-nota-1">Para reunião sem internet. A folha sai com o nome, a data e o horário já escritos. Depois, passe os nomes para o Sigabio em “Incluir quem está sem celular”.</p>
    ${imtRot('tr-folhas', 'Quantas pessoas?')}<select id="tr-folhas" class="form-control">${[1, 2, 3, 4, 6, 8, 12].map(n => `<option value="${n}"${n === 2 ? ' selected' : ''}>até ${n * TR_POR_FOLHA} (${tarQtd(n, 'folha', 'folhas')})</option>`).join('')}</select>`, 'Baixar para imprimir')
  j.ok.addEventListener('click', async () => {
    const n = +j.el.querySelector('#tr-folhas').value
    if (await imtGravar(j.ok, async () => { await arqLibs('pdf'); await trPdfBranco(d, n); return {} }, 'Arquivo baixado.')) j.fechar()
  })
}
async function trPdfBranco(d, folhas) {
  const ctx = await _trFolha(d), { pdf } = ctx, p = d.presenca, titulos = _trColunas(p)
  const larguras = p.perfil ? [8, 52, 30, 41, 25, 20, 31, 20, 40] : [8, 90, 55, 60, 32, 22]
  titulos[4] = 'Autoriza compartilhar os dados?'
  // duas colunas de opções dentro da mesma célula: cabem 9 pessoas por folha, e não 6
  const MARCAS = { 6: [['Branca', 'Preta', 'Parda'], ['Indígena', 'Amarela'], 15.2], 7: [['Menos de 18', '18 a 29', '30 a 50', 'Mais de 50'], [], 0], 8: [['Mulher cis', 'Homem cis', 'Outro'], ['Mulher trans', 'Homem trans'], 18] }
  const texto = `Autorização de compartilhamento de dados: ${p.autorizacao.texto.replace(/\s*\n+\s*/g, ' ')}${p.perfil ? ' Deixe em branco o que preferir não responder. Menor de 18 anos não autoriza sozinho: marca “Não”.' : ''}`
  for (let f = 0; f < folhas; f++) {
    if (f) pdf.addPage()
    _trTitulo(ctx)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7); pdf.setTextColor(...AGPDF_COR.muted)
    const linhas = pdf.splitTextToSize(texto, ctx.W - AGPDF_M * 2)
    pdf.text(linhas, AGPDF_M, ctx.y); ctx.y += linhas.length * 2.9 + 0.4
    const altura = Math.min(13, (ctx.H - TR_PE - ctx.y - 11) / TR_POR_FOLHA)
    pdf.autoTable({
      ...TR_TABELA, startY: ctx.y, margin: { left: AGPDF_M, right: AGPDF_M, bottom: TR_PE }, styles: _trEstilo({ fontSize: 6.8, cellPadding: 0.9 }),
      head: [['Nº', ...titulos]], body: Array.from({ length: TR_POR_FOLHA }, (_, i) => [f * TR_POR_FOLHA + i + 1, '', '', '', '', '(   ) Sim\n(   ) Não', ...(p.perfil ? ['', '', ''] : [])]),
      columnStyles: Object.fromEntries(larguras.map((w, i) => [i, { cellWidth: w, minCellHeight: altura, ...(i ? {} : { halign: 'center', fontStyle: 'bold', fontSize: 8.4 }) }])),
      headStyles: { ...TR_TABELA.headStyles, fontSize: 7 },
      didDrawCell: c => {
        const m = c.section === 'body' && MARCAS[c.column.index]
        if (!m || !p.perfil) return
        pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.8); pdf.setTextColor(27, 27, 27)
        const passo = 2.9, topo = c.cell.y + (c.cell.height - m[0].length * passo) / 2 + 2.2
        m.slice(0, 2).forEach((l, k) => l.forEach((x, i) => pdf.text(`(   ) ${x}`, c.cell.x + 0.9 + k * m[2], topo + i * passo)))
      },
    })
  }
  _trAcabamento(ctx, p.perfil)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`lista em branco ${d.titulo}`, 'pdf'))
}
