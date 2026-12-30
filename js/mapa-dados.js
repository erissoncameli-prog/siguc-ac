// ── SIGUC-AC · Mapa das UCs — dados das camadas (WebGIS, etapa 2, docs/mapa-ucs/plano-webgis.md) ──
// Peça trazida do Mapa Interativo do DIMA (js/mapa-dados.js de lá, mesmo autor) e adaptada.
// • "Neste ponto" (painel à direita, só no computador): o que há no lugar clicado, de todas as
//   camadas ligadas. A janela que a camada já abria (bindPopup) vira um item do painel; as outras
//   áreas desenhadas no ponto entram por ponto-no-polígono; as camadas de imagem de servidor
//   (PRODES, hidrografia do IBGE) respondem por GetFeatureInfo. O CAR continua no painel próprio.
//   Balão de PONTO (ocorrência, registro de brigada com fotos, alerta, foco, estação) continua
//   balão: tem carrossel e botões próprios. No celular ficam os balões de sempre.
// • Tabela de atributos (embaixo): as feições de uma camada ligada, ligadas ao mapa nos dois
//   sentidos (clicar na linha enquadra; clicar no mapa marca a linha), procura sem acento,
//   "só o que está na tela", seleção por retângulo e "dentro de uma área" (os imóveis de uma UC).
// • Exportar o que está na tabela (filtrado ou selecionado) em CSV, GeoJSON ou KML. Só sai o que a
//   pessoa já vê na tela; dado pessoal das camadas enviadas já fica fora do GeoJSON (migration 367).
// Tabela: Tabulator 6.7.1 (MIT), guardado em js/vendor/ e carregado no 1º uso.

const WD_TABULATOR = '../js/vendor/tabulator-6.7.1.min'
const WD_SEM_DETALHES = new Set(['car', 'acre'])   // CAR tem painel próprio; o limite do Acre não diz nada
const WD_ROTULO_CAMPO = { _area_ha: 'Área calculada (ha)' }

const _wd = {
  mapa: null, sessao: 0, sessaoEm: 0, latlng: null, itens: [], carAntes: null, pendentes: 0,
  tab: null, tabId: null, folhas: [], linhas: [], colunas: [], selecao: null, soTela: false,
  area: null, areaNome: '', areaIdx: null, retangulo: null, libCarga: null,
}

const _wdComputador = () => window.matchMedia('(min-width: 769px)').matches
const _wdEsc = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const _wdIc = n => (typeof bico === 'function' ? bico(n) : '')
const _wdNum = (v, c = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
// número para ler: inteiro pequeno (ano, código, contagem) fica como está; o resto com milhar e vírgula
const _wdNumTexto = v => typeof v !== 'number' ? v : Number.isInteger(v) && Math.abs(v) < 10000 ? String(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: 6 })
const _wdSemAcento = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const _wdEhPonto = l => !!l && ((L.Marker && l instanceof L.Marker) || (L.CircleMarker && l instanceof L.CircleMarker))

// Folhas (camadas com feição) de uma camada do catálogo
function wdFolhas(defId) {
  const out = []
  const andar = l => {
    if (!l) return
    if (L.MarkerClusterGroup && l instanceof L.MarkerClusterGroup) { l.getLayers().forEach(andar); return }
    if (l.feature && l.feature.geometry) { out.push(l); return }
    if (l.eachLayer) l.eachLayer(andar)
  }
  ;(MapaCatalogo.camadasLeaflet(defId) || []).forEach(andar)
  return out
}

// A camada pode ir para a tabela? (ligada, desenhada, com ao menos uma feição)
function wdPodeTabela(defId) {
  const d = MapaCatalogo.obter(defId)
  return !!(d && d.tipo !== 'imagem' && d.tipo !== 'temporaria' && !['acre'].includes(d.id) && MapaCatalogo.ligada(d.id) && wdFolhas(d.id).length)
}

function _wdTitulo(p) {
  p = p || {}
  return p.sigla && p.nome ? `${p.sigla} — ${p.nome}`
    : (p.nome_completo || p.nome || p.NOME || p.name || p.Name || p.NAME || p.terrai_nome || p.zona_nome
      || p.cod_imovel || p.nome_local || p.rotulo || p._titulo || '')
}

function _wdPropsHTML(p) {
  const linhas = Object.entries(p || {}).filter(([k, v]) => !k.startsWith('_') && v != null && v !== '' && typeof v !== 'object').slice(0, 30)
  if (!linhas.length) return '<p class="wd-vazio">Sem atributos.</p>'
  return `<table class="wd-props">${linhas.map(([k, v]) => `<tr><th>${_wdEsc(k)}</th><td>${_wdEsc(_wdNumTexto(v))}</td></tr>`).join('')}</table>`
}

