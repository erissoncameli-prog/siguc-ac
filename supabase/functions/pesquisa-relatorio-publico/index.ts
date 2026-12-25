// Link de 5 minutos para o relatório final que o PRÓPRIO pesquisador liberou (migration 404).
// Sem login de propósito: quem decide se existe caminho é pesquisa_relatorio_publico_caminho; sem liberação, 404.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const { id } = await req.json() as { id?: string }
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return responder({ error: 'pedido inválido' }, 400)
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: caminho } = await db.rpc('pesquisa_relatorio_publico_caminho', { p_id: id })
    if (!caminho) return responder({ error: 'relatório não liberado' }, 404)
    const { data } = await db.storage.from('pesquisa-documentos').createSignedUrl(caminho as string, 300)
    return data?.signedUrl ? responder({ url: data.signedUrl }) : responder({ error: 'arquivo não encontrado' }, 404)
  } catch (_) { return responder({ error: 'falha ao abrir' }, 500) }
})
