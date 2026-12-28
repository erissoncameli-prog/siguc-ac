// ── SIGUC Biomonitor — IndexedDB (offline durável) ────────────
// DB isolado do app Brigadas. Stores:
//   ninhos       — ninhos_quelonios (principal)
//   transferencias — transferencias_ninho
//   eclosoes     — eclosoes_ninho
//   praias       — cache de praias_monitoramento
//   config       — chave-valor (PIN, dados do monitor, etc.)
// Estados da fila: pendente → enviando → confirmado
// Confirmados retidos 7 dias; pendentes nunca apagados.

const BIO_DB_NAME    = 'siguc_biomonitor_v1'
const BIO_DB_VERSION = 8
let _bioDB = null

// ── Modo treinamento (sandbox) — banco FÍSICO separado ─────────
// A fonte da verdade de "estou treinando?" é o localStorage, nunca o
// IndexedDB: bioOfflineInit() PRECISA decidir qual banco abrir antes
// de qualquer leitura possível — se o flag morasse dentro de um dos
// dois bancos, decidir qual abrir dependeria de já ter aberto um
// deles (referência circular). localStorage não tem esse problema.
//
// Escolha de desenho (em vez de marcar cada registro com um campo
// `treino: true` e filtrar em toda leitura): banco SEPARADO
// (`siguc_biomonitor_treino_v1`, MESMO schema) faz TODAS as ~30
// funções deste arquivo — e as ~15 chamadas de bioOfflineSalvar* em
// js/biomonitor-quelonios.js e js/biomonitor-equipamentos.js —
// funcionarem em treino SEM TOCAR EM NENHUMA DELAS. O ponto único de
// decisão é esta função; nenhum outro lugar do código sabe que existe
// um segundo banco. Mesma disciplina de "um lugar só" do resto do
// projeto (js/frota-consumo.js etc.), aplicada à camada de
// persistência em vez de a uma função de cálculo.
//
// A segunda metade da garantia (o banco de treino nunca é enviado ao
// servidor) está em bioSyncTudo() — js/biomonitor-sync.js.
const BIO_DB_NAME_TREINO = 'siguc_biomonitor_treino_v1'
let _bioDBTreino = null

function _bioEmTreino() {
  try { return localStorage.getItem('siguc_bio_modo_treinamento') === '1' } catch { return false }
}

function bioModoTreinoAtivo() { return _bioEmTreino() }

// ── Inicialização ──────────────────────────────────────────────
function bioOfflineInit() {
  if (_bioEmTreino()) return _bioOfflineInitBanco(BIO_DB_NAME_TREINO, () => _bioDBTreino, db => { _bioDBTreino = db })
  return _bioOfflineInitBanco(BIO_DB_NAME, () => _bioDB, db => { _bioDB = db })
}

function _bioOfflineInitBanco(nome, obterCache, gravarCache) {
  return new Promise((resolve, reject) => {
    const cache = obterCache()
    if (cache) { resolve(cache); return }
    const req = indexedDB.open(nome, BIO_DB_VERSION)
    req.onupgradeneeded = ev => _bioCriarSchema(ev.target.result)
    req.onsuccess = ev => { gravarCache(ev.target.result); resolve(ev.target.result) }
    req.onerror   = ev => reject(ev.target.error)
  })
}

