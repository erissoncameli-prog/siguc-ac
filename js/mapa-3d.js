// ── SIGUC-AC · Mapa das UCs — relevo em 3D (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md) ──
// Peça trazida do DIMA (js/mapa-3d.js de lá, mesmo autor) e adaptada. Botão "3D" no alto do mapa
// e em Ferramentas: abre o enquadramento atual numa visão 3D por cima da área do mapa, com o
// terreno inclinável e girável e a imagem de satélite por cima. O mapa 2D (Leaflet) fica intacto
// por baixo; ao voltar, ele vai para onde o 3D estava.
//   • Biblioteca: MapLibre GL JS 5.6.0 (BSD-3-Clause), guardada em js/vendor (licença ao lado),
//     carregada só no 1º uso. Precisa de WebGL; sem ele a tela avisa.
//   • Altitude: Terrain Tiles (Mapzen, AWS Open Data, formato terrarium), aberta e sem cadastro;
//     o navegador pede só os ladrilhos da área (CSP: s3.amazonaws.com).
//   • Imagem: Esri World Imagery (a mesma da folha cartográfica; CSP: server.arcgisonline.com),
//     até o nível 17 — acima disso a Esri devolve quadros cinza na maior parte do Acre.
//   • Exagero do relevo 1× a 6× (o Acre é quase todo plano; sem exagero só a Serra do Divisor e
//     os vales encaixados aparecem). Altitude no cursor = terreno ÷ exagero (≈ 30 m, orientativa).
//   • Camadas desenhadas ligadas (catálogo único) vão por cima com a cor da 1ª linha da legenda;
//     Acre e municípios só contorno. A área da "Analisar área" vai junto.
// Zoom MapLibre = zoom Leaflet − 1 (ladrilhos de 512 px na conta da MapLibre).

const W3D_LIB = '../js/vendor/maplibre-gl-5.6.0'
const W3D_DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const W3D_SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const W3D_MAX_FEICOES = 20000
const _w3d = { carga: null, mapa: null, exagero: 2, sombra: true, camadas: true, mapa2d: null }
const _w3dToast = (m, t) => (typeof toast === 'function' ? toast(m, t) : console.warn(m))

function _w3dCarregar() {
  if (window.maplibregl) return Promise.resolve()
  if (_w3d.carga) return _w3d.carga
  _w3d.carga = new Promise((ok, falha) => {
    if (!document.querySelector(`link[href="${W3D_LIB}.css"]`)) { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = W3D_LIB + '.css'; document.head.appendChild(css) }
    const sc = document.createElement('script'); sc.src = W3D_LIB + '.js'
    sc.onload = () => window.maplibregl ? ok() : falha(new Error('MapLibre'))
    sc.onerror = () => { _w3d.carga = null; falha(new Error('MapLibre')) }
    document.head.appendChild(sc)
  })
  return _w3d.carga
}

function w3dSuportaWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch (e) { return false }
}

// Camadas desenhadas ligadas no 2D → GeoJSON com a cor da 1ª linha da legenda de cada uma
function w3dCamadas() {
  const out = []
  if (typeof MapaCatalogo === 'undefined') return out
  MapaCatalogo.lista({ ligadas: true }).forEach(d => {
    if (d.tipo === 'imagem' || d.tipo === 'temporaria') return
    let feats = []
    try { feats = MapaCatalogo.feicoes(d.id) } catch (e) { }
    feats = feats.filter(f => f && f.geometry)
    if (!feats.length) return
    let cor = '#FACC15'
    try { const l = d.legenda(); const x = (l || []).find(i => i && i.cor); if (x) cor = x.cor } catch (e) { }
    out.push({ id: d.id, nome: d.nome, cor, contorno: ['acre', 'municipios'].includes(d.id),
      gj: { type: 'FeatureCollection', features: feats.slice(0, W3D_MAX_FEICOES) } })
  })
  return out
}

