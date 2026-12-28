// ── App Frota — entrada: abertura pelo que está guardado, login, PIN e escolha do perfil ──────
// Quem já usou o app neste celular entra sem esperar a rede: PIN, último perfil e dados guardados; a conta
// é conferida por trás. Motivo medido: com a sessão vencida e sem sinal, db.auth.getSession() leva 25 s e
// devolve "sem sessão" — o motorista caía na tela de login no meio da estrada.

const F_SESSAO = 'siguc-frota-session', F_MODO = 'siguc_frota_modo', F_AINDA = 'siguc_frota_ainda'
const FM_PERFIL_NOME = { motorista: 'Motorista', gestor: 'Gestão da frota', solicitante: 'Pedidos de viagem' }
let _sessaoAcabou = false, _conferidoEm = 0, _abrindoPromessa = Promise.resolve()
// Aviso tocado antes de o app estar pronto (push com ?notif=<id>, ou lembrete do próprio celular).
let _deepLinkNotif = new URLSearchParams(location.search).get('notif'), _deepLinkNotifLembrete = null

// F_AINDA = motorista cuja sessão o servidor encerrou: o app segue abrindo pelo PIN até ele entrar de novo, para não
// ficar trancado no campo, sem sinal, com registros guardados.
const fSessaoGuardada = () => { try { return JSON.parse(localStorage.getItem(F_SESSAO) || 'null')?.user?.id || localStorage.getItem(F_AINDA) } catch (e) { return null } }
const fAinda = uid => { try { if (uid) localStorage.setItem(F_AINDA, uid); else localStorage.removeItem(F_AINDA) } catch (e) { /* segue */ } }

// O endereço do servidor, guardado na última abertura, evita esperar /api/env. O valor novo fica para a próxima.
if (!fEhAppNativoFrota()) fetch('/api/env').then(r => r.json()).then(c => { if (c.supabaseUrl && c.supabaseKey) localStorage.setItem('siguc-env-cache-v1', JSON.stringify(c)) }).catch(() => {})

// Cliente próprio do app: sessão em localStorage, sem tocar na da plataforma (sessionStorage).
const _frotaReady = _dbReady.then(() => {
  if (!window.supabase || typeof window.supabase.createClient !== 'function' || !SUPABASE_URL || !SUPABASE_ANON_KEY) return
  const c = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storageKey: F_SESSAO, storage: window.localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })
  if (c) { db = c; window.db = c }
}).catch(e => console.error('[frota] cliente isolado', e))

async function abrirApp() {
  fmCorTopo(); fmLigarVoltar(); carregarLogos()
  const g = await fAcessoGuardado()
  if (g) {
    fUsar(g.usuario, g.perfil)
    await portaoPin(false)
    await fEntrou()
    fConferirAcesso()
    return
  }
  fatPronto() // sem acesso guardado a espera é da rede, não da versão
  await _frotaReady
  if (!db) return mostrarLoginFrota('O primeiro acesso precisa de internet.')
  let sessao = null
  try { sessao = (await db.auth.getSession()).data.session } catch (e) { console.warn('[frota] sessão', e) }
  if (sessao) await entrarComSessao(sessao)
  else mostrarLoginFrota()
}

// Só serve se tudo for da MESMA pessoa da sessão deste celular: conta, PIN e perfil.
async function fAcessoGuardado() {
  const uid = fSessaoGuardada()
  if (!uid) return null
  const r = await fComPrazo(Promise.all(['usuario_cache', 'pin_hash', 'pin_dono', 'perfil_cache'].map(fOfflineGetConfig)), 3000)
  if (!r) return null
  const [usuario, hash, dono, perfil] = r
  // perfil sem dono = guardado pela versão anterior, sempre junto com usuario_cache
  if (!hash || dono !== uid || usuario?.id !== uid || !perfil || (perfil.dono && perfil.dono !== uid)) return null
  return { usuario, perfil }
}

function fUsar(u, perfil) {
  appState.usuario = u; appState.perfil = u.perfil
  _usuario = u
  fOfflineUsuario(u.id)
  _motorista = perfil.motorista || null
  _ehGestor = perfil.nivel === 'editar'
  _papeis = [...(_motorista ? ['motorista'] : []), ...(_ehGestor ? ['gestor'] : [])]
}

