// ═══════════════════════════════════════════════════════════
// SIGUC-AC · Edge Function — API de dados ambientais (somente leitura)
// Migration 369. Primeiro cliente: DIMA (Mapa Interativo), que LÊ daqui
// alertas DETER, focos de calor, séries anuais, embargos e ASV.
//
// Autenticação: cabeçalho `x-api-key` (chave própria do cliente); o banco
// guarda só o SHA-256 (api_externa_clientes). verify_jwt = false.
// Tudo passa pelas funções fn_apix_* (service_role); nenhuma é exposta ao
// cliente do Supabase. Trilha em api_externa_acessos; limite por minuto.
//
// Rotas (GET, salvo indicado):
//   /v1/alertas?dias=7          DETER no Acre (1–90 dias), com polígono simplificado
//   /v1/focos?dias=3            FIRMS + BDQueimadas no Acre (1–30 dias)
//   /v1/resumo-anual            focos_resumo_ano, prodes_resumo_ano, taxa PRODES do AC
//   /v1/focos-ano?ano=2024      focos da linha do tempo de um ano (até 1.500)
//   /v1/focos-poligono  (POST)  {geojson} → focos por ano dentro do polígono
//   /v1/embargos?bbox=x0,y0,x1,y1
//   /v1/asv?bbox=x0,y0,x1,y1&car=COD,COD   (sem CPF/CNPJ nem detentor)
//   /v1/coletas                 última coleta de cada fonte
// ═══════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'x-api-key, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (corpo: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', ...extra } })

async function sha256(t: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
}

function bbox(v: string | null): number[] | null {
  if (!v) return null
  const n = v.split(',').map(Number)
  if (n.length !== 4 || n.some(x => !Number.isFinite(x))) return null
  if (n[0] >= n[2] || n[1] >= n[3] || n[0] < -80 || n[2] > -60 || n[1] < -15 || n[3] > 0) return null
  return n
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const t0 = Date.now()
  const chave = req.headers.get('x-api-key') || ''
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(chave)) return json({ erro: 'chave ausente ou inválida' }, 401)
  const cli = (await db.rpc('fn_apix_cliente', { p_hash: await sha256(chave) })).data?.[0]
  if (!cli) return json({ erro: 'chave ausente ou inválida' }, 401)

  const url = new URL(req.url)
  const rota = url.pathname.replace(/^.*\/api-dados-ambientais/, '') || '/'
  const fim = async (corpo: unknown, status = 200, cache = 'private, max-age=60') => {
    await db.rpc('fn_apix_registrar', { p_cliente: cli.id, p_rota: rota, p_status: status, p_ms: Date.now() - t0 })
    return json(corpo, status, status === 200 ? { 'Cache-Control': cache } : {})
  }
  if (cli.usados_minuto >= cli.limite_minuto) return fim({ erro: 'limite de pedidos por minuto atingido' }, 429)
  if (!(cli.escopos || []).includes('ambiental')) return fim({ erro: 'escopo não autorizado' }, 403)

  try {
    const q = url.searchParams
    const int = (k: string, d: number) => { const n = parseInt(q.get(k) || '', 10); return Number.isFinite(n) ? n : d }
    switch (rota) {
      case '/v1/alertas': return fim({ dados: await rpc('fn_apix_alertas', { p_dias: int('dias', 7) }) })
      case '/v1/focos': return fim({ dados: await rpc('fn_apix_focos', { p_dias: int('dias', 3) }) })
      case '/v1/resumo-anual': return fim({ dados: await rpc('fn_apix_resumo_anual', {}) }, 200, 'private, max-age=3600')
      case '/v1/focos-ano': {
        const ano = int('ano', 0)
        if (ano < 2001 || ano > new Date().getFullYear()) return fim({ erro: 'ano inválido' }, 400)
        return fim({ dados: await rpc('fn_apix_focos_ano', { p_ano: ano }) }, 200, 'private, max-age=3600')
      }
      case '/v1/focos-poligono': {
        if (req.method !== 'POST') return fim({ erro: 'use POST' }, 405)
        const b = await req.json().catch(() => null)
        const g = b?.geojson
        if (!g || !['Polygon', 'MultiPolygon'].includes(g.type)) return fim({ erro: 'geojson (Polygon ou MultiPolygon) obrigatório' }, 400)
        const txt = JSON.stringify(g)
        if (txt.length > 400000) return fim({ erro: 'polígono grande demais' }, 413)
        return fim({ dados: await rpc('fn_apix_focos_poligono', { p_geojson: txt }) })
      }
      case '/v1/embargos': {
        const bb = bbox(q.get('bbox'))
        if (!bb) return fim({ erro: 'bbox inválido (x0,y0,x1,y1 no Acre)' }, 400)
        return fim({ dados: await rpc('fn_apix_embargos', { p_xmin: bb[0], p_ymin: bb[1], p_xmax: bb[2], p_ymax: bb[3] }) })
      }
      case '/v1/asv': {
        const bb = bbox(q.get('bbox')) || [0, 0, 0, 0]
        const cods = (q.get('car') || '').split(',').map(s => s.trim()).filter(s => /^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/i.test(s)).slice(0, 100)
        if (!bbox(q.get('bbox')) && !cods.length) return fim({ erro: 'informe bbox ou car' }, 400)
        return fim({ dados: await rpc('fn_apix_asv', { p_xmin: bb[0], p_ymin: bb[1], p_xmax: bb[2], p_ymax: bb[3], p_cods: cods.length ? cods : null }) })
      }
      case '/v1/coletas': return fim({ dados: await rpc('fn_apix_coletas', {}) })
      default: return fim({ erro: 'rota inexistente', rotas: ['/v1/alertas', '/v1/focos', '/v1/resumo-anual', '/v1/focos-ano', '/v1/focos-poligono', '/v1/embargos', '/v1/asv', '/v1/coletas'] }, 404)
    }
  } catch (e) {
    console.error('[api-dados-ambientais]', rota, e)
    return fim({ erro: 'falha ao consultar o banco' }, 500)
  }
})
