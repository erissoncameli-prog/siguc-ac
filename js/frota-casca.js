// ── App Frota — casca: estado comum, abas, folhas, botão voltar, vibração, tema ───────────────
// Primeiro arquivo do app. Cada perfil tem o seu: frota-motorista.js, frota-solicitante.js, frota-gestor.js;
// a aba Perfil, igual para todos, em frota-perfil.js; entrada e PIN em frota-acesso.js.

let _usuario = null, _motorista = null, _ehGestor = false, _papeis = []
let _modoBase = null, _modoAtivo = null, _aba = 'inicio'
let _fmPronto = false    // há o que mostrar (guardado ou do servidor); antes disso, esqueleto e nunca "nenhuma viagem"
let _viagens = []        // motorista: projeção (servidor + fila); nunca escrever direto
let _minhasViagens = []  // solicitante

const vLabel = v => fvLabel(v, 'app')
function formatDataHora(str) {
  return str ? new Date(str).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
}
const fmPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const fmPrimeiroNome = n => String(n || '').trim().split(/\s+/)[0] || ''
function fmSaudacao() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }

// FROTA_BUILD é estampado no <head> pelo build do APK, antes de o Capacitor publicar window.Capacitor.
function fEhAppNativoFrota() { return !!(window.FROTA_BUILD || window.Capacitor) }

// ── Vibração curta ao confirmar (sem o aparelho ter, nada acontece) ──
function fmVibrar() { try { if (navigator.vibrate) navigator.vibrate(35) } catch (e) { /* sem vibração */ } }
function fmConfirmou(msg) { fmVibrar(); toast(msg, 'success') }

// ── Aviso curto, no lugar do toast de computador ──
// eslint-disable-next-line no-func-assign
toast = function (msg, tipo = 'info') {
  let el = document.getElementById('fm-aviso')
  if (!el) {
    el = document.createElement('div')
    el.id = 'fm-aviso'; el.setAttribute('role', 'status')
    document.body.appendChild(el)
  }
  el.className = `fm-aviso ${tipo}`
  el.textContent = msg
  clearTimeout(el._t)
  el._t = setTimeout(() => el.remove(), Math.max(3200, String(msg).length * 60))
}
// Ao abrir outra tela o aviso da ação anterior sai: ele cobria o título da etapa.
const fmTirarAviso = () => document.getElementById('fm-aviso')?.remove()

// ── Folha que sobe do pé da tela ──
// Fecha tocando fora, puxando a alça, no X, no Esc e no botão voltar. `fechar` é a função da própria folha.
function fmPrepararFolha(ov, fechar) {
  if (ov._folha) return
  ov._folha = true
  const card = ov.querySelector('.modal')
  const alca = document.createElement('div')
  alca.className = 'fm-alca'
  card.prepend(alca)
  ov.addEventListener('click', e => { if (e.target === ov) fechar() })
  let y0 = null, y = 0
  const area = [alca, card.querySelector('.modal-header')].filter(Boolean)
  area.forEach(a => {
    a.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; y = 0; a.setPointerCapture(e.pointerId) })
    a.addEventListener('pointermove', e => { if (y0 == null) return; y = Math.max(0, e.clientY - y0); card.style.transform = y ? `translateY(${y}px)` : '' })
    const soltar = () => { if (y0 == null) return; y0 = null; card.style.transform = ''; if (y > 90) fechar() }
    a.addEventListener('pointerup', soltar); a.addEventListener('pointercancel', soltar)
  })
}
function fmMostrarFolha(ov) { clearTimeout(ov._sai); ov.classList.remove('saindo'); ov.classList.add('aberto'); fmTirarAviso() }
function fmEsconderFolha(ov, depois) {
  if (!ov.classList.contains('aberto')) return
  ov.classList.remove('aberto'); ov.classList.add('saindo')
  ov._sai = setTimeout(() => { ov.classList.remove('saindo'); if (depois) depois(); fmRepintar() }, 180) // dado que chegou com a folha aberta
}
// Folhas escritas na página (abastecer, defeito, aprovar).
function fmAbrirFixa(id, fechar) { const ov = document.getElementById(id); fmPrepararFolha(ov, fechar); fmMostrarFolha(ov); return ov }

