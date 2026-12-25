// ── SIGUC · Janelas: pilha (Esc, Tab, foco), confirmação e aviso ──────────────
// Visual do DIMA, Parte 3 de docs/visual/plano.md. Carregado por js/layout.js em
// toda tela de mesa (nada no app de campo do Frota).
//
// 1) PILHA DE JANELAS — só nas telas convertidas (body.mesa). Vigia as janelas
//    `.modal-overlay` e `.mesa-ov` (abertas pela classe `aberto`, por style.display
//    ou por `hidden`) e, sem código por janela:
//      - ao abrir: guarda quem tinha o foco, põe role=dialog/aria-modal e leva o foco
//        para dentro (1º campo ou botão);
//      - Esc fecha SÓ a de cima — clicando o botão de fechar da própria janela
//        ([data-fechar], .modal-close, .btn-close…), para rodar o código da tela;
//        sem botão, tira a classe `aberto`;
//      - Tab fica preso dentro da janela de cima;
//      - ao fechar: o foco volta para quem abriu.
//    Por que só em body.mesa: 8 telas antigas têm Esc próprio; ligar a pilha nelas
//    fecharia duas janelas por tecla. A tela ganha a pilha ao entrar no design system.
//    Janela que não pode fechar no Esc (decisão obrigatória): data-esc="nao".
//    Janela que cuida de si (o "Meu perfil", o aviso da LGPD) não tem essas classes.
//
// 2) sigucConfirmar({titulo, texto, ok, cancelar, perigo}) → Promise<boolean>
//    No lugar do confirm() do navegador (que não segue o tema, não diz o que vai
//    acontecer e congela a página). Vale em QUALQUER tela; cuida do próprio Esc e Tab.
//    Com perigo:true o botão fica vermelho e o foco começa em "Cancelar".
//
// 3) sigucAviso({titulo, texto, ok}) → Promise<void>  — no lugar do alert().

