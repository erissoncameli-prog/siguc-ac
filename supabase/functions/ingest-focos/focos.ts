// Focos do FIRMS/NASA → linhas de focos_calor. Sem rede e sem banco: o teste é tests/ingest-focos.test.js.

// `produto` é o nome no FIRMS (e a chave em focos_satelites, migration 471); `satelites`, o que vem na coluna satellite.
// O Suomi NPP (VIIRS_SNPP) foi aposentado em 02/11/2026. Satélite novo ou aposentado: aqui, na tabela e em focos_viirs_troca().
export const SENSORES = [
  { produto: 'VIIRS_NOAA20', satelites: ['N20'] },
  { produto: 'MODIS', satelites: ['Terra', 'Aqua'] },
]
export const DIAS = 3

/**
 * Os dias inteiros (UTC) que a coleta pede e regrava, do mais antigo a hoje.
 * ⚠ Nunca "agora menos 72 horas": a coleta roda às 09h15 UTC, e a tarde do dia mais antigo era apagada sem ser pedida de novo.
 */
export function diasDaColeta(agora: Date, dias = DIAS): { dia: string, de: string, ate: string }[] {
  const zero = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate())
  return Array.from({ length: dias }, (_, i) => {
    const de = new Date(zero - (dias - 1 - i) * 86400000)
    return { dia: de.toISOString().slice(0, 10), de: de.toISOString(), ate: new Date(de.getTime() + 86400000).toISOString() }
  })
}

export function csvParaObjetos(csv: string): Record<string, string>[] {
  const linhas = csv.trim().split('\n')
  if (linhas.length < 2) return []
  const cab = linhas[0].split(',').map(h => h.trim())
  return linhas.slice(1).map(l => {
    const v = l.split(',')
    const o: Record<string, string> = {}
    cab.forEach((h, i) => { o[h] = (v[i] ?? '').trim() })
    return o
  })
}

/** O FIRMS responde 200 também quando recusa ("Invalid MAP_KEY", limite de uso): sem o cabeçalho, é falha, não "nenhum foco". */
export function focosDoCSV(csv: string, noAcre: (lat: number, lon: number) => boolean): any[] {
  if (!/^latitude,/.test(csv.trim())) throw new Error('resposta inesperada do FIRMS: ' + csv.trim().slice(0, 80))
  const out: any[] = []
  for (const f of csvParaObjetos(csv)) {
    const lat = parseFloat(f.latitude), lon = parseFloat(f.longitude)
    if (!isFinite(lat) || !isFinite(lon) || !noAcre(lat, lon)) continue
    const h = (f.acq_time || '0').padStart(4, '0')
    out.push({ lat, lon, data_hora: `${f.acq_date}T${h.slice(0, 2)}:${h.slice(2, 4)}:00.000Z`, satelite: f.satellite, frp: f.frp ? parseFloat(f.frp) : null, confianca: f.confidence || null })
  }
  return out
}

/** data_availability → até que dia a NASA publicou o diário (_NRT) e o definitivo (_SP) de cada produto. */
export function publicadoAte(csv: string): Record<string, { ultimo_dia?: string, definitivo_ate?: string }> {
  const out: Record<string, { ultimo_dia?: string, definitivo_ate?: string }> = {}
  for (const o of csvParaObjetos(csv)) {
    const m = /^(.+)_(NRT|SP)$/.exec(o.data_id ?? '')
    if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(o.max_date ?? '')) continue
    ;(out[m[1]] ??= {})[m[2] === 'NRT' ? 'ultimo_dia' : 'definitivo_ate'] = o.max_date
  }
  return out
}
