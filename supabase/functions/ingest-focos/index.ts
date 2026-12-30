// ═══════════════════════════════════════════════════════════
// SIGUC-AC · Edge Function — Ingestão diária de focos de calor
// FIRMS (NASA) + BDQueimadas (INPE) → tabela focos_calor.
// Desacoplada do módulo de Alertas: NÃO envia e-mails. Serve para
// o cruzamento na validação de campo (RPC focos_proximos_registro).
// Cron: 06h BRT (09h UTC). Idempotente: refaz os 3 últimos dias inteiros, dia a dia, por focos_firms_gravar (migration 471),
// que só tira o que a NASA não confirma mais no mesmo dia. No fim, conta a focos_satelites_registrar quem respondeu: é ela que
// avisa o Super Admin quando um satélite para.
// ═══════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { carregarLimiteAcre, noAcre } from '../_shared/acre.ts'
import { SENSORES, DIAS, AMERICA_DO_SUL, diasDaColeta, csvParaObjetos, focosDoCSV, publicadoAte, vistoAte, paraRegistrar } from './focos.ts'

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
const FIRMS     = 'https://firms.modaps.eosdis.nasa.gov/api'

async function texto(url: string, prazo = 20000): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(prazo) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return await r.text()
}

// BDQueimadas (INPE) — CSV de Dados Abertos (focos diários do Brasil).
// A API JSON antiga (queimadas.dgi.inpe.br/api/focos) foi descontinuada;
// agora baixamos o CSV diário e filtramos estado=ACRE. Pega hoje e ontem
// (o arquivo do dia pode ainda não existir/estar parcial).
async function buscarBDQueimadas(): Promise<any[]> {
  const BASE = 'https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/diario/Brasil'
  const out: any[] = []
  for (const off of [0, 1]) {
    const d = new Date(); d.setUTCDate(d.getUTCDate() - off)
    const ymd = d.toISOString().slice(0, 10).replace(/-/g, '')
    try {
      const r = await fetch(`${BASE}/focos_diario_br_${ymd}.csv`, { signal: AbortSignal.timeout(30000) })
      if (!r.ok) continue
      for (const o of csvParaObjetos(await r.text())) {
        if ((o.estado ?? '').toUpperCase() !== 'ACRE') continue
        out.push(o)
      }
    } catch { /* best-effort */ }
  }
  return out
}

Deno.serve(async () => {
  const erros: string[] = []
  const linhas: any[] = []
  // Carrega o polígono do Acre antes de montar os lotes. Fail-open:
  // se não vier, nada é filtrado aqui e a trigger do banco assume.
  const comLimite = await carregarLimiteAcre()
  let foraAcre = 0

  // FIRMS (NASA): cada satélite por si. O que falhou não apaga nada e é pedido de novo amanhã.
  let inseridos = 0
  const dias = diasDaColeta(new Date())
  const coletas: any[] = []
  const vistos: Record<string, Record<string, string>> = {}
  for (const { produto, satelites: codigos, juntos } of SENSORES) {
    let erro: string | null = null
    try {
      const focos = focosDoCSV(await texto(`${FIRMS}/area/csv/${FIRMS_KEY}/${produto}_NRT/${ACRE_BBOX}/${DIAS}/${dias[0].dia}`), noAcre)
      for (const d of dias) {
        const { data, error } = await db.rpc('focos_firms_gravar', { p_satelites: codigos, p_de: d.de, p_ate: d.ate, p_linhas: focos.filter(x => x.data_hora >= d.de && x.data_hora < d.ate) })
        if (error) throw new Error('gravar: ' + error.message)
        inseridos += data ?? 0
      }
    } catch (e) { erro = String((e as Error).message ?? e); erros.push(`${produto}: ${erro}`) }
    for (const codigo of codigos) coletas.push({ codigo, produto, coletou: !erro, erro })
    if (!juntos) continue
    try { vistos[produto] = vistoAte(await texto(`${FIRMS}/area/csv/${FIRMS_KEY}/${produto}_NRT/${AMERICA_DO_SUL}/${DIAS}/${dias[0].dia}`, 45000)) }
    catch (e) { erros.push(`${produto}, satélites em operação: ${String((e as Error).message ?? e)}`) }
  }
  let avisos: number | null = null
  let ate: ReturnType<typeof publicadoAte> = {}
  try { ate = publicadoAte(await texto(`${FIRMS}/data_availability/csv/${FIRMS_KEY}/ALL`)) }
  catch (e) { erros.push('disponibilidade: ' + String((e as Error).message ?? e)) }
  const satelites = paraRegistrar(coletas, ate, vistos)
  const reg = await db.rpc('focos_satelites_registrar', { p: satelites })
  if (reg.error) erros.push('satélites: ' + reg.error.message)
  else avisos = reg.data

  // BDQueimadas (INPE) — best-effort
  try {
    for (const f of await buscarBDQueimadas()) {
      const lat = parseFloat(f.lat ?? f.latitude), lon = parseFloat(f.lon ?? f.longitude)
      if (!isFinite(lat) || !isFinite(lon)) continue
      if (!noAcre(lat, lon)) { foraAcre++; continue }
      const dhRaw = f.data_hora_gmt ?? f.datahora
      // CSV vem como "YYYY-MM-DD HH:MM:SS" em GMT → marca como UTC
      const dataHora = dhRaw
        ? (dhRaw.includes('T') || dhRaw.endsWith('Z') ? dhRaw : dhRaw.replace(' ', 'T') + 'Z')
        : new Date().toISOString()
      linhas.push({
        lat, lon,
        data_hora: dataHora,
        satelite:  f.satelite ?? f.satellite ?? 'INPE',
        fonte:     'BDQUEIMADAS',
        frp:       f.frp ? parseFloat(f.frp) : null,
        confianca: null,
      })
    }
  } catch (e) { erros.push('BDQ: ' + String((e as Error).message ?? e)) }

  // Do BDQueimadas ficam só os dois últimos dias: ele vê o mesmo fogo que o FIRMS, e guardar os dois faria as contas somarem.
  // Sem resposta do INPE, o que é desses dois dias fica como está.
  await db.from('focos_calor').delete().eq('fonte', 'BDQUEIMADAS').lt('data_hora', dias[DIAS - 2].de)
  if (linhas.length) await db.from('focos_calor').delete().eq('fonte', 'BDQUEIMADAS')
  for (let i = 0; i < linhas.length; i += 500) {
    const lote = linhas.slice(i, i + 500)
    const { error } = await db.from('focos_calor').insert(lote)
    if (error) erros.push('insert: ' + error.message)
    else inseridos += lote.length
  }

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

  return new Response(
    JSON.stringify({ ok: true, inseridos, satelites, avisos, bdq: linhas.length, fora_do_acre: foraAcre, recorte_aplicado: comLimite, bdq_serie: bdqSerie, erros }),
    { headers: { 'Content-Type': 'application/json' } },
  )
})