async function w3dAbrir() {
  const mapa2d = (typeof mapaL !== 'undefined' && mapaL) || null
  if (!mapa2d) return
  if (!w3dSuportaWebGL()) { _w3dToast('Este navegador não tem WebGL ligado; a visão 3D precisa dele.', 'warning'); return }
  const cont = document.getElementById('wg'); if (!cont) return
  _w3d.mapa2d = mapa2d
  if (typeof medDesativar === 'function') medDesativar()
  let ov = document.getElementById('w3d')
  if (!ov) {
    ov = document.createElement('section')
    ov.id = 'w3d'; ov.className = 'w3d'; ov.setAttribute('aria-label', 'Relevo em 3D')
    ov.innerHTML = `<div class="w3d-mapa" id="w3d-mapa"></div>
      <div class="w3d-barra" role="toolbar" aria-label="Opções do 3D">
        <b>Relevo em 3D</b>
        <label class="w3d-ex">Exagero do relevo <input type="range" id="w3d-exagero" min="1" max="6" step="0.5" value="${_w3d.exagero}" aria-label="Exagero do relevo"><output id="w3d-exagero-v">${_w3d.exagero}×</output></label>
        <label class="w3d-chk"><input type="checkbox" id="w3d-sombra" ${_w3d.sombra ? 'checked' : ''}> Sombreamento</label>
        <label class="w3d-chk"><input type="checkbox" id="w3d-camadas" ${_w3d.camadas ? 'checked' : ''}> Camadas do mapa</label>
        <span class="w3d-alt" id="w3d-alt" aria-live="off">Altitude: passe o mouse no terreno</span>
        <button type="button" class="btn btn-primary btn-sm" id="w3d-fechar">Voltar ao mapa</button>
      </div>
      <p class="w3d-dica">Arraste para mover · botão direito (ou Ctrl) e arraste para inclinar e girar · rodinha para aproximar</p>
      <p class="w3d-fonte">Relevo: Terrain Tiles (Mapzen, AWS Open Data), ≈ 30 m, orientativo · Imagem: Esri World Imagery</p>`
    cont.appendChild(ov)
    ov.querySelector('#w3d-fechar').addEventListener('click', w3dFechar)
    ov.querySelector('#w3d-exagero').addEventListener('input', e => {
      _w3d.exagero = Number(e.target.value); ov.querySelector('#w3d-exagero-v').textContent = _w3d.exagero + '×'
      if (_w3d.mapa) _w3d.mapa.setTerrain({ source: 'dem', exaggeration: _w3d.exagero })
    })
    ov.querySelector('#w3d-sombra').addEventListener('change', e => { _w3d.sombra = e.target.checked; if (_w3d.mapa && _w3d.mapa.getLayer('sombra')) _w3d.mapa.setLayoutProperty('sombra', 'visibility', _w3d.sombra ? 'visible' : 'none') })
    ov.querySelector('#w3d-camadas').addEventListener('change', e => { _w3d.camadas = e.target.checked; _w3dVisCamadas() })
    // Esc em captura: sai do 3D antes de sair da tela cheia; só quando não há janela aberta por cima
    window.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || ov.hidden) return
      if (document.querySelector('.modal-overlay[style*="flex"], .mesa-ov:not(.mesa-gaveta):not([hidden])')) return
      e.stopImmediatePropagation(); e.preventDefault(); w3dFechar()
    }, true)
  }
  ov.hidden = false
  cont.classList.add('w3d-aberto')
  const status = ov.querySelector('#w3d-alt'); status.textContent = 'Carregando o 3D…'
  try { await _w3dCarregar() } catch (e) { ov.hidden = true; cont.classList.remove('w3d-aberto'); _w3dToast('Não foi possível carregar a visão 3D agora. Tente de novo.', 'error'); return }
  const c = mapa2d.getCenter()
  if (_w3d.mapa) { try { _w3d.mapa.remove() } catch (e) { } _w3d.mapa = null }
  let m
  try {
    m = new maplibregl.Map({
      container: 'w3d-mapa', center: [c.lng, c.lat], zoom: Math.max(1, mapa2d.getZoom() - 1), pitch: 60, bearing: -15, maxPitch: 85,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          sat: { type: 'raster', tiles: [W3D_SAT], tileSize: 256, maxzoom: 17, attribution: 'Esri World Imagery' },
          dem: { type: 'raster-dem', tiles: [W3D_DEM], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: 'Terrain Tiles: Mapzen, AWS Open Data' },
          demSombra: { type: 'raster-dem', tiles: [W3D_DEM], tileSize: 256, maxzoom: 15, encoding: 'terrarium' },
        },
        layers: [
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'sombra', type: 'hillshade', source: 'demSombra', layout: { visibility: _w3d.sombra ? 'visible' : 'none' }, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#0b1a12' } },
        ],
        terrain: { source: 'dem', exaggeration: _w3d.exagero },
        sky: {},
      },
    })
  } catch (e) {
    console.warn('[3D]', e); ov.hidden = true; cont.classList.remove('w3d-aberto')
    _w3dToast('Não foi possível abrir a visão 3D neste aparelho.', 'error'); return
  }
  _w3d.mapa = m
  m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
  m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
  m.on('load', () => { _w3dDesenharCamadas(m); status.textContent = 'Altitude: passe o mouse no terreno' })
  m.on('mousemove', e => {
    let alt = null
    try { alt = m.queryTerrainElevation(e.lngLat) } catch (er) { }
    if (alt == null) return
    const real = alt / (_w3d.exagero || 1)
    status.textContent = `Altitude: ${Math.round(real).toLocaleString('pt-BR')} m · ${e.lngLat.lat.toFixed(5)}°, ${e.lngLat.lng.toFixed(5)}°`
  })
  m.on('error', e => { if (/dem|terrarium|elevation/i.test(String(e?.error?.message || e?.sourceId || ''))) status.textContent = 'O servidor de relevo não respondeu agora; o terreno pode aparecer plano.' })
}

