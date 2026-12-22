// ── Painel das UCs estaduais · PDF ──────────────────────────────────
// Dois documentos, os dois com o timbre institucional:
//  • puPdfPainel  — o painel inteiro (números, ranking, gráficos, CAR);
//  • puPdfUc      — a ficha de UMA UC (o detalhe da tela).
// Reaproveita os primitivos de js/agua-relatorio-pdf.js (_agpdf*: página,
// título, parágrafo, tabela, cabeçalho/rodapé em todas as páginas), como o
// relatório das plataformas (js/rh-relatorio-pdf.js) — nunca um 2º layout.
// Os gráficos são os MESMOS SVG da tela (js/painel-ucs.js), desenhados no
// PDF como vetor pelo svg2pdf; só as classes de cor viram cor de papel.
// Os números vêm de pucsMontar/pucsTotais/pucsCarPeriodo — nada recalculado.
//
// A página carrega este arquivo (e as dependências) só no clique.

let _pupdfLibs = null
function _pupdfCarregarLibs() {
  if (window.svg2pdf?.svg2pdf) return _agpdfCarregarLibs()
  if (_pupdfLibs) return _pupdfLibs
  _pupdfLibs = _agpdfCarregarLibs().then(() => new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = '../js/vendor/svg2pdf-2.9.0.umd.min.js'
    s.onload = res; s.onerror = () => { _pupdfLibs = null; rej(new Error('Falha ao carregar o svg2pdf.')) }
    document.head.appendChild(s)
  }))
  return _pupdfLibs
}

// SVG da tela → SVG de papel: classe de tema vira cor fixa (o PDF não tem
// tema), texto ganha a DM Sans do documento e peso explícito (o svg2pdf
// só troca de fonte quando o peso muda).
const PUPDF_FONTE = "DMSans, 'DM Sans', Arial, sans-serif"
function pupdfSvgPapel(html) {
  let s = (String(html).match(/<svg[\s\S]*<\/svg>/) || [''])[0]
  s = s.replace(/class="pucs-t pucs-t-forte"/g, 'fill="#111827"').replace(/class="pucs-t"/g, 'fill="#4B5563"')
    .replace(/class="pucs-g"/g, 'stroke="#E5E7EB" stroke-width="1"').replace(/class="pucs-eixo"/g, 'stroke="#9CA3AF" stroke-width="1"')
    .replace(/class="pucs-haste"/g, 'stroke="#C9D2CC" stroke-width="3"').replace(/class="pucs-vazio"/g, 'fill="#FFFFFF"')
    .replace(/class="pucs-faixa"/g, 'fill="#EEF5F0"').replace(/ data-gt-ponto/g, '')
    .replace(/font-weight="700"/g, 'font-weight="bold"')
  s = s.replace(/<text ([^>]*)>/g, (m, at) => `<text font-family="${PUPDF_FONTE}"${/font-weight=/.test(at) ? '' : ' font-weight="normal"'}${/font-size=/.test(at) ? '' : ' font-size="12"'} ${at}>`)
  return s
}

// Desenha o SVG de papel em (x, y) com a largura dada; devolve a altura usada (mm).
async function _pupdfDesenharSvg(ctx, html, largura) {
  const el = new DOMParser().parseFromString(pupdfSvgPapel(html), 'image/svg+xml').documentElement
  const vb = (el.getAttribute('viewBox') || '0 0 600 300').split(/\s+/).map(Number)
  const altura = largura * vb[3] / vb[2]
  _agpdfGarantirEspaco(ctx, altura + 2)
  el.setAttribute('width', largura); el.setAttribute('height', altura)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'
  host.appendChild(document.importNode(el, true))
  document.body.appendChild(host)
  ctx.pdf.setFont('DMSans', 'normal'); ctx.pdf.setTextColor(0, 0, 0)
  try { await window.svg2pdf.svg2pdf(host.firstChild, ctx.pdf, { x: AGPDF_M, y: ctx.y, width: largura, height: altura }) }
  finally { host.remove() }
  ctx.y += altura + 4
  return altura
}