;(function () {
  if (window.SigucJanelas) return

  const SEL_JANELA = '.modal-overlay, .mesa-ov'
  const SEL_FECHAR = '[data-fechar], .modal-close, .btn-close, .pf-close, [aria-label="Fechar"]'
  const SEL_FOCO = 'button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

  const ativa = () => !!(document.body && document.body.classList.contains('mesa'))
  const pilha = []          // [{ el, origem }]

  function aberta(el) {
    if (!el.isConnected || el.hidden || el.dataset.pilha === 'propria') return false
    // Gaveta (.mesa-gaveta) fica sempre no DOM, só deslocada para fora da tela: display e visibility
    // não dizem se está aberta (a visibility ainda vale 'visible' durante a animação de saída).
    // Vale a classe. Sem isto a gaveta FECHADA entrava na pilha ao carregar e prendia o Tab nela.
    if (el.classList.contains('mesa-gaveta')) return el.classList.contains('aberto') || el.classList.contains('aberta')
    const cs = getComputedStyle(el)
    return cs.display !== 'none' && cs.visibility !== 'hidden'
  }
  function focaveis(el) {
    return [...el.querySelectorAll(SEL_FOCO)].filter(f => f.offsetParent !== null || f === document.activeElement)
  }
  function prepararA11y(el) {
    const caixa = el.querySelector('.modal') || el
    if (!caixa.getAttribute('role')) caixa.setAttribute('role', 'dialog')
    if (!caixa.hasAttribute('aria-modal')) caixa.setAttribute('aria-modal', 'true')
    if (!caixa.hasAttribute('aria-labelledby') && !caixa.hasAttribute('aria-label')) {
      const t = caixa.querySelector('.modal-title, h2, h3')
      if (t) { if (!t.id) t.id = 'jan-tit-' + Math.random().toString(36).slice(2, 8); caixa.setAttribute('aria-labelledby', t.id) }
    }
  }

  // Recalcula quem está aberto; só mexe no que mudou.
  function sincronizar() {
    if (!ativa()) return
    const abertas = [...document.querySelectorAll(SEL_JANELA)].filter(aberta)
    // fechou: sai da pilha e devolve o foco
    for (let i = pilha.length - 1; i >= 0; i--) {
      const it = pilha[i]
      if (abertas.includes(it.el)) continue
      pilha.splice(i, 1)
      const focoDentro = !document.activeElement || document.activeElement === document.body || it.el.contains(document.activeElement)
      if (focoDentro && it.origem && it.origem.isConnected && typeof it.origem.focus === 'function') {
        try { it.origem.focus({ preventScroll: true }) } catch (e) {}
      }
    }
    // abriu: entra no topo, foco para dentro
    for (const el of abertas) {
      if (pilha.some(it => it.el === el)) continue
      const origem = document.activeElement && document.activeElement !== document.body ? document.activeElement : null
      pilha.push({ el, origem })
      prepararA11y(el)
      if (!el.contains(document.activeElement)) {
        requestAnimationFrame(() => {
          if (el.contains(document.activeElement)) return
          const alvo = el.querySelector('[autofocus]') || focaveis(el).find(f => !f.matches(SEL_FECHAR)) || focaveis(el)[0]
          if (alvo) { try { alvo.focus({ preventScroll: true }) } catch (e) {} }
        })
      }
    }
  }

  let agendado = false
  const agendar = () => { if (agendado) return; agendado = true; queueMicrotask(() => { agendado = false; sincronizar() }) }
  function vigiar() {
    new MutationObserver(agendar).observe(document.body, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'],
    })
    sincronizar()
  }
  if (document.body) vigiar(); else document.addEventListener('DOMContentLoaded', vigiar, { once: true })

  function fecharDeCima() {
    const it = pilha[pilha.length - 1]
    if (!it || it.el.dataset.esc === 'nao') return false
    const botao = [...it.el.querySelectorAll(SEL_FECHAR)].find(b => b.offsetParent !== null)
    if (botao) botao.click()
    else { it.el.classList.remove('aberto'); if (it.el.style.display && it.el.style.display !== 'none') it.el.style.display = 'none' }
    return true
  }

  // Captura na janela: roda antes do Esc das telas e do mapa — com janela aberta,
  // o Esc é dela (fecha só ela) e não sai da tela cheia nem desliga ferramenta.
  window.addEventListener('keydown', ev => {
    if (!ativa() || !pilha.length) return
    if (window.guiaEstaAberto && window.guiaEstaAberto()) return   // guia aberto por cima: Esc e Tab são dele (js/guia-app.js)
    sincronizar()
    if (!pilha.length) return
    const topo = pilha[pilha.length - 1].el
    if (ev.key === 'Escape') {
      if (fecharDeCima()) { ev.preventDefault(); ev.stopImmediatePropagation() }
      return
    }
    if (ev.key === 'Tab') {
      const f = focaveis(topo)
      if (!f.length) { ev.preventDefault(); return }
      const i = f.indexOf(document.activeElement)
      if (ev.shiftKey && (i <= 0)) { ev.preventDefault(); f[f.length - 1].focus() }
      else if (!ev.shiftKey && (i === -1 || i === f.length - 1)) { ev.preventDefault(); f[0].focus() }
    }
  }, true)

  // ── Confirmação e aviso em janela própria ─────────────────────────────────
  const escTxt = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  function dialogo({ titulo, texto, botoes, focoEm }) {
    return new Promise(resolve => {
      const origem = document.activeElement
      const ov = document.createElement('div')
      ov.className = 'modal-overlay mesa-ov aberto jan-dialogo'
      ov.dataset.pilha = 'propria'
      const id = 'jan-' + Math.random().toString(36).slice(2, 8)
      ov.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="${id}-t" aria-describedby="${id}-d" style="max-width:440px">
          <div class="modal-header"><span class="modal-title" id="${id}-t">${escTxt(titulo)}</span></div>
          <div class="modal-body jan-texto" id="${id}-d"></div>
          <div class="modal-footer">${botoes.map((b, i) => `<button type="button" class="btn ${b.classe}" data-i="${i}">${escTxt(b.rotulo)}</button>`).join('')}</div>
        </div>`
      // texto: parágrafos simples, sempre escapados (nada de HTML vindo de quem chama)
      ov.querySelector('.jan-texto').innerHTML = String(texto == null ? '' : texto).split(/\n{2,}/).map(p => `<p>${escTxt(p).replace(/\n/g, '<br>')}</p>`).join('')
      const fim = valor => {
        document.removeEventListener('keydown', tecla, true)
        ov.remove()
        if (origem && origem.isConnected && typeof origem.focus === 'function') { try { origem.focus({ preventScroll: true }) } catch (e) {} }
        resolve(valor)
      }
      const tecla = ev => {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); fim(botoes.find(b => b.esc)?.valor) }
        if (ev.key === 'Tab') {
          const f = [...ov.querySelectorAll('button')]
          const i = f.indexOf(document.activeElement)
          if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus() }
          else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus() }
        }
      }
      ov.addEventListener('click', ev => {
        const b = ev.target.closest('[data-i]')
        if (b) { fim(botoes[+b.dataset.i].valor); return }
        if (ev.target === ov) fim(botoes.find(b => b.esc)?.valor)   // clique fora = cancelar
      })
      document.addEventListener('keydown', tecla, true)
      document.body.appendChild(ov)
      const alvo = ov.querySelector(`[data-i="${focoEm}"]`)
      if (alvo) alvo.focus()
    })
  }

  function sigucConfirmar(o = {}) {
    const perigo = !!o.perigo
    return dialogo({
      titulo: o.titulo || 'Confirmar',
      texto: o.texto || '',
      botoes: [
        { rotulo: o.cancelar || 'Cancelar', classe: 'btn-secondary', valor: false, esc: true },
        { rotulo: o.ok || 'Confirmar', classe: perigo ? 'btn-danger' : 'btn-primary', valor: true },
      ],
      focoEm: perigo ? 0 : 1,
    }).then(v => v === true)
  }

  function sigucAviso(o = {}) {
    if (typeof o === 'string') o = { texto: o }
    return dialogo({
      titulo: o.titulo || 'Aviso',
      texto: o.texto || '',
      botoes: [{ rotulo: o.ok || 'Entendi', classe: 'btn-primary', valor: undefined, esc: true }],
      focoEm: 0,
    }).then(() => undefined)
  }

  window.SigucJanelas = { sincronizar, pilha: () => pilha.map(it => it.el) }
  window.sigucConfirmar = sigucConfirmar
  window.sigucAviso = sigucAviso
})()
