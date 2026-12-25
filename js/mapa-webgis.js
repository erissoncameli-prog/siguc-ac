// ── SIGUC-AC · Mapa das UCs — moldura WebGIS (etapa 1, docs/mapa-ucs/plano-webgis.md) ──
// Peça trazida do DIMA (js/mapa-moldura.js de lá, prefixo wg-) e adaptada. Aqui o nome é
// mapa-webgis.js porque o SIGUC já tem um js/mapa-moldura.js (moldura cartográfica dos
// relatórios, prefixo mold) — não confundir.
//
// O mapa ocupa a área inteira; por cima, recolhíveis:
//   • trilho à esquerda (.wg-trilho): Catálogo, Camadas ativas, Alertas, Projetos e
//     Ferramentas (Alertas e Projetos são atalhos para o tema no catálogo);
//   • gaveta (.wg-gaveta) com a vista escolhida. O Catálogo reaproveita os painéis de
//     cada tema (#mapa-layerbar: .mlb-tab + o #mlb-dropdown único): a lista de temas e,
//     ao abrir um, o painel dele com "Catálogo" para voltar;
//   • Camadas ativas = cartões lidos do catálogo único (js/mapa-catalogo.js): mostrar/
//     esconder, opacidade, legenda, enquadrar, configurar e ordem (arrastar ou subir/descer);
//   • busca única no alto (UC, TI, assentamento, município, código do CAR, coordenada em
//     graus ou UTM) — só nos dados da plataforma e no SICAR (que o mapa já usa);
//   • barra de status embaixo: coordenada do cursor (graus e UTM SIRGAS 2000), escala 1:N
//     que se pode digitar e a data/fonte da imagem.
// Preferências no aparelho: vista aberta (siguc_mapa_vista) e ordem das camadas (siguc_mapa_ordem).

const WG_VISTAS = {
  catalogo: 'Catálogo de camadas',
  ativas: 'Camadas ativas',
  analise: 'Analisar área',
  ferramentas: 'Ferramentas',
}
// Tema do catálogo (aba do #mapa-layerbar) que configura cada camada
const WG_TEMA = id => {
  if (!id) return null
  if (id.startsWith('veg:')) return 'veg'
  if (id.startsWith('mf:')) return 'meio'
  if (id.startsWith('zee:')) return 'zee'
  if (['uc', 'ti', 'pa'].includes(id)) return 'areas'
  return ({ municipios: 'mun', acre: 'acre', alertas: 'alertas', focos: 'alertas', asv: 'asv', brigadas: 'brigadas',
    'area-evitada': 'brigadas', projetos: 'projetos', car: 'car', hidro: 'hidro' })[id] || null
}
// Camadas configuradas nos blocos "Mais camadas" do catálogo (ocorrências, zonas, enviadas)
const WG_BLOCO = id => id === 'ocorrencias' ? 'bloco-oc' : id === 'zonas' ? 'bloco-zonas' : id && id.startsWith('cam:') ? 'bloco-camadas' : null

const _wg = { mapa: null, vista: null, vistos: new Set(), removidos: new Set(), ordem: [], manual: false,
  zOriginal: new Map(), arrastando: null, destaque: null, indice: null, indiceCarga: null, resultados: [], sel: -1 }

const _wgCelular = () => window.matchMedia('(max-width: 768px)').matches
const _wgLer = (k, padrao) => { try { const v = localStorage.getItem(k); return v == null ? padrao : v } catch (e) { return padrao } }
const _wgGravar = (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }
// NFKD (não NFD): o arquivo das UCs traz a ligadura "ﬂ" em "Aﬂuente", que só a forma compatível desfaz
const _wgNorm = s => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
const _wgNum = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _wgEsc = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const wgIc = n => (typeof bico === 'function' ? bico(n) : '')
const _wgTemaAberto = () => (typeof _layerBarAtiva !== 'undefined' ? _layerBarAtiva : null) || null

// ── Montagem ────────────────────────────────────────────────────────────
function wgMontar(mapa) {
  _wg.mapa = mapa
  try { _wg.ordem = JSON.parse(_wgLer('siguc_mapa_ordem', '[]')) || [] } catch (e) { _wg.ordem = [] }
  _wg.manual = _wg.ordem.length > 0

  document.querySelectorAll('.wg-trilho [data-wg]').forEach(b => b.addEventListener('click', () => {
    const alvo = b.dataset.wg
    if (alvo.startsWith('tema:')) { const t = alvo.slice(5); if (_wg.vista === 'catalogo' && _wgTemaAberto() === t) wgAbrir(null); else wgAbrirTema(t) }
    // Catálogo com um tema aberto volta para a lista de temas (antes o clique não fazia nada)
    else if (alvo === 'catalogo' && _wgTemaAberto() && typeof toggleLayerBar === 'function') { toggleLayerBar(_wgTemaAberto()); wgAbrir('catalogo') }
    else wgAlternar(alvo)
  }))
  document.getElementById('wg-cat-filtro')?.addEventListener('input', e => _wgFiltrarCatalogo(e.target.value))

  document.addEventListener('mapa:catalogo', _wgAoMudarCatalogo)
  window.addEventListener('resize', _wgFolgaPopups)
  _wgStatusMontar(mapa)
  _wgBuscaMontar(mapa)
  _wgListaMontar()

  const salva = _wgLer('siguc_mapa_vista', 'catalogo')
  wgAbrir(_wgCelular() ? null : (salva && WG_VISTAS[salva] ? salva : null), true)
  _wgAoMudarCatalogo()
}