// Pergunta ao servidor quem é a pessoa. null = não deu para perguntar (é diferente de "não existe").
async function fPerguntarAcesso(uid) {
  const r = await fComPrazo(Promise.all([
    db.from('usuarios').select('*').eq('id', uid).maybeSingle(),
    db.from('frota_motoristas').select('*').eq('usuario_id', uid).eq('ativo', true).maybeSingle(),
    db.rpc('nivel_efetivo', { p_usuario: uid, p_modulo_chave: 'frota' }),
  ]), 12000)
  if (!r || r.some(x => !x || x.error)) return null
  return { usuario: r[0].data, perfil: { dono: uid, motorista: r[1].data ?? null, nivel: r[2].data ?? null } }
}

// Conta desativada sai de todos os aparelhos; quem não tem conta aqui (monitor do Biomonitor) sai só deste app.
const fBarrarSessao = usuario => db.auth.signOut({ scope: usuario ? 'global' : 'local' })

// Primeiro acesso neste celular, ou login com senha.
async function entrarComSessao(session, jaAutenticouSenha = false) {
  const uid = session.user.id
  let r = await fPerguntarAcesso(uid)
  if (r && !r.usuario?.ativo) { await fBarrarSessao(r.usuario); mostrarLoginFrota('Usuário inativo ou não encontrado.'); return }
  if (r) { fOfflineSetConfig('usuario_cache', r.usuario).catch(() => {}); fOfflineSetConfig('perfil_cache', r.perfil).catch(() => {}) } else {
    const [u, p] = await fComPrazo(Promise.all([fOfflineGetConfig('usuario_cache'), fOfflineGetConfig('perfil_cache')]), 2000) || []
    if (u?.id !== uid) { mostrarLoginFrota('Sem conexão para conferir o acesso. Tente de novo com internet.'); return }
    r = { usuario: u, perfil: p?.dono === uid ? p : {} }
  }
  _sessaoAcabou = false; _conferidoEm = Date.now(); fAinda(null)
  fUsar(r.usuario, r.perfil)
  await portaoPin(jaAutenticouSenha)
  await fEntrou()
}

// Depois do PIN: o último perfil usado, direto.
async function fEntrou() {
  document.getElementById('tela-login-frota').hidden = true
  instalarAutoLockPin(); fmInstalarGatilhos()
  let salvo = null
  try { const m = JSON.parse(localStorage.getItem(F_MODO) || 'null'); if (m?.dono === _usuario.id) salvo = m.modo } catch (e) { /* sem escolha guardada */ }
  if (salvo && (salvo === 'solicitante' || _papeis.includes(salvo))) await entrarModo(salvo, true)
  // Sem papel nenhum não guarda a escolha: vínculo criado depois não pode ficar preso nela.
  else if (!_papeis.length) await entrarModo('solicitante', false)
  else if (_papeis.length === 1) await entrarModo(_papeis[0], true)
  else trocarPerfil()
  fmFecharAbertura()
  if (_deepLinkNotif) { const id = _deepLinkNotif; _deepLinkNotif = null; abrirNotificacaoFrota(id) }
  if (_deepLinkNotifLembrete) { const acao = _deepLinkNotifLembrete; _deepLinkNotifLembrete = null; acao() }
}

// Confere a conta por trás, com o app já aberto. Refaz ao voltar o sinal e a cada 30 minutos.
async function fConferirAcesso() {
  if (!_usuario || !navigator.onLine || Date.now() - _conferidoEm < 30 * 60e3) return
  try {
    await _frotaReady
    if (!db) return
    const { data: { session } } = await db.auth.getSession()
    if (!session) {
      // A sessão some do celular quando o servidor a encerra; se continua guardada, foi só a rede.
      let guardada = null
      try { guardada = localStorage.getItem(F_SESSAO) } catch (e) { /* sem acesso */ }
      if (!guardada) fSessaoEncerrada()
      return
    }
    if (session.user.id !== _usuario.id) return window.location.reload()
    const r = await fPerguntarAcesso(_usuario.id)
    if (!r) return
    _conferidoEm = Date.now()
    if (!r.usuario?.ativo) { fAinda(null); await fBarrarSessao(r.usuario); mostrarLoginFrota('Usuário inativo ou não encontrado.'); return }
    fOfflineSetConfig('usuario_cache', r.usuario).catch(() => {}); fOfflineSetConfig('perfil_cache', r.perfil).catch(() => {})
    const antes = _papeis.join()
    fUsar(r.usuario, r.perfil)
    if (_papeis.join() !== antes && _modoAtivo !== 'solicitante' && !_papeis.includes(_modoAtivo)) { toast('Seu acesso ao App Frota mudou.'); await fEntrou() }
  } catch (e) { console.warn('[frota] conferir acesso', e) }
}
// Motorista segue registrando no celular e entra de novo quando puder; os outros dependem do servidor.
function fSessaoEncerrada() {
  _sessaoAcabou = true
  if (_modoAtivo === 'motorista') { fAinda(_usuario.id); fmPintarFila() }
  else mostrarLoginFrota('Sua sessão terminou. Entre de novo.')
}