// ── "Neste ponto" ───────────────────────────────────────────────────────
function wdMontar(mapa) {
  _wd.mapa = mapa
  const cont = document.getElementById('wg'); if (!cont) return
  const det = document.createElement('aside')
  det.className = 'wg-detalhes'; det.id = 'wg-detalhes'; det.hidden = true
  det.setAttribute('aria-labelledby', 'wg-det-tit')
  det.innerHTML = `<div class="wg-gav-cab"><h2 id="wg-det-tit">Neste ponto</h2>
      <button type="button" class="wg-btn-ic" data-wd-fechar title="Fechar" aria-label="Fechar o painel Neste ponto">${_wdIc('x')}</button></div>
    <div class="wd-coord" id="wd-coord"></div>
    <div class="wg-gav-corpo" id="wd-corpo" aria-live="polite"></div>`
  cont.appendChild(det)
  det.addEventListener('click', _wdAcao)

  // as janelas das camadas de área viram itens do painel (no computador)
  const abrir = L.Popup.prototype.openOn
  L.Popup.prototype.openOn = function () {
    try { if (_wdCapturar(this)) return this } catch (e) { console.warn('[neste ponto]', e) }
    return abrir.apply(this, arguments)
  }
  mapa.on('preclick', e => { _wd.carAntes = typeof _carAbertoCod !== 'undefined' ? _carAbertoCod : null; _wd.cliqueEm = Date.now(); _wdNovaSessao(e.latlng) })
  // o Leaflet PARA o clique quando a camada abre a própria janela (o mapa não recebe 'click'):
  // por isso a captura da janela também agenda o resto (_wdAgendarApos), uma vez por clique
  mapa.on('click', e => _wdAgendarApos(e))
  // o painel do CAR abriu: o "Neste ponto" sai da frente (os dois ficam à direita)
  const car = document.getElementById('car-det-panel')
  if (car) new MutationObserver(() => { if (car.classList.contains('aberto')) wdDetalhesFechar() }).observe(car, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || det.hidden) return
    if (document.querySelector('.modal-overlay.aberto, .modal-overlay[style*="flex"]')) return
    wdDetalhesFechar()
  })
  _wdTabelaMontar(cont)
}

function _wdAtivo() {
  if (!_wdComputador()) return false
  if (typeof medFerramentaAtiva === 'function' && medFerramentaAtiva()) return false
  if (typeof pjDesenhando === 'function' && pjDesenhando()) return false
  if (_wd.retangulo) return false
  return true
}

function _wdAgendarApos(e) {
  if (_wd.aposSessao === _wd.sessao) return
  _wd.aposSessao = _wd.sessao
  const sessao = _wd.sessao
  setTimeout(() => { if (sessao === _wd.sessao) _wdAposClique(e) }, 40)
}

function _wdNovaSessao(latlng) {
  _wd.sessao++; _wd.sessaoEm = Date.now(); _wd.latlng = latlng; _wd.itens = []; _wd.pendentes = 0
}

// Qual camada do catálogo desenha esta folha
function _wdDefDaFolha(folha) {
  if (!folha) return null
  return MapaCatalogo.lista({ ligadas: true }).find(d => (MapaCatalogo.camadasLeaflet(d.id) || []).some(l => l === folha || (l.hasLayer && l.hasLayer(folha)))) || null
}

function _wdCapturar(popup) {
  if (!_wdAtivo() || (popup.options && popup.options.wgBalao)) return false
  const fonte = popup._source
  if (_wdEhPonto(fonte)) return false              // balão de ponto continua balão
  // uma janela por clique; janela aberta pelo código (busca, botão "Ver dados do ZEE") começa outra leitura
  const doClique = Date.now() - (_wd.cliqueEm || 0) < 700 && !_wd.itens.some(i => i.origem === 'janela')
  if (!doClique) { _wd.cliqueEm = 0; _wdNovaSessao(popup._latlng || _wd.mapa.getCenter()) }
  let c = popup._content
  if (typeof c === 'function') c = c(fonte || popup)
  const html = typeof c === 'string' ? c : ''
  const def = fonte ? _wdDefDaFolha(fonte)
    : /data-zee-popup/.test(html) ? MapaCatalogo.lista({ ligadas: true }).find(d => d.id.startsWith('zee:')) : null
  const camada = def ? def.nome : /camada-popup/.test(html) ? 'Camada' : 'Neste ponto'
  const feat = fonte && fonte.feature
  _wd.itens.push({
    origem: 'janela', defId: def ? def.id : null, camada, nome: feat ? _wdTitulo(feat.properties) : '',
    html, no: typeof c === 'object' && c && c.nodeType ? c : null, folha: feat ? fonte : null, popup,
  })
  _wdRender()
  _wdAgendarApos({ latlng: _wd.latlng })
  return true
}

function _wdAposClique(e) {
  if (!_wdAtivo()) return
  const car = document.getElementById('car-det-panel')
  const carAgora = typeof _carAbertoCod !== 'undefined' ? _carAbertoCod : null
  if (car && car.classList.contains('aberto') && carAgora && carAgora !== _wd.carAntes) { wdDetalhesFechar(); return }
  // clique num ponto (o balão dele abriu): o painel não se mete
  if (e.originalEvent && e.originalEvent.target && e.originalEvent.target.closest && e.originalEvent.target.closest('.leaflet-marker-icon')) return
  const sessao = _wd.sessao
  _wdTesteNoPonto(e.latlng)
  _wdConsultarServidores(e.latlng, sessao)
  if (!_wd.itens.length && !_wd.pendentes) { wdDetalhesFechar(); return }
  _wdRender()
  // a linha da tabela acompanha o clique
  const it = _wd.itens.find(i => i.folha && i.defId === _wd.tabId)
  if (it) _wdTabelaMarcarFolha(it.folha)
}