// ── Gaveta e vistas ─────────────────────────────────────────────────────
function wgAbrir(vista, inicial) {
  const cont = document.getElementById('wg'), gav = document.getElementById('wg-gaveta')
  if (!cont || !gav) return
  if (vista && !WG_VISTAS[vista]) vista = 'catalogo'
  _wg.vista = vista || null
  cont.classList.toggle('wg-aberta', !!vista)
  cont.dataset.vista = vista || ''
  gav.hidden = !vista
  gav.querySelectorAll('.wg-vista').forEach(s => { s.hidden = s.dataset.vista !== vista })
  const tit = document.getElementById('wg-gav-tit'); if (tit && vista) tit.textContent = WG_VISTAS[vista]
  document.querySelectorAll('.wg-trilho [data-wg]').forEach(b => {
    const v = b.dataset.wg
    const on = v.startsWith('tema:') ? (vista === 'catalogo' && _wgTemaAberto() === v.slice(5))
      : v === vista && !(vista === 'catalogo' && document.querySelector(`.wg-trilho [data-wg="tema:${_wgTemaAberto()}"]`))
    b.setAttribute('aria-pressed', String(!!on))
  })
  if (vista === 'ativas') wgRenderAtivas()
  if (!inicial) _wgGravar('siguc_mapa_vista', vista || '')
  _wgFolgaPopups()
  // os controles do Leaflet andam com a gaveta: o mapa não muda de tamanho, mas o que mede posição sim
  if (_wg.mapa) requestAnimationFrame(() => { try { _wg.mapa.invalidateSize({ pan: false }) } catch (e) {} })
}
// As janelas (popups) do Leaflet se afastam do trilho, da gaveta, da busca e da barra de status
// ao abrir (autoPan). Mudar no protótipo vale também para os popups já criados (opções herdadas).
function _wgFolgaPopups() {
  if (typeof L === 'undefined' || !L.Popup) return
  const m = _wg.mapa, cont = document.getElementById('wg'); if (!m || !cont) return
  const r = m.getContainer().getBoundingClientRect()
  const ocupa = sel => { const e = cont.querySelector(sel); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? b : null }
  const gav = ocupa('.wg-gaveta'), tri = ocupa('.wg-trilho'), topo = ocupa('.wg-busca'), st = ocupa('.wg-status')
  const botoes = ocupa('.leaflet-top.leaflet-left'), linha = ocupa('#tl-fab')   // zoom, medição… cobriam o começo do balão
  const celular = _wgCelular()
  const esq = celular ? 12 : Math.max(12, ((gav || tri) ? (gav || tri).right - r.left : 0) + 12, botoes ? botoes.right - r.left + 8 : 0)
  const cima = Math.max(12, (topo ? topo.bottom - r.top : 0) + 12, !celular && linha ? linha.bottom - r.top + 8 : 0)
  const baixo = celular ? Math.max(12, (gav ? r.bottom - gav.top : 0) + (tri ? tri.height : 0) + 12) : Math.max(12, (st ? st.height : 0) + 12)
  L.Popup.prototype.options.autoPanPaddingTopLeft = L.point(esq, cima)
  L.Popup.prototype.options.autoPanPaddingBottomRight = L.point(12, baixo)
}

function wgAlternar(vista) { wgAbrir(_wg.vista === vista && !(vista === 'catalogo' && _wgTemaAberto()) ? null : vista) }
function wgFechar() { wgAbrir(null) }

// Abre um tema do catálogo (sem fechar se já estiver aberto)
function wgAbrirTema(id) {
  if (_wgTemaAberto() !== id && typeof toggleLayerBar === 'function') toggleLayerBar(id)
  wgAbrir('catalogo')
  document.querySelector('#wg-gaveta .wg-gav-corpo')?.scrollTo({ top: 0 })
}

// Chamado por toggleLayerBar: lista de temas ou painel do tema
function wgTemaMudou() {
  const bar = document.getElementById('mapa-layerbar'); if (!bar) return
  const aberto = _wgTemaAberto()
  bar.classList.toggle('mlb-com-painel', !!aberto)
  const cont = document.getElementById('wg'); if (cont) cont.dataset.tema = aberto || ''
  if (aberto && _wg.vista !== 'catalogo') wgAbrir('catalogo')
  else if (_wg.vista) wgAbrir(_wg.vista, true)
  document.querySelector('#wg-gaveta .wg-gav-corpo')?.scrollTo({ top: 0 })
}

