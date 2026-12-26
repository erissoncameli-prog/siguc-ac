// ── SIGUC-AC · Qualidade da Água — Relatório PDF por bacia (Fase 5) ─
// Documento de registro/fiscalização: tabela de coletas por ponto e
// campanha, com IQA e conformidade CONAMA lado a lado (nunca um
// escondendo o outro — regra do módulo, já em pages/agua-mapa.html).
// Também tem aguaRelMontarPdfColeta() — ficha de UMA coleta, usada
// pelo app de campo (pages/agua-app.html) para exportar/compartilhar
// ao tocar num card do Histórico. Mesmos primitivos de desenho.
// Desenhado direto com jsPDF (texto/tabelas), no MESMO motor e padrão
// visual do relatório do Biomonitor (js/biomonitor-relatorio-ninho.js):
// cabeçalho/rodapé com timbre oficial, paginação que nunca corta um
// bloco no meio. Nunca reimplementado — o padrão é copiado aqui porque
// os dois módulos têm domínios de dado diferentes (não dá pra chamar
// as funções de lá, que são específicas de ninho), mas o MESMO
// desenho visual (cores, margens, tipografia) é mantido.
//
// A fonte DM Sans embutida (BIOPDF_FONT_REGULAR_B64/BOLD_B64) é
// reaproveitada de js/biomonitor-pdf-fonts.js sem cópia — é só um
// recurso de fonte (150 KB de base64), não lógica de domínio do
// Biomonitor; a página que usa este arquivo inclui aquele <script>
// como dependência, igual a como o mapa reaproveita js/mapa-recorte.js.
//
// Depende de: formatData() (js/config.js); getCabecalhoRelatorio(),
// gerarProtocolo() (js/config-sistema.js); BIOPDF_FONT_REGULAR_B64/
// BIOPDF_FONT_BOLD_B64 (js/biomonitor-pdf-fonts.js); aguaRelLabelCampanha(),
// AGUA_REL_PARAM_LABEL, aguaRelFiltrosTxt(), aguaRelDistribuicaoFaixas(),
// aguaRelViolacoesRanking(), aguaRelIqaPorPonto(), aguaRelPorCampanha()
// (js/agua-relatorio-dados.js); AGUA_IQA_FAIXA_COR/ORDEM
// (js/agua-iqa-visual.js — só a paleta, com fallback local);
// relatorioPdfDesenharCabecalho() (js/relatorio-cabecalho-pdf.js — timbre
// institucional, fonte única, compartilhada com o Biomonitor);
// jsPDF + jspdf-autotable (js/vendor/jspdf-2.5.2.umd.min.js,
// js/vendor/jspdf-autotable-3.8.4.min.js).

// A paleta de faixa vem de js/agua-iqa-visual.js (AGUA_IQA_FAIXA_COR),
// convertida de hex para RGB — o PDF NÃO tem cópia própria.
// Antes tinha, e havia DIVERGIDO: 'Boa' era lima (#84CC16) enquanto o
// mapa/app/painel usavam verde (#059669), e 'Péssima' continuou no
// vermelho antigo depois da correção de daltonismo. Um relatório
// impresso com cor diferente da tela é o pior lugar para essa
// divergência aparecer. O fallback abaixo só existe para o caso de
// alguma página futura carregar este arquivo sem o de visual.
const AGPDF_IQA_COR_FALLBACK = {
  'Ótima': [29, 78, 216], 'Boa': [5, 150, 105], 'Regular': [202, 138, 4],
  'Ruim': [194, 65, 12], 'Péssima': [134, 25, 143],
}
const AGPDF_SEM_IQA_COR = [156, 163, 175]

