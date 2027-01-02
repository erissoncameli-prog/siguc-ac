// ── SIGUC · Ajuda da tela ─────────────────────────────────────────────────────
// Botão "Ajuda" da barra de cima → gaveta com: o que dá para fazer aqui (guias), as partes da
// tela, as palavras e a busca. Carregado por js/layout.js em toda tela de mesa. Plano, regras de
// texto e fases em docs/ajuda/plano.md.
//
// Aqui só há a mecânica. CONTEÚDO em js/ajuda/<grupo>.js (SigucAjuda.registrar), baixado quando a
// pessoa abre a ajuda. O passo a passo é do motor js/guia-app.js (cat.balao).
//
// Tela nova com ajuda = uma linha em TELAS + a entrada no arquivo do grupo:
//   '<arquivo da página sem .html>': { titulo, escopo, resumo,
//     partes: [{ titulo, texto, alvo, dentro }], palavras: ['sicar'],
//     guias: [{ slug, titulo, icone, versao, modulo, nivel: 'editar', soMostrar, passos: [...] }] }
//   `escopo` = '<chave do módulo>-mesa' (registro em capacitacao_conclusoes).
//   `requer` = seletor do botão que a tarefa usa: sem ele na tela (perfil sem permissão), o guia some.
//   `soMostrar` = guia sem ação da pessoa: sem o botão "Fazer comigo".
;(function () {
  if (window.SigucAjuda) return

  // tela → arquivo de conteúdo (toda tela de mesa; tests/ajuda.test.js reprova a que faltar)
  const TELAS = {
    'dashboard': 'geral', 'primeiros-cadastros': 'principal', 'mapa': 'principal', 'unidades': 'principal', 'pulso': 'principal', 'tarefas': 'principal', 'organograma': 'principal',
    'chamados': 'chamados',
    'painel-gestor': 'deuc', 'painel-ucs': 'deuc', 'painel-fogo-desmatamento': 'deuc', 'relatorios': 'deuc', 'pesquisas': 'deuc',
    'frota-tarefas': 'frota', 'frota-solicitar': 'frota', 'frota-viagens': 'frota', 'frota-dashboard': 'frota', 'frota-administrar': 'frota',
    'frota-manutencao': 'frota', 'frota-abastecimentos': 'frota', 'frota-contratos': 'frota', 'frota-veiculos': 'frota', 'frota-inspecoes': 'frota', 'frota-desempenho': 'frota',
    'validacao-campo': 'brigadas', 'relatorios-brigadas': 'brigadas', 'admin-brigadas': 'brigadas',
    'biomonitor-validacao': 'biomonitor', 'biomonitor-transferencias': 'biomonitor', 'biomonitor-bercarios': 'biomonitor', 'biomonitor-equipamentos': 'biomonitor',
    'relatorios-biomonitor': 'biomonitor', 'analise-cientifica-biomonitor': 'biomonitor', 'admin-biomonitor': 'biomonitor',
    'agua-campanha': 'agua', 'agua-mapa': 'agua', 'agua-pontos': 'agua', 'agua-laudos': 'agua', 'agua-conferencia': 'agua', 'agua-relatorios': 'agua',
    'rh-bacias': 'agua', 'rh-estacoes': 'agua', 'rh-boletim': 'agua', 'ar-qualidade': 'agua',
    'socio-questionarios': 'projetos', 'projetos': 'projetos', 'fundo-amazonia': 'projetos', 'asl': 'projetos',
    'quadro-pessoal': 'pessoal', 'contratos': 'contratos',
    'patrimonio': 'patrimonio', 'meus-bens': 'patrimonio', 'patrimonio-inventario': 'patrimonio',
    'usuarios': 'sistema', 'historico-acessos': 'sistema', 'estrutura-organizacional': 'sistema', 'configuracoes': 'sistema', 'saude-sistema': 'sistema', 'meus-dados': 'sistema',
  }
  // Telas que são ABAS de outra (cada uma num iframe ?embed=1). A de fora marca o botão da aba com
  // data-ajuda-tela: a gaveta mostra a ajuda da aba aberta, e o guia abre a aba em tela inteira.
  const DENTRO = Object.fromEntries(['manutencao', 'abastecimentos', 'contratos', 'veiculos', 'inspecoes', 'desempenho'].map(a => ['frota-' + a, 'frota-administrar']))
  DENTRO['historico-acessos'] = 'usuarios'   // não está no menu: chega-se por Usuários
  const PASSEIO = 'conhecer-o-siguc'

  const BASE = (document.currentScript && document.currentScript.src || '../js/ajuda.js').replace(/js\/ajuda\.js(\?.*)?$/, '')
  const TELA = (location.pathname.split('/').pop() || '').replace(/\.html$/, '')
  const vista = () => (document.querySelector('[data-ajuda-tela][aria-selected="true"]') || { dataset: {} }).dataset.ajudaTela || TELA
  const conteudo = { telas: {}, palavras: {} }
  let gaveta = null

  const el = id => document.getElementById(id)
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const txt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const ic = n => (typeof bico === 'function' ? bico(n) : '')
  const eu = () => (typeof appState !== 'undefined' && appState.usuario && appState.usuario.id) || 'anon'
  const ler = k => { try { return localStorage.getItem(k) } catch (e) { return null } }

  // Onde moram os passos das telas feitas com as peças comuns (js/lista-detalhe.js e js/cadastro.js)
  const PECAS = {
    // A faixa de abas rola de lado no celular: aproxima a aba antes de o guia clicar nela
    aba: (tela, a) => ({ get abrir() { const b = `[data-modo="${a}"]`; document.querySelector(b)?.scrollIntoView({ block: 'nearest', inline: 'center' }); return b }, janela: `#${tela}-${a}` }),
    ficha: (id, det = id + '-ficha') => ({ abrir: `#${id}-grupos .imt-abre`, janela: `#${det} .imt-det-cab`, fechar: `#${det} .imt-fechar` }),
    nova: (id, campo) => ({ abrir: `[data-cad-novo="${id}"]`, janela: campo, fechar: '.imt-janela .modal-close' }),
    salvar: '.imt-janela .modal-footer [data-ok]',
  }

  function registrar(parte) {
    Object.assign(conteudo.telas, parte.telas || {})
    Object.assign(conteudo.palavras, parte.palavras || {})
  }

  // ── Carregamento sob demanda ────────────────────────────────────────────────
  const baixados = {}
  function script(rel) {
    return baixados[rel] || (baixados[rel] = new Promise((ok, erro) => {
      const s = document.createElement('script')
      s.src = BASE + rel; s.onload = ok
      s.onerror = () => { delete baixados[rel]; s.remove(); erro(new Error(rel)) }
      document.head.appendChild(s)
    }))
  }
  function estilo(rel) {
    if (document.querySelector(`link[href*="${rel}"]`)) return
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + rel
    document.head.appendChild(l)
  }
  async function preparar() {
    estilo('css/guia-app.css')
    await Promise.all([typeof guiaDefinir === 'function' ? null : script('js/guia-app.js'),
      script('js/ajuda/geral.js'), TELAS[TELA] ? script(`js/ajuda/${TELAS[TELA]}.js`) : null])
  }

  // ── Quem vê o quê ───────────────────────────────────────────────────────────
  // Tela: a que está no menu da pessoa (o menu já aplica as permissões). Guia: `nivel: 'editar'`
  // some para quem só visualiza. Sem a informação, mostra (a tela e o banco é que decidem).
  const telaLiberada = t => t === TELA || t === 'meus-dados' || !!document.querySelector(`#sidebar .nav-item:not([hidden])[href$="/${DENTRO[t] || t}.html"]`)
  function guiaLiberado(g) {
    if (g.nivel !== 'editar' || !g.modulo || typeof appState === 'undefined') return true
    if (appState.perfil === 'super_admin' || (appState.usuario && appState.usuario.perfil === 'super_admin')) return true
    const n = (appState.permissoes || {})[g.modulo]
    return !n || n === 'editar'
  }
  const cabeNaTela = (t, g) => !g.requer || t !== TELA || !!document.querySelector(g.requer)
  const guiasDe = t => ((conteudo.telas[t] || {}).guias || []).filter(g => guiaLiberado(g) && cabeNaTela(t, g))

  // ── Motor: um catálogo por tela ─────────────────────────────────────────────
  const chave = escopo => `${escopo}_${eu()}`
  function usarCatalogo(t) {
    const c = conteudo.telas[t]
    guiaDefinir({ escopo: c.escopo, chave: chave(c.escopo), titulo: c.titulo, guias: guiasDe(t), balao: true, semBotao: true, aoConcluir })
  }
  function aoConcluir(slug, fazer) {
    // Quem fez de verdade continua na tela com o que acabou de fazer; quem só viu volta para a lista.
    if (!fazer) { abrir(); return }
    if (typeof toast === 'function') toast('Guia concluído.', 'success')
  }
  function feito(t, g) {
    try { const p = JSON.parse(ler('siguc_guia_' + chave(conteudo.telas[t].escopo)) || '{}')[g.slug]; return !!p && p.versao === (g.versao || 1) } catch (e) { return false }
  }
  function iniciar(t, slug, fazer) {
    if (t !== TELA && slug !== PASSEIO) {
      location.href = `${t}.html?guia=${encodeURIComponent(slug)}${fazer ? '&modo=fazer' : ''}`
      return
    }
    fechar(false); usarCatalogo(t); guiaAbrir(slug, { fazer })
  }

  // ── Gaveta ──────────────────────────────────────────────────────────────────
  const cartaoGuia = (t, g, onde) => `
    <li class="aju-guia">
      <span class="aju-guia-ic">${ic(g.icone || 'help')}</span>
      <div class="aju-guia-txt"><strong>${esc(g.titulo)}</strong>
        <span>${g.passos.length} passos${onde ? ` · tela ${esc(onde)}` : ''}${feito(t, g) ? ` · <b class="aju-feito">${ic('check')} feito</b>` : ''}</span>
        <div class="aju-guia-bt">
          <button type="button" class="btn btn-sm btn-secondary" data-aju-guia="${esc(g.slug)}" data-t="${esc(t)}">Me mostre</button>
          ${g.soMostrar ? '' : `<button type="button" class="btn btn-sm btn-primary" data-aju-guia="${esc(g.slug)}" data-t="${esc(t)}" data-fazer>Fazer comigo</button>`}
        </div></div>
    </li>`
  const palavraHTML = k => { const p = conteudo.palavras[k]; return p ? `<details class="aju-item"><summary>${esc(p.nome)}</summary><p>${txt(p.texto)}</p></details>` : '' }

  function corpoTela() {
    const v = vista(), c = conteudo.telas[v] || {}
    const passeio = TELA === 'dashboard' ? [] : guiasDe('dashboard').filter(g => g.slug === PASSEIO)
    return `
      <h3>O que você quer fazer?</h3>
      <ul class="aju-guias">${guiasDe(v).map(g => cartaoGuia(v, g)).join('')}${v === TELA ? '' : guiasDe(TELA).map(g => cartaoGuia(TELA, g)).join('')}${passeio.map(g => cartaoGuia('dashboard', g)).join('')}</ul>
      ${(c.partes || []).length ? `<h3>Entenda esta tela</h3>${c.partes.map((p, i) => `<details class="aju-item"><summary>${esc(p.titulo)}</summary><p>${txt(p.texto)}</p>
        ${p.alvo && v === TELA ? `<button type="button" class="btn btn-xs btn-secondary" data-aju-parte="${i}">${ic('eye')} Ver na tela</button>` : ''}</details>`).join('')}` : ''}
      ${(c.palavras || []).length ? `<h3>Palavras desta tela</h3>${c.palavras.map(palavraHTML).join('')}` : ''}`
  }

  function corpoBusca(q) {
    const termos = semAcento(q).split(/\s+/).filter(Boolean)
    const casa = (...t) => { const s = semAcento(t.join(' ')); return termos.every(x => s.includes(x)) }
    const telas = Object.keys(conteudo.telas).filter(telaLiberada).sort((a, b) => (b === TELA) - (a === TELA))
    const guias = telas.flatMap(t => guiasDe(t).filter(g => casa(g.titulo, ...g.passos.flatMap(p => [p.titulo, p.texto])))
      .map(g => cartaoGuia(t, g, t === TELA ? '' : conteudo.telas[t].titulo)))
    const partes = telas.flatMap(t => (conteudo.telas[t].partes || []).filter(p => casa(p.titulo, p.texto)).map(p =>
      `<details class="aju-item"><summary>${esc(p.titulo)}</summary><p>${txt(p.texto)}</p>${t === TELA ? '' : `<a href="${esc(t)}.html">Ir para ${esc(conteudo.telas[t].titulo)}</a>`}</details>`))
    const palavras = Object.keys(conteudo.palavras).filter(k => casa(conteudo.palavras[k].nome, conteudo.palavras[k].texto)).map(palavraHTML)
    if (!guias.length && !partes.length && !palavras.length) {
      return `<p class="aju-vazio">Nada encontrado para “${esc(q)}”. Tente uma palavra só, como “prazo” ou “CAR”.</p>`
    }
    return (guias.length ? `<h3>Guias</h3><ul class="aju-guias">${guias.join('')}</ul>` : '') +
      (partes.length ? `<h3>Explicações</h3>${partes.join('')}` : '') + (palavras.length ? `<h3>Palavras</h3>${palavras.join('')}` : '')
  }

  function montar() {
    gaveta = document.createElement('aside')
    gaveta.id = 'aju-gaveta'
    gaveta.className = 'ajuda-ov aju-gaveta'
    gaveta.setAttribute('role', 'dialog'); gaveta.setAttribute('aria-label', 'Ajuda desta tela')
    gaveta.hidden = true
    document.body.appendChild(gaveta)
    gaveta.addEventListener('click', ev => {
      if (ev.target.closest('[data-aju-fechar]')) { fechar(true); return }
      const g = ev.target.closest('[data-aju-guia]')
      if (g) { iniciar(g.dataset.t, g.dataset.ajuGuia, g.dataset.fazer !== undefined); return }
      const p = ev.target.closest('[data-aju-parte]')
      if (p) { const x = conteudo.telas[TELA].partes[+p.dataset.ajuParte]; fechar(false); usarCatalogo(TELA); guiaMostrarPasso(x) }
    })
    gaveta.addEventListener('input', async ev => {
      if (ev.target.id !== 'aju-busca') return
      const q = ev.target.value.trim(), c = el('aju-corpo')
      if (q.length < 2) { c.innerHTML = corpoTela(); return }
      try { await Promise.all([...new Set(Object.values(TELAS))].map(a => script(`js/ajuda/${a}.js`))) } catch (e) { /* busca no que já veio */ }
      if (el('aju-busca').value.trim() === q) c.innerHTML = corpoBusca(q)
    })
    // Trocou de aba com a ajuda aberta: mostra a ajuda da aba nova
    document.addEventListener('click', ev => { if (ev.target.closest('[data-ajuda-tela]') && !gaveta.hidden) abrir() })
    // Bolha no document: com uma janela da tela aberta por cima, o Esc é dela (js/janelas.js para o evento antes).
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && gaveta && !gaveta.hidden && !document.querySelector('.jan-dialogo')) { ev.stopImmediatePropagation(); fechar(true) } })
  }

  async function abrir() {
    try { await preparar() } catch (e) { if (typeof toast === 'function') toast('Não foi possível abrir a ajuda. Confira a internet e tente de novo.', 'error'); return }
    if (!gaveta) montar()
    const v = vista(), c = conteudo.telas[v] || {}, fora = DENTRO[TELA], estava = !gaveta.hidden
    gaveta.innerHTML = `
      <div class="aju-cab"><div><h2>Ajuda</h2><span>${esc(v === TELA ? c.titulo || '' : `${conteudo.telas[TELA].titulo} · ${c.titulo}`)}</span></div>
        <button type="button" class="modal-close" data-aju-fechar aria-label="Fechar a ajuda">${ic('x')}</button></div>
      ${c.resumo ? `<p class="aju-resumo">${txt(c.resumo)}</p>` : ''}
      ${v === TELA ? '' : '<p class="aju-resumo">Ao começar um guia, esta aba abre em tela inteira.</p>'}
      ${fora ? `<p class="aju-resumo"><a href="${fora}.html#${TELA.replace('frota-', '')}">Voltar para ${esc(conteudo.telas[fora].titulo)}</a></p>` : ''}
      <input class="form-control" type="search" id="aju-busca" placeholder="Buscar em toda a ajuda" aria-label="Buscar em toda a ajuda" autocomplete="off">
      <div id="aju-corpo" aria-live="polite">${corpoTela()}</div>`
    gaveta.hidden = false
    document.body.classList.add('ajuda-aberta')
    el('topbar-guia')?.setAttribute('aria-expanded', 'true')
    if (!estava) gaveta.querySelector('[data-aju-fechar]').focus({ preventScroll: true })
    window.dispatchEvent(new Event('resize'))   // mapas e gráficos se ajustam à largura nova
  }
  function fechar(devolverFoco) {
    if (!gaveta || gaveta.hidden) return
    gaveta.hidden = true
    document.body.classList.remove('ajuda-aberta')
    const b = el('topbar-guia')
    b?.setAttribute('aria-expanded', 'false')
    if (devolverFoco) b?.focus()
    window.dispatchEvent(new Event('resize'))
  }

  // ── Convite do primeiro acesso ──────────────────────────────────────────────
  // Só na Visão Geral, dentro da página (nunca por cima). Dispensou ou começou o passeio, não volta
  // para aquela pessoa neste aparelho.
  function convidar() {
    const k = 'siguc_ajuda_convite_' + eu()
    const pagina = document.querySelector('.page-body')
    if (TELA !== 'dashboard' || !pagina || el('aju-convite') || ler(k)) return
    const d = document.createElement('div')
    d.id = 'aju-convite'; d.className = 'aju-convite'
    d.innerHTML = `<span class="aju-guia-ic">${ic('help')}</span>
      <div class="aju-convite-txt"><strong>Quer conhecer o Sigabio?</strong><span>Um passeio curto mostra onde fica cada coisa. Nada é alterado.</span></div>
      <button type="button" class="btn btn-sm btn-primary" data-ver>Ver o passeio</button>
      <button type="button" class="btn btn-sm btn-secondary" data-nao>Agora não</button>`
    pagina.prepend(d)
    const guardar = () => { try { localStorage.setItem(k, '1') } catch (e) {} d.remove() }
    d.querySelector('[data-nao]').addEventListener('click', () => { guardar(); el('topbar-guia')?.focus() })
    d.querySelector('[data-ver]').addEventListener('click', async () => {
      try { await preparar(); guardar(); iniciar('dashboard', PASSEIO, false) } catch (e) { if (typeof toast === 'function') toast('Não foi possível abrir o passeio. Tente de novo.', 'error') }
    })
  }

  // ── Ligação: o layout é desenhado depois, no init assíncrono de cada página ─
  function ligar() {
    const b = el('topbar-guia')
    if (!b || !TELAS[TELA]) return
    estilo('css/ajuda.css')
    b.hidden = false; b.title = 'Ajuda desta tela'
    b.setAttribute('aria-label', 'Ajuda desta tela'); b.setAttribute('aria-expanded', 'false')
    b.addEventListener('click', () => { if (gaveta && !gaveta.hidden) fechar(true); else abrir() })
    const pedido = window._SIGUC_GUIA
    if (pedido && pedido.slug) abrirPedido(pedido)
    else convidar()
  }
  async function abrirPedido({ slug, fazer }) {
    try { await preparar() } catch (e) { return }
    const achar = x => ((conteudo.telas[x] || {}).guias || []).find(g => g.slug === slug)
    const t = [TELA, 'dashboard'].find(achar)
    if (!t) return
    const g = achar(t), primeiro = g.passos.find(p => p.alvo && !p.dentro)
    if (primeiro) await _guiaEsperar(primeiro.alvo, 8000)   // os dados da tela chegam depois do layout
    if (g.requer) for (let i = 0; i < 50 && !document.querySelector(g.requer); i++) await new Promise(r => setTimeout(r, 100))
    if (guiasDe(t).includes(g)) iniciar(t, slug, fazer); else abrir()
  }
  function esperarBotao() {
    if (el('topbar-guia')) { ligar(); return }
    const obs = new MutationObserver(() => { if (el('topbar-guia')) { obs.disconnect(); ligar() } })
    obs.observe(document.documentElement, { childList: true, subtree: true })
    setTimeout(() => obs.disconnect(), 60000)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', esperarBotao); else esperarBotao()

  // Títulos dos guias de um escopo (aba Capacitação de pages/agua-pontos.html)
  async function guiasDoEscopo(arquivo, escopo) {
    try { await script(`js/ajuda/${arquivo}.js`) } catch (e) { return [] }
    return Object.values(conteudo.telas).filter(c => c.escopo === escopo).flatMap(c => c.guias)
  }

  window.SigucAjuda = { registrar, pecas: PECAS, abrir, fechar, guiasDoEscopo, TELAS, conteudo }
})()