// Schema ÚNICO, usado pelos dois bancos (real e treino) — nunca pode
// divergir entre eles, senão uma tela funcionaria num e quebraria no
// outro.
function _bioCriarSchema(db) {
      if (!db.objectStoreNames.contains('ninhos')) {
        const s = db.createObjectStore('ninhos', { keyPath: 'uuid_cliente' })
        s.createIndex('status',       'status')
        s.createIndex('status_sync',  'status_sync')
        s.createIndex('praia_id',     'praia_id')
        s.createIndex('criado_em',    'criado_em')
      }

      if (!db.objectStoreNames.contains('transferencias')) {
        const t = db.createObjectStore('transferencias', { keyPath: 'uuid_cliente' })
        t.createIndex('ninho_uuid',   'ninho_uuid')
        t.createIndex('status_sync',  'status_sync')
      }

      if (!db.objectStoreNames.contains('eclosoes')) {
        const e = db.createObjectStore('eclosoes', { keyPath: 'uuid_cliente' })
        e.createIndex('ninho_uuid',   'ninho_uuid')
        e.createIndex('status_sync',  'status_sync')
      }

      if (!db.objectStoreNames.contains('praias')) {
        const p = db.createObjectStore('praias', { keyPath: 'id' })
        p.createIndex('uc_id',        'uc_id')
        p.createIndex('programa_id',  'programa_id')
      }

      if (!db.objectStoreNames.contains('config')) {
        db.createObjectStore('config')
      }

      if (!db.objectStoreNames.contains('visitas')) {
        const v = db.createObjectStore('visitas', { keyPath: 'uuid_cliente' })
        v.createIndex('ninho_uuid',  'ninho_uuid')
        v.createIndex('status_sync', 'status_sync')
      }

      if (!db.objectStoreNames.contains('lotes')) {
        const l = db.createObjectStore('lotes', { keyPath: 'uuid_cliente' })
        l.createIndex('ninho_uuid',  'ninho_uuid')
        l.createIndex('status_sync', 'status_sync')
        l.createIndex('status',      'status')
      }

      if (!db.objectStoreNames.contains('solturas')) {
        const s = db.createObjectStore('solturas', { keyPath: 'uuid_cliente' })
        s.createIndex('ninho_uuid',  'ninho_uuid')
        s.createIndex('lote_uuid',   'lote_uuid')
        s.createIndex('status_sync', 'status_sync')
      }

      if (!db.objectStoreNames.contains('bercarios_cache')) {
        const bc = db.createObjectStore('bercarios_cache', { keyPath: 'id' })
        bc.createIndex('status', 'status')
      }

      if (!db.objectStoreNames.contains('ocorrencias')) {
        const oc = db.createObjectStore('ocorrencias', { keyPath: 'uuid_cliente' })
        oc.createIndex('lote_uuid',   'lote_uuid')
        oc.createIndex('status_sync', 'status_sync')
      }

      if (!db.objectStoreNames.contains('descartes')) {
        const d = db.createObjectStore('descartes', { keyPath: 'uuid_cliente' })
        d.createIndex('ninho_uuid',  'ninho_uuid')
        d.createIndex('status_sync', 'status_sync')
      }

      if (!db.objectStoreNames.contains('individuos')) {
        const i = db.createObjectStore('individuos', { keyPath: 'uuid_cliente' })
        i.createIndex('lote_uuid',   'lote_uuid')
        i.createIndex('status_sync', 'status_sync')
        i.createIndex('status',      'status')
      }

      if (!db.objectStoreNames.contains('biometrias_ind')) {
        const bi = db.createObjectStore('biometrias_ind', { keyPath: 'uuid_cliente' })
        bi.createIndex('individuo_uuid', 'individuo_uuid')
        bi.createIndex('status_sync',    'status_sync')
      }

      if (!db.objectStoreNames.contains('cautelas')) {
        const c = db.createObjectStore('cautelas', { keyPath: 'uuid_cliente' })
        c.createIndex('status_sync', 'status_sync')
      }

      if (!db.objectStoreNames.contains('equipamentos_cache')) {
        db.createObjectStore('equipamentos_cache', { keyPath: 'id' })
      }

      if (!db.objectStoreNames.contains('ocorrencias_equipamento')) {
        const oe = db.createObjectStore('ocorrencias_equipamento', { keyPath: 'uuid_cliente' })
        oe.createIndex('status_sync', 'status_sync')
      }
}

// ── Ativar/desativar o modo treinamento ─────────────────────────
// Ativar: lê os caches de referência do banco REAL (praias, berçários,
// equipamentos — dado público do grupo, não pessoal) ANTES de virar a
// chave, e semeia o banco de treino com eles — sem isso o coletor
// abriria o treino sem nenhuma praia pra escolher. É cópia num sentido
// só (real → treino); nunca o inverso.
async function bioModoTreinoAtivar() {
  const [praias, bercarios, equipamentos] = await Promise.all([
    bioOfflineListarPraias(),
    bioOfflineListarBercarios(),
    bioOfflineListarEquipamentos(),
  ])
  try { localStorage.setItem('siguc_bio_modo_treinamento', '1') } catch {}
  // A partir daqui bioOfflineInit() já resolve para o banco de treino.
  if (praias?.length)       await bioOfflineSalvarPraias(praias)
  if (bercarios?.length)    await bioOfflineSalvarBercarios(bercarios)
  if (equipamentos?.length) await bioOfflineSalvarEquipamentos(equipamentos)
}

// Desativar: apaga o banco de treino inteiro (não arrisca deixar lixo
// crescendo num aparelho de campo) e devolve o app ao banco real.
async function bioModoTreinoDesativar() {
  try { localStorage.removeItem('siguc_bio_modo_treinamento') } catch {}
  if (_bioDBTreino) { try { _bioDBTreino.close() } catch {} }
  _bioDBTreino = null
  try { await new Promise((res) => {
    const req = indexedDB.deleteDatabase(BIO_DB_NAME_TREINO)
    req.onsuccess = res; req.onerror = res; req.onblocked = res
  }) } catch {}
}