function _agpdfHexRGB(hex) {
  const n = parseInt(String(hex).slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function _agpdfCorFaixa(faixa) {
  const paleta = typeof AGUA_IQA_FAIXA_COR !== 'undefined' ? AGUA_IQA_FAIXA_COR : null
  if (paleta && paleta[faixa]) return _agpdfHexRGB(paleta[faixa])
  return AGPDF_IQA_COR_FALLBACK[faixa] || AGPDF_SEM_IQA_COR
}
function _agpdfOrdemFaixas() {
  return typeof AGUA_IQA_FAIXA_ORDEM !== 'undefined'
    ? AGUA_IQA_FAIXA_ORDEM : ['Ótima', 'Boa', 'Regular', 'Ruim', 'Péssima']
}

// Mesmo rótulo estático de pages/agua-mapa.html/agua-pontos.html
// (CLASSE_LABEL) — duplicado aqui pela mesma razão de AGUA_REL_PARAM_LABEL
// em js/agua-relatorio-dados.js: não é cálculo, não entra na regra de
// centralização.
const AGPDF_CLASSE_LABEL = { especial: 'Especial', classe_1: 'Classe 1', classe_2: 'Classe 2', classe_3: 'Classe 3', classe_4: 'Classe 4' }

const AGPDF_M = 15
const AGPDF_TOPO = 26
const AGPDF_RODAPE = 14
const AGPDF_COR = {
  texto: [17, 24, 39], muted: [107, 114, 128], muted2: [156, 163, 175],
  floresta: [10, 26, 15], borda: [229, 231, 235], claro: [249, 250, 251],
}

// ── Biblioteca sob demanda ────────────────────────────────────────
// Vendorizada (js/vendor/, mesmo padrão de turf-6.5.0.min.js/
// proj4-2.11.0.min.js) em vez do CDN que o Biomonitor usa: mesma
// versão (jsPDF 2.5.2 + autotable 3.8.4), só o transporte muda.
let _agpdfLibsPromise = null
function _agpdfCarregarLibs() {
  if (window.jspdf?.jsPDF && window.jspdf.jsPDF.API.autoTable) return Promise.resolve()
  if (_agpdfLibsPromise) return _agpdfLibsPromise
  const carregarScript = src => new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar ' + src + '.'))
    document.head.appendChild(s)
  })
  _agpdfLibsPromise = carregarScript('../js/vendor/jspdf-2.5.2.umd.min.js')
    .then(() => carregarScript('../js/vendor/jspdf-autotable-3.8.4.min.js'))
  return _agpdfLibsPromise
}

function _agpdfNovoDocumento() {
  const { jsPDF } = window.jspdf
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  pdf.addFileToVFS('DMSans-Regular.ttf', BIOPDF_FONT_REGULAR_B64)
  pdf.addFont('DMSans-Regular.ttf', 'DMSans', 'normal')
  pdf.addFileToVFS('DMSans-Bold.ttf', BIOPDF_FONT_BOLD_B64)
  pdf.addFont('DMSans-Bold.ttf', 'DMSans', 'bold')
  pdf.setFont('DMSans', 'normal')
  return pdf
}

function _agpdfCtx(pdf, cab, protocolo) {
  return { pdf, cab, protocolo, W: pdf.internal.pageSize.getWidth(), H: pdf.internal.pageSize.getHeight(), y: AGPDF_TOPO }
}

function _agpdfNovaPagina(ctx) { ctx.pdf.addPage(); ctx.y = AGPDF_TOPO }
function _agpdfGarantirEspaco(ctx, altura) {
  if (ctx.y + altura > ctx.H - AGPDF_RODAPE) _agpdfNovaPagina(ctx)
}

function _agpdfTitulo(ctx, texto) {
  _agpdfGarantirEspaco(ctx, 10)
  const { pdf } = ctx
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(...AGPDF_COR.floresta)
  pdf.text(texto.toUpperCase(), AGPDF_M, ctx.y)
  pdf.setDrawColor(...AGPDF_COR.floresta); pdf.setLineWidth(0.5)
  pdf.line(AGPDF_M, ctx.y + 1.8, ctx.W - AGPDF_M, ctx.y + 1.8)
  ctx.y += 7
}

function _agpdfParagrafo(ctx, texto, opts = {}) {
  const { pdf } = ctx
  pdf.setFont('DMSans', opts.bold ? 'bold' : 'normal'); pdf.setFontSize(8.6)
  pdf.setTextColor(...(opts.muted ? AGPDF_COR.muted2 : AGPDF_COR.texto))
  const linhas = pdf.splitTextToSize(texto, ctx.W - AGPDF_M * 2)
  const altura = linhas.length * 4.2
  _agpdfGarantirEspaco(ctx, altura + 2)
  pdf.text(linhas, AGPDF_M, ctx.y)
  ctx.y += altura + 3
}

function _agpdfTabela(ctx, opts) {
  const { pdf } = ctx
  pdf.autoTable({
    startY: ctx.y,
    margin: { left: AGPDF_M, right: AGPDF_M, top: AGPDF_TOPO, bottom: AGPDF_RODAPE },
    styles: { font: 'DMSans', fontSize: 8, textColor: AGPDF_COR.texto, cellPadding: 1.6, lineColor: AGPDF_COR.borda, lineWidth: 0.1, overflow: 'linebreak' },
    headStyles: { fillColor: AGPDF_COR.floresta, textColor: 255, fontStyle: 'bold', fontSize: 7.2 },
    alternateRowStyles: { fillColor: AGPDF_COR.claro },
    ...opts,
  })
  ctx.y = pdf.lastAutoTable.finalY + 6
}

// ── Cabeçalho/rodapé — passada final sobre todas as páginas já
// existentes (só assim dá pra saber o total de páginas) ────────────
// `linhaModulo` é o sufixo pequeno da 3ª linha do timbre. Parametrizado
// (com o padrão de sempre) quando js/rh-relatorio-pdf.js passou a
// reaproveitar estes primitivos para o relatório das plataformas
// hidrometeorológicas — sem isso, o PDF do DERHQA sairia rotulado
// "Qualidade da Água".
function _agpdfDesenharCabecalhoPagina(pdf, cab, protocolo, logos, linhaModulo) {
  relatorioPdfDesenharCabecalho(pdf, {
    margem: AGPDF_M,
    corFloresta: AGPDF_COR.floresta, corMuted: AGPDF_COR.muted, corMuted2: AGPDF_COR.muted2,
    cab, protocolo, logos,
    nomePlataforma: 'SIGUC-AC',
    linhaModulo: linhaModulo || 'Qualidade da Água',
  })
}

