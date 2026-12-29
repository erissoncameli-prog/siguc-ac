// Lista de trabalho em colunas: filtros · lista agrupada · detalhe com o próximo passo. Prefixo imt.
// Peça única das telas de mesa (27/12/2026), tirada de Demandas ao IMAC. Estilo em css/lista-detalhe.css.
//
// A tela diz O QUÊ: campos de filtro, linha, detalhe e o que cada botão faz. COMO funciona fica só aqui:
// colunas conforme a largura, gaveta, busca, contagem dos filtros, grupos, fixar, minimizar, preferências,
// foco do teclado, Esc e a pergunta antes de descartar o que foi digitado.
//
// O detalhe é UM elemento só: fica na coluna quando ela cabe e vira gaveta no <body> quando não cabe.
// Ele é MOVIDO, nunca refeito, para um formulário pela metade não se perder.
//
// def (regras, sem tela):
//   campos: { chave: { titulo, valor(d), opcoes: { id: { rotulo, curto, dica, urgente } } }  ou  { titulo, valor(d), nome(d), grupo(d): nome curto, sem, ordem(a, b) } }
//           o 1º campo é o principal: grupos da lista e atalhos do celular
//           soAgrupar: true = serve para agrupar a lista, mas não aparece nos filtros
//           valor pode ser uma lista (o item responde a qualquer um deles, e nome recebe (d, valor)); serve para filtrar, não para agrupar
//           `todos` = lista suspensa, para campo com muitas opções
//   marcas: { chave: { rotulo, vale(d, filtro) } }   texto(d): onde a busca procura
//   antiga(d): fica fora até a pessoa pedir          ordenar(lista): ordem dentro do grupo

// ── Regras (puras) ──────────────────────────────────────────────────
function imtNorm(s) { return String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }

