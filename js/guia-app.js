// ── SIGUC — Motor de guias de introdução / treinamento ─────────
// Fonte ÚNICA da interface de treinamento do sistema (mesma lição de
// js/frota-consumo.js e js/mapa-recorte.js): nenhuma página desenha
// overlay de guia, navegação de passos, destaque de elemento ou
// marcação de "já visto" por conta própria. A página só declara o
// CONTEÚDO (guiaDefinir) e chama guiaAbrirCentral()/guiaAbrir().
//
// Regras que mandam neste arquivo:
//  • NADA bloqueia. Todo guia é dispensável, todo passo tem "Pular",
//    Esc fecha. Treinamento não é gate (diferente do aceite de LGPD).
//  • Funciona OFFLINE: conteúdo vem do código, progresso em
//    localStorage. O registro no banco é melhor-esforço e nunca
//    impede nada (fail-open, retenta na próxima abertura).
//  • Degrada em silêncio: passo cujo elemento-alvo não existe é
//    PULADO, nunca deixa o destaque apontando para o vazio.
//  • Acessibilidade: foco preso no diálogo, :focus-visible, alvos
//    ≥24px, prefers-reduced-motion desliga a animação do destaque.

let _guiaCat  = null   // catálogo declarado pela página
let _guiaEst  = null   // estado da sessão de leitura em curso
const _GUIA_PENDENTE = 'siguc_guia_pendentes'   // conclusões ainda não enviadas

// ── Catálogo ──────────────────────────────────────────────────
// cat = { escopo, titulo, guias:[{slug,titulo,resumo,icone,versao,
//         passos:[{titulo,texto,icone,alvo,tela,lista:[],figura}]}],
//         verbetes:{chave:{titulo,texto,figura}}, aoTrocarTela(idTela) }
//   figura = função que devolve HTML (desenho declarado no código)
//
// Telas de MESA (js/ajuda.js) declaram cat.balao = true e ganham:
//   • o texto num balão JUNTO do elemento destacado, que acompanha a tela;
//   • passo.dentro = { abrir, janela, fechar }: o passo mora numa janela/aba. Se `janela` não está à
//     vista, o motor clica em `abrir` (só botão que ABRE algo, nunca grava) e espera; em "Me mostre",
//     clica em `fechar` ao sair;
//   • guiaAbrir(slug, { fazer: true }) = "Fazer comigo": a tela fica viva e o passo com
//     acao 'clique' | 'escolher' (`clicavel` = o que conta como escolha) avança quando a PESSOA age;
//     acao 'escrever' só muda o botão para Continuar. `faca` é a frase do "Sua vez".
//     O guia NUNCA clica em salvar/enviar/aprovar/apagar: o último passo só destaca o botão.
//   • cat.chave (progresso por pessoa no aparelho), cat.semBotao, cat.aoConcluir(slug, fazer).
function guiaDefinir(cat) {
  _guiaCat = cat
  _guiaEnviarPendentes()
  // Topbar das telas de mesa (js/layout.js): o botão nasce escondido e
  // só aparece onde há catálogo declarado.
  const btn = typeof document !== 'undefined' && document.getElementById('topbar-guia')
  if (btn && !cat.semBotao) {
    btn.hidden = false
    if (!btn.dataset.ligado) {
      btn.dataset.ligado = '1'
      btn.addEventListener('click', () => guiaAbrirCentral())
    }
  }
  return cat
}

function guiaCatalogo() { return _guiaCat }

// Nas telas de MESA o layout (e com ele a topbar) é injetado por
// gerarLayout() dentro de um init assíncrono — declarar o catálogo no
// <head> encontraria a topbar ainda inexistente e o botão "Ajuda"
// nunca apareceria. Isto declara já e reaplica quando o botão surgir,
// para que cada página precise de uma linha só, idêntica em todas.
function guiaAutoDefinir(cat) {
  guiaDefinir(cat)
  if (typeof document === 'undefined' || document.getElementById('topbar-guia')) return cat
  const obs = new MutationObserver(() => {
    if (document.getElementById('topbar-guia')) { obs.disconnect(); guiaDefinir(cat) }
  })
  const iniciar = () => obs.observe(document.body, { childList: true, subtree: true })
  if (document.body) iniciar()
  else document.addEventListener('DOMContentLoaded', iniciar, { once: true })
  return cat
}

function _guiaPorSlug(slug) {
  return (_guiaCat?.guias || []).find(g => g.slug === slug) || null
}

// ── Progresso (local; o banco é registro secundário) ───────────
function _guiaChave() { return 'siguc_guia_' + (_guiaCat?.chave || _guiaCat?.escopo || 'geral') }

function _guiaLerProgresso() {
  try { return JSON.parse(localStorage.getItem(_guiaChave()) || '{}') || {} }
  catch { return {} }
}

function _guiaGravarProgresso(p) {
  try { localStorage.setItem(_guiaChave(), JSON.stringify(p)) } catch {}
}

