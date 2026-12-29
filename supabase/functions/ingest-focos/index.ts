// ═══════════════════════════════════════════════════════════
// SIGUC-AC · Edge Function — Ingestão diária de focos de calor
// FIRMS (NASA) + BDQueimadas (INPE) → tabela focos_calor.
// Desacoplada do módulo de Alertas: NÃO envia e-mails. Serve ao mapa, ao Painel de Fogo (anos que a série ainda não
// cobre), ao Boletim do Tempo e à validação de campo (RPC focos_proximos_registro).
// Cron: 06h BRT (09h UTC). Rodar duas vezes não muda nada: só entra o que falta (regra em ./janela.ts).
//
// Recarregar um período (até 31 dias por chamada): POST { "desde": "2026-07-01", "ate": "2026-07-31" }. Só o FIRMS.
//
// BDQueimadas: aqui ficam só os últimos dias, para o cruzamento de campo. A série dele, com todos os satélites, é a de
// alertas_ambientais (tipo 'queimada', gravada por monitorar-alertas), e é dela que o mapa lê. Guardar as duas fontes aqui
// dobraria as contagens de quem soma a tabela: elas veem o mesmo fogo.
// ═══════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { carregarLimiteAcre, noAcre } from '../_shared/acre.ts'
import { SENSORES, conferidoAte, gravar, janela, linhas as linhasFIRMS, pedidos, somaDias } from './janela.ts'

// Chave FIRMS: mesma já usada (e pública) em /api/focos-proxy.js.
// Pode ser sobrescrita pelo secret FIRMS_MAP_KEY.
const FIRMS_KEY    = Deno.env.get('FIRMS_MAP_KEY') ?? '66690c20b8bf3f13bb21f8706e3a75d5'
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const db = createClient(SUPABASE_URL, SUPABASE_SRK)

// Bounding box do Acre (W,S,E,N) com folga.
// ⚠ O retângulo é só o que a API do FIRMS aceita como consulta — ele
// engloba AM, RO, Peru e Bolívia. O que define de fato o que é do
// Acre é o recorte pelo polígono, em ../_shared/acre.ts (e, como
// garantia dura, a trigger da migration 239 no banco).
const ACRE_BBOX = '-74.05,-11.25,-66.55,-7.05'
const DIAS      = 3