function fmFecharAbertura() { document.getElementById('fm-abertura').hidden = true; fmCorTopo(); fatPronto() }
function mostrarLoginFrota(erro) {
  document.getElementById('app').innerHTML = ''
  _modoAtivo = null
  montarBarraNav(null)
  document.getElementById('tela-login-frota').hidden = false
  const el = document.getElementById('lf-erro')
  el.textContent = erro || ''; el.hidden = !erro
  fmFecharAbertura()
}

// ── Login ──
function fmTempoRestante(ate) {
  const min = Math.max(0, Math.ceil((new Date(ate) - Date.now()) / 60000))
  return min <= 1 ? '1 minuto' : `${min} minutos`
}

// Login com a MESMA auditoria e bloqueio do login da plataforma
// (index.html + migration 002): verificar_bloqueio antes,
// registrar_tentativa_acesso depois, com bloqueio de 30 min após 5
// falhas. Sem isto, o acesso por CPF do motorista era o caminho com
// menos proteção e sem nenhum rastro em auditoria_acessos — logo o
// perfil que opera patrimônio público em campo.
//
// O IP não é enviado de propósito: o login da plataforma tenta buscá-lo
// em api.ipify.org, mas esse domínio não está no connect-src do CSP
// (vercel.json), então a chamada é bloqueada e o valor chega nulo de
// qualquer jeito. Aqui é nulo sem o custo da requisição.
async function loginFrota() {
  const usuario = document.getElementById('lf-usuario').value.trim()
  const senha = document.getElementById('lf-senha').value
  const erroEl = document.getElementById('lf-erro')
  const mostrarErro = txt => { erroEl.textContent = txt; erroEl.hidden = false }
  erroEl.hidden = true
  if (!usuario || !senha) { mostrarErro('Preencha o usuário e a senha.'); return }
  if (!db) { mostrarErro('O primeiro acesso precisa de internet.'); return }
  const restaurar = btnEspera(document.getElementById('btn-login-frota'))

  const email = usuario.includes('@') ? usuario : `${usuario.replace(/\D/g,'')}@motoristas.siguc.local`
  const ua = navigator.userAgent.substring(0, 250)

  try {
    const { data: bloqueio } = await db.rpc('verificar_bloqueio', { p_email: email })
    if (bloqueio?.bloqueado) {
      mostrarErro(`Acesso bloqueado por excesso de tentativas. Tente de novo em ${fmTempoRestante(bloqueio.ate)}.`)
      return
    }

    const { data, error } = await db.auth.signInWithPassword({ email, password: senha })
    if (error) {
      const msg = error.message || ''
      let texto = 'E-mail, CPF ou senha errados.'
      let motivo = 'credenciais_invalidas'
      if (msg.includes('Email not confirmed')) { texto = 'E-mail não confirmado. Procure o setor de transporte.'; motivo = 'email_nao_confirmado' }
      else if (msg.includes('Too many requests')) { texto = 'Muitas tentativas. Aguarde alguns minutos.'; motivo = 'rate_limit' }

      const { data: reg } = await db.rpc('registrar_tentativa_acesso', {
        p_email: email, p_sucesso: false, p_ip: null, p_user_agent: ua, p_motivo_falha: motivo
      })
      const restantes = 5 - (reg?.tentativas ?? 0)
      if (reg?.tentativas >= 5) texto = 'Acesso bloqueado por 30 minutos após 5 tentativas. Procure o setor de transporte se precisar.'
      else if (reg?.tentativas >= 3) texto += ` (${restantes} tentativa${restantes > 1 ? 's' : ''} restante${restantes > 1 ? 's' : ''})`
      mostrarErro(texto)
      return
    }

    // Aguarda o registro antes de seguir, senão a troca de tela cancela
    // a requisição e o acesso não fica auditado (mesmo cuidado do
    // index.html).
    await db.rpc('registrar_tentativa_acesso', { p_email: email, p_sucesso: true, p_ip: null, p_user_agent: ua })
    await entrarComSessao(data.session, true)
  } catch (e) {
    mostrarErro('Não deu para conectar. Veja a internet e tente de novo.')
  } finally { restaurar() }
}