// Outras áreas desenhadas no ponto (polígonos), até 5 por camada
function _wdTesteNoPonto(latlng) {
  if (typeof turf === 'undefined') return
  const pt = turf.point([latlng.lng, latlng.lat])
  const ja = new Set(_wd.itens.map(i => i.defId).filter(Boolean))
  const folhasJa = new Set(_wd.itens.map(i => i.folha).filter(Boolean))
  MapaCatalogo.lista({ ligadas: true }).forEach(d => {
    if (d.tipo !== 'vetor' || WD_SEM_DETALHES.has(d.id) || ja.has(d.id)) return
    let n = 0
    wdFolhas(d.id).forEach(l => {
      if (n >= 5 || folhasJa.has(l)) return
      const f = l.feature
      if (!/Polygon/.test(f.geometry.type)) return
      try {
        if (l.getBounds && !l.getBounds().contains(latlng)) return
        if (!turf.booleanPointInPolygon(pt, f)) return
      } catch (er) { return }
      n++
      let html = ''
      const pop = l.getPopup && l.getPopup()
      if (pop) { let c = pop.getContent(); if (typeof c === 'function') c = c(l); html = typeof c === 'string' ? c : '' }
      _wd.itens.push({ origem: 'ponto', defId: d.id, camada: d.nome, nome: _wdTitulo(f.properties), html: html || _wdPropsHTML(f.properties), folha: l, popup: pop || null })
    })
  })
}

// Camadas de imagem de servidor (WMS): pergunta ao servidor o que há no ponto
function _wdConsultarServidores(latlng, sessao) {
  const m = _wd.mapa, p = m.latLngToContainerPoint(latlng), r = 5
  const sw = m.containerPointToLatLng([p.x - r, p.y + r]), ne = m.containerPointToLatLng([p.x + r, p.y - r])
  MapaCatalogo.lista({ ligadas: true }).filter(d => d.tipo === 'imagem' || d.consultar).forEach(d => {
    ;(MapaCatalogo.camadasLeaflet(d.id) || []).filter(l => L.TileLayer.WMS && l instanceof L.TileLayer.WMS).forEach(l => {
      const w = l.wmsParams || {}
      const q = new URLSearchParams()
      Object.entries(w).forEach(([k, v]) => { if (!/^(width|height|bbox|format|transparent|request|service|srs|crs|version|styles)$/i.test(k)) q.set(k, v) })
      q.set('SERVICE', 'WMS'); q.set('VERSION', '1.1.1'); q.set('REQUEST', 'GetFeatureInfo'); q.set('STYLES', '')
      q.set('QUERY_LAYERS', w.layers); q.set('SRS', 'EPSG:4326'); q.set('BBOX', [sw.lng, sw.lat, ne.lng, ne.lat].join(','))
      q.set('WIDTH', String(2 * r + 1)); q.set('HEIGHT', String(2 * r + 1)); q.set('X', String(r)); q.set('Y', String(r))
      q.set('INFO_FORMAT', 'application/json'); q.set('FEATURE_COUNT', '5')
      const url = l._url.split('?')[0] + '?' + q.toString()
      _wd.pendentes++
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000)
      fetch(url, { signal: ctl.signal }).then(res => res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)))
        .then(j => {
          if (sessao !== _wd.sessao) return
          ;(j.features || []).slice(0, 5).forEach(f => _wd.itens.push({ origem: 'servidor', defId: d.id, camada: d.nome, nome: _wdTitulo(f.properties) || (f.id ? String(f.id).split('.').pop() : ''), html: _wdPropsHTML(f.properties) }))
        })
        .catch(() => { if (sessao === _wd.sessao) _wd.itens.push({ origem: 'servidor', defId: d.id, camada: d.nome, nome: '', html: `<p class="wd-vazio">${_wdEsc(d.fonte || 'O servidor')} não respondeu agora.</p>` }) })
        .finally(() => {
          clearTimeout(t)
          if (sessao !== _wd.sessao) return
          _wd.pendentes--
          if (_wd.itens.length) _wdRender(); else if (!_wd.pendentes) wdDetalhesFechar()
        })
    })
  })
}