// Linha de números (como os cartões do topo da tela).
function _pupdfKpis(ctx, itens) {
  const { pdf } = ctx
  const gap = 3, larg = (ctx.W - AGPDF_M * 2 - gap * (itens.length - 1)) / itens.length, alt = 24
  _agpdfGarantirEspaco(ctx, alt + 4)
  itens.forEach((k, i) => {
    const x = AGPDF_M + i * (larg + gap)
    pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.2); pdf.roundedRect(x, ctx.y, larg, alt, 1.5, 1.5)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.6); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(pdf.splitTextToSize(k.rot, larg - 4).slice(0, 2), x + 2, ctx.y + 4)
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(12.5); pdf.setTextColor(...AGPDF_COR.texto)
    pdf.text(String(k.val), x + 2, ctx.y + 13.5)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.4); pdf.setTextColor(...(k.cor || AGPDF_COR.muted))
    pdf.text(pdf.splitTextToSize(k.sub || '', larg - 4).slice(0, 2), x + 2, ctx.y + 18)
  })
  ctx.y += alt + 6
}

// Tabela curta nunca se parte: se não cabe no resto da página, começa na próxima.
// Total (foot) só uma vez, no fim.
function _pupdfTabelaJunta(ctx, opts) {
  const altura = 10 + (opts.body?.length || 0) * 7.2 + (opts.foot ? 7 : 0)
  if (altura < ctx.H - AGPDF_TOPO - AGPDF_RODAPE) _agpdfGarantirEspaco(ctx, altura)
  _agpdfTabela(ctx, { showFoot: 'lastPage', ...opts })
}

// Título + texto sempre juntos (título nunca fica sozinho no pé da página).
function _pupdfSecaoTexto(ctx, titulo, texto) {
  ctx.pdf.setFont('DMSans', 'normal'); ctx.pdf.setFontSize(8.6)
  const linhas = ctx.pdf.splitTextToSize(texto, ctx.W - AGPDF_M * 2).length
  _agpdfGarantirEspaco(ctx, 10 + linhas * 4.2 + 3)
  _agpdfTitulo(ctx, titulo)
  _agpdfParagrafo(ctx, texto, { muted: true })
}

const PUPDF_COR_DIR = { subindo: [180, 83, 9], caindo: [29, 95, 168], neutro: [107, 114, 128] }

async function _pupdfDocumento(cab, protocolo) {
  await _pupdfCarregarLibs()
  const pdf = _agpdfNovoDocumento()
  const ctx = _agpdfCtx(pdf, cab, protocolo)
  ctx.linhaModulo = 'Painel das UCs'
  const logos = {
    gov: cab.logoGoverno ? await _agpdfBuscarDataURL(cab.logoGoverno) : null,
    secr: cab.logoSecr ? await _agpdfBuscarDataURL(cab.logoSecr) : null,
  }
  return { pdf, ctx, logos }
}

function _pupdfTopo(ctx, sobretitulo, titulo) {
  const { pdf } = ctx
  ctx.y = 34
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(9); pdf.setTextColor(...AGPDF_COR.muted2)
  pdf.text(sobretitulo, AGPDF_M, ctx.y)
  ctx.y += 7
  pdf.setFontSize(15); pdf.setTextColor(...AGPDF_COR.texto)
  pdf.text(pdf.splitTextToSize(titulo, ctx.W - AGPDF_M * 2), AGPDF_M, ctx.y)
  ctx.y += 9
}