function _wgFiltrarCatalogo(txt) {
  const q = _wgNorm(txt).trim()
  document.querySelectorAll('#mapa-layerbar .mlb-tab').forEach(b => { b.hidden = !!q && !_wgNorm(b.textContent + ' ' + (b.dataset.busca || '')).includes(q) })
  document.querySelectorAll('#mapa-layerbar .wg-cat-grupo').forEach(g => {
    let n = g.nextElementSibling, algum = false
    while (n && !n.classList.contains('wg-cat-grupo')) { if (n.classList.contains('mlb-tab') && !n.hidden) algum = true; n = n.nextElementSibling }
    g.hidden = !algum
  })
  const mais = document.getElementById('wg-mais')
  if (mais) mais.hidden = !!q && !_wgNorm(mais.textContent).includes(q)
}

// Vista Ferramentas: aciona as mesmas ferramentas que estão nos botões do mapa
function wgFerramenta(t) {
  if (['coord', 'dist', 'area'].includes(t) && typeof medAlternar === 'function') medAlternar(t)
  else if (t === 'gps' && typeof gpsAlternar === 'function') gpsAlternar(true)
  else if (t === 'comparar' && typeof cmpAbrir === 'function') cmpAbrir()
  else if (t === 'tempo' && typeof toggleTimeline === 'function') toggleTimeline()
  else if (t === 'imprimir' && typeof CART !== 'undefined') CART.imprimir('Mapa das Unidades de Conservação — Acre')
  else if (t === 'telacheia' && typeof toggleTelaCheia === 'function') toggleTelaCheia()
  else if (t === 'tabela' && typeof wdTabelaAbrir === 'function') wdTabelaAbrir()
  else if (t === 'link' && typeof wvCopiarLink === 'function') wvCopiarLink()
  else if (t === 'analise') { wgAbrir('analise'); return }
  else if (t === '3d' && typeof w3dAbrir === 'function') w3dAbrir()
  if (_wgCelular()) wgFechar()   // no celular o painel cobre o mapa: fecha para usar a ferramenta
}

// ── Camadas ativas ──────────────────────────────────────────────────────
// Lista = o que está ligado + o que foi ligado nesta visita e só escondido (olho fechado).
function _wgAtivas() {
  const todos = MapaCatalogo.lista().filter(d => d.tipo !== 'temporaria')
  todos.forEach(d => { if (MapaCatalogo.ligada(d.id)) { _wg.vistos.add(d.id); _wg.removidos.delete(d.id) } })
  const lista = todos.filter(d => _wg.vistos.has(d.id) && !_wg.removidos.has(d.id))
  // ordem: a da pessoa (se arrastou) ou a do desenho na tela (de cima para baixo)
  const pos = new Map(_wg.ordem.map((id, i) => [id, i]))
  const z = new Map(lista.map(d => [d.id, _wgZ(d)]))
  lista.sort((a, b) => {
    const pa = pos.has(a.id) ? pos.get(a.id) : -1, pb = pos.has(b.id) ? pos.get(b.id) : -1
    if (_wg.manual && (pa >= 0 || pb >= 0)) return (pa < 0 ? -1 : pa) - (pb < 0 ? -1 : pb)
    return z.get(b.id) - z.get(a.id)
  })
  return lista
}

// Altura de desenho de uma camada: z do painel do Leaflet (+ z do tile dentro do painel de imagens)
function _wgZ(d) {
  const m = _wg.mapa; let z = -1
  ;(MapaCatalogo.camadasLeaflet(d.id) || []).forEach(l => {
    const ehCluster = L.MarkerClusterGroup && l instanceof L.MarkerClusterGroup
    const p = (l.options && l.options.pane) || (l instanceof L.TileLayer ? 'tilePane' : l instanceof L.Marker || ehCluster ? 'markerPane' : 'overlayPane')
    const pz = Number(getComputedStyle(m.getPane(p) || m.getPane('overlayPane')).zIndex) || 400
    let tz = l instanceof L.TileLayer ? (Number(l.options.zIndex) || 1) / 1000 : 0
    if (!tz) {
      let ultimo = null
      const andar = x => { if (x.eachLayer) x.eachLayer(andar); else if (x._path) ultimo = x._path }
      andar(l)
      const pai = ultimo && ultimo.parentNode
      if (pai) tz = (Array.prototype.indexOf.call(pai.children, ultimo) + 1) / (pai.children.length + 1) / 2
    }
    z = Math.max(z, pz + tz)
  })
  if (z < 0) z = d.tipo === 'imagem' ? 200 : d.tipo === 'pontos' ? 600 : 400
  return z
}