function csvParaObjetos(csv: string): Record<string, string>[] {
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

async function pedirFIRMS(caminho: string): Promise<string> {
  const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/api/${caminho}`, { signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return await r.text()
}

// BDQueimadas (INPE) — CSV de Dados Abertos (focos diários do Brasil).
// A API JSON antiga (queimadas.dgi.inpe.br/api/focos) foi descontinuada;
// agora baixamos o CSV diário e filtramos estado=ACRE. Pega hoje e ontem
// (o arquivo do dia pode ainda não existir/estar parcial).
// Devolve também os dias cujo arquivo chegou: só eles são trocados.
async function buscarBDQueimadas(dias: string[]): Promise<{ focos: any[], dias: string[] }> {
  const BASE = 'https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/diario/Brasil'
  const out: any[] = [], vieram: string[] = []
  for (const dia of dias) {
    try {
      const r = await fetch(`${BASE}/focos_diario_br_${dia.replace(/-/g, '')}.csv`, { signal: AbortSignal.timeout(30000) })
      if (!r.ok) continue
      // o arquivo é do Brasil inteiro: só as linhas do Acre viram objeto
      const [cab, ...resto] = (await r.text()).trim().split('\n')
      for (const o of csvParaObjetos([cab, ...resto.filter(l => /acre/i.test(l))].join('\n'))) {
        if ((o.estado ?? '').toUpperCase() === 'ACRE') out.push(o)
      }
      vieram.push(dia)
    } catch { /* best-effort */ }
  }
  return { focos: out, dias: vieram }
}

Deno.serve(async (req) => {
  const erros: string[] = []
  const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
  let j: ReturnType<typeof janela>
  try { j = janela(await req.json().catch(() => null), new Date().toISOString().slice(0, 10), DIAS) } catch (e) { return responder({ ok: false, erro: (e as Error).message }, 400) }

  // Carrega o polígono do Acre antes de montar os lotes. Fail-open:
  // se não vier, nada é filtrado aqui e a trigger do banco assume.
  const comLimite = await carregarLimiteAcre()
  let foraAcre = 0, inseridos = 0, retirados = 0

  // FIRMS (NASA): cada sensor por sua conta. O que não respondeu fica como estava.
  let sp: Record<string, string> = {}
  if (j.recarga) {
    try { sp = conferidoAte(await pedirFIRMS(`data_availability/csv/${FIRMS_KEY}/ALL`)) } catch (e) { return responder({ ok: false, erro: 'disponibilidade do FIRMS: ' + (e as Error).message }, 502) }
  }
  for (const sensor of Object.keys(SENSORES)) {
    for (const p of pedidos(sensor, j.desde, j.ate, sp[sensor])) {
      try {
        const csv = await pedirFIRMS(`area/csv/${FIRMS_KEY}/${p.produto}/${ACRE_BBOX}/${p.dias}/${p.desde}`)
        if (!csv.trimStart().startsWith('latitude')) throw new Error('resposta inesperada: ' + csv.slice(0, 80))
        const r = linhasFIRMS(sensor, csvParaObjetos(csv), noAcre), g = await gravar(db, 'FIRMS', SENSORES[sensor], p.desde, p.dias, r.linhas)
        foraAcre += r.fora; inseridos += g.incluidos; retirados += g.retirados
        if (g.suspeita) erros.push(`${p.produto} ${p.desde}: veio menos da metade do que já havia; nada foi retirado`)
      } catch (e) { erros.push(`${p.produto} ${p.desde}: ${(e as Error).message ?? e}`) }
    }
  }
  if (j.recarga) return responder({ ok: !erros.length, desde: j.desde, ate: j.ate, inseridos, retirados, fora_do_acre: foraAcre, recorte_aplicado: comLimite, erros })

  // BDQueimadas (INPE) — best-effort. O arquivo é de um dia em GMT; a hora vem como "AAAA-MM-DD HH:MM:SS", também em GMT.
  try {
    const hoje = j.ate, bdq = await buscarBDQueimadas([hoje, somaDias(hoje, -1)])
    const focos = bdq.focos.map(f => ({
      lat: parseFloat(f.lat ?? f.latitude), lon: parseFloat(f.lon ?? f.longitude), data_hora: String(f.data_hora_gmt ?? f.datahora ?? '').replace(' ', 'T').replace(/Z?$/, 'Z'),
      satelite: f.satelite ?? f.satellite ?? 'INPE', fonte: 'BDQUEIMADAS', frp: f.frp ? parseFloat(f.frp) : null, confianca: null,
    })).filter(f => {
      if (!isFinite(f.lat) || !isFinite(f.lon) || !isFinite(Date.parse(f.data_hora))) return false
      if (noAcre(f.lat, f.lon)) return true
      foraAcre++; return false
    })
    for (const dia of bdq.dias) {
      const g = await gravar(db, 'BDQUEIMADAS', null, dia, 1, focos.filter(f => f.data_hora.slice(0, 10) === dia))
      inseridos += g.incluidos; retirados += g.retirados
    }
    const { error } = await db.from('focos_calor').delete().eq('fonte', 'BDQUEIMADAS').lt('data_hora', somaDias(hoje, -2) + 'T00:00:00Z')
    if (error) throw new Error('limpeza: ' + error.message)
  } catch (e) { erros.push('BDQ: ' + String((e as Error).message ?? e)) }

  // Série do BDQueimadas (satélite de referência, migration 343): se falta
  // algum ano fechado, pede à importar-bdq-referencia o mais antigo que
  // falta. Ano ainda não publicado pelo INPE volta "nao_publicado" sem
  // gravar nada — a série se completa sozinha quando o arquivo sair.
  let bdqSerie: unknown = null
  try {
    const { count } = await db.from('focos_bdq_resumo_ano').select('ano', { count: 'exact', head: true })
    const esperados = new Date().getUTCFullYear() - 2003
    if (count != null && count < esperados) {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/importar-bdq-referencia`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${SUPABASE_SRK}`, 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(120000),
      })
      bdqSerie = await r.json().catch(() => ({ status: r.status }))
    }
  } catch (e) { erros.push('BDQ série: ' + String((e as Error).message ?? e)) }

  return responder({ ok: true, inseridos, retirados, fora_do_acre: foraAcre, recorte_aplicado: comLimite, bdq_serie: bdqSerie, erros })
})
