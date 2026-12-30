// Focos do FIRMS/NASA → linhas de focos_calor. Sem rede e sem banco: o teste é tests/ingest-focos.test.js.

// `produto` é o nome no FIRMS; `satelites`, os que estão em uso, como vêm na coluna satellite (a chave de focos_satelites, migration 475).
// Aposentados: Suomi NPP (N, VIIRS_SNPP) em 02/11/2026 e Terra (MODIS) em 01/12/2026. Satélite novo ou aposentado: aqui, na tabela
// e, se for VIIRS, em focos_viirs_troca().
// `juntos`: o produto traz mais de um satélite, e a data que a NASA publica é do produto. Se um deles parar, ela continua andando:
// quem diz que ele parou é não haver foco dele em AMERICA_DO_SUL.
export const SENSORES: { produto: string, satelites: string[], juntos?: boolean }[] = [
  { produto: 'VIIRS_NOAA20', satelites: ['N20'] },
  { produto: 'MODIS', satelites: ['Aqua'], juntos: true },
]
export const DIAS = 3
// O Acre passa semanas sem um foco do Aqua fora da seca; na América do Sul inteira são centenas por dia, o ano todo (W,S,E,N)
export const AMERICA_DO_SUL = '-85,-35,-34,13'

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
function linhasDoFIRMS(csv: string): Record<string, string>[] {
  if (!/^latitude,/.test(csv.trim())) throw new Error('resposta inesperada do FIRMS: ' + csv.trim().slice(0, 80))
  return csvParaObjetos(csv)
}

export function focosDoCSV(csv: string, noAcre: (lat: number, lon: number) => boolean): any[] {
  const out: any[] = []
  for (const f of linhasDoFIRMS(csv)) {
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

/** Último dia com foco de cada satélite do CSV. Só vale numa área grande (AMERICA_DO_SUL). */
export function vistoAte(csv: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of linhasDoFIRMS(csv)) if (f.satellite && f.acq_date > (out[f.satellite] ?? '')) out[f.satellite] = f.acq_date
  return out
}

/**
 * O que focos_satelites_registrar recebe: um item por satélite coletado e um por produto, com o arquivo definitivo.
 * `vistos[produto]` = vistoAte de produto com mais de um satélite: o que não apareceu lá fica sem dia novo, e o banco avisa.
 * Sem essa resposta (falha nossa, não do satélite), vale a data do produto.
 */
export function paraRegistrar(coletas: { codigo: string, produto: string, coletou: boolean, erro: string | null }[],
  ate: ReturnType<typeof publicadoAte>, vistos: Record<string, Record<string, string>>): any[] {
  return [
    ...coletas.map(c => ({ ...c, ultimo_dia: vistos[c.produto] ? vistos[c.produto][c.codigo] : ate[c.produto]?.ultimo_dia })),
    ...Object.entries(ate).filter(([, v]) => v.definitivo_ate).map(([produto, v]) => ({ produto, definitivo_ate: v.definitivo_ate })),
  ]
}