function _wdRender() {
  const det = document.getElementById('wg-detalhes'), corpo = document.getElementById('wd-corpo'); if (!det || !corpo) return
  if (det.hidden && typeof cpnFecharOutros === 'function') cpnFecharOutros()      // o mesmo lugar à direita: imóvel, zona, alerta ou resumo sai da frente
  det.hidden = false
  document.getElementById('wg')?.classList.add('wg-det-aberto')
  const ll = _wd.latlng
  const co = document.getElementById('wd-coord')
  if (co && ll) {
    const c = typeof medCoordenada === 'function' ? medCoordenada(ll.lat, ll.lng) : null
    co.textContent = `${_wdNum(ll.lat, 5)}°  ${_wdNum(ll.lng, 5)}°` + (c && c.e != null ? `  ·  UTM ${c.zona}${c.hemisferio || ''} ${_wdNum(c.e, 0)} E ${_wdNum(c.n, 0)} N` : '')
  }
  corpo.innerHTML = ''
  _wd.itens.forEach((it, i) => {
    const d = document.createElement('details')
    d.className = 'wd-item'; d.open = i === 0; d.dataset.i = i
    const sum = document.createElement('summary')
    sum.innerHTML = `<span class="wd-camada">${_wdEsc(it.camada)}</span>${it.nome ? `<span class="wd-nome">${_wdEsc(it.nome)}</span>` : ''}`
    const cont = document.createElement('div'); cont.className = 'wd-conteudo'
    if (it.no) cont.appendChild(it.no); else cont.innerHTML = it.html
    d.append(sum, cont)
    const temTabela = it.folha && it.defId
    const poligono = it.folha && /Polygon/.test(it.folha.feature.geometry.type)
    if (it.folha) {
      const ac = document.createElement('div'); ac.className = 'wd-acoes'
      ac.innerHTML = `<button type="button" data-wd="enquadrar">${_wdIc('scan')}Enquadrar</button>`
        + (temTabela ? `<button type="button" data-wd="tabela">${_wdIc('table')}Ver na tabela</button>` : '')
        + (poligono ? `<button type="button" data-wd="dentro">${_wdIc('box-select')}O que está dentro</button>` : '')
        + (poligono && typeof wanUsarArea === 'function' ? `<button type="button" data-wd="analisar">${_wdIc('target')}Analisar esta área</button>` : '')
        + (typeof pjGuardarFeicao === 'function' && !it.folha.feature?.properties?._item_id ? `<button type="button" data-wd="projeto">${_wdIc('bookmark')}Guardar no projeto</button>` : '')
      d.appendChild(ac)
    }
    corpo.appendChild(d)
    // a janela de origem pode completar o conteúdo depois de aberta (zonas de manejo da UC)
    if (it.popup && typeof it.popup._wdAoMostrar === 'function') { try { it.popup._wdAoMostrar(cont) } catch (e) { console.warn('[neste ponto]', e) } }
  })
  if (_wd.pendentes) { const p = document.createElement('p'); p.className = 'wd-vazio'; p.textContent = 'Consultando os servidores das imagens…'; corpo.appendChild(p) }
}

function wdDetalhesFechar() {
  const det = document.getElementById('wg-detalhes'); if (det) det.hidden = true
  document.getElementById('wg')?.classList.remove('wg-det-aberto')
  _wd.itens = []; _wd.sessao++
  if (typeof arsTalvezVoltar === 'function') arsTalvezVoltar()      // o resumo dos alertas, se foi ele que deu lugar
}

function _wdAcao(e) {
  if (e.target.closest('[data-wd-fechar]')) { wdDetalhesFechar(); return }
  const b = e.target.closest('[data-wd]'); if (!b) return
  const it = _wd.itens[Number(b.closest('.wd-item')?.dataset.i)]; if (!it || !it.folha) return
  const a = b.dataset.wd
  if (a === 'enquadrar') _wdEnquadrar([it.folha])
  else if (a === 'tabela') wdTabelaAbrir(it.defId, { folha: it.folha })
  else if (a === 'dentro') _wdEscolherAlvo(b, it)
  else if (a === 'projeto') pjGuardarFeicao(it)
  else if (a === 'analisar') wanUsarArea(it.folha.feature, it.nome || it.camada, 'mapa')
  else if (a === 'alvo') wdTabelaAbrir(b.dataset.alvo, { area: it.folha.feature, areaNome: it.nome || it.camada })
}

// "O que está dentro": escolhe em qual camada ligada procurar
function _wdEscolherAlvo(botao, it) {
  const box = botao.closest('.wd-item'), velho = box.querySelector('.wd-alvos'); if (velho) { velho.remove(); return }
  const alvos = MapaCatalogo.lista({ ligadas: true }).filter(d => d.id !== it.defId && wdPodeTabela(d.id))
  const div = document.createElement('div'); div.className = 'wd-alvos'
  div.innerHTML = alvos.length ? `<span>Procurar em:</span>${alvos.map(d => `<button type="button" data-wd="alvo" data-alvo="${_wdEsc(d.id)}">${_wdEsc(d.nome)}</button>`).join('')}`
    : '<span>Ligue no Catálogo a camada onde procurar (por exemplo, o CAR da UC).</span>'
  box.appendChild(div)
}

function _wdEnquadrar(folhas) {
  let b = null
  folhas.forEach(l => { const lb = l.getBounds ? l.getBounds() : l.getLatLng ? L.latLngBounds([l.getLatLng()]) : null; if (lb && lb.isValid()) b = b ? b.extend(lb) : L.latLngBounds(lb.getSouthWest(), lb.getNorthEast()) })
  if (b) _wd.mapa.fitBounds(b, { padding: [40, 40], maxZoom: 16 })
}

