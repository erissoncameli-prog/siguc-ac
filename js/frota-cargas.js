// ── App Frota — motorista: o que vem do servidor, o que está no celular e quando sincronizar ──
// Lista do servidor + fila = projeção (js/frota-campo.js). Consulta que cai usa o que estava guardado.

// Lista do servidor (ou a última guardada) + o que este aparelho já fez.
// _viagens é SEMPRE a projeção (fcpProjetarViagens, js/frota-campo.js):
// nunca escrever nela direto.
let _viagensBase = { lista: [], salvo_em: null }
async function fmReprojetar() {
  if (!_motorista) return
  const acoes = await fOfflineListarAcoes()
  const veiculos = await fmVeiculosConhecidos()
  _viagens = fcpProjetarViagens(_viagensBase.lista, acoes, { salvoEm: _viagensBase.salvo_em, veiculos, motorista: _motorista })
  _abastecimentos = fcpProjetarAbastecimentos(_abastBase.lista, acoes, { salvoEm: _abastBase.salvo_em, veiculos, viagens: _viagens })
  if (_modoAtivo === 'motorista') fmSelo('viagens', fvAtivas(_viagens))
}
async function fmVeiculosConhecidos() {
  const [a, b] = await Promise.all([fOfflineGetConfig('veiculos_cache'), fOfflineGetConfig('veiculos_ativos_cache')])
  return [...(a || []), ...(b || [])]
}
// Placas e leituras para usar sem sinal (avulsa e abastecimento), sem
// depender de a pessoa ter aberto a tela antes com internet.
async function fmGuardarVeiculos() {
  if (!navigator.onLine) return
  try {
    const r = await _fComLimite(db.rpc('frota_veiculos_ativos_abastecimento'), 15e3)
    if (!r.error) await fOfflineSetConfig('veiculos_ativos_cache', r.data || [])
    const d = await _fComLimite(fmConsultaDisponiveis(), 15e3)
    if (!d.error) await fOfflineSetConfig('veiculos_cache', d.data || [])
  } catch (e) { /* fica o que já estava guardado */ }
}
// Para digitar menos no posto: os postos da frota e o leitor de fotos (5,5 MB, baixado uma vez, sem pressa e respeitando a
// economia de dados do celular). Falhou, tenta de novo daqui a meia hora, para não gastar a internet de ninguém à toa.
let _fmAjudaEm = 0
async function fmPrepararAjuda() {
  if (!navigator.onLine || !_motorista || Date.now() - _fmAjudaEm < 30 * 60e3) return
  _fmAjudaEm = Date.now()
  const r = await _fComLimite(db.rpc('frota_postos_recentes'), 15e3).catch(() => null)
  if (r?.data) { _fmPostos = r.data; await fOfflineSetConfig('postos_cache', r.data) }
  if (!navigator.connection?.saveData) leitorFotoBaixar()
}
async function fmLerAbastecimentosGuardados() {
  const c = await fOfflineGetConfig('abastecimentos_cache')
  const b = Array.isArray(c) ? { lista: c, salvo_em: null } : (c || { lista: [], salvo_em: null }) // formato antigo = lista solta
  _abastBase = b.lista.some(a => a.motorista_id && a.motorista_id !== _motorista.id) ? { lista: [], salvo_em: null } : b
}
async function fmCarregarGuardado() {
  _viagensBase = await fOfflineViagensGuardadas(_motorista.id)
  await fmLerAbastecimentosGuardados()
  _manutencoes = await fOfflineGetConfig('manutencoes_cache') || []
  _checklistCatalogo = await fOfflineGetConfig('checklist_cache') || []
  _fmPostos = await fOfflineGetConfig('postos_cache') || []
  await fmReprojetar()
  return !!_viagensBase.salvo_em || _viagens.length > 0
}

async function carregarViagensMotorista() {
  const pedidaEm = new Date().toISOString()
  const lista = await fmBuscar(() => db.from('vw_frota_viagens_detalhe').select('*')
    .eq('motorista_id', _motorista.id).order('data_saida_prevista', { ascending: false }).limit(100))
  if (lista) {
    _viagensBase = { lista, salvo_em: pedidaEm }
    await fOfflineGuardarViagens(lista, pedidaEm)
  } else _viagensBase = await fOfflineViagensGuardadas(_motorista.id)
  await fmReprojetar()
  fmSincronizarLembretesLocais(_viagens, 'motorista')
}

let _abastecimentos = [], _abastBase = { lista: [], salvo_em: null }
async function carregarAbastecimentosMotorista() {
  const pedidaEm = new Date().toISOString()
  // A view já traz placa, modelo e medidor, usados no Resumo.
  const lista = await fmBuscar(() => db.from('vw_frota_abastecimentos_detalhe').select('*')
    .eq('motorista_id', _motorista.id).order('data_hora', { ascending: false }).limit(100))
  if (lista) {
    _abastBase = { lista, salvo_em: pedidaEm }
    await fOfflineSetConfig('abastecimentos_cache', _abastBase)
  } else await fmLerAbastecimentosGuardados()
  await fmReprojetar()
}