function _agpdfDesenharRodapePagina(pdf, cab, protocolo, numeroPagina, totalPaginas) {
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight()
  const y = H - 8
  pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.2)
  pdf.line(AGPDF_M, y - 3, W - AGPDF_M, y - 3)
  pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7); pdf.setTextColor(...AGPDF_COR.muted2)
  pdf.text(`${cab.secretaria} · ${cab.siglaDiret}`, AGPDF_M, y)
  pdf.text(`Pág. ${numeroPagina}/${totalPaginas} · Prot. ${protocolo}`, W - AGPDF_M, y, { align: 'right' })
}

function _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos) {
  const { pdf } = ctx
  const total = pdf.internal.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i)
    _agpdfDesenharCabecalhoPagina(pdf, ctx.cab, ctx.protocolo, logos, ctx.linhaModulo)
    _agpdfDesenharRodapePagina(pdf, ctx.cab, ctx.protocolo, i, total)
  }
}

async function _agpdfBuscarDataURL(url) {
  if (!url) return null
  try {
    const alvo = (typeof fotoUrlAssinada === 'function' ? await fotoUrlAssinada(url) : null) || url
    const r = await fetch(alvo)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(fr.result); fr.onerror = rej
      fr.readAsDataURL(blob)
    })
  } catch (e) { return null }
}

// ── Gráficos do painel, portados para o PDF ───────────────────────
// Mesmas leituras de pages/agua-relatorios.html, desenhadas com os
// primitivos do jsPDF (o projeto não tem lib de gráfico; converter o
// SVG da tela em imagem exigiria canvas/rasterização e sairia serrilhado
// no impresso). Os DADOS vêm das MESMAS funções de
// js/agua-relatorio-dados.js que alimentam a tela — nenhuma agregação
// nova aqui, e nada de IQA/CONAMA recalculado.
//
// Como na tela: a média de um ponto/campanha NUNCA é classificada numa
// faixa (isso é papel de agua_iqa_faixa() no banco), então as barras de
// magnitude usam um tom só; a paleta de faixa aparece apenas onde a
// faixa vem pronta do banco, na distribuição.

function _agpdfRotuloBloco(ctx, texto, x, largura) {
  const { pdf } = ctx
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(7.6); pdf.setTextColor(...AGPDF_COR.floresta)
  pdf.text(texto.toUpperCase(), x, ctx.y)
  pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.3)
  pdf.line(x, ctx.y + 1.6, x + largura, ctx.y + 1.6)
}

// Barra segmentada da distribuição por faixa + legenda com o número ao
// lado de cada cor (a cor nunca carrega o dado sozinha).
function _agpdfBarraFaixas(ctx, dist, x, y, largura) {
  const { pdf } = ctx
  const itens = _agpdfOrdemFaixas()
    .map(f => ({ label: f, n: dist.contagem[f] || 0, cor: _agpdfCorFaixa(f) }))
    .concat(dist.semIQA ? [{ label: 'Sem índice', n: dist.semIQA, cor: AGPDF_SEM_IQA_COR }] : [])
    .filter(i => i.n > 0)
  const total = itens.reduce((s, i) => s + i.n, 0)
  if (!total) {
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.muted2)
    pdf.text('Nenhuma coleta com índice calculado no período.', x, y + 4)
    return 10
  }
  const alturaBarra = 4.4
  const gap = 0.7
  const util = largura - gap * (itens.length - 1)
  let cx = x
  itens.forEach(i => {
    const w = (i.n / total) * util
    pdf.setFillColor(...i.cor)
    pdf.roundedRect(cx, y, Math.max(w, 1.2), alturaBarra, 1, 1, 'F')
    cx += w + gap
  })
  // Legenda em até 3 colunas, quadradinho + rótulo + contagem
  const porCol = Math.ceil(itens.length / 3)
  const colW = largura / 3
  let yLeg = y + alturaBarra + 5
  itens.forEach((i, idx) => {
    const col = Math.floor(idx / porCol), lin = idx % porCol
    const lx = x + col * colW, ly = yLeg + lin * 4.4
    pdf.setFillColor(...i.cor); pdf.roundedRect(lx, ly - 2.2, 2.4, 2.4, 0.5, 0.5, 'F')
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7.4); pdf.setTextColor(...AGPDF_COR.texto)
    pdf.text(`${i.label}  ${i.n}`, lx + 3.6, ly)
  })
  return alturaBarra + 5 + porCol * 4.4
}