// Folha montada na hora. `aoTocar(acao)` recebe o data-a do botão tocado.
function fmFolha({ titulo, corpo, botoes = '', aoTocar, aoFechar }) {
  const ov = document.createElement('div')
  ov.className = 'modal-overlay fm-folha'
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="modal-header"><div class="modal-title">${esc(titulo)}</div><button class="modal-close" data-a="fechar" aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">${corpo}</div>${botoes ? `<div class="modal-footer">${botoes}</div>` : ''}</div>`
  document.body.appendChild(ov)
  const antes = document.activeElement
  let fechada = false
  const fechar = () => {
    if (fechada) return
    fechada = true
    fmEsconderFolha(ov, () => ov.remove())
    if (aoFechar) aoFechar()
    if (antes && antes.focus && document.contains(antes)) antes.focus({ preventScroll: true })
  }
  fmPrepararFolha(ov, fechar)
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]')
    if (!b) return
    if (b.dataset.a === 'fechar') return fechar()
    if (aoTocar) aoTocar(b.dataset.a, { ov, fechar, botao: b })
  })
  fmMostrarFolha(ov)
  const foco = ov.querySelector('[data-foco]') || ov.querySelector('.modal-close')
  if (foco) foco.focus({ preventScroll: true })
  return { ov, fechar }
}

// Nada pela metade na tela: nem etapa, nem pedido, nem folha aberta.
const fmLivre = () => !_et && !_ped && !document.querySelector('.fm-folha.aberto')

function fmPerguntar({ titulo, texto, ok = 'Continuar', cancelar = 'Voltar', perigo = false }) {
  return new Promise(res => {
    let resposta = false
    fmFolha({
      titulo, corpo: `<p class="fm-texto">${esc(texto)}</p>`,
      botoes: `<button class="btn btn-secondary" data-a="fechar">${esc(cancelar)}</button><button class="btn ${perigo ? 'btn-perigo' : 'btn-primary'}" data-a="ok">${esc(ok)}</button>`,
      aoTocar: (a, { fechar }) => { if (a === 'ok') { resposta = true; fechar() } },
      aoFechar: () => res(resposta),
    })
  })
}

// Pergunta com texto livre. Devolve null se a pessoa desistir.
function fmEscrever({ titulo, texto, rotulo, ok, obrigatorio, perigo }) {
  return new Promise(res => {
    let resposta = null
    fmFolha({
      titulo, corpo: `${texto ? `<p class="fm-texto">${esc(texto)}</p>` : ''}<label class="fm-campo">${esc(rotulo)}<textarea data-foco rows="3"></textarea></label>`,
      botoes: `<button class="btn btn-secondary" data-a="fechar">Voltar</button><button class="btn ${perigo ? 'btn-perigo' : 'btn-primary'}" data-a="ok">${esc(ok)}</button>`,
      aoTocar: (a, { ov, fechar }) => {
        const t = ov.querySelector('textarea').value.trim()
        if (obrigatorio && !t) { toast(obrigatorio, 'error'); ov.querySelector('textarea').focus(); return }
        resposta = t; fechar()
      },
      aoFechar: () => res(resposta),
    })
  })
}
const fmDet = (rot, val) => val ? `<div class="fin-det"><span>${rot}</span><div>${val}</div></div>` : ''