// ── Tabela de atributos ─────────────────────────────────────────────────
function _wdTabelaMontar(cont) {
  const s = document.createElement('section')
  s.className = 'wg-tabela'; s.id = 'wg-tabela'; s.hidden = true; s.setAttribute('aria-label', 'Tabela de atributos')
  s.innerHTML = `<div class="wt-cab">
      <select id="wt-camada" aria-label="Camada da tabela"></select>
      <span class="wt-conta" id="wt-conta" aria-live="polite"></span>
      <input type="search" id="wt-procura" placeholder="Procurar na tabela…" aria-label="Procurar na tabela" autocomplete="off">
      <button type="button" class="wt-chip" id="wt-tela" aria-pressed="false" title="Mostrar só as feições que aparecem no mapa agora">Só o que está na tela</button>
      <button type="button" class="wt-chip" id="wt-ret" aria-pressed="false" title="Desenhe um retângulo no mapa para selecionar">${_wdIc('box-select')}Selecionar no mapa</button>
      <span class="wt-chip wt-area" id="wt-area" hidden></span>
      <span class="wt-sp"></span>
      <button type="button" class="wt-btn" id="wt-limpar" hidden>Limpar seleção</button>
      <div class="wt-exp"><button type="button" class="wt-btn" id="wt-exportar" aria-haspopup="true" aria-expanded="false">${_wdIc('download')}Exportar</button>
        <div class="wt-menu" id="wt-menu" hidden role="menu">
          <button type="button" role="menuitem" data-exp="csv">Planilha (CSV)</button>
          <button type="button" role="menuitem" data-exp="geojson">GeoJSON</button>
          <button type="button" role="menuitem" data-exp="kml">KML (Google Earth)</button>
        </div></div>
      <button type="button" class="wg-btn-ic" id="wt-fechar" title="Fechar a tabela" aria-label="Fechar a tabela">${_wdIc('x')}</button>
    </div>
    <div class="wt-corpo" id="wt-corpo"></div>`
  cont.appendChild(s)
  s.querySelector('#wt-camada').addEventListener('change', e => wdTabelaAbrir(e.target.value))
  s.querySelector('#wt-procura').addEventListener('input', () => _wdTabelaFiltrar())
  s.querySelector('#wt-tela').addEventListener('click', e => { _wd.soTela = !_wd.soTela; e.currentTarget.setAttribute('aria-pressed', String(_wd.soTela)); _wdTabelaFiltrar() })
  s.querySelector('#wt-ret').addEventListener('click', () => _wdRetangulo())
  s.querySelector('#wt-limpar').addEventListener('click', () => _wd.tab && _wd.tab.deselectRow())
  s.querySelector('#wt-fechar').addEventListener('click', () => wdTabelaFechar())
  const bExp = s.querySelector('#wt-exportar'), menu = s.querySelector('#wt-menu')
  const fecharMenu = () => { menu.hidden = true; bExp.setAttribute('aria-expanded', 'false') }
  bExp.addEventListener('click', () => { menu.hidden = !menu.hidden; bExp.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('button')?.focus() })
  menu.addEventListener('click', e => { const b = e.target.closest('[data-exp]'); if (!b) return; fecharMenu(); wdExportar(b.dataset.exp) })
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fecharMenu(); bExp.focus() } })
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.wt-exp')) fecharMenu() })
  s.addEventListener('click', e => { if (e.target.closest('[data-wt-area-tirar]')) { _wd.area = null; _wd.areaIdx = null; _wdTabelaFiltrar() } })
  _wd.mapa.on('moveend', () => { if (_wd.soTela && _wd.tab) _wdTabelaFiltrar() })
  document.addEventListener('mapa:catalogo', () => { if (_wd.tabId && !s.hidden) _wdOpcoesCamada() })
}

function _wdCarregarTabulator() {
  if (window.Tabulator) return Promise.resolve()
  if (_wd.libCarga) return _wd.libCarga
  _wd.libCarga = new Promise((ok, falha) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = WD_TABULATOR + '.css'
    document.head.insertBefore(css, document.head.querySelector('link[href*="mapa-webgis.css"]') || null)
    const sc = document.createElement('script'); sc.src = WD_TABULATOR + '.js'
    sc.onload = () => window.Tabulator ? ok() : falha(new Error('Tabulator'))
    sc.onerror = () => { _wd.libCarga = null; falha(new Error('Tabulator')) }
    document.head.appendChild(sc)
  })
  return _wd.libCarga
}

function _wdCamadasTabela() { return MapaCatalogo.lista({ ligadas: true }).filter(d => wdPodeTabela(d.id)) }