// ── Config (chave-valor) ───────────────────────────────────────
async function bioOfflineGetConfig(chave) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('config', 'readonly')
    const req = tx.objectStore('config').get(chave)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineSetConfig(chave, valor) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('config', 'readwrite')
    const req = tx.objectStore('config').put(valor, chave)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineDelConfig(chave) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('config', 'readwrite')
    const req = tx.objectStore('config').delete(chave)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

// ── Cache de referência do servidor (praias, berçários, e qualquer
// catálogo futuro do mesmo tipo) ──────────────────────────────
// Diferença de contrato dos demais stores (ninhos, visitas, lotes,
// ocorrências...): aqueles são FILA DE SINCRONIZAÇÃO — chave própria
// do aparelho (uuid_cliente), nunca podem perder um registro criado
// offline ainda não enviado, então só fazem put (merge).
// Já um cache de referência representa uma lista INTEIRA e atual
// vinda do servidor (chave = id do servidor) — o cache local precisa
// virar espelho exato dela, inclusive removendo o que sumiu/foi
// desativado lá. Um put puro nunca limpa o que saiu da lista; por
// isso todo cache de referência deve chamar ESTE helper (clear +
// put na mesma transação, atômico: se algo falhar no meio, a
// transação inteira é abortada e o store fica como estava antes,
// nunca meio vazio) em vez de reimplementar o padrão à mão.
async function bioOfflineSubstituirCacheReferencia(storeName, lista) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction(storeName, 'readwrite')
    const st = tx.objectStore(storeName)
    st.clear()
    lista.forEach(item => st.put(item))
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// ── Praias (cache para uso offline) ───────────────────────────
async function bioOfflineSalvarPraias(lista) {
  return bioOfflineSubstituirCacheReferencia('praias', lista)
}

async function bioOfflineListarPraias(grupoProgramaId) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('praias', 'readonly')
    const req = tx.objectStore('praias').getAll()
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineGetPraia(id) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('praias', 'readonly')
    const req = tx.objectStore('praias').get(id)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

// ── Ninhos ────────────────────────────────────────────────────
async function bioOfflineSalvarNinho(ninho) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ninhos', 'readwrite')
    const req = tx.objectStore('ninhos').put(ninho)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

// Grava vários ninhos numa transação só (pull do servidor: centenas de
// ninhos de uma vez — uma transação por ninho levava segundos no celular).
async function bioOfflineSalvarNinhosLote(ninhos) {
  if (!ninhos?.length) return
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('ninhos', 'readwrite')
    const st = tx.objectStore('ninhos')
    ninhos.forEach(n => st.put(n))
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
    tx.onabort    = () => rej(tx.error)
  })
}

// Guarda no registro de cada ninho o histórico vindo do servidor
// (transferências, visitas, berçário, solturas), para o card mostrar o
// histórico completo offline. Atualiza só os dois campos — nunca o resto
// do registro, que pode ter edição local ainda não enviada. Ninho que não
// está no aparelho é ignorado. `mapa` = { uuid_cliente: [eventos] }.
async function bioOfflineGravarEventosCache(mapa, quando) {
  const uuids = Object.keys(mapa || {})
  if (!uuids.length) return
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('ninhos', 'readwrite')
    const st = tx.objectStore('ninhos')
    uuids.forEach(uuid => {
      const req = st.get(uuid)
      req.onsuccess = () => {
        const n = req.result
        if (!n) return
        n.eventos_cache    = mapa[uuid] || []
        n.eventos_cache_em = quando
        st.put(n)
      }
    })
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
    tx.onabort    = () => rej(tx.error)
  })
}