// Medidor semicircular segmentado (conformidade CONAMA) — mesma leitura
// do card da tela, inclusive o terceiro estado ("sem limites") ficando
// FORA do percentual e dito por extenso embaixo.
function _agpdfGauge(ctx, pct, cxm, y, largura) {
  const { pdf } = ctx
  const r = Math.min(largura / 2 - 2, 21)
  const cy = y + r
  const N = 26
  const temValor = pct != null && isFinite(pct)
  const acesos = temValor ? Math.round((Math.max(0, Math.min(100, pct)) / 100) * N) : 0
  pdf.setLineCap('round'); pdf.setLineWidth(1.7)
  for (let i = 0; i < N; i++) {
    const ang = Math.PI + Math.PI * ((i + 0.5) / N)
    const cos = Math.cos(ang), sin = Math.sin(ang)
    if (i < acesos) {
      const t = N === 1 ? 1 : i / (N - 1)
      pdf.setDrawColor(Math.round(127 - 96 * t), Math.round(212 - 134 * t), Math.round(168 - 124 * t))
    } else {
      pdf.setDrawColor(...AGPDF_COR.borda)
    }
    pdf.line(cxm + (r - 5) * cos, cy + (r - 5) * sin, cxm + r * cos, cy + r * sin)
  }
  pdf.setLineCap('butt'); pdf.setLineWidth(0.2)
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(17); pdf.setTextColor(...AGPDF_COR.floresta)
  pdf.text(temValor ? Math.round(pct) + '%' : '—', cxm, cy - 1, { align: 'center' })
  return r + 3
}

// Ranking de parâmetros que mais violaram (o card de lista da tela).
function _agpdfRanking(ctx, itens, x, y, largura) {
  const { pdf } = ctx
  if (!itens.length) {
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.muted2)
    const l = pdf.splitTextToSize('Nenhuma violação de limite CONAMA no período — ou nenhum ponto com limites cadastrados para a classe.', largura)
    pdf.text(l, x, y + 4)
    return l.length * 4.2 + 4
  }
  const alt = 7
  itens.forEach((v, i) => {
    const ly = y + i * alt
    pdf.setFillColor(...AGPDF_COR.claro); pdf.roundedRect(x, ly, largura, alt - 1.4, 1.2, 1.2, 'F')
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(7); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(String(i + 1), x + 2.6, ly + 3.9, { align: 'center' })
    pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.texto)
    pdf.text(v.label, x + 6, ly + 3.9)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7.4); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(`${v.n} de ${v.de} medidas (${((v.n / v.de) * 100).toFixed(0)}%)`, x + largura - 2, ly + 3.9, { align: 'right' })
  })
  return itens.length * alt
}

// Barras verticais do IQA médio por ponto, com o valor rotulado acima
// e a maior destacada — magnitude, então um tom só (ver comentário do
// bloco). Ponto sem índice entra como barra vazia com "—".
function _agpdfBarrasPontos(ctx, itens, x, y, largura, altura) {
  const { pdf } = ctx
  if (!itens.length) return 0
  const n = itens.length
  const passo = largura / n
  const bw = Math.min(passo * 0.62, 14)
  const plotH = altura - 12
  const maior = Math.max(...itens.map(i => (i.valor == null ? 0 : i.valor)))
  itens.forEach((it, i) => {
    const bx = x + i * passo + (passo - bw) / 2
    const tem = it.valor != null && isFinite(it.valor)
    const h = tem ? Math.max(1.5, (Math.max(0, Math.min(100, it.valor)) / 100) * plotH) : 1.5
    const by = y + 8 + (plotH - h)
    if (tem && it.valor === maior) pdf.setFillColor(45, 106, 79)
    else if (tem) pdf.setFillColor(205, 233, 218)
    else pdf.setFillColor(243, 244, 246)
    pdf.roundedRect(bx, by, bw, h, 1.6, 1.6, 'F')
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(7); pdf.setTextColor(...AGPDF_COR.texto)
    pdf.text(tem ? aguaIqaTexto(it.valor) : '—', bx + bw / 2, by - 1.6, { align: 'center' })
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.4); pdf.setTextColor(...AGPDF_COR.muted)
    const nome = pdf.splitTextToSize(it.label, passo - 1)[0]
    pdf.text(nome, bx + bw / 2, y + altura - 1, { align: 'center' })
  })
  return altura
}

