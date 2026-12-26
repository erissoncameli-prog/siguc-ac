// ── SIGUC Frota — IndexedDB (offline durável) ──────────────────
// Fila de ações do motorista (saída, chegada, viagem avulsa, abastecimento,
// defeito), não de documentos. A avulsa cria a viagem com id = uuid do
// aparelho (migration 406), então as ações seguintes já a referenciam.
// Ordem, dependência e o efeito da fila na tela: js/frota-campo.js.
//
// A fila tem DONO (usuario_id): em celular compartilhado, o registro de
// um motorista nunca é enviado, listado ou apagado na conta de outro.

const F_DB_NAME    = 'siguc_frota_v1'
const F_DB_VERSION = 1
let _fDb = null
let _fUsuarioId = null
function fOfflineUsuario(id) { _fUsuarioId = id || null }
// Ação gravada antes desta versão não tem dono: é de quem está usando.
const _fMinha = a => !a.usuario_id || !_fUsuarioId || a.usuario_id === _fUsuarioId

function fOfflineInit() {
  return new Promise((resolve, reject) => {
    if (_fDb) { resolve(_fDb); return }
    const req = indexedDB.open(F_DB_NAME, F_DB_VERSION)

    req.onupgradeneeded = ev => {
      const db = ev.target.result

      // Fila de ações pendentes (checkout/checkin/abrir_direta)
      if (!db.objectStoreNames.contains('acoes')) {
        const s = db.createObjectStore('acoes', { keyPath: 'uuid_cliente' })
        s.createIndex('status', 'status')
        s.createIndex('criado_em', 'criado_em')
      }

      // Configurações do app (última lista de viagens cacheada, etc.)
      if (!db.objectStoreNames.contains('config')) {
        db.createObjectStore('config')
      }
    }

    const abriu = ev => {
      const con = _fDb = ev.target.result // na abertura há mais de um pedido junto: cada conexão fecha a si mesma
      con.onversionchange = () => { con.close(); if (_fDb === con) _fDb = null }
      resolve(con)
    }
    req.onsuccess = abriu
    req.onerror   = ev => {
      if (ev.target.error?.name !== 'VersionError') { reject(ev.target.error); return }
      // Banco criado por uma versão mais nova do app que foi desfeita (js/frota-atualiza.js): abre como está. Por isso uma
      // versão nova do banco só pode ACRESCENTAR.
      const como = indexedDB.open(F_DB_NAME)
      como.onsuccess = abriu
      como.onerror   = e => reject(e.target.error)
    }
  })
}

// ── Config (chave-valor) ──────────────────────────────────────
async function fOfflineGetConfig(chave) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('config', 'readonly')
    const req = tx.objectStore('config').get(chave)
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

async function fOfflineSetConfig(chave, valor) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('config', 'readwrite')
    const req = tx.objectStore('config').put(valor, chave)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function fOfflineApagarConfig(chave) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('config', 'readwrite')
    tx.objectStore('config').delete(chave)
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// ── Última lista vinda do servidor ─────────────────────────────
// `salvo_em` é a hora em que a lista foi PEDIDA: é o que diz à projeção
// se uma ação já confirmada está ou não dentro dela. A lista de outro
// motorista (celular compartilhado) é ignorada.
async function fOfflineGuardarViagens(lista, pedidaEm) {
  return fOfflineSetConfig('viagens_cache', { lista, salvo_em: pedidaEm })
}
async function fOfflineViagensGuardadas(motoristaId) {
  const c = await fOfflineGetConfig('viagens_cache')
  if (!c?.lista || c.lista.some(v => v.motorista_id && v.motorista_id !== motoristaId)) return { lista: [], salvo_em: null }
  return c
}