async function bioOfflineGetNinho(uuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ninhos', 'readonly')
    const req = tx.objectStore('ninhos').get(uuid)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineListarNinhos({ praiaId, praiaAtualId, praiaQualquer, status, statusSync } = {}) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ninhos', 'readonly')
    const req = tx.objectStore('ninhos').getAll()
    req.onsuccess = () => {
      let lista = req.result
      if (praiaId)      lista = lista.filter(n => n.praia_id === praiaId)
      // praia onde incuba agora (com fallback p/ origem em registros antigos)
      if (praiaAtualId) lista = lista.filter(n => (n.praia_atual_id ?? n.praia_id) === praiaAtualId)
      // praia de ORIGEM ou de incubação atual — usado na aba "Ninhos abertos",
      // para o ninho transferido continuar visível na praia onde foi cadastrado
      if (praiaQualquer) lista = lista.filter(n =>
        n.praia_id === praiaQualquer || (n.praia_atual_id ?? n.praia_id) === praiaQualquer)
      if (status)       lista = lista.filter(n => n.status === status)
      if (statusSync)   lista = lista.filter(n => n.status_sync === statusSync)
      lista.sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineNinhosPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ninhos', 'readonly')
    const idx = tx.objectStore('ninhos').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Transferências ────────────────────────────────────────────
async function bioOfflineSalvarTransf(transf) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('transferencias', 'readwrite')
    const req = tx.objectStore('transferencias').put(transf)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineTransfDoNinho(ninhoUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('transferencias', 'readonly')
    const idx = tx.objectStore('transferencias').index('ninho_uuid')
    const req = idx.getAll(ninhoUuid)
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineTransfPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('transferencias', 'readonly')
    const idx = tx.objectStore('transferencias').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Eclosões ──────────────────────────────────────────────────
async function bioOfflineSalvarEclosao(ecl) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('eclosoes', 'readwrite')
    const req = tx.objectStore('eclosoes').put(ecl)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineEclosaoDoNinho(ninhoUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('eclosoes', 'readonly')
    const idx = tx.objectStore('eclosoes').index('ninho_uuid')
    const req = idx.getAll(ninhoUuid)
    req.onsuccess = () => res(req.result[0] ?? null)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineEclosoesPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('eclosoes', 'readonly')
    const idx = tx.objectStore('eclosoes').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Visitas de acompanhamento ─────────────────────────────────
async function bioOfflineSalvarVisita(visita) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('visitas', 'readwrite')
    const req = tx.objectStore('visitas').put(visita)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineVisitasDoNinho(ninhoUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('visitas', 'readonly')
    const idx = tx.objectStore('visitas').index('ninho_uuid')
    const req = idx.getAll(ninhoUuid)
    req.onsuccess = () => {
      const lista = req.result
      lista.sort((a, b) => b.data_visita.localeCompare(a.data_visita))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineVisitasPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('visitas', 'readonly')
    const idx = tx.objectStore('visitas').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Descartes de ovos (com motivo) ────────────────────────────
async function bioOfflineSalvarDescarte(descarte) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('descartes', 'readwrite')
    const req = tx.objectStore('descartes').put(descarte)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineDescartesDoNinho(ninhoUuid, etapa) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('descartes', 'readonly')
    const idx = tx.objectStore('descartes').index('ninho_uuid')
    const req = idx.getAll(ninhoUuid)
    req.onsuccess = () => {
      let lista = req.result ?? []
      if (etapa) lista = lista.filter(d => d.etapa === etapa)
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineDescartesPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('descartes', 'readonly')
    const idx = tx.objectStore('descartes').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// Remove os descartes locais de um ninho numa etapa (usado ao reeditar:
// apaga o conjunto antigo antes de regravar o novo).
async function bioOfflineRemoverDescartesDoNinho(ninhoUuid, etapa) {
  const lista = await bioOfflineDescartesDoNinho(ninhoUuid, etapa)
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('descartes', 'readwrite')
    const st = tx.objectStore('descartes')
    lista.forEach(d => st.delete(d.uuid_cliente))
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

// ── Lotes em berçário ─────────────────────────────────────────
async function bioOfflineSalvarLote(lote) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('lotes', 'readwrite')
    const req = tx.objectStore('lotes').put(lote)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineGetLote(uuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('lotes', 'readonly')
    const req = tx.objectStore('lotes').get(uuid)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineLotesPorStatus(status) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('lotes', 'readonly')
    const idx = tx.objectStore('lotes').index('status')
    const req = idx.getAll(status)
    req.onsuccess = () => {
      const lista = req.result
      lista.sort((a, b) => b.data_entrada.localeCompare(a.data_entrada))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineLotesAtivos() {
  return bioOfflineLotesPorStatus('ativo')
}

async function bioOfflineLotesPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('lotes', 'readonly')
    const idx = tx.objectStore('lotes').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Solturas de filhotes ──────────────────────────────────────
async function bioOfflineSalvarSoltura(sol) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('solturas', 'readwrite')
    const req = tx.objectStore('solturas').put(sol)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineSolturasPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('solturas', 'readonly')
    const idx = tx.objectStore('solturas').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineSolturasDoLote(loteUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('solturas', 'readonly')
    const idx = tx.objectStore('solturas').index('lote_uuid')
    const req = idx.getAll(loteUuid)
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// Todas as solturas dos lotes de um berçário (na temporada informada)
// — histórico completo de quando/quanto/onde os filhotes foram soltos.
async function bioOfflineSolturasDoBercario(bercarioId, temporadaId) {
  const lotes = await bioOfflineLotesDoBercario(bercarioId, temporadaId)
  const porLote = await Promise.all(lotes.map(l => bioOfflineSolturasDoLote(l.uuid_cliente)))
  return porLote.flat().sort((a, b) => (b.data_soltura ?? '').localeCompare(a.data_soltura ?? ''))
}

// ── Berçários (cache do servidor) ─────────────────────────────
async function bioOfflineSalvarBercarios(lista) {
  return bioOfflineSubstituirCacheReferencia('bercarios_cache', lista)
}

async function bioOfflineListarBercarios() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('bercarios_cache', 'readonly')
    const req = tx.objectStore('bercarios_cache').getAll()
    req.onsuccess = () => res(req.result.filter(b => b.status === true))
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineGetBercario(id) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('bercarios_cache', 'readonly')
    const req = tx.objectStore('bercarios_cache').get(id)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

// ── Ocorrências do berçário ────────────────────────────────────
async function bioOfflineSalvarOcorrencia(oc) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias', 'readwrite')
    const req = tx.objectStore('ocorrencias').put(oc)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineOcorrenciasDoLote(loteUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias', 'readonly')
    const idx = tx.objectStore('ocorrencias').index('lote_uuid')
    const req = idx.getAll(loteUuid)
    req.onsuccess = () => {
      const lista = req.result
      lista.sort((a, b) => (b.criado_em ?? '').localeCompare(a.criado_em ?? ''))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineOcorrenciasPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias', 'readonly')
    const idx = tx.objectStore('ocorrencias').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Filhotes individuais do berçário ───────────────────────────
async function bioOfflineSalvarIndividuo(ind) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('individuos', 'readwrite')
    const req = tx.objectStore('individuos').put(ind)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

// Gera e salva N indivíduos numerados 1..qtd para um lote recém-criado.
async function bioOfflineGerarIndividuosDoLote(loteUuid, qtd, monitorId) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx = db.transaction('individuos', 'readwrite')
    const st = tx.objectStore('individuos')
    for (let numero = 1; numero <= qtd; numero++) {
      st.put({
        uuid_cliente: bioUuid(),
        lote_uuid:    loteUuid,
        numero,
        status:       'ativo',
        monitor_id:   monitorId,
        status_sync:  'pendente',
        criado_em:    new Date().toISOString(),
      })
    }
    tx.oncomplete = () => res()
    tx.onerror    = () => rej(tx.error)
  })
}

async function bioOfflineGetIndividuo(uuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('individuos', 'readonly')
    const req = tx.objectStore('individuos').get(uuid)
    req.onsuccess = () => res(req.result ?? null)
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineIndividuosDoLote(loteUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('individuos', 'readonly')
    const idx = tx.objectStore('individuos').index('lote_uuid')
    const req = idx.getAll(loteUuid)
    req.onsuccess = () => {
      const lista = req.result
      lista.sort((a, b) => a.numero - b.numero)
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineIndividuosPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('individuos', 'readonly')
    const idx = tx.objectStore('individuos').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// Todos os lotes (qualquer status) de um berçário físico — usado para
// o "histórico de ninhos" e para agregados no detalhe do berçário.
// temporadaId opcional: quando informado (mesmo null), escopa também
// por temporada — o berçário é reaproveitado ano após ano, e um lote
// esquecido de uma temporada anterior não deve entrar na conta.
async function bioOfflineLotesDoBercario(bercarioId, temporadaId) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('lotes', 'readonly')
    const req = tx.objectStore('lotes').getAll()
    req.onsuccess = () => {
      let lista = req.result.filter(l => l.bercario_id === bercarioId)
      if (temporadaId !== undefined) {
        lista = lista.filter(l => (l.temporada_id ?? null) === (temporadaId ?? null))
      }
      lista.sort((a, b) => a.data_entrada.localeCompare(b.data_entrada))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

// Filhotes de TODOS os lotes de um berçário (na temporada informada),
// num só pool numerado — os animais se misturam fisicamente no
// tanque, não são mais manejados separados por ninho de origem.
async function bioOfflineIndividuosDoBercario(bercarioId, temporadaId) {
  const lotes = await bioOfflineLotesDoBercario(bercarioId, temporadaId)
  const porLote = await Promise.all(lotes.map(l => bioOfflineIndividuosDoLote(l.uuid_cliente)))
  return porLote.flat().sort((a, b) => a.numero - b.numero)
}

// ── Biometria individual ───────────────────────────────────────
async function bioOfflineSalvarBiometriaInd(b) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('biometrias_ind', 'readwrite')
    const req = tx.objectStore('biometrias_ind').put(b)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineBiometriasDoIndividuo(individuoUuid) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('biometrias_ind', 'readonly')
    const idx = tx.objectStore('biometrias_ind').index('individuo_uuid')
    const req = idx.getAll(individuoUuid)
    req.onsuccess = () => {
      const lista = req.result
      lista.sort((a, b) => (b.data_medicao + (b.hora_medicao || '')).localeCompare(a.data_medicao + (a.hora_medicao || '')))
      res(lista)
    }
    req.onerror = () => rej(req.error)
  })
}

async function bioOfflineBiometriasIndPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('biometrias_ind', 'readonly')
    const idx = tx.objectStore('biometrias_ind').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Contagem de itens pendentes ────────────────────────────────
async function bioOfflineContarPendentes() {
  const [n, t, e, v, l, s, oc, ind, bi] = await Promise.all([
    bioOfflineNinhosPendentes(),
    bioOfflineTransfPendentes(),
    bioOfflineEclosoesPendentes(),
    bioOfflineVisitasPendentes(),
    bioOfflineLotesPendentes(),
    bioOfflineSolturasPendentes(),
    bioOfflineOcorrenciasPendentes(),
    bioOfflineIndividuosPendentes(),
    bioOfflineBiometriasIndPendentes(),
  ])
  const erros = await bioOfflineTodosComErro()
  const interrompidos = await bioOfflineInterrompidos()
  return n.length + t.length + e.length + v.length + l.length + s.length + oc.length
    + ind.length + bi.length + erros.length + interrompidos.length
}

// Stores com fila de sync (label amigável do tipo de registro)
const _BIO_STORES_SYNC = {
  ninhos: 'Ninho', transferencias: 'Transferência', eclosoes: 'Eclosão',
  visitas: 'Visita', lotes: 'Berçário', solturas: 'Soltura', ocorrencias: 'Ocorrência',
  individuos: 'Filhote', biometrias_ind: 'Biometria individual',
}

// Registros em 'enviando': o envio começou e o app não viu o fim (fechado no
// meio, celular desligado). Quem decide o que fazer com eles é
// bioSyncRecuperarInterrompidos (js/biomonitor-sync.js), que pergunta ao
// servidor antes. Contam no número da Fila: ainda não se sabe se chegaram.
async function bioOfflineInterrompidos() {
  const db = await bioOfflineInit()
  const out = []
  for (const store of [...Object.keys(_BIO_STORES_SYNC), 'cautelas', 'ocorrencias_equipamento']) {
    if (!db.objectStoreNames.contains(store)) continue
    const itens = await new Promise((res) => {
      const req = db.transaction(store, 'readonly').objectStore(store).index('status_sync').getAll('enviando')
      req.onsuccess = () => res(req.result || [])
      req.onerror   = () => res([])
    })
    itens.forEach(item => out.push({ store, item }))
  }
  return out
}

// O que ainda não foi confirmado num store: a cópia que vem do servidor não
// pode passar por cima (o envio pendente seria perdido sem aviso).
async function bioOfflineNaoEnviados(store) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll()
    req.onsuccess = () => res(new Set((req.result || [])
      .filter(x => x.status_sync && x.status_sync !== 'confirmado').map(x => x.uuid_cliente)))
    req.onerror   = () => rej(req.error)
  })
}

// Varre todos os stores e devolve os registros marcados como 'erro'
// (falharam 3+ vezes), com o tipo e o motivo — para a tela de Fila.
async function bioOfflineTodosComErro() {
  const db = await bioOfflineInit()
  const out = []
  for (const store of Object.keys(_BIO_STORES_SYNC)) {
    if (!db.objectStoreNames.contains(store)) continue
    const items = await new Promise((res) => {
      const tx  = db.transaction(store, 'readonly')
      const req = tx.objectStore(store).getAll()
      req.onsuccess = () => res((req.result || []).filter(x => x.status_sync === 'erro'))
      req.onerror   = () => res([])
    })
    items.forEach(it => out.push({ store, tipo: _BIO_STORES_SYNC[store], item: it }))
  }
  return out
}

// Reenfileira todos os registros em 'erro' (volta a 'pendente').
async function bioOfflineReenfileirarErros() {
  const erros = await bioOfflineTodosComErro()
  for (const { store, item } of erros) await bioOfflineReenfileirar(store, item.uuid_cliente)
  return erros.length
}

// ── Atualizar status_sync de um item ──────────────────────────
// `envioEm` = a hora que vai gravada no servidor (`sincronizado_em`). É por ela
// que se sabe, depois de uma interrupção, se foi ESTE envio que chegou.
async function bioOfflineAtualizarSync(store, uuid, novoStatus, serverId, envioEm) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction(store, 'readwrite')
    const st  = tx.objectStore(store)
    const req = st.get(uuid)
    req.onsuccess = () => {
      const item = req.result
      if (!item) { res(); return }
      item.status_sync   = novoStatus
      if (serverId) item.server_id = serverId
      if (envioEm)  item.envio_em  = envioEm
      if (novoStatus === 'confirmado') {
        item.sincronizado_em = new Date().toISOString()
        item.sync_erro = null            // limpa erro anterior ao confirmar
        item.sync_tentativas = 0
      }
      st.put(item)
      tx.oncomplete = () => res()
    }
    req.onerror = () => rej(req.error)
  })
}

// Marca um registro que falhou no envio: guarda o motivo e conta as
// tentativas. Após 3 falhas vira 'erro' (para de tentar sozinho e fica
// visível na fila com o motivo + "tentar de novo"); antes disso volta a
// 'pendente' e o sync tenta de novo (recupera falha passageira). NUNCA
// lança — o chamador segue para o próximo registro.
async function bioOfflineMarcarErroSync(store, uuid, motivo) {
  const db = await bioOfflineInit()
  return new Promise((res) => {
    const tx  = db.transaction(store, 'readwrite')
    const st  = tx.objectStore(store)
    const req = st.get(uuid)
    req.onsuccess = () => {
      const item = req.result
      if (!item) { res(); return }
      item.sync_tentativas = (item.sync_tentativas || 0) + 1
      item.sync_erro       = String(motivo || 'falha no envio').slice(0, 300)
      item.status_sync     = item.sync_tentativas >= 3 ? 'erro' : 'pendente'
      st.put(item)
      tx.oncomplete = () => res()
    }
    req.onerror = () => res()
  })
}

// Reenfileira um registro em 'erro' (botão "tentar de novo"): volta a
// 'pendente' e zera o contador de tentativas.
async function bioOfflineReenfileirar(store, uuid) {
  const db = await bioOfflineInit()
  return new Promise((res) => {
    const tx  = db.transaction(store, 'readwrite')
    const st  = tx.objectStore(store)
    const req = st.get(uuid)
    req.onsuccess = () => {
      const item = req.result
      if (!item) { res(); return }
      item.status_sync = 'pendente'
      item.sync_tentativas = 0
      st.put(item)
      tx.oncomplete = () => res()
    }
    req.onerror = () => res()
  })
}

// ── Limpar confirmados antigos (> 7 dias) ──────────────────────
const BIO_LIMPEZA_BASE_TRABALHO = ['ninhos', 'lotes', 'individuos']

// Filtra a lista de candidatos à limpeza deixando só o que pertence a uma
// temporada que NÃO é a atual. Filhote segue o lote dele (só sai se o lote
// já não está mais no aparelho).
async function _bioOfflineSoForaDaTemporada(nome, candidatos) {
  if (!candidatos.length) return []
  const t = await bioOfflineGetConfig('temporada_atual').catch(() => null)
  if (!t?.id) return []
  const foraDaTemporada = i => {
    if (i.temporada_id) return i.temporada_id !== t.id
    const d = i.data_encontro || i.data_entrada
    if (!d || !t.data_inicio) return false
    return d < t.data_inicio
  }
  if (nome !== 'individuos') return candidatos.filter(foraDaTemporada)
  const db = await bioOfflineInit()
  const lotes = await new Promise(res => {
    const req = db.transaction('lotes', 'readonly').objectStore('lotes').getAll()
    req.onsuccess = () => res(req.result)
    req.onerror   = () => res(null)
  })
  if (!lotes) return []
  const lotesNoAparelho = new Set(lotes.map(l => l.uuid_cliente))
  return candidatos.filter(i => i.lote_uuid && !lotesNoAparelho.has(i.lote_uuid))
}

async function bioOfflineLimparConfirmados() {
  const db     = await bioOfflineInit()
  const limite = new Date(Date.now() - 7 * 86400 * 1000).toISOString()
  const stores = ['ninhos', 'transferencias', 'eclosoes', 'visitas', 'lotes', 'solturas', 'ocorrencias', 'descartes', 'individuos', 'biometrias_ind', 'cautelas', 'ocorrencias_equipamento']
  let removidos = 0

  for (const nome of stores) {
    const lista = await new Promise((res, rej) => {
      const tx  = db.transaction(nome, 'readonly')
      const idx = tx.objectStore(nome).index('status_sync')
      const req = idx.getAll('confirmado')
      req.onsuccess = () => res(req.result)
      req.onerror   = () => rej(req.error)
    })
    let antigos = lista.filter(i => (i.sincronizado_em ?? '') < limite)
    // Ninhos, lotes e filhotes são a BASE DE TRABALHO do monitor em campo
    // (eclosão, visita, berçário saem deles), não registros de envio. Antes
    // eram apagados 7 dias depois do sync — e o pull do servidor os gravava
    // com a data do sync ORIGINAL, então o ninho baixado era apagado na mesma
    // sincronização: a aba "Abertos" offline ficava vazia. Agora só sai o que
    // é de OUTRA temporada; sem temporada conhecida, nada sai.
    if (BIO_LIMPEZA_BASE_TRABALHO.includes(nome)) {
      antigos = await _bioOfflineSoForaDaTemporada(nome, antigos)
    }
    for (const item of antigos) {
      await new Promise((res, rej) => {
        const tx  = db.transaction(nome, 'readwrite')
        const req = tx.objectStore(nome).delete(item.uuid_cliente)
        req.onsuccess = () => res()
        req.onerror   = () => rej(req.error)
      })
      removidos++
    }
  }
  return removidos
}

// ── Quota de armazenamento ─────────────────────────────────────
async function bioOfflineQuota() {
  if (!navigator.storage?.estimate) return null
  const e = await navigator.storage.estimate()
  return {
    usado: e.usage ?? 0,
    total: e.quota ?? 0,
    pct: e.quota ? Math.round((e.usage / e.quota) * 100) : 0,
  }
}

async function bioOfflinePersistir() {
  if (!navigator.storage?.persist) return false
  const ok = await navigator.storage.persist()
  await bioOfflineSetConfig('persistencia_concedida', ok)
  return ok
}

// ── PIN (hash SHA-256 simples) ─────────────────────────────────
async function bioOfflinePinHash(pin) {
  const buf = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode('bio:' + pin)
  )
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function bioOfflineSetPin(pin) {
  await bioOfflineSetConfig('pin_hash', await bioOfflinePinHash(pin))
}

async function bioOfflineVerificarPin(pin) {
  const hash    = await bioOfflinePinHash(pin)
  const salvo   = await bioOfflineGetConfig('pin_hash')
  return hash === salvo
}

async function bioOfflineTemPin() {
  const h = await bioOfflineGetConfig('pin_hash')
  return !!h
}

// ── Zerar fila (suporte à Config → Zerar fila) ────────────────
async function bioOfflineZerarFila() {
  const db     = await bioOfflineInit()
  const stores = ['ninhos', 'transferencias', 'eclosoes', 'visitas', 'lotes', 'solturas', 'ocorrencias', 'descartes', 'individuos', 'biometrias_ind', 'cautelas', 'ocorrencias_equipamento']
  for (const nome of stores) {
    await new Promise((res, rej) => {
      const tx  = db.transaction(nome, 'readwrite')
      const req = tx.objectStore(nome).clear()
      req.onsuccess = () => res()
      req.onerror   = () => rej(req.error)
    })
  }
}

// ── Cautelas de equipamento ─────────────────────────────────────
async function bioOfflineSalvarCautela(cautela) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('cautelas', 'readwrite')
    const req = tx.objectStore('cautelas').put(cautela)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineListarCautelas() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('cautelas', 'readonly')
    const req = tx.objectStore('cautelas').getAll()
    req.onsuccess = () => res((req.result || []).sort((a, b) => b.criado_em.localeCompare(a.criado_em)))
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineCautelasPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('cautelas', 'readonly')
    const idx = tx.objectStore('cautelas').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── Cache de equipamentos disponíveis (referência, mesmo padrão de praias) ──
async function bioOfflineSalvarEquipamentos(lista) {
  return bioOfflineSubstituirCacheReferencia('equipamentos_cache', lista)
}

async function bioOfflineListarEquipamentos() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('equipamentos_cache', 'readonly')
    const req = tx.objectStore('equipamentos_cache').getAll()
    req.onsuccess = () => res(req.result || [])
    req.onerror   = () => rej(req.error)
  })
}

// ── Ocorrências de equipamento (dano/defeito/extravio/perda) ────
async function bioOfflineSalvarOcorrenciaEquipamento(ocorrencia) {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias_equipamento', 'readwrite')
    const req = tx.objectStore('ocorrencias_equipamento').put(ocorrencia)
    req.onsuccess = () => res()
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineListarOcorrenciasEquipamento() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias_equipamento', 'readonly')
    const req = tx.objectStore('ocorrencias_equipamento').getAll()
    req.onsuccess = () => res((req.result || []).sort((a, b) => b.criado_em.localeCompare(a.criado_em)))
    req.onerror   = () => rej(req.error)
  })
}

async function bioOfflineOcorrenciasEquipamentoPendentes() {
  const db = await bioOfflineInit()
  return new Promise((res, rej) => {
    const tx  = db.transaction('ocorrencias_equipamento', 'readonly')
    const idx = tx.objectStore('ocorrencias_equipamento').index('status_sync')
    const req = idx.getAll('pendente')
    req.onsuccess = () => res(req.result)
    req.onerror   = () => rej(req.error)
  })
}

// ── UUID v4 ────────────────────────────────────────────────────
function bioUuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}