// Evolução do IQA MÉDIO DA BACIA por campanha. Na tela o gráfico é de
// um ponto escolhido por chip; num documento não há chip, e imprimir um
// gráfico por ponto encheria o relatório — a média por campanha é a
// leitura equivalente para o período inteiro. Campanha sem coleta vira
// GAP (linha quebrada), nunca interpolada: lacuna de monitoramento é
// informação, mesma regra do ponto vazado no mapa.
function _agpdfLinhaCampanhas(ctx, serie, x, y, largura, altura) {
  const { pdf } = ctx
  const plotH = altura - 6
  const px = i => serie.length === 1 ? x + largura / 2 : x + (largura * i) / (serie.length - 1)
  const py = v => y + plotH * (1 - Math.max(0, Math.min(100, v)) / 100)

  pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.2)
  ;[0, 25, 50, 75, 100].forEach(v => {
    pdf.line(x, py(v), x + largura, py(v))
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6); pdf.setTextColor(...AGPDF_COR.muted2)
    pdf.text(String(v), x - 1.5, py(v) + 1, { align: 'right' })
  })

  pdf.setDrawColor(148, 163, 184); pdf.setLineWidth(0.5)
  for (let i = 1; i < serie.length; i++) {
    if (serie[i - 1].iqaMedio == null || serie[i].iqaMedio == null) continue
    pdf.line(px(i - 1), py(serie[i - 1].iqaMedio), px(i), py(serie[i].iqaMedio))
  }
  serie.forEach((s, i) => {
    if (s.iqaMedio == null) {
      pdf.setDrawColor(...AGPDF_SEM_IQA_COR); pdf.setLineWidth(0.3)
      pdf.circle(px(i), py(50), 1.1, 'S')
    } else {
      pdf.setFillColor(45, 106, 79)
      pdf.circle(px(i), py(s.iqaMedio), 1.3, 'F')
    }
    // Rótulo a cada tantas campanhas, sempre com a última: 35 nomes não cabem lado a lado.
    const passo = Math.max(1, Math.ceil(serie.length * 13 / largura)), fim = serie.length - 1
    if (i !== fim && (i % passo !== 0 || fim - i < passo)) return
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.2); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(s.labelCurto, px(i) + (i && i === fim ? 1.3 : 0), y + altura, { align: i && i === fim ? 'right' : 'center' })
  })
  return altura
}