function _w3dDesenharCamadas(m) {
  const lista = w3dCamadas()
  lista.forEach((c, i) => {
    const src = 'cam' + i
    m.addSource(src, { type: 'geojson', data: c.gj })
    const poli = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]]
    const linha = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString']]]
    const ponto = ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]]
    if (!c.contorno) m.addLayer({ id: src + '-f', type: 'fill', source: src, filter: poli, paint: { 'fill-color': c.cor, 'fill-opacity': 0.18 }, metadata: { w3d: 1 } })
    m.addLayer({ id: src + '-l', type: 'line', source: src, filter: linha, paint: { 'line-color': c.cor, 'line-width': 2 }, metadata: { w3d: 1 } })
    m.addLayer({ id: src + '-p', type: 'circle', source: src, filter: ponto, paint: { 'circle-radius': 5, 'circle-color': c.cor, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 }, metadata: { w3d: 1 } })
  })
  if (typeof _wan !== 'undefined' && _wan && _wan.area) {
    m.addSource('analise', { type: 'geojson', data: _wan.area })
    m.addLayer({ id: 'analise', type: 'line', source: 'analise', paint: { 'line-color': '#FACC15', 'line-width': 3 }, metadata: { w3d: 1 } })
  }
  _w3d.nCamadas = lista.length
  _w3dVisCamadas()
}

function _w3dVisCamadas() {
  const m = _w3d.mapa; if (!m || !m.getStyle()) return
  m.getStyle().layers.filter(l => l.metadata && l.metadata.w3d).forEach(l => m.setLayoutProperty(l.id, 'visibility', _w3d.camadas ? 'visible' : 'none'))
}

function w3dFechar() {
  const ov = document.getElementById('w3d'); if (!ov || ov.hidden) return
  const m2 = _w3d.mapa2d
  if (_w3d.mapa) {
    try { const c = _w3d.mapa.getCenter(); if (m2) m2.setView([c.lat, c.lng], Math.round(_w3d.mapa.getZoom() + 1), { animate: false }) } catch (e) { }
    try { _w3d.mapa.remove() } catch (e) { }
    _w3d.mapa = null
  }
  ov.hidden = true
  document.getElementById('wg')?.classList.remove('w3d-aberto')
  if (m2) setTimeout(() => m2.invalidateSize(), 50)
  document.getElementById('btn-3d')?.focus()
}