// ── Botão voltar: fecha o que está por cima, depois volta a etapa, depois vai ao Início, e só então sai ──
function _fmVoltarPara() {
  const q = s => document.querySelector(s)
  if (!q('#fm-pin-tela').hidden) return _fPinModo.startsWith('troca') ? fPinCancelarTroca : null
  if (!q('#tela-login-frota').hidden || !q('#fm-abertura').hidden) return null
  if (typeof guiaEstaAberto === 'function' && guiaEstaAberto()) return guiaFechar
  if (q('.fja-ov')) return fotoAjusteVoltar
  if (q('.avatar-viewer-overlay.aberto')) return _avatarViewerFechar
  if (q('.avatar-menu-overlay.aberto')) return _avatarMenuFechar
  const lgpd = q('#lgpd-campo-ov')
  if (lgpd) return lgpd.querySelector('#lgpdc-chk') ? null : () => lgpd.querySelector('#lgpdc-ok').click()
  const dados = q('.lgpd-gate-ov [data-fechar]')
  if (dados) return () => dados.click()
  const folhas = document.querySelectorAll('.fm-folha.aberto')
  if (folhas.length) return () => folhas[folhas.length - 1].querySelector('.modal-close').click()
  if (_et) return etVoltar
  if (_ped) return pedVoltar
  if (_modoAtivo && _aba !== 'inicio') return () => fmAba('inicio')
  if (_modoBase && _modoAtivo !== _modoBase) return voltarModoBase
  return null
}
function fmVoltar() { const ir = _fmVoltarPara(); if (!ir) return false; ir(); return true }

let _fmVoltarLigado = false
function fmLigarVoltar() {
  if (_fmVoltarLigado) return
  const App = window.Capacitor?.Plugins?.App
  if (App) {
    _fmVoltarLigado = true
    App.addListener('backButton', () => { if (!fmVoltar()) App.minimizeApp() })
    return
  }
  // Navegador e app instalado pelo Chrome: o gesto de voltar chega pelo CloseWatcher, que só existe
  // enquanto há para onde voltar. Sem ele (iPhone, navegador antigo), fica o voltar do próprio aparelho.
  if (fEhAppNativoFrota() || typeof CloseWatcher !== 'function') return
  _fmVoltarLigado = true
  let vigia = null, t = null
  const acertar = () => {
    t = null
    const precisa = !!_fmVoltarPara()
    if (precisa && !vigia) {
      vigia = new CloseWatcher()
      vigia.onclose = () => { vigia = null; fmVoltar(); acertar() }
    } else if (!precisa && vigia) { const v = vigia; vigia = null; v.onclose = null; v.destroy() }
  }
  new MutationObserver(() => { if (!t) t = setTimeout(acertar, 60) })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-current'] })
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (document.querySelector('.fm-folha.aberto') || _et || _ped) { e.preventDefault(); fmVoltar() }
})

// ── Faixa "Sem sinal" ──
// navigator.onLine mente quando há Wi-Fi sem internet: a última consulta que caiu também conta.
let _fmUltimaCaiu = false
const fmSemRede = () => !navigator.onLine || _fmUltimaCaiu
function fmMostrarRede(caiu) {
  if (caiu != null) _fmUltimaCaiu = caiu
  document.querySelectorAll('.fm-rede').forEach(el => {
    el.hidden = !fmSemRede()
    el.textContent = _modoAtivo === 'motorista' ? 'Sem sinal. Pode usar normalmente.' : 'Sem sinal. Mostrando o que estava guardado.'
  })
}
window.addEventListener('online', () => fmMostrarRede(false))
window.addEventListener('offline', () => fmMostrarRede())

// ── Abas ──
const FM_ABAS = {
  motorista: [['inicio', 'home', 'Início'], ['viagens', 'list', 'Viagens'], ['resumo', 'bar-chart', 'Resumo'], ['perfil', 'user', 'Perfil']],
  solicitante: [['inicio', 'home', 'Início'], ['pedir', 'plus', 'Pedir'], ['viagens', 'list', 'Viagens'], ['perfil', 'user', 'Perfil']],
  gestor: [['inicio', 'home', 'Painel'], ['viagens', 'list', 'Viagens'], ['veiculos', 'truck', 'Veículos'], ['perfil', 'user', 'Perfil']],
}
// guardado(): lê o que está no aparelho e diz se havia algo. atualizar(): busca no servidor e repinta.
const FM_MODOS = {
  motorista: { guardado: () => fmCarregarGuardado(), atualizar: () => fmAtualizarMotorista(), telas: { inicio: () => renderFmInicio(), viagens: () => renderFmViagens(), resumo: () => renderFmResumo(), perfil: () => renderPerfil() } },
  solicitante: { guardado: () => fsCarregarGuardado(), atualizar: () => fsAtualizar(), telas: { inicio: () => renderFsInicio(), viagens: () => renderFsViagens(), perfil: () => renderPerfil() } },
  gestor: { guardado: () => fgCarregarGuardado(), atualizar: () => fgAtualizar(), telas: { inicio: () => renderFgPainel(), viagens: () => renderFgViagens(), veiculos: () => renderFgVeiculos(), perfil: () => renderPerfil() } },
}
const _rolagem = {}, _selos = {}