// ── Seções ────────────────────────────────────────────────────────
// Primeira página = o mesmo painel da tela (pages/agua-relatorios.html),
// na mesma ordem de leitura: identificação, KPIs, distribuição por
// faixa, conformidade CONAMA + ranking de violações, IQA por ponto e
// evolução por campanha. Quem abre o PDF vê o que viu na tela; as
// páginas seguintes é que trazem o detalhamento ponto a ponto.
function _agpdfCapa(ctx, relatorio, labelBacia, periodoTxt) {
  const { pdf } = ctx
  const L = ctx.W - AGPDF_M * 2
  ctx.y = 40
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(...AGPDF_COR.muted2)
  pdf.text('RELATÓRIO DE QUALIDADE DA ÁGUA — POR BACIA HIDROGRÁFICA', ctx.W / 2, ctx.y, { align: 'center' })
  ctx.y += 10
  pdf.setFontSize(20); pdf.setTextColor(...AGPDF_COR.floresta)
  const linhasNome = pdf.splitTextToSize(['Sem bacia definida', 'Acre todo'].includes(labelBacia) ? labelBacia : `Bacia do ${labelBacia}`, L - 20)
  pdf.text(linhasNome, ctx.W / 2, ctx.y, { align: 'center' })
  ctx.y += linhasNome.length * 8 + 3
  pdf.setFont('DMSans', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor(...AGPDF_COR.muted)
  pdf.text(periodoTxt, ctx.W / 2, ctx.y, { align: 'center' })
  ctx.y += 5.5

  // Filtros de busca ativos (rio/status/faixa IQA/CONAMA) além de bacia
  // e campanha — mostrados logo na capa, pra ninguém confundir este
  // documento com "a bacia inteira" quando ele foi recortado.
  const filtrosTxt = aguaRelFiltrosTxt(relatorio.filtros)
  if (filtrosTxt) {
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(8); pdf.setTextColor(...AGPDF_COR.floresta)
    pdf.text(`Filtros aplicados: ${filtrosTxt}`, ctx.W / 2, ctx.y, { align: 'center' })
    ctx.y += 5
  }
  ctx.y += 7

  // ── Faixa de KPIs (os mesmos cartões do topo do painel) ─────────
  const r = relatorio.resumo
  const kpis = [
    ['Pontos', String(r.nPontos)],
    ['Coletas', String(r.totalColetas)],
    ['Campanhas', String(relatorio.campanhas.length)],
    ['IQA médio', aguaIqaTexto(r.iqaMedio)],
    ['Conforme CONAMA', r.pctConforme != null ? r.pctConforme.toFixed(0) + '%' : '—'],
    ['Em conferência', String(r.quarentena)],
  ]
  const colW = L / kpis.length
  kpis.forEach(([lbl, val], i) => {
    const x = AGPDF_M + i * colW
    pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.3)
    pdf.line(x, ctx.y, x + colW - 4, ctx.y)
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(13); pdf.setTextColor(...AGPDF_COR.floresta)
    pdf.text(val, x, ctx.y + 6)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.8); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(pdf.splitTextToSize(lbl, colW - 3), x, ctx.y + 10.2)
  })
  ctx.y += 20

  // ── Distribuição por faixa do IQA ───────────────────────────────
  const dist = aguaRelDistribuicaoFaixas(relatorio.coletas)
  _agpdfRotuloBloco(ctx, 'Distribuição por faixa do IQA', AGPDF_M, L)
  ctx.y += 6
  ctx.y += _agpdfBarraFaixas(ctx, dist, AGPDF_M, ctx.y, L) + 8

  // ── Conformidade CONAMA (medidor) + ranking de violações ────────
  const colEsq = 58, gapCol = 8
  const colDir = L - colEsq - gapCol
  const xDir = AGPDF_M + colEsq + gapCol
  _agpdfRotuloBloco(ctx, 'Conformidade CONAMA', AGPDF_M, colEsq)
  _agpdfRotuloBloco(ctx, 'Parâmetros que mais violaram', xDir, colDir)
  ctx.y += 6
  const yBloco = ctx.y
  const hGauge = _agpdfGauge(ctx, r.pctConforme, AGPDF_M + colEsq / 2, yBloco, colEsq)
  pdf.setFont('DMSans', 'normal'); pdf.setFontSize(6.8); pdf.setTextColor(...AGPDF_COR.muted)
  const linhasConama = [`${r.conforme} conforme · ${r.violacao} com violação`,
    r.parcial > 0 ? `${r.parcial} com avaliação parcial, fora do percentual` : '',
    r.semLimites > 0 ? `${r.semLimites} sem limites cadastrados` : ''].filter(Boolean)
  linhasConama.forEach((t, i) => pdf.text(t, AGPDF_M + colEsq / 2, yBloco + hGauge + 1 + i * 3.6, { align: 'center' }))
  const hRank = _agpdfRanking(ctx, aguaRelViolacoesRanking(r, 5), xDir, yBloco, colDir)
  ctx.y = yBloco + Math.max(hGauge + 2.4 + linhasConama.length * 3.6, hRank) + 8

  // ── IQA médio por ponto ─────────────────────────────────────────
  const porPonto = aguaRelIqaPorPonto(relatorio).slice(0, 10)
  _agpdfRotuloBloco(ctx, `IQA médio por ponto de coleta${porPonto.length < relatorio.pontos.length ? ` (10 de ${relatorio.pontos.length})` : ''}`, AGPDF_M, L)
  ctx.y += 8
  ctx.y += _agpdfBarrasPontos(ctx, porPonto.map(p => ({ label: p.nome, valor: p.iqaMedio })), AGPDF_M, ctx.y, L, 30) + 8

  // ── Evolução do IQA médio por campanha ──────────────────────────
  const porCampanha = aguaRelPorCampanha(relatorio)
  _agpdfRotuloBloco(ctx, 'Evolução do IQA médio da bacia por campanha', AGPDF_M, L)
  ctx.y += 8
  ctx.y += _agpdfLinhaCampanhas(ctx, porCampanha, AGPDF_M + 6, ctx.y, L - 6, 30) + 6

  // A relação de parâmetros violados saiu daqui: virou o ranking acima.
  // Só a ressalva da quarentena continua em texto — é uma advertência
  // sobre a confiabilidade do dado, não uma leitura do painel.
  if (r.quarentena > 0) {
    _agpdfParagrafo(ctx, `${r.quarentena} coleta(s) deste período está(ão) em quarentena — dado pendente de conferência humana (ver Qualidade da Água › Conferência). Aparecem marcadas nas tabelas a seguir e contam nos gráficos acima; o IQA e a conformidade CONAMA delas são preliminares.`, { muted: true })
  }
}

function _agpdfSecaoPonto(ctx, ponto) {
  _agpdfGarantirEspaco(ctx, 14)
  _agpdfTitulo(ctx, `${ponto.nome}${ponto.codigo_ana ? ' — ' + ponto.codigo_ana : ''}`)
  const sub = [ponto.rio, ponto.municipio].filter(Boolean).join(' · ')
  if (sub) {
    ctx.pdf.setFont('DMSans', 'normal'); ctx.pdf.setFontSize(8); ctx.pdf.setTextColor(...AGPDF_COR.muted)
    ctx.pdf.text(sub, AGPDF_M, ctx.y)
    ctx.y += 5
  }

  const linhas = ponto.coletas.map(c => {
    return [
      aguaRelLabelCampanhaCurto(c),
      c.campanha_rotulo || '—',
      formatData(c.data_coleta),
      AGUA_REL_STATUS_LABEL[c.status] || c.status,
      aguaIqaTexto(c.iqa),
      c.iqa_faixa || '—',
      aguaConama(c).texto,
    ]
  })

  _agpdfTabela(ctx, {
    head: [['Campanha', 'Período', 'Data', 'Status', 'IQA', 'Faixa', 'CONAMA']],
    body: linhas,
    columnStyles: { 0: { cellWidth: 19 }, 1: { cellWidth: 42 }, 2: { cellWidth: 22 }, 3: { cellWidth: 30 }, 4: { cellWidth: 13, halign: 'right' }, 5: { cellWidth: 20 }, 6: { cellWidth: 'auto' } },
    didParseCell: data => {
      if (data.section !== 'body') return
      const c = ponto.coletas[data.row.index]
      if (data.column.index === 3 && c.status !== 'completo') {
        data.cell.styles.textColor = [202, 138, 4]; data.cell.styles.fontStyle = 'bold'
      }
      if (data.column.index === 5 && c.iqa_faixa) {
        data.cell.styles.textColor = _agpdfCorFaixa(c.iqa_faixa)
        data.cell.styles.fontStyle = 'bold'
      }
      if (data.column.index === 6 && c.conama_violacoes?.length > 0) {
        data.cell.styles.textColor = [185, 28, 28]
      }
    },
  })
}