// ── Rascunhos: o que foi digitado e ainda não virou registro ────
// Sobrevive a fechar a janela, trocar de aba e fechar o app. Um por
// pessoa e por formulário; vale 24 horas.
const F_RASCUNHO_VALE_MS = 24 * 3600e3
const _fChaveRascunho = nome => `rascunho:${_fUsuarioId || '-'}:${nome}`
async function fRascunhoSalvar(nome, dados) {
  try { await fOfflineSetConfig(_fChaveRascunho(nome), { dados, em: Date.now() }) } catch (e) { console.warn('[frota] rascunho', e) }
}
async function fRascunhoLer(nome) {
  try {
    const r = await fOfflineGetConfig(_fChaveRascunho(nome))
    if (!r) return null
    if (Date.now() - r.em > F_RASCUNHO_VALE_MS) { await fRascunhoApagar(nome); return null }
    return r.dados
  } catch (e) { return null }
}
async function fRascunhoApagar(nome) {
  try { await fOfflineApagarConfig(_fChaveRascunho(nome)) } catch (e) { /* melhor esforço */ }
}

// ── Fila de ações ───────────────────────────────────────────────
// Precisa ser um uuid de verdade em qualquer WebView: é gravado em coluna
// uuid e vira o id da viagem avulsa.
function _fUuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// tipo: 'checkout' | 'checkin' | 'abrir_direta' | 'abastecimento'
// fotos (só usado por 'abastecimento'): { cupom, hodometro } em base64
// data-URL — sobem para o Storage no sync, antes da chamada da RPC.
//
// Estados: pendente → enviando → confirmado, e pendente →
// falha_permanente quando o servidor recusa a ação repetidas vezes
// (ver F_MAX_TENTATIVAS em frota-sync.js). `falha_permanente` existe
// para a fila não ficar reenviando para sempre uma ação que o servidor
// nunca vai aceitar — o motorista vê o motivo na tela de fila e
// descarta.
async function fOfflineEnfileirar(tipo, payload, fotos) {
  const db = await fOfflineInit()
  const acao = {
    uuid_cliente: payload.p_uuid_cliente || _fUuid(),
    usuario_id: _fUsuarioId,
    ordem: 0,
    tipo,
    payload,
    fotos: fotos || null,
    fotos_enviadas: null,   // URLs já no Storage (não re-upar no reenvio)
    status: 'pendente',
    tentativas: 0,
    proxima_tentativa: null, // ISO; enquanto estiver no futuro, o sync pula
    criado_em: new Date().toISOString(),
  }
  return new Promise((res, rej) => {
    // O contador e a ação na MESMA transação: dois toques seguidos nunca
    // recebem a mesma posição.
    const tx  = db.transaction(['acoes', 'config'], 'readwrite')
    const cfg = tx.objectStore('config')
    const get = cfg.get('fila_ordem')
    get.onsuccess = () => {
      acao.ordem = (get.result || 0) + 1
      cfg.put(acao.ordem, 'fila_ordem')
      tx.objectStore('acoes').put(acao)
    }
    tx.oncomplete = () => res(acao)
    tx.onerror    = () => rej(tx.error)
    tx.onabort    = () => rej(tx.error || new Error('Sem espaço no aparelho'))
  })
}

// Tudo o que é meu, na ordem em que foi feito (qualquer estado).
async function fOfflineListarAcoes() {
  const db = await fOfflineInit()
  const todas = await new Promise((res, rej) => {
    const req = db.transaction('acoes', 'readonly').objectStore('acoes').getAll()
    req.onsuccess = () => res(req.result || [])
    req.onerror   = () => rej(req.error)
  })
  return fcpOrdenar(todas.filter(_fMinha))
}
async function fOfflineListarPendentes() {
  return (await fOfflineListarAcoes()).filter(a => a.status === 'pendente' || a.status === 'enviando')
}
async function fOfflineListarFalhas() {
  return (await fOfflineListarAcoes()).filter(a => a.status === 'falha_permanente')
}

