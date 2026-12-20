// ── SIGUC-AC · Mapa das UCs — relatório A4 do projeto (WebGIS, etapa 5) ──
// Página 1 = a folha cartográfica (js/mapa-folha.js) com os itens do projeto
// e as camadas ligadas no mapa; páginas seguintes = dados do projeto, itens
// com a coordenada do centro em graus e UTM, o que mudou nos últimos 30 dias,
// tarefas, diário e histórico. Timbre e "Página X de Y · Prot." em TODA
// página, com o mesmo desenho da folha. PDF vetorial, gerado no navegador.

const PJR_DIAS = 30

function _pjrTipoDesenho(g) { return /Point/.test(g?.type) ? 'ponto' : /Line/.test(g?.type) ? 'linha' : 'area' }

// Itens do projeto → desenhos + legenda da folha
function pjrExtras(itens) {
  const desenhos = [], legenda = []
  ;(itens || []).forEach(it => {
    if (!it.geometria) return
    const t = _pjrTipoDesenho(it.geometria), cor = it.cor || '#2563EB'
    desenhos.push(t === 'ponto'
      ? { tipo: 'ponto', geom: it.geometria, cor: '#FFFFFF', preenchimento: cor, opacidade: 1, raio: 1.5, espessura: 0.35 }
      : { tipo: t, geom: it.geometria, cor, preenchimento: t === 'area' ? cor : 'none', opacidade: 0.22, espessura: t === 'linha' ? 0.7 : 0.55 })
    legenda.push({ simbolo: t === 'ponto' ? 'circle' : t === 'linha' ? 'line' : 'rect', cor, opacidade: t === 'area' ? 0.3 : 1, label: it.nome || 'Item' })
  })
  return { rotulo: 'Itens do projeto', fonte: 'SIGUC-AC (desenhados pela equipe do projeto)', desenhos, legenda }
}

function pjrBbox(itens) {
  let b = null
  ;(itens || []).forEach(it => { try { const lb = L.geoJSON(it.geometria).getBounds(); if (lb.isValid()) b = b ? b.extend(lb) : L.latLngBounds(lb.getSouthWest(), lb.getNorthEast()) } catch (e) { } })
  if (!b) return null
  const w = b.getWest(), s = b.getSouth(), e = b.getEast(), n = b.getNorth()
  const fx = Math.max((e - w) * 0.25, 0.01), fy = Math.max((n - s) * 0.25, 0.01)
  return [w - fx, s - fy, e + fx, n + fy]
}

function pjrCentro(g) {
  try {
    if (g.type === 'Point') return [g.coordinates[1], g.coordinates[0]]
    if (typeof turf !== 'undefined' && turf.pointOnFeature) { const c = turf.pointOnFeature({ type: 'Feature', properties: {}, geometry: g }).geometry.coordinates; return [c[1], c[0]] }
    const c = L.geoJSON(g).getBounds().getCenter(); return [c.lat, c.lng]
  } catch (e) { return null }
}

// ── Páginas de texto (jsPDF + autotable) ─────────────────────────────────
function _pjrSecao(pdf, ctx, titulo) {
  if (ctx.y > ctx.H - ctx.base - 16) { pdf.addPage([ctx.W, ctx.H], ctx.W > ctx.H ? 'landscape' : 'portrait'); ctx.y = ctx.topo }
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(10); pdf.setTextColor(31, 78, 44)
  pdf.text(titulo, ctx.m, ctx.y)
  pdf.setDrawColor(31, 78, 44); pdf.setLineWidth(0.4); pdf.line(ctx.m, ctx.y + 1.6, ctx.W - ctx.m, ctx.y + 1.6)
  ctx.y += 6
}
function _pjrTabela(pdf, ctx, head, body, colunas) {
  if (!body.length) {
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(107, 114, 128)
    pdf.text('Nada a registrar.', ctx.m, ctx.y + 1); ctx.y += 8; return
  }
  pdf.autoTable({
    startY: ctx.y, head: [head], body,
    margin: { left: ctx.m, right: ctx.m, top: ctx.topo, bottom: ctx.base },
    styles: { font: 'DMSans', fontSize: 7.5, textColor: [31, 41, 55], cellPadding: 1.4, lineColor: [229, 231, 235], lineWidth: 0.1, overflow: 'linebreak' },
    headStyles: { fillColor: [31, 78, 44], textColor: 255, fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: [245, 246, 247] },
    columnStyles: colunas || {},
  })
  ctx.y = pdf.lastAutoTable.finalY + 7
}