// Concluído vale só para a MESMA versão do guia: texto reescrito
// volta a valer como novidade, sem apagar o histórico do banco.
function guiaConcluido(slug) {
  const g = _guiaPorSlug(slug)
  const p = _guiaLerProgresso()[slug]
  return !!p && (!g || p.versao === (g.versao || 1))
}

function guiaAlgumConcluido() {
  return (_guiaCat?.guias || []).some(g => guiaConcluido(g.slug))
}

function _guiaMarcarConcluido(slug) {
  const g = _guiaPorSlug(slug); if (!g) return
  const p = _guiaLerProgresso()
  p[slug] = { versao: g.versao || 1, em: new Date().toISOString() }
  _guiaGravarProgresso(p)
  _guiaRegistrarNoBanco(slug, g.versao || 1)
}

// ── Registro no banco (melhor esforço, nunca bloqueia) ─────────
function _guiaDb() {
  if (typeof window !== 'undefined' && window._bioDB_client) return window._bioDB_client
  if (typeof db !== 'undefined' && db) return db
  return (typeof window !== 'undefined' && window.db) || null
}

function _guiaFilaPendentes() {
  try { return JSON.parse(localStorage.getItem(_GUIA_PENDENTE) || '[]') || [] }
  catch { return [] }
}

function _guiaGravarPendentes(lista) {
  try { localStorage.setItem(_GUIA_PENDENTE, JSON.stringify(lista.slice(-100))) } catch {}
}

async function _guiaRegistrarNoBanco(slug, versao) {
  const item = { escopo: _guiaCat?.escopo || 'geral', slug, versao,
                 em: new Date().toISOString() }
  const fila = _guiaFilaPendentes()
  fila.push(item)
  _guiaGravarPendentes(fila)
  _guiaEnviarPendentes()
}

async function _guiaEnviarPendentes() {
  const cliente = _guiaDb()
  const fila = _guiaFilaPendentes()
  if (!cliente || !fila.length) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  const restantes = []
  for (const item of fila) {
    try {
      const { error } = await cliente.rpc('capacitacao_registrar_conclusao', {
        p_escopo: item.escopo, p_guia: item.slug,
        p_versao: item.versao, p_concluido_em: item.em
      })
      if (error) restantes.push(item)
    } catch { restantes.push(item) }
  }
  _guiaGravarPendentes(restantes)
}

// ── Utilidades de desenho ─────────────────────────────────────
function _guiaEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// Negrito leve (**texto**) — o conteúdo é escrito por nós, mas passa
// por escape ANTES, então nunca há HTML vindo do texto do guia.
function _guiaTexto(s) {
  return _guiaEsc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}

// Figura opcional de passo/verbete: função (ou string) DECLARADA NO
// CÓDIGO do catálogo, nunca texto vindo de usuário ou do banco — por
// isso entra como HTML. Falha ao desenhar = passo sem figura, nunca erro.
function _guiaFigura(f) {
  let html = ''
  try { html = typeof f === 'function' ? f() : (typeof f === 'string' ? f : '') } catch { html = '' }
  return html ? `<div class="guia-figura">${html}</div>` : ''
}

function _guiaIcone(nome) {
  if (typeof bico === 'function' && nome) { try { return bico(nome) } catch {} }
  return ''
}

function _guiaRaiz() {
  let el = document.getElementById('guia-raiz')
  if (!el) {
    el = document.createElement('div')
    el.id = 'guia-raiz'
    el.className = 'guia-raiz'
    el.hidden = true
    document.body.appendChild(el)
  }
  return el
}

// ── Central de guias (lista) ──────────────────────────────────
function guiaAbrirCentral() {
  if (!_guiaCat) return
  const total = _guiaCat.guias.length
  const feitos = _guiaCat.guias.filter(g => guiaConcluido(g.slug)).length
  const itens = _guiaCat.guias.map(g => `
    <button class="guia-item" type="button" data-guia="${_guiaEsc(g.slug)}">
      <span class="guia-item-ic">${_guiaIcone(g.icone || 'help')}</span>
      <span class="guia-item-txt">
        <strong>${_guiaEsc(g.titulo)}</strong>
        <span>${_guiaEsc(g.resumo || '')}</span>
      </span>
      <span class="guia-item-estado">${guiaConcluido(g.slug)
        ? `<span class="guia-chip-ok">${_guiaIcone('check')}Concluído</span>`
        : `<span class="guia-chip-n">${(g.passos || []).length} passos</span>`}</span>
    </button>`).join('')

  _guiaAbrirPainel(`
    <div class="guia-cab">
      <h2 class="guia-titulo">${_guiaEsc(_guiaCat.titulo || 'Ajuda e treinamento')}</h2>
      <button class="guia-fechar" type="button" data-guia-fechar aria-label="Fechar">${_guiaIcone('x') || '✕'}</button>
    </div>
    <p class="guia-progresso">${feitos} de ${total} guias concluídos</p>
    <div class="guia-lista">${itens}</div>
    <p class="guia-rodape">Você pode sair de qualquer guia a qualquer momento — nada aqui interrompe o trabalho.</p>
  `, { modo: 'central' })

  _guiaRaiz().querySelectorAll('[data-guia]').forEach(b => {
    b.addEventListener('click', () => guiaAbrir(b.dataset.guia))
  })
}

