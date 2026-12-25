// SIGUC-AC · Edge Function — Sincronizar SINAFLOR
// Baixa o dataset público de ASVs do IBAMA, filtra Acre e upserta em sinaflor_asv.
//
// Dataset: https://dadosabertos.ibama.gov.br/dataset/sinaflor-autorizacao-de-supressao-de-vegetacao
// Arquivo: Azure Blob — sinaflor-autorizacao-de-supressao-de-vegetacao.csv (separador ;)
//
// Cron sugerido: diário às 05h BRT (08h UTC)
// Disparo manual: POST /functions/v1/sincronizar-sinaflor

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { registrosDoAcre } from './asv.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const CSV_URL = 'https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/SINAFLOR/AutSuprVegetacao/sinaflor-autorizacao-de-supressao-de-vegetacao.csv'

const db = createClient(SUPABASE_URL, SUPABASE_SRK)

// ── Handler principal ─────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    })
  }

  const inicio = Date.now()
  console.log('[sincronizar-sinaflor] Iniciando download do CSV...')

  try {
    // Download CSV
    const res = await fetch(CSV_URL, { signal: AbortSignal.timeout(120_000) })
    if (!res.ok) throw new Error(`HTTP ${res.status} ao baixar CSV do IBAMA`)

    const csvText = await res.text()
    console.log(`[sincronizar-sinaflor] CSV baixado: ${Math.round(csvText.length / 1024)} KB`)

    // Layout que mudou ou Acre vazio lança erro (HTTP 500): antes respondia 200 e a base ficou
    // parada de 06/06 a 25/12/2026 sem ninguém saber.
    const { registros, linhas } = registrosDoAcre(csvText)
    console.log(`[sincronizar-sinaflor] Acre: ${linhas} linhas, ${registros.length} autorizações`)

    // Upsert em lotes de 500
    const LOTE = 500
    let inseridos = 0
    const erros: string[] = []

    for (let i = 0; i < registros.length; i += LOTE) {
      const lote = registros.slice(i, i + LOTE)
      const { error, count } = await db
        .from('sinaflor_asv')
        .upsert(lote, { onConflict: 'fonte_id', ignoreDuplicates: false })
        .select('id', { count: 'exact', head: true })

      if (error) {
        erros.push(`lote ${i}-${i+LOTE}: ${error.message}`)
        console.error('[sincronizar-sinaflor] Erro lote:', error.message)
      } else {
        inseridos += count ?? lote.length
      }
    }

    const duracao = Date.now() - inicio
    console.log(`[sincronizar-sinaflor] Concluído: ${inseridos} upserts em ${duracao}ms`)

    return new Response(JSON.stringify({
      ok: !erros.length,
      registros_ac: registros.length,
      upserts: inseridos,
      erros,
      duracao_ms: duracao,
      timestamp: new Date().toISOString(),
    }), {
      status: erros.length ? 500 : 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    })

  } catch (e) {
    console.error('[sincronizar-sinaflor] Erro fatal:', e)
    return new Response(JSON.stringify({ ok: false, erro: (e as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
