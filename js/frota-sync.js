// ── SIGUC Frota — Sync Engine ──────────────────────────────────
// Fila de ações do motorista (saída, chegada, viagem avulsa,
// abastecimento, comunicado de defeito).
//
// TUDO entra na fila antes de ir para a rede (fRegistrarAcao), com ou
// sem sinal: se o app fechar no meio do envio, o registro está guardado.
//
// Todas as RPCs de destino são idempotentes por uuid_cliente
// (migrations 173, 175, 193 e 198): reenviar uma ação já aplicada
// devolve o registro existente, sem erro e sem repetir efeito. Isso é
// o que impede a "pílula envenenada" — a ação que COMMITOU no
// servidor mas cuja resposta se perdeu no caminho, e que antes ficava
// reenviando para sempre porque a RPC recusava a transição repetida.
//
// Para o que a idempotência não cobre — erro de regra de negócio que
// nunca vai passar (leitura de hodômetro menor que a última, veículo
// errado, janela de 120 min) — existe o limite de tentativas com
// backoff: depois de F_MAX_TENTATIVAS o item vai para
// `falha_permanente`, sai do laço de reenvio e aparece na tela de
// fila do app com o motivo, para o motorista descartar ou tentar de
// novo por conta própria.

// QUEDA DE REDE NÃO É RECUSA (fcpErroDeRede): não conta tentativa.
// Antes, cinco quedas num sinal ruim jogavam fora um
// registro que estava certo.

const F_MAX_TENTATIVAS = 5
// Espera antes da próxima tentativa, por número de falhas acumuladas.
const F_BACKOFF_MS = [60e3, 2 * 60e3, 5 * 60e3, 15 * 60e3, 60 * 60e3]

// Prazos: sem eles um fetch pendurado (sinal que existe mas não anda)
// deixava a sincronização "rodando" até fechar o app.
const F_PRAZO_RPC_MS  = 25e3
const F_PRAZO_FOTO_MS = 60e3
function _fComLimite(promessa, ms) {
  let t
  return Promise.race([
    Promise.resolve(promessa),
    new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error('Tempo esgotado'), { code: 'PRAZO' })), ms) }),
  ]).finally(() => clearTimeout(t))
}

const F_RPC = {
  checkout: 'frota_viagem_saida', checkin: 'frota_viagem_chegada', abrir_direta: 'frota_viagem_avulsa',
  abastecimento: 'frota_registrar_abastecimento', defeito: 'frota_reportar_defeito',
}

let _fSyncRunning = false
const _fEmVoo = new Set()

// ── Renovar sessão antes de sincronizar (mesmo problema do Brigadas:
// PWA no iOS suspende autoRefreshToken em background) ────────────
async function fSyncGarantirSessao() {
  try {
    const { data: { session } } = await db.auth.getSession()
    if (!session) return 'sem_sessao'
    const expiresAt = (session.expires_at ?? 0) * 1000
    if (Date.now() > expiresAt - 5 * 60 * 1000) {
      const { error } = await db.auth.refreshSession()
      if (error) { console.warn('[frota-sync] refresh falhou:', error.message); return 'refresh_falhou' }
    }
    return 'ok'
  } catch (e) {
    console.warn('[frota-sync] garantirSessao:', e.message)
    return 'refresh_falhou'
  }
}