function _wdOpcoesCamada() {
  const sel = document.getElementById('wt-camada'); if (!sel) return
  const lista = _wdCamadasTabela()
  sel.innerHTML = lista.map(d => `<option value="${_wdEsc(d.id)}"${d.id === _wd.tabId ? ' selected' : ''}>${_wdEsc(d.nome)}</option>`).join('')
  if (_wd.tabId && !lista.some(d => d.id === _wd.tabId)) sel.insertAdjacentHTML('afterbegin', `<option value="${_wdEsc(_wd.tabId)}" selected>${_wdEsc(MapaCatalogo.obter(_wd.tabId)?.nome || _wd.tabId)} (desligada)</option>`)
}

async function wdTabelaAbrir(defId, opts = {}) {
  const s = document.getElementById('wg-tabela'); if (!s) return
  const lista = _wdCamadasTabela()
  if (!defId) defId = (_wd.tabId && lista.some(d => d.id === _wd.tabId)) ? _wd.tabId : lista[0]?.id
  if (!defId || !wdPodeTabela(defId)) {
    if (typeof toast === 'function') toast('Ligue no Catálogo uma camada desenhada (UC, assentamentos, CAR, zonas…) para ver a tabela.', 'info')
    return
  }
  try { await _wdCarregarTabulator() } catch (e) { if (typeof toast === 'function') toast('Não foi possível carregar a tabela agora. Tente de novo.', 'error'); return }
  _wd.tabId = defId
  _wd.area = opts.area || null; _wd.areaNome = opts.areaNome || ''; _wd.areaIdx = null
  s.hidden = false
  document.getElementById('wg')?.classList.add('wg-tab-aberta')
  if (window.matchMedia('(max-width: 768px)').matches && typeof wgFechar === 'function') wgFechar()
  _wdOpcoesCamada()
  _wdLinhas(defId)
  const corpo = document.getElementById('wt-corpo')
  if (_wd.tab) { try { _wd.tab.destroy() } catch (e) {} _wd.tab = null }
  _wdLimparSelecaoMapa()
  corpo.innerHTML = ''
  const tab = new Tabulator(corpo, {
    data: _wd.linhas, index: '_i', height: '100%', layout: 'fitDataStretch', reactiveData: false,
    selectableRows: true, selectableRowsRangeMode: 'click', placeholder: 'Nenhuma feição.',
    columns: _wd.colunas,
  })
  _wd.tab = tab
  tab.on('rowClick', (e, row) => { const l = _wd.folhas[row.getData()._i]; if (l) _wdEnquadrar([l]) })
  tab.on('rowSelectionChanged', () => _wdSelecaoMudou())
  tab.on('dataFiltered', (f, rows) => _wdConta(rows.length))
  tab.on('tableBuilt', () => {
    _wdTabelaFiltrar()
    if (opts.folha) _wdTabelaMarcarFolha(opts.folha)
  })
  setTimeout(() => _wd.mapa.invalidateSize(), 60)
}

function wdTabelaFechar() {
  const s = document.getElementById('wg-tabela'); if (s) s.hidden = true
  document.getElementById('wg')?.classList.remove('wg-tab-aberta')
  _wdLimparSelecaoMapa()
  _wdRetanguloSair()
}

function _wdLinhas(defId) {
  const folhas = wdFolhas(defId)
  _wd.folhas = folhas
  const chaves = new Map()
  const linhas = folhas.map((l, i) => {
    const p = l.feature.properties || {}, r = { _i: i }
    Object.entries(p).forEach(([k, v]) => {
      if (v == null || k.startsWith('_')) return
      if (typeof v === 'object') v = JSON.stringify(v).slice(0, 120)
      r[k] = v
      if (!chaves.has(k)) chaves.set(k, typeof v === 'number' ? 'n' : 's')
      else if (chaves.get(k) === 'n' && typeof v !== 'number') chaves.set(k, 's')
    })
    if (/Polygon/.test(l.feature.geometry.type) && folhas.length <= 6000 && typeof turf !== 'undefined') { try { r._area_ha = Math.round(turf.area(l.feature) / 100) / 100 } catch (e) {} }
    return r
  })
  if (linhas.some(r => r._area_ha != null)) chaves.set('_area_ha', 'n')
  _wd.linhas = linhas
  _wd.colunas = [...chaves.entries()].slice(0, 40).map(([k, t]) => ({
    title: WD_ROTULO_CAMPO[k] || k, field: k, headerTooltip: k, sorter: t === 'n' ? 'number' : 'string', hozAlign: t === 'n' ? 'right' : 'left',
    formatter: t === 'n' ? c => { const v = c.getValue(); return v == null || v === '' ? '' : _wdNumTexto(Number(v)) } : 'plaintext',
  }))
}

