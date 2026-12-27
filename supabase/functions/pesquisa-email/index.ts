// ── SIGUC-AC · Edge Function: pesquisa-email ─────────────────
// Envia e-mails transacionais via Resend API para todas as
// interações do sistema com o pesquisador.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Allowlist de origens via env ALLOWED_ORIGINS (separadas por vírgula).
// Sem a env, mantém '*' para não quebrar o ambiente atual.
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',').map(o => o.trim()).filter(Boolean)

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Vary': 'Origin',
}

function aplicarCors(req: Request) {
  if (!ALLOWED.length) { CORS['Access-Control-Allow-Origin'] = '*'; return }
  const origin = req.headers.get('origin') ?? ''
  CORS['Access-Control-Allow-Origin'] = ALLOWED.includes(origin) ? origin : ALLOWED[0]
}

const RESEND_KEY     = Deno.env.get('RESEND_API_KEY') ?? ''
const FROM_EMAIL     = Deno.env.get('EMAIL_FROM')     ?? 'noreply@siguc.sema.ac.gov.br'
const FROM_NAME      = 'Sigabio · SEMA/AC'
const BASE_URL       = Deno.env.get('BASE_URL')       ?? 'https://siguc.sema.ac.gov.br'

// ── Templates de e-mail ──────────────────────────────────────

function wrapLayout(titulo: string, corpo: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${titulo}</title></head>
<body style="margin:0;padding:0;background:#F4EFE6;font-family:'DM Sans',Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F4EFE6;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
        <!-- Header -->
        <tr><td style="background:#0A1A0F;border-radius:12px 12px 0 0;padding:24px 32px">
          <div style="font-family:Georgia,serif;font-size:24px;font-weight:700;color:#F0CB6A;letter-spacing:-.02em">Sigabio</div>
          <div style="font-size:11px;color:#9CA3AF;letter-spacing:.08em;text-transform:uppercase;margin-top:2px">Gestão Ambiental e Biodiversidade · SEMA/AC</div>
        </td></tr>
        <!-- Body -->
        <tr><td style="background:#fff;padding:32px;border-radius:0 0 12px 12px">
          ${corpo}
          <hr style="border:none;border-top:1px solid #F3F4F6;margin:28px 0">
          <p style="font-size:11px;color:#9CA3AF;margin:0;line-height:1.6">
            Este é um e-mail automático do Sigabio — Gestão Ambiental e Biodiversidade do Acre.<br>
            Secretaria de Estado do Meio Ambiente · Rua Benjamin Constant, nº 856 — Centro, Rio Branco/AC<br>
            CEP 69900-160 · Seg–Sex 7h–14h · <a href="mailto:sema.gabin@gmail.com" style="color:#52B788">sema.gabin@gmail.com</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
}

function h2(t: string) {
  return `<h2 style="font-size:20px;font-weight:800;color:#0A1A0F;margin:0 0 16px">${t}</h2>`
}
function p(t: string) {
  return `<p style="font-size:14px;color:#374151;line-height:1.7;margin:0 0 12px">${t}</p>`
}
function btn(label: string, url: string) {
  return `<a href="${url}" style="display:inline-block;margin:12px 0 20px;padding:12px 28px;background:#52B788;color:#fff;font-weight:700;font-size:14px;border-radius:8px;text-decoration:none">${label}</a>`
}
function info(label: string, valor: string) {
  return `<tr>
    <td style="padding:8px 12px;font-size:12px;font-weight:700;color:#374151;background:#F9FAFB;border-radius:4px;width:160px">${label}</td>
    <td style="padding:8px 12px;font-size:12px;color:#6B7280">${valor}</td>
  </tr>`
}
function infoTable(linhas: string[]) {
  return `<table cellpadding="0" cellspacing="4" style="width:100%;margin:12px 0">${linhas.join('')}</table>`
}

type Dados = Record<string, string>
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const data = (v?: string | null) => v ? String(v).slice(0, 10).split('-').reverse().join('/') : ''