// ── Leitura de um guia ────────────────────────────────────────
function guiaAbrir(slug, opts = {}) {
  const g = _guiaPorSlug(slug); if (!g) return
  _guiaIniciar({ slug, guia: g, i: Math.max(0, opts.passo || 0), voltarCentral: opts.voltarCentral !== false,
    fazer: !!opts.fazer && !!_guiaCat.balao })
}

// Um passo só, fora de qualquer guia ("Ver na tela"): não marca nada como concluído.
function guiaMostrarPasso(passo) {
  _guiaIniciar({ slug: null, avulso: true, guia: { titulo: '', passos: [passo] }, i: 0, voltarCentral: false, fazer: false })
}

function _guiaIniciar(est) {
  _guiaLimparPasso()
  _guiaFecharAberta()
  _guiaEst = est
  _guiaEst.origem = document.activeElement
  _guiaRenderPasso()
}

function guiaEstaAberto() {
  const r = typeof document !== 'undefined' && document.getElementById('guia-raiz')
  return !!r && !r.hidden
}

// ── Balão, janela do passo e "Fazer comigo" (só com cat.balao) ──
// Primeiro elemento do seletor que está mesmo à vista (menu recolhido para fora da tela não conta).
function _guiaAlvoEl(seletor) {
  if (!seletor) return null
  return [...document.querySelectorAll(seletor)].find(el => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.right > 4 && r.left < window.innerWidth - 4 &&
      getComputedStyle(el).visibility !== 'hidden'
  }) || null
}

function _guiaEsperar(seletor, ms) {
  return new Promise(ok => {
    const t0 = Date.now()
    ;(function ver() {
      if (_guiaAlvoEl(seletor) || Date.now() - t0 > ms) { ok(); return }
      setTimeout(ver, 60)
    })()
  })
}

function _guiaFecharAberta() {
  const d = _guiaEst?.abriu
  if (!d) return
  _guiaEst.abriu = null
  if (_guiaAlvoEl(d.janela)) _guiaAlvoEl(d.fechar)?.click()
}

async function _guiaPreparar(p, est) {
  const d = p.dentro
  if (est.abriu && (!d || d.janela !== est.abriu.janela)) _guiaFecharAberta()
  if (d && !_guiaAlvoEl(d.janela)) {
    const botao = _guiaAlvoEl(d.abrir)
    if (botao) {
      if (d.fechar && !est.fazer) est.abriu = d
      botao.click()
      await _guiaEsperar(d.janela, 3000)
    }
  }
  if (p.alvo && d) await _guiaEsperar(p.alvo, 1200)
}

function _guiaLimparPasso() {
  if (!_guiaEst) return
  clearInterval(_guiaEst.relogio); _guiaEst.relogio = null
  _guiaEst.soltar?.(); _guiaEst.soltar = null
}

function _guiaIrPara(i) { _guiaLimparPasso(); _guiaEst.i = i; _guiaRenderPasso() }