function _wgListaMontar() {
  const ul = document.getElementById('wg-ativas'); if (!ul) return
  ul.addEventListener('click', e => {
    const b = e.target.closest('button[data-acao]'); if (!b) return
    const id = b.closest('[data-id]')?.dataset.id; if (!id) return
    const a = b.dataset.acao
    if (a === 'olho') MapaCatalogo.ligar(id, !MapaCatalogo.ligada(id)).then(wgRenderAtivas)
    else if (a === 'enquadrar') { if (!MapaCatalogo.enquadrar(id) && typeof toast === 'function') toast('Esta camada não tem desenho na tela para enquadrar.', 'info') }
    else if (a === 'configurar') _wgConfigurar(id)
    else if (a === 'tabela' && typeof wdTabelaAbrir === 'function') wdTabelaAbrir(id)
    else if (a === 'subir' || a === 'descer') _wgMover(id, a === 'subir' ? -1 : 1)
    else if (a === 'remover') { _wg.removidos.add(id); MapaCatalogo.ligar(id, false).then(wgRenderAtivas) }
  })
  ul.addEventListener('input', e => {
    const r = e.target.closest('input[data-acao="opacidade"]'); if (!r) return
    const id = r.closest('[data-id]').dataset.id
    MapaCatalogo.opacidade(id, Number(r.value) / 100)
    const v = r.parentElement.querySelector('output'); if (v) v.textContent = r.value + '%'
  })
  // arrastar a ordem só pela alça: o cartão inteiro arrastável roubava o arrasto da barra de opacidade
  ul.addEventListener('pointerdown', e => {
    const li = e.target.closest('.wg-cam'); if (!li) return
    li.draggable = !!e.target.closest('.wg-cam-alca')
  })
  ul.addEventListener('pointerup', e => { const li = e.target.closest('.wg-cam'); if (li && !_wg.arrastando) li.draggable = false })
  ul.addEventListener('dragstart', e => {
    if (!e.target.closest || !e.target.closest('.wg-cam') || e.target.closest('input')) { e.preventDefault(); return }
    const li = e.target.closest('.wg-cam'); if (!li) return
    _wg.arrastando = li.dataset.id; li.classList.add('arrastando')
    try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.dataset.id) } catch (_) {}
  })
  ul.addEventListener('dragover', e => {
    if (!_wg.arrastando) return
    e.preventDefault()
    const li = e.target.closest('.wg-cam'); if (!li || li.dataset.id === _wg.arrastando) return
    const r = li.getBoundingClientRect(), antes = e.clientY < r.top + r.height / 2
    const arr = ul.querySelector(`.wg-cam[data-id="${CSS.escape(_wg.arrastando)}"]`)
    if (arr) ul.insertBefore(arr, antes ? li : li.nextSibling)
  })
  ul.addEventListener('drop', e => { e.preventDefault() })
  ul.addEventListener('dragend', () => {
    ul.querySelectorAll('.wg-cam[draggable="true"]').forEach(li => { li.draggable = false })
    if (!_wg.arrastando) return
    _wg.arrastando = null
    _wgDefinirOrdem([...ul.querySelectorAll('.wg-cam')].map(li => li.dataset.id))
  })
}