// evento da fila → [assunto, título, texto, rótulo do botão]. O motivo e os documentos ficam no portal, atrás do login.
const AVISOS: Record<string, (d: Dados) => [string, string, string, string]> = {
  submissao: d => ['Pedido recebido', 'Recebemos o seu pedido de pesquisa', `Guarde o número do processo: <strong>${d.numero}</strong>. Ainda não é autorização: espere a decisão antes de ir a campo.`, 'Acompanhar o pedido'],
  complementacao: d => ['Falta documento no seu pedido', 'Precisamos que você corrija ou envie algo', `Veja no portal o que falta e responda${d.prazo ? ` até <strong>${d.prazo}</strong>` : ''}. Sem resposta no prazo, o pedido é arquivado.`, 'Ver o que falta'],
  triagem_aprovada: () => ['Documentos aceitos', 'Os documentos foram aceitos', 'O pedido segue para os pareceres técnicos e depois para a decisão da Diretoria. Você não precisa fazer nada agora.', 'Acompanhar o pedido'],
  termo_pendente: d => ['Pesquisa autorizada: falta o termo', 'A sua pesquisa foi autorizada', `Falta o Termo de Compromisso assinado por toda a equipe e pelo responsável da instituição${d.prazo_etapa ? `, até <strong>${d.prazo_etapa}</strong>` : ''}. A autorização só é emitida depois dele.`, 'Enviar o termo'],
  autorizacao_negada: d => ['Decisão sobre o seu pedido', 'O pedido de pesquisa foi negado', d.etapa === 'manifestacao' ? `Leia a justificativa no portal. Você pode se manifestar até <strong>${d.prazo_etapa}</strong>.` : 'A decisão é definitiva. A justificativa está no portal.', 'Ler a decisão'],
  aap_emitida: d => ['Autorização emitida', 'A sua autorização foi emitida', `Autorização <strong>${d.aap_numero}</strong>, válida até <strong>${d.validade}</strong>. Leve uma cópia a campo.`, 'Baixar a autorização'],
  relatorio_solicitado: d => ['Relatório da pesquisa', 'Entregue o relatório da pesquisa', `${d.prazo_etapa ? `O próximo prazo é <strong>${d.prazo_etapa}</strong>. ` : ''}Com relatório vencido não é possível pedir nova pesquisa.`, 'Enviar o relatório'],
  relatorio_exigencia: () => ['Relatório devolvido para correção', 'O relatório precisa de correção', 'Veja no portal o que corrigir e envie de novo.', 'Ver o que corrigir'],
  ida_respondida: () => ['Resposta sobre a ida a campo', 'A UC respondeu sobre a sua ida a campo', 'Veja a resposta no portal antes de sair. Leve a credencial de cada pessoa.', 'Ver a resposta'],
  encerrada: () => ['Pesquisa encerrada', 'A sua pesquisa foi encerrada', 'Todos os relatórios foram aprovados. Obrigado por contribuir com as Unidades de Conservação do Acre.', 'Ver o processo'],
}

function montar(evento: string, d: Dados) {
  const [assunto, titulo, texto, rotulo] = AVISOS[evento](d)
  return { assunto: `[Sigabio] ${d.numero}: ${assunto}`, html: wrapLayout(titulo, `${h2(titulo)}${p(`Olá, ${d.nome}.`)}${p(texto)}${infoTable([info('Pesquisa', d.titulo), info('UC', d.uc || 'A definir')])}
    ${btn(rotulo, `${BASE_URL}/pages/pesquisa-status.html?token=${encodeURIComponent(d.token)}`)}`) }
}

// ── Envio via Resend ─────────────────────────────────────────

async function enviarEmail(para: string, assunto: string, html: string): Promise<{ id?: string; erro?: string }> {
  if (!RESEND_KEY) return { erro: 'RESEND_API_KEY não configurada' }

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_EMAIL}>`, to: [para], subject: assunto, html }),
  })

  if (!resp.ok) {
    const err = await resp.text()
    return { erro: `Resend ${resp.status}: ${err}` }
  }

  const data = await resp.json()
  return { id: data.id }
}

// ── Handler ───────────────────────────────────────────────────

// Só recebe o id de um e-mail que JÁ está na fila (quem põe na fila é o banco). Destinatário, texto e pesquisa saem do
// banco, nunca do pedido: por isso não depende de segredo, e chamar de fora não envia nada que já não fosse sair.
serve(async (req) => {
  aplicarCors(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  try {
    const { email_log_id } = await req.json() as { email_log_id?: string }
    if (!email_log_id) return responder({ error: 'email_log_id obrigatório' }, 400)
    if (!RESEND_KEY) return responder({ erro: 'RESEND_API_KEY não configurada' })   // fica na fila até a chave existir
    const { data: log } = await db.from('pesquisa_emails').select('*').eq('id', email_log_id).in('status', ['pendente', 'erro']).maybeSingle()
    if (!log) return responder({ error: 'nada a enviar' }, 404)
    const { data: q } = await db.from('pesquisas').select('*, uc:unidades_conservacao(nome)').eq('id', log.pesquisa_id).maybeSingle()
    if (!q || q.resultado === 'teste' || !AVISOS[log.evento]) return responder({ error: 'evento sem texto' }, 400)
    // reserva antes de enviar: duas chamadas ao mesmo tempo não mandam dois e-mails
    const { data: reservado } = await db.from('pesquisa_emails').update({ status: 'enviado', enviado_em: new Date().toISOString(), erro: null })
      .eq('id', log.id).eq('status', log.status).select('id')
    if (!reservado?.length) return responder({ error: 'já em envio' }, 409)
    const m = montar(log.evento, {
      numero: esc(q.numero_processo), titulo: esc(q.titulo), nome: esc(q.pesquisador_nome), uc: esc(q.uc?.nome), token: q.token_publico ?? '',
      aap_numero: esc(q.aap_numero), validade: data(q.aap_validade), prazo: data(q.complementacao_prazo), prazo_etapa: data(q.prazo_etapa), etapa: q.etapa,
    })
    const r = await enviarEmail(log.destinatario, m.assunto, m.html)
    await db.from('pesquisa_emails').update(r.erro ? { status: 'erro', erro: r.erro, enviado_em: null } : { resend_id: r.id ?? null }).eq('id', log.id)
    return responder(r)
  } catch (err) {
    return responder({ error: (err as Error).message }, 500)
  }
})