// Defeitos avisados e ordens de serviço dos veículos que ele usa, sem custo nem oficina (migrations 232 a 234).
let _manutencoes = []
async function carregarManutencoesMotorista() {
  const lista = await fmBuscar(() => db.rpc('frota_manutencoes_motorista'))
  if (lista) { _manutencoes = lista; await fOfflineSetConfig('manutencoes_cache', lista) }
  else _manutencoes = await fOfflineGetConfig('manutencoes_cache') || []
}

async function fmAtualizarMotorista() {
  if (!_motorista) return
  await Promise.all([carregarViagensMotorista(), carregarAbastecimentosMotorista(), carregarManutencoesMotorista(), carregarChecklistCatalogo(), fmGuardarVeiculos()])
  if (_modoAtivo === 'motorista') fmRepintar()
  fSyncRodar()
  setTimeout(fmPrepararAjuda, 5000)
}

// ── Quando buscar e enviar: voltar o sinal, voltar ao app, a cada 45 s (90 s para quem não dirige) ──
let _fmGatilhos = false, _fmBatida = 0
function fmInstalarGatilhos() {
  if (_fmGatilhos) return
  _fmGatilhos = true
  const buscar = () => { if (navigator.onLine && _modoAtivo) FM_MODOS[_modoAtivo].atualizar() }
  const mudouFila = () => { atualizarBadgePendentesSync(); renderFilaFrota(); fmPintarFila() }
  fSyncOn('confirmado', () => { if (_modoAtivo === 'motorista') fmAtualizarMotorista() })
  fSyncOn('sync-fim', ({ ok }) => {
    mudouFila()
    // Recusa não vira aviso que some: fica no Início com o botão Resolver.
    if (ok > 0) toast(ok > 1 ? `${ok} registros enviados ao setor de transporte.` : 'Registro enviado ao setor de transporte.', 'success')
  })
  ;['guardado', 'erro', 'falha-permanente'].forEach(ev => fSyncOn(ev, mudouFila))
  const voltou = () => { fSyncRodar(); buscar(); fmContarAvisos(); fConferirAcesso(); aeEnviar(db) }
  window.addEventListener('online', voltou)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) voltou() })
  setInterval(() => {
    if (document.hidden) return
    _fmBatida++
    fSyncRodar(); fmAtualizarConfigGps(); fmChecarNotifNativas(); aeEnviar(db)
    if (_modoAtivo === 'motorista' || _fmBatida % 2 === 0) buscar()
    if (_fmBatida % 4 === 0) fmContarAvisos()
  }, 45000)
  fmContarAvisos(); fmAtualizarConfigGps(); fmInstalarListenerNotifNativa(); fmChecarNotifNativas(); aeEnviar(db)
}

async function atualizarBadgePendentesSync() {
  const n = await fOfflineContarPendentes() + await fOfflineContarFalhas()
  if (_modoAtivo) fmSelo('perfil', n + _fAvisosNovos)
}

// ── Config de captura de GPS (liga/desliga pelo gestor, migration 177) ─
// Fail-safe: sem linha, sem cache e sem conexão → assume true (captura
// ligada) — a regra do sistema só fica desligada se o gestor desligou
// explicitamente e isso já chegou ao aparelho pelo menos uma vez.
let _fmConfigGps = { captura_viagens: true, captura_abastecimento: true }

async function fmAtualizarConfigGps() {
  try {
    if (!navigator.onLine) throw new Error('offline')
    const { data, error } = await db.from('frota_config_gps').select('captura_viagens,captura_abastecimento').eq('id', 1).single()
    if (error) throw error
    if (data) {
      _fmConfigGps = data
      await fOfflineSetConfig('config_gps_cache', data)
    }
  } catch (e) {
    const cache = await fOfflineGetConfig('config_gps_cache')
    if (cache) _fmConfigGps = cache
    // sem cache e sem conexão: mantém o default em memória (captura ligada)
  }
}

// ── Localização GPS silenciosa (regra do sistema) ────────────────
// Captura best-effort no momento de iniciar/concluir viagem e de
// abastecer — sem tela própria, nunca bloqueia a ação. Se o GPS
// falhar, for negado ou demorar, segue sem coordenada (fica null no
// payload). Só uma leitura pontual (getCurrentPosition), sem
// watchPosition — não fica monitorando em segundo plano nem exige
// permissão de localização "sempre".
function fmObterGps() {
  return new Promise(resolve => {
    if (!('geolocation' in navigator)) { resolve(null); return }
    const t = setTimeout(() => resolve(null), 6000)
    navigator.geolocation.getCurrentPosition(
      pos => { clearTimeout(t); resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }) },
      () => { clearTimeout(t); resolve(null) },
      { enableHighAccuracy: true, timeout: 5500, maximumAge: 30000 }
    )
  })
}

// Só captura se o gestor não tiver desligado a regra para essa
// categoria (migration 177) — quando desligado, nem pede permissão de
// localização ao navegador/SO.
function fmObterGpsSeAtivo(chave) {
  if (_fmConfigGps?.[chave] === false) return Promise.resolve(null)
  return fmObterGps()
}