function _pupdfFontes(d, f, o = {}) {
  const prelim = (d.focos_anos || []).filter(a => a.origem !== 'serie_historica').map(a => a.ano)
  return `Desmatamento: PRODES/INPE por ano-PRODES (${f.ano} = ago/${f.ano - 1} a jul/${f.ano}), recortado pelo limite de cada UC; ano publicado sem polígono na UC = 0. ` +
    `Focos: FIRMS (VIIRS + MODIS), temporada de fogo 1º/jul a 4/nov, desde ${PUCS_FOCOS_DESDE}` +
    (prelim.length ? `; temporada ${prelim.join(', ')} preliminar (só o registro diário do satélite), fora da comparação e da tendência` : '') + '. ' +
    `Tendência: Mann-Kendall + inclinação de Sen; "subindo/caindo" só com p < 0,05.` +
    (o.semCar ? '' : ' CAR: SICAR, foto diária; um CAR que toca duas UCs conta nas duas.')
}

// ── Painel inteiro ────────────────────────────────────────────────
async function puPdfPainel(d, f, cab, protocolo) {
  const { pdf, ctx, logos } = await _pupdfDocumento(cab, protocolo)
  const linhas = pucsMontar(d, f)
  const ord = pucsOrdenar(linhas, f.ordem)
  const t = pucsTotais(linhas)
  const car = pucsCarPeriodo(d, f.de, f.ate)
  const vD = pucsVarTexto(t.desVar), vF = pucsVarTexto(t.focosVar)
  const ini = f.ano - PUCS_TEND_ANOS + 1
  const ordRot = (PUCS_ORDENS.find(o => o[0] === f.ordem) || [, ''])[1]
  const periodoTxt = f.de || f.ate ? `${f.de ? f.de.split('-').reverse().join('/') : 'início'} a ${f.ate ? f.ate.split('-').reverse().join('/') : 'hoje'}` : 'todo o período'

  _pupdfTopo(ctx, 'PAINEL DAS UCS ESTADUAIS', `Desmatamento, focos e CAR — ${f.ano} comparado com ${f.comparar}`)
  _agpdfParagrafo(ctx, `${linhas.length} UCs estaduais · índice ${f.indice === 'media5' ? `médio de ${f.ano - 4} a ${f.ano}` : `de ${f.ano}`} · ranking por ${ordRot.toLowerCase()} · CAR inscrito de ${periodoTxt}.`, { muted: true })
  _pupdfKpis(ctx, [
    { rot: `Desmatado nas UCs · PRODES ${f.ano}`, val: `${pucsNum(t.des)} ha`, sub: `${vD.txt} sobre ${f.comparar} (${pucsNum(t.desComp)} ha)`, cor: PUPDF_COR_DIR[vD.classe] },
    { rot: `Focos · temporada ${f.ano}`, val: pucsNum(t.focos), sub: t.focosParcial ? 'temporada preliminar' : `${vF.txt} sobre ${f.comparar} (${pucsNum(t.focosComp)})`, cor: t.focosParcial ? PUPDF_COR_DIR.subindo : PUPDF_COR_DIR[vF.classe] },
    { rot: 'UCs com desmatamento subindo', val: `${t.subindo.length} de ${linhas.length}`, sub: t.subindo.length ? t.subindo.map(l => l.curto).join(', ') : 'nenhuma confirmada', cor: t.subindo.length ? PUPDF_COR_DIR.subindo : null },
    { rot: 'CARs vigentes nas UCs', val: pucsNum(t.vigentes), sub: `${pucsNum(t.cancelados)} cancelados` },
    { rot: 'CAR novo · últimos 30 dias', val: pucsNum(t.novos30), sub: t.alta30 ? `${pucsNum(t.alta30)} com chance alta de redeclaração` : 'foto diária do SICAR', cor: t.alta30 ? PUPDF_COR_DIR.subindo : null },
  ])

  _agpdfTitulo(ctx, 'Ranking — onde o desmatamento pesa mais')
  _agpdfParagrafo(ctx, `Índice = hectares desmatados ${f.indice === 'media5' ? `por ano, em média de ${f.ano - 4} a ${f.ano},` : `em ${f.ano}`} para cada 1.000 ha da UC — compara UCs de tamanhos diferentes.`, { muted: true })
  _agpdfTabela(ctx, {
    showFoot: 'lastPage',
    head: [['#', 'Unidade de Conservação', 'Índice', `Desmat. ${f.ano} (ha)`, `${f.comparar} (ha)`, 'Variação', `Tendência ${ini}–${f.ano}`, `Focos ${f.ano}`, 'Focos/100 km²']],
    body: ord.map((l, i) => {
      const v = pucsVarTexto(l.desVar), tt = pucsTendenciaTexto(l.tend)
      return [i + 1, `${l.nome}\n${l.categoria || ''} · ${pucsNum(l.area_ha)} ha`, pucsNum(l.indice, 2), pucsNum(l.des), pucsNum(l.desComp),
        l.desComp === 0 && l.des > 0 ? 'novo' : v.txt, `${tt.rotulo}${tt.detalhe ? `\n${tt.detalhe}` : ''}`, `${pucsNum(l.focos)}${l.focosParcial ? '*' : ''}`, pucsNum(l.focosArea, 1)]
    }),
    foot: [['', `${linhas.length} UCs estaduais`, '—', pucsNum(t.des), pucsNum(t.desComp), vD.txt, '', pucsNum(t.focos), '—']],
    footStyles: { fillColor: AGPDF_COR.claro, textColor: AGPDF_COR.texto, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 7, halign: 'center' }, 1: { cellWidth: 52 }, 2: { halign: 'right', fontStyle: 'bold' }, 3: { halign: 'right' }, 4: { halign: 'right' },
      5: { halign: 'right' }, 6: { cellWidth: 32 }, 7: { halign: 'right' }, 8: { halign: 'right' } },
    didParseCell: h => {
      if (h.section !== 'body') return
      const l = ord[h.row.index]
      if (h.column.index === 5) h.cell.styles.textColor = PUPDF_COR_DIR[pucsVarTexto(l.desVar).classe]
      if (h.column.index === 6) h.cell.styles.textColor = PUPDF_COR_DIR[pucsTendenciaTexto(l.tend).classe]
    },
  })
  if (t.focosParcial) _agpdfParagrafo(ctx, '* temporada preliminar.', { muted: true })

  const larg = ctx.W - AGPDF_M * 2
  _agpdfNovaPagina(ctx)
  _agpdfTitulo(ctx, `Desmatamento: ${f.comparar} × ${f.ano}`)
  _agpdfParagrafo(ctx, `Cada linha vai do ano de comparação (círculo vazio) ao ano analisado (cheio). Para a direita = mais desmatamento. Hectares.`, { muted: true })
  await _pupdfDesenharSvg(ctx, pucsHalteresSVG(ord, { a: l => l.desComp, b: l => l.des, cor: PUCS_COR.desmatamento, un: 'ha', anoA: f.comparar, anoB: f.ano, rotulo: 'Desmatamento' }), larg)
  _agpdfTitulo(ctx, `Focos de queimada: ${f.comparar} × ${f.ano}`)
  _agpdfParagrafo(ctx, `Focos na temporada. Fogo e desmatamento nunca são somados: períodos e unidades diferentes.${t.focosParcial ? ` A temporada ${f.ano} é preliminar (pontos claros).` : ''}`, { muted: true })
  await _pupdfDesenharSvg(ctx, pucsHalteresSVG(ord, { a: l => l.focosComp, b: l => l.focos, cor: PUCS_COR.queimada, un: 'focos', anoA: f.comparar, anoB: f.ano, parcial: l => l.focosParcial, rotulo: 'Focos' }), larg)

  _agpdfNovaPagina(ctx)
  _agpdfTitulo(ctx, `Tendência do desmatamento ${ini}–${f.ano}`)
  _agpdfParagrafo(ctx, 'Hectares a mais (ou a menos) por ano (inclinação de Sen). Barra cheia = tendência confirmada (Mann-Kendall, p < 0,05); tracejada = não dá para afirmar. Laranja sobe, azul desce.', { muted: true })
  await _pupdfDesenharSvg(ctx, pucsTendenciaSVG(linhas), larg)

  _agpdfTitulo(ctx, 'CAR nas UCs: inscrições por período')
  const fimMes = (f.ate || new Date().toISOString()).slice(0, 7)
  const picoTxt = car.pico && car.pico.n > 0 ? ` O mês com mais inscrições foi ${pucsMesRotulo(car.pico.mes)} (${pucsNum(car.pico.n)}).` : ''
  _agpdfParagrafo(ctx, `${pucsNum(car.total)} inscrição(ões) de ${periodoTxt} nas ${linhas.length} UCs, pela data de inscrição no SICAR (período destacado no gráfico).${picoTxt}`, { muted: true })
  await _pupdfDesenharSvg(ctx, pucsCarMesesSVG(pucsMesesAte(fimMes, 24), car.porMes, car.mDe, car.mAte), larg)

  _agpdfGarantirEspaco(ctx, 10 + 10 + ord.length * 7.2 + 7)
  _agpdfTitulo(ctx, 'CAR por UC')
  _pupdfTabelaJunta(ctx, {
    head: [['Unidade de Conservação', 'Vigentes', 'Cancelados', 'Inscritos no período', 'Novos (30 dias)', 'Chance alta (30 dias)', 'Possível redeclaração']],
    body: ord.map(l => [l.nome, pucsNum(l.car.vigentes), pucsNum(l.car.cancelados), pucsNum(car.porUc.get(l.id) || 0), pucsNum(l.car.novos30), pucsNum(l.car.alta30), pucsNum(l.car.redecl)]),
    foot: [['Total', pucsNum(t.vigentes), pucsNum(t.cancelados), pucsNum(car.total), pucsNum(t.novos30), pucsNum(t.alta30), pucsNum(t.redecl)]],
    footStyles: { fillColor: AGPDF_COR.claro, textColor: AGPDF_COR.texto, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 62 }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  })
  _pupdfSecaoTexto(ctx, 'Fontes e método', _pupdfFontes(d, f))

  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  return pdf
}

