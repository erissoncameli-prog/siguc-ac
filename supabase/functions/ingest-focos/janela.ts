// Focos do FIRMS (NASA): o que guardar e o que trocar em cada coleta. Regra pura, sem rede.
//
// De 03/07 a 29/12/2026 a rotina apagava as últimas 72 HORAS e regravava só os três últimos DIAS corridos. O pedaço
// que sobrava entre os dois sumia todo dia: tudo o que foi detectado depois das 09h15 UTC (04h15 no Acre), inclusive a
// passagem da tarde dos satélites, que é quando mais se queima. No banco não sobrou nenhum foco da tarde.
// Agora só se troca o que a fonte acabou de devolver, satélite por satélite, dentro dos dias pedidos. Foco igual fica
// com o mesmo id: é por ele que o aviso do projeto sabe que já avisou (projeto_avisos_enviados).

export const SENSORES: Record<string, string[]> = {
  VIIRS_NOAA20: ['N20'],
  VIIRS_SNPP: ['N'],
  MODIS: ['Terra', 'Aqua'],
}
const SATELITE: Record<string, string> = { '1': 'N20', NOAA20: 'N20', T: 'Terra', A: 'Aqua' }
export const DIAS_POR_PEDIDO = 5      // limite da API do FIRMS

export type Foco = { id?: number, lat: number, lon: number, data_hora: string, satelite: string, fonte: string, frp: number | null, confianca: string | null }
export type Pedido = { produto: string, desde: string, dias: number }

export const somaDias = (dia: string, n: number) => new Date(Date.parse(dia + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export const diasEntre = (desde: string, ate: string) => Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 86400000) + 1

// Os pedidos que cobrem [desde, ate]. O FIRMS separa o dado conferido (_SP), que sai meses depois, do recente (_NRT):
// `spAte` é o último dia conferido daquele sensor. Sem ele, tudo é recente.
export function pedidos(sensor: string, desde: string, ate: string, spAte?: string | null): Pedido[] {
  const l: Pedido[] = []
  for (let d = desde; d <= ate;) {
    const sp = !!spAte && d <= spAte
    const fim = [somaDias(d, DIAS_POR_PEDIDO - 1), ate, ...(sp ? [spAte!] : [])].sort()[0]
    l.push({ produto: `${sensor}_${sp ? 'SP' : 'NRT'}`, desde: d, dias: diasEntre(d, fim) })
    d = somaDias(fim, 1)
  }
  return l
}

// "data_id,min_date,max_date" → último dia conferido de cada sensor
export function conferidoAte(csv: string): Record<string, string> {
  const r: Record<string, string> = {}
  for (const linha of csv.split('\n')) {
    const [id, , max] = linha.trim().split(',')
    if (/_SP$/.test(id || '') && /^\d{4}-\d\d-\d\d$/.test(max || '')) r[id.slice(0, -3)] = max
  }
  return r
}

// acq_date = 'AAAA-MM-DD', acq_time = 'HHMM' ou 'HMM' (UTC)
export function linhas(sensor: string, registros: Record<string, string>[], noAcre: (lat: number, lon: number) => boolean) {
  const l: Foco[] = []; let fora = 0
  for (const f of registros) {
    const lat = parseFloat(f.latitude), lon = parseFloat(f.longitude), t = String(f.acq_time ?? '0').padStart(4, '0')
    if (!isFinite(lat) || !isFinite(lon) || !/^\d{4}-\d\d-\d\d$/.test(f.acq_date || '')) continue
    if (!noAcre(lat, lon)) { fora++; continue }
    l.push({ lat, lon, data_hora: `${f.acq_date}T${t.slice(0, 2)}:${t.slice(2, 4)}:00Z`, satelite: SATELITE[f.satellite] ?? (f.satellite || SENSORES[sensor][0]),
      fonte: 'FIRMS', frp: f.frp ? parseFloat(f.frp) : null, confianca: f.confidence || null })
  }
  return { linhas: l, fora }
}

const chave = (f: Foco) => `${f.satelite}|${Date.parse(f.data_hora)}|${f.lat.toFixed(5)}|${f.lon.toFixed(5)}`

// O que muda no banco. Resposta vazia ou muito menor que o guardado é falha da fonte, não fogo que deixou de existir:
// nesse caso só se acrescenta.
export function diferenca(guardados: Foco[], novos: Foco[]) {
  const unicos = new Map(novos.map(f => [chave(f), f])), tem = new Set(guardados.map(chave))
  const incluir = [...unicos].filter(([k]) => !tem.has(k)).map(([, f]) => f)
  const sobra = guardados.filter(f => !unicos.has(chave(f)))
  const suspeita = unicos.size < guardados.length / 2
  return { incluir, apagar: suspeita ? [] : sobra.map(f => f.id!), suspeita: suspeita && sobra.length > 0 }
}

// Aplica a diferença nos `dias` corridos a partir de `desde`. `satelites` vazio = todos os da fonte. `db` é o cliente do
// Supabase; a leitura vai em páginas porque a API devolve no máximo 1.000 linhas.
export async function gravar(db: any, fonte: string, satelites: string[] | null, desde: string, dias: number, novos: Foco[]) {
  const guardados: Foco[] = []
  for (let i = 0; ; i += 1000) {
    let q = db.from('focos_calor').select('id,lat,lon,data_hora,satelite').eq('fonte', fonte)
    if (satelites) q = q.in('satelite', satelites)
    const { data, error } = await q.gte('data_hora', desde + 'T00:00:00Z').lt('data_hora', somaDias(desde, dias) + 'T00:00:00Z').order('id').range(i, i + 999)
    if (error) throw new Error('leitura: ' + error.message)
    guardados.push(...data)
    if (data.length < 1000) break
  }
  const d = diferenca(guardados, novos)
  for (let i = 0; i < d.incluir.length; i += 500) {
    const { error } = await db.from('focos_calor').insert(d.incluir.slice(i, i + 500))
    if (error) throw new Error('gravação: ' + error.message)      // antes de apagar: falha no meio nunca deixa menos do que havia
  }
  for (let i = 0; i < d.apagar.length; i += 200) {
    const { error } = await db.from('focos_calor').delete().in('id', d.apagar.slice(i, i + 200))
    if (error) throw new Error('limpeza: ' + error.message)
  }
  return { incluidos: d.incluir.length, retirados: d.apagar.length, suspeita: d.suspeita }
}

// Janela da chamada: sem corpo, os últimos `dias` corridos; { desde, ate } recarrega um período (até 31 dias por vez)
export function janela(corpo: any, hoje: string, dias: number) {
  const dia = /^\d{4}-\d\d-\d\d$/
  if (corpo?.desde == null && corpo?.ate == null) return { desde: somaDias(hoje, 1 - dias), ate: hoje, recarga: false }
  const desde = String(corpo.desde), ate = String(corpo.ate ?? corpo.desde)
  if (!dia.test(desde) || !dia.test(ate) || desde > ate || ate > hoje) throw new Error('período inválido')
  if (diasEntre(desde, ate) > 31) throw new Error('no máximo 31 dias por chamada')
  return { desde, ate, recarga: true }
}