// ── Teste real de conectividade (navigator.onLine não é confiável) ─
async function fSyncTemConexao() {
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

// ── Ponto de entrada público ───────────────────────────────────
async function fSyncRodar() {
  if (_fSyncRunning || !db) return 'ocupado'
  _fSyncRunning = true
  try {
    // Destrava o que ficou em 'enviando' de uma execução interrompida
    // (app fechado no meio do envio) antes de montar a lista.
    await fOfflineRecuperarEnviando(_fEmVoo)

    // Há pendentes mas nenhuma pronta (no castigo ou esperando outra):
    // não vale acordar a rede.
    if (!await fOfflineProximaPronta(new Set())) return 'vazio'
    if (!await fSyncTemConexao()) return 'sem_conexao'

    const sessao = await fSyncGarantirSessao()
    if (sessao === 'sem_sessao') {
      fSyncEmitir('erro', { uuid: null, err: 'Sessão expirada — faça login novamente' })
      return 'sem_sessao'
    }

    return await fSyncExecutar()
  } finally {
    _fSyncRunning = false
  }
}

// Uma por vez, relendo a fila a cada passo: confirmar a saída libera a
// chegada na mesma rodada, e o que for feito durante o envio entra junto.
async function fSyncExecutar() {
  const tentadas = new Set()
  let ok = 0, erros = 0, desistiu = 0, caiu = false
  fSyncEmitir('sync-start', {})
  for (let acao; (acao = await fOfflineProximaPronta(tentadas));) {
    tentadas.add(acao.uuid_cliente)
    const r = await fSyncUma(acao)
    if (r.situacao === 'ok') ok++
    else if (r.situacao === 'falha_permanente') desistiu++
    // Caiu de vez: para. Ainda há sinal (uma foto grande que não subiu a
    // tempo): as outras não esperam por ela.
    else if (r.situacao === 'rede') { if (!await fSyncTemConexao()) { caiu = true; break } }
    else erros++
  }
  await fOfflinePurgar()
  fSyncEmitir('sync-fim', { ok, erros, desistiu, caiu })
  return caiu ? 'sem_conexao' : 'ok'
}

// base64 data-URL → Blob (upload após recuperar do IndexedDB)
function fSyncBase64ParaBlob(dataUrl) {
  const [header, b64] = dataUrl.split(',')
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg'
  const bytes = atob(b64)
  const arr = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

// Sobe um arquivo, tolerando o caso "já está lá".
//
// As políticas dos buckets do Frota permitem INSERT ao motorista ativo,
// mas UPDATE só a quem tem pode_editar('frota') — que o motorista não
// tem. Com upsert, reenviar para um caminho que já existe vira UPDATE e
// é NEGADO. Isso acontece quando o upload commitou no Storage mas a
// resposta se perdeu: o objeto está lá, o cliente não soube, e toda
// tentativa seguinte batia na política e a ação nunca sincronizava.
//
// Aqui o caminho é determinístico (uuid da ação + qual foto), então se
// o upload falhar basta conferir se o objeto já existe e reaproveitar a
// URL. Só relança o erro quando o arquivo realmente não subiu.
async function fSyncUploadOuRecuperar(bucket, path, blob, rotulo) {
  const { error } = await _fComLimite(db.storage
    .from(bucket)
    .upload(path, blob, { upsert: false, contentType: blob.type ?? 'image/jpeg' }), F_PRAZO_FOTO_MS)

  if (error) {
    const barra = path.lastIndexOf('/')
    const pasta = path.slice(0, barra)
    const nome  = path.slice(barra + 1)
    let existe = false
    try {
      const { data } = await _fComLimite(db.storage.from(bucket).list(pasta), F_PRAZO_RPC_MS)
      existe = (data || []).some(o => o.name === nome)
    } catch (e) { /* sem rede/sem permissão de listagem: cai no throw abaixo */ }
    if (!existe) {
      throw new Error(`Falha no upload da foto (${rotulo}): ${error.message || error.error || JSON.stringify(error)}`)
    }
  }

  const { data: { publicUrl } } = db.storage.from(bucket).getPublicUrl(path)
  return publicUrl
}

// Upload de uma foto do abastecimento (cupom/hodômetro) para o Storage.
// Usado tanto pelo caminho online direto (frota-app.html) quanto pelo
// sync da fila offline — dataUrl já vem em base64 (evita Blob detachment
// em iOS/PWA, mesmo motivo da conversão em brigada-offline.js).
async function fSyncUploadFotoAbastecimento(dataUrl, uuidCliente, qual) {
  const blob = fSyncBase64ParaBlob(dataUrl)
  const ext  = blob.type?.includes('png') ? 'png' : blob.type?.includes('webp') ? 'webp' : 'jpg'
  return fSyncUploadOuRecuperar('frota-abastecimentos', `${uuidCliente}/${qual}.${ext}`, blob, qual)
}

// Upload de uma foto do comunicado de defeito (bucket frota-manutencao,
// migration 194) — mesmo molde de fSyncUploadFotoAbastecimento.
async function fSyncUploadFotoDefeito(dataUrl, uuidCliente, indice) {
  const blob = fSyncBase64ParaBlob(dataUrl)
  const ext  = blob.type?.includes('png') ? 'png' : blob.type?.includes('webp') ? 'webp' : 'jpg'
  return fSyncUploadOuRecuperar('frota-manutencao', `${uuidCliente}/${indice}.${ext}`, blob, `foto ${indice + 1}`)
}

// Sobe as fotos do checklist e devolve as URLs para dentro do
// p_inspecao. As fotos vêm indexadas pela POSIÇÃO do item
// ({ '0': dataUrl, '3': dataUrl }), que é como o app as guarda — assim
// o sync casa cada URL de volta no item certo sem depender de id.
// Reaproveita o bucket frota-manutencao, que é o destino natural: o
// item reprovado vira comunicado de defeito.
//
// `jaEnviadas` permite ao reenvio pular o que já subiu (mesma lição da
// Fase 2: repetir upload no mesmo caminho vira UPDATE e é negado ao
// motorista).
async function fSubirFotosInspecao(payload, fotos, uuidCliente, jaEnviadas) {
  const enviadas = { ...(jaEnviadas || {}) }
  const base = uuidCliente || payload.p_uuid_cliente || _fUuid()
  for (const idx of Object.keys(fotos)) {
    if (!enviadas[idx]) {
      enviadas[idx] = await fSyncUploadFotoDefeito(fotos[idx], `insp-${base}`, Number(idx))
    }
    if (payload.p_inspecao?.itens?.[Number(idx)]) {
      payload.p_inspecao.itens[Number(idx)].foto_url = enviadas[idx]
    }
  }
  return enviadas
}

// Sobe as fotos que faltam e chama a RPC. Lança o erro como veio.
// `aoSubir(enviadas)` grava o que já subiu: reenviar a mesma foto para o
// mesmo caminho vira UPDATE, que o Storage nega ao motorista.
async function fEnviarAcao(acao, aoSubir) {
  const enviadas = { ...(acao.fotos_enviadas || {}) }
  const payload = JSON.parse(JSON.stringify(acao.payload))
  const f = acao.fotos || {}
  const subiu = async () => { if (aoSubir) await aoSubir(enviadas) }

  if (FCP_TIPOS_VIAGEM.includes(acao.tipo)) {
    if (!payload.p_ocorrido_em) payload.p_ocorrido_em = acao.criado_em // guardada por versão antiga do app
    if (f.inspecao) {
      enviadas.inspecao = await fSubirFotosInspecao(payload, f.inspecao, acao.uuid_cliente, enviadas.inspecao)
      await subiu()
    }
  } else if (acao.tipo === 'abastecimento') {
    for (const qual of ['cupom', 'hodometro']) {
      if (f[qual] && !enviadas[qual]) { enviadas[qual] = await fSyncUploadFotoAbastecimento(f[qual], acao.uuid_cliente, qual); await subiu() }
    }
    payload.p_foto_cupom_url = enviadas.cupom ?? null
    payload.p_foto_hodometro_url = enviadas.hodometro ?? null
  } else if (acao.tipo === 'defeito' && f.lista?.length) {
    enviadas.lista = enviadas.lista || []
    for (let i = 0; i < f.lista.length; i++) {
      if (!enviadas.lista[i]) { enviadas.lista[i] = await fSyncUploadFotoDefeito(f.lista[i], acao.uuid_cliente, i); await subiu() }
    }
    payload.p_fotos_urls = enviadas.lista
  }

  const rpc = F_RPC[acao.tipo]
  if (!rpc) throw new Error('Tipo de ação desconhecido: ' + acao.tipo)
  const r = await _fComLimite(db.rpc(rpc, payload), F_PRAZO_RPC_MS)
  if (r.error) throw (r.status ? Object.assign(r.error, { status: r.status }) : r.error)
}

// → { situacao: 'ok' | 'erro' | 'rede' | 'falha_permanente' | 'recusado', erro }
// 'recusado' só no envio direto (quem tocou no botão ainda está com o
// formulário aberto): sai da fila e o motivo volta para a tela.
async function fSyncUma(acao, ctx = {}) {
  if (!db) return { situacao: 'rede' }
  _fEmVoo.add(acao.uuid_cliente)
  let enviadas = acao.fotos_enviadas || null
  try {
    await fOfflineMarcar(acao.uuid_cliente, 'enviando')
    await fEnviarAcao(acao, async e => {
      enviadas = { ...e }
      await fOfflineMarcar(acao.uuid_cliente, 'enviando', { fotos_enviadas: enviadas })
    })
    await fOfflineMarcar(acao.uuid_cliente, 'confirmado', {
      sincronizado_em: new Date().toISOString(), erro: null, fotos_enviadas: enviadas, fotos: null,
    })
    fSyncEmitir('confirmado', { uuid: acao.uuid_cliente, tipo: acao.tipo })
    return { situacao: 'ok' }
  } catch (e) {
    const msg = e.message || 'Erro ao sincronizar'
    if (fcpErroDeRede(e)) {
      await fOfflineMarcar(acao.uuid_cliente, 'pendente', { fotos_enviadas: enviadas })
      return { situacao: 'rede', erro: msg }
    }
    if (ctx.direto) {
      await fOfflineDescartar(acao.uuid_cliente)
      return { situacao: 'recusado', erro: msg }
    }
    const tentativas = (acao.tentativas || 0) + 1
    if (tentativas >= F_MAX_TENTATIVAS) {
      await fOfflineMarcar(acao.uuid_cliente, 'falha_permanente', { erro: msg, tentativas, proxima_tentativa: null, fotos_enviadas: enviadas })
      fSyncEmitir('falha-permanente', { uuid: acao.uuid_cliente, tipo: acao.tipo, err: msg })
      return { situacao: 'falha_permanente', erro: msg }
    }
    const espera = F_BACKOFF_MS[Math.min(tentativas - 1, F_BACKOFF_MS.length - 1)]
    await fOfflineMarcar(acao.uuid_cliente, 'pendente', {
      erro: msg, tentativas, fotos_enviadas: enviadas,
      proxima_tentativa: new Date(Date.now() + espera).toISOString(),
    })
    fSyncEmitir('erro', { uuid: acao.uuid_cliente, err: msg, tentativas })
    return { situacao: 'erro', erro: msg }
  } finally {
    _fEmVoo.delete(acao.uuid_cliente)
  }
}

// ── Porta única dos botões do app ──────────────────────────────
// Guarda e tenta enviar por alguns segundos. A pessoa nunca espera mais
// que o prazo: passou, o registro segue pela fila.
//   enviado   chegou ao servidor
//   guardado  está no aparelho e vai sozinho
//   recusado  o servidor não aceita: `erro` explica, nada ficou na fila
//   perdido   nem guardou nem enviou (aparelho sem espaço): manter a tela aberta
const F_ESPERA_BOTAO_MS = 10e3
async function fRegistrarAcao(tipo, payload, fotos) {
  let acao
  try {
    acao = await fOfflineEnfileirar(tipo, payload, fotos)
  } catch (e) {
    console.error('[frota] não foi possível guardar no aparelho:', e)
    aeRegistrar(e, 'frota-sync.js')
    try {
      await fEnviarAcao({ uuid_cliente: payload.p_uuid_cliente, tipo, payload, fotos, criado_em: new Date().toISOString() })
      return { situacao: 'enviado' }
    } catch (e2) {
      return fcpErroDeRede(e2)
        ? { situacao: 'perdido', erro: 'Não deu para guardar no celular nem enviar. Libere espaço no aparelho e tente de novo.' }
        : { situacao: 'recusado', erro: e2.message }
    }
  }
  fSyncEmitir('guardado', { uuid: acao.uuid_cliente, tipo })
  if (!navigator.onLine || _fSyncRunning || fcpBloqueio(acao, await fOfflineListarAcoes())) {
    fSyncRodar()
    return { situacao: 'guardado' }
  }
  const ctx = { direto: true }
  const r = await Promise.race([
    fSyncUma(acao, ctx),
    new Promise(res => setTimeout(() => { ctx.direto = false; res({ situacao: 'rede' }) }, F_ESPERA_BOTAO_MS)),
  ])
  if (r.situacao === 'ok') return { situacao: 'enviado' }
  if (r.situacao === 'recusado') return r
  return { situacao: 'guardado' }
}

// ── Barramento de eventos simples ──────────────────────────────
const _fSyncListeners = {}
function fSyncOn(event, fn) {
  (_fSyncListeners[event] ??= []).push(fn)
}
function fSyncEmitir(event, detail) {
  (_fSyncListeners[event] || []).forEach(fn => { try { fn(detail) } catch (e) { console.error(e) } })
}