// ── Ficha de uma UC ───────────────────────────────────────────────
async function puPdfUc(d, f, ucId, cab, protocolo) {
  const { pdf, ctx, logos } = await _pupdfDocumento(cab, protocolo)
  const linhas = pucsMontar(d, f)
  const ordem = pucsOrdenar(linhas, 'indice')
  const l = linhas.find(x => x.id === ucId)
  const pos = ordem.findIndex(x => x.id === ucId) + 1
  const vD = pucsVarTexto(l.desVar), vF = pucsVarTexto(l.focosVar), tt = pucsTendenciaTexto(l.tend)
  const car = pucsCarPeriodo(d, f.de, f.ate)
  const ini = f.ano - PUCS_TEND_ANOS + 1
  const larg = ctx.W - AGPDF_M * 2
  const serieDes = l.serie.filter(p => p.ano <= f.ano)

  _pupdfTopo(ctx, 'FICHA DA UC — PAINEL DAS UCS ESTADUAIS', l.nome)
  _agpdfParagrafo(ctx, `${l.categoria || ''} · ${pucsNum(l.area_ha)} ha · ${pos}ª de ${linhas.length} UCs estaduais no índice de desmatamento ${f.ano}.`, { muted: true })
  _pupdfKpis(ctx, [
    { rot: `Índice ${f.ano}`, val: pucsNum(l.indiceAno, 2), sub: `ha por 1.000 ha · média 5 anos: ${pucsNum(l.indiceMedia5, 2)}` },
    { rot: `Desmatado ${f.ano}`, val: `${pucsNum(l.des)} ha`, sub: `${l.desComp === 0 && l.des > 0 ? 'novo' : vD.txt} sobre ${f.comparar} (${pucsNum(l.desComp)} ha)`, cor: PUPDF_COR_DIR[vD.classe] },
    { rot: `Tendência ${ini}–${f.ano}`, val: tt.detalhe ? tt.detalhe.replace(' (não confirmada)', '') : '—', sub: `${tt.rotulo}${l.tend && !l.tend.insuficiente ? ` (p = ${pucsNum(l.tend.p, 3)})` : ''}`, cor: PUPDF_COR_DIR[tt.classe] },
    { rot: `Focos ${f.ano}`, val: pucsNum(l.focos), sub: l.focosParcial ? 'temporada preliminar' : `${vF.txt} sobre ${f.comparar} (${pucsNum(l.focosComp)})`, cor: PUPDF_COR_DIR[l.focosParcial ? 'subindo' : vF.classe] },
    { rot: 'CAR na UC', val: `${pucsNum(l.car.vigentes)} vigentes`, sub: `${pucsNum(l.car.cancelados)} cancelados · ${pucsNum(car.porUc.get(l.id) || 0)} inscritos no período` },
  ])

  _agpdfTitulo(ctx, `Desmatamento por ano — PRODES ${serieDes[0]?.ano || ''} a ${f.ano}`)
  _agpdfParagrafo(ctx, `Hectares desmatados dentro da UC em cada ano-PRODES (ago a jul).${l.tend && !l.tend.insuficiente && l.tend.direcao !== 'estavel' ? ' A linha tracejada é a tendência confirmada.' : ''}`, { muted: true })
  await _pupdfDesenharSvg(ctx, pucsBarrasSVG(serieDes, { cor: PUCS_COR.desmatamento, un: 'ha', rotulo: 'Desmatamento', destaque: [f.comparar, f.ano], tend: l.tend, W: 720, H: 166 }), larg)

  _agpdfTitulo(ctx, 'Focos de queimada por temporada')
  _agpdfParagrafo(ctx, `Temporada 1º/jul a 4/nov, desde ${PUCS_FOCOS_DESDE}.${l.serieFocos.some(p => p.parcial) ? ' * preliminar.' : ''}`, { muted: true })
  await _pupdfDesenharSvg(ctx, pucsBarrasSVG(l.serieFocos, { cor: PUCS_COR.queimada, un: 'focos', rotulo: 'Focos', destaque: [f.comparar, f.ano], W: 720, H: 146 }), larg)

  _agpdfGarantirEspaco(ctx, 10 + 10 + 5 * 7.2)
  _agpdfTitulo(ctx, 'Ano a ano')
  const fMap = new Map(l.serieFocos.map(p => [p.ano, p]))
  _pupdfTabelaJunta(ctx, {
    head: [['Ano', 'Desmat. (ha)', 'Variação', 'Índice (ha/1.000 ha)', 'Focos', 'Variação']],
    body: serieDes.slice(-5).map(p => {
      const ant = serieDes.find(x => x.ano === p.ano - 1)
      const v1 = pucsVarTexto(ant && ant.valor ? (p.valor - ant.valor) / ant.valor * 100 : null)
      const fo = fMap.get(p.ano), foA = fMap.get(p.ano - 1)
      const v2 = pucsVarTexto(fo && foA && !fo.parcial && !foA.parcial && foA.valor ? (fo.valor - foA.valor) / foA.valor * 100 : null)
      return [p.ano, pucsNum(p.valor), v1.txt, l.area_ha ? pucsNum(p.valor / l.area_ha * 1000, 2) : '—', fo ? pucsNum(fo.valor) + (fo.parcial ? '*' : '') : '—', v2.txt]
    }),
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  })
  _pupdfSecaoTexto(ctx, 'Fontes e método', _pupdfFontes(d, f, { semCar: true }))

  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  return pdf
}

if (typeof module !== 'undefined') module.exports = { pupdfSvgPapel, puPdfPainel, puPdfUc }
