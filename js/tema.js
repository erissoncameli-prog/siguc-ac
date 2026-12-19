// ── SIGUC · Tema claro/escuro das telas de mesa ───────────────────────────
// Visual trazido do DIMA (js/diag-tema.js de lá). Plano: docs/visual/plano.md.
//
// A escolha fica SÓ no aparelho (localStorage 'siguc_tema'); não vai ao banco.
// Padrão = claro (decisão de 19/12/2026). O tema vale onde há body.mesa
// (css/mesa.css); fora dele o atributo não muda nada.
//
// CARREGAR NO <head>, sem defer: este arquivo aplica o tema no instante em que
// é lido, antes de o corpo pintar — sem "piscar" branco ao abrir no escuro.
//
// API (global SigucTema):
//   atual()            'claro' | 'escuro'
//   escolhido()        true se a pessoa já escolheu (senão é o padrão)
//   aplicar(t)         só pinta (não grava)
//   definir(t)         grava e pinta; avisa os seletores e as outras abas
//   seletorHTML()      botões "Claro | Escuro" para a barra de cima
//   perguntar()        1ª visita: janela de escolha (Promise com o tema); só em body.mesa
//   aoMudar(fn)        fn(t) a cada troca (gráficos que precisam redesenhar)
//
// Troca feita em outra aba chega por 'storage' e repinta esta.

const SigucTema = (function () {
  const CHAVE = 'siguc_tema'
  const COR = { claro: '#F3F5F3', escuro: '#0B120E' }
  const ouvintes = []

  const valido = t => t === 'claro' || t === 'escuro'
  function ler() {
    try { const t = localStorage.getItem(CHAVE); return valido(t) ? t : null } catch (e) { return null }
  }
  function atual() { return ler() || 'claro' }
  function escolhido() { return !!ler() }

  function aplicar(t) {
    if (!valido(t)) t = 'claro'
    const de = document.documentElement
    const antes = de.dataset.tema
    de.dataset.tema = t
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta && !meta.hasAttribute('data-fixo')) meta.content = COR[t]
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('.mesa-tema [data-tema]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === t)))
    }
    if (antes && antes !== t) ouvintes.forEach(fn => { try { fn(t) } catch (e) { console.warn('[tema]', e) } })
  }

  // grava e aplica; devolve true se mudou
  function definir(t) {
    if (!valido(t)) return false
    const antes = ler()
    try { localStorage.setItem(CHAVE, t) } catch (e) { /* navegação privada: vale só nesta sessão */ }
    aplicar(t)
    return antes !== t
  }

  function aoMudar(fn) { if (typeof fn === 'function') ouvintes.push(fn) }

  const IC = {
    claro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    escuro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  }

  // Botões do seletor. O clique é tratado por delegação (abaixo): o HTML pode ser
  // injetado a qualquer momento, inclusive dentro do gerarLayout.
  function seletorHTML() {
    const t = atual()
    const b = (v, rot) => `<button type="button" data-tema="${v}" aria-pressed="${t === v}" title="Tema ${rot.toLowerCase()}" aria-label="Tema ${rot.toLowerCase()}">${IC[v]}${rot}</button>`
    return `<div class="mesa-tema" role="group" aria-label="Tema da tela">${b('claro', 'Claro')}${b('escuro', 'Escuro')}</div>`
  }

  // 1ª visita: janela com as duas opções desenhadas em miniatura. Não bloqueia
  // nada além de si mesma; Esc ou "Continuar" fecham. Só em página com body.mesa
  // (fora dela a janela ficaria sem as cores do tema).
  function perguntar() {
    if (escolhido() || !document.body || !document.body.classList.contains('mesa')) return Promise.resolve(atual())
    if (document.getElementById('mesa-escolha')) return Promise.resolve(atual())
    return new Promise(resolve => {
      const origem = document.activeElement
      const ov = document.createElement('div')
      ov.className = 'mesa-escolha'
      ov.id = 'mesa-escolha'
      ov.setAttribute('role', 'dialog')
      ov.setAttribute('aria-modal', 'true')
      ov.setAttribute('aria-labelledby', 'mesa-escolha-tit')
      const op = (v, nome, sub) => `<button type="button" class="mesa-op" data-op="${v}" aria-pressed="${atual() === v}">
          <span class="mesa-mini ${v}" aria-hidden="true"><i></i><span><b></b><em></em><em></em></span></span>${nome}<small>${sub}</small></button>`
      ov.innerHTML = `<div>
          <h2 id="mesa-escolha-tit">Como prefere ver as telas?</h2>
          <p>Dá para trocar quando quiser, no botão Claro | Escuro do topo.</p>
          <div class="mesa-ops">${op('claro', 'Claro', 'Fundo claro, como no papel')}${op('escuro', 'Escuro', 'Descansa a vista à noite')}</div>
          <button type="button" class="btn btn-primary" data-ok>Continuar</button>
        </div>`
      const marcar = t => ov.querySelectorAll('[data-op]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.op === t)))
      const fechar = () => {
        const t = document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro'
        definir(t)
        document.removeEventListener('keydown', tecla, true)
        ov.remove()
        if (origem && typeof origem.focus === 'function') { try { origem.focus() } catch (e) {} }
        resolve(t)
      }
      const tecla = ev => {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar() }
        if (ev.key === 'Tab') {   // foco preso na janela
          const f = [...ov.querySelectorAll('button')]
          const i = f.indexOf(document.activeElement)
          if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus() }
          else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus() }
        }
      }
      ov.addEventListener('click', ev => {
        const b = ev.target.closest('[data-op]')
        if (b) { aplicar(b.dataset.op); marcar(b.dataset.op); return }
        if (ev.target.closest('[data-ok]')) fechar()
      })
      document.addEventListener('keydown', tecla, true)
      document.body.appendChild(ov)
      const primeiro = ov.querySelector(`[data-op="${atual()}"]`)
      if (primeiro) primeiro.focus()
    })
  }

  return { atual, escolhido, aplicar, definir, seletorHTML, perguntar, aoMudar, CHAVE }
})()

// Aplica JÁ (arquivo lido no <head>): sem piscar.
SigucTema.aplicar(SigucTema.atual())

// Clique em qualquer seletor .mesa-tema, onde quer que ele tenha sido injetado.
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('.mesa-tema [data-tema]')
  if (b) SigucTema.definir(b.dataset.tema)
})

// Troca feita em outra aba do mesmo navegador.
window.addEventListener('storage', ev => {
  if (ev.key === SigucTema.CHAVE) SigucTema.aplicar(SigucTema.atual())
})

if (typeof window !== 'undefined') window.SigucTema = SigucTema