function _wdTabelaFiltrar() {
  const tab = _wd.tab; if (!tab) return
  const q = _wdSemAcento(document.getElementById('wt-procura')?.value || '').trim()
  const tela = _wd.soTela ? _wd.mapa.getBounds() : null
  if (_wd.area && !_wd.areaIdx) {
    _wd.areaIdx = new Set()
    const a = _wd.area, ab = L.geoJSON(a).getBounds()
    _wd.folhas.forEach((l, i) => { try { const b = l.getBounds ? l.getBounds() : L.latLngBounds([l.getLatLng()]); if (ab.intersects(b) && turf.booleanIntersects(a, l.feature)) _wd.areaIdx.add(i) } catch (e) {} })
  }
  const chip = document.getElementById('wt-area')
  if (chip) { chip.hidden = !_wd.area; chip.innerHTML = _wd.area ? `Dentro de: <b>${_wdEsc(_wd.areaNome || 'área')}</b><button type="button" data-wt-area-tirar aria-label="Tirar o filtro da área">${_wdIc('x')}</button>` : '' }
  if (!q && !tela && !_wd.area) { tab.clearFilter(); _wdConta(tab.getDataCount()); return }
  tab.setFilter(d => {
    if (_wd.area && !_wd.areaIdx.has(d._i)) return false
    if (tela) { const l = _wd.folhas[d._i]; try { const b = l.getBounds ? l.getBounds() : L.latLngBounds([l.getLatLng()]); if (!tela.intersects(b)) return false } catch (e) { return false } }
    if (q) return Object.entries(d).some(([k, v]) => k !== '_i' && _wdSemAcento(v).includes(q))
    return true
  })
}

function _wdConta(n) {
  const el = document.getElementById('wt-conta'); if (!el || !_wd.tab) return
  const tot = _wd.linhas.length, sel = _wd.tab.getSelectedData().length
  el.textContent = `${n.toLocaleString('pt-BR')} de ${tot.toLocaleString('pt-BR')}` + (sel ? ` · ${sel.toLocaleString('pt-BR')} selecionada(s)` : '')
  const lim = document.getElementById('wt-limpar'); if (lim) lim.hidden = !sel
}

function _wdSelecaoMudou() {
  _wdLimparSelecaoMapa()
  const sel = _wd.tab.getSelectedData()
  if (sel.length) {
    const est = { pane: 'wgDestaque', color: '#FACC15', weight: 3, fill: true, fillColor: '#FACC15', fillOpacity: 0.12, interactive: false }
    _wd.selecao = L.layerGroup(sel.slice(0, 2000).map(d => { const l = _wd.folhas[d._i]; return l.getLatLng && !l.getBounds ? L.circleMarker(l.getLatLng(), { ...est, radius: 9 }) : L.geoJSON(l.feature, { style: est }) })).addTo(_wd.mapa)
  }
  _wdConta(_wd.tab.getDataCount('active'))
}

function _wdLimparSelecaoMapa() { if (_wd.selecao) { try { _wd.mapa.removeLayer(_wd.selecao) } catch (e) {} _wd.selecao = null } }

function _wdTabelaMarcarFolha(folha) {
  const i = _wd.folhas.indexOf(folha); if (i < 0 || !_wd.tab) return
  _wd.tab.deselectRow(); _wd.tab.selectRow(i)
  try { _wd.tab.scrollToRow(i, 'center', false) } catch (e) {}
}

// Selecionar por retângulo desenhado no mapa
function _wdRetangulo() {
  if (_wd.retangulo) { _wdRetanguloSair(); return }
  const m = _wd.mapa, cont = m.getContainer(), b = document.getElementById('wt-ret')
  b?.setAttribute('aria-pressed', 'true'); cont.classList.add('wt-desenhando')
  m.dragging.disable()
  let ini = null, ret = null
  const des = ev => { if (ev.button !== 0) return; ini = m.mouseEventToLatLng(ev); ret = L.rectangle([ini, ini], { pane: 'wgDestaque', color: '#FACC15', weight: 2, dashArray: '5 4', fillOpacity: 0.08, interactive: false }).addTo(m); ev.preventDefault(); ev.stopPropagation() }
  const mov = ev => { if (ini && ret) ret.setBounds(L.latLngBounds(ini, m.mouseEventToLatLng(ev))) }
  const sol = ev => {
    if (!ini) return
    const bb = L.latLngBounds(ini, m.mouseEventToLatLng(ev)); ini = null
    if (ret) m.removeLayer(ret)
    _wdRetanguloSair()
    if (!_wd.tab) return
    const poly = turf.bboxPolygon([bb.getWest(), bb.getSouth(), bb.getEast(), bb.getNorth()])
    const ids = []
    _wd.tab.getData('active').forEach(d => { const l = _wd.folhas[d._i]; try { const lb = l.getBounds ? l.getBounds() : L.latLngBounds([l.getLatLng()]); if (bb.intersects(lb) && turf.booleanIntersects(poly, l.feature)) ids.push(d._i) } catch (e) {} })
    _wd.tab.selectRow(ids)
    if (!ids.length && typeof toast === 'function') toast('Nenhuma feição desta camada dentro do retângulo.', 'info')
  }
  const tecla = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); if (ret) m.removeLayer(ret); ini = null; _wdRetanguloSair() } }
  cont.addEventListener('mousedown', des, true); window.addEventListener('mousemove', mov); window.addEventListener('mouseup', sol); document.addEventListener('keydown', tecla, true)
  _wd.retangulo = () => { cont.removeEventListener('mousedown', des, true); window.removeEventListener('mousemove', mov); window.removeEventListener('mouseup', sol); document.removeEventListener('keydown', tecla, true) }
  if (typeof toast === 'function') toast('Arraste no mapa para desenhar o retângulo (Esc cancela).', 'info')
}
function _wdRetanguloSair() {
  if (!_wd.retangulo) return
  _wd.retangulo(); _wd.retangulo = null
  _wd.mapa.dragging.enable(); _wd.mapa.getContainer().classList.remove('wt-desenhando')
  document.getElementById('wt-ret')?.setAttribute('aria-pressed', 'false')
}