function montarBarraNav(modo) {
  const host = document.getElementById('fm-nav-host')
  host.innerHTML = FM_ABAS[modo] ? `<nav class="fm-abas barra-vidro" aria-label="Partes do app">${FM_ABAS[modo].map(([id, ic, nome]) =>
    `<button type="button" class="fm-aba" data-tab="${id}" onclick="fmAba('${id}')">${bico(ic)}<span>${nome}</span><span class="fm-badge fm-selo" hidden></span></button>`).join('')}</nav>` : ''
  fmLuz()
  Object.keys(_selos).forEach(a => fmSelo(a))
  if (typeof guiaDefinir === 'function' && typeof FROTA_GUIAS !== 'undefined' && FM_ABAS[modo]) {
    guiaDefinir({ ...FROTA_GUIAS, guias: FROTA_GUIAS.guias.filter(g => !g.modos || g.modos.includes(modo)) })
  }
}
// A luz que corre de uma aba para outra (js/luz-nav.js). Sem o arquivo, a aba aberta fica só com o fundo claro.
function fmLuz() {
  if (typeof luzNavMontar !== 'function') return
  luzNavMontar('.fm-abas')
  const nav = document.querySelector('.fm-abas')
  // Gesto cortado pelo Android (ir para a tela inicial): a luz volta para a aba aberta. Regravar a classe avisa o módulo.
  if (nav) nav.addEventListener('pointercancel', () => { const b = nav.querySelector('.ativa'); if (b) b.className = b.className })
}
// Número na aba. Vale para o perfil aberto; zero esconde.
function fmSelo(aba, n) {
  if (n !== undefined) _selos[aba] = n
  const s = document.querySelector(`.fm-aba[data-tab="${aba}"] .fm-selo`)
  if (!s) return
  // Só mexe se mudou: regravar o número no meio da troca de aba cortaria a luz no caminho.
  if (s.hidden !== !_selos[aba]) s.hidden = !_selos[aba]
  s.textContent = _selos[aba] || ''
}
function montarShell(modo) {
  Object.keys(_rolagem).concat(Object.keys(_selos)).forEach(k => { delete _rolagem[k]; delete _selos[k] })
  const emprestado = _modoBase && _modoBase !== modo
  document.getElementById('app').innerHTML = `<div class="fm-shell"><div class="fm-rede" role="status" hidden></div>
    ${emprestado ? `<button type="button" class="fcs-volta" onclick="voltarModoBase()">${bico('chevron-left')} Voltar para ${FM_PERFIL_NOME[_modoBase]}</button>` : ''}
    <div class="fm-nova" role="status" hidden></div>
    <main id="fm-conteudo" class="fm-conteudo"></main></div>`
  montarBarraNav(modo); fmMostrarRede(); fmMostrarNova()
}

function fmAba(aba, arg) {
  if (!FM_MODOS[_modoAtivo]) return
  if (aba === 'pedir') return pedAbrir(arg)
  const ordem = a => FM_ABAS[_modoAtivo].findIndex(x => x[0] === a)
  const de = _aba, mudou = de !== aba
  if (mudou) _rolagem[de] = window.scrollY
  _aba = aba
  document.querySelectorAll('.fm-aba').forEach(b => {
    const esta = b.dataset.tab === aba
    if (esta) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current')
    b.classList.toggle('ativa', esta)
  })
  fmDesenhar()
  // Tocar na aba em que já se está volta ao topo, como em todo app.
  window.scrollTo(0, mudou ? _rolagem[aba] || 0 : 0)
  if (mudou) fwTransicaoTela('fm-conteudo', ordem(aba) > ordem(de) ? 'avancar' : 'voltar')
  fmCorTopo()
}

