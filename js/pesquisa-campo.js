// ── Pesquisa em campo (Fase 4 de docs/pesquisa/plano.md) · pages/pesquisa-campo.html ──
// Um app para o pesquisador (credencial, entrada e saída, coleta) e para o gestor da UC (conferir a credencial).
// Coletas (formulário, fotos, correção) em js/pesquisa-campo-coletas.js.
// NADA IMPEDE O TRABALHO DE CAMPO: cada registro é gravado no aparelho no toque e a fila envia depois. As funções do
// banco (403) são idempotentes: mandar de novo nunca duplica. O gestor só tem o resumo (SHA-256) do código do QR.
const PQ_VERSAO = '1.1.0', PQ_VELHO_DIAS = 3
const App = { volta: null, usuario: null, pinModo: 'abrir', esqueceuPin: false, pacote: null, pacoteEm: 0, watch: null }
const $ = id => document.getElementById(id)
const icones = r => { if (typeof bIconsAplicar === 'function') bIconsAplicar(r || document) }
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16))
const sha = async t => psqSha256(new Blob([t]))
let _tt = null
function aviso(msg) {
  let t = $('toast-s'); if (!t) { t = document.createElement('div'); t.id = 'toast-s'; t.className = 'toast-s'; t.setAttribute('role', 'status'); document.body.appendChild(t) }
  t.textContent = msg; t.hidden = false; clearTimeout(_tt); _tt = setTimeout(() => { t.hidden = true }, 3800)
}