const imtValores = v => Array.isArray(v) ? v : v ? [v] : []
const imtOrdem = c => c.ordem ? (a, b) => c.ordem(a.id, b.id) : (a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')

function imtFiltrar(def, lista, f = {}) {
  const q = imtNorm(f.busca).trim()
  const campos = Object.entries(def.campos).filter(([k]) => f[k])
  const marcas = Object.entries(def.marcas || {}).filter(([k]) => f[k])
  return lista.filter(d => (f.todas || !def.antiga || !def.antiga(d))
    && campos.every(([k, c]) => imtValores(c.valor(d)).includes(f[k]))
    && marcas.every(([, m]) => m.vale(d, f))
    && (!q || imtNorm(def.texto(d)).includes(q)))
}

// Opções de cada filtro com a contagem DENTRO dos outros filtros. Opção que não traz nada some, menos a escolhida.
function imtFacetas(def, lista, f = {}) {
  const r = { campos: {}, marcas: {} }
  for (const [k, c] of Object.entries(def.campos)) {
    const n = new Map()
    for (const d of imtFiltrar(def, lista, { ...f, [k]: '' })) for (const v of imtValores(c.valor(d))) n.set(v, (n.get(v) || 0) + 1)
    if (f[k] && !n.has(f[k])) n.set(f[k], 0)
    if (c.opcoes) r.campos[k] = Object.entries(c.opcoes).filter(([id]) => n.has(id)).map(([id, o]) => ({ id, rotulo: o.rotulo, curto: o.curto, urgente: o.urgente, n: n.get(id) }))
    else {
      const nomes = new Map(lista.flatMap(d => imtValores(c.valor(d)).map(v => [v, c.nome(d, v)])))
      r.campos[k] = [...n].map(([id, x]) => ({ id, rotulo: nomes.get(id) || c.titulo, n: x })).sort(imtOrdem(c))
    }
  }
  for (const k of Object.keys(def.marcas || {})) r.marcas[k] = imtFiltrar(def, lista, { ...f, [k]: true }).length
  return r
}

// Grupo vazio não existe; as fixadas pela pessoa vêm antes.
function imtAgrupar(def, lista, por, fixadas = []) {
  const principal = Object.keys(def.campos)[0]
  const k = def.campos[por] ? por : principal, c = def.campos[k]
  const fixa = new Set(fixadas), grupos = []
  const junta = (id, o, itens) => { if (itens.length) grupos.push({ id, rotulo: o.rotulo, dica: o.dica || '', urgente: !!o.urgente, itens: def.ordenar ? def.ordenar(itens) : itens }) }
  junta('fixadas', { rotulo: 'Fixadas', dica: 'Escolhidas por você' }, lista.filter(d => fixa.has(d.id)))
  const soltas = lista.filter(d => !fixa.has(d.id))
  if (c.opcoes) for (const [id, o] of Object.entries(c.opcoes)) junta(k === principal ? id : `${k}-${id}`, o, soltas.filter(d => c.valor(d) === id))
  else {
    const nomes = [...new Map(soltas.map(d => [c.valor(d) || '', c.valor(d) ? (c.grupo || c.nome)(d) : c.sem || 'Sem informação']))].map(([id, rotulo]) => ({ id, rotulo }))
    for (const { id, rotulo } of nomes.sort((a, b) => (!a.id) - (!b.id) || imtOrdem(c)(a, b))) junta(`${k}-${id}`, { rotulo }, soltas.filter(d => (c.valor(d) || '') === id))
  }
  return grupos
}

const IMT_DESCARTAR = { titulo: 'Descartar o que foi digitado?', texto: 'O registro ainda não foi salvo.', ok: 'Descartar', cancelar: 'Continuar digitando', perigo: true }

// ── Tela ────────────────────────────────────────────────────────────
// cfg: { id, ficha, el, acoes, chave, eu(), def, lista(), agrupar: { campo: 'rótulo' }, textos, fichaLarga, larga, media, vaziaInteira,
//        topoAcoes(estreita) → html, pe() → html no fim dos filtros,
//        linha(d) → { nome, titulo, meta (html), sit, nivel, extra (html) },
//        buscar(id) → { data, error }, cabeca(d), topo(d), passo(d) → { texto, acao, rotulo, html }, corpo(d),
//        acao(nome, d, botao), clique(ev), aoAbrir(id, auto), aoFechar(), msg(erro), aoFiltrar(filtro), agruparDe: campo inicial,
//        aoDesenhar(ficha): o detalhe acabou de ser escrito (ex.: assinar fotos),
//        sujo() → true: há algo não salvo na ficha fora do formulário (ex.: desenho no mapa); sair pergunta antes }
//
// Ficha própria (cfg.propria = { titulo(), el, abrir(id, { auto }), fechar(), podeSair(), ocupada() }): quando a tela já tem uma ficha
// pronta, usada também em outras páginas. A peça cuida só do lugar (coluna, gaveta, tela inteira) e da seleção. A ficha confere se
// pode sair da atual e então chama T.receber(id); quando o título muda, T.titulo(); quando acaba com um item, T.terminou(id).
function imtCriar(cfg) {
  const { id, def, textos: tx } = cfg
  const principal = Object.keys(def.campos)[0]
  const LARGA = cfg.larga || (cfg.fichaLarga ? 860 : 940), MEDIA = cfg.media || 680   // largura da ÁREA da página (o menu aberto tira 240 px)
  const el = s => document.getElementById(s ? `${id}-${s}` : id)
  const propria = cfg.propria
  const vazio = () => ({ ...Object.fromEntries(Object.keys(def.campos).map(k => [k, ''])), ...Object.fromEntries(Object.keys(def.marcas || {}).map(k => [k, false])), busca: '' })
  const T = {
    filtro: { ...vazio(), todas: false }, prefs: { agrupar: cfg.agruparDe || principal, semFiltros: false, semDetalhe: false, fixadas: {} }, fechados: new Set(),
    grupos: [], largura: '', sel: null, det: null, detId: null, form: null, gaveta: false, inteira: false, filtrosAbertos: false,
  }
  let vez = 0, pedindo = false, origem = null, saiu = null, tBusca

  // Preferências da tela, neste aparelho. Fixadas são por pessoa: o computador pode ser dividido.
  try { Object.assign(T.prefs, JSON.parse(localStorage.getItem(cfg.chave) || '{}')) } catch (_) { /* padrão */ }
  if (!cfg.agrupar[T.prefs.agrupar]) T.prefs.agrupar = principal
  if (!T.prefs.fixadas || typeof T.prefs.fixadas !== 'object') T.prefs.fixadas = {}
  const gravar = () => { try { localStorage.setItem(cfg.chave, JSON.stringify(T.prefs)) } catch (_) { /* só neste acesso */ } }
  const fixadas = () => T.prefs.fixadas[cfg.eu()] || []

  cfg.el.innerHTML = `<div class="imt-area" id="${id}-area">${skeletonBlocoHTML(6)}</div>`
  const area = cfg.el.firstElementChild
  // A gaveta vive no <body>: dentro da página ficaria presa ao .fade-in (transform vira containing block do
  // position:fixed e a gaveta saía cortada).
  const ficha = document.createElement('aside')
  ficha.id = cfg.ficha
  ficha.setAttribute('aria-label', tx.detalhe)
  ficha.dataset.pilha = 'propria'
  ficha.addEventListener('click', clique)
  document.body.appendChild(ficha)
  virarGaveta(false)
  area.addEventListener('click', clique)
  const acoes = cfg.acoes ? cfg.acoes.appendChild(document.createElement('div')) : null
  if (acoes) { acoes.className = 'imt-acoes'; acoes.addEventListener('click', clique) }
  document.addEventListener('keydown', async ev => {
    if (ev.key !== 'Escape' || !visivel() || document.querySelector('.modal-overlay.aberto') || (typeof guiaEstaAberto === 'function' && guiaEstaAberto())) return
    if (T.form) { if (T.form.el.contains(document.activeElement) || T.gaveta) await cancelarForm() } else if (T.gaveta) sair()
  })
  // no quadro seguinte: mudar as colunas dentro do aviso faz o navegador acusar "ResizeObserver loop"
  new ResizeObserver(() => requestAnimationFrame(medir)).observe(area)

  function visivel() { return area.getClientRects().length > 0 }
  // filtros atrás de um botão, por cima da lista (celular e ficha larga)
  function filtrosNoBotao() { return !!cfg.fichaLarga || T.largura === 'estreita' }

  // A casca é criada uma vez; depois só os filtros e a lista são refeitos. Assim a busca não perde o cursor e o
  // que está sendo digitado no detalhe não se apaga quando a lista muda.
  // `item`: já abre este, em vez do primeiro da lista.
  function desenhar(item) {
    if (!el()) {
      area.innerHTML = `<div class="imt" id="${id}">
        <button type="button" class="imt-aba imt-aba-filtros" data-imt="filtros-min" aria-label="Mostrar os filtros">${bico('chevron-right')}<span>Filtros</span></button>
        <aside class="imt-col imt-filtros" id="${id}-filtros" aria-label="Filtros"></aside>
        <section class="imt-col imt-lista" aria-label="${esc(tx.lista)}">
          <div class="imt-cab">
            <label class="imt-busca">${bico('search')}<input type="search" id="${id}-busca" placeholder="${esc(tx.buscar)}" aria-label="${esc(tx.buscarRotulo)}" value="${esc(T.filtro.busca)}"></label>
            <button type="button" class="imt-cab-b imt-so-estreita" data-imt="filtros-abrir" aria-expanded="false" aria-controls="${id}-filtros">Filtros</button>
            <span class="imt-so-estreita" id="${id}-nova"></span>
            <div class="imt-agrupar" role="group" aria-label="Agrupar por" id="${id}-agrupar"></div>
          </div>
          <div class="imt-atalhos" id="${id}-atalhos" role="group" aria-label="${esc(def.campos[principal].titulo)}"></div>
          <div class="imt-recorte" id="${id}-recorte" role="status"></div>
          <div id="${id}-grupos"></div>
        </section>
        <button type="button" class="imt-aba imt-aba-detalhe" data-imt="detalhe-min" aria-label="Mostrar o detalhe">${bico('chevron-left')}<span>Detalhe</span></button>
        <div class="imt-vaga" id="${id}-vaga"></div>
      </div>`
      el('filtros').addEventListener('change', ev => { const { imtMarca: m, imtSel: s } = ev.target.dataset; if (m) T.filtro[m] = ev.target.checked; else if (s) T.filtro[s] = ev.target.value; else return; pintar() })
      el('busca').addEventListener('input', ev => { T.filtro.busca = ev.target.value; clearTimeout(tBusca); tBusca = setTimeout(pintar, 200) })
    }
    T.largura = ''
    saiu = null
    if (item) pedindo = true
    medir()
    pintar()
    if (item) { pedindo = false; abrir(item) }
  }

  function erro(html) {
    porFicha(true)
    area.innerHTML = `<p class="imt-falha">${html}</p>`
    pintarAcoes()
  }

  // Cabe a coluna do detalhe? Vale a largura da área, não a da janela: o menu e a gaveta de Ajuda tiram espaço.
  function medir() {
    if (!el() || !area.clientWidth) return
    // folga para não ficar trocando quando a barra de rolagem aparece e some no limite
    // ficha própria: vai até o fim da janela, para os botões do pé ficarem à vista (offsetTop: sem o deslocamento da animação de entrada)
    if (propria) { let y = 0; for (let e = area; e; e = e.offsetParent) y += e.offsetTop; area.style.setProperty('--imt-topo', y + 'px') }
    const w = area.clientWidth, lim = (n, atual) => w >= (atual ? n - 20 : n)
    const l = lim(LARGA, T.largura === 'larga') ? 'larga' : !cfg.fichaLarga && lim(MEDIA, T.largura === 'media') ? 'media' : 'estreita'
    if (l === T.largura) return
    T.largura = l
    if (l !== 'larga') T.inteira = false   // sem coluna ao lado, já é a gaveta
    classes()
    porFicha()
    pintarAcoes()
  }

  function classes() {
    const imt = el()
    if (!imt) return
    const col = cfg.fichaLarga ? 'estreita' + (T.largura === 'larga' ? ' dupla' : '') : T.largura
    imt.className = `imt ${col}${T.prefs.semFiltros && !cfg.fichaLarga ? ' sem-filtros' : ''}${T.prefs.semDetalhe && !cfg.fichaLarga ? ' sem-detalhe' : ''}${T.filtrosAbertos ? ' filtros-abertos' : ''}${semItens() ? ' vazia' : ''}${propria ? ' propria' : ''}`
    imt.querySelector('[data-imt="filtros-abrir"]').setAttribute('aria-expanded', String(T.filtrosAbertos))
  }

  // ── Lugar do detalhe ──
  function semItens() { return !!cfg.vaziaInteira && !cfg.lista().length }
  function fixa() { return !!ficha.closest('.imt-vaga') }
  function semDetalhe() { return !cfg.fichaLarga && T.prefs.semDetalhe }
  function virarGaveta(aberta) {
    ficha.className = `mesa-ov mesa-gaveta imt-gaveta imt-det${cfg.fichaLarga ? ' imt-gaveta-larga' : ''}${propria ? ' propria' : ''}${T.inteira ? ' inteira' : ''}${aberta ? ' aberta' : ''}`
    ficha.hidden = !aberta
    T.gaveta = aberta
  }
  function porFicha(tirar) {
    const vaga = el('vaga')
    if (vaga && !tirar && T.largura === 'larga' && !T.inteira && !semItens()) {
      if (fixa()) return
      ficha.className = `imt-col imt-det${propria ? ' propria' : ''}`
      ficha.hidden = false
      T.gaveta = false
      vaga.appendChild(ficha)
      if (T.det && ficha.querySelector('.imt-det-cab')) recabecar()
      else escolherPrimeira()
    } else if (fixa()) {
      document.body.appendChild(ficha)
      virarGaveta(!!T.form || T.inteira || (!!propria && propria.ocupada()))
      recabecar()
    }
  }
  // Na coluna o detalhe nunca fica vazio havendo item: abre o primeiro da lista (o mais urgente).
  function escolherPrimeira() {
    if (!fixa() || semDetalhe() || T.form || pedindo || (propria && T.detId)) return   // ficha própria só sai de um item quando acaba com ele
    const lista = cfg.lista()
    if (T.sel && lista.some(d => d.id === T.sel)) { if (T.detId !== T.sel) abrir(T.sel, { auto: true }); return }
    const primeira = T.grupos.flatMap(g => g.itens).find(d => d.id !== saiu)
    if (primeira) { abrir(primeira.id, { auto: true }); return }
    T.sel = T.det = T.detId = null
    ficha.innerHTML = `<div class="imt-cab imt-det-cab"><h3 class="imt-cab-tit">Detalhe</h3></div><p class="imt-vazio">${esc(lista.length ? tx.escolha : tx.detalheVazio)}</p>`
  }

  function pintarAcoes() {
    const h = cfg.topoAcoes || (() => ''), estreita = T.largura === 'estreita', dentro = el('nova')
    const alto = !estreita || semItens()   // sem itens, a lista não tem cabeçalho
    for (const [onde, html] of [[acoes, el() && alto ? h(false) : ''], [dentro, alto ? '' : h(true)]]) if (onde && onde._html !== html) { onde.innerHTML = html; onde._html = html }
  }

  // Só estes filtros, no lugar dos que estavam: a tela usa para abrir a lista já recortada
  function filtrar(f) { Object.assign(T.filtro, vazio(), f); el('busca').value = T.filtro.busca; pintar() }

  // Refaz um pedaço sem perder o foco do teclado: o botão com o mesmo data-k volta a ser o focado.
  function trocar(onde, html) {
    const a = document.activeElement, k = a && onde.contains(a) && a.dataset.k
    onde.innerHTML = html
    if (k) { const n = onde.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }) }
  }

  function temFiltro() { return !!T.filtro.busca || Object.keys(vazio()).some(k => T.filtro[k]) }

  function pintar() {
    if (!el()) return
    const lista = cfg.lista(), f = { ...T.filtro, eu: cfg.eu() }, fac = imtFacetas(def, lista, f)
    T.grupos = imtAgrupar(def, imtFiltrar(def, lista, f), T.prefs.agrupar, fixadas())
    const limpar = k => temFiltro() ? `<button type="button" class="btn btn-sm btn-secondary imt-limpar" data-imt="limpar" data-k="${k}">Limpar filtros</button>` : ''

    const opcao = (campo, o) => {
      const on = T.filtro[campo] === o.id
      return `<button type="button" class="imt-op${on ? ' on' : ''}${o.urgente && o.n ? ' urgente' : ''}" aria-pressed="${on}" data-imt-op="${campo}" data-v="${esc(o.id)}" data-k="${campo}-${esc(o.id)}"><span>${esc(o.rotulo)}</span><span class="imt-n">${o.n}</span></button>`
    }
    const suspensa = (k, c) => `<div class="imt-fac imt-fac-sel"><label class="imt-fac-tit" for="${id}-sel-${k}">${esc(c.titulo)}</label><select class="form-control" id="${id}-sel-${k}" data-imt-sel="${k}" data-k="sel-${k}"><option value="">${esc(c.todos)}</option>${fac.campos[k].map(o => `<option value="${esc(o.id)}"${T.filtro[k] === o.id ? ' selected' : ''}>${esc(o.rotulo)} (${o.n})</option>`).join('')}</select></div>`
    const blocos = Object.entries(def.campos).filter(([, c]) => !c.soAgrupar).map(([k, c]) => c.todos ? suspensa(k, c) : fac.campos[k].length ? `<section class="imt-fac"><h3 class="imt-fac-tit">${esc(c.titulo)}</h3>${fac.campos[k].map(o => opcao(k, o)).join('')}</section>` : '').join('')
    const marcas = Object.entries(def.marcas || {}).map(([k, m]) => `<label class="imt-marca"><input type="checkbox" data-imt-marca="${k}" data-k="m-${k}"${T.filtro[k] ? ' checked' : ''}><span>${esc(m.rotulo)}</span><span class="imt-n">${fac.marcas[k]}</span></label>`).join('')
    const fim = marcas + limpar('limpar')
    trocar(el('filtros'), `<div class="imt-cab"><h2 class="imt-cab-tit">Filtros</h2><button type="button" class="imt-min" data-imt="filtros-min" data-k="min">Minimizar</button></div>
      ${blocos}${fim ? `<section class="imt-fac">${fim}</section>` : ''}${cfg.pe ? cfg.pe() : ''}`)

    const ops = fac.campos[principal], total = ops.reduce((s, o) => s + o.n, 0)
    trocar(el('atalhos'), [{ id: '', curto: tx.todos || 'Todas', n: total }, ...ops].map(o => `<button type="button" class="imt-atalho${T.filtro[principal] === o.id ? ' on' : ''}" aria-pressed="${T.filtro[principal] === o.id}" data-imt-op="${principal}" data-v="${esc(o.id)}" data-k="at-${esc(o.id)}">${esc(o.curto || o.rotulo)} ${o.n}</button>`).join(''))
    trocar(el('agrupar'), `<span class="imt-agrupar-rot">Agrupar por</span>${Object.entries(cfg.agrupar).map(([k, r]) =>
      `<button type="button" class="imt-cab-b${T.prefs.agrupar === k ? ' on' : ''}" aria-pressed="${T.prefs.agrupar === k}" data-imt-agrupar="${k}" data-k="ag-${k}">${esc(r)}</button>`).join('')}`)

    const antigas = def.antiga ? lista.filter(d => def.antiga(d)).length : 0
    trocar(el('grupos'), (T.grupos.length ? T.grupos.map(grupoHTML).join('')
      : `<div class="imt-vazio">${lista.length ? `<p>${esc(tx.semFiltro)}</p>` : `<p>${tx.vazia()}</p>`}${limpar('limpar2')}</div>`)
      + (antigas ? `<div class="imt-pe"><button type="button" class="btn btn-sm btn-secondary" data-imt="todas" data-k="todas">${esc(tx.antigas(antigas, T.filtro.todas))}</button></div>` : ''))
    // filtros atrás do botão: quantos estão ligados e quanto sobrou
    const ligados = Object.keys(vazio()).filter(k => k !== 'busca' && T.filtro[k]).length, sobra = T.grupos.reduce((s, g) => s + g.itens.length, 0)
    el().querySelector('[data-imt="filtros-abrir"]').textContent = ligados ? `Filtros (${ligados})` : 'Filtros'
    trocar(el('recorte'), temFiltro() && sobra ? `<span>${sobra} de ${lista.length - (T.filtro.todas ? 0 : antigas)}</span>${limpar('limpar3')}` : '')
    classes()
    porFicha()
    pintarAcoes()
    marcarSelecionada()
    escolherPrimeira()
    if (cfg.aoFiltrar) cfg.aoFiltrar(T.filtro)
  }

  function grupoHTML(g) {
    const fechado = T.fechados.has(g.id)
    return `<section class="imt-grupo${fechado ? ' fechado' : ''}${g.urgente ? ' urgente' : ''}" data-grupo="${esc(g.id)}">
      <h3 class="imt-grupo-h"><button type="button" aria-expanded="${!fechado}" data-imt-grupo="${esc(g.id)}" data-k="g-${esc(g.id)}">${bico('chevron-down')}<span>${esc(g.rotulo)}</span><span class="imt-n">${g.itens.length}</span>${g.dica ? `<span class="imt-dica">${esc(g.dica)}</span>` : ''}</button></h3>
      ${fechado ? '' : g.itens.map(linhaHTML).join('')}
    </section>`
  }
  function linhaHTML(d) {
    const l = cfg.linha(d), k = esc(d.id), on = fixadas().includes(d.id)
    return `<div class="imt-linha" data-id="${k}">
      <button type="button" class="imt-fixar" data-imt-fixar="${k}" data-k="f-${k}" aria-pressed="${on}" aria-label="${on ? 'Tirar do topo' : 'Fixar no topo'}: ${esc(l.nome || l.titulo)}" title="${on ? 'Tirar do topo' : 'Fixar no topo (neste aparelho)'}">${bico('bookmark')}</button>
      <button type="button" class="imt-abre" data-imt-abrir="${k}" data-k="a-${k}">
        <span class="imt-txt"><span class="imt-tit">${esc(l.titulo)}</span><span class="imt-meta">${l.meta || ''}</span></span>
        <span class="imt-sit"><span class="imt-${l.nivel || 'neutro'}">${esc(l.sit)}</span>${l.extra ? `<span class="imt-meta">${l.extra}</span>` : ''}</span>
      </button>
    </div>`
  }
  function marcarSelecionada(mostrar) {
    if (!el()) return
    el('grupos').querySelectorAll('.imt-linha').forEach(l => {
      const on = l.dataset.id === T.sel && (T.gaveta || (fixa() && !semDetalhe())), b = l.querySelector('.imt-abre')
      l.classList.toggle('sel', on)
      if (on) { b.setAttribute('aria-current', 'true'); if (mostrar) l.scrollIntoView({ block: 'nearest' }) } else b.removeAttribute('aria-current')
    })
  }

  async function clique(ev) {
    if (ev._imt) return   // o detalhe na coluna está dentro da área: o clique passa por dois ouvintes
    ev._imt = true
    const t = ev.target.closest('[data-imt],[data-imt-op],[data-imt-agrupar],[data-imt-grupo],[data-imt-fixar],[data-imt-acao],[data-imt-abrir],[data-imt-copiar]')
    if (!t) { if (cfg.clique) cfg.clique(ev); return }
    const ds = t.dataset
    if (ds.imtAcao !== undefined) { if (T.det && await podeDescartar(true)) cfg.acao(ds.imtAcao, T.det, t); return }
    if (ds.imtOp !== undefined) { T.filtro[ds.imtOp] = T.filtro[ds.imtOp] === ds.v ? '' : ds.v; pintar(); return }
    if (ds.imtAgrupar !== undefined) { T.prefs.agrupar = ds.imtAgrupar; T.fechados.clear(); gravar(); pintar(); return }
    if (ds.imtGrupo !== undefined) { if (!T.fechados.delete(ds.imtGrupo)) T.fechados.add(ds.imtGrupo); pintar(); return }
    if (ds.imtFixar !== undefined) {
      const f = fixadas()
      T.prefs.fixadas[cfg.eu()] = f.includes(ds.imtFixar) ? f.filter(x => x !== ds.imtFixar) : [...f, ds.imtFixar]
      gravar(); pintar()
      return
    }
    if (ds.imtCopiar !== undefined) { imtCopiar(ds.imtCopiar, t); return }
    if (ds.imtAbrir) { abrir(ds.imtAbrir); return }
    const a = ds.imt
    if (a === 'todas') { T.filtro.todas = !T.filtro.todas; pintar() }
    else if (a === 'limpar') filtrar({})
    else if (a === 'filtros-abrir') {
      T.filtrosAbertos = !T.filtrosAbertos; classes()
      if (T.filtrosAbertos) el('filtros').scrollIntoView({ block: 'start' })
    } else if (a === 'filtros-min') {
      const botao = filtrosNoBotao()
      if (botao) T.filtrosAbertos = false
      else { T.prefs.semFiltros = !T.prefs.semFiltros; gravar() }
      classes()
      el().querySelector(botao ? '[data-imt="filtros-abrir"]' : T.prefs.semFiltros ? '.imt-aba-filtros' : '.imt-filtros .imt-min').focus()
    } else if (a === 'detalhe-min') {
      T.prefs.semDetalhe = !T.prefs.semDetalhe; gravar(); classes(); marcarSelecionada(); escolherPrimeira()
      const alvo = T.prefs.semDetalhe ? el().querySelector('.imt-aba-detalhe') : ficha.querySelector('.imt-min')
      if (alvo) alvo.focus()
    } else if (a === 'fechar') sair()
    else if (a === 'ampliar') ampliar(!T.inteira)
    else if (a === 'cancelar-form') cancelarForm()
  }

  // ── Detalhe ──
  // auto = a tela escolheu sozinha (primeira da lista): não mexe no endereço nem no foco.
  // manter = o mesmo item lido de novo depois de uma ação: sem esqueleto e na mesma altura.
  async function abrir(item, { auto = false, manter = false } = {}) {
    if (propria) {
      pedindo = true
      try { await propria.abrir(item, { auto }) } finally { pedindo = false }
      return
    }
    if (!(await podeDescartar())) return
    const minha = ++vez, topo = manter && T.sel === item ? (ficha.querySelector('.imt-det-corpo') || {}).scrollTop : null
    pedindo = true
    selecionar(item, auto)
    if (topo === null) {
      T.det = T.detId = null
      ficha.innerHTML = `${cabecaHTML('Carregando…')}<div class="imt-det-corpo">${skeletonBlocoHTML(8)}</div>`
    }
    const { data, error } = await cfg.buscar(item, { auto })
    if (minha !== vez) return   // a pessoa já abriu outra
    pedindo = false
    if (error || !data) {
      T.det = T.detId = null
      ficha.innerHTML = `${cabecaHTML('Detalhe')}<div class="imt-det-corpo"><p class="imt-vazio">${esc(error ? (cfg.msg ? cfg.msg(error) : error.message) : tx.naoAchou)}</p></div>`
      return
    }
    T.det = data
    T.detId = item
    fichaDesenhar()
    if (topo) ficha.querySelector('.imt-det-corpo').scrollTop = topo
    if (T.gaveta && topo === null) focarFechar()
    if (!auto && cfg.aoAbrir) cfg.aoAbrir(item)
  }
  function focarFechar() { const f = ficha.querySelector('.imt-fechar'); if (f) f.focus() }
  // Marca a linha e deixa o detalhe à vista: na coluna ou abrindo a gaveta.
  function selecionar(item, auto) {
    T.sel = item
    if (fixa()) {
      if (semDetalhe() && !auto) { T.prefs.semDetalhe = false; gravar(); classes() }
    } else if (!T.gaveta) {
      origem = document.activeElement
      virarGaveta(false)
      ficha.hidden = false
      T.gaveta = true
      requestAnimationFrame(() => { if (T.gaveta) ficha.classList.add('aberta') })
    }
    marcarSelecionada(!auto)
  }

  // ── Ficha própria da tela ──
  function receber(item, { auto = false } = {}) {
    T.detId = item
    T.det = { id: item }
    const abriu = !fixa() && !T.gaveta
    selecionar(item, auto)
    if (propria.el.closest('.imt-det') !== ficha) {
      ficha.innerHTML = `${cabecaHTML(propria.titulo())}<div class="imt-det-corpo"></div>`
      ficha.lastElementChild.appendChild(propria.el)
    }
    if (abriu) focarFechar()
    if (!auto && cfg.aoAbrir) cfg.aoAbrir(item)
  }
  // Na coluna, passa para o item seguinte da lista; na gaveta, fecha.
  function terminou(item) {
    const ordem = T.grupos.flatMap(g => g.itens.map(d => d.id)), i = ordem.indexOf(item), foco = document.activeElement, solto = !foco || foco === document.body || ficha.contains(foco) || !foco.getClientRects().length   // o botão de salvar e a janela da senha somem
    T.det = T.detId = null
    T.sel = ordem[i + 1] || ordem[i - 1] || null
    saiu = item
    if (T.inteira) ampliar(false)
    if (T.gaveta) { T.sel = item; fechar(); return }
    if (cfg.aoFechar) cfg.aoFechar()
    escolherPrimeira()
    const linha = solto && T.sel && el('grupos').querySelector(`[data-imt-abrir="${CSS.escape(T.sel)}"]`)
    if (linha) linha.focus({ preventScroll: true })
  }
  // A ficha por cima da página toda, sem perder nada do que está nela.
  function ampliar(sim) {
    T.inteira = sim
    if (!sim) virarGaveta(false)
    porFicha()
    recabecar()
    const b = ficha.querySelector('[data-imt="ampliar"]')
    if (b) b.focus({ preventScroll: true })
  }
  async function sair() {
    if (T.inteira) ampliar(false)
    else if (propria) propria.fechar()
    else if (await podeDescartar()) fechar()
  }
  function fichaDesenhar() {
    const p = passoHTML()
    ficha.innerHTML = `${cabecaHTML(cfg.cabeca(T.det))}<div class="imt-det-corpo">${cfg.topo(T.det)}<section class="imt-passo" id="${id}-passo"${p ? '' : ' hidden'}>${p}</section>${cfg.corpo(T.det)}</div>`
    if (cfg.aoDesenhar) cfg.aoDesenhar(ficha)
  }
  function fechar(semFoco) {
    if (!T.gaveta) return
    ficha.classList.remove('aberta')
    T.gaveta = false
    setTimeout(() => { if (!T.gaveta && !fixa()) ficha.hidden = true }, 220)
    marcarSelecionada()
    if (semFoco) return
    if (cfg.aoFechar) cfg.aoFechar()
    const volta = origem && origem.isConnected ? origem : el('grupos') && el('grupos').querySelector(`[data-imt-abrir="${CSS.escape(T.sel || '')}"]`)
    if (volta) volta.focus()
  }
  function cabecaHTML(titulo) {
    const amplia = !!propria && T.largura === 'larga' && !semItens()
    return `<div class="imt-cab imt-det-cab"><h3 class="imt-cab-tit imt-prot">${esc(titulo)}</h3>${amplia
      ? `<button type="button" class="imt-min" data-imt="ampliar" aria-pressed="${T.inteira}">${T.inteira ? 'Voltar à lista' : 'Tela cheia'}</button>` : fixa()
      ? (cfg.fichaLarga ? '' : '<button type="button" class="imt-min" data-imt="detalhe-min">Minimizar</button>')
      : `<button type="button" class="imt-cab-b imt-fechar" data-imt="fechar" data-fechar aria-label="Fechar">${bico('x')}</button>`}</div>`
  }
  function recabecar() { const c = ficha.querySelector('.imt-det-cab'); if (c && (propria || T.det)) c.outerHTML = cabecaHTML(propria ? propria.titulo() : cfg.cabeca(T.det)) }
  function titulo() { const t = ficha.querySelector('.imt-cab-tit'); if (t) t.textContent = propria.titulo() }

  // Próximo passo: uma frase e UM botão principal (amarelo).
  function passoHTML() {
    const p = cfg.passo(T.det)
    return p ? `<h4 class="imt-so-leitor">Próximo passo</h4><p>${esc(p.texto)}</p>${p.html || ''}${p.acao ? `<button type="button" class="btn imt-btn-ouro" data-imt-acao="${esc(p.acao)}">${esc(p.rotulo)}</button>` : ''}` : ''
  }

  // ── Formulário dentro do detalhe ──
  // Toma o lugar do próximo passo e devolve a mesma interface da janela ({ el, ok, fechar }).
  function formulario(titulo, corpo, rotuloOk, perigo) {
    const onde = el('passo')
    onde.hidden = false
    onde.classList.add('com-form')
    onde.innerHTML = `<form class="imt-form" aria-label="${esc(titulo)}" novalidate><h4 class="imt-form-tit">${esc(titulo)}</h4>${corpo}
      <div class="imt-form-pe">${rotuloOk ? `<button type="submit" class="btn ${perigo ? 'btn-danger' : 'imt-btn-ouro'}" data-ok>${esc(rotuloOk)}</button>` : ''}<button type="button" class="btn btn-secondary" data-imt="cancelar-form">${rotuloOk ? 'Cancelar' : 'Fechar'}</button></div></form>`
    const form = onde.firstElementChild
    const j = { el: form, ok: form.querySelector('[data-ok]'), fechar: fecharForm, aoFechar: null }   // aoFechar: salvo ou cancelado (ex.: tirar do mapa o desenho)
    T.form = { el: form, sujo: false, j }
    form.addEventListener('submit', ev => ev.preventDefault())
    form.addEventListener('input', () => { if (T.form) T.form.sujo = true })
    const campo = form.querySelector('input:not([type=hidden]):not([type=radio]), select, textarea') || form.querySelector('input, a, button')
    if (campo) campo.focus({ preventScroll: true })
    form.scrollIntoView({ block: 'nearest' })
    return j
  }
  function fecharForm() {
    const f = T.form
    T.form = null
    if (f && f.j.aoFechar) f.j.aoFechar()
    const onde = el('passo')
    if (!onde || !T.det) return
    onde.classList.remove('com-form')
    onde.innerHTML = passoHTML()
    onde.hidden = !onde.innerHTML
  }
  // Trocar de item, fechar ou cancelar com algo digitado pergunta antes. fica = a pessoa continua no mesmo item: só o formulário se perde.
  async function podeDescartar(fica) {
    if (propria) return propria.podeSair()
    if (((T.form && T.form.sujo) || (!fica && cfg.sujo && cfg.sujo())) && !(await sigucConfirmar(IMT_DESCARTAR))) return false
    if (T.form) fecharForm()
    return true
  }
  async function cancelarForm() {
    if (!(await podeDescartar(true))) return
    const b = (el('passo') && el('passo').querySelector('button')) || ficha.querySelector('.imt-det-cab button')
    if (b) b.focus({ preventScroll: true })
  }

  // Aba da página: some com os botões do topo e com a gaveta aberta.
  function mostrar(v) { if (acoes) acoes.hidden = !v; if (!v) fechar(true); else medir() }

  return Object.assign(T, { desenhar, pintar, filtrar, erro, abrir, fechar, formulario, podeDescartar, mostrar, receber, terminou, titulo })
}