function _wgConfigurar(id) {
  const t = WG_TEMA(id)
  if (t) { wgAbrirTema(t); return }
  const bloco = WG_BLOCO(id); if (!bloco) return
  if (_wgTemaAberto() && typeof toggleLayerBar === 'function') toggleLayerBar(_wgTemaAberto())
  wgAbrir('catalogo')
  const corpo = document.getElementById(bloco)
  if (corpo && corpo.style.display === 'none') corpo.style.display = ''
  corpo?.closest('.filtro-bloco')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

function _wgMover(id, passo) {
  const ids = _wgAtivas().map(d => d.id), i = ids.indexOf(id), j = i + passo
  if (i < 0 || j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  _wgDefinirOrdem(ids)
  requestAnimationFrame(() => document.querySelector(`#wg-ativas .wg-cam[data-id="${CSS.escape(id)}"] button[data-acao="${passo < 0 ? 'subir' : 'descer'}"]`)?.focus())
}

function _wgDefinirOrdem(ids) {
  // guarda a ordem dos visíveis na frente; as outras conhecidas ficam atrás, na ordem que tinham
  _wg.ordem = [...ids, ..._wg.ordem.filter(x => !ids.includes(x))]
  _wg.manual = true
  _wgGravar('siguc_mapa_ordem', JSON.stringify(_wg.ordem))
  wgAplicarOrdem()
  wgRenderAtivas()
}

function wgOrdemOriginal() {
  _wg.ordem = []; _wg.manual = false
  _wgGravar('siguc_mapa_ordem', '[]')
  _wg.zOriginal.forEach((z, pane) => { const p = _wg.mapa.getPane(pane); if (p) p.style.zIndex = z })
  _wg.zOriginal.clear()
  if (typeof VEG_LAYERS !== 'undefined') Object.values(VEG_LAYERS).forEach(c => { try { c.layer && c.layer.setZIndex(150) } catch (e) {} })
  wgRenderAtivas()
}

// Aplica a ordem escolhida: imagens entre si (z do tile); desenhos entre si (z do painel do
// Leaflet; os que dividem o painel comum vão um por cima do outro). Imagens ficam sempre
// por baixo dos desenhos e os pontos (marcadores) por cima.
function wgAplicarOrdem() {
  if (!_wg.manual || !_wg.mapa) return
  const m = _wg.mapa, lista = _wgAtivas().filter(d => MapaCatalogo.ligada(d.id)).reverse()   // de baixo para cima
  let zImg = 150, zVet = 401
  const usados = new Set()
  const zPane = (nome, z) => {
    const p = m.getPane(nome); if (!p) return
    if (!_wg.zOriginal.has(nome)) _wg.zOriginal.set(nome, p.style.zIndex || getComputedStyle(p).zIndex)
    p.style.zIndex = String(z)
  }
  lista.forEach(d => {
    const camadas = MapaCatalogo.camadasLeaflet(d.id)
    if (d.tipo === 'imagem') { camadas.forEach(l => { try { l.setZIndex && l.setZIndex(zImg) } catch (e) {} }); zImg++; return }
    const panes = new Set()
    const coletar = l => {
      if (l.eachLayer && !(L.MarkerClusterGroup && l instanceof L.MarkerClusterGroup)) l.eachLayer(coletar)
      else {
        const p = (l.options && l.options.pane) || (l instanceof L.Marker ? 'markerPane' : 'overlayPane')
        panes.add(p)
        if (p === 'overlayPane' && l.bringToFront) try { l.bringToFront() } catch (e) {}
      }
    }
    camadas.forEach(coletar)
    panes.forEach(p => {
      if (['markerPane', 'shadowPane', 'tooltipPane', 'popupPane', 'tilePane'].includes(p)) return
      if (p === 'overlayPane' && usados.has(p)) return
      usados.add(p); zPane(p, Math.min(599, zVet++))
    })
  })
}

function _wgLegendaHTML(itens, def) {
  if (!Array.isArray(itens) || !itens.length || typeof CART === 'undefined') return ''
  const max = 8, mostra = itens.slice(0, max)
  const sim = it => (typeof CART.simboloSVG === 'function' ? CART.simboloSVG(it) : '')
  return `<ul class="wg-cam-leg">${mostra.map(it => it.simbolo === 'degrade' && typeof CART.degradeHTML === 'function' ? `<li>${CART.degradeHTML(it)}</li>`
    : `<li>${sim(it)}<span>${_wgEsc(itens.length > 1 ? it.titulo?.replace(/: \d+ UCs?$/, '') || MapaCatalogo.rotuloCurto(it, def) : it.label)}</span></li>`).join('')}${itens.length > max ? `<li class="wg-mais">mais ${itens.length - max}</li>` : ''}</ul>`
}

function wgRenderAtivas() {
  const ul = document.getElementById('wg-ativas'); if (!ul) return
  // não refaz a lista no meio de um arrasto nem com a barra de opacidade na mão
  const ativo = document.activeElement
  if (_wg.arrastando || (ativo && ativo.matches && ativo.matches('#wg-ativas input[type=range]'))) return
  const lista = _wgAtivas()
  const vazio = document.getElementById('wg-ativas-vazio'); if (vazio) vazio.hidden = lista.length > 0
  const reset = document.getElementById('wg-ordem-original'); if (reset) reset.hidden = !_wg.manual
  ul.innerHTML = lista.map((d, i) => {
    const on = MapaCatalogo.ligada(d.id)
    const op = d.opacidade ? MapaCatalogo.opacidade(d.id) : null
    const leg = on ? _wgLegendaHTML(d.legenda && (() => { try { return d.legenda() } catch (e) { return [] } })(), d) : ''
    const conf = WG_TEMA(d.id) || WG_BLOCO(d.id)
    const nomeGrupo = MapaCatalogo.GRUPOS[d.grupo] || ''
    const n = _wgEsc(d.nome)
    return `<li class="wg-cam${on ? '' : ' oculta'}" data-id="${_wgEsc(d.id)}">
      <div class="wg-cam-cab">
        <span class="wg-cam-alca" title="Arraste para mudar a ordem">${wgIc('grip')}</span>
        <button type="button" class="wg-btn-ic" data-acao="olho" aria-pressed="${on}" title="${on ? 'Esconder' : 'Mostrar'} ${n}" aria-label="${on ? 'Esconder' : 'Mostrar'} ${n}">${wgIc(on ? 'eye' : 'eye-off')}</button>
        <div class="wg-cam-txt"><span class="wg-cam-nome">${n}</span><span class="wg-cam-fonte">${_wgEsc([nomeGrupo, d.fonte].filter(Boolean).join(' · '))}</span></div>
      </div>
      ${op != null ? `<label class="wg-cam-op"><span>Opacidade</span><input type="range" min="0" max="100" step="5" value="${Math.round(op * 100)}" data-acao="opacidade" aria-label="Opacidade de ${n}"><output>${Math.round(op * 100)}%</output></label>` : ''}
      ${leg}
      <div class="wg-cam-acoes">
        <button type="button" class="wg-btn-ic" data-acao="enquadrar" title="Enquadrar no mapa" aria-label="Enquadrar ${n} no mapa"${on ? '' : ' disabled'}>${wgIc('scan')}</button>
        ${on && typeof wdPodeTabela === 'function' && wdPodeTabela(d.id) ? `<button type="button" class="wg-btn-ic" data-acao="tabela" title="Tabela de atributos" aria-label="Abrir a tabela de ${n}">${wgIc('table')}</button>` : ''}
        ${conf ? `<button type="button" class="wg-btn-ic" data-acao="configurar" title="Configurar (filtros, cores, ano…)" aria-label="Configurar ${n}">${wgIc('sliders')}</button>` : ''}
        <button type="button" class="wg-btn-ic" data-acao="subir" title="Subir (desenha por cima)" aria-label="Subir ${n}"${i === 0 ? ' disabled' : ''}>${wgIc('chevron-up')}</button>
        <button type="button" class="wg-btn-ic" data-acao="descer" title="Descer (desenha por baixo)" aria-label="Descer ${n}"${i === lista.length - 1 ? ' disabled' : ''}>${wgIc('chevron-down')}</button>
        <button type="button" class="wg-btn-ic wg-rem" data-acao="remover" title="Tirar da lista (desliga a camada)" aria-label="Tirar ${n} da lista">${wgIc('x')}</button>
      </div>
    </li>`
  }).join('')
}

function _wgAoMudarCatalogo() {
  const n = MapaCatalogo.lista({ ligadas: true }).filter(d => d.tipo !== 'temporaria').length
  const b = document.getElementById('wg-n-ativas'); if (b) { b.textContent = n; b.hidden = !n }
  wgAplicarOrdem()
  if (_wg.vista === 'ativas') wgRenderAtivas()
}

// ── Barra de status: coordenada, UTM, escala, imagem ───────────────────
function _wgStatusMontar(mapa) {
  const elG = document.getElementById('wg-st-graus'), elU = document.getElementById('wg-st-utm'), esc1 = document.getElementById('wg-escala')
  let pend = null, raf = null
  const mostrar = ll => {
    if (!ll || !elG) return
    elG.textContent = `${_wgNum(ll.lat, 5)}°  ${_wgNum(ll.lng, 5)}°`
    if (elU && typeof medCoordenada === 'function') {
      const c = medCoordenada(ll.lat, ll.lng)
      elU.textContent = c && c.e != null ? `UTM ${c.zona}${c.hemisferio || ''}  ${_wgNum(c.e)} E  ${_wgNum(c.n)} N` : ''
    }
  }
  mapa.on('mousemove', e => { pend = e.latlng; if (!raf) raf = requestAnimationFrame(() => { raf = null; mostrar(pend) }) })
  mapa.on('moveend', () => { if (!pend) mostrar(mapa.getCenter()) })
  const escalaAtual = () => {
    const lat = mapa.getCenter().lat, res = 156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, mapa.getZoom())
    return Math.round(res / 0.00028)
  }
  const arred = d => { const p = Math.pow(10, Math.max(0, String(Math.round(d)).length - 2)); return Math.round(d / p) * p }
  const atualizarEscala = () => { if (esc1 && document.activeElement !== esc1) esc1.value = _wgNum(arred(escalaAtual())) }
  mapa.on('zoomend moveend', atualizarEscala)
  if (esc1) {
    const aplicar = () => {
      const den = Number(String(esc1.value).replace(/\D/g, ''))
      if (!den || den < 100) { atualizarEscala(); return }
      const lat = mapa.getCenter().lat
      const z = Math.log2(156543.03392 * Math.cos(lat * Math.PI / 180) / (den * 0.00028))
      mapa.setZoom(Math.max(mapa.getMinZoom(), Math.min(mapa.getMaxZoom(), Math.round(z))))
      esc1.blur()
    }
    esc1.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aplicar() } else if (e.key === 'Escape') { e.stopPropagation(); atualizarEscala(); esc1.blur() } })
    esc1.addEventListener('change', aplicar)
    esc1.addEventListener('blur', () => setTimeout(atualizarEscala, 0))
  }
  mostrar(mapa.getCenter()); atualizarEscala()
  // data/fonte da imagem: a mesma que a cartografia escreve no canto do mapa (#cart-imgdata-ctrl)
  const img = document.getElementById('wg-st-img')
  const copiar = () => {
    const c = document.getElementById('cart-imgdata-ctrl')
    if (img) img.textContent = c && c.style.display !== 'none' ? c.textContent.replace(/\s+/g, ' ').trim() : ''
  }
  let tentativas = 0
  const vigiar = () => {
    const c = document.getElementById('cart-imgdata-ctrl')
    if (!c) { if (++tentativas < 40) setTimeout(vigiar, 400); return }
    new MutationObserver(copiar).observe(c, { childList: true, characterData: true, subtree: true, attributes: true }); copiar()
  }
  vigiar()
}