// ── Aparelho (IndexedDB próprio) ────────────────────────────
let _db = null
function abrirBanco() {
  return _db ? Promise.resolve(_db) : new Promise((ok, er) => {
    const r = indexedDB.open('siguc_pesquisa_v1', 2)      // mudança aqui só ACRESCENTA: há registro de campo guardado
    r.onupgradeneeded = ev => {
      if (ev.oldVersion < 1) { r.result.createObjectStore('config'); r.result.createObjectStore('fila', { keyPath: 'uuid' }) }
      if (ev.oldVersion < 2) r.result.createObjectStore('fotos', { keyPath: 'caminho' })
    }
    r.onblocked = () => aviso('Feche as outras janelas deste app para continuar.')
    r.onsuccess = () => { _db = r.result; _db.onversionchange = () => { _db.close(); _db = null }; ok(_db) }
    r.onerror = () => er(r.error)
  })
}
const tx = (st, modo, fn) => abrirBanco().then(d => new Promise((ok, er) => { const t = d.transaction(st, modo), r = fn(t.objectStore(st)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => er(t.error) }))
const cfg = k => tx('config', 'readonly', s => s.get(k)), gravaCfg = (k, v) => tx('config', 'readwrite', s => s.put(v, k))
const fila = () => tx('fila', 'readonly', s => s.getAll()).then(l => (l || []).sort((a, b) => a.criado_em.localeCompare(b.criado_em)))
const gravaFila = x => tx('fila', 'readwrite', s => s.put(x))
// Lê e grava na mesma transação. fn devolve o registro novo, ou nada para deixar como está. Resposta: gravou ou não.
const mudaFila = (id, fn) => abrirBanco().then(d => new Promise((ok, er) => {
  const t = d.transaction('fila', 'readwrite'), s = t.objectStore('fila'), g = s.get(id); let sim = false
  g.onsuccess = () => { const n = g.result && fn(g.result); if (n) { sim = true; s.put(n) } }
  t.oncomplete = () => ok(sim); t.onerror = t.onabort = () => er(t.error)
}))
// Resultado do envio: só vale se a pessoa não corrigiu o registro enquanto ele estava indo.
const fecha = (x, m) => mudaFila(x.uuid, a => (a.rev || 0) === (x.rev || 0) ? Object.assign(a, m) : null)

// ── Envio ───────────────────────────────────────────────────
async function temConexao() {      // navigator.onLine mente: pergunta ao servidor
  if (typeof SUPABASE_URL === 'undefined' || !SUPABASE_URL || !navigator.onLine) return false
  const c = new AbortController(), t = setTimeout(() => c.abort(), 4000)
  try { return (await fetch(`${SUPABASE_URL}/rest/v1/`, { method: 'HEAD', headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store', signal: c.signal })).status < 500 } catch (_) { return false } finally { clearTimeout(t) }
}
async function sessaoOk() {
  try { const { data: { session } } = await db.auth.getSession(); return !!session && session.user.id === App.usuario?.id } catch (_) { return false }
}
// Toda chamada tem prazo: com sinal fraco, uma resposta que não vem não pode prender a fila. Repetir é seguro.
async function chama(fn, ms) {
  let t
  try { return await Promise.race([fn(), new Promise((_, er) => { t = setTimeout(() => er(new Error('prazo')), ms) })]) } catch (e) { return { error: { message: String(e && e.message || e) } } } finally { clearTimeout(t) }
}
// O servidor recusou o conteúdo (fica no aparelho com o motivo) ou foi a rede (tenta na próxima)?
const recusa = e => /^pesquisa:/.test(e.message || '') ? psqMsg(e) : /^2[23]/.test(e.code || '') ? 'O servidor não aceitou este registro. Confira o que foi preenchido.' : ''
let _enviando = false, _denovo = false
async function enviar({ tambemErros = false } = {}) {
  if (_enviando) { _denovo = true; return }
  _enviando = true
  let foi = false
  const vai = x => x.estado !== 'enviado' && x.dono === App.usuario?.id && (x.estado !== 'erro' || tambemErros)
  try {
    if (!await temConexao() || !await sessaoOk()) return false
    for (const x of await fila()) {                       // 1º os dados de todos, que são leves
      if (!vai(x) || x.dados_ok) continue
      const { error } = await chama(() => db.rpc(x.fn, x.args), 30000)
      if (!error) { foi = true; await fecha(x, x.fotos?.some(f => !f.ok) ? { estado: 'pendente', dados_ok: true, erro: null } : { estado: 'enviado', dados_ok: true, enviado_em: new Date().toISOString(), erro: null }); continue }
      const m = recusa(error); if (!m) return true        // rede ou sessão: para aqui, nada se perde
      await fecha(x, { estado: 'erro', erro: m })
    }
    for (const x of await fila()) {                       // depois as fotos, uma por uma
      if (!vai(x) || !x.dados_ok) continue
      let erro = ''
      for (const f of x.fotos) {
        if (f.ok) continue
        const r = await enviarFoto(x.args.p.uuid, f)      // js/pesquisa-campo-coletas.js
        if (r === 'rede') return true
        if (r) { erro = r; continue }
        f.ok = foi = true
        if (!await fecha(x, { fotos: x.fotos })) { erro = 'mudou'; break }
        await tx('fotos', 'readwrite', s => s.delete(f.caminho))
      }
      if (erro === 'mudou') continue
      await fecha(x, erro ? { estado: 'erro', erro } : { estado: 'enviado', enviado_em: new Date().toISOString(), erro: null })
    }
    return true
  } finally {
    _enviando = false; badge()
    if (!$('tela-fila').hidden) telaFila()
    if (foi) baixar().then(telaColetasAtualizar)          // a lista de coletas passa a ser a do servidor
    if (_denovo) { _denovo = false; enviar() }            // algo foi guardado enquanto isto rodava
  }
}
async function guardar(fn, args, titulo, mais) {
  await gravaFila({ uuid: uuid(), fn, args, titulo, estado: 'pendente', dono: App.usuario.id, criado_em: new Date().toISOString(), ...mais })
  badge(); enviar()
}
async function badge() { const n = (await fila()).filter(x => x.estado !== 'enviado').length; $('badge-fila').textContent = n; $('badge-fila').hidden = !n }
async function baixar(avisar) {
  const on = await temConexao(); conexao(on)
  if (!on || !await sessaoOk()) { if (avisar) aviso(on ? 'Entre de novo com a senha para atualizar.' : 'Sem internet agora.'); return }
  const quando = Date.now(), { data, error } = await chama(() => db.rpc('pesq_app_pacote'), 30000)
  if (error || !data || !App.usuario) { if (avisar) aviso('Não foi possível atualizar agora.'); return }
  App.pacote = data; App.pacoteEm = quando; await gravaCfg('pacote', { dono: App.usuario.id, data, quando })
  if (!$('tela-home').hidden) telaHome()
  if (avisar) aviso('Atualizado.')
}
const conexao = on => { const c = $('chip-con'); c.textContent = on ? 'Online' : 'Offline'; c.classList.toggle('on', on); c.classList.toggle('off', !on) }

// ── Entrada: sessão e PIN ───────────────────────────────────
const pinHash = (p, u) => sha(p + u)
async function boot() {
  try { await _pqReady } catch (_) { }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/pwa/sw.js', { scope: '/pages/pesquisa-campo.html' }).catch(console.warn)
  await abrirBanco(); navigator.storage?.persist?.(); icones()
  for (const x of await fila()) if (x.estado === 'enviado' && Date.now() - Date.parse(x.enviado_em) > 60 * 864e5) await tx('fila', 'readwrite', s => s.delete(x.uuid))
  await faxinaFotos()
  const u = await cfg('usuario')
  if (u && await cfg('pin_hash') && await cfg('pin_dono') === u.id) { App.usuario = u; return abrirPin('abrir') }
  try { const { data: { session } } = await db.auth.getSession(); if (session) return await autenticado(session) } catch (_) { }
  tela('tela-login')
}
async function entrar(ev) {
  ev.preventDefault()
  const er = $('login-erro'), email = $('login-email').value.trim(), password = $('login-senha').value
  er.textContent = ''
  try { await _pqReady } catch (_) { }
  if (!db?.auth) return er.textContent = 'O primeiro acesso precisa de internet.'
  if (!email || !password) return er.textContent = 'Preencha e-mail e senha.'
  const volta = btnEspera($('btn-login'))
  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password })
    if (error) return er.textContent = error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.'
    $('login-senha').value = ''; await autenticado(data.session, true)
  } catch (_) { er.textContent = 'Não foi possível entrar agora. Tente de novo.' } finally { volta() }
}
async function autenticado(session, viaSenha) {
  const uid = session.user.id
  const [s, p] = await Promise.all([db.from('usuarios').select('id, nome_completo, ativo, deve_trocar_senha').eq('id', uid).maybeSingle(), db.from('pesquisadores').select('nome_completo, ativo').eq('user_id', uid).maybeSingle()])
  const u = s.data?.ativo ? s.data : p.data?.ativo ? p.data : null
  if (!u && (s.error || p.error)) {   // sem resposta não é conta inativa: a sessão fica
    $('login-erro').textContent = 'Sem conexão para conferir seu acesso. Tente de novo.'
    return tela('tela-login')
  }
  if (!u || u.deve_trocar_senha) {
    // conta desativada sai de todos os aparelhos; os outros casos, só deste app
    await db.auth.signOut({ scope: s.data?.ativo === false ? 'global' : 'local' })
    $('login-erro').textContent = u ? 'Troque antes a senha provisória, no computador.' : 'Conta não encontrada ou inativa.'
    return tela('tela-login')
  }
  App.usuario = { id: uid, nome: u.nome_completo }; await gravaCfg('usuario', App.usuario)
  if (!await cfg('pin_hash') || await cfg('pin_dono') !== uid || App.esqueceuPin) { App.esqueceuPin = false; return abrirPin('criar') }
  viaSenha ? home() : abrirPin('abrir')
}
let _pin = '', _pin1 = null, _pinOcupado = false
function abrirPin(modo) {
  App.pinModo = modo; _pin = ''; _pin1 = null
  tela('tela-pin'); $('pin-nome').textContent = App.usuario.nome; $('pin-erro').textContent = ''; $('pin-off').hidden = navigator.onLine
  $('pin-dica').textContent = modo === 'criar' ? 'Crie um PIN de 4 dígitos para abrir o app' : 'Digite seu PIN de campo'; $('btn-esqueci-pin').hidden = modo === 'criar'
  if (typeof pinBaralhoMontar === 'function') pinBaralhoMontar($('pin-display'))
  pintarPin()
}
const pintarPin = () => { const d = $('pin-display'); if (typeof pinBaralhoPintar === 'function' && pinBaralhoPintar(d, _pin)) return; d.querySelectorAll('.pin-dot').forEach((x, i) => x.classList.toggle('ativo', i < _pin.length)) }
async function pinResultado(ok) { const d = $('pin-display'); if (typeof pinBaralhoAprovar === 'function') await (ok ? pinBaralhoAprovar(d) : pinBaralhoRecusar(d)); _pin = ''; pintarPin() }
async function teclaPin(v) {
  if (_pinOcupado) return
  if (v === 'apagar') { _pin = _pin.slice(0, -1); return pintarPin() }
  if (v !== 'ok') { if (_pin.length >= 4) return; _pin += v; $('pin-erro').textContent = ''; pintarPin() }
  if (_pin.length < 4) return
  _pinOcupado = true
  try {
    if (App.pinModo === 'criar' && _pin1 === null) { _pin1 = _pin; _pin = ''; pintarPin(); $('pin-dica').textContent = 'Digite o mesmo PIN de novo para confirmar'; return }
    if (typeof pinBaralhoFechar === 'function') await pinBaralhoFechar($('pin-display'))
    if (App.pinModo === 'criar') {
      if (_pin !== _pin1) { _pin1 = null; $('pin-erro').textContent = 'Os PINs não são iguais. Comece de novo.'; $('pin-dica').textContent = 'Crie um PIN de 4 dígitos para abrir o app'; return await pinResultado(false) }
      await gravaCfg('pin_hash', await pinHash(_pin, App.usuario.id)); await gravaCfg('pin_dono', App.usuario.id)
    } else if (await pinHash(_pin, App.usuario.id) !== await cfg('pin_hash')) { $('pin-erro').textContent = 'PIN incorreto.'; return await pinResultado(false) }
    await pinResultado(true); await home()
  } finally { _pinOcupado = false }
}
async function home() {
  const g = await cfg('pacote'); App.pacote = g?.dono === App.usuario.id ? g.data : null; App.pacoteEm = App.pacote ? g.quando || Date.parse(g.data.em) : 0
  tela('tela-home')
  if (typeof guiaDefinir === 'function' && !App.guias) { App.guias = true; guiaDefinir(PESQUISA_GUIAS); guiaConvite({ container: '#tela-home', guia: 'antes-de-ir', texto: 'Um guia curto mostra o que fazer antes de sair.' }); guiaBotaoFlutuante() }
  badge(); await baixar(); enviar()
}

// ── Telas ───────────────────────────────────────────────────
const COM_NAV = ['tela-home', 'tela-fila', 'tela-config']
function tela(id) {
  if (id !== 'tela-det') pararGps()
  document.querySelectorAll('.tela').forEach(t => { t.hidden = t.id !== id })
  const nav = COM_NAV.includes(id)
  $('pill-nav').hidden = !nav; document.body.classList.toggle('com-nav', nav)
  if (typeof guiaBotaoFlutuanteVisivel === 'function') guiaBotaoFlutuanteVisivel(nav)
  document.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('ativa', b.dataset.tela === id))
  if (nav && typeof luzNavMontar === 'function') luzNavMontar('.pill-nav')
  scrollTo(0, 0)
  if (id === 'tela-home') telaHome(); if (id === 'tela-fila') telaFila()
  if (id === 'tela-config') { $('cfg-nome').textContent = App.usuario.nome; $('cfg-versao').textContent = PQ_VERSAO }
}
function detalhe(titulo, html, volta) { pararGps(); App.volta = volta; $('det-tit').textContent = titulo; $('det').innerHTML = html; icones($('det')); tela('tela-det') }
// a situação foi calculada quando o app baixou: a validade é conferida de novo hoje
const situacao = (c, p) => c.situacao === 'valida' && psqDias(p.validade) < 0 ? 'expirada' : c.situacao
const marcadas = async () => Object.fromEntries((await fila()).filter(x => x.fn === 'pesq_ida_marcar' && x.estado !== 'erro').map(x => [x.args.p_ida + x.args.p_tipo, x.args.p_em]))
const btn = (a, id, rot, ic, pri) => `<button type="button" class="btn${pri ? ' btn-prim' : ''}" data-a="${a}" data-id="${esc(id)}" data-icon="${ic}">${rot}</button>`

async function telaHome() {
  $('home-ola').textContent = 'Olá, ' + (App.usuario.nome || '').split(' ')[0]
  const k = App.pacote
  $('home-dados').textContent = k ? 'Dados de ' + psqDataHora(k.em) : 'Ainda sem dados neste aparelho'
  $('home-aviso').innerHTML = !k ? '<p class="faixa faixa-aviso" style="margin-top:12px">Com internet, toque em Atualizar antes de ir a campo.</p>' : Date.now() - Date.parse(k.em) > PQ_VELHO_DIAS * 864e5 ? '<p class="faixa faixa-aviso" style="margin-top:12px">Os dados têm mais de 3 dias. Uma credencial suspensa depois disso ainda aparece como válida.</p>' : ''
  const minhas = k?.minhas || [], conf = k?.confiro || [], m = await marcadas(), col = {}
  for (const p of minhas) col[p.id] = await coletasDe(p.id)
  $('btn-conferir').hidden = !conf.length
  $('home-minhas').innerHTML = minhas.length ? '<h2 class="secao-tit">Minhas pesquisas</h2>' + minhas.map(p => {
    const idas = (p.campo?.idas || []).filter(i => i.situacao === 'confirmada' && psqDias(i.fim) >= -7 && !i.saida_em).sort((a, b) => a.inicio.localeCompare(b.inicio))
    return `<article class="card"><p class="pq-tit">${esc(p.titulo)}</p><p class="card-sub">${esc(p.uc)} · ${esc(p.aap_numero)} · ${psqDias(p.validade) < 0 ? 'vencida em' : 'válida até'} ${psqData(p.validade)}</p>
      ${p.suspensa ? '<p class="faixa faixa-erro">Autorização suspensa. Não vá a campo.</p>' : ''}<div class="btn-linha">${btn('credencial', p.id, 'Credencial', 'user', true)}${p.coleta ? btn('coleta', p.id, 'Nova coleta', 'edit') : ''}${col[p.id].length ? btn('coletas', p.id, `Ver coletas (${col[p.id].length})`, 'list') : ''}</div>${coletasAlerta(col[p.id])}
      ${idas.map(i => { const e = i.entrada_em || m[i.id + 'entrada'], s = m[i.id + 'saida']; return `<div class="pq-ida"><p><b>${psqData(i.inicio)} a ${psqData(i.fim)}</b> · ${esc(i.local)}</p>${s ? `<p>Saída registrada em ${psqDataHora(s)}</p>` : e ? `<p>Entrada registrada em ${psqDataHora(e)}</p>${btn('saida', i.id, 'Saímos da UC', 'logout')}` : psqDias(i.inicio) <= 0 ? btn('entrada', i.id, 'Entramos na UC', 'pin') : '<p class="card-sub">Confirmada pela UC</p>'}</div>` }).join('')}</article>`
  }).join('') : k && !conf.length ? '<p class="vazio">Nenhuma pesquisa em campo na sua conta. A credencial aparece aqui depois que a autorização é emitida.</p>' : ''
  $('home-confiro').innerHTML = conf.length ? '<h2 class="secao-tit">Pesquisas na sua UC</h2>' + conf.map(p => `<article class="card"><p class="pq-tit">${esc(p.titulo)}</p><p class="card-sub">${esc(p.uc)} · ${esc(p.responsavel)}${p.suspensa ? ' · suspensa' : ''}</p>
      ${(p.idas || []).map(i => `<div class="pq-ida"><p><b>${psqData(i.inicio)} a ${psqData(i.fim)}</b> · ${esc(i.local)}</p><p class="card-sub">${esc((p.credenciais || []).filter(c => i.participantes.includes(c.id)).map(c => c.nome).join(', '))}</p></div>`).join('')}
      <div class="btn-linha">${btn('equipe', p.id, 'Ver a equipe', 'users')}</div></article>`).join('') : ''
  icones($('tela-home'))
}
const minha = id => App.pacote.minhas.find(p => p.id === id)
function telaCredencial(pid, cid) {
  const p = minha(pid), l = (p.campo.credenciais || []).filter(c => c.situacao !== 'cancelada'), c = l.find(x => x.id === cid) || l[0]
  if (!c) return aviso('Sem credencial neste aparelho. Atualize com internet.')
  const s = situacao(c, p)
  detalhe('Credencial', `${l.length > 1 ? `<label class="pq-campo">Pessoa<select id="cr-quem" data-p="${esc(pid)}">${l.map(x => `<option value="${esc(x.id)}"${x === c ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>` : ''}
    <p class="pq-sit ${s === 'valida' ? 'ok' : 'nao'}">${PSQ_SIT_CRED[s]}</p>${psqCredencialHTML({ ...p, numero: p.aap_numero }, c)}`)
}

// posição: só com a tela aberta, só para o registro
let _fix = null
function iniciarGps(aoLer) {
  _fix = null
  if (!navigator.geolocation) return aoLer(null)
  App.watch = navigator.geolocation.watchPosition(g => { if (!_fix || g.coords.accuracy <= _fix.precisao) _fix = { lat: +g.coords.latitude.toFixed(6), lng: +g.coords.longitude.toFixed(6), precisao: Math.round(g.coords.accuracy) }; aoLer(_fix) }, () => aoLer(_fix), { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 })
}
function pararGps() { if (App.watch != null) { navigator.geolocation.clearWatch(App.watch); App.watch = null } }
const umPonto = () => new Promise(ok => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(g => ok({ lat: +g.coords.latitude.toFixed(6), lng: +g.coords.longitude.toFixed(6), precisao: Math.round(g.coords.accuracy) }), () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }) })

async function marcar(tipo, ida, b) {
  const volta = btnEspera(b), em = new Date().toISOString(), p = await umPonto()      // sem GPS também registra
  await guardar('pesq_ida_marcar', { p_ida: ida, p_tipo: tipo, p_em: em, p_ponto: p }, tipo === 'entrada' ? 'Entrada na UC' : 'Saída da UC')
  volta(); aviso(tipo === 'entrada' ? 'Entrada registrada.' : 'Saída registrada.'); telaHome()
}

// ── Conferir (gestor) ───────────────────────────────────────
const achar = fn => { for (const p of App.pacote?.confiro || []) for (const c of p.credenciais || []) if (fn(c)) return { p, c } }
async function telaConferir() {
  detalhe('Conferir credencial', `${qrScannerSuportado() ? '<button type="button" class="btn btn-prim btn-larg" id="cf-cam" data-icon="search">Ler o QR com a câmera</button>' : '<p class="faixa faixa-aviso">Este navegador não abre a câmera. Digite o número da credencial.</p>'}
    <form id="cf-form" style="margin-top:18px"><label class="pq-campo">Número da credencial<input id="cf-num" autocomplete="off" placeholder="Ex.: 2026/0012-01"><small>Está embaixo do QR. Bastam o ano, o número e o final.</small></label><p class="pq-erro" id="cf-erro" role="alert" hidden></p><button class="btn btn-larg" type="submit">Procurar</button></form>`)
  const nao = t => { $('cf-erro').textContent = t; $('cf-erro').hidden = false }
  $('cf-cam')?.addEventListener('click', async () => {
    const lido = await qrScannerAbrir({ titulo: 'Ler credencial', dica: 'Aponte para o QR da credencial.' }); if (!lido) return
    let tk = null; try { tk = new URL(lido).searchParams.get('c') } catch (_) { }
    if (!tk) return nao('Este QR não é de uma credencial.')
    const r = await sha(tk), x = achar(c => c.resumo === r); x ? telaResultado(x) : nao('Credencial não encontrada entre as pesquisas da sua UC. Atualize com internet; se continuar, trate como irregular.')
  })
  $('cf-form').addEventListener('submit', ev => { ev.preventDefault()
    const d = t => String(t).replace(/\D/g, ''), q = d($('cf-num').value)
    if (q.length < 6) return nao('Digite o ano, o número e o final. Ex.: 2026/0012-01')
    const x = achar(c => d(c.numero).endsWith(q)); x ? telaResultado(x) : nao('Número não encontrado entre as pesquisas da sua UC.') })
}
function telaResultado({ p, c }) {
  const s = situacao(c, p), l = (r, v) => v ? `<div><dt>${r}</dt><dd>${esc(v)}</dd></div>` : '', hoje = (p.idas || []).some(i => i.participantes.includes(c.id) && psqDias(i.inicio) <= 0 && psqDias(i.fim) >= 0)
  detalhe('Resultado', `<div class="card"><p class="pq-sit ${s === 'valida' ? 'ok' : 'nao'}">${PSQ_SIT_CRED[s]}</p><p class="pq-tit">${esc(c.nome)}</p><p class="card-sub">Confira com o documento de identidade.</p>
      ${hoje ? '' : '<p class="faixa faixa-aviso">Não há ida a campo confirmada para esta pessoa hoje.</p>'}
      <dl class="pq-dl">${l('Pesquisa', p.titulo)}${l('Responsável', p.responsavel)}${l('Instituição', p.instituicao)}${l('Válida até', psqData(p.validade))}${l('Coleta', p.coleta ? 'Permitida, conforme a licença SISBIO ' + (p.sisbio || '') : 'Não permitida')}${l('Condições', p.condicoes)}</dl></div>
    <form id="cf-reg"><label class="pq-campo">O que encontrou<textarea name="obs" rows="3"></textarea><small>Obrigatório se estiver irregular.</small></label><p class="pq-erro" role="alert" hidden></p>
      <div class="btn-linha"><button class="btn btn-prim" type="submit" value="1">Regular</button><button class="btn btn-perigo" type="submit" value="0">Irregular</button></div></form>`)
  $('cf-reg').addEventListener('submit', async ev => { ev.preventDefault()
    const ok = ev.submitter?.value === '1', obs = ev.target.elements.obs.value.trim(), er = ev.target.querySelector('.pq-erro')
    if (!ok && obs.length < 10) { er.textContent = 'Conte o que encontrou (pelo menos 10 letras).'; er.hidden = false; return }
    const volta = btnEspera(ev.submitter), em = new Date().toISOString(), g = await umPonto(); volta()
    await guardar('pesq_abordagem', { p: { uuid: uuid(), credencial_id: c.id, regular: ok, observacao: obs, em, lat: g?.lat ?? null, lng: g?.lng ?? null } }, `Conferência de ${c.nome}: ${ok ? 'regular' : 'irregular'}`)
    aviso('Conferência guardada.'); tela('tela-home') })
}
function telaEquipe(id) {
  const p = App.pacote.confiro.find(x => x.id === id)
  detalhe('Equipe', `<div class="card"><p class="pq-tit">${esc(p.titulo)}</p></div>${(p.credenciais || []).map(c => { const s = situacao(c, p); return `<div class="card pq-linha"><div><p class="pq-tit">${esc(c.nome)}</p><p class="card-sub" style="margin:0">${esc(c.funcao === 'responsavel' ? 'Responsável' : PSQ_FUNCOES[c.funcao] || c.funcao)} · ${PSQ_SIT_CRED[s]}</p></div>${btn('resultado', c.id, 'Conferir', 'check')}</div>` }).join('')}`)
}

async function telaFila() {
  const l = (await fila()).reverse(), n = l.filter(x => x.estado !== 'enviado').length
  $('fila-sub').textContent = n ? `${n} no aparelho, a enviar` : 'Tudo enviado'
  $('fila-lista').innerHTML = l.map(x => `<div class="card"><div class="pq-linha"><p class="pq-tit">${esc(x.titulo)}</p><span class="selo ${x.estado === 'enviado' ? 'selo-ok' : x.estado === 'erro' ? 'selo-erro' : 'selo-aviso'}">${x.estado === 'enviado' ? 'Enviado' : x.estado === 'erro' ? 'Não aceito' : x.dados_ok ? fotosFaltam(x) : 'A enviar'}</span></div>
    <p class="card-sub" style="margin:0">${psqDataHora(x.criado_em)}</p>${x.erro ? `<p class="pq-erro">${esc(x.erro)}</p>` : ''}${filaAcoes(x)}</div>`).join('') || '<p class="vazio">Nada registrado neste aparelho ainda.</p>'
  icones($('fila-lista'))
}
async function sair(ev) {
  const b = ev.currentTarget
  if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para sair'; setTimeout(() => { b.dataset.certeza = ''; b.textContent = 'Sair da conta' }, 5000); return }
  for (const k of ['pacote', 'usuario', 'pin_hash', 'pin_dono', 'coletor']) await gravaCfg(k, null)
  App.pacote = App.usuario = null
  try { await db.auth.signOut({ scope: 'local' }) } catch (_) { }
  tela('tela-login')
}

$('form-login').addEventListener('submit', entrar)
$('pin-keypad').addEventListener('click', ev => { const b = ev.target.closest('.pin-key'); if (b) teclaPin(b.dataset.v || (b.id === 'pin-apagar' ? 'apagar' : 'ok')) })
$('btn-esqueci-pin').addEventListener('click', () => { App.esqueceuPin = true; tela('tela-login') })
document.querySelectorAll('.pill-btn').forEach(b => b.addEventListener('click', () => tela(b.dataset.tela)))
$('btn-voltar').addEventListener('click', () => App.volta ? App.volta() : tela('tela-home'))
$('btn-atualizar').addEventListener('click', async ev => { const v = btnEspera(ev.currentTarget); try { await baixar(true); await enviar() } finally { v() } })
$('btn-conferir').addEventListener('click', telaConferir)
$('btn-enviar-agora').addEventListener('click', async ev => { const v = btnEspera(ev.currentTarget); try { if (await enviar({ tambemErros: true }) === false) aviso('Sem internet, ou a senha precisa ser digitada de novo.') } finally { v() } })
$('btn-ajuda').addEventListener('click', () => { if (typeof guiaAbrirCentral === 'function') guiaAbrirCentral() })
$('btn-trocar-pin').addEventListener('click', () => abrirPin('criar'))
$('btn-sair').addEventListener('click', sair)
document.addEventListener('change', ev => { if (ev.target.id === 'cr-quem') telaCredencial(ev.target.dataset.p, ev.target.value) })
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return
  const { a, id } = b.dataset
  if (a === 'credencial') telaCredencial(id); if (a === 'coleta') telaColeta(id); if (a === 'coletas') telaColetas(id); if (a === 'corrigir') telaColeta(b.dataset.p, id); if (a === 'descartar') descartar(id, b); if (a === 'entrada' || a === 'saida') marcar(a, id, b)
  if (a === 'equipe') telaEquipe(id); if (a === 'resultado') telaResultado(achar(c => c.id === id))
})
addEventListener('online', () => { if (App.usuario) baixar().then(() => enviar()) }); addEventListener('offline', () => conexao(false))
document.addEventListener('visibilitychange', () => { if (!document.hidden && App.usuario && !$('pill-nav').hidden) enviar() })
boot()