// ── Janela ──────────────────────────────────────────────────────────
// Só para cadastro novo e listas de apoio; ação sobre um item é formulário dentro do detalhe.
// soConsulta: a janela só pesquisa; não há o que perder ao fechar.
function imtJanela(titulo, corpo, rotuloOk, largura, { soConsulta } = {}) {
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto imt-ov'   // imt-ov: acima da gaveta do detalhe (z 250)
  ov.innerHTML = `<div class="modal imt-janela" style="max-width:${largura || 560}px" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="modal-header"><div class="modal-title">${esc(titulo)}</div><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">${corpo}</div>
    <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button><button type="button" class="btn btn-primary" data-ok>${esc(rotuloOk)}</button></div></div>`
  document.body.appendChild(ov)
  const fechar = () => ov.remove()
  // Fechar com algo digitado pergunta antes, como no formulário do detalhe (o Esc também passa por aqui: js/janelas.js clica no X)
  let sujo = false
  ov.addEventListener('input', () => { sujo = !soConsulta })
  ov.addEventListener('click', async ev => {
    if (ev.target !== ov && !ev.target.closest('[data-fechar]')) return
    if (!sujo || await sigucConfirmar(IMT_DESCARTAR)) fechar()
  })
  setTimeout(() => { const i = ov.querySelector('.modal-body input, .modal-body select, .modal-body textarea'); if (i) i.focus() }, 30)
  return { el: ov, fechar, ok: ov.querySelector('[data-ok]'), salvo: () => { sujo = false } }   // salvo(): gravou e continua aberta
}