function _pjrPaginasTexto(pdf, ctx, det, mud) {
  const p = det.projeto, itens = det.itens || []
  const dh = d => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
  const d1 = d => d ? new Date(d).toLocaleDateString('pt-BR') : '—'
  _pjrSecao(pdf, ctx, 'Dados do projeto')
  _pjrTabela(pdf, ctx, ['Campo', 'Valor'], [
    ['Título', _pjTitulo(p.titulo)],
    ['Tipo', PJ_TIPO[p.tipo] || p.tipo || '—'],
    ['Situação', PJ_STATUS[p.status] || p.status || '—'],
    ['Unidade de Conservação', p.uc_nome || '—'],
    ['Criado por', `${p.dono_nome || '—'} em ${d1(p.criado_em)}`],
    ['Quem vê', _pjVisTexto(p)],
    ['Observações', p.observacoes || '—'],
  ], { 0: { cellWidth: 48, fontStyle: 'bold' } })

  _pjrSecao(pdf, ctx, `Itens no mapa (${itens.length})`)
  _pjrTabela(pdf, ctx, ['Nome', 'Tipo', 'Medida', 'Centro (graus, SIRGAS 2000)', 'Centro (UTM)', 'Descrição'],
    itens.map(it => {
      const c = it.geometria ? pjrCentro(it.geometria) : null
      return [it.nome || '—', PJ_ITEM_TIPO[it.tipo] || it.tipo, _pjMedida(it) || '—', c ? folGrausTexto(c[0], c[1]) : '—', c ? (folUtmTexto(c[0], c[1]) || '—') : '—', it.descricao || (it.origem?.camada ? 'De ' + it.origem.camada : '')]
    }))
  pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7); pdf.setTextColor(107, 114, 128)
  pdf.text('Medidas calculadas sobre o desenho, sem valor registral. Centro de área ou linha = ponto sobre a própria feição.', ctx.m, ctx.y - 3)
  ctx.y += 3

  _pjrSecao(pdf, ctx, `O que mudou nos últimos ${PJR_DIAS} dias`)
  if (!mud || mud.erro) {
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(146, 64, 14)
    pdf.text('Não foi possível consultar as mudanças agora.', ctx.m, ctx.y + 1); ctx.y += 8
  } else {
    _pjrTabela(pdf, ctx, ['Alertas de desmatamento', 'Área desmatada somada', 'Focos de calor', 'Anotações no diário'], [[
      String(mud.n_alertas || 0), `${_pjNum(mud.area_desmatada_ha || 0, 1)} ha`, String(mud.n_focos || 0), String(mud.n_diario || 0)]])
    if ((mud.alertas || []).length) _pjrTabela(pdf, ctx, ['Data', 'Fonte', 'Tipo', 'Área', 'Perto de'],
      mud.alertas.map(a => [d1(a.data_referencia), a.fonte || '—', a.tipo || '—', a.area_ha != null ? `${_pjNum(a.area_ha, 1)} ha` : '—', a.item_nome || '—']))
  }

  const tarefas = det.tarefas || []
  _pjrSecao(pdf, ctx, `Tarefas (${tarefas.length})`)
  _pjrTabela(pdf, ctx, ['Tarefa', 'Para', 'Situação', 'Prazo'],
    tarefas.map(t => [t.titulo || '—', t.destinatario_nome || '—', t.status || '—', t.sla_prazo ? dh(t.sla_prazo) : '—']))

  const diario = det.diario || []
  _pjrSecao(pdf, ctx, `Diário (${diario.length})`)
  _pjrTabela(pdf, ctx, ['Quando', 'Quem', 'Sobre', 'Anotação'],
    diario.map(x => [dh(x.criado_em), x.autor_nome || '—', (x.item_id && itens.find(i => i.id === x.item_id)?.nome) || 'Projeto', x.texto || '']),
    { 0: { cellWidth: 30 }, 1: { cellWidth: 36 }, 2: { cellWidth: 36 } })

  const ev = (det.eventos || []).slice(0, 40)
  _pjrSecao(pdf, ctx, 'Histórico (40 mais recentes)')
  _pjrTabela(pdf, ctx, ['Quando', 'Quem', 'O quê'], ev.map(x => [dh(x.criado_em), x.usuario_nome || '—', x.resumo || '']),
    { 0: { cellWidth: 30 }, 1: { cellWidth: 40 } })
}