// Balão ao lado do alvo: embaixo, em cima, à direita, à esquerda; sem lugar, no canto de baixo.
function _guiaPosicionar(rolar) {
  const raiz = _guiaRaiz(), spot = raiz.querySelector('.guia-spot'), painel = raiz.querySelector('.guia-painel')
  if (!spot || !painel || !_guiaEst) return
  const passo = _guiaEst.guia.passos[_guiaEst.i]
  const el = _guiaAlvoEl(passo.alvo)
  raiz.classList.toggle('com-alvo', !!el)
  spot.hidden = !el
  if (!el) { painel.style.top = painel.style.left = ''; return }
  if (rolar) { try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' }) } catch {} }
  const r = el.getBoundingClientRect(), m = 6, folga = 14, W = window.innerWidth, H = window.innerHeight
  const x1 = Math.max(4, r.left - m), y1 = Math.max(4, r.top - m)
  const x2 = Math.min(W - 4, r.right + m), y2 = Math.min(H - 4, r.bottom + m)
  spot.style.left = x1 + 'px'; spot.style.top = y1 + 'px'
  spot.style.width = Math.max(0, x2 - x1) + 'px'; spot.style.height = Math.max(0, y2 - y1) + 'px'
  const w = painel.offsetWidth, h = painel.offsetHeight
  const cabe = (v, tam, total) => Math.max(12, Math.min(v, total - tam - 12))
  let top, left
  if (y2 + folga + h <= H - 8)      { top = y2 + folga; left = cabe(x1, w, W) }
  else if (y1 - folga - h >= 8)     { top = y1 - folga - h; left = cabe(x1, w, W) }
  else if (x2 + folga + w <= W - 8) { left = x2 + folga; top = cabe(y1, h, H) }
  else if (x1 - folga - w >= 8)     { left = x1 - folga - w; top = cabe(y1, h, H) }
  else                              { left = W - w - 16; top = H - h - 16 }
  painel.style.left = Math.max(12, left) + 'px'; painel.style.top = Math.max(8, top) + 'px'
}

// Liga o passo à tela viva: reposiciona, percebe janela fechada e avança quando a pessoa age.
function _guiaLigarPasso(p, proximo) {
  const est = _guiaEst, raiz = _guiaRaiz()
  let visto = !!_guiaAlvoEl(p.alvo), sumido = 0, agiu = false
  est.relogio = setInterval(() => {
    if (_guiaEst !== est) { clearInterval(est.relogio); return }
    // confirmação do sistema aberta por cima: o guia sai da frente até ela fechar
    raiz.classList.toggle('guia-pausado', !!document.querySelector('.jan-dialogo'))
    const agora = !!_guiaAlvoEl(p.alvo)
    if (est.fazer && visto && !agora && p.dentro && !_guiaAlvoEl(p.dentro.janela)) {
      if (++sumido < 3) return
      if (agiu) _guiaConcluir(); else guiaFechar()   // salvou = concluiu; fechou a janela = desistiu
      return
    }
    sumido = 0; visto = visto || agora
    _guiaPosicionar(false)
  }, 200)
  if (!est.fazer) return
  const aoClicar = ev => {
    if (!p.alvo || !ev.target.closest) return
    if (!p.acao) { if (ev.target.closest(p.alvo)) agiu = true; return }
    if (p.acao === 'escrever' || !ev.target.closest(p.clicavel || p.alvo)) return
    clearInterval(est.relogio)
    setTimeout(() => { if (_guiaEst === est && proximo >= 0) _guiaIrPara(proximo) }, 180)
  }
  const rotulo = () => {
    const b = raiz.querySelector('[data-guia-prox]'), c = _guiaAlvoEl(p.alvo)
    if (!b || p.acao !== 'escrever') return
    const cheio = !!(c && String(c.value || '').trim())
    b.textContent = cheio ? 'Continuar' : 'Pular este passo'
    b.classList.toggle('guia-btn-prim', cheio); b.classList.toggle('guia-btn-sec', !cheio)
  }
  document.addEventListener('click', aoClicar, true)
  document.addEventListener('input', rotulo, true)
  rotulo()
  est.soltar = () => {
    document.removeEventListener('click', aoClicar, true)
    document.removeEventListener('input', rotulo, true)
  }
}

function _guiaDesenharBalao(i) {
  const est = _guiaEst, { guia } = est, passos = guia.passos, p = passos[i]
  const prox = _guiaProximoValido(i + 1, 1), ultimo = prox < 0
  const ant = _guiaProximoValido(i - 1, -1)
  // Em "Fazer comigo", voltar para antes da janela aberta desmontaria o que a pessoa já fez.
  const podeVoltar = ant >= 0 && !(est.fazer && p.dentro && !passos[ant].dentro)
  const vez = est.fazer && p.acao
  const lista = (p.lista || []).map(x => `<li>${_guiaTexto(x)}</li>`).join('')
  _guiaAbrirPainel(`
    <div class="guia-cab">
      <span class="guia-migalha">${est.avulso ? 'Nesta tela' : `Passo ${i + 1} de ${passos.length}`}</span>
      <button class="guia-fechar" type="button" data-guia-fechar aria-label="Sair do guia">${_guiaIcone('x') || '✕'}</button>
    </div>
    <div class="guia-passo">
      <h2 class="guia-titulo">${_guiaEsc(p.titulo)}</h2>
      <p class="guia-corpo">${_guiaTexto(p.texto || '')}</p>
      ${_guiaFigura(p.figura)}
      ${lista ? `<ul class="guia-lista-itens">${lista}</ul>` : ''}
      ${p.nota ? `<p class="guia-nota">${_guiaTexto(p.nota)}</p>` : ''}
      ${vez ? `<p class="guia-vez">Sua vez: ${_guiaTexto(p.faca || '')}</p>` : ''}
    </div>
    <div class="guia-acoes">
      ${est.avulso ? '' : `<button class="guia-btn guia-btn-sec" type="button" data-guia-ant ${podeVoltar ? '' : 'disabled'}>Voltar</button>`}
      <button class="guia-btn ${vez ? 'guia-btn-sec' : 'guia-btn-prim'}" type="button" data-guia-prox>${
        est.avulso ? 'Voltar à ajuda' : ultimo ? 'Concluir guia' : vez ? 'Pular este passo' : 'Próximo'}</button>
    </div>`, { modo: 'passo', alvo: p.alvo })
  const raiz = _guiaRaiz()
  raiz.querySelector('[data-guia-prox]').addEventListener('click', () => { if (ultimo) _guiaConcluir(); else _guiaIrPara(prox) })
  raiz.querySelector('[data-guia-ant]')?.addEventListener('click', () => { if (podeVoltar) _guiaIrPara(ant) })
  _guiaLigarPasso(p, prox)
  const focar = () => {
    if (_guiaEst !== est || est.i !== i) return
    const alvo = est.fazer && p.alvo ? _guiaAlvoEl(p.alvo) : null
    const f = alvo && (alvo.matches('button, input, select, textarea, a') ? alvo : alvo.querySelector('button, input, select, textarea'))
    try { (f || raiz.querySelector('[data-guia-prox]')).focus({ preventScroll: true }) } catch {}
  }
  focar(); setTimeout(focar, 90)   // a janela que acabou de abrir puxa o foco para si (js/janelas.js)
}

// Índice do próximo passo que tem o que mostrar.
//
// Alvo ausente NÃO descarta o passo: ele vira cartão de texto, sem
// destaque. Só é pulado o passo marcado `soTour`, que existe apenas
// para apontar um elemento e não diz nada sozinho.
//
// (Achado pelo teste, não por leitura: com a regra anterior — pular
// todo passo de alvo invisível — o guia "Fazer uma coleta", cujos
// passos todos apontam para campos do formulário, ficava VAZIO ao ser
// lido em Configurações e se marcava como concluído sem exibir nada.)
function _guiaProximoValido(i, dir) {
  const passos = _guiaEst.guia.passos || []
  while (i >= 0 && i < passos.length) {
    const p = passos[i]
    if (!p.soTour || _guiaAlvoVisivel(p.alvo)) return i
    i += dir
  }
  return -1
}

// Alvo escondido conta como AUSENTE: destacar um elemento de tela
// fechada devolve retângulo 0x0 e o recorte apareceria no canto
// superior esquerdo, apontando para nada. Assim o mesmo guia lido em
// Configurações vira cartão de texto, e lido dentro da tela certa
// vira tour com destaque — sem duas versões do conteúdo.
function _guiaAlvoVisivel(seletor) {
  if (_guiaCat?.balao) return !!_guiaAlvoEl(seletor)
  const el = document.querySelector(seletor)
  if (!el) return false
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

function _guiaRenderPasso() {
  const { guia } = _guiaEst
  const passos = guia.passos || []
  if (_guiaCat?.balao || _guiaEst.avulso) {
    const k = _guiaProximoValido(_guiaEst.i, 1), est = _guiaEst
    if (k < 0) { _guiaConcluir(); return }
    est.i = k
    _guiaPreparar(passos[k], est).then(() => { if (_guiaEst === est && est.i === k) _guiaDesenharBalao(k) })
    return
  }
  // Levar à tela certa ANTES de procurar o alvo (o app é single-page).
  const alvoPasso = passos[_guiaEst.i]
  if (alvoPasso?.tela && typeof _guiaCat.aoTrocarTela === 'function') {
    try { _guiaCat.aoTrocarTela(alvoPasso.tela) } catch {}
  }
  const i = _guiaProximoValido(_guiaEst.i, 1)
  if (i < 0) { _guiaConcluir(); return }
  _guiaEst.i = i
  const p = passos[i]
  const ultimo = _guiaProximoValido(i + 1, 1) < 0

  const lista = (p.lista || []).map(x => `<li>${_guiaTexto(x)}</li>`).join('')
  _guiaAbrirPainel(`
    <div class="guia-cab">
      <span class="guia-migalha">${_guiaEsc(guia.titulo)}</span>
      <button class="guia-fechar" type="button" data-guia-fechar aria-label="Fechar">${_guiaIcone('x') || '✕'}</button>
    </div>
    <div class="guia-passo">
      <span class="guia-passo-ic">${_guiaIcone(p.icone || guia.icone || 'help')}</span>
      <h2 class="guia-titulo">${_guiaEsc(p.titulo)}</h2>
      <p class="guia-corpo">${_guiaTexto(p.texto || '')}</p>
      ${_guiaFigura(p.figura)}
      ${lista ? `<ul class="guia-lista-itens">${lista}</ul>` : ''}
      ${p.nota ? `<p class="guia-nota">${_guiaTexto(p.nota)}</p>` : ''}
    </div>
    <div class="guia-pontos" aria-hidden="true">${passos.map((_, k) =>
      `<span class="guia-ponto${k === i ? ' ativo' : ''}"></span>`).join('')}</div>
    <div class="guia-acoes">
      <button class="guia-btn guia-btn-sec" type="button" data-guia-ant
        ${_guiaProximoValido(i - 1, -1) < 0 ? 'disabled' : ''}>Anterior</button>
      <button class="guia-btn guia-btn-prim" type="button" data-guia-prox>${ultimo ? 'Concluir' : 'Próximo'}</button>
    </div>
    <button class="guia-pular" type="button" data-guia-fechar>Pular por agora</button>
  `, { modo: 'passo', alvo: p.alvo })

  const raiz = _guiaRaiz()
  raiz.querySelector('[data-guia-prox]')?.addEventListener('click', () => {
    if (ultimo) { _guiaConcluir(); return }
    _guiaEst.i = i + 1; _guiaRenderPasso()
  })
  raiz.querySelector('[data-guia-ant]')?.addEventListener('click', () => {
    const a = _guiaProximoValido(i - 1, -1)
    if (a >= 0) { _guiaEst.i = a; _guiaRenderPasso() }
  })
}

function _guiaConcluir() {
  const slug = _guiaEst?.slug
  const voltar = _guiaEst?.voltarCentral
  if (slug) _guiaMarcarConcluido(slug)
  if (_guiaCat?.balao) {
    const fazer = !!_guiaEst?.fazer
    guiaFechar()
    try { _guiaCat.aoConcluir?.(slug, fazer) } catch {}
    return
  }
  if (voltar) guiaAbrirCentral(); else guiaFechar()
}

// ── Verbetes ("?" ao lado do campo) ───────────────────────────
function guiaVerbete(chave) {
  const v = (_guiaCat?.verbetes || {})[chave]; if (!v) return
  _guiaEst = null
  _guiaAbrirPainel(`
    <div class="guia-cab">
      <span class="guia-migalha">Ajuda</span>
      <button class="guia-fechar" type="button" data-guia-fechar aria-label="Fechar">${_guiaIcone('x') || '✕'}</button>
    </div>
    <div class="guia-passo">
      <h2 class="guia-titulo">${_guiaEsc(v.titulo)}</h2>
      <p class="guia-corpo">${_guiaTexto(v.texto || '')}</p>
      ${_guiaFigura(v.figura)}
      ${(v.lista || []).length ? `<ul class="guia-lista-itens">${
        v.lista.map(x => `<li>${_guiaTexto(x)}</li>`).join('')}</ul>` : ''}
    </div>
    ${v.guia ? `<div class="guia-acoes"><button class="guia-btn guia-btn-prim" type="button"
       data-guia-ir="${_guiaEsc(v.guia)}">Ver o guia completo</button></div>` : ''}
  `, { modo: 'verbete' })
  _guiaRaiz().querySelector('[data-guia-ir]')?.addEventListener('click', ev => {
    guiaAbrir(ev.currentTarget.dataset.guiaIr, { voltarCentral: false })
  })
}

// Botão "?" para colar ao lado de um rótulo de campo.
function guiaAjudaBtnHTML(chave, rotulo) {
  return `<button type="button" class="guia-ajuda-btn" data-guia-verbete="${_guiaEsc(chave)}"
    aria-label="Ajuda sobre ${_guiaEsc(rotulo || chave)}">?</button>`
}

// Delegação única: qualquer [data-guia-verbete] da página funciona,
// inclusive em HTML injetado depois (as telas remontam o tempo todo).
document.addEventListener('click', ev => {
  const b = ev.target.closest?.('[data-guia-verbete]')
  if (b) { ev.preventDefault(); guiaVerbete(b.dataset.guiaVerbete) }
})

// ── Painel + destaque ─────────────────────────────────────────
function _guiaAbrirPainel(html, opts = {}) {
  const raiz = _guiaRaiz()
  if (!raiz.dataset.pronto) {
    raiz.dataset.pronto = '1'
    raiz.addEventListener('click', ev => {
      if (ev.target.closest('[data-guia-fechar]')) { guiaFechar(); return }
      if (ev.target === raiz && !_guiaCat?.balao) guiaFechar()   // clique no fundo fecha
    })
  }
  if (!_guiaEscListener) {
    _guiaEscListener = ev => {
      if (!guiaEstaAberto() || _guiaRaiz().classList.contains('guia-pausado')) return
      // O Esc é do guia e SÓ do guia: a janela da tela que está atrás continua aberta.
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); guiaFechar() }
      else if (ev.key === 'Tab') _guiaPrenderFoco(ev)
    }
    // captura na window: antes do Esc das telas (js/janelas.js cede a vez com guiaEstaAberto)
    window.addEventListener('keydown', _guiaEscListener, true)
  }
  raiz.innerHTML = `<div class="guia-spot" hidden></div>
    <div class="guia-painel" role="dialog" aria-modal="${!_guiaEst?.fazer}" aria-live="polite" aria-label="Guia">${html}</div>`
  raiz.classList.toggle('guia-balao', !!_guiaCat?.balao)
  raiz.classList.toggle('guia-fazer', !!_guiaEst?.fazer)
  raiz.classList.add('ajuda-ov')   // recebe os tokens do tema nas telas .mesa (css/mesa.css)
  raiz.hidden = false
  document.body.classList.add('guia-aberto')
  if (_guiaCat?.balao) { _guiaPosicionar(true); return }
  _guiaDestacar(opts.alvo)
  const foco = raiz.querySelector('.guia-btn-prim, .guia-item, .guia-fechar')
  foco?.focus()
}