async function imtCopiar(texto, btn) {
  try {
    await navigator.clipboard.writeText(texto)
    const antes = btn.innerHTML
    btn.innerHTML = `${bico('check')} Copiado`
    setTimeout(() => { btn.innerHTML = antes }, 1500)
  } catch (_) { toast('Não foi possível copiar. Selecione o número e copie à mão.', 'warning') }
}

// ── Apoio às telas em colunas ───────────────────────────────────────
// Dia e hora DO COMPUTADOR: toISOString() dá o dia seguinte depois das 19h no Acre.
const _imt2 = n => String(n).padStart(2, '0')
const imtDia = (d = new Date()) => `${d.getFullYear()}-${_imt2(d.getMonth() + 1)}-${_imt2(d.getDate())}`
const imtDiaHora = d => `${imtDia(d)}T${_imt2(d.getHours())}:${_imt2(d.getMinutes())}`
const imtDataHora = iso => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
const imtQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const imtNum = v => String(v ?? '').trim() === '' ? null : parseFloat(v)
const imtRot = (id, rotulo, opc) => `<label class="imt-rot" for="${id}">${rotulo}${opc ? ' <span class="imt-opc">(opcional)</span>' : ''}</label>`

// Consulta sem o corte de 1.000 linhas da API. `q` = () => a consulta, sempre com a mesma ordem.
async function imtTudo(q) {
  const tudo = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await q().range(de, de + 999)
    if (error) return { data: null, error }
    tudo.push(...(data || []))
    if (!data || data.length < 1000) return { data: tudo, error: null }
  }
}