// ── Escolha do perfil ──
const FM_PERFIS = {
  motorista: ['truck', 'Motorista', 'Minhas viagens, abastecimento e defeitos'],
  gestor: ['shield', 'Gestão da frota', 'Responder pedidos e acompanhar os veículos'],
  solicitante: ['users', 'Pedir viagem', 'Pedir e acompanhar as minhas'],
}
function trocarPerfil() {
  _modoBase = null; _modoAtivo = null
  montarBarraNav(null)
  document.getElementById('app').innerHTML = `<div class="fm-shell"><div class="fep"><h1>Como você vai usar agora?</h1>
    ${[..._papeis, 'solicitante'].map(p => `<button type="button" onclick="entrarModo('${p}', true)">${bico(FM_PERFIS[p][0])}<span><b>${FM_PERFIS[p][1]}</b><span>${FM_PERFIS[p][2]}</span></span></button>`).join('')}</div></div>`
  fmCorTopo()
}

async function entrarModo(modo, persistir) {
  lgpdCampoIniciar() // aviso de privacidade; roda uma vez por carga
  if (persistir) {
    _modoBase = modo
    try { localStorage.setItem(F_MODO, JSON.stringify({ dono: _usuario.id, modo })) } catch (e) { /* vale só agora */ }
  }
  _modoAtivo = modo; _aba = 'inicio'
  montarShell(modo)
  // Primeiro o que já está no aparelho; o servidor atualiza por trás.
  _fmPronto = await FM_MODOS[modo].guardado()
  fmAba('inicio')
  _abrindoPromessa = FM_MODOS[modo].atualizar().then(() => { if (_modoAtivo === modo && !_fmPronto) { _fmPronto = true; fmRepintar() } })
  fwTransicaoTela(document.querySelector('.fm-shell'), 'fade')
  fmCorTopo()
}
const voltarModoBase = () => entrarModo(_modoBase, true)

async function fazerLogout() {
  const n = await fOfflineContarPendentes() + await fOfflineContarFalhas()
  if (!await fmPerguntar({ titulo: 'Sair do app?', ok: 'Sair', perigo: true,
    texto: n ? `${n === 1 ? 'Um registro ainda não foi enviado' : `${n} registros ainda não foram enviados`}. Fica guardado neste celular e sobe quando você entrar de novo.` : 'Para voltar, você vai precisar da sua senha.' })) return
  // Fecha o rastro da sessão em auditoria_acessos; nunca pode impedir a saída.
  try { await fComPrazo(db.rpc('registrar_saida_acesso', { p_usuario_id: _usuario.id, p_email: _usuario.email, p_tipo: 'logout' }), 3000) } catch (e) { /* segue */ }
  try { await fComPrazo(db.auth.signOut({ scope: 'local' }), 4000) } catch (e) { /* segue */ }
  try { localStorage.removeItem(F_SESSAO) } catch (e) { /* segue */ }
  fAinda(null)
  window.location.reload()
}

// ── PIN ──
// Protege a sessão guardada num celular perdido ou dividido: SHA-256(pin + usuario_id) no IndexedDB do app.
let _fPinBuf = '', _fPinModo = 'unlock', _fPinPrimeiro = '', _fPinResolve = null
let _fPinKeypadInit = false, _fPinHiddenAt = null, _fPinAutoLockInit = false

