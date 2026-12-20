// ── SIGUC-AC · Projetos do Mapa das UCs — app de campo: armazenamento no aparelho ──
// (WebGIS, etapa 7d, docs/mapa-ucs/plano-webgis.md)
//
// IndexedDB próprio do app (pages/projeto-campo.html). Três stores:
//   config    → chave-valor (usuário, PIN, último pacote de projetos)
//   projetos  → o projeto levado para o campo: o detalhe inteiro do servidor
//               (projeto_detalhe: itens com o desenho, diário, pessoas), keyPath id
//   notas     → anotação escrita no aparelho, keyPath uuid_cliente. `estado`:
//               pendente → (enviando) → enviada | erro
//
// Nada aqui apaga anotação que não foi enviada. Anotação enviada sai depois de 60 dias
// (o servidor já tem a cópia). Tirar um projeto do aparelho só é possível sem anotação
// pendente dele (a tela confere).

const PC_DB_NOME = 'siguc_projetos_v1'
const PC_DB_VERSAO = 1
let _pcDb = null

function pcOfflineInit() {
  if (_pcDb) return Promise.resolve(_pcDb)
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PC_DB_NOME, PC_DB_VERSAO)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('config')) d.createObjectStore('config')
      if (!d.objectStoreNames.contains('projetos')) d.createObjectStore('projetos', { keyPath: 'id' })
      if (!d.objectStoreNames.contains('notas')) {
        const n = d.createObjectStore('notas', { keyPath: 'uuid_cliente' })
        n.createIndex('projeto_id', 'projeto_id')
      }
    }
    req.onsuccess = () => { _pcDb = req.result; resolve(_pcDb) }
    req.onerror = () => reject(req.error)
  })
}

function pcOfflinePersistir() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist() } catch (_) { }
}

function _pcTx(store, modo, fn) {
  return pcOfflineInit().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(store, modo)
    const st = tx.objectStore(store)
    let res
    const r = fn(st)
    if (r && 'onsuccess' in r) r.onsuccess = () => { res = r.result }
    tx.oncomplete = () => resolve(res)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  }))
}

function pcGetConfig(chave) { return _pcTx('config', 'readonly', st => st.get(chave)) }
function pcSetConfig(chave, valor) { return _pcTx('config', 'readwrite', st => st.put(valor, chave)) }

// ── projetos levados ao campo ───────────────────────────────────────────
function pcSalvarProjeto(det) {
  const reg = { id: det.projeto.id, detalhe: det, baixado_em: new Date().toISOString() }
  return _pcTx('projetos', 'readwrite', st => st.put(reg)).then(() => reg)
}
function pcProjeto(id) { return _pcTx('projetos', 'readonly', st => st.get(id)) }
function pcListarProjetos() { return _pcTx('projetos', 'readonly', st => st.getAll()).then(l => (l || []).sort((a, b) => String(b.baixado_em).localeCompare(String(a.baixado_em)))) }
function pcTirarProjeto(id) { return _pcTx('projetos', 'readwrite', st => st.delete(id)) }

// ── anotações ───────────────────────────────────────────────────────────
function pcSalvarNota(n) { return _pcTx('notas', 'readwrite', st => st.put(n)).then(() => n) }
function pcNota(uuid) { return _pcTx('notas', 'readonly', st => st.get(uuid)) }
function pcListarNotas(projetoId) {
  return _pcTx('notas', 'readonly', st => projetoId ? st.index('projeto_id').getAll(projetoId) : st.getAll())
    .then(l => (l || []).sort((a, b) => String(b.registrado_em).localeCompare(String(a.registrado_em))))
}
async function pcNotasPendentes(projetoId) {
  return (await pcListarNotas(projetoId)).filter(n => n.estado !== 'enviada')
}

// enviadas há mais de 60 dias saem do aparelho (o servidor tem a cópia)
async function pcOfflineLimpar() {
  const limite = Date.now() - 60 * 864e5
  const velhas = (await pcListarNotas()).filter(n => n.estado === 'enviada' && n.enviada_em && Date.parse(n.enviada_em) < limite)
  for (const n of velhas) await _pcTx('notas', 'readwrite', st => st.delete(n.uuid_cliente))
  return velhas.length
}