// Abas, com a aba e o item no endereço (?ver= e ?item=)
const imtLerEndereco = () => Object.fromEntries(new URLSearchParams(location.search))
function imtEndereco(muda) {
  const p = new URLSearchParams(location.search)
  for (const [k, v] of Object.entries(muda)) if (v) p.set(k, v); else p.delete(k)
  const s = p.toString()
  try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash) } catch (_) { /* sem histórico */ }
}
// abas: [{ id, rotulo, icone }] — cada uma mostra #<pref>-<id>; o número fica em #<pref>-n-<id>
const imtAbasHTML = (pref, nome, abas) => `<div class="imt-alto"><div class="imt-modos" role="tablist" aria-label="${esc(nome)}">${abas.map(a =>
  `<button type="button" role="tab" class="imt-modo" data-modo="${a.id}" aria-controls="${pref}-${a.id}" aria-selected="false">${bico(a.icone)} ${esc(a.rotulo)}<span class="imt-modo-n" id="${pref}-n-${a.id}" hidden></span></button>`).join('')}</div>
  <p class="imt-sub" id="${pref}-frase"></p><div id="${pref}-acoes"></div></div>
  ${abas.map(a => `<div id="${pref}-${a.id}" role="tabpanel" aria-label="${esc(a.rotulo)}" hidden></div>`).join('')}`