function fmDesenhar() { if (_fmPronto || _aba === 'perfil') FM_MODOS[_modoAtivo].telas[_aba](); else fmPintar(fmEsqueleto()) }

// Desenha só se mudou: a atualização de fundo não pisca a tela nem refaz o botão embaixo do dedo.
function fmPintar(html) {
  const el = document.getElementById('fm-conteudo')
  if (!el || (el._html === html && el.firstElementChild)) return false
  el.innerHTML = html; el._html = html
  return true
}
// Repinta por dado novo, sem navegar e sem atrapalhar quem está digitando ou com uma folha aberta.
function fmRepintar() {
  if (!FM_MODOS[_modoAtivo] || !document.getElementById('fm-conteudo') || document.querySelector('.fm-folha.aberto')) return
  const foco = document.activeElement
  if (foco && foco.closest && foco.closest('#fm-conteudo') && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName)) return
  fmDesenhar()
  fmCorTopo()
}

const fmAjudaBt = () => `<button type="button" class="fcs-ic" data-ajuda aria-label="Ajuda" onclick="guiaAbrirCentral()">${bico('help')}</button>`
const fmTitulo = t => `<header class="fcs-tit"><h1>${esc(t)}</h1>${fmAjudaBt()}</header>`
const fmTL = (t, id) => `<h2 class="fin-tl"${id ? ` id="${id}"` : ''}>${t}</h2>`
const fmEsqueleto = () => `<div class="fcs-esq">${[180, 92, 64, 64].map(h => fwSkeleton(h)).join('')}</div>`
const fmChips = (itens, ativo, acao) => `<div class="fcs-chips">${itens.map(([id, nome]) => `<button type="button" aria-pressed="${ativo === id}" onclick="${acao}('${id}')">${nome}</button>`).join('')}</div>`
const fmNum = (n, rot, x = {}) => x.acao ? `<button type="button" class="${x.cls || ''}" onclick="${x.acao}"><b>${n}</b><span>${rot}</span></button>` : `<div class="${x.cls || ''}"><b>${n}</b><span>${rot}</span></div>`
// Linha de lista: ícone ou dia à esquerda, título e apoio no meio, valor à direita.
function fmLn({ icone, dia, titulo, sub = '', dir = '', dirCls = '', acao, seta = !!acao, cls = '' }) {
  const d = dia ? new Date(dia) : null
  return `<${acao ? `button type="button" onclick="${acao}"` : 'div'} class="fin-ln ${cls}">${icone ? bico(icone) : ''}
    ${d ? `<span class="fin-dia">${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}<b>${d.getDate()}</b>${d.getMonth() !== new Date().getMonth() || d.getFullYear() !== new Date().getFullYear() ? d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : ''}</span>` : ''}
    <span class="fin-m"><b>${titulo}</b>${sub}</span>${dir ? `<span class="fin-r ${dirCls}">${dir}</span>` : ''}${seta ? bico('chevron-right') : ''}</${acao ? 'button' : 'div'}>`
}
const fmSub = (t, cls = '') => t ? `<span class="${cls}">${t}</span>` : ''
const placaHTML = p => p ? `<span class="fin-placa" aria-label="Placa ${esc(p)}"><b aria-hidden="true">BRASIL</b><span>${esc(p)}</span></span>` : ''
const fmHeroiTopo = ola => `<div class="fin-topo"><span>${ola}</span>${fmAjudaBt()}
  <button type="button" class="avatar-foto-wrap fin-avatar" style="border:0;background:none" onclick="fmAba('perfil')" aria-label="Abrir o Perfil"><span class="avatar-foto" data-avatar>${esc(iniciais(fmMeuNome()))}</span></button></div>`