// ── Montagem completa → devolve o objeto jsPDF ──────────────────────
// `geomsPorId` (opcional, { ponto_id: [lat, lng] }): com ele, o PDF ganha a página do mapa dos pontos
// (js/relatorio-mapas.js → folha cartográfica, vetor). Sem ele, o documento sai como sempre saiu.
async function aguaRelMontarPdf(relatorio, labelBacia, periodoTxt, cab, protocolo, geomsPorId) {
  await _agpdfCarregarLibs()
  const pdf = _agpdfNovoDocumento()
  const ctx = _agpdfCtx(pdf, cab, protocolo)

  const logos = {
    gov: cab.logoGoverno ? await _agpdfBuscarDataURL(cab.logoGoverno) : null,
    secr: cab.logoSecr ? await _agpdfBuscarDataURL(cab.logoSecr) : null,
  }

  _agpdfCapa(ctx, relatorio, labelBacia, periodoTxt)
  let paginaCheia = pdf.getNumberOfPages() === 1
  if (geomsPorId && typeof aguaRelMapaQuadro === 'function' && relatorio.pontos.length) {
    const q = await aguaRelMapaQuadro(relatorio, geomsPorId, { larguraMm: 180, alturaMm: 150 }).catch(() => null)
    if (q) { await relPdfPaginaMapa(ctx, q, `Mapa dos pontos de coleta — ${labelBacia}`); paginaCheia = true }
  }
  // A nota de quarentena pode ter passado sozinha para a página 2: aí os pontos começam logo abaixo dela.
  if (paginaCheia) _agpdfNovaPagina(ctx)
  if (!relatorio.pontos.length) {
    _agpdfParagrafo(ctx, 'Nenhuma coleta encontrada para esta bacia no período selecionado.')
  } else {
    relatorio.pontos.forEach(ponto => _agpdfSecaoPonto(ctx, ponto))
  }

  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  return pdf
}

// ── Ficha de UMA coleta — usada pelo app de campo (toque no card do
// Histórico em pages/agua-app.html) para exportar/compartilhar. Uma
// página normalmente (só estoura pra 2 se "Observações" for longo);
// não tem capa como o relatório por bacia, o título já é a própria
// coleta. Reaproveita os MESMOS primitivos de desenho (_agpdfTitulo,
// _agpdfParagrafo, _agpdfTabela, cabeçalho/rodapé) — nunca uma segunda
// implementação de layout de PDF neste módulo.
function _agpdfCartaoDuplo(ctx, esquerda, direita) {
  const { pdf } = ctx
  const colW = (ctx.W - AGPDF_M * 2 - 8) / 2
  _agpdfGarantirEspaco(ctx, 26)
  const y0 = ctx.y
  ;[[AGPDF_M, esquerda], [AGPDF_M + colW + 8, direita]].forEach(([x, cartao]) => {
    pdf.setDrawColor(...AGPDF_COR.borda); pdf.setLineWidth(0.3)
    pdf.roundedRect(x, y0, colW, 24, 1.5, 1.5)
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(cartao.titulo, x + 4, y0 + 7)
    pdf.setFont('DMSans', 'bold'); pdf.setFontSize(15); pdf.setTextColor(...(cartao.cor || AGPDF_COR.texto))
    pdf.text(cartao.valor, x + 4, y0 + 16)
    if (cartao.sub) {
      pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(...AGPDF_COR.muted)
      const linhasSub = pdf.splitTextToSize(cartao.sub, colW - 8)
      pdf.text(linhasSub[0], x + 4, y0 + 21)
    }
  })
  ctx.y = y0 + 24 + 6
}

