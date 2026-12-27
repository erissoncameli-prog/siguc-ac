// ── SIGUC-AC · Projetos do Mapa das UCs — app de campo (WebGIS, etapa 7d, docs/mapa-ucs/plano-webgis.md) ──
// pages/projeto-campo.html. Leva um projeto de acompanhamento para o celular e deixa anotar no
// diário SEM internet; a fila envia quando houver sinal (projeto_diario_campo, migration 377).
// REGRA QUE MANDA AQUI: nada impede o trabalho de campo. A anotação é guardada no aparelho no
// toque em "Guardar"; enviar é tarefa da fila, que tenta de novo sozinha.
//   • Sem internet: o desenho do projeto (itens), os limites das UCs e dos municípios (arquivos do
//     próprio app, no service worker) e a posição do GPS. A imagem de satélite só com internet.
//   • A posição é lida só com a tela de um projeto aberta (watchPosition parado ao sair) e só vai
//     ao servidor dentro de uma anotação, quando a pessoa deixa "Incluir minha posição" marcado.
//   • Login da conta do SIGUC + PIN do aparelho (o mesmo jeito dos outros apps de campo).

const PC_VERSAO = '1.0.0'
const PC_FUNDO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const PC_PERTO_M = 200        // item sugerido na anotação: o que contém a pessoa, ou o mais perto até 200 m
const App = { usuario: null, pinModo: 'abrir', esqueceuPin: false, projeto: null, mapa: null, camadas: null, eu: null, euCirc: null, gps: null, watch: null, primeiroFix: true }

const $ = id => document.getElementById(id)
const h = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const ic = n => (typeof bico === 'function' ? bico(n) : '')
const icones = r => { if (typeof bIconsAplicar === 'function') bIconsAplicar(r || document) }
const num = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const dataHoraBR = s => { if (!s) return '—'; const d = new Date(s); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }
const distTexto = m => m < 1000 ? `${num(m)} m` : `${num(m / 1000, m < 10000 ? 1 : 0)} km`
const titulo = t => String(t || 'Projeto').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '').trim() || 'Projeto'
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const x = Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

let _toastT = null
function aviso(msg) {
  let t = $('toast-s')
  if (!t) { t = document.createElement('div'); t.id = 'toast-s'; t.className = 'toast-s'; t.setAttribute('role', 'status'); document.body.appendChild(t) }
  t.textContent = msg; t.hidden = false
  clearTimeout(_toastT); _toastT = setTimeout(() => { t.hidden = true }, 3800)
}

