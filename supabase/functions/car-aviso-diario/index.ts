// ═══════════════════════════════════════════════════════════
// SIGUC-AC · Edge Function — e-mail diário de CAR novo na UC
// (Fase 3 de docs/car/plano-alerta-car-novo.md, migration 379)
//
// Só esvazia a fila car_sicar_avisos_email: um e-mail por pessoa por
// foto do SICAR, com todas as UCs dela (a gestora de 4 UCs recebe um
// só). O conteúdo vem PRONTO das notificações que o banco gravou
// (car_sicar_avisar) — nenhuma regra de análise aqui.
//
// LGPD: sem nome nem CPF/CNPJ de titular. Só código do CAR (público no
// SICAR), área, município e a classificação.
//
// Cron: car-aviso-email (migration 379), de hora em hora, só quando há
// pendência. Chamar à toa não faz nada (fila vazia). {"seco": true}
// confere a configuração sem enviar.
// ═══════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const RESEND_KEY   = Deno.env.get('RESEND_API_KEY') ?? ''
const SITE         = Deno.env.get('PUBLIC_URL') ?? 'https://siguc-ac.vercel.app'
const MAX_TENTATIVAS = 5

const db = createClient(SUPABASE_URL, SUPABASE_SRK)

const CLASSE: Record<string, string> = { alta: 'Chance alta', media: 'Chance média', baixa: 'Chance baixa' }
// Cor só reforça o texto (o rótulo vai sempre junto).
const CLASSE_COR: Record<string, string> = { alta: '#B91C1C', media: '#B45309', baixa: '#4B5563' }
const RELACAO: Record<string, string> = {
  mesmo_desenho: 'Mesmo desenho de outro CAR', desenho_retificado: 'Desenho de outro CAR, com ajustes',
  parte_de_outro: 'Parte de outro CAR', sobreposicao: 'Sobrepõe outro CAR', sem_relacao: 'Desenho novo',
}

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
function num(v: unknown, casas = 2): string {
  if (v === null || v === undefined || v === '' || !isFinite(Number(v))) return '—'
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

function blocoUC(n: any): string {
  const cars: any[] = Array.isArray(n.meta?.cars) ? n.meta.cars : []
  const canc: any[] = Array.isArray(n.meta?.cancelados) ? n.meta.cancelados : []
  const link = `${SITE}/pages/relatorios.html?uc=${encodeURIComponent(n.uc_id)}&novos=1#car`
  const td = 'padding:7px 8px;border-bottom:1px solid #E5E7EB;vertical-align:top'
  const linhas = cars.map(c => `<tr>
      <td style="${td};font-family:Consolas,monospace;font-size:11px;word-break:break-all">${esc(c.cod)}
        <div style="font-family:Arial,sans-serif;color:#6B7280;font-size:11px">${esc(c.municipio || '—')} · ${esc(c.tipo || '—')}</div></td>
      <td style="${td};text-align:right;white-space:nowrap">${num(c.area_na_uc_ha)} ha
        <div style="color:#6B7280;font-size:11px">${c.pct_imovel_na_uc != null ? num(c.pct_imovel_na_uc, 0) + '% do imóvel' : ''}</div></td>
      <td style="${td}"><strong style="color:${CLASSE_COR[c.classe] || '#374151'}">${esc(CLASSE[c.classe] || c.classe)}</strong>
        <div style="color:#6B7280;font-size:11px">${esc(RELACAO[c.relacao] || '')}</div></td>
      <td style="${td};color:#374151;font-size:12px">${esc(c.motivo || '')}</td>
    </tr>`).join('')
  return `<h3 style="font-size:15px;margin:20px 0 4px">${esc(n.uc?.nome || 'Unidade de conservação')}</h3>
    <p style="color:#374151;font-size:13px;margin:0 0 8px">${esc(n.mensagem)}</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr style="text-align:left;color:#6B7280;font-size:11px;text-transform:uppercase">
        <th style="padding:0 8px 6px">CAR</th><th style="padding:0 8px 6px;text-align:right">Na UC</th>
        <th style="padding:0 8px 6px">Redeclaração</th><th style="padding:0 8px 6px">Motivo principal</th>
      </tr></thead><tbody>${linhas}</tbody></table>
    ${canc.length ? `<p style="color:#6B7280;font-size:12px;margin:8px 0 0">${canc.length} CAR(s) desta UC cancelado(s) no mesmo período.</p>` : ''}
    <p style="margin:10px 0 0"><a href="${link}" style="color:#1F4E2C;font-weight:700">Abrir no relatório CAR na UC</a></p>`
}

function montarHtml(notifs: any[], dataTxt: string): string {
  return `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:760px;color:#111827">
    <h2 style="font-size:17px;margin:0 0 4px">CAR novo na unidade de conservação — ${esc(dataTxt)}</h2>
    <p style="color:#6B7280;font-size:12.5px;margin:0 0 6px">Sigabio · Departamento de Unidades de Conservação (SEMA-AC)</p>
    <p style="font-size:13px;margin:0 0 4px">A foto diária do SICAR encontrou inscrição nova de CAR dentro da UC.
      Para cada imóvel, o sistema compara o desenho com os CARs anteriores e estima a chance de ser
      <strong>redeclaração de um CAR cancelado</strong>. É sinal a conferir, não conclusão.</p>
    ${notifs.map(blocoUC).join('')}
    <p style="color:#9CA3AF;font-size:11px;margin-top:18px;line-height:1.5">
      O SICAR não publica a data do cancelamento: a data que aparece é a observada pela foto diária do Sigabio
      (ou "desconhecida", para cancelamentos anteriores a ela). Nome e documento do titular não vão por e-mail —
      consulte no sistema.<br>
      Mensagem automática do Sigabio. Também disponível no Painel do Gestor.</p>
  </div>`
}

Deno.serve(async (req) => {
  try {
    const corpo = await req.json().catch(() => ({}))
    const { data: fila, error } = await db.from('car_sicar_avisos_email')
      .select('id, execucao_id, destinatario_id, notificacoes, tentativas, criado_em')
      .is('enviado_em', null).lt('tentativas', MAX_TENTATIVAS).order('criado_em').limit(30)
    if (error) throw error

    if (corpo?.seco) {
      return Response.json({ ok: true, seco: true, resend: !!RESEND_KEY, pendentes: fila?.length ?? 0 })
    }
    if (!fila?.length) return Response.json({ ok: true, enviados: 0 })
    if (!RESEND_KEY) return Response.json({ ok: false, motivo: 'sem-resend-key', pendentes: fila.length }, { status: 500 })

    let enviados = 0
    const erros: string[] = []
    for (const item of fila) {
      try {
        const [{ data: u, error: eu }, { data: notifs, error: en }] = await Promise.all([
          db.from('usuarios').select('email, ativo').eq('id', item.destinatario_id).single(),
          db.from('notificacoes').select('id, uc_id, mensagem, meta, criado_em, uc:unidades_conservacao(nome)').in('id', item.notificacoes),
        ])
        if (eu) throw eu
        if (en) throw en
        if (!u?.email || !u.ativo) throw new Error('destinatário sem e-mail ou inativo')
        if (!notifs?.length) throw new Error('notificações não encontradas')

        const dataTxt = new Date(item.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Rio_Branco' })
        const totalCars = notifs.reduce((s: number, n: any) => s + (n.meta?.cars?.length ?? 0), 0)
        const altas = notifs.reduce((s: number, n: any) => s + (n.meta?.cars ?? []).filter((c: any) => c.classe === 'alta').length, 0)
        const assunto = `[Sigabio] CAR novo na UC — ${totalCars} imóvel(is)${altas ? `, ${altas} com chance alta de redeclaração` : ''} — ${dataTxt}`

        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Sigabio Unidades de Conservação <alertas@siguc.sema.ac.gov.br>',
            to: [u.email],
            subject: assunto,
            html: montarHtml(notifs, dataTxt),
          }),
        })
        if (!r.ok) throw new Error(`Resend HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`)
        await db.from('car_sicar_avisos_email').update({ enviado_em: new Date().toISOString(), erro: null }).eq('id', item.id)
        enviados++
      } catch (e) {
        const msg = (e as Error)?.message ?? String(e)
        erros.push(msg)
        await db.from('car_sicar_avisos_email')
          .update({ tentativas: (item.tentativas ?? 0) + 1, erro: msg.slice(0, 500) }).eq('id', item.id)
      }
    }
    return Response.json({ ok: erros.length === 0, enviados, falhas: erros.length, erros: erros.slice(0, 5) })
  } catch (err) {
    return Response.json({ ok: false, erro: (err as Error).message }, { status: 500 })
  }
})
