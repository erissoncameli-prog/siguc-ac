// ── SIGUC Qualidade da Água — Sync Engine ─────────────────────
// Molde de js/brigada-sync.js, simplificado: agua_coletas não tem
// filhos (fauna/participantes do Brigadas) — upload da foto (se
// houver) → resolve a campanha (ano+ordem) → upsert da coleta →
// confirmar. Sem poll de correções: agua_coletas não tem fluxo de
// validação/rejeição como registros_campo.
//
// Idempotência por uuid_cliente (UNIQUE, migration 257b): reenviar não
// duplica nem regrava. Queda de rede não é erro — só recusa do servidor
// aparece para a pessoa, com o motivo (js/agua-campo.js).

let _aSyncRunning = false
const A_RECUSA_ESPERA = 60 * 60e3   // recusada: tenta sozinha de novo no máximo 1 vez por hora

// ── Renovar sessão antes de sincronizar ───────────────────────
// 'ok' | 'sem_sessao' (o servidor encerrou) | 'sem_conexao' (não deu para saber)
async function aSyncGarantirSessao() {
  const r = await aComPrazo(db.auth.getSession(), 15000)
  if (r?.data?.session) return 'ok'
  let guardada = null
  try { guardada = localStorage.getItem(A_SESSAO) } catch (e) { /* sem acesso */ }
  return guardada ? 'sem_conexao' : 'sem_sessao'
}

// ── Teste real de conectividade ───────────────────────────────
// navigator.onLine não é confiável na WebView do app nativo — a única
// fonte de verdade é tentar alcançar o servidor.
async function aSyncTemConexao() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 4000)
    const r = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      method: 'HEAD',
      headers: { apikey: SUPABASE_ANON_KEY },
      cache: 'no-store',
      signal: ctrl.signal,
    })
    clearTimeout(t)
    return r.status < 500
  } catch { return false }
}

// ── Ponto de entrada público ──────────────────────────────────
// Retorna: 'ok' | 'vazio' | 'sem_conexao' | 'sem_sessao' | 'ocupado'
// `manual` = a pessoa tocou em Sincronizar: tenta também as recusadas.
async function aSyncRodar({ manual = false } = {}) {
  if (_aSyncRunning || !db) return 'ocupado'
  _aSyncRunning = true
  try {
    if (await aOfflineDestravar()) aSyncEmitir('fila', {})

    const prontas = await aSyncProntas(manual)
    if (!prontas.length) return 'vazio'
    if (!await aSyncTemConexao()) return 'sem_conexao'

    const sessao = await aSyncGarantirSessao()
    if (sessao !== 'ok') {
      if (sessao === 'sem_sessao') aSyncEmitir('sem-sessao', {})
      return sessao
    }
    const caiu = await aSyncExecutar(prontas)
    if (caiu === 'sessao') aSyncEmitir('sem-sessao', {})
    return caiu ? (caiu === 'sessao' ? 'sem_sessao' : 'sem_conexao') : 'ok'
  } finally {
    _aSyncRunning = false
  }
}

// Fora da vez: a que está aberta para correção e a recusada há menos de uma hora.
async function aSyncProntas(manual) {
  const agora = Date.now()
  return (await aOfflineListarPendentes())
    .filter(r => !r.em_correcao && (manual || !r.recusa || agora - r.recusa.em > A_RECUSA_ESPERA))
    .sort((a, b) => (a.criado_em || '').localeCompare(b.criado_em || ''))
}

// Devolve o que interrompeu ('rede' | 'sessao') ou null. O que sobrou fica na fila, sem aviso de erro.
async function aSyncExecutar(lista) {
  let ok = 0, erros = 0, caiu = null
  aSyncEmitir('sync-start', { total: lista.length })
  for (const reg of lista) {
    const r = await aSyncUm(reg)
    if (r === 'rede' || r === 'sessao') { caiu = r; break }
    if (r === 'ok') ok++
    if (r === 'recusada') erros++
    aSyncEmitir('sync-progresso', { ok, erros, total: lista.length })
  }
  await aOfflinePurgar()
  aSyncEmitir('sync-fim', { ok, erros, total: lista.length, caiu: !!caiu })
  return caiu
}