// ── Busca ───────────────────────────────────────────────────────────────
function _wgBuscaMontar(mapa) {
  const inp = document.getElementById('wg-busca'), res = document.getElementById('wg-busca-res')
  if (!inp || !res) return
  mapa.createPane('wgDestaque'); mapa.getPane('wgDestaque').style.zIndex = 630; mapa.getPane('wgDestaque').style.pointerEvents = 'none'
  let t = null
  inp.addEventListener('focus', () => { _wgIndice(); if (inp.value.trim()) _wgBuscar(inp.value) })
  inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => _wgBuscar(inp.value), 120) })
  inp.addEventListener('keydown', e => {
    const n = _wg.resultados.length
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); _wgMarcar((_wg.sel + 1) % n) }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); _wgMarcar((_wg.sel - 1 + n) % n) }
    else if (e.key === 'Enter') { e.preventDefault(); if (n) _wgEscolher(_wg.sel < 0 ? 0 : _wg.sel) }
    else if (e.key === 'Escape') { e.stopPropagation(); if (!res.hidden) _wgFecharResultados(); else { inp.value = ''; _wgLimparDestaque(); inp.blur() } }
  })
  inp.addEventListener('blur', () => setTimeout(_wgFecharResultados, 150))
  res.addEventListener('mousedown', e => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); _wgEscolher(Number(li.dataset.i)) } })
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
    const a = e.target
    if (a && (a.isContentEditable || /^(input|textarea|select)$/i.test(a.tagName))) return
    if (document.querySelector('.modal-overlay.aberto, .modal-overlay[style*="flex"]')) return
    e.preventDefault(); inp.focus(); inp.select()
  })
}