// aoMudar(id) pode devolver false para não trocar (algo digitado e não salvo).
function imtAbas(raiz, aoMudar) {
  const botoes = [...raiz.querySelectorAll('.imt-modo')]
  const A = { atual: '' }
  A.ir = async id => {
    if (!botoes.some(b => b.dataset.modo === id)) id = botoes[0].dataset.modo
    if (A.atual && A.atual !== id && await aoMudar(id, true) === false) return false
    A.atual = id
    botoes.forEach(b => {
      const on = b.dataset.modo === id
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); document.getElementById(b.getAttribute('aria-controls')).hidden = !on
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    imtEndereco({ ver: id === botoes[0].dataset.modo ? '' : id })
    aoMudar(id)
    return true
  }
  raiz.querySelector('.imt-modos').addEventListener('click', ev => { const b = ev.target.closest('[data-modo]'); if (b) A.ir(b.dataset.modo) })
  return A
}
function imtContar(id, n, titulo) {
  const e = document.getElementById(id)
  if (e) { e.hidden = !n; e.textContent = n; e.title = titulo || '' }
}

// Chama o banco e avisa. Erro mostra a frase do banco e deixa o formulário como está. Devolve true quando gravou.
async function imtGravar(botao, chamada, certo) {
  const volta = btnEspera(botao)
  let error, desistiu
  try { ({ error, desistiu } = await chamada()) } catch (e) { error = e } finally { volta() }
  if (desistiu) return false   // a pessoa fechou a confirmação
  if (error) { toast('Não foi salvo: ' + String(error.message || error).replace(/^patrimonio:\s*/, ''), 'error'); return false }
  toast(certo, 'success')
  return true
}
// UPDATE recusado pelas regras de acesso volta sem erro e sem linha: conferir sempre o que voltou.
async function imtMudar(tabela, id, dados) {
  const { data, error } = await db.from(tabela).update(dados).eq('id', id).select('id')
  return { error: error || (data && data.length ? null : { message: 'você não pode mudar este registro.' }) }
}
// Qual abrir depois de resolver este: o seguinte do mesmo grupo. Na gaveta (celular) fica no mesmo, para a pessoa ver o resultado.
function imtSeguinte(T, id) {
  if (T.gaveta) return id
  const g = T.grupos.find(x => x.id !== 'fixadas' && x.itens.some(d => d.id === id))
  if (!g) return id
  const i = g.itens.findIndex(d => d.id === id)
  return (g.itens[i + 1] || g.itens[i - 1] || { id }).id
}

// Fotos grandes, para conferir sem sair da ficha; o clique abre o visor. lista = [[legenda, endereço]].
// O endereço é de bucket privado: quem desenha chama imtAssinar(elemento) depois. Sem js/fotos-privadas.js, a tela abre sem as fotos.
const _imtFoto = url => typeof fotoAttr === 'function' ? fotoAttr(url) : ''
function imtAssinar(onde) { if (typeof assinarFotos === 'function') assinarFotos(onde) }
function imtFotos(lista) {
  const l = lista.filter(([, url]) => url)
  return l.length ? `<div class="imt-fotos">${l.map(([nome, url]) => `<figure><a ${_imtFoto(url)} target="_blank" rel="noopener" aria-label="Ver em tamanho grande: ${esc(nome)}"><img ${_imtFoto(url)} alt="${esc(nome)}"></a><figcaption>${esc(nome)}</figcaption></figure>`).join('')}</div>` : ''
}
// O visor usa as próprias miniaturas da ficha (já com endereço assinado): setas passam de uma para outra.
if (typeof document !== 'undefined') document.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('.imt-fotos a')
  if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || !a.href) return
  ev.preventDefault()
  const fotos = [...a.closest('.imt-fotos').querySelectorAll('a')].filter(x => x.href)
  let i = fotos.indexOf(a)
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto imt-ov imt-visor'
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Foto">
    <div class="modal-header"><div class="modal-title"></div><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <img alt=""><div class="imt-visor-pe"${fotos.length > 1 ? '' : ' hidden'}><button type="button" class="btn btn-secondary" data-passo="-1">${bico('chevron-left')} Anterior</button><span role="status"></span><button type="button" class="btn btn-secondary" data-passo="1">Próxima ${bico('chevron-right')}</button></div></div>`
  const mostrar = () => {
    const nome = fotos[i].closest('figure').textContent.trim()
    ov.querySelector('.modal-title').textContent = nome
    Object.assign(ov.querySelector('img'), { src: fotos[i].href, alt: nome })
    ov.querySelector('.imt-visor-pe span').textContent = `${i + 1} de ${fotos.length}`
  }
  const passar = n => { i = (i + n + fotos.length) % fotos.length; mostrar() }
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-passo]')
    if (b) passar(+b.dataset.passo)
    else if (e.target === ov || e.target.closest('[data-fechar]')) { ov.remove(); a.focus({ preventScroll: true }) }
  })
  ov.addEventListener('keydown', e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n && fotos.length > 1) passar(n) })
  document.body.appendChild(ov)
  mostrar()
  ov.querySelector('.modal-close').focus()
})

// Pedaços do detalhe
const imtSec = (titulo, html) => html ? `<section class="imt-sec"><h4>${esc(titulo)}</h4>${html}</section>` : ''
const imtDl = linhas => { const l = linhas.filter(x => x && x[1]); return l.length ? `<dl class="imt-dl">${l.map(([r, v]) => `<div class="imt-dl-l"><dt>${esc(r)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '' }

if (typeof module !== 'undefined') module.exports = { imtNorm, imtFiltrar, imtFacetas, imtAgrupar }
