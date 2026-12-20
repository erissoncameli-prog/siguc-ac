// ── SIGUC-AC · Projetos do Mapa das UCs — app de campo: fila de envio ──
// (WebGIS, etapa 7d, docs/mapa-ucs/plano-webgis.md)
//
// Cada anotação escrita no aparelho vai por projeto_diario_campo (migration 376), idempotente por
// uuid_cliente — mandar de novo nunca duplica. Erro do banco no formato 'projeto: texto' é de
// CONTEÚDO (sem acesso, texto curto…): a anotação vai para `erro`, com o texto, e continua no
// aparelho. Qualquer outro erro (rede, sessão) deixa a anotação `pendente` e a próxima rodada
// tenta de novo. Nada aqui apaga anotação.

let _pcSyncRodando = false

function pcSyncEmitir(tipo, detalhe) {
  try { window.dispatchEvent(new CustomEvent('projeto-campo-sync', { detail: Object.assign({ tipo }, detalhe || {}) })) } catch (_) { }
}

// navigator.onLine mente (Wi-Fi sem internet, dados desligados): pergunta ao servidor
async function pcSyncTemConexao() {
  if (typeof SUPABASE_URL === 'undefined' || !SUPABASE_URL || !navigator.onLine) return false
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 4000)
    const r = await fetch(`${SUPABASE_URL}/rest/v1/`, { method: 'HEAD', headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store', signal: ctrl.signal })
    clearTimeout(t)
    return r.status < 500
  } catch (_) { return false }
}

async function pcSyncGarantirSessao() {
  try {
    const { data: { session } } = await db.auth.getSession()
    if (!session) return false
    if (Date.now() > (session.expires_at || 0) * 1000 - 5 * 60 * 1000) {
      const { error } = await db.auth.refreshSession()
      if (error) return false
    }
    return true
  } catch (_) { return false }
}

// 'projeto: texto' → texto (erro de conteúdo); outro erro → null
function pcSyncErroConteudo(e) {
  const m = String((e && (e.message || e.error_description)) || e || '')
  const r = m.match(/projeto:\s*(.*)$/s)
  return r ? r[1] : null
}

async function pcSyncEnviarNota(n) {
  const { error } = await db.rpc('projeto_diario_campo', {
    p_projeto: n.projeto_id, p_item: n.item_id || null, p_texto: n.texto,
    p_lat: n.lat ?? null, p_lng: n.lng ?? null, p_precisao: n.precisao_m ?? null,
    p_registrado_em: n.registrado_em, p_uuid: n.uuid_cliente,
  })
  if (error) throw error
}

// Envia o que está pendente (e o que deu erro de conteúdo, só se `tambemErros`).
async function pcSyncRodar({ tambemErros = false } = {}) {
  if (_pcSyncRodando) return { enviadas: 0, pulou: true }
  _pcSyncRodando = true
  let enviadas = 0, erros = 0
  try {
    if (!(await pcSyncTemConexao()) || !(await pcSyncGarantirSessao())) return { enviadas, erros, offline: true }
    const fila = (await pcListarNotas()).filter(n => n.estado === 'pendente' || n.estado === 'enviando' || (tambemErros && n.estado === 'erro'))
      .sort((a, b) => String(a.registrado_em).localeCompare(String(b.registrado_em)))
    for (const n of fila) {
      n.estado = 'enviando'; await pcSalvarNota(n); pcSyncEmitir('nota', { uuid: n.uuid_cliente })
      try {
        await pcSyncEnviarNota(n)
        n.estado = 'enviada'; n.enviada_em = new Date().toISOString(); n.erro = null; enviadas++
      } catch (e) {
        const conteudo = pcSyncErroConteudo(e)
        if (conteudo) { n.estado = 'erro'; n.erro = conteudo; erros++ }
        else { n.estado = 'pendente'; n.erro = null; await pcSalvarNota(n); pcSyncEmitir('nota', { uuid: n.uuid_cliente }); break }
      }
      await pcSalvarNota(n); pcSyncEmitir('nota', { uuid: n.uuid_cliente })
    }
    return { enviadas, erros }
  } finally {
    _pcSyncRodando = false
    pcSyncEmitir('fim', { enviadas, erros })
  }
}

// Baixa de novo o detalhe de um projeto já levado (itens, diário). Sem rede: false.
async function pcSyncAtualizarProjeto(id) {
  if (!(await pcSyncTemConexao()) || !(await pcSyncGarantirSessao())) return false
  const { data, error } = await db.rpc('projeto_detalhe', { p_projeto: id })
  if (error || !data || !data.projeto) throw error || new Error('projeto não encontrado')
  await pcSalvarProjeto(data)
  return true
}