async function _wgJson(url) { try { const r = await fetch(url); if (!r.ok) return null; return JSON.parse((await r.text()).replace(/^\uFEFF/, '')) } catch (e) { return null } }

// Índice montado no 1º uso a partir dos arquivos que o próprio mapa usa
function _wgIndice() {
  if (_wg.indiceCarga) return _wg.indiceCarga
  _wg.indiceCarga = (async () => {
    const [uc, ti, mun, pa] = await Promise.all(['uc_acre', 'ti_acre', 'municipios_acre', 'assentamentos_acre'].map(n => _wgJson(`../data/${n}.geojson`)))
    const it = []
    ;(uc?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Unidade de Conservação', nome: p.sigla ? `${p.sigla} — ${p.nome}` : p.nome, extra: [p.nome_full, p.categoria, p.municipios].join(' '), sub: [p.categoria, p.esfera].filter(Boolean).join(' · '), feature: f, camada: 'uc' }) })
    ;(ti?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Terra Indígena', nome: p.terrai_nome, extra: [p.etnia_nome, p.municipio_nome].join(' '), sub: [p.etnia_nome, p.fase_ti].filter(Boolean).join(' · '), feature: f, camada: 'ti' }) })
    ;(mun?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Município', nome: p.nome, sub: 'Acre', feature: f, camada: 'municipios' }) })
    ;(pa?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Assentamento', nome: p.nome_completo || p.nome, extra: [p.cd_sipra, p.municipio, p.modalidade].join(' '), sub: [p.cd_sipra, p.municipio].filter(Boolean).join(' · '), feature: f, camada: 'pa' }) })
    it.forEach(x => { x.chave = _wgNorm(`${x.nome} ${x.extra || ''}`) })
    _wg.indice = it
    return it
  })()
  return _wg.indiceCarga
}

// Coordenada digitada: graus decimais ("-9,965 -67,81" ou "-9.965, -67.81") ou UTM ("19L 629412 8898210")
function wgLerCoordenada(txt) {
  const s = String(txt || '').trim()
  if (!s) return []
  const num = v => Number(String(v).replace(',', '.'))
  const utm = s.match(/^(?:(\d{1,2})\s*([C-HJ-NP-Xc-hj-np-x])?\s+)?(\d{6}(?:[.,]\d+)?)\s*(?:[;,]\s*|\s+)(\d{7}(?:[.,]\d+)?)$/)
  if (utm && typeof proj4 !== 'undefined') {
    const e = num(utm[3]), n = num(utm[4])
    const zonas = utm[1] ? [Number(utm[1])] : [19, 18]
    const out = []
    zonas.forEach(z => {
      const def = `+proj=utm +zone=${z} +south +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs`
      try { const [lng, lat] = proj4(def, 'EPSG:4326', [e, n]); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.push({ lat, lng, rotulo: `UTM ${z}S ${_wgNum(e)} E ${_wgNum(n)} N` }) } catch (er) {}
    })
    // sem zona: fica só a que cai no Acre e arredores (se as duas caírem, mostra as duas)
    const noAcre = out.filter(c => c.lng > -74.5 && c.lng < -65.5 && c.lat > -12 && c.lat < -6.5)
    return noAcre.length ? noAcre : out.slice(0, 1)
  }
  // "-9,965 -67,81" (vírgula decimal, separadas por espaço) ou "-9.965,-67.81" / "-9.965, -67.81"
  const t = s.replace(/;/g, ' ').replace(/,\s+/g, ' ').trim()
  const partes = /\s/.test(t) ? t.split(/\s+/) : t.split(',')
  if (partes.length !== 2) return []
  let [a, b] = partes.map(num)
  if (!isFinite(a) || !isFinite(b)) return []
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a]
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return []
  return [{ lat: a, lng: b, rotulo: `${_wgNum(a, 5)}°, ${_wgNum(b, 5)}°` }]
}

async function _wgBuscar(txt) {
  const res = document.getElementById('wg-busca-res'), inp = document.getElementById('wg-busca')
  const q = String(txt || '').trim()
  _wg.resultados = []; _wg.sel = -1
  if (!q) { _wgFecharResultados(); return }
  const r = []
  wgLerCoordenada(q).forEach(c => r.push({ tipo: 'Coordenada', nome: c.rotulo, sub: `${_wgNum(c.lat, 5)}°, ${_wgNum(c.lng, 5)}° (SIRGAS 2000)`, latlng: [c.lat, c.lng] }))
  const car = q.match(/^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/i)
  if (car) r.push({ tipo: 'Imóvel do CAR', nome: q.toUpperCase(), sub: 'Buscar no SICAR', car: q.toUpperCase() })
  if (!r.length) {
    const toks = _wgNorm(q).split(/\s+/).filter(Boolean)
    const achados = (_wg.indice || []).filter(x => toks.every(t => x.chave.includes(t)))
      .map(x => ({ x, s: (_wgNorm(x.nome).startsWith(toks[0]) ? 0 : 1) + (x.nome || '').length / 1000 }))
      .sort((a, b) => a.s - b.s).slice(0, 8).map(o => o.x)
    r.push(...achados)
    if (!_wg.indice) _wgIndice().then(() => { if (inp && inp.value.trim() === q) _wgBuscar(q) })
  }
  _wg.resultados = r
  res.innerHTML = r.length ? r.map((x, i) => `<li role="option" id="wg-res-${i}" data-i="${i}" aria-selected="false"><span class="wg-res-tipo">${_wgEsc(x.tipo)}</span><span class="wg-res-nome">${_wgEsc(x.nome)}</span>${x.sub ? `<span class="wg-res-sub">${_wgEsc(x.sub)}</span>` : ''}</li>`).join('')
    : `<li class="wg-res-nada">${_wg.indice ? 'Nada encontrado. Tente o nome da UC, da terra indígena, do assentamento ou do município, um código do CAR ou uma coordenada.' : 'Carregando…'}</li>`
  res.hidden = false
  inp?.setAttribute('aria-expanded', 'true')
  if (r.length) _wgMarcar(0)
}

function _wgMarcar(i) {
  _wg.sel = i
  document.querySelectorAll('#wg-busca-res [data-i]').forEach(li => li.setAttribute('aria-selected', String(Number(li.dataset.i) === i)))
  document.getElementById('wg-busca')?.setAttribute('aria-activedescendant', 'wg-res-' + i)
}

function _wgFecharResultados() {
  const res = document.getElementById('wg-busca-res'); if (res) res.hidden = true
  document.getElementById('wg-busca')?.setAttribute('aria-expanded', 'false')
}

function _wgLimparDestaque() { if (_wg.destaque) { try { _wg.mapa.removeLayer(_wg.destaque) } catch (e) {} _wg.destaque = null } }

async function _wgEscolher(i) {
  const x = _wg.resultados[i]; if (!x) return
  const m = _wg.mapa
  _wgFecharResultados(); _wgLimparDestaque()
  // destaque amarelo tracejado: lê bem sobre o satélite e sobre o mapa de ruas
  const estilo = { pane: 'wgDestaque', color: '#FACC15', weight: 3, dashArray: '6 4', fill: false, interactive: false }
  if (x.car) {
    if (typeof irParaCAR === 'function' && typeof _carFeatures !== 'undefined' && _carFeatures.some(f => f.properties?.cod_imovel === x.car)) { irParaCAR(x.car); return }
    if (typeof toast === 'function') toast('Buscando o imóvel no SICAR…', 'info')
    let fs = []
    try { fs = typeof _fetchCARgeomsPorCodigos === 'function' ? await _fetchCARgeomsPorCodigos([x.car]) : [] } catch (e) { fs = [] }
    if (!fs.length) { if (typeof toast === 'function') toast('Imóvel não encontrado no SICAR.', 'warning'); return }
    _wg.destaque = L.geoJSON(fs[0], { style: estilo }).addTo(m)
    m.fitBounds(_wg.destaque.getBounds(), { padding: [40, 40], maxZoom: 16 })
    if (typeof toast === 'function') toast('Imóvel destacado. Para ver os dados, carregue o CAR da área no Catálogo.', 'info')
    return
  }
  if (x.feature) {
    _wg.destaque = L.geoJSON(x.feature, { style: estilo }).addTo(m)
    m.fitBounds(_wg.destaque.getBounds(), { padding: [40, 40], maxZoom: 15 })
  } else if (x.latlng) {
    _wg.destaque = L.layerGroup([
      L.circleMarker(x.latlng, { pane: 'wgDestaque', radius: 9, color: '#FACC15', weight: 3, fillColor: '#1F4E2C', fillOpacity: 0.9, interactive: false }),
      L.circleMarker(x.latlng, { pane: 'wgDestaque', radius: 18, color: '#FACC15', weight: 2, fill: false, dashArray: '4 4', interactive: false }),
    ]).addTo(m)
    m.setView(x.latlng, Math.max(m.getZoom(), 15))
  }
  const inp = document.getElementById('wg-busca'); if (inp) inp.value = x.nome || ''
  // liga a camada do resultado quando ela está desligada (UC, TI, assentamento, município)
  if (x.camada && !MapaCatalogo.ligada(x.camada)) MapaCatalogo.ligar(x.camada, true)
}