function confirmar({ titulo: tt, texto, ok = 'Confirmar', perigo = false }) {
  return new Promise(res => {
    const f = document.createElement('div')
    f.className = 'dlg-fundo'
    f.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${h(tt)}</h2><p>${h(texto)}</p>
      <div class="btn-linha"><button type="button" class="btn" data-r="0">Cancelar</button>
      <button type="button" class="btn ${perigo ? 'btn-perigo' : 'btn-prim'}" data-r="1">${h(ok)}</button></div></div>`
    const origem = document.activeElement
    const fim = r => { f.remove(); document.removeEventListener('keydown', tecla); if (origem && origem.focus) origem.focus(); res(r) }
    const tecla = ev => { if (ev.key === 'Escape') fim(false) }
    f.addEventListener('click', ev => { const b = ev.target.closest('[data-r]'); if (b) fim(b.dataset.r === '1'); else if (ev.target === f) fim(false) })
    document.addEventListener('keydown', tecla)
    document.body.appendChild(f)
    f.querySelector('[data-r="0"]').focus()
  })
}

// ════════════════════════════════════════════════════════════════
// Navegação
// ════════════════════════════════════════════════════════════════
const TELAS_COM_NAV = ['tela-home', 'tela-fila', 'tela-config']
function mostrarTela(id) {
  if (id !== 'tela-projeto') pararGps()
  document.querySelectorAll('.tela').forEach(t => { t.hidden = t.id !== id })
  sigucCorBarra($(id)?.classList.contains('lock'))
  const nav = TELAS_COM_NAV.includes(id)
  $('pill-nav').hidden = !nav
  if (typeof guiaBotaoFlutuanteVisivel === 'function') guiaBotaoFlutuanteVisivel(nav)
  document.body.classList.toggle('com-nav', nav)
  document.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('ativa', b.dataset.tela === id))
  if (nav && typeof luzNavMontar === 'function') luzNavMontar('.pill-nav')
  window.scrollTo(0, 0)
  if (id === 'tela-home') renderHome()
  if (id === 'tela-fila') renderFila()
  if (id === 'tela-config') renderConfig()
}

// ════════════════════════════════════════════════════════════════
// Entrada: sessão → PIN
// ════════════════════════════════════════════════════════════════
async function pinHash(pin, uid) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + uid))
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('')
}

async function boot() {
  try { await _pcReady } catch (e) { console.warn('[projeto-campo] ambiente:', e && e.message) }
  if ('serviceWorker' in navigator && !window.Capacitor) {
    navigator.serviceWorker.register('/pwa/sw.js', { scope: '/pages/projeto-campo.html' }).catch(console.warn)
  }
  await pcOfflineInit()
  pcOfflinePersistir()
  pcOfflineLimpar().catch(() => { })
  icones()
  const pedido = new URLSearchParams(location.search).get('projeto')
  if (pedido) { await pcSetConfig('levar', pedido); history.replaceState(null, '', location.pathname) }

  const cache = await pcGetConfig('usuario'), pin = await pcGetConfig('pin_hash'), dono = await pcGetConfig('pin_dono')
  if (cache && pin && dono === cache.id) { App.usuario = cache; abrirPin('abrir'); return }
  if (db) {
    try {
      const { data: { session } } = await db.auth.getSession()
      if (session) { await aposAutenticar(session); return }
    } catch (e) { console.warn('[projeto-campo] sessão:', e && e.message) }
  }
  mostrarTela('tela-login')
}

async function entrar(ev) {
  ev.preventDefault()
  const email = $('login-email').value.trim(), senha = $('login-senha').value, erro = $('login-erro')
  erro.textContent = ''
  try { await _pcReady } catch (_) { }
  if (!db) { erro.textContent = 'Sem conexão. O primeiro acesso precisa de internet.'; return }
  if (!email || !senha) { erro.textContent = 'Preencha e-mail e senha.'; return }
  const restaura = typeof btnEspera === 'function' ? btnEspera($('btn-login')) : () => { }
  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password: senha })
    if (error) { erro.textContent = error.status === 400 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.'; return }
    $('login-senha').value = ''
    await aposAutenticar(data.session, true)
  } catch (e) { erro.textContent = 'Não foi possível entrar: ' + (e.message || 'tente de novo.') }
  finally { restaura() }
}

async function aposAutenticar(session, viaSenha = false) {
  const { data: u, error } = await db.from('usuarios').select('id, nome_completo, ativo, deve_trocar_senha').eq('id', session.user.id).maybeSingle()
  if (error) {   // sem resposta não é conta inativa: a sessão fica
    $('login-erro').textContent = 'Sem conexão para conferir seu acesso. Tente de novo.'
    mostrarTela('tela-login'); return
  }
  if (!u || u.ativo !== true) {
    // desativada: sai de todos os aparelhos; não encontrada aqui: só deste app
    await db.auth.signOut({ scope: u ? 'global' : 'local' }).catch(() => { })
    $('login-erro').textContent = 'Conta inativa ou não encontrada. Fale com a gestão do seu setor.'
    mostrarTela('tela-login'); return
  }
  if (u.deve_trocar_senha) {
    await db.auth.signOut({ scope: 'local' }).catch(() => { })
    $('login-erro').textContent = 'Você ainda está com a senha provisória. Troque a senha na plataforma (computador) e volte aqui.'
    mostrarTela('tela-login'); return
  }
  App.usuario = { id: u.id, nome: u.nome_completo }
  await pcSetConfig('usuario', App.usuario)
  const pin = await pcGetConfig('pin_hash'), dono = await pcGetConfig('pin_dono')
  if (!pin || dono !== u.id || App.esqueceuPin) { App.esqueceuPin = false; await pcSetConfig('pin_hash', null); abrirPin('criar'); return }
  if (viaSenha) entrarHome(); else abrirPin('abrir')
}

let _pin = '', _pinPrimeiro = null
function abrirPin(modo) {
  App.pinModo = modo; _pin = ''; _pinPrimeiro = null
  $('pin-nome').textContent = (App.usuario?.nome || '').split(' ')[0] || 'Olá'
  $('pin-dica').textContent = modo === 'criar' ? 'Crie um PIN de 4 dígitos para abrir o app' : 'Digite seu PIN de campo'
  $('btn-esqueci-pin').hidden = modo === 'criar'
  $('pin-erro').textContent = ''
  $('pin-off').hidden = navigator.onLine
  pintarPin()
  mostrarTela('tela-pin')
}
function pintarPin() {
  const d = $('pin-display')
  if (typeof pinBaralhoPintar === 'function' && pinBaralhoPintar(d, _pin)) return
  d.querySelectorAll('.pin-dot').forEach((x, i) => x.classList.toggle('ativo', i < _pin.length))
}
async function pinResultado(ok) {
  const d = $('pin-display')
  if (typeof pinBaralhoAprovar === 'function') await (ok ? pinBaralhoAprovar(d) : pinBaralhoRecusar(d))
  _pin = ''; pintarPin()
}
async function pinConferir() {
  const d = $('pin-display')
  if (App.pinModo === 'criar' && _pinPrimeiro === null) {
    _pinPrimeiro = _pin; _pin = ''; pintarPin()
    $('pin-dica').textContent = 'Digite o mesmo PIN de novo para confirmar'
    return
  }
  if (typeof pinBaralhoFechar === 'function') await pinBaralhoFechar(d)
  try {
    if (App.pinModo === 'criar') {
      if (_pin !== _pinPrimeiro) {
        $('pin-erro').textContent = 'Os PINs não são iguais. Comece de novo.'
        _pinPrimeiro = null; $('pin-dica').textContent = 'Crie um PIN de 4 dígitos para abrir o app'
        await pinResultado(false); return
      }
      await pcSetConfig('pin_hash', await pinHash(_pin, App.usuario.id))
      await pcSetConfig('pin_dono', App.usuario.id)
      await pinResultado(true); entrarHome(); return
    }
    const ok = (await pinHash(_pin, App.usuario.id)) === (await pcGetConfig('pin_hash'))
    if (!ok) { $('pin-erro').textContent = 'PIN incorreto.'; await pinResultado(false); return }
    await pinResultado(true); entrarHome()
  } catch (e) { $('pin-erro').textContent = 'Não foi possível conferir o PIN.'; await pinResultado(false) }
}

// ════════════════════════════════════════════════════════════════
// Início: projetos no aparelho e projetos para levar
// ════════════════════════════════════════════════════════════════
// Guias (js/guia-app.js + js/projeto-campo-guias.js). Nunca bloqueiam: sem os arquivos, o app segue igual.
function iniciarGuias() {
  if (typeof guiaDefinir !== 'function' || typeof PROJETOS_GUIAS === 'undefined') { $('btn-ajuda').hidden = true; return }
  guiaDefinir(PROJETOS_GUIAS)
  guiaConvite({ container: '#tela-home', guia: 'levar-projeto', texto: 'Um guia curto mostra como levar um projeto para o campo.' })
  guiaBotaoFlutuante()
}

async function entrarHome() {
  mostrarTela('tela-home')
  iniciarGuias()
  atualizarBadge()
  if (await atualizarConexao()) {
    pcSyncRodar().then(() => { atualizarBadge(); renderHome() })
    const levar = await pcGetConfig('levar')
    if (levar) { await pcSetConfig('levar', null); await levarProjeto(levar, true) }
  }
}

async function atualizarConexao() {
  const on = await pcSyncTemConexao()
  ;['chip-con', 'chip-con2'].forEach(id => { const c = $(id); if (!c) return; c.textContent = on ? 'Online' : 'Offline'; c.classList.toggle('on', on); c.classList.toggle('off', !on) })
  return on
}

async function atualizarBadge() {
  const n = (await pcNotasPendentes()).length
  const b = $('badge-fila'); b.textContent = n; b.hidden = !n
}

async function renderHome() {
  $('home-ola').textContent = 'Olá, ' + ((App.usuario?.nome || '').split(' ')[0] || '')
  const locais = await pcListarProjetos(), pend = await pcNotasPendentes()
  const ap = $('home-aparelho')
  ap.innerHTML = locais.length ? locais.map(r => {
    const p = r.detalhe.projeto, n = pend.filter(x => x.projeto_id === r.id).length
    return `<div class="card pc-cart" data-id="${h(r.id)}">
      <div class="pc-cart-cab"><strong>${h(titulo(p.titulo))}</strong>${n ? `<span class="selo selo-aviso">${n} a enviar</span>` : ''}</div>
      <p class="card-sub">${h(p.uc_nome || p.unidade_sigla || '')}${(r.detalhe.itens || []).length} ${(r.detalhe.itens || []).length === 1 ? 'item' : 'itens'} · baixado em ${h(dataHoraBR(r.baixado_em))}</p>
      <div class="btn-linha">
        <button type="button" class="btn btn-prim" data-acao="abrir" data-icon="map">Abrir</button>
        <button type="button" class="btn" data-acao="atualizar" data-icon="refresh-cw">Atualizar</button>
        <button type="button" class="btn" data-acao="tirar" data-icon="trash" aria-label="Tirar do aparelho"></button>
      </div></div>`
  }).join('') : '<p class="vazio">Nenhum projeto no aparelho ainda. Escolha abaixo, com internet, o que vai levar para o campo.</p>'
  icones(ap)
  const lv = $('home-levar')
  if (!(await pcSyncTemConexao())) { lv.innerHTML = '<p class="vazio">Sem internet agora. Para levar outro projeto, abra o app com sinal.</p>'; return }
  lv.innerHTML = '<p class="vazio">Carregando os projetos que você vê…</p>'
  try {
    const { data, error } = await db.rpc('projetos_listar')
    if (error) throw error
    const ja = new Set(locais.map(r => r.id))
    const lista = (data || []).filter(p => !ja.has(p.id) && !['concluido', 'arquivado'].includes(p.status))
    lv.innerHTML = lista.length ? lista.map(p => `<div class="card pc-cart" data-id="${h(p.id)}">
        <div class="pc-cart-cab"><strong>${h(titulo(p.titulo))}</strong></div>
        <p class="card-sub">${h(p.uc_nome || p.unidade_sigla || '')} · ${p.n_itens || 0} ${p.n_itens === 1 ? 'item' : 'itens'}</p>
        <button type="button" class="btn" data-acao="levar" data-icon="download">Levar para o campo</button></div>`).join('')
      : '<p class="vazio">Não há outro projeto em andamento que você possa ver.</p>'
    icones(lv)
  } catch (e) { lv.innerHTML = `<p class="vazio">Não foi possível listar os projetos agora.</p>` }
}

async function levarProjeto(id, abrirDepois) {
  try {
    const { data, error } = await db.rpc('projeto_detalhe', { p_projeto: id })
    if (error || !data || !data.projeto) throw error || new Error('projeto não encontrado')
    await pcSalvarProjeto(data)
    aviso('Projeto guardado no aparelho: abre sem internet.')
    if (abrirDepois) abrirProjeto(id); else renderHome()
  } catch (e) { aviso('Não foi possível baixar o projeto: ' + (pcSyncErroConteudo(e) || 'tente de novo com internet.')) }
}

async function aoClicarHome(ev) {
  const b = ev.target.closest('[data-acao]'); if (!b) return
  const id = b.closest('[data-id]')?.dataset.id; if (!id) return
  const a = b.dataset.acao
  if (a === 'abrir') abrirProjeto(id)
  else if (a === 'levar') { const r = typeof btnEspera === 'function' ? btnEspera(b) : () => { }; await levarProjeto(id, false); r() }
  else if (a === 'atualizar') {
    const r = typeof btnEspera === 'function' ? btnEspera(b) : () => { }
    try { aviso((await pcSyncAtualizarProjeto(id)) ? 'Projeto atualizado.' : 'Sem internet agora: o projeto continua como estava.'); renderHome() }
    catch (e) { aviso('Não foi possível atualizar: ' + (pcSyncErroConteudo(e) || 'tente de novo.')) }
    finally { r() }
  } else if (a === 'tirar') {
    if ((await pcNotasPendentes(id)).length) { aviso('Há anotações deste projeto ainda não enviadas. Envie antes de tirar o projeto do aparelho.'); return }
    if (!(await confirmar({ titulo: 'Tirar do aparelho?', texto: 'O projeto continua na plataforma; só deixa de abrir sem internet neste celular.', ok: 'Tirar', perigo: true }))) return
    await pcTirarProjeto(id); renderHome()
  }
}

// ════════════════════════════════════════════════════════════════
// Projeto: mapa, posição, itens e diário
// ════════════════════════════════════════════════════════════════
async function abrirProjeto(id) {
  const reg = await pcProjeto(id)
  if (!reg) { aviso('Este projeto não está no aparelho.'); return }
  App.projeto = reg.detalhe
  const p = App.projeto.projeto
  $('pc-titulo').textContent = titulo(p.titulo)
  $('pc-sub').textContent = `${(App.projeto.itens || []).length} itens · baixado em ${dataHoraBR(reg.baixado_em)}`
  mostrarTela('tela-projeto')
  atualizarConexao()
  montarMapa()
  desenharItens()
  renderItens()
  renderDiario()
  iniciarGps()
}

function montarMapa() {
  if (App.mapa) { App.mapa.invalidateSize(); return }
  if (typeof L === 'undefined') { $('pc-mapa').innerHTML = '<p class="vazio">O mapa não carregou. Os itens e o diário continuam abaixo.</p>'; return }
  // "reduzir movimento" desliga as transições da base visual; com a animação de zoom do Leaflet
  // ligada a camada ficava presa no meio da animação (escala 16×) — sem animação nesse caso
  const reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const m = L.map('pc-mapa', { zoomControl: true, attributionControl: true, zoomAnimation: !reduz, fadeAnimation: !reduz, markerZoomAnimation: !reduz }).setView([-9.3, -70], 7)
  L.tileLayer(PC_FUNDO, { maxZoom: 18, maxNativeZoom: 17, attribution: 'Esri World Imagery' }).addTo(m)
  App.camadas = { fundo: L.layerGroup().addTo(m), itens: L.featureGroup().addTo(m) }
  App.mapa = m
  // limites de referência: arquivos do próprio app (guardados pelo service worker)
  const ref = (url, estilo, rotulo) => fetch(url).then(r => r.ok ? r.json() : null).then(gj => {
    if (gj) L.geoJSON(gj, { style: estilo, interactive: !!rotulo, onEachFeature: rotulo ? (f, l) => l.bindTooltip(rotulo(f.properties || {}), { sticky: true }) : null }).addTo(App.camadas.fundo)
  }).catch(() => { })
  ref('/data/municipios_acre.geojson', { color: '#FFFFFF', weight: 1, opacity: 0.7, fill: false })
  ref('/data/uc_acre.geojson', { color: '#22C55E', weight: 2, fill: false, dashArray: '6 4' }, p => p.nome_full || p.nome)
}

function desenharItens() {
  if (!App.mapa) return
  App.camadas.itens.clearLayers()
  ;(App.projeto.itens || []).forEach(it => {
    if (!it.geometria) return
    const cor = it.cor || '#FACC15'
    const l = L.geoJSON(it.geometria, {
      style: { color: cor, weight: 3, fillColor: cor, fillOpacity: 0.18 },
      pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 8, color: '#fff', weight: 2, fillColor: cor, fillOpacity: 1 }),
    }).bindTooltip(h(it.nome || 'Item'))
    l.addTo(App.camadas.itens)
  })
  const b = App.camadas.itens.getBounds()
  if (b.isValid()) App.mapa.fitBounds(b, { padding: [30, 30], maxZoom: 16, animate: false })
}

// distância (m) da posição até um item e se está dentro
function medirItem(it, ponto) {
  try {
    const g = it.geometria; if (!g) return null
    const pt = turf.point(ponto)
    if (/Polygon/.test(g.type)) {
      const f = turf.feature(g)
      if (turf.booleanPointInPolygon(pt, f)) return { dentro: true, m: 0 }
      const linhas = []
      turf.flattenEach(turf.polygonToLine(f), l => { if (l.geometry.type === 'LineString') linhas.push(l); else l.geometry.coordinates.forEach(c => linhas.push(turf.lineString(c))) })
      return { dentro: false, m: Math.min(...linhas.map(l => turf.pointToLineDistance(pt, l, { units: 'meters' }))) }
    }
    if (/LineString/.test(g.type)) {
      const ls = g.type === 'LineString' ? [g.coordinates] : g.coordinates
      return { dentro: false, m: Math.min(...ls.map(c => turf.pointToLineDistance(pt, turf.lineString(c), { units: 'meters' }))) }
    }
    if (g.type === 'Point') return { dentro: false, m: turf.distance(pt, turf.point(g.coordinates), { units: 'meters' }) }
  } catch (_) { }
  return null
}

// o item da anotação: o que contém a pessoa, ou o mais perto até 200 m
function itemSugerido() {
  if (!App.gps) return null
  const ponto = [App.gps.lng, App.gps.lat]
  const ms = (App.projeto.itens || []).map(it => ({ it, d: medirItem(it, ponto) })).filter(x => x.d)
  const dentro = ms.find(x => x.d.dentro); if (dentro) return dentro.it
  const perto = ms.filter(x => x.d.m <= PC_PERTO_M).sort((a, b) => a.d.m - b.d.m)[0]
  return perto ? perto.it : null
}

function renderItens() {
  const box = $('pc-itens'), itens = App.projeto.itens || []
  const ponto = App.gps ? [App.gps.lng, App.gps.lat] : null
  box.innerHTML = itens.length ? itens.map(it => {
    const d = ponto ? medirItem(it, ponto) : null
    return `<button type="button" class="card pc-item" data-item="${h(it.id)}">
      <span class="pc-cor" style="background:${h(it.cor || '#FACC15')}"></span>
      <span class="pc-item-txt"><strong>${h(it.nome || 'Item')}</strong><small>${h(it.descricao || '')}</small></span>
      <span class="pc-dist">${d ? (d.dentro ? 'você está dentro' : distTexto(d.m)) : ''}</span></button>`
  }).join('') : '<p class="vazio">Este projeto ainda não tem itens no mapa.</p>'
  // situação no topo
  const onde = $('pc-onde')
  if (!App.gps) return
  const ms = itens.map(it => ({ it, d: medirItem(it, ponto) })).filter(x => x.d).sort((a, b) => a.d.m - b.d.m)
  const prec = `±${num(App.gps.precisao)} m`
  onde.innerHTML = !ms.length ? `Sua posição: ${num(App.gps.lat, 5)}°, ${num(App.gps.lng, 5)}° (${prec}).`
    : ms[0].d.dentro ? `Você está <strong>dentro de ${h(ms[0].it.nome || 'um item')}</strong> (${prec}).`
      : `Item mais perto: <strong>${h(ms[0].it.nome || 'Item')}</strong>, a ${distTexto(ms[0].d.m)} (${prec}).`
}

async function renderDiario() {
  const box = $('pc-diario'), p = App.projeto.projeto
  const locais = (await pcListarNotas(p.id)).filter(n => n.estado !== 'enviada')
  const nomeItem = id => (App.projeto.itens || []).find(i => i.id === id)?.nome
  const linha = (d, local) => `<div class="card pc-nota${local ? ' pc-nota-local' : ''}">
      <div class="pc-nota-cab"><strong>${h(local ? 'Você' : d.autor_nome || '—')}</strong><span>${h(dataHoraBR(d.registrado_em || d.criado_em))}</span>
        ${local ? `<span class="selo ${d.estado === 'erro' ? 'selo-erro' : 'selo-aviso'}">${d.estado === 'erro' ? 'não enviada' : 'a enviar'}</span>` : d.origem === 'campo' ? '<span class="selo selo-cinza">em campo</span>' : ''}</div>
      ${nomeItem(d.item_id) ? `<p class="card-sub">Sobre: ${h(nomeItem(d.item_id))}</p>` : ''}
      <p>${h(d.texto)}</p>${d.lat != null ? `<p class="card-sub">Ponto: ${num(d.lat, 5)}°, ${num(d.lng, 5)}°</p>` : ''}
      ${d.erro ? `<p class="lock-erro">${h(d.erro)}</p>` : ''}</div>`
  const server = (App.projeto.diario || []).slice(0, 30)
  box.innerHTML = locais.map(n => linha(n, true)).join('') + server.map(d => linha(d, false)).join('')
    || '<p class="vazio">Nada anotado ainda.</p>'
}

// ── GPS: só com a tela do projeto aberta ─────────────────────────────────
function iniciarGps() {
  pararGps()
  App.primeiroFix = true
  if (!('geolocation' in navigator)) { $('pc-onde').textContent = 'Este aparelho não informa a posição. Dá para anotar sem o ponto.'; return }
  App.watch = navigator.geolocation.watchPosition(pos => {
    App.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, precisao: pos.coords.accuracy || 0, em: new Date().toISOString() }
    if (App.mapa) {
      const ll = [App.gps.lat, App.gps.lng]
      if (!App.eu) {
        App.euCirc = L.circle(ll, { radius: App.gps.precisao, color: '#2563EB', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(App.mapa)
        App.eu = L.circleMarker(ll, { radius: 7, color: '#fff', weight: 3, fillColor: '#2563EB', fillOpacity: 1 }).addTo(App.mapa).bindTooltip('Você')
      } else { App.eu.setLatLng(ll); App.euCirc.setLatLng(ll).setRadius(App.gps.precisao) }
    }
    renderItens()
  }, err => {
    $('pc-onde').textContent = err.code === 1 ? 'A posição está bloqueada para este app. Libere a localização nas configurações do aparelho, ou anote sem o ponto.'
      : 'Ainda sem sinal de GPS. Dá para anotar sem o ponto.'
  }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 })
}
function pararGps() {
  if (App.watch != null && navigator.geolocation) { try { navigator.geolocation.clearWatch(App.watch) } catch (_) { } }
  App.watch = null
}

// ── anotar ──────────────────────────────────────────────────────────────
function abrirAnotar() {
  const p = App.projeto.projeto, sug = itemSugerido()
  const f = document.createElement('div')
  f.className = 'dlg-fundo'
  const gps = App.gps
  f.innerHTML = `<form class="dlg pc-anotar" role="dialog" aria-modal="true" aria-labelledby="an-t" novalidate>
    <h2 id="an-t">Anotar no diário</h2>
    <label class="campo" for="an-texto">O que você viu</label>
    <textarea id="an-texto" rows="5" maxlength="4000" required placeholder="Ex.: ramal aberto na borda norte, cerca de 2 ha de roçado novo"></textarea>
    <label class="campo" for="an-item">Sobre</label>
    <select id="an-item"><option value="">O projeto todo</option>${(App.projeto.itens || []).map(i => `<option value="${h(i.id)}"${sug && sug.id === i.id ? ' selected' : ''}>${h(i.nome || 'Item')}</option>`).join('')}</select>
    <label class="pc-check"><input type="checkbox" id="an-gps"${gps ? ' checked' : ' disabled'}>
      <span>${gps ? `Incluir minha posição (${num(gps.lat, 5)}°, ${num(gps.lng, 5)}°, ±${num(gps.precisao)} m). Ela fica no diário do projeto.` : 'Sem posição do GPS agora: a anotação vai sem o ponto.'}</span></label>
    <p class="lock-erro" id="an-erro" role="alert"></p>
    <div class="btn-linha"><button type="button" class="btn" data-r="0">Cancelar</button><button type="submit" class="btn btn-prim">Guardar</button></div>
  </form>`
  const fim = () => { f.remove(); document.removeEventListener('keydown', tecla); $('btn-anotar').focus() }
  const tecla = ev => { if (ev.key === 'Escape') fim() }
  f.addEventListener('click', ev => { if (ev.target.closest('[data-r="0"]') || ev.target === f) fim() })
  f.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault()
    const texto = $('an-texto').value.trim()
    if (texto.length < 3) { $('an-erro').textContent = 'Escreva pelo menos 3 letras.'; return }
    const comGps = gps && $('an-gps').checked
    const n = { uuid_cliente: uuid(), projeto_id: p.id, item_id: $('an-item').value || null, texto,
      lat: comGps ? gps.lat : null, lng: comGps ? gps.lng : null, precisao_m: comGps ? Math.round(gps.precisao * 10) / 10 : null,
      registrado_em: new Date().toISOString(), estado: 'pendente', autor_id: App.usuario.id }
    await pcSalvarNota(n)
    fim()
    aviso('Anotação guardada no aparelho.')
    renderDiario(); atualizarBadge()
    pcSyncRodar().then(r => { if (r.enviadas) aviso('Anotação enviada.'); renderDiario(); atualizarBadge() })
  })
  document.addEventListener('keydown', tecla)
  document.body.appendChild(f)
  $('an-texto').focus()
}

// ════════════════════════════════════════════════════════════════
// Fila e ajustes
// ════════════════════════════════════════════════════════════════
async function renderFila() {
  const notas = await pcListarNotas(), projetos = await pcListarProjetos()
  const nomeP = id => titulo(projetos.find(r => r.id === id)?.detalhe.projeto.titulo || 'Projeto')
  const pend = notas.filter(n => n.estado !== 'enviada')
  $('fila-sub').textContent = pend.length ? `${pend.length} para enviar` : 'Tudo enviado'
  const selo = n => n.estado === 'enviada' ? '<span class="selo selo-ok">enviada</span>' : n.estado === 'erro' ? '<span class="selo selo-erro">não enviada</span>' : '<span class="selo selo-aviso">a enviar</span>'
  $('fila-lista').innerHTML = notas.length ? notas.map(n => `<div class="card fila-item">
      <div class="pc-nota-cab"><strong>${h(nomeP(n.projeto_id))}</strong>${selo(n)}</div>
      <p class="card-sub">${h(dataHoraBR(n.registrado_em))}${n.lat != null ? ' · com o ponto' : ''}</p>
      <p>${h(n.texto)}</p>${n.erro ? `<p class="lock-erro">${h(n.erro)}</p>` : ''}</div>`).join('')
    : '<p class="vazio">Nenhuma anotação no aparelho.</p>'
}

async function enviarAgora() {
  const b = $('btn-enviar-agora'), r = typeof btnEspera === 'function' ? btnEspera(b) : () => { }
  try {
    const s = await pcSyncRodar({ tambemErros: true })
    aviso(s.offline ? 'Sem internet agora. As anotações continuam guardadas.' : s.enviadas ? `${s.enviadas} ${s.enviadas === 1 ? 'anotação enviada' : 'anotações enviadas'}.` : s.erros ? 'Há anotações que o servidor recusou; veja o motivo.' : 'Nada para enviar.')
  } finally { r(); renderFila(); atualizarBadge() }
}

function renderConfig() {
  $('cfg-nome').textContent = App.usuario?.nome || ''
  $('cfg-versao').textContent = PC_VERSAO
}

async function sair() {
  const n = (await pcNotasPendentes()).length
  if (!(await confirmar({ titulo: 'Sair da conta?', texto: n ? `Há ${n} anotação(ões) ainda não enviada(s). Elas ficam guardadas e sobem quando você entrar de novo.` : 'Para voltar, você vai precisar de internet e da sua senha.', ok: 'Sair', perigo: true }))) return
  try { await db.auth.signOut({ scope: 'local' }) } catch (_) { }
  await pcSetConfig('pin_hash', null); await pcSetConfig('pin_dono', null)
  App.usuario = null
  mostrarTela('tela-login')
}

// ════════════════════════════════════════════════════════════════
// Ligações
// ════════════════════════════════════════════════════════════════
function ligar() {
  $('form-login').addEventListener('submit', entrar)
  $('pin-keypad').addEventListener('click', ev => {
    const k = ev.target.closest('.pin-key'); if (!k) return
    if (k.id === 'pin-apagar') { _pin = _pin.slice(0, -1); pintarPin(); return }
    if (k.id === 'pin-ok') { if (_pin.length === 4) pinConferir(); return }
    if (_pin.length >= 4) return
    _pin += k.dataset.v; pintarPin()
    if (_pin.length === 4) pinConferir()
  })
  $('btn-esqueci-pin').addEventListener('click', async () => {
    App.esqueceuPin = true
    try { await db.auth.signOut({ scope: 'local' }) } catch (_) { }
    mostrarTela('tela-login')
  })
  document.querySelectorAll('.pill-btn').forEach(b => b.addEventListener('click', () => mostrarTela(b.dataset.tela)))
  $('home-aparelho').addEventListener('click', aoClicarHome)
  $('home-levar').addEventListener('click', aoClicarHome)
  $('btn-projeto-voltar').addEventListener('click', () => mostrarTela('tela-home'))
  $('btn-anotar').addEventListener('click', abrirAnotar)
  $('btn-centrar').addEventListener('click', () => { if (App.gps && App.mapa) App.mapa.setView([App.gps.lat, App.gps.lng], Math.max(App.mapa.getZoom(), 15)); else aviso('Ainda sem a sua posição.') })
  $('pc-itens').addEventListener('click', ev => {
    const b = ev.target.closest('[data-item]'); if (!b || !App.mapa) return
    const it = (App.projeto.itens || []).find(i => i.id === b.dataset.item)
    try { const bb = L.geoJSON(it.geometria).getBounds(); if (bb.isValid()) App.mapa.fitBounds(bb, { padding: [30, 30], maxZoom: 17 }) } catch (_) { }
    $('pc-mapa').scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  $('btn-enviar-agora').addEventListener('click', enviarAgora)
  $('btn-trocar-pin').addEventListener('click', () => abrirPin('criar'))
  $('btn-ajuda').addEventListener('click', () => guiaAbrirCentral())
  $('btn-sair').addEventListener('click', sair)
  window.addEventListener('online', () => { atualizarConexao(); pcSyncRodar().then(() => atualizarBadge()) })
  window.addEventListener('offline', atualizarConexao)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (App.watch != null) { pararGps(); App._retomar = true } }
    else if (App._retomar && !$('tela-projeto').hidden) { App._retomar = false; iniciarGps() }
  })
}

ligar()
boot()
