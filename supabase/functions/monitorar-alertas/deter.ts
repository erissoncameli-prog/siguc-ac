// Alerta do DETER/INPE → linha de alertas_ambientais. Sem rede e sem banco: o teste é tests/deter-alertas.test.js.

// DETER → tipo do alerta (classname do INPE). Corte seletivo e cicatriz de queimada
// são degradação florestal no DETER; "queimada" fica para os focos (FIRMS/BDQueimadas).
const DETER_TIPO: Record<string, string> = {
  DESMATAMENTO_CR: 'desmatamento', DESMATAMENTO_VEG: 'desmatamento', MINERACAO: 'desmatamento',
  DEGRADACAO: 'degradacao', CS_DESORDENADO: 'degradacao', CS_GEOMETRICO: 'degradacao', CICATRIZ_DE_QUEIMADA: 'degradacao',
}

// GeoJSON (Polygon/MultiPolygon) → WKT de MultiPolygon, para a coluna poligono.
// O gatilho alertas_resolver_campos calcula a área (ha) e a severidade pelo polígono.
function wktMultiPolygon(g: any): string | null {
  const polis = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null
  if (!polis?.length) return null
  const anel = (r: number[][]) => '(' + r.map(c => `${c[0]} ${c[1]}`).join(',') + ')'
  return 'MULTIPOLYGON(' + polis.map((p: number[][][]) => '(' + p.map(anel).join(',') + ')').join(',') + ')'
}

/**
 * Uma linha por alerta. `noAcre`: diz se o ponto é do Acre. `antigo`: recarga de período passado, que não é novidade
 * (não entra nos avisos de projeto nem vira e-mail).
 *
 * ⚠ O `gid` do INPE NÃO identifica o alerta: muda a cada publicação ("49810_curr" hoje, "49873_curr" amanhã). Com ele como chave, o
 * mesmo alerta entrava de novo todo dia (1.850 linhas para 285 alertas em dezembro/2026). A chave é a data da imagem + o ponto.
 */
export function linhasDETER(feats: any[], noAcre: (lat: number, lng: number) => boolean, antigo = false): any[] {
  const linhas = new Map<string, any>()
  for (const f of feats) {
    const props = f.properties ?? {}
    const dia = String(props.view_date ?? '').slice(0, 10)   // data da imagem em que o INPE viu o alerta
    // Ponto = média do contorno externo do 1º polígono (o centro aproximado do alerta)
    const anel = f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates?.[0]?.[0] : f.geometry?.coordinates?.[0]
    if (!anel?.length || !dia) continue
    const lng = anel.reduce((t: number, c: number[]) => t + c[0], 0) / anel.length
    const lat = anel.reduce((t: number, c: number[]) => t + c[1], 0) / anel.length
    if (!noAcre(lat, lng)) continue  // o pedido já vem filtrado por uf='AC'; segunda camada
    const chave = `DETER_${dia}_${lng.toFixed(4)}_${lat.toFixed(4)}`
    linhas.set(chave, {
      fonte: 'DETER',
      tipo: DETER_TIPO[props.classname] ?? 'desmatamento',
      severidade: 'baixa',                 // o gatilho recalcula pela área do polígono e acha a UC pelo ponto
      geom: `POINT(${lng} ${lat})`,
      poligono: wktMultiPolygon(f.geometry),
      municipio: props.municipality ?? null,
      fonte_id: chave,
      data_referencia: dia,
      raw_data: props,
      ...(antigo && { criado_em: `${dia}T12:00:00Z`, data_deteccao: `${dia}T12:00:00Z`, notificado_em: new Date().toISOString() }),
    })
  }
  return [...linhas.values()]
}