// ── Resolve (ou cria) a campanha do ano/ordem — UNIQUE(ano,ordem)
// já existe (migration 248). SEM ignoreDuplicates: com ele, o
// PostgREST vira "ON CONFLICT DO NOTHING" e não devolve a linha
// existente no RETURNING (o .select().single() falharia com "no rows"
// sempre que a campanha já existisse — é exatamente o caso comum,
// campanhas de anos passados). O upsert padrão faz DO UPDATE sobre as
// próprias colunas do conflito (no-op de valor, já que reenviamos
// ano/ordem iguais) e SEMPRE devolve a linha.
async function aSyncResolverCampanha(ano, ordem) {
  const { data, error } = await db
    .from('agua_campanhas')
    .upsert({ ano, ordem }, { onConflict: 'ano,ordem' })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

// 'ok' | 'recusada' | 'rede' | 'sessao' | 'pulada' (corrigindo ou descartada enquanto a fila andava)
async function aSyncUm({ uuid_cliente }) {
  const reg = await aOfflinePegar(uuid_cliente, { status: 'enviando' })
  if (!reg) return 'pulada'
  try {
    const campanhaId = await aSyncResolverCampanha(reg.campanha_ano, reg.campanha_ordem)
    const fotoUrl = await aSyncUploadFoto(reg)
    await aSyncGravar(reg, aSyncMontarPayload(reg, campanhaId, fotoUrl))

    await aOfflineMarcar(reg.uuid_cliente, 'confirmado', {
      sincronizado_em: new Date().toISOString(), recusa: null, ultimo_erro: null,
    })
    aSyncEmitir('confirmado', { uuid: reg.uuid_cliente })
    return 'ok'
  } catch (err) {
    console.warn('[agua-sync] erro em', reg.uuid_cliente, err)
    if (aErroDeRede(err) || aErroDeSessao(err)) {
      await aOfflineMarcar(reg.uuid_cliente, 'pendente')
      return aErroDeSessao(err) ? 'sessao' : 'rede'
    }
    const recusa = { motivo: aMotivoRecusa(err), codigo: String(err?.code || ''), em: Date.now() }
    await aOfflineMarcar(reg.uuid_cliente, 'pendente', { recusa, ultimo_erro: null })
    aSyncEmitir('recusada', { uuid: reg.uuid_cliente, motivo: recusa.motivo })
    return 'recusada'
  }
}

// O reenvio nunca passa por cima do que já chegou: a mesa pode ter lançado o laudo nesse
// meio-tempo, e regravar trocaria até o código do frasco (o gatilho do banco gera outro).
async function aSyncGravar(reg, payload) {
  const { data, error } = await db.from('agua_coletas')
    .upsert(payload, { onConflict: 'uuid_cliente', ignoreDuplicates: true })
    .select('id')
  if (error) throw error
  if (data?.length || !reg.corrigido_em) return

  // Já estava no sistema e foi corrigida aqui depois: a correção vale enquanto não há laudo.
  const { uuid_cliente, ...campos } = payload
  if (campos.codigo_amostra == null) delete campos.codigo_amostra
  const r = await db.from('agua_coletas').update(campos)
    .eq('uuid_cliente', uuid_cliente).eq('status', 'aguardando_lab').is('excluido_em', null)
    .select('id')
  if (r.error) throw r.error
  if (!r.data?.length) {
    throw Object.assign(new Error('Esta coleta já está no sistema e o laudo já foi lançado. Peça a correção a quem cuida dos laudos e descarte esta cópia.'), { code: 'AGUA_JA_RECEBIDA' })
  }
}

// base64 data-URL → Blob
function aSyncBase64ParaBlob(dataUrl) {
  const [header, b64] = dataUrl.split(',')
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg'
  const bytes = atob(b64)
  const arr = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

// ── Upload da foto do ponto (bucket privado agua-fotos-campo,
// migration 258) ──────────────────────────────────────────────
async function aSyncUploadFoto(reg) {
  const item = reg.foto_blob
  if (!item) return null
  if (typeof item === 'string' && item.startsWith('http')) return item

  if (reg.foto_enviada) return reg.foto_enviada   // já subiu numa tentativa anterior

  const blob = (typeof item === 'string') ? aSyncBase64ParaBlob(item) : item
  const path = `${reg.uuid_cliente}/foto.${fotoExtDoTipo(blob)}`
  const { error } = await db.storage.from('agua-fotos-campo')
    .upload(path, blob, { upsert: true, contentType: blob.type || 'image/jpeg' })
  if (error) throw error
  const { data: { publicUrl } } = db.storage.from('agua-fotos-campo').getPublicUrl(path)
  await aOfflineMarcar(reg.uuid_cliente, 'enviando', { foto_enviada: publicUrl })
  return publicUrl
}

// ── Monta payload de agua_coletas a partir do registro local ──
// Lista fechada: campo que só existe no aparelho nunca vai ao banco.
const A_SYNC_CAMPOS = ['uuid_cliente', 'ponto_id', 'data_coleta', 'hora_coleta', 'coletor_id', 'equipamento_id',
  'temp_ar', 'temp_amostra', 'ph', 'od', 'turbidez', 'condutividade_eletrica', 'codigo_amostra', 'observacoes']

function aSyncMontarPayload(reg, campanhaId, fotoUrl) {
  const p = Object.fromEntries(A_SYNC_CAMPOS.map(c => [c, reg[c] ?? null]))
  return {
    ...p,
    campanha_id: campanhaId,
    foto_url:    fotoUrl ?? null,
    localizacao: (reg.lat != null && reg.lng != null)
      ? `SRID=4326;POINT(${reg.lng} ${reg.lat})`
      : null,
  }
}

// ── Eventos para a UI ─────────────────────────────────────────
const _aSyncListeners = {}

function aSyncOn(event, fn) {
  if (!_aSyncListeners[event]) _aSyncListeners[event] = []
  _aSyncListeners[event].push(fn)
}

function aSyncEmitir(event, detail) {
  ;(_aSyncListeners[event] || []).forEach(fn => fn(detail))
}

// Tudo o que ainda não chegou ao sistema, inclusive a que está sendo enviada.
async function aSyncContarPendentes() {
  return (await aOfflineListarTodos()).filter(r => r.status !== 'confirmado').length
}

// ── Background Sync via Service Worker ───────────────────────
// Mesma tag 'sync-registros' que pwa/sw.js já escuta (o handler só
// avisa os clientes com BACKGROUND_SYNC — não distingue app; cada app
// reage à mensagem com o próprio *SyncRodar).
async function aSyncRegistrarBackground() {
  if (window.Capacitor) return false
  if (!('serviceWorker' in navigator) || !('SyncManager' in window)) return false
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.sync.register('sync-registros')
    return true
  } catch { return false }
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', ev => {
    if (ev.data?.type === 'BACKGROUND_SYNC') aSyncRodar()
  })
}