// A próxima a enviar: pendente, fora do castigo, sem ninguém à frente
// segurando (fcpBloqueio) e que ainda não foi tentada nesta rodada.
async function fOfflineProximaPronta(jaTentadas) {
  const agora = new Date().toISOString()
  const todas = await fOfflineListarAcoes()
  return todas.find(a => a.status === 'pendente' && !jaTentadas.has(a.uuid_cliente)
    && (!a.proxima_tentativa || a.proxima_tentativa <= agora) && !fcpBloqueio(a, todas)) || null
}

// Descarta UMA ação (usada no botão da tela de fila para itens em
// falha permanente) — diferente de fOfflineZerarFila, que limpa tudo.
async function fOfflineDescartar(uuid_cliente) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('acoes', 'readwrite')
    tx.objectStore('acoes').delete(uuid_cliente)
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// Volta um item de falha_permanente para a fila (botão "tentar de
// novo"), zerando o contador e o backoff. `medida` corrige a leitura do
// medidor recusada, mantendo a hora em que o registro foi feito.
async function fOfflineReenfileirar(uuid_cliente, medida) {
  const extra = { tentativas: 0, proxima_tentativa: null, erro: null }
  if (medida != null) {
    const a = (await fOfflineListarAcoes()).find(x => x.uuid_cliente === uuid_cliente)
    if (a) extra.payload = { ...a.payload, p_medida: medida }
  }
  return fOfflineMarcar(uuid_cliente, 'pendente', extra)
}

// Destrava ações presas em 'enviando' — o app foi fechado (ou o SO
// matou a aba) no meio de um envio. Sem isso o item não aparece nem
// como pendente nem como falha: some da fila e nunca mais é tentado.
// Seguro porque as RPCs são idempotentes por uuid_cliente: se o envio
// tinha chegado ao servidor, a nova tentativa só devolve o registro.
// `emVoo` = envios que ESTE app ainda está esperando: não mexer neles.
async function fOfflineRecuperarEnviando(emVoo) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('acoes', 'readwrite')
    const st  = tx.objectStore('acoes')
    const req = st.index('status').openCursor(IDBKeyRange.only('enviando'))
    req.onsuccess = ev => {
      const c = ev.target.result
      if (!c) return
      if (!emVoo || !emVoo.has(c.value.uuid_cliente)) st.put({ ...c.value, status: 'pendente', proxima_tentativa: null })
      c.continue()
    }
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

async function fOfflineContarPendentes() {
  const pend = await fOfflineListarPendentes()
  return pend.length
}

async function fOfflineContarFalhas() {
  const f = await fOfflineListarFalhas()
  return f.length
}

async function fOfflineMarcar(uuid_cliente, status, extra = {}) {
  const db = await fOfflineInit()
  return new Promise((res, rej) => {
    const tx    = db.transaction('acoes', 'readwrite')
    const store = tx.objectStore('acoes')
    const get   = store.get(uuid_cliente)
    get.onsuccess = () => {
      if (!get.result) { res(); return }
      store.put({ ...get.result, status, ...extra })
    }
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// ── Purga: remove confirmados com > 7 dias ────────────────────
async function fOfflinePurgar() {
  const db     = await fOfflineInit()
  const limite = new Date(Date.now() - 7 * 86400 * 1000).toISOString()
  return new Promise((res, rej) => {
    const tx  = db.transaction('acoes', 'readwrite')
    const req = tx.objectStore('acoes').index('status').openCursor(IDBKeyRange.only('confirmado'))
    req.onsuccess = ev => {
      const c = ev.target.result
      if (!c) return
      if (c.value.sincronizado_em && c.value.sincronizado_em < limite) c.delete()
      c.continue()
    }
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// ── Zera a MINHA fila (Config → "Zerar fila") ─────────────────
async function fOfflineZerarFila() {
  const db = await fOfflineInit()
  const minhas = await fOfflineListarAcoes()
  return new Promise((res, rej) => {
    const tx = db.transaction('acoes', 'readwrite')
    minhas.forEach(a => tx.objectStore('acoes').delete(a.uuid_cliente))
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}
