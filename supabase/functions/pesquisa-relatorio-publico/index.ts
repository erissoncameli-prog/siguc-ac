// Link de 5 minutos para o relatório final que o PRÓPRIO pesquisador liberou (migration 404) ou para o PDF de estudo publicado,
// confirmado pelo DEBIO e com a publicação ligada (migration 417, { estudo }).
// Sem login de propósito: quem decide se existe caminho é pesquisa_relatorio_publico_caminho; sem liberação, 404.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const corpo = await req.json() as { id?: string; estudo?: string; capas?: string[] }
    if (Array.isArray(corpo.capas)) { // capas (primeira página) só de quem já está no site: o banco filtra
      const ids = corpo.capas.filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))).slice(0, 60)
      const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { data } = await db.rpc('pesquisa_estudo_publico_capas', { p_ids: ids })
      const l = (data ?? []) as { estudo: string; capa: string }[]
      const { data: u } = l.length ? await db.storage.from('pesquisa-acervo').createSignedUrls(l.map((x) => x.capa), 3600) : { data: [] }
      return responder({ capas: Object.fromEntries(l.map((x, i) => [x.estudo, u?.[i]?.signedUrl]).filter((x) => x[1])) })
    }
    const id = corpo.estudo ?? corpo.id
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return responder({ error: 'pedido inválido' }, 400)
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    if (corpo.estudo) {
      const { data: a } = await db.rpc('pesquisa_estudo_publico_arquivo', { p_id: id })
      if (!a) return responder({ error: 'texto não liberado' }, 404)
      const arq = a as { caminho: string; nome: string }, b = db.storage.from('pesquisa-acervo')
      const [ler, baixar] = await Promise.all([b.createSignedUrl(arq.caminho, 300), b.createSignedUrl(arq.caminho, 300, { download: arq.nome })])
      return ler.data?.signedUrl && baixar.data?.signedUrl ? responder({ url: ler.data.signedUrl, baixar: baixar.data.signedUrl }) : responder({ error: 'arquivo não encontrado' }, 404)
    }
    const { data: caminho } = await db.rpc('pesquisa_relatorio_publico_caminho', { p_id: id })
    if (!caminho) return responder({ error: 'relatório não liberado' }, 404)
    const { data } = await db.storage.from('pesquisa-documentos').createSignedUrl(caminho as string, 300)
    return data?.signedUrl ? responder({ url: data.signedUrl }) : responder({ error: 'arquivo não encontrado' }, 404)
  } catch (_) { return responder({ error: 'falha ao abrir' }, 500) }
})