// ── Exportar ────────────────────────────────────────────────────────────
function _wdFeicoesExportar() {
  if (!_wd.tab) return []
  const sel = _wd.tab.getSelectedData()
  const dados = sel.length ? sel : _wd.tab.getData('active')
  return dados.map(d => {
    const l = _wd.folhas[d._i], gj = l.toGeoJSON()
    const props = {}
    Object.entries(l.feature.properties || {}).forEach(([k, v]) => { if (!k.startsWith('_') && v != null && typeof v !== 'object') props[k] = v })
    if (d._area_ha != null) props.area_calc_ha = d._area_ha
    return { type: 'Feature', properties: props, geometry: gj.geometry || (gj.features && gj.features[0] && gj.features[0].geometry) }
  }).filter(f => f.geometry)
}

function _wdBaixar(texto, nome, tipo) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }))
  const a = document.createElement('a'); a.href = url; a.download = nome
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

function wdExportar(formato) {
  const fs = _wdFeicoesExportar()
  if (!fs.length) { if (typeof toast === 'function') toast('Nada para exportar.', 'info'); return }
  const def = MapaCatalogo.obter(_wd.tabId)
  const base = 'mapa-ucs-' + _wdSemAcento(def ? def.nome : 'camada').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + new Date().toISOString().slice(0, 10)
  if (formato === 'geojson') _wdBaixar(JSON.stringify({ type: 'FeatureCollection', features: fs }), base + '.geojson', 'application/geo+json')
  else if (formato === 'kml') _wdBaixar(wdKml(fs, def ? def.nome : 'Camada'), base + '.kml', 'application/vnd.google-earth.kml+xml')
  else _wdBaixar(wdCsv(fs), base + '.csv', 'text/csv;charset=utf-8')
  if (typeof toast === 'function') toast(`${fs.length.toLocaleString('pt-BR')} feição(ões) exportada(s).`, 'success')
}

// CSV para o Excel brasileiro: ";" entre colunas, BOM e o centro de cada feição em graus
function wdCsv(fs) {
  const chaves = [...new Set(fs.flatMap(f => Object.keys(f.properties)))]
  const cel = v => { const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); return /[;"\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) && typeof v !== 'number' ? "'" : '') + s.replace(/"/g, '""') + '"' : s }
  const centro = f => { try { const c = turf.centroid(f).geometry.coordinates; return [c[1].toFixed(6).replace('.', ','), c[0].toFixed(6).replace('.', ',')] } catch (e) { return ['', ''] } }
  const linhas = [[...chaves, 'latitude_centro', 'longitude_centro'].join(';')]
  fs.forEach(f => linhas.push([...chaves.map(k => cel(f.properties[k])), ...centro(f)].join(';')))
  return '\uFEFF' + linhas.join('\r\n')
}

function wdKml(fs, nome) {
  const x = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const co = c => c.map(p => `${p[0]},${p[1]}`).join(' ')
  const anel = (r, tag) => `<${tag}><LinearRing><coordinates>${co(r)}</coordinates></LinearRing></${tag}>`
  const pol = rs => `<Polygon>${anel(rs[0], 'outerBoundaryIs')}${rs.slice(1).map(r => anel(r, 'innerBoundaryIs')).join('')}</Polygon>`
  const geo = g => {
    if (!g) return ''
    switch (g.type) {
      case 'Point': return `<Point><coordinates>${g.coordinates[0]},${g.coordinates[1]}</coordinates></Point>`
      case 'LineString': return `<LineString><coordinates>${co(g.coordinates)}</coordinates></LineString>`
      case 'Polygon': return pol(g.coordinates)
      case 'MultiPoint': return `<MultiGeometry>${g.coordinates.map(c => geo({ type: 'Point', coordinates: c })).join('')}</MultiGeometry>`
      case 'MultiLineString': return `<MultiGeometry>${g.coordinates.map(c => geo({ type: 'LineString', coordinates: c })).join('')}</MultiGeometry>`
      case 'MultiPolygon': return `<MultiGeometry>${g.coordinates.map(pol).join('')}</MultiGeometry>`
      case 'GeometryCollection': return `<MultiGeometry>${g.geometries.map(geo).join('')}</MultiGeometry>`
      default: return ''
    }
  }
  const pm = fs.map(f => `<Placemark><name>${x(_wdTitulo(f.properties))}</name><ExtendedData>${Object.entries(f.properties).map(([k, v]) => `<Data name="${x(k)}"><value>${x(v)}</value></Data>`).join('')}</ExtendedData>${geo(f.geometry)}</Placemark>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(nome)}</name>\n${pm}\n</Document></kml>`
}