// Telefone sem padrão fixo: só os dígitos, Brasil quando não vier o país.
function fmLinkWhatsapp(telefone) {
  const d = (telefone || '').replace(/\D/g, '')
  if (!d) return ''
  return `<a href="https://wa.me/${d.length <= 11 ? '55' + d : d}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${bico('chat')} ${esc(telefone)}</a>`
}
function fmPassageirosTexto(v) {
  const n = fpDaViagem(v).length || Number(v.passageiros) || 0
  return n ? fmPlural(n, 'passageiro', 'passageiros') : ''
}

// ── Foto e nome de quem está usando (motorista cadastrado ou conta do SIGUC) ──
const fmMeuNome = () => _motorista?.nome || _usuario?.nome_completo || ''
const fmMinhaFoto = () => _motorista?.foto_url || _usuario?.foto_url || null
async function fmPintarAvatar() {
  const els = document.querySelectorAll('[data-avatar]')
  if (!els.length || !fmMinhaFoto()) return
  const url = await frotaFotoUrlAssinada(fmMinhaFoto())
  if (url) els.forEach(el => { el.style.backgroundImage = `url("${url}")`; el.textContent = '' })
}

// ── Tema e cor do alto da tela ──
// Tema = js/tema.js, a mesma escolha das telas de mesa. No verde (Início, login, PIN) os ícones do
// aparelho ficam claros; no resto acompanham o tema.
function fmCorTopo() {
  const q = s => document.querySelector(s)
  const cheia = !q('#fm-pin-tela').hidden || !q('#tela-login-frota').hidden || !q('#fm-abertura').hidden
  const heroi = !cheia && !_et && !_ped && q('.fin-heroi')
  const escuro = SigucTema.atual() === 'escuro'
  const alvo = heroi || q(_et || _ped ? '.fet' : '.fm-shell') || document.body
  const cor = cheia ? '#143a22' : getComputedStyle(alvo).backgroundColor
  q('meta[name="theme-color"]').content = cor
  const barras = window.Capacitor?.Plugins?.SystemBars
  if (!barras) return
  // WebView antiga: o Android não deixa o app pintar atrás das barras. Elas ficam verdes (styles.xml), com ícones claros.
  const pinta = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top')) > 0
  const tom = claro => claro || !pinta ? 'DARK' : 'LIGHT' // DARK = ícones claros sobre fundo escuro
  Promise.resolve(barras.setStyle({ style: tom(cheia || heroi || escuro), bar: 'StatusBar' })).catch(() => {})
  Promise.resolve(barras.setStyle({ style: tom(cheia || escuro), bar: 'NavigationBar' })).catch(() => {})
}
SigucTema.aoMudar(() => fmCorTopo())

// ── Cópia do que cada perfil viu por último, com dono (celular compartilhado) ──
// A necessidade específica do passageiro é dado de saúde: só o motorista escalado a leva no aparelho.
const _fmSemSaude = v => Array.isArray(v?.passageiros_lista) ? { ...v, passageiros_lista: v.passageiros_lista.map(({ necessidade_especifica, ...p }) => p) } : v
async function fmGuardar(chave, valor) {
  try { await fOfflineSetConfig(chave, { dono: _usuario.id, em: new Date().toISOString(), valor }) } catch (e) { console.warn('[frota] guardar', chave, e) }
}
async function fmGuardado(chave) {
  try { const c = await fOfflineGetConfig(chave); return c && c.dono === _usuario.id ? c.valor : null } catch (e) { return null }
}
// Consulta com prazo; queda de rede vira a faixa "Sem sinal", erro do banco vai para o console.
async function fmBuscar(consulta, ms = 15e3) {
  try {
    if (!db || !navigator.onLine) throw new Error('offline')
    const r = await _fComLimite(consulta(), ms)
    if (r.error) throw r.error
    fmMostrarRede(false)
    return r.data ?? []
  } catch (e) {
    if (fcpErroDeRede(e) || e.message === 'offline') fmMostrarRede(true)
    else console.error('[frota] consulta', e)
    return null
  }
}