let _guiaEscListener = null

function _guiaPrenderFoco(ev) {
  // "Fazer comigo": o Tab anda entre a janela da tela e o balão; sem janela aberta, anda livre.
  if (_guiaEst?.fazer) {
    const jan = _guiaAlvoEl(_guiaEst.guia.passos[_guiaEst.i]?.alvo)?.closest('.modal-overlay, .mesa-ov')
    if (!jan) return
    const de = el => [...el.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
      .filter(f => f.offsetParent !== null)
    const todos = [...de(jan), ...de(_guiaRaiz())]
    const k = todos.indexOf(document.activeElement)
    ev.preventDefault()
    todos[(k + (ev.shiftKey ? -1 : 1) + todos.length) % todos.length]?.focus()
    return
  }
  const foco = _guiaRaiz().querySelectorAll(
    'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
  if (!foco.length) return
  const pri = foco[0], ult = foco[foco.length - 1]
  if (ev.shiftKey && document.activeElement === pri) { ev.preventDefault(); ult.focus() }
  else if (!ev.shiftKey && document.activeElement === ult) { ev.preventDefault(); pri.focus() }
}

// Recorte claro sobre o elemento real. Sem `transform` no elemento nem
// em ancestral (mesma armadilha da barra do app Frota) — posiciona por
// top/left, e o escurecimento é box-shadow, não um segundo overlay.
function _guiaDestacar(seletor) {
  const raiz = _guiaRaiz()
  const spot = raiz.querySelector('.guia-spot')
  const painel = raiz.querySelector('.guia-painel')
  // Alvo em tela fechada tem retângulo 0×0: destacá-lo poria o recorte
  // no canto da tela apontando para nada — melhor não destacar.
  const el = (seletor && _guiaAlvoVisivel(seletor)) ? document.querySelector(seletor) : null
  raiz.classList.toggle('com-alvo', !!el)
  if (!el) { spot.hidden = true; painel?.classList.remove('guia-painel-baixo'); return }
  try { el.scrollIntoView({ block: 'center', behavior: 'auto' }) } catch {}
  const r = el.getBoundingClientRect()
  const m = 6
  spot.style.top    = (r.top - m) + 'px'
  spot.style.left   = (r.left - m) + 'px'
  spot.style.width  = (r.width + m * 2) + 'px'
  spot.style.height = (r.height + m * 2) + 'px'
  spot.hidden = false
  // Painel vai para o lado oposto do alvo, para não cobri-lo.
  painel?.classList.toggle('guia-painel-baixo', r.top + r.height / 2 < window.innerHeight / 2)
}

function guiaFechar() {
  _guiaLimparPasso()
  _guiaFecharAberta()
  const origem = _guiaCat?.balao && !_guiaEst?.fazer ? _guiaEst?.origem : null
  const raiz = document.getElementById('guia-raiz')
  if (raiz) { raiz.hidden = true; raiz.innerHTML = ''; raiz.classList.remove('com-alvo', 'guia-pausado') }
  document.body.classList.remove('guia-aberto')
  _guiaEst = null
  if (origem?.isConnected) { try { origem.focus({ preventScroll: true }) } catch {} }
}

// ── Botão flutuante de ajuda ────────────────────────────────────
// A entrada principal do treinamento: "Configurações › Ajuda" era fácil
// de nunca ser descoberta — pedido do usuário para o app "guiar até o
// guia" em vez de esperar que alguém procure. Persistente em toda tela
// (não só na Home), acima da barra de abas, com um selinho pulsante
// enquanto ninguém abriu guia nenhum — depois de aberto o primeiro
// guia, o pulso some sozinho (`guiaAlgumConcluido()`), sem precisar de
// uma segunda chave de "já visto" no localStorage.
//
// Posição: cada app define --guia-fab-bottom (fallback do var(), nunca
// declarada aqui — mesma regra de --guia-cor) porque a altura da barra
// de abas varia entre apps (--nav-h na Água, --bio-nav-h no
// Biomonitor); o botão fica ACIMA dela, nunca sobreposto.
function guiaBotaoFlutuante(opts = {}) {
  if (!_guiaCat) return
  let btn = document.getElementById('guia-fab')
  if (!btn) {
    btn = document.createElement('button')
    btn.id = 'guia-fab'
    btn.type = 'button'
    btn.className = 'guia-fab'
    btn.setAttribute('aria-label', 'Ajuda e treinamento')
    btn.innerHTML = `<span class="guia-fab-anel"></span><span class="guia-fab-icone">${_guiaIcone(opts.icone || 'help') || '?'}</span>`
    document.body.appendChild(btn)
    btn.addEventListener('click', () => {
      _guiaFabBalaoFechar()
      guiaAbrirCentral()
    })
  }
  btn.classList.toggle('guia-fab-novo', !guiaAlgumConcluido())
  if (!guiaAlgumConcluido()) _guiaFabBalaoMostrar(opts.dica)
  return btn
}

// Balão de fala breve, só na primeira vez (mesmo sinal do selinho
// pulsante: "ninguém abriu guia nenhum ainda") — some sozinho depois
// de alguns segundos ou ao tocar em qualquer lugar. Não é um segundo
// "convite" para dispensar de novo; é só um empurrãozinho visual.
let _guiaFabBalaoTimer = null
function _guiaFabBalaoMostrar(texto) {
  if (document.getElementById('guia-fab-balao')) return
  const balao = document.createElement('div')
  balao.id = 'guia-fab-balao'
  balao.className = 'guia-fab-balao'
  balao.textContent = texto || 'Precisa de ajuda? Toque aqui!'
  document.body.appendChild(balao)
  _guiaFabBalaoTimer = setTimeout(_guiaFabBalaoFechar, 6000)
  document.addEventListener('pointerdown', _guiaFabBalaoCliqueFora, { capture: true })
}
function _guiaFabBalaoCliqueFora(ev) {
  if (ev.target.closest?.('#guia-fab, #guia-fab-balao')) return
  _guiaFabBalaoFechar()
}
function _guiaFabBalaoFechar() {
  clearTimeout(_guiaFabBalaoTimer)
  document.removeEventListener('pointerdown', _guiaFabBalaoCliqueFora, { capture: true })
  document.getElementById('guia-fab-balao')?.remove()
}

// Esconder/mostrar nas telas de autenticação (a página chama isto de
// dentro da própria função de trocar de tela, junto com o mesmo
// critério já usado pra nav/faixa institucional).
function guiaBotaoFlutuanteVisivel(visivel) {
  const btn = document.getElementById('guia-fab')
  if (btn) btn.hidden = !visivel
  if (!visivel) _guiaFabBalaoFechar()
}

// ── Convite de primeiro acesso (dispensável para sempre) ───────
function guiaConvite(opts = {}) {
  if (!_guiaCat || guiaAlgumConcluido()) return
  const chave = _guiaChave() + '_convite'
  try { if (localStorage.getItem(chave) === 'dispensado') return } catch {}
  const alvo = opts.container ? document.querySelector(opts.container) : document.body
  if (!alvo || document.getElementById('guia-convite')) return
  const div = document.createElement('div')
  div.id = 'guia-convite'
  div.className = 'guia-convite'
  div.innerHTML = `
    <span class="guia-convite-ic">${_guiaIcone('help')}</span>
    <div class="guia-convite-txt">
      <strong>${_guiaEsc(opts.titulo || 'Primeira vez por aqui?')}</strong>
      <span>${_guiaEsc(opts.texto || 'Um guia rápido mostra como registrar uma coleta.')}</span>
    </div>
    <button class="guia-btn guia-btn-prim guia-btn-sm" type="button" data-guia-abrir>Ver guia</button>
    <button class="guia-convite-x" type="button" data-guia-dispensar aria-label="Dispensar">${_guiaIcone('x') || '✕'}</button>`
  alvo.prepend(div)
  div.querySelector('[data-guia-abrir]').addEventListener('click', () => {
    guiaAbrir(opts.guia || _guiaCat.guias[0]?.slug)
  })
  div.querySelector('[data-guia-dispensar]').addEventListener('click', () => {
    try { localStorage.setItem(chave, 'dispensado') } catch {}
    div.remove()
  })
}

if (typeof window !== 'undefined') {
  window.guiaDefinir = guiaDefinir
  window.guiaAutoDefinir = guiaAutoDefinir
  window.guiaAbrir = guiaAbrir
  window.guiaMostrarPasso = guiaMostrarPasso
  window.guiaEstaAberto = guiaEstaAberto
  window.guiaAbrirCentral = guiaAbrirCentral
  window.guiaFechar = guiaFechar
  window.guiaVerbete = guiaVerbete
  window.guiaAjudaBtnHTML = guiaAjudaBtnHTML
  window.guiaConvite = guiaConvite
  window.guiaBotaoFlutuante = guiaBotaoFlutuante
  window.guiaBotaoFlutuanteVisivel = guiaBotaoFlutuanteVisivel
  window.guiaConcluido = guiaConcluido
  window.guiaCatalogo = guiaCatalogo
  window.addEventListener('online', () => _guiaEnviarPendentes())
  window.addEventListener('resize', () => {
    const raiz = document.getElementById('guia-raiz')
    if (raiz && !raiz.hidden && _guiaEst && !_guiaCat?.balao) {
      const p = (_guiaEst.guia.passos || [])[_guiaEst.i]
      if (p?.alvo) _guiaDestacar(p.alvo)
    }
  })
}