// Timbre + rodapé das páginas de texto: o MESMO desenho da folha, em vetor.
async function _pjrMoldurasTexto(pdf, ctx, timbre, protocolo, total) {
  for (let i = 2; i <= total; i++) {
    pdf.setPage(i)
    const t = folTimbreSVG(ctx.W, ctx.m, timbre, { modulo: 'Projeto do Mapa das UCs', protocolo })
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ctx.W} ${ctx.H}" width="${ctx.W}mm" height="${ctx.H}mm">${t.svg}${folRodapeSVG(ctx.W, ctx.H, ctx.m, { cab: timbre?.cab, protocolo, pagina: i, total })}</svg>`
    await folDesenharNoPdf(pdf, { svg, larguraMm: ctx.W, alturaMm: ctx.H })
  }
}

// Abre a prévia do relatório do projeto aberto
async function pjRelatorio() {
  const det = _pj.det
  if (!det || typeof folAbrirPrevia !== 'function') return
  const p = det.projeto, itens = (det.itens || []).filter(i => i.geometria)
  let timbre = null, protocolo = null, mud = null
  const preparar = (async () => {
    const desde = new Date(Date.now() - PJR_DIAS * 864e5).toISOString()
    const [t, pr, m] = await Promise.all([
      folPrepararTimbre('monitoramento'),
      (async () => { try { return typeof gerarProtocolo === 'function' ? await gerarProtocolo() : null } catch (e) { return null } })(),
      (async () => { try { const { data, error } = await db.rpc('projeto_mudancas', { p_projeto: p.id, p_desde: desde }); return error ? { erro: _pjErro(error) } : data } catch (e) { return { erro: String(e) } } })(),
      folCarregarLibs(),
    ])
    timbre = t; protocolo = pr; mud = m
  })()
  const bboxItens = pjrBbox(itens)
  const nomePessoa = (typeof appState !== 'undefined' && appState.usuario && (appState.usuario.nome_completo || appState.usuario.nome)) || null
  const titulo = 'Projeto: ' + _pjTitulo(p.titulo)
  const subtitulo = [PJ_TIPO[p.tipo], PJ_STATUS[p.status], p.uc_nome].filter(Boolean).join(' · ')

  // monta o PDF inteiro; total de páginas só se sabe depois do texto
  const montar = async (o, folhaPronta) => {
    const [W, H] = o.orientacao === 'retrato' ? [...FOLHA_FORMATOS[o.formato || 'A4']].reverse() : FOLHA_FORMATOS[o.formato || 'A4']
    const pdf = folNovoPdf(W, H)
    const ctx = { W, H, m: 8, topo: 30, base: 14, y: 30 }
    pdf.addPage([W, H], W > H ? 'landscape' : 'portrait')
    _pjrPaginasTexto(pdf, ctx, det, mud)
    const total = pdf.internal.getNumberOfPages()
    const folha = folhaPronta || await gerarFolha(o, total)
    pdf.setPage(1)
    await folDesenharNoPdf(pdf, folha)
    await _pjrMoldurasTexto(pdf, ctx, timbre, protocolo, total)
    return { pdf, total, folha }
  }
  const gerarFolha = async (o, total) => {
    const b = _pj.mapa ? _pj.mapa.getBounds() : null
    const bbox = bboxItens || (b ? [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] : [-74, -11.2, -66.5, -7.1])
    const lido = folLerMapa(bbox, { mapa: _pj.mapa })
    lido.grupos = lido.grupos.filter(g => g.def.id !== 'projetos')     // os itens entram pelo extra, com nome
    let fundo = o.fundo || 'tela', fundoNota = null
    if (fundo === 'tela') {
      const modo = typeof modoMapaAtual !== 'undefined' ? modoMapaAtual : 'satelite'
      fundo = FOLHA_FUNDO_DA_TELA[modo] || 'esri'
      if (['satelite', 'hibrido', 'ruas'].includes(modo)) fundoNota = 'na tela: Google, que não libera a imagem para impressão'
    }
    return folMontar({ ...o, bbox, fundo, fundoNota, lido, extras: [pjrExtras(itens)], timbre, protocolo, elaborador: nomePessoa,
      origem: 'relatório do projeto', modulo: 'Projeto do Mapa das UCs', pagina: { n: 1, total } })
  }
  folAbrirPrevia({
    titulo, valores: { titulo, subtitulo, fundo: 'tela' }, nomeArquivo: 'projeto-' + _pjTitulo(p.titulo),
    gerar: async o => {
      await preparar
      const r = await montar(o)
      return { folha: r.folha, nota: `O PDF tem ${r.total} ${r.total === 1 ? 'página' : 'páginas'}: esta folha e ${r.total - 1} com dados, itens, mudanças, tarefas, diário e histórico.`, pdf: async () => (await montar(o, r.folha)).pdf }
    },
  })
}