async function fPinHash(pin) {
  const dados = new TextEncoder().encode(pin + _usuario.id)
  const buf = await crypto.subtle.digest('SHA-256', dados)
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// Baralho de PIN (js/pin-baralho.js): as cartas substituem as bolinhas; sem o módulo, elas ficam.
function fPinDisplay() { return document.getElementById('fm-pin-dots') }

function fPinAtualizarDots() {
  const el = fPinDisplay()
  if (typeof pinBaralhoPintar === 'function' && pinBaralhoPintar(el, _fPinBuf)) return
  el.querySelectorAll('.fm-pin-dot').forEach((d, i) => d.classList.toggle('ativo', i < _fPinBuf.length))
}

// O PIN fechou: forma o monte e SÓ ENTÃO processa. O monte é o
// próprio indicador de espera — nada de novo entra na tela.
async function fPinFecharEProcessar() {
  // A 1ª digitação do PIN novo não confere nada: o monte ("estou conferindo") não se forma.
  if (!/1$/.test(_fPinModo) && typeof pinBaralhoFechar === 'function') {
    await pinBaralhoFechar(fPinDisplay())
  }
  await fPinProcessar()
}

async function fPinResultado(aprovado) {
  if (typeof pinBaralhoAprovar === 'function') {
    await (aprovado ? pinBaralhoAprovar(fPinDisplay()) : pinBaralhoRecusar(fPinDisplay()))
    return
  }
  fPinAtualizarDots()
}

function fPinInitKeypad() {
  if (_fPinKeypadInit) return; _fPinKeypadInit = true
  if (typeof pinBaralhoMontar === 'function') pinBaralhoMontar(fPinDisplay())
  document.getElementById('fm-pin-keypad').addEventListener('click', ev => {
    const btn = ev.target.closest('button'); if (!btn) return
    if (btn.dataset.v != null) {
      if (_fPinBuf.length < 4) {
        _fPinBuf += btn.dataset.v; fPinAtualizarDots()
        document.getElementById('fm-pin-erro').hidden = true
        if (_fPinBuf.length === 4) fPinFecharEProcessar()
      }
    } else if (btn.dataset.act === 'apagar') {
      _fPinBuf = _fPinBuf.slice(0, -1); fPinAtualizarDots()
    } else if (btn.dataset.act === 'ok') {
      if (_fPinBuf.length === 4) fPinFecharEProcessar()
    }
  })
}

function fPinMostrar(modo) {
  _fPinModo = modo; _fPinBuf = ''; _fPinPrimeiro = ''
  const titulo = document.getElementById('fm-pin-titulo')
  const sub = document.getElementById('fm-pin-sub')
  const link = document.getElementById('fm-pin-esqueci')
  document.getElementById('fm-pin-erro').hidden = true
  if (modo === 'unlock') {
    titulo.textContent = 'Digite seu PIN'
    sub.textContent = `${fmSaudacao()}, ${fmPrimeiroNome(_usuario.nome_completo)}`
    link.textContent = 'Esqueci o PIN'
  } else {
    const troca = modo === 'troca1'
    titulo.textContent = troca ? 'Escolha o PIN novo' : 'Crie um PIN'
    sub.textContent = troca ? 'São 4 números' : 'São 4 números, só para este celular'
    link.textContent = troca ? 'Cancelar' : 'Sair'
  }
  fPinInitKeypad(); fPinAtualizarDots()
  document.getElementById('fm-pin-tela').hidden = false
  fmFecharAbertura()
  fmCorTopo()
}

// Decide entre pedir PIN (unlock), criar PIN (setup) ou passar direto
// (login por senha recém-feito). Resolve quando liberado.
function portaoPin(jaAutenticouSenha) {
  return new Promise(async resolve => {
    let hash, dono
    try {
      hash = await fComPrazo(fOfflineGetConfig('pin_hash'), 3000)
      dono = await fComPrazo(fOfflineGetConfig('pin_dono'), 3000)
    } catch (e) {
      // Sem acesso ao IndexedDB não dá para verificar o PIN. O PIN é uma
      // trava de conveniência, não a fronteira de auth (a sessão já está
      // autenticada) — libera em vez de travar o app.
      console.warn('[frota-app] PIN indisponível:', e); resolve(true); return
    }
    if (hash && dono !== _usuario.id) {
      try {
        await fOfflineSetConfig('pin_hash', null); await fOfflineSetConfig('pin_dono', null)
        await fOfflineSetConfig('pin_falhas', 0); await fOfflineSetConfig('pin_bloqueado_ate', null)
      } catch (e) {}
      hash = null
    }
    _fPinResolve = resolve
    if (!hash) { fPinMostrar('setup1') }
    else if (jaAutenticouSenha) { _fPinResolve = null; resolve(true) }
    else { fPinMostrar('unlock') }
  })
}

// ── Limitador de tentativas do PIN ─────────────────────────────
// O PIN tem 4 dígitos e o hash fica no aparelho: são 10.000
// possibilidades. Sem limitador, quem pega o telefone destravado tenta
// à vontade na própria tela. O contador é persistido (não vive só em
// memória, senão fechar e reabrir o app zeraria), com espera
// progressiva a partir da 3ª falha e derrubada da sessão na 10ª — aí o
// PIN sozinho não basta mais, tem que entrar com senha de novo.
const FPIN_MAX_TENTATIVAS = 10
const FPIN_ESPERA_MS = [0, 0, 5e3, 15e3, 30e3, 60e3, 120e3, 300e3, 600e3]

async function fPinFalhasAtuais() {
  return (await fOfflineGetConfig('pin_falhas')) || 0
}

function fPinEsperaMs(falhas) {
  return FPIN_ESPERA_MS[Math.min(falhas, FPIN_ESPERA_MS.length - 1)]
}

// Se ainda estiver de castigo, devolve os segundos restantes.
async function fPinBloqueadoPor() {
  const ate = await fOfflineGetConfig('pin_bloqueado_ate')
  if (!ate) return 0
  return Math.max(0, Math.ceil((new Date(ate).getTime() - Date.now()) / 1000))
}

async function fPinRegistrarFalha() {
  const falhas = (await fPinFalhasAtuais()) + 1
  await fOfflineSetConfig('pin_falhas', falhas)
  const espera = fPinEsperaMs(falhas)
  if (espera > 0) {
    await fOfflineSetConfig('pin_bloqueado_ate', new Date(Date.now() + espera).toISOString())
  }
  return falhas
}

async function fPinZerarFalhas() {
  await fOfflineSetConfig('pin_falhas', 0)
  await fOfflineSetConfig('pin_bloqueado_ate', null)
}

async function fPinProcessar() {
  const erro = document.getElementById('fm-pin-erro')
  try {
    if (_fPinModo === 'unlock') {
      const espera = await fPinBloqueadoPor()
      if (espera > 0) {
        erro.hidden = false
        erro.textContent = `Espere mais ${espera > 60 ? Math.ceil(espera / 60) + ' min' : espera + ' s'} para tentar de novo.`
        _fPinBuf = ''
        await fPinResultado(false)
        return
      }
      const h = await fPinHash(_fPinBuf)
      if (h === await fOfflineGetConfig('pin_hash')) {
        await fPinZerarFalhas()
        await fPinResultado(true)
        fPinFechar()
        if (_fPinResolve) { const r = _fPinResolve; _fPinResolve = null; r(true) }
      } else {
        const falhas = await fPinRegistrarFalha()
        if (falhas >= FPIN_MAX_TENTATIVAS) {
          // Derruba a sessão: daqui pra frente só com senha.
          erro.hidden = false; erro.textContent = 'Muitas tentativas. Entre de novo com sua senha.'
          _fPinBuf = ''
          await fPinResultado(false)
          setTimeout(() => pinEsqueci(), 1200)
          return
        }
        const proxima = fPinEsperaMs(falhas)
        erro.hidden = false
        erro.textContent = proxima > 0
          ? `PIN errado. Espere ${proxima >= 60e3 ? Math.round(proxima / 60e3) + ' min' : Math.round(proxima / 1000) + ' s'}. ${FPIN_MAX_TENTATIVAS - falhas === 1 ? 'No próximo erro' : `Com mais ${FPIN_MAX_TENTATIVAS - falhas} erros`}, só entra com a senha.`
          : 'PIN errado. Tente de novo.'
        _fPinBuf = ''
        await fPinResultado(false)
      }
      return
    }
    if (/1$/.test(_fPinModo)) {
      _fPinPrimeiro = _fPinBuf; _fPinModo = _fPinModo.replace('1', '2'); _fPinBuf = ''
      document.getElementById('fm-pin-sub').textContent = 'Digite de novo para confirmar'
      erro.hidden = true; fPinAtualizarDots(); return
    }
    if (_fPinBuf !== _fPinPrimeiro) {
      erro.hidden = false; erro.textContent = 'Os dois não são iguais. Comece de novo.'
      _fPinModo = _fPinModo.replace('2', '1'); _fPinPrimeiro = ''; _fPinBuf = ''
      document.getElementById('fm-pin-sub').textContent = 'São 4 números'
      await fPinResultado(false); return
    }
    const h = await fPinHash(_fPinBuf)
    await fOfflineSetConfig('pin_hash', h)
    await fOfflineSetConfig('pin_dono', _usuario.id)
    await fPinZerarFalhas()
    await fPinResultado(true)
    fPinFechar()
    if (_fPinResolve) { const r = _fPinResolve; _fPinResolve = null; r(true) }
  } catch (e) {
    erro.hidden = false; erro.textContent = 'Erro ao processar o PIN. Tente de novo.'
    _fPinBuf = ''
    await fPinResultado(false)
  }
}

function fPinFechar() { document.getElementById('fm-pin-tela').hidden = true; _fPinBuf = ''; _fPinPrimeiro = ''; fmCorTopo() }

// Corre uma promessa com prazo — usado na saída de emergência abaixo
// para que uma chamada de rede/IndexedDB travada (sem exceção, só sem
// resposta) não prenda o "Esqueci o PIN" para sempre.
function fComPrazo(promessa, ms) {
  return Promise.race([
    Promise.resolve(promessa).catch(() => {}),
    new Promise(res => setTimeout(res, ms)),
  ])
}

async function pinEsqueci() {
  // Saída de emergência: NUNCA pode falhar em silêncio nem travar. Cada
  // passo é isolado (try/catch) e tem prazo (fComPrazo) para que uma
  // falha OU um travamento (IndexedDB, signOut sem rede) não impeça o
  // reload e a volta para a tela de login.
  try { await fComPrazo(fOfflineSetConfig('pin_hash', null), 2000) } catch (e) {}
  try { await fComPrazo(fOfflineSetConfig('pin_dono', null), 2000) } catch (e) {}
  // Zera o castigo junto: senão o próximo login por senha já nasceria
  // bloqueado pelas falhas do dono anterior do aparelho.
  try { await fComPrazo(fOfflineSetConfig('pin_falhas', 0), 2000) } catch (e) {}
  try { await fComPrazo(fOfflineSetConfig('pin_bloqueado_ate', null), 2000) } catch (e) {}
  try { await fComPrazo(db.auth.signOut({ scope: 'local' }), 2000) } catch (e) {}
  // Garante que a sessão persistida some mesmo se o signOut falhar,
  // senão o reload cairia de novo no portão de PIN.
  try { localStorage.removeItem(F_SESSAO) } catch (e) {}
  fAinda(null)
  window.location.reload()
}

// O link do rodapé: na troca, só desiste dela. Fora disso sai da conta, e sem internet não dá para voltar: pergunta antes.
async function fPinLink() {
  if (_fPinModo.startsWith('troca')) return fPinCancelarTroca()
  const resposta = fmPerguntar({ titulo: 'Entrar com a senha?', ok: 'Sair', perigo: true,
    texto: `${navigator.onLine ? '' : 'Você está sem sinal, e sem internet não dá para entrar de novo. '}Você vai precisar da sua senha. O que está guardado no celular não se perde.` })
  ;[...document.querySelectorAll('.fm-folha.aberto')].pop().style.zIndex = 3100 // acima da tela do PIN
  if (await resposta) pinEsqueci()
}
function fPinCancelarTroca() { fPinFechar(); const r = _fPinResolve; _fPinResolve = null; if (r) r(false) }
async function alterarPinFrota() {
  if (await new Promise(resolve => { _fPinResolve = resolve; fPinMostrar('troca1') })) fmConfirmou('PIN trocado.')
}

// Auto-bloqueio: volta a pedir o PIN se o app ficou em segundo plano por
// mais de 5 min (aparelho deixado aberto/desbloqueado).
function instalarAutoLockPin() {
  if (_fPinAutoLockInit) return; _fPinAutoLockInit = true
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { _fPinHiddenAt = Date.now(); return }
    if (!_fPinHiddenAt) return
    const decorrido = Date.now() - _fPinHiddenAt; _fPinHiddenAt = null
    if (decorrido > 5 * 60 * 1000 && fmLivre() && ['web', 'pronta'].includes(fmNova()?.estado)) return fmUsarNova() // já ia pedir o PIN: abre na versão nova
    const hash = await fOfflineGetConfig('pin_hash')
    if (hash && decorrido > 5 * 60 * 1000 && document.getElementById('fm-pin-tela').hidden) {
      await new Promise(resolve => { _fPinResolve = resolve; fPinMostrar('unlock') })
    }
  })
}

abrirApp().catch(e => { console.error('[frota] abertura', e); mostrarLoginFrota('Não deu para abrir com o que estava guardado. Entre de novo.') })
