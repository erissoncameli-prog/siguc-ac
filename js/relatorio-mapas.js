// ── SIGUC-AC · Mapas dos relatórios da Água e de Recursos Hídricos (WebGIS, etapa 6) ──
// Antes o mapa só existia na tela (Leaflet): o PDF e o PowerPoint da Água e o
// relatório diário de RH saíam sem mapa nenhum. Aqui os quadros da folha
// cartográfica (js/mapa-folha.js, folQuadro): moldura, grade, norte, escala
// gráfica e numérica, localização, legenda e fontes geradas do desenho. As
// cores e a regra de cada ponto são as MESMAS da tela (aguaIqaEstiloMarcador,
// rhCotaCor) — nunca uma segunda paleta.

// Água: último IQA de cada ponto do recorte (a mesma coleta que o pino da tela usa)
async function aguaRelMapaQuadro(relatorio, geomsPorId, { larguraMm = 180, alturaMm = 130, fundo = 'sem' } = {}) {
  if (typeof folQuadro !== 'function' || !relatorio) return null
  const pts = (relatorio.pontos || []).map(p => ({ p, ll: geomsPorId?.[p.ponto_id], ultima: p.coletas.length ? p.coletas[p.coletas.length - 1] : null })).filter(x => x.ll)
  if (!pts.length) return null
  const grupos = await folGruposReferencia()
  const faixas = [...(typeof AGUA_IQA_FAIXA_ORDEM !== 'undefined' ? AGUA_IQA_FAIXA_ORDEM : []), null]
  faixas.forEach(fx => {
    const l = pts.filter(x => (x.ultima?.iqa_faixa || null) === fx)
    if (!l.length) return
    const cor = fx ? AGUA_IQA_FAIXA_COR[fx] : AGUA_SEM_IQA_COR
    grupos.push({ rotulo: fx ? `IQA ${fx}` : 'Sem IQA no recorte', fonte: 'SEMA-AC (coletas e laudos da Qualidade da Água)',
      desenhos: l.flatMap(x => folDesenhos({ type: 'Point', coordinates: [x.ll[1], x.ll[0]] }, {
        preenchimento: cor, raio: 1.6, opacidade: x.ultima?.status === 'quarentena' ? 0.5 : 0.95,
        contorno: aguaIqaEstiloMarcador(x.ultima).color, espessura: x.ultima?.conama_violacoes?.length ? 0.6 : 0.35 })),
      legenda: [{ simbolo: 'circle', cor, label: `${fx ? 'IQA ' + fx : 'Sem IQA no recorte'} (${l.length})` }] })
  })
  const viol = pts.filter(x => x.ultima?.conama_violacoes?.length).length
  const lats = pts.map(x => x.ll[0]), lngs = pts.map(x => x.ll[1])
  const folga = 0.15, w = Math.max(Math.max(...lngs) - Math.min(...lngs), 0.4), h = Math.max(Math.max(...lats) - Math.min(...lats), 0.3)
  const cx = (Math.max(...lngs) + Math.min(...lngs)) / 2, cy = (Math.max(...lats) + Math.min(...lats)) / 2
  const bbox = [cx - w / 2 * (1 + folga), cy - h / 2 * (1 + folga), cx + w / 2 * (1 + folga), cy + h / 2 * (1 + folga)]
  const q = await folQuadro({ bbox, larguraMm, alturaMm, fundo, grupos, localizacao: true, titulo: 'Pontos de coleta' })
  if (q && viol) q.legenda.push({ simbolo: 'circle', cor: '#DC2626', label: `Borda vermelha: parâmetro fora do limite CONAMA (${viol})` })
  if (q) q.notaPontos = 'Cor = faixa do IQA da coleta mais recente de cada ponto no recorte; borda verde = conforme, vermelha = fora do limite CONAMA, cinza tracejada = sem limites cadastrados; ponto mais claro = coleta em conferência (quarentena).'
  return q
}

// RH: situação de cota de cada estação (a mesma classificação da tela, feita pelo banco)
async function rhRelMapaQuadro(estacoes, { larguraMm = 180, alturaMm = 120, fundo = 'sem' } = {}) {
  if (typeof folQuadro !== 'function') return null
  const es = (estacoes || []).filter(e => e.lat != null && e.lng != null)
  if (!es.length) return null
  const grupos = await folGruposReferencia()
  const ordem = [...[...RH_COTA_ORDEM].reverse(), null]           // normal primeiro; inundação por cima
  ordem.forEach(sit => {
    const l = es.filter(e => (RH_COTA_COR[e.situacao_cota] ? e.situacao_cota : null) === sit)
    if (!l.length) return
    const cor = rhCotaCor(sit)
    grupos.push({ rotulo: rhCotaLabel(sit), fonte: 'ANA e SEMA-AC (estações hidrometeorológicas)',
      desenhos: l.flatMap(e => folDesenhos({ type: 'Point', coordinates: [Number(e.lng), Number(e.lat)] }, { preenchimento: cor, raio: 1.5, espessura: 0.35 })),
      legenda: [{ simbolo: 'circle', cor, label: `${rhCotaLabel(sit)} (${l.length})` }] })
  })
  const q = await folQuadro({ bbox: [-74, -11.15, -66.6, -7.1], larguraMm, alturaMm, fundo, grupos, localizacao: false, titulo: 'Estações hidrometeorológicas' })
  if (q) q.notaPontos = 'Cor = situação da última leitura de nível em relação às cotas cadastradas da estação; cinza = sem cota cadastrada (não significa nível normal).'
  return q
}

// Página de mapa num PDF montado com os primitivos de js/agua-relatorio-pdf.js (ctx do _agpdf*)
async function relPdfPaginaMapa(ctx, q, titulo) {
  if (!q || typeof folDesenharNoPdf !== 'function') return false
  try {
    await folCarregarLibs()
    _agpdfNovaPagina(ctx)
    _agpdfTitulo(ctx, titulo)
    const larg = ctx.W - 2 * AGPDF_M
    await folDesenharNoPdf(ctx.pdf, { ...q, x: AGPDF_M + (larg - q.larguraMm) / 2, y: ctx.y })
    ctx.y += q.alturaMm + 4
    ctx.y += folLegendaPdf(ctx.pdf, q.legenda, AGPDF_M, ctx.y + 2, larg) + 3
    if (q.notaPontos) _agpdfParagrafo(ctx, q.notaPontos, { muted: true })
    _agpdfParagrafo(ctx, `Referência: ${q.referencia}. ${q.notaEscala} Fontes: ${q.fontes.join(' · ')}.${q.avisos.length ? ' ' + q.avisos.join(' ') : ''}`, { muted: true })
    return true
  } catch (e) {
    console.warn('[relatório] mapa no PDF', e)
    _agpdfParagrafo(ctx, 'Mapa indisponível nesta geração.', { muted: true })
    return false
  }
}