async function aguaRelMontarPdfColeta(coleta, cab, protocolo) {
  await _agpdfCarregarLibs()
  const pdf = _agpdfNovoDocumento()
  const ctx = _agpdfCtx(pdf, cab, protocolo)

  const logos = {
    gov: cab.logoGoverno ? await _agpdfBuscarDataURL(cab.logoGoverno) : null,
    secr: cab.logoSecr ? await _agpdfBuscarDataURL(cab.logoSecr) : null,
  }

  ctx.y = 34
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(9); pdf.setTextColor(...AGPDF_COR.muted2)
  pdf.text('FICHA DE COLETA — QUALIDADE DA ÁGUA', AGPDF_M, ctx.y)
  ctx.y += 9
  pdf.setFontSize(16); pdf.setTextColor(...AGPDF_COR.floresta)
  pdf.text(`${coleta.ponto_nome}${coleta.codigo_ana ? ' — ' + coleta.codigo_ana : ''}`, AGPDF_M, ctx.y)
  ctx.y += 6
  const sub = [coleta.ponto_rio, coleta.ponto_municipio, AGPDF_CLASSE_LABEL[coleta.classe_enquadramento] || coleta.classe_enquadramento].filter(Boolean).join(' · ')
  if (sub) {
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(...AGPDF_COR.muted)
    pdf.text(sub, AGPDF_M, ctx.y)
    ctx.y += 8
  } else ctx.y += 4

  _agpdfParagrafo(ctx, `${aguaRelLabelCampanha(coleta)} · Coletado em ${formatData(coleta.data_coleta)}${coleta.hora_coleta ? ' às ' + String(coleta.hora_coleta).slice(0, 5) : ''} · Coletor: ${coleta.coletor_nome || '—'} · Laboratório: ${coleta.laboratorio_nome || '—'}`, { bold: true })
  if (coleta.status === 'quarentena') {
    _agpdfParagrafo(ctx, `Em conferência (quarentena)${coleta.quarentena_motivo ? ': ' + coleta.quarentena_motivo : ''} — IQA e conformidade abaixo são preliminares, pendentes de validação da equipe técnica.`, { muted: true })
  } else if (coleta.status === 'aguardando_lab') {
    _agpdfParagrafo(ctx, 'Aguardando laudo: só as medidas de campo foram lançadas.', { muted: true })
  }

  const conama = aguaConama(coleta)
  _agpdfCartaoDuplo(ctx,
    {
      titulo: 'IQA',
      valor: aguaIqaTexto(coleta.iqa),
      sub: coleta.iqa_faixa || 'Sem dado suficiente',
      cor: _agpdfCorFaixa(coleta.iqa_faixa),
    },
    {
      titulo: 'CONFORMIDADE CONAMA',
      valor: conama.texto,
      sub: conama.estado === 'violacao' ? [coleta.conama_violacoes.map(v => AGUA_REL_PARAM_LABEL[v] || v).join(', '), conama.nota].filter(Boolean).join(' · ')
        : conama.estado === 'sem_limites' ? `Classe ${AGPDF_CLASSE_LABEL[coleta.classe_enquadramento] || coleta.classe_enquadramento || '—'} sem limites cadastrados` : conama.nota,
      cor: { violacao: [185, 28, 28], sem_limites: AGPDF_SEM_IQA_COR, parcial: [161, 98, 7], conforme: [21, 128, 61] }[conama.estado],
    })

  const linhasParam = Object.entries(AGUA_REL_PARAM_LABEL)
    .filter(([campo]) => coleta[campo] != null)
    .map(([campo, rotulo]) => [rotulo, aguaValorTexto(coleta, campo), coleta.conama_violacoes?.includes(campo) ? 'Fora do limite' : ''])

  if (linhasParam.length) {
    _agpdfTitulo(ctx, 'Parâmetros medidos')
    _agpdfTabela(ctx, {
      head: [['Parâmetro', 'Valor', '']],
      body: linhasParam,
      columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 40, halign: 'right' }, 2: { cellWidth: 'auto' } },
      didParseCell: data => {
        if (data.section !== 'body') return
        if (linhasParam[data.row.index][2]) {
          data.cell.styles.textColor = [185, 28, 28]
          if (data.column.index !== 1) data.cell.styles.fontStyle = 'bold'
        }
      },
    })
  } else {
    _agpdfParagrafo(ctx, 'Nenhum parâmetro numérico registrado ainda — aguardando laudo do laboratório.', { muted: true })
  }

  const faltas = typeof aFaltasTexto === 'function' && aFaltasTexto(coleta.faltas_motivos)
  if (faltas) _agpdfParagrafo(ctx, `Informado em campo. ${faltas}.`, { muted: true })
  if (coleta.observacoes) {
    _agpdfTitulo(ctx, 'Observações')
    _agpdfParagrafo(ctx, coleta.observacoes)
  }
  if (coleta.codigo_amostra) {
    _agpdfParagrafo(ctx, `Amostra: ${coleta.codigo_amostra}`, { muted: true })
  }

  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  return pdf
}

// Baixa o PDF já montado (sem preview — documento de registro, mesmo
// padrão de download direto usado no restante da mesa do módulo).
function aguaRelBaixarPdf(pdf, filename) {
  const url = URL.createObjectURL(pdf.output('blob'))
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
