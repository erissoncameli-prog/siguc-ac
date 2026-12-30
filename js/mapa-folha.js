// ── SIGUC-AC · Folha cartográfica (WebGIS, etapa 5) ──────────────────
// Fonte ÚNICA da folha de mapa impressa (decisão D3 do plano
// docs/mapa-ucs/plano-webgis.md). A folha inteira é UM SVG em milímetros
// (A4 ou A3, deitada ou em pé), com os 16 elementos de um mapa
// profissional: timbre, título, moldura dupla, grade UTM e graus rotulada,
// norte, escala gráfica e numérica, referência espacial, localização (Acre
// no Brasil e a área no Acre), legenda e fontes GERADAS do que foi
// desenhado, notas, elaboração, coordenada do centro e paginação. Nenhum
// texto abaixo de 6 pt.
//
// O mesmo SVG serve a prévia na tela e o PDF: o PDF é VETORIAL (svg2pdf.js
// sobre o jsPDF já vendorizado) — linhas e texto nítidos em qualquer zoom e
// texto pesquisável; só o fundo e as camadas de imagem são raster, montados
// a partir dos ladrilhos (Esri, OSM, PRODES…) num canvas. Nada sai do
// navegador: o mapa pode ter dado de propriedade.
//
// Desenho baseado no Carta.mapa do Mapa Interativo do DIMA (mesmo autor).
// Depende de: proj4 (grade UTM; sem ele a folha sai sem grade e diz isso),
// turf (recorte; opcional), Leaflet + MapaCatalogo (para ler o mapa).

const FOLHA_FONTE = "DMSans, 'DM Sans', Arial, sans-serif"
const FOLHA_PT = 25.4 / 72                         // mm por ponto tipográfico
const FOLHA_LETRA_MIN_PT = 6                       // nenhum texto abaixo disso
const FOLHA_FORMATOS = { A4: [297, 210], A3: [420, 297] }   // deitada; em pé = troca
const FOLHA_COR = { tinta: '#111827', texto: '#1F2937', suave: '#4B5563', fraco: '#6B7280', linha: '#9CA3AF', marca: '#1F4E2C', destaque: '#DC2626' }
const FOLHA_MAX_FEICOES = 12000

// Fundos que podem entrar na folha (o servidor libera a leitura da imagem).
// O Google da tela não libera: satélite/híbrido viram Esri, ruas vira OSM.
const FOLHA_FUNDOS = {
  esri: { nome: 'Esri World Imagery (Esri, Maxar, Earthstar Geographics)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxZ: 18, cor: '#1B2A22' },
  osm: { nome: 'OpenStreetMap (colaboradores OSM, ODbL)', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxZ: 19, cor: '#F2EFE9' },
  topo: { nome: 'Esri World Topo Map', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', maxZ: 19, cor: '#F2EFE9' },
  relevo: { nome: 'Esri World Shaded Relief', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', maxZ: 13, cor: '#F2EFE9' },
  claro: { nome: 'Esri World Light Gray Base', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', maxZ: 16, cor: '#EEF0EE' },
  natgeo: { nome: 'Esri National Geographic World Map', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}', maxZ: 16, cor: '#F2EFE9' },
}
// modo do fundo na tela (pages/mapa.html, MODOS_MAPA) → fundo da folha
const FOLHA_FUNDO_DA_TELA = { satelite: 'esri', hibrido: 'esri', ruas: 'osm', topo: 'topo', relevo: 'relevo', osm: 'osm', claro: 'claro', natgeo: 'natgeo' }

// Pasta data/ a partir deste arquivo (vale na página e nos testes)
const _FOLHA_DADOS = (() => {
  try { const s = document.currentScript && document.currentScript.src; if (s) return new URL('../data/', s).href } catch (e) {}
  return '../data/'
})()

const _folPt = pt => +(pt * FOLHA_PT).toFixed(3)
function _folEsc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) }
function _folSemTags(s) { const d = document.createElement('div'); d.innerHTML = String(s ?? ''); return (d.textContent || '').replace(/\s+/g, ' ').trim() }
const _folN = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _folF = v => +v.toFixed(2)

// ── Medida de texto (para quebrar linhas dentro da folha) ─────────────
let _folCtx = null
function _folLargura(txt, pt, negrito) {
  const mm = _folPt(pt)
  try {
    if (!_folCtx) _folCtx = document.createElement('canvas').getContext('2d')
    _folCtx.font = `${negrito ? '700 ' : ''}100px 'DM Sans', Arial, sans-serif`
    return _folCtx.measureText(String(txt)).width / 100 * mm
  } catch (e) { return String(txt).length * mm * 0.54 }
}
function folQuebrar(txt, larguraMm, pt, negrito) {
  const linhas = []
  String(txt ?? '').split('\n').forEach(par => {
    let atual = ''
    par.split(/\s+/).filter(Boolean).forEach(p => {
      const t = atual ? atual + ' ' + p : p
      if (_folLargura(t, pt, negrito) <= larguraMm || !atual) atual = t
      else { linhas.push(atual); atual = p }
    })
    linhas.push(atual)
  })
  return linhas
}
function _folTexto(x, y, txt, pt, { cor = FOLHA_COR.texto, negrito, ancora, girar } = {}) {
  const tr = girar ? ` transform="rotate(${girar} ${_folF(x)} ${_folF(y)})"` : ''
  return `<text x="${_folF(x)}" y="${_folF(y)}" font-family="${FOLHA_FONTE}" font-size="${_folPt(Math.max(pt, FOLHA_LETRA_MIN_PT))}"`
    + ` font-weight="${negrito ? 'bold' : 'normal'}"${ancora ? ` text-anchor="${ancora}"` : ''} fill="${cor}"${tr}>${_folEsc(txt)}</text>`
}
// Bloco de texto quebrado; devolve { svg, altura }
function _folParagrafo(x, y, txt, larguraMm, pt, opts = {}) {
  const linhas = folQuebrar(txt, larguraMm, pt, opts.negrito)
  const passo = _folPt(pt) * 1.32
  let svg = ''
  linhas.forEach((l, i) => { svg += _folTexto(x, y + passo * (i + 0.8), l, pt, opts) })
  return { svg, altura: passo * linhas.length }
}

// ── Projeção (Web Mercator normalizado 0..1, a mesma dos ladrilhos) ───
const _mx = lon => (lon + 180) / 360
const _my = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
const _lonDe = x => x * 360 - 180
const _latDe = y => { const n = Math.PI - 2 * Math.PI * y; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))) }

// bbox [w,s,e,n] (graus) → vista com a proporção do quadro (mm). Expande
// o lado curto: tudo o que estava na tela continua dentro.
function folVista(bbox, W, H, margem = 0) {
  const x0 = _mx(bbox[0]), x1 = _mx(bbox[2]), y0 = _my(bbox[3]), y1 = _my(bbox[1])
  let dx = Math.max(x1 - x0, 1e-8) * (1 + margem * 2), dy = Math.max(y1 - y0, 1e-8) * (1 + margem * 2)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  if (dx / dy > W / H) dy = dx * H / W; else dx = dy * W / H
  return { x0: cx - dx / 2, y0: cy - dy / 2, dx, dy, W, H }
}
const _folPx = (v, lon, lat) => [(_mx(lon) - v.x0) / v.dx * v.W, (_my(lat) - v.y0) / v.dy * v.H]
function folVistaBbox(v) { return [_lonDe(v.x0), _latDe(v.y0 + v.dy), _lonDe(v.x0 + v.dx), _latDe(v.y0)] }
// metros no terreno por mm de folha, na latitude do centro
function folMetrosPorMm(v) {
  const lat = _latDe(v.y0 + v.dy / 2)
  return v.dx * 40075016.686 * Math.cos(lat * Math.PI / 180) / v.W
}
// 1:N arredondado para um número "redondo" de 2 algarismos
function folEscalaNumerica(v) {
  const den = folMetrosPorMm(v) * 1000
  const p = Math.pow(10, Math.floor(Math.log10(den)) - 1)
  return Math.round(den / p) * p
}

// ── Coordenadas em texto ──────────────────────────────────────────────
function folGrausTexto(lat, lon) {
  const dms = (v, pos, neg) => {
    const a = Math.abs(v), g = Math.floor(a), mf = (a - g) * 60, m = Math.floor(mf), s = Math.round((mf - m) * 60)
    const [gg, mm, ss] = s === 60 ? (m + 1 === 60 ? [g + 1, 0, 0] : [g, m + 1, 0]) : [g, m, s]
    return `${gg}°${String(mm).padStart(2, '0')}'${String(ss).padStart(2, '0')}" ${v < 0 ? neg : pos}`
  }
  return `${dms(lat, 'N', 'S')} · ${dms(lon, 'L', 'O')}`
}
const _folUtmDef = z => `+proj=utm +zone=${z} +south +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs`
const folZonaUtm = lon => Math.floor((Number(lon) + 180) / 6) + 1
function folUtmTexto(lat, lon) {
  if (typeof proj4 !== 'function') return null
  const z = folZonaUtm(lon)
  const [e, n] = proj4('EPSG:4326', _folUtmDef(z), [lon, lat])
  return `UTM ${z}S · ${_folN(Math.round(e))} E · ${_folN(Math.round(n))} N`
}

// ── Ladrilhos → imagem (canvas) ───────────────────────────────────────
const _folImgCache = new Map()
function _folImg(url) {
  if (_folImgCache.has(url)) return _folImgCache.get(url)
  const p = new Promise(res => {
    const i = new Image(); i.crossOrigin = 'anonymous'
    const t = setTimeout(() => res(null), 15000)
    i.onload = () => { clearTimeout(t); res(i) }
    i.onerror = () => { clearTimeout(t); res(null) }
    i.src = url
  })
  _folImgCache.set(url, p)
  p.then(img => { if (!img) _folImgCache.delete(url) })
  return p
}
// v em mm; ppm = pixels por mm da imagem. fonte(x,y,z) → endereço do ladrilho.
// Devolve dataURL ou null (nenhum ladrilho, ou o servidor não liberou a leitura).
// `tinta`: repinta o que veio numa cor só, como a camada faz na tela
async function folQuadroTiles(v, fonte, { maxZ = 18, cor = null, tinta = null, formato = 'image/jpeg', ppm = 6 } = {}) {
  const W = Math.round(v.W * ppm), H = Math.round(v.H * ppm)
  let z = Math.ceil(Math.log2(W / (v.dx * 256)))
  z = Math.max(2, Math.min(maxZ, z))
  const faixa = zz => { const n = 2 ** zz; return [Math.floor(v.x0 * n), Math.floor((v.x0 + v.dx) * n), Math.floor(v.y0 * n), Math.floor((v.y0 + v.dy) * n), n] }
  let [tx0, tx1, ty0, ty1, n] = faixa(z)
  while ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 120 && z > 2) { z--; [tx0, tx1, ty0, ty1, n] = faixa(z) }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')
  if (cor) { ctx.fillStyle = cor; ctx.fillRect(0, 0, W, H) }
  const pedidos = []
  for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
    if (y < 0 || y >= n) continue
    let url = null
    try { url = fonte(((x % n) + n) % n, y, z) } catch (e) {}
    if (url) pedidos.push(_folImg(url).then(img => ({ img, x, y })))
  }
  let ok = 0
  for (const { img, x, y } of await Promise.all(pedidos)) {
    if (!img) continue
    ok++
    const a = (x / n - v.x0) / v.dx * W, b = (y / n - v.y0) / v.dy * H, w = (1 / n) / v.dx * W, h = (1 / n) / v.dy * H
    ctx.drawImage(img, a, b, w + 0.6, h + 0.6)
  }
  if (!ok) return null
  if (tinta) { ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = tinta; ctx.fillRect(0, 0, W, H) }
  try { return cv.toDataURL(formato, 0.84) } catch (e) { return null }   // sem CORS: canvas contaminado
}
function folFonteUrl(modelo, sub = ['a', 'b', 'c']) {
  return (x, y, z) => modelo.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{s}', sub[(x + y) % sub.length])
}
// Endereço de um ladrilho de uma camada do Leaflet em qualquer zoom (troca
// o zoom interno por um instante — o Leaflet monta o endereço pelo da tela).
function folFonteLeaflet(l) {
  return (x, y, z) => {
    const c = L.point(x, y); c.z = z
    const antes = l._tileZoom
    l._tileZoom = z
    try { return l.getTileUrl(c) } finally { l._tileZoom = antes }
  }
}

// ── Geometria → caminho SVG (mm), simplificado a 0,12 mm ──────────────
function _folAnel(v, r, fechar) {
  let s = '', ux = null, uy = null, n = 0
  for (let i = 0; i < r.length; i++) {
    const [a, b] = _folPx(v, r[i][0], r[i][1])
    if (ux !== null && i < r.length - 1 && Math.abs(a - ux) + Math.abs(b - uy) < 0.12) continue
    s += (n ? 'L' : 'M') + a.toFixed(2) + ' ' + b.toFixed(2); ux = a; uy = b; n++
  }
  return n > 1 ? s + (fechar ? 'Z' : '') : ''
}
function folCaminho(v, g) {
  if (!g) return ''
  switch (g.type) {
    case 'Polygon': return g.coordinates.map(r => _folAnel(v, r, true)).join('')
    case 'MultiPolygon': return g.coordinates.map(p => p.map(r => _folAnel(v, r, true)).join('')).join('')
    case 'LineString': return _folAnel(v, g.coordinates, false)
    case 'MultiLineString': return g.coordinates.map(r => _folAnel(v, r, false)).join('')
    case 'GeometryCollection': return g.geometries.map(x => folCaminho(v, x)).join('')
    default: return ''
  }
}
// Recorta pelo quadro (com folga): o que está fora não pesa no PDF.
function _folRecortar(v, g) {
  if (!g || typeof turf === 'undefined' || !turf.bboxClip || /Point/.test(g.type)) return g
  const fx = v.dx * 0.02, fy = v.dy * 0.02
  const bb = [_lonDe(v.x0 - fx), _latDe(v.y0 + v.dy + fy), _lonDe(v.x0 + v.dx + fx), _latDe(v.y0 - fy)]
  try {
    if (g.type === 'GeometryCollection') return { type: 'GeometryCollection', geometries: g.geometries.map(x => _folRecortar(v, x)).filter(Boolean) }
    const r = turf.bboxClip({ type: 'Feature', properties: {}, geometry: g }, bb).geometry
    const vazio = !r || !r.coordinates || !r.coordinates.length || (r.type.startsWith('Multi') && r.coordinates.every(p => !p.length))
    return vazio ? null : r
  } catch (e) { return g }
}

// ── Ler o mapa: o que está desenhado, pelo catálogo ───────────────────
const _folPxMm = 0.24   // 1 px de traço na tela ≈ 0,24 mm na folha
function _folCorMarcador(l) {
  if (l.options?.corFolha) return l.options.corFolha      // a cor da legenda, quando o ícone tem várias
  const html = l.options?.icon?.options?.html || ''
  const m = String(html).match(/(?:background(?:-color)?|fill|color)\s*[:=]\s*["']?(#[0-9a-f]{3,8}|rgb\([^)]+\))/i)
  return m ? m[1] : '#1D4ED8'
}
function _folFolhasLeaflet(l, out) {
  if (!l) return
  if (typeof l.eachLayer === 'function' && !(l instanceof L.Path)) { l.eachLayer(f => _folFolhasLeaflet(f, out)); return }
  out.push(l)
}
// Uma camada do Leaflet → desenho {tipo, geom, estilo}
function folDesenhoDeLeaflet(l) {
  const o = l.options || {}
  let gj = null
  try { gj = l.toGeoJSON() } catch (e) { return null }
  const geom = gj && (gj.geometry || gj)
  if (!geom) return null
  if (l instanceof L.CircleMarker || l instanceof L.Circle) {
    return { tipo: 'ponto', geom, cor: o.color || '#1D4ED8', preenchimento: o.fillColor || o.color || '#1D4ED8', opacidade: o.fillOpacity ?? 0.9,
      raio: Math.max(o.raioMinFolha ?? 0.7, (o.radius || 5) * _folPxMm), espessura: o.stroke === false ? 0 : Math.max(0.12, (o.weight ?? 1) * _folPxMm) }
  }
  if (l instanceof L.Marker) return { tipo: 'ponto', geom, cor: '#FFFFFF', preenchimento: _folCorMarcador(l), opacidade: 1, raio: 1.4, espessura: 0.3 }
  if (!(l instanceof L.Path)) return null
  const poligono = l instanceof L.Polygon
  return {
    tipo: poligono ? 'area' : 'linha', geom,
    cor: o.stroke === false ? 'none' : (o.color || '#3388FF'),
    preenchimento: poligono && o.fill !== false ? (o.fillColor || o.color || '#3388FF') : 'none',
    opacidade: o.fillOpacity ?? 0.2, opacidadeTraco: o.opacity ?? 1,
    espessura: o.stroke === false ? 0 : Math.max(0.12, (o.weight ?? 3) * _folPxMm),
    tracejado: o.dashArray && o.dashArray !== 'none' ? String(o.dashArray).split(/[ ,]+/).map(x => (Number(x) || 0) * _folPxMm).filter(x => x > 0).join(' ') : null,
  }
}
// Percorre o catálogo: só o que está ligado, desenhado e dentro do recorte.
// Devolve { grupos:[{def, desenhos:[…], cores:Set}], imagens:[{def, camada}], n, cortado }
function folLerMapa(bbox, { mapa } = {}) {
  const out = { grupos: [], imagens: [], n: 0, cortado: false }
  if (typeof MapaCatalogo === 'undefined' || typeof L === 'undefined') return out
  const b = L.latLngBounds([bbox[1], bbox[0]], [bbox[3], bbox[2]])
  const dentro = l => { try { return l.getBounds ? b.intersects(l.getBounds()) : b.contains(l.getLatLng()) } catch (e) { return false } }
  MapaCatalogo.lista({ ligadas: true }).forEach(def => {
    const camadas = MapaCatalogo.camadasLeaflet(def.id)
    // temporária feita só de imagem (a foto e o PRODES da Linha do Tempo) entra como imagem
    if (def.tipo === 'imagem' || (def.tipo === 'temporaria' && camadas.length && camadas.every(l => l instanceof L.TileLayer))) {
      camadas.forEach(l => { if (l instanceof L.TileLayer && (l.options.opacity ?? 1) > 0) out.imagens.push({ def, camada: l }) })
      return
    }
    const g = { def, desenhos: [], cores: new Set() }
    const folhas = []
    camadas.forEach(l => _folFolhasLeaflet(l, folhas))
    for (const l of folhas) {
      if (mapa && !mapa.hasLayer(l) && !(l._map)) continue
      if (!dentro(l)) continue
      if (++out.n > FOLHA_MAX_FEICOES) { out.cortado = true; break }
      const d = folDesenhoDeLeaflet(l)
      if (!d) continue
      // altura do painel do Leaflet onde a camada mora: a folha empilha na mesma ordem da tela
      if (g.z === undefined) { try { g.z = parseInt(getComputedStyle(l.getPane()).zIndex, 10) || 0 } catch (e) { g.z = 0 } }
      g.desenhos.push(d)
      ;[d.cor, d.preenchimento].forEach(c => { if (c && c !== 'none') g.cores.add(String(c).toLowerCase()) })
    }
    if (g.desenhos.length) out.grupos.push(g)
  })
  return out
}

function _folDesenhoSVG(v, d) {
  if (d.tipo === 'ponto') {
    const lista = d.geom.type === 'Point' ? [d.geom.coordinates] : d.geom.type === 'MultiPoint' ? d.geom.coordinates : []
    return lista.map(([lo, la]) => {
      const [a, b] = _folPx(v, lo, la)
      if (a < -d.raio || b < -d.raio || a > v.W + d.raio || b > v.H + d.raio) return ''
      return `<circle cx="${a.toFixed(2)}" cy="${b.toFixed(2)}" r="${_folF(d.raio)}" fill="${d.preenchimento}" fill-opacity="${d.opacidade}" stroke="${d.cor}" stroke-width="${_folF(d.espessura)}"/>`
    }).join('')
  }
  const path = folCaminho(v, _folRecortar(v, d.geom))
  if (!path) return ''
  return `<path d="${path}" fill="${d.tipo === 'linha' ? 'none' : d.preenchimento}" fill-opacity="${d.opacidade}" fill-rule="evenodd"`
    + ` stroke="${d.cor}" stroke-opacity="${d.opacidadeTraco ?? 1}" stroke-width="${_folF(d.espessura)}" stroke-linejoin="round"${d.tracejado ? ` stroke-dasharray="${d.tracejado}"` : ''}/>`
}

// ── Legenda gerada do desenho ─────────────────────────────────────────
// Só entra a camada que tem desenho no quadro (ou imagem que entrou). Dentro
// da camada, a classe entra se a cor dela foi usada; se nenhuma classe casa
// pela cor (cor calculada de outro jeito), entram todas — nunca some tudo.
const _folTituloCamada = id => { const d = typeof MapaCatalogo !== 'undefined' && MapaCatalogo.obter(id); return d ? d.titulo || d.nome : '' }
// Medida de um item da legenda por extenso curto: 1.444.770 ha → "1,44 mi ha"; contagem → "1.234".
function folMedida(it) {
  const v = Number(it && it.valor); if (!v || !Number.isFinite(v)) return ''
  const f = (n, d) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
  if (it.unidade !== 'ha') return f(v, 0)
  return v >= 999500 ? f(v / 1e6, 2) + ' mi ha' : v >= 1000 ? f(v / 1e3, v < 99950 ? 1 : 0) + ' mil ha' : f(v, 0) + ' ha'
}
function folLegendaDoDesenho(lido, imagensOk) {
  const itens = []
  const add = (def, lista) => (lista || []).filter(Boolean).forEach(it => itens.push({ ...it, camada: def.id, label: _folSemTags(it.label) }))
  lido.grupos.forEach(g => {
    let leg = []
    try { leg = g.def.legenda() || [] } catch (e) {}
    if (!leg.length) { add(g.def, [{ simbolo: 'rect', cor: [...g.cores][0] || '#6B7280', label: g.def.nome }]); return }
    const casam = leg.filter(it => it.simbolo === 'degrade' || (it.cor && g.cores.has(String(it.cor).toLowerCase())))
    add(g.def, casam.length ? casam : leg)
  })
  ;(imagensOk || []).forEach(def => { let leg = []; try { leg = def.legenda() || [] } catch (e) {} ; add(def, leg.length ? leg : [{ simbolo: 'rect', cor: '#9CA3AF', label: def.nome }]) })
  const vistos = new Set()
  return itens.filter(it => { const k = it.label + '|' + (it.cor || '') + '|' + it.simbolo; if (vistos.has(k)) return false; vistos.add(k); return true })
}
// Cor de traço que aparece sobre papel (ou mapa base claro): a mesma cor, escurecida só o que falta
// para o contraste mínimo com o branco. O amarelo da APA some no branco; as outras não mudam.
function folCorNoPapel(hex, min = 2) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return hex
  const rgb = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16))
  const lum = c => c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  let c = rgb, k = 1
  while (1.05 / (lum(c) + 0.05) < min && k > 0.1) { k -= 0.04; c = rgb.map(v => Math.round(v * k)) }
  return k === 1 ? hex : '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
}

function _folSimbolo(x, y, it) {
  const c = it.cor || '#888888', o = it.opacidade != null ? Math.max(it.opacidade, 0.25) : 0.6
  if (it.simbolo === 'circle') return `<circle cx="${_folF(x + 3)}" cy="${_folF(y)}" r="1.4" fill="${c}" fill-opacity="${o}" stroke="${c}" stroke-width="0.3"/>`
  if (it.simbolo === 'line') return (it.halo ? `<line x1="${_folF(x)}" y1="${_folF(y)}" x2="${_folF(x + 6)}" y2="${_folF(y)}" stroke="${it.halo}" stroke-width="1.2"/>` : '') + `<line x1="${_folF(x)}" y1="${_folF(y)}" x2="${_folF(x + 6)}" y2="${_folF(y)}" stroke="${c}" stroke-width="0.6"${it.dash ? ' stroke-dasharray="1 0.7"' : ''}/>`
  if (it.simbolo === 'degrade') {
    const cores = it.cores || ['#EEEEEE', '#333333'], N = 12
    let s = ''
    for (let i = 0; i < N; i++) s += `<rect x="${_folF(x + i * 6 / N)}" y="${_folF(y - 1.6)}" width="${_folF(6 / N + 0.05)}" height="3.2" fill="${cores[Math.round(i / (N - 1) * (cores.length - 1))]}"/>`
    return s
  }
  const borda = folCorNoPapel(it.somente_borda ? c : (it.cor_borda || c))
  return `<rect x="${_folF(x)}" y="${_folF(y - 1.6)}" width="6" height="3.2" rx="0.4" fill="${it.somente_borda ? 'none' : c}" fill-opacity="${o}" stroke="${borda}" stroke-width="0.35"${it.dash ? ' stroke-dasharray="0.8 0.5"' : ''}/>`
}

// ── Grade UTM (linhas) + rótulos E/N fora do mapa + marcas em graus ───
const _folPassoRedondo = (span, alvo) => {
  const bruto = span / alvo, p = 10 ** Math.floor(Math.log10(bruto)), r = bruto / p
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p
}
const _FOL_PASSOS_GRAU = [5, 2, 1, 0.5, 1 / 4, 1 / 6, 1 / 12, 1 / 30, 1 / 60, 1 / 120, 1 / 360]
function _folGrauRotulo(v, pos, neg) {
  const a = Math.abs(v), g = Math.floor(a + 1e-9), m = Math.round((a - g) * 60 * 60) / 60
  const mm = Math.floor(m + 1e-9), ss = Math.round((m - mm) * 60)
  return `${g}°${mm || ss ? String(mm).padStart(2, '0') + "'" : ''}${ss ? String(ss).padStart(2, '0') + '"' : ''}${v < 0 ? neg : v > 0 ? pos : ''}`
}
// x0,y0 = canto do mapa na folha; faixa = largura da faixa de rótulos
function _folGrade(v, x0, y0, faixa) {
  const r = { linhas: '', rotulos: '', zona: null }
  const pt = 6
  const [lon0, lat0, lon1, lat1] = folVistaBbox(v)
  // graus: marcas curtas na borda de baixo (longitude) e da direita (latitude)
  const passoG = span => _FOL_PASSOS_GRAU.reduce((a, b) => (span / b <= 6 && span / b >= (span / a <= 6 ? span / a : 0) ? b : a), _FOL_PASSOS_GRAU[0])
  const pgLon = passoG(lon1 - lon0), pgLat = passoG(lat1 - lat0)
  for (let lo = Math.ceil(lon0 / pgLon) * pgLon; lo <= lon1; lo += pgLon) {
    const [a] = _folPx(v, lo, lat0)
    if (a < 4 || a > v.W - 4) continue
    r.rotulos += `<line x1="${_folF(x0 + a)}" y1="${_folF(y0 + v.H)}" x2="${_folF(x0 + a)}" y2="${_folF(y0 + v.H + 1.2)}" stroke="${FOLHA_COR.tinta}" stroke-width="0.25"/>`
      + _folTexto(x0 + a, y0 + v.H + faixa - 1.2, _folGrauRotulo(lo, 'L', 'O'), pt, { ancora: 'middle', cor: FOLHA_COR.suave })
  }
  for (let la = Math.ceil(lat0 / pgLat) * pgLat; la <= lat1; la += pgLat) {
    const [, b] = _folPx(v, lon1, la)
    if (b < 4 || b > v.H - 4) continue
    r.rotulos += `<line x1="${_folF(x0 + v.W)}" y1="${_folF(y0 + b)}" x2="${_folF(x0 + v.W + 1.2)}" y2="${_folF(y0 + b)}" stroke="${FOLHA_COR.tinta}" stroke-width="0.25"/>`
      + _folTexto(x0 + v.W + 1.6, y0 + b, _folGrauRotulo(la, 'N', 'S'), pt, { ancora: 'middle', cor: FOLHA_COR.suave, girar: 90 })   // girado 90°, a letra cresce para fora
  }
  // recorte largo (mais de 4° de longitude, ex. o Acre inteiro) atravessa fusos UTM: a grade em metros
  // daria leste negativo ("-0 E"); aí a grade é a de graus (meridianos e paralelos)
  if (lon1 - lon0 > 4 || typeof proj4 !== 'function') {
    const cam = pts => pts.map((p, i) => (i ? 'L' : 'M') + _folF(x0 + p[0]) + ' ' + _folF(y0 + p[1])).join('')
    for (let lo = Math.ceil(lon0 / pgLon) * pgLon; lo <= lon1; lo += pgLon) r.linhas += `<path d="${cam([_folPx(v, lo, lat0), _folPx(v, lo, lat1)])}"/>`
    for (let la = Math.ceil(lat0 / pgLat) * pgLat; la <= lat1; la += pgLat) r.linhas += `<path d="${cam([_folPx(v, lon0, la), _folPx(v, lon1, la)])}"/>`
    r.graus = true
    return r
  }
  const z = folZonaUtm((lon0 + lon1) / 2), def = _folUtmDef(z)
  r.zona = z
  const para = (lo, la) => proj4('EPSG:4326', def, [lo, la]), de = (e, n) => proj4(def, 'EPSG:4326', [e, n])
  const cantos = [para(lon0, lat0), para(lon1, lat0), para(lon0, lat1), para(lon1, lat1)]
  const eMin = Math.min(...cantos.map(c => c[0])), eMax = Math.max(...cantos.map(c => c[0]))
  const nMin = Math.min(...cantos.map(c => c[1])), nMax = Math.max(...cantos.map(c => c[1]))
  const passo = _folPassoRedondo(Math.max(eMax - eMin, nMax - nMin), Math.max(3, Math.round(Math.max(v.W, v.H) / 45)))
  const caminho = pts => pts.map((p, i) => (i ? 'L' : 'M') + _folF(x0 + p[0]) + ' ' + _folF(y0 + p[1])).join('')
  for (let e = Math.ceil(eMin / passo) * passo; e <= eMax; e += passo) {
    const pts = []; for (let k = 0; k <= 16; k++) { const [lo, la] = de(e, nMin + (nMax - nMin) * k / 16); pts.push(_folPx(v, lo, la)) }
    r.linhas += `<path d="${caminho(pts)}"/>`
    const topo = pts.reduce((a, b) => (Math.abs(b[1]) < Math.abs(a[1]) ? b : a))
    if (topo[0] > 8 && topo[0] < v.W - 8) r.rotulos += _folTexto(x0 + topo[0], y0 - 1.6, `${_folN(e)} E`, pt, { ancora: 'middle', cor: FOLHA_COR.suave })
  }
  for (let n = Math.ceil(nMin / passo) * passo; n <= nMax; n += passo) {
    const pts = []; for (let k = 0; k <= 16; k++) { const [lo, la] = de(eMin + (eMax - eMin) * k / 16, n); pts.push(_folPx(v, lo, la)) }
    r.linhas += `<path d="${caminho(pts)}"/>`
    const esq = pts.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a))
    if (esq[1] > 10 && esq[1] < v.H - 10) r.rotulos += _folTexto(x0 - 1.6, y0 + esq[1], `${_folN(n)} N`, pt, { ancora: 'middle', cor: FOLHA_COR.suave, girar: -90 })
  }
  return r
}

// ── Norte e escala ────────────────────────────────────────────────────
function _folNorte(x, y, s = 9) {
  return `<g aria-label="Norte"><path d="M${_folF(x)} ${_folF(y)} L${_folF(x + s * 0.32)} ${_folF(y + s)} L${_folF(x)} ${_folF(y + s * 0.78)} Z" fill="${FOLHA_COR.tinta}"/>`
    + `<path d="M${_folF(x)} ${_folF(y)} L${_folF(x - s * 0.32)} ${_folF(y + s)} L${_folF(x)} ${_folF(y + s * 0.78)} Z" fill="#FFFFFF" stroke="${FOLHA_COR.tinta}" stroke-width="0.25"/>`
    + _folTexto(x, y + s + _folPt(8) + 0.4, 'N', 8, { ancora: 'middle', negrito: true, cor: FOLHA_COR.tinta }) + '</g>'
}
function _folEscala(x, y, larguraMax, v, formato) {
  const mPorMm = folMetrosPorMm(v)
  const alvo = mPorMm * larguraMax * 0.8
  const p = 10 ** Math.floor(Math.log10(alvo)), r = alvo / p
  const total = (r < 2 ? 1 : r < 5 ? 2 : 5) * p
  const w = total / mPorMm, q = w / 4
  const km = total >= 1000
  const rot = m => km ? _folN(m / 1000, (m / 1000) % 1 ? 1 : 0) : _folN(m)
  let s = ''
  for (let i = 0; i < 4; i++) s += `<rect x="${_folF(x + i * q)}" y="${_folF(y)}" width="${_folF(q)}" height="1.2" fill="${i % 2 ? '#FFFFFF' : FOLHA_COR.tinta}" stroke="${FOLHA_COR.tinta}" stroke-width="0.2"/>`
  s += _folTexto(x, y - 0.8, '0', 6, { ancora: 'middle', cor: FOLHA_COR.texto })
    + _folTexto(x + w / 2, y - 0.8, rot(total / 2), 6, { ancora: 'middle', cor: FOLHA_COR.texto })
    + _folTexto(x + w, y - 0.8, rot(total), 6, { ancora: 'middle', cor: FOLHA_COR.texto })
    + _folTexto(x + w + 2.4, y + 1.1, km ? 'km' : 'm', 6, { cor: FOLHA_COR.texto })
  const den = folEscalaNumerica(v)
  s += _folTexto(x - 0.5, y + 1.2 + _folPt(7.5) * 1.5, `Escala 1:${_folN(den)}`, 7.5, { negrito: true, cor: FOLHA_COR.tinta })
  const nota = _folParagrafo(x - 0.5, y + 1.2 + _folPt(7.5) * 1.8, `A escala numérica vale para a folha ${formato} impressa a 100% (sem "ajustar à página"); a gráfica vale sempre.`, larguraMax + 6, 6, { cor: FOLHA_COR.fraco })
  return { svg: `<g aria-label="Escala gráfica e numérica">${s}${nota.svg}</g>`, altura: 1.2 + _folPt(7.5) * 1.8 + nota.altura, denominador: den, metros: total }
}

// ── Localização: Acre no Brasil + a área no Acre ──────────────────────
let _folBaseLoc = null
async function folCarregarLocalizacao() {
  if (_folBaseLoc) return _folBaseLoc
  const ler = async n => { try { const r = await fetch(_FOLHA_DADOS + n); return r.ok ? await r.json() : null } catch (e) { return null } }
  const [brasil, acre] = await Promise.all([ler('brasil_contorno.geojson'), ler('acre_estado.geojson')])
  _folBaseLoc = { brasil, acre }
  return _folBaseLoc
}
const _folGeoms = gj => (gj?.features || []).map(f => f.geometry).filter(Boolean)
function _folBboxGeoms(geoms) {
  let b = [Infinity, Infinity, -Infinity, -Infinity]
  const v = c => { if (typeof c[0] === 'number') { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])] } else c.forEach(v) }
  geoms.forEach(g => v(g.coordinates))
  return b
}
function _folInset(x, y, w, h, geomsFundo, geomsDestaque, alvo, rotulo) {
  const geoms = geomsFundo.length ? geomsFundo : geomsDestaque
  if (!geoms.length) return ''
  const v = folVista(_folBboxGeoms(geoms), w, h, 0.06)
  const p = (gs, fill, stroke, sw) => gs.map(g => `<path d="${folCaminho(v, g)}" transform="translate(${_folF(x)} ${_folF(y)})" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" fill-rule="evenodd"/>`).join('')
  let s = `<rect x="${_folF(x)}" y="${_folF(y)}" width="${_folF(w)}" height="${_folF(h)}" fill="#FFFFFF" stroke="${FOLHA_COR.linha}" stroke-width="0.25"/>`
  s += `<g>${p(geomsFundo, '#EEF2EF', '#6B7280', 0.2)}${p(geomsDestaque, geomsFundo.length ? '#1F4E2C' : '#E6EEE8', '#1F4E2C', 0.25)}</g>`
  if (alvo) {
    // recorte maior que o quadro (Acre inteiro com folga): o retângulo encosta na borda, não vaza
    const cabe = ([a, b]) => [Math.max(0, Math.min(w, a)), Math.max(0, Math.min(h, b))]
    const a = cabe(_folPx(v, alvo[0], alvo[3])), b = cabe(_folPx(v, alvo[2], alvo[1]))
    const rw = b[0] - a[0], rh = b[1] - a[1]
    s += rw > 1.6 && rh > 1.6
      ? `<rect x="${_folF(x + a[0])}" y="${_folF(y + a[1])}" width="${_folF(rw)}" height="${_folF(rh)}" fill="none" stroke="${FOLHA_COR.destaque}" stroke-width="0.45"/>`
      : `<circle cx="${_folF(x + (a[0] + b[0]) / 2)}" cy="${_folF(y + (a[1] + b[1]) / 2)}" r="1" fill="${FOLHA_COR.destaque}" stroke="#FFFFFF" stroke-width="0.2"/>`
  }
  s += _folTexto(x + w / 2, y + h + _folPt(6) + 0.3, rotulo, 6, { ancora: 'middle', cor: FOLHA_COR.suave })
  return s
}

// ── Timbre ────────────────────────────────────────────────────────────
async function folLogoDataURL(url) {
  if (!url) return null
  try {
    const alvo = (typeof fotoUrlAssinada === 'function' ? await fotoUrlAssinada(url) : null) || url
    const r = await fetch(alvo); if (!r.ok) return null
    const blob = await r.blob()
    const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob) })
    const tam = await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = data })
    return tam && tam[0] ? { data, w: tam[0], h: tam[1] } : null
  } catch (e) { return null }
}
// Prepara timbre (cabeçalho + logos) uma vez; pode ser reaproveitado.
async function folPrepararTimbre(moduloChave = 'monitoramento') {
  let cab = null
  try { if (typeof getCabecalhoRelatorio === 'function') cab = await getCabecalhoRelatorio(moduloChave) } catch (e) {}
  cab = cab || { secretaria: 'Secretaria de Estado do Meio Ambiente do Acre', siglaSecr: 'SEMA-AC', diretoria: 'Diretoria de Meio Ambiente', siglaDiret: 'DIMA', departamento: 'Departamento de Unidades de Conservação' }
  const [gov, secr] = await Promise.all([folLogoDataURL(cab.logoGoverno), folLogoDataURL(cab.logoSecr)])
  return { cab, logos: { gov, secr } }
}
function _folLogo(lg, x, y, wMax, hMax, alinhar) {
  if (!lg) return { svg: '', w: 0 }
  const r = lg.w / lg.h
  let w = wMax, h = w / r
  if (h > hMax) { h = hMax; w = h * r }
  const xx = alinhar === 'direita' ? x - w : x
  return { svg: `<image href="${lg.data}" x="${_folF(xx)}" y="${_folF(y + (hMax - h) / 2)}" width="${_folF(w)}" height="${_folF(h)}" preserveAspectRatio="xMidYMid meet"/>`, w }
}
function folTimbreSVG(W, m, timbre, { modulo = 'Mapa das Unidades de Conservação', protocolo } = {}) {
  const { cab, logos } = timbre || {}
  if (!cab) return { svg: '', altura: 0 }
  const top = m + 3.5, hLogo = 11
  const g = _folLogo(logos?.gov, m, top, 22, hLogo)
  const s = _folLogo(logos?.secr, W - m, top, 22, hLogo, 'direita')
  const xc = (m + (g.w ? g.w + 4 : 0) + W - m - (s.w ? s.w + 4 : 0)) / 2
  let svg = g.svg + s.svg
  svg += _folTexto(xc, top + 3.6, `${cab.secretaria} — ${cab.siglaSecr}`, 9.5, { ancora: 'middle', negrito: true, cor: FOLHA_COR.marca })
  svg += _folTexto(xc, top + 7.2, cab.diretoria, 7, { ancora: 'middle', cor: FOLHA_COR.suave })
  svg += _folTexto(xc, top + 10.4, `${cab.departamento} · ${modulo}`, 6.5, { ancora: 'middle', cor: FOLHA_COR.fraco })
  svg += _folTexto(W - m, m + 1.4, `Sigabio${protocolo ? ' · Prot. ' + protocolo : ''}`, 6, { ancora: 'end', cor: FOLHA_COR.fraco })
  const yl = top + hLogo + 2
  svg += `<line x1="${m}" y1="${_folF(yl)}" x2="${W - m}" y2="${_folF(yl)}" stroke="${FOLHA_COR.marca}" stroke-width="0.5"/>`
  return { svg, altura: yl - m }
}
function folRodapeSVG(W, H, m, { cab, protocolo, pagina = 1, total = 1 } = {}) {
  const y = H - m + 1
  return `<line x1="${m}" y1="${_folF(y - 3.6)}" x2="${W - m}" y2="${_folF(y - 3.6)}" stroke="${FOLHA_COR.linha}" stroke-width="0.2"/>`
    + _folTexto(m, y, `${cab ? cab.secretaria + ' · ' + cab.siglaDiret : 'SEMA-AC'} · Sigabio`, 6.5, { cor: FOLHA_COR.fraco })
    + _folTexto(W - m, y, `Página ${pagina} de ${total}${protocolo ? ' · Prot. ' + protocolo : ''}`, 6.5, { ancora: 'end', cor: FOLHA_COR.fraco })
}

// ── Montagem da folha ─────────────────────────────────────────────────
// opts: {
//   titulo, subtitulo, formato:'A4'|'A3', orientacao:'paisagem'|'retrato', bbox:[w,s,e,n],
//   fundo: chave de FOLHA_FUNDOS | 'sem', dataImagem (texto), lido (de folLerMapa) e
//   extras: [{ rotulo, fonte, desenhos:[…], legenda:[…] }] (o que não está no catálogo, ex. itens do projeto),
//   comImagens (camadas de imagem ligadas), observacao, origem, elaborador, protocolo,
//   timbre (de folPrepararTimbre), pagina:{n,total}, modulo
// }
// Devolve { svg, larguraMm, alturaMm, legenda, fontes, avisos, elementos, escala, zona }
async function folMontar(opts) {
  const formato = FOLHA_FORMATOS[opts.formato] ? opts.formato : 'A4'
  const deitada = opts.orientacao !== 'retrato'
  const [W, H] = deitada ? FOLHA_FORMATOS[formato] : [...FOLHA_FORMATOS[formato]].reverse()
  const m = 8, faixa = 5.2, col = formato === 'A3' ? 82 : 66
  const avisos = [], elementos = new Set()
  const timbre = folTimbreSVG(W, m, opts.timbre, { modulo: opts.modulo, protocolo: opts.protocolo })
  if (timbre.svg) elementos.add('timbre')

  // título
  let yT = m + timbre.altura + _folPt(13) + 2
  let svgT = _folTexto(m, yT, opts.titulo || 'Mapa', 13, { negrito: true, cor: FOLHA_COR.tinta })
  if (opts.subtitulo) { yT += _folPt(8) + 1.4; svgT += _folTexto(m, yT, opts.subtitulo, 8, { cor: FOLHA_COR.suave }) }
  elementos.add('titulo')
  const corpoTopo = yT + 3, corpoBase = H - m - 5

  // quadro do mapa
  let qx = m, qy = corpoTopo, qw, qh
  if (deitada) { qw = W - 2 * m - col - 4; qh = corpoBase - corpoTopo }
  else { qw = W - 2 * m; qh = Math.round((corpoBase - corpoTopo) * 0.6) }
  const mx0 = qx + faixa, my0 = qy + faixa, mw = qw - 2 * faixa, mh = qh - 2 * faixa
  const v = folVista(opts.bbox, mw, mh, 0)
  const recorte = folVistaBbox(v)

  // fundo + camadas de imagem
  let fundoImg = '', fundoNome = null
  const fd = opts.fundo && opts.fundo !== 'sem' ? FOLHA_FUNDOS[opts.fundo] : null
  if (fd) {
    const url = await folQuadroTiles(v, folFonteUrl(fd.url), { maxZ: fd.maxZ, cor: fd.cor })
    if (url) { fundoImg = `<image href="${url}" x="${_folF(mx0)}" y="${_folF(my0)}" width="${_folF(mw)}" height="${_folF(mh)}" preserveAspectRatio="none"/>`; fundoNome = fd.nome }
    else avisos.push(`O fundo (${fd.nome}) não pôde ser montado: a folha saiu sem fundo.`)
  }
  const lido = opts.lido || { grupos: [], imagens: [], n: 0 }
  const imagensOk = [], imgsSvg = []
  if (opts.comImagens !== false) {
    for (const im of lido.imagens) {
      let url = null
      try { url = await folQuadroTiles(v, folFonteLeaflet(im.camada), { maxZ: im.camada.options.maxNativeZoom ?? im.camada.options.maxZoom ?? 18, tinta: im.camada.options.tinta, formato: 'image/png' }) } catch (e) {}
      if (url) { imgsSvg.push(`<image href="${url}" x="${_folF(mx0)}" y="${_folF(my0)}" width="${_folF(mw)}" height="${_folF(mh)}" preserveAspectRatio="none" opacity="${im.camada.options.opacity ?? 1}"/>`); if (!imagensOk.includes(im.def)) imagensOk.push(im.def) }
      else avisos.push(`${im.def.nome} não entrou na folha (o servidor não liberou a imagem para impressão).`)
    }
  }
  if (lido.cortado) avisos.push(`Havia mais de ${_folN(FOLHA_MAX_FEICOES)} desenhos no recorte; aproxime o mapa para imprimir todos.`)

  // vetores
  // papel ou base clara: traço claro demais escurece (no satélite fica a cor pura)
  if (!fundoImg || opts.fundo !== 'esri') lido.grupos.forEach(g => g.desenhos.forEach(d => { if (d.tipo !== 'ponto') d.cor = folCorNoPapel(d.cor) }))
  let vet = ''
  // ordem do desenho = ordem da tela (o ZEE fica por baixo das UCs); a legenda segue a do catálogo
  const grupos = [...[...lido.grupos].sort((a, b) => (a.z || 0) - (b.z || 0)), ...(opts.extras || []).map(e => ({ extra: e, desenhos: e.desenhos || [] }))]
  grupos.forEach(g => { g.desenhos.forEach(d => { vet += _folDesenhoSVG(v, d) }) })

  const grade = _folGrade(v, mx0, my0, faixa)
  if (grade.zona || grade.graus) elementos.add('grade')
  elementos.add('graus')
  const clip = `fol-clip-${Math.random().toString(36).slice(2, 8)}`
  let svgMapa = `<defs><clipPath id="${clip}"><rect x="${_folF(mx0)}" y="${_folF(my0)}" width="${_folF(mw)}" height="${_folF(mh)}"/></clipPath></defs>`
  svgMapa += `<rect x="${_folF(mx0)}" y="${_folF(my0)}" width="${_folF(mw)}" height="${_folF(mh)}" fill="${fundoImg ? '#FFFFFF' : '#F7F8F6'}"/>`
  svgMapa += `<g clip-path="url(#${clip})">${fundoImg}${imgsSvg.join('')}`
  svgMapa += `<g fill="none" stroke="${fundoImg ? '#FFFFFF' : '#64748B'}" stroke-width="0.18" stroke-dasharray="1.2 1" stroke-opacity="0.8">${grade.linhas}</g>`
  svgMapa += `<g transform="translate(${_folF(mx0)} ${_folF(my0)})">${vet}</g></g>`
  // moldura dupla: externa (grossa) em volta da faixa, interna (fina) em volta do mapa
  svgMapa += `<rect x="${_folF(qx)}" y="${_folF(qy)}" width="${_folF(qw)}" height="${_folF(qh)}" fill="none" stroke="${FOLHA_COR.tinta}" stroke-width="0.6"/>`
  svgMapa += `<rect x="${_folF(mx0)}" y="${_folF(my0)}" width="${_folF(mw)}" height="${_folF(mh)}" fill="none" stroke="${FOLHA_COR.tinta}" stroke-width="0.25"/>`
  svgMapa += grade.rotulos
  elementos.add('moldura')

  // ── painel lateral (deitada) ou faixa de baixo em 3 colunas (em pé) ──
  const colunas = deitada
    ? [{ x: W - m - col, y: corpoTopo, w: col, base: corpoBase }]
    : (() => { const y = qy + qh + 4, w = (W - 2 * m - 8) / 3; return [0, 1, 2].map(i => ({ x: m + i * (w + 4), y, w, base: corpoBase })) })()
  const blocos = []
  const cab7 = t => _folTexto(0, _folPt(7), t, 7, { negrito: true, cor: FOLHA_COR.marca })
  // 1. norte e escala
  {
    const larg = colunas[0].w
    const esc = _folEscala(13, 4.2, Math.min(larg - 24, 42), v, formato)
    blocos.push({ id: 'norte-escala', altura: Math.max(14, esc.altura + 5), svg: _folNorte(4, 0.5) + esc.svg })
    elementos.add('norte'); elementos.add('escala-grafica'); elementos.add('escala-numerica')
    opts._escala = esc.denominador
  }
  // 2. localização
  {
    const base = await folCarregarLocalizacao()
    const w = (colunas[0].w - 3) / 2, h = w * 0.86
    const br = _folGeoms(base.brasil), ac = _folGeoms(base.acre)
    const svg = cab7('Localização')
      + _folInset(0, _folPt(7) + 1.6, w, h, br, ac, null, 'Acre no Brasil')
      + _folInset(w + 3, _folPt(7) + 1.6, w, h, [], ac, recorte, 'Área do mapa no Acre')
    if (ac.length) { blocos.push({ id: 'localizacao', altura: _folPt(7) + 1.6 + h + _folPt(6) + 2.4, svg }); elementos.add('localizacao') }
    else avisos.push('Mapa de localização indisponível (limite do Acre não carregou).')
  }
  // 3. legenda
  const legenda = folLegendaDoDesenho(lido, imagensOk)
  legenda.push(...folLegendaGrupos(opts.extras || [], v))
  {
    const w = colunas[0].w
    let y = _folPt(7) + 2, s = cab7('Legenda')
    if (!legenda.length) { s += _folTexto(0, y + 2, 'Nenhuma camada temática no recorte.', 6.5, { cor: FOLHA_COR.fraco }); y += 4 }
    // Camada com 2+ classes ganha título, e a classe sai sem repetir o nome da camada (como na tela);
    // a medida (área ou contagem) é a da camada inteira, não a do recorte.
    const nDaCamada = {}; legenda.forEach(it => { if (it.camada) nDaCamada[it.camada] = (nDaCamada[it.camada] || 0) + 1 })
    let camAtual = null
    legenda.forEach(it => {
      const grupo = nDaCamada[it.camada] > 1 && it.simbolo !== 'degrade'
      if (it.camada !== camAtual) {
        if (camAtual && nDaCamada[camAtual] > 1) y += 0.8
        if (grupo) { const t = _folParagrafo(0, y, _folTituloCamada(it.camada) || it.label, w, 6.5, { negrito: true }); s += t.svg; y += t.altura + 0.5 }
        camAtual = it.camada
      }
      const med = folMedida(it), wMed = med ? 15 : 0
      const rot = it.simbolo === 'degrade' && it.min != null ? `${it.label} (${_folSemTags(it.min)} a ${_folSemTags(it.max)})` : grupo ? _folSemTags(it.titulo ? it.titulo.replace(/: \d+ UCs?$/, '') : MapaCatalogo.rotuloCurto(it, MapaCatalogo.obter(it.camada))) : it.label
      const p = _folParagrafo(8, y, rot, w - 8 - wMed, 6.5)
      s += _folSimbolo(0, y + Math.min(p.altura, 3.2) / 2 + 0.2, it) + p.svg
      if (med) s += _folTexto(w, y + _folPt(6.5) * 1.32 * 0.8, med, 6.5, { ancora: 'end', cor: FOLHA_COR.suave })
      y += Math.max(3.6, p.altura + 0.6)
    })
    blocos.push({ id: 'legenda', altura: y + 1, svg: s })
    elementos.add('legenda')
  }
  // 4. referência espacial + coordenada do centro
  const centro = [(recorte[1] + recorte[3]) / 2, (recorte[0] + recorte[2]) / 2]
  {
    const w = colunas[0].w
    const z = grade.zona
    const ref = `Datum SIRGAS 2000${z ? ` · grade UTM fuso ${z}S (EPSG:${31960 + z}), em metros` : ' · grade em graus (o recorte atravessa fusos UTM)'} · coordenadas geográficas nas bordas · desenho em Web Mercator (EPSG:3857).`
    const utm = folUtmTexto(centro[0], centro[1])
    let y = _folPt(7) + 1.4, s = cab7('Referência espacial')
    const p1 = _folParagrafo(0, y, ref, w, 6.5); s += p1.svg; y += p1.altura + 1
    const p2 = _folParagrafo(0, y, `Centro do mapa: ${folGrausTexto(centro[0], centro[1])}${utm ? ' · ' + utm : ''}.`, w, 6.5); s += p2.svg; y += p2.altura
    blocos.push({ id: 'referencia', altura: y + 1, svg: s })
    elementos.add('referencia'); elementos.add('coordenada')
  }
  // 5. fontes (geradas do desenhado)
  const fontes = []
  const addFonte = (nome, fonte) => { if (!fonte) return; const t = `${nome}: ${fonte}`; if (!fontes.includes(t)) fontes.push(t) }
  lido.grupos.forEach(g => addFonte(g.def.nome, g.def.fonte))
  imagensOk.forEach(d => addFonte(d.nome, d.fonte))
  ;(opts.extras || []).forEach(e => { if ((e.desenhos || []).some(d => _folDesenhoNoQuadro(v, d))) addFonte(e.rotulo, e.fonte) })
  if (imagensOk.length && opts.rotuloImagem) fontes.push(`Imagem exibida: ${opts.rotuloImagem}`)
  if (fundoNome) fontes.push(`Fundo: ${fundoNome} — data da imagem variável por local${opts.fundoNota ? ' (' + opts.fundoNota + ')' : ''}`)
  else fontes.push('Sem imagem de fundo.')
  fontes.push(`Localização: IBGE (limite do Acre) e Natural Earth (contorno do Brasil).`)
  {
    const w = colunas[0].w
    let y = _folPt(7) + 1.4, s = cab7('Fontes dos dados')
    fontes.forEach(f => { const p = _folParagrafo(0, y, f, w, 6.2); s += p.svg; y += p.altura + 0.4 })
    blocos.push({ id: 'fontes', altura: y + 1, svg: s })
    elementos.add('fontes')
  }
  // 6. notas
  {
    const w = colunas[0].w
    const notas = ['Medidas e posições lidas sobre o desenho, sem valor registral; não substituem levantamento de campo nem certidão.']
    if (opts.observacao) notas.push(opts.observacao)
    avisos.forEach(a => notas.push(a))
    let y = _folPt(7) + 1.4, s = cab7('Notas')
    notas.forEach(n => { const p = _folParagrafo(0, y, n, w, 6.2, { cor: FOLHA_COR.suave }); s += p.svg; y += p.altura + 0.4 })
    blocos.push({ id: 'notas', altura: y + 1, svg: s })
    elementos.add('notas')
  }
  // 7. elaboração
  {
    const w = colunas[0].w
    const quando = new Date()
    const txt = `Elaborado ${opts.elaborador ? 'por ' + opts.elaborador + ' ' : ''}em ${quando.toLocaleDateString('pt-BR')} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, no Sigabio${opts.origem ? ' — ' + opts.origem : ''}.`
    let y = _folPt(7) + 1.4, s = cab7('Elaboração')
    const p = _folParagrafo(0, y, txt, w, 6.2); s += p.svg; y += p.altura
    blocos.push({ id: 'elaboracao', altura: y + 1, svg: s })
    elementos.add('elaboracao')
  }
  // distribui os blocos nas colunas; o que não cabe sai e vira aviso
  // em pé (3 colunas): reparte pela altura total, para as colunas saírem equilibradas
  const alvo = colunas.length > 1 ? blocos.reduce((a, b) => a + b.altura + 3, 0) / colunas.length : Infinity
  let ci = 0, cy = colunas[0].y, svgLado = ''
  const fora = []
  for (const b of blocos) {
    if (ci < colunas.length - 1 && cy > colunas[ci].y && cy - colunas[ci].y + b.altura / 2 > alvo) { ci++; cy = colunas[ci].y }
    while (ci < colunas.length && cy + b.altura > colunas[ci].base) { ci++; if (ci < colunas.length) cy = colunas[ci].y }
    if (ci >= colunas.length) { fora.push(b.id); continue }
    svgLado += `<g transform="translate(${_folF(colunas[ci].x)} ${_folF(cy)})" data-bloco="${b.id}">${b.svg}</g>`
    cy += b.altura + 3
  }
  fora.forEach(id => elementos.delete(id === 'norte-escala' ? 'norte' : id))
  if (fora.length) avisos.push(`Não couberam na folha: ${fora.join(', ')}. Use a folha A3 ou menos camadas.`)

  // paginação
  const pg = opts.pagina || { n: 1, total: 1 }
  const rodape = folRodapeSVG(W, H, m, { cab: opts.timbre?.cab, protocolo: opts.protocolo, pagina: pg.n, total: pg.total })
  elementos.add('paginacao')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" class="fol-svg" role="img" aria-label="${_folEsc(opts.titulo || 'Mapa')}">`
    + `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`
    + timbre.svg + svgT + svgMapa + svgLado + rodape + '</svg>'
  return { svg, larguraMm: W, alturaMm: H, formato, orientacao: deitada ? 'paisagem' : 'retrato', legenda, fontes, avisos,
    elementos: [...elementos], escala: opts._escala, zona: grade.zona, recorte, centro }
}

// ── Quadro de mapa para dentro de relatório (etapa 6) ─────────────────
// Desenhos a partir de GeoJSON. estilo = objeto ou função(feature) →
// { cor, preenchimento, opacidade, espessura (mm), tracejado, raio (mm) }.
function folDesenhos(gj, estilo = {}) {
  const feats = !gj ? [] : gj.type === 'FeatureCollection' ? gj.features : gj.type === 'Feature' ? [gj] : [{ type: 'Feature', properties: {}, geometry: gj }]
  const out = []
  ;(feats || []).forEach(f => {
    const g = f && f.geometry; if (!g) return
    const e = typeof estilo === 'function' ? (estilo(f) || {}) : estilo
    const tipo = /Point/.test(g.type) ? 'ponto' : /Line/.test(g.type) ? 'linha' : 'area'
    const cor = e.cor || '#1F2937'
    if (tipo === 'ponto') out.push({ tipo, geom: g, cor: e.contorno || '#FFFFFF', preenchimento: e.preenchimento || cor, opacidade: e.opacidade ?? 1, raio: e.raio ?? 1.1, espessura: e.espessura ?? 0.25 })
    else out.push({ tipo, geom: g, cor, preenchimento: tipo === 'area' ? (e.preenchimento === undefined ? cor : e.preenchimento) : 'none',
      opacidade: e.opacidade ?? 0.25, opacidadeTraco: e.opacidadeTraco ?? 1, espessura: e.espessura ?? 0.45, tracejado: e.tracejado || null })
  })
  return out
}
// Legenda de grupos {rotulo, desenhos, legenda}: grupo sem desenho no quadro não entra; classe entra
// se a cor dela foi usada (nenhuma casa = entram todas). Item sem cor (halo, nota) sempre entra.
function folLegendaGrupos(grupos, v) {
  const itens = []
  ;(grupos || []).forEach(g => {
    const ds = (g.desenhos || []).filter(d => !v || _folDesenhoNoQuadro(v, d))
    if (!ds.length) return
    const cores = new Set()
    ds.forEach(d => [d.cor, d.preenchimento].forEach(c => { if (c && c !== 'none') cores.add(String(c).toLowerCase()) }))
    const leg = g.legenda && g.legenda.length ? g.legenda : [{ simbolo: ds[0].tipo === 'ponto' ? 'circle' : ds[0].tipo === 'linha' ? 'line' : 'rect', cor: ds[0].tipo === 'ponto' ? ds[0].preenchimento : ds[0].cor, label: g.rotulo }]
    const casam = leg.filter(it => !it.cor || it.simbolo === 'degrade' || cores.has(String(it.cor).toLowerCase()))
    ;(casam.length ? casam : leg).forEach(it => itens.push({ ...it, label: _folSemTags(it.label) }))
  })
  return itens
}
function _folDesenhoNoQuadro(v, d) {
  const bb = folVistaBbox(v)
  let b = [Infinity, Infinity, -Infinity, -Infinity]
  const pc = c => { if (typeof c[0] === 'number') { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])] } else c.forEach(pc) }
  try { pc(d.geom.type === 'GeometryCollection' ? d.geom.geometries.map(x => x.coordinates) : d.geom.coordinates) } catch (e) { return true }
  return !(b[2] < bb[0] || b[0] > bb[2] || b[3] < bb[1] || b[1] > bb[3])
}

// Quadro: só o mapa, de W×H mm, com moldura dupla, grade UTM e graus nas bordas, norte e escala
// gráfica e numérica no mapa e (opcional) a localização no Acre no canto. Para relatório em HTML
// (inline) ou PDF (svg2pdf, folDesenharNoPdf com { svg, larguraMm, alturaMm } ou x/y).
// opts: { bbox, larguraMm, alturaMm, fundo ('esri'|'sem'|…), grupos:[{rotulo, fonte, desenhos, legenda}],
//         localizacao (true = Acre no canto), formato ('A4', p/ a nota da escala), margem (folga no bbox), titulo }
// → { svg, larguraMm, alturaMm, legenda, fontes, escala, zona, referencia, notaEscala, avisos, recorte, centro }
async function folQuadro(opts) {
  const W = opts.larguraMm || 180, H = opts.alturaMm || 110, f = 4.6
  const mw = W - 2 * f, mh = H - 2 * f
  const v = folVista(opts.bbox, mw, mh, opts.margem ?? 0.06)
  const recorte = folVistaBbox(v)
  const avisos = []
  let fundoImg = '', fundoNome = null
  const fd = opts.fundo && opts.fundo !== 'sem' ? FOLHA_FUNDOS[opts.fundo] : null
  if (fd) {
    const url = await folQuadroTiles(v, folFonteUrl(fd.url), { maxZ: fd.maxZ, cor: fd.cor, ppm: opts.ppm || 6 })
    if (url) { fundoImg = `<image href="${url}" x="${f}" y="${f}" width="${_folF(mw)}" height="${_folF(mh)}" preserveAspectRatio="none"/>`; fundoNome = fd.nome }
    else avisos.push(`O fundo (${fd.nome}) não pôde ser montado: o mapa saiu sem fundo.`)
  }
  const grupos = opts.grupos || []
  let vet = ''
  grupos.forEach(g => (g.desenhos || []).forEach(d => { vet += _folDesenhoSVG(v, d) }))
  const grade = _folGrade(v, f, f, f)
  const clip = `fol-q-${Math.random().toString(36).slice(2, 8)}`
  const claro = !fundoImg
  let s = `<defs><clipPath id="${clip}"><rect x="${f}" y="${f}" width="${_folF(mw)}" height="${_folF(mh)}"/></clipPath></defs>`
  s += `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`
  s += `<rect x="${f}" y="${f}" width="${_folF(mw)}" height="${_folF(mh)}" fill="${claro ? '#F2F4F1' : '#FFFFFF'}"/>`
  s += `<g clip-path="url(#${clip})">${fundoImg}<g fill="none" stroke="${claro ? '#64748B' : '#FFFFFF'}" stroke-width="0.16" stroke-dasharray="1.1 0.9" stroke-opacity="0.8">${grade.linhas}</g>`
  s += `<g transform="translate(${f} ${f})">${vet}</g></g>`
  s += `<rect x="0.3" y="0.3" width="${_folF(W - 0.6)}" height="${_folF(H - 0.6)}" fill="none" stroke="${FOLHA_COR.tinta}" stroke-width="0.5"/>`
  s += `<rect x="${f}" y="${f}" width="${_folF(mw)}" height="${_folF(mh)}" fill="none" stroke="${FOLHA_COR.tinta}" stroke-width="0.22"/>`
  s += grade.rotulos
  // norte (canto de cima, à direita) e escala (canto de baixo, à esquerda), em caixas brancas sobre o mapa
  const caixa = (x, y, w, h) => `<rect x="${_folF(x)}" y="${_folF(y)}" width="${_folF(w)}" height="${_folF(h)}" rx="0.6" fill="#FFFFFF" fill-opacity="0.9" stroke="${FOLHA_COR.linha}" stroke-width="0.15"/>`
  s += caixa(f + mw - 10, f + 1.5, 8.5, 13) + _folNorte(f + mw - 5.75, f + 2.6, 7)
  const mPorMm = folMetrosPorMm(v), alvo = mPorMm * Math.min(mw * 0.3, 40)
  const p10 = 10 ** Math.floor(Math.log10(alvo)), r = alvo / p10
  const total = (r < 2 ? 1 : r < 5 ? 2 : 5) * p10, wEsc = total / mPorMm, km = total >= 1000
  const rot = m => km ? _folN(m / 1000, (m / 1000) % 1 ? 1 : 0) : _folN(m)
  const den = folEscalaNumerica(v)
  const ex = f + 3, ey = f + mh - 4.2
  s += caixa(f + 1.2, ey - 6.2, wEsc + 9, 9.6)
  for (let i = 0; i < 4; i++) s += `<rect x="${_folF(ex + i * wEsc / 4)}" y="${_folF(ey)}" width="${_folF(wEsc / 4)}" height="1" fill="${i % 2 ? '#FFFFFF' : FOLHA_COR.tinta}" stroke="${FOLHA_COR.tinta}" stroke-width="0.15"/>`
  s += _folTexto(ex, ey - 0.7, '0', 6, { ancora: 'middle' }) + _folTexto(ex + wEsc, ey - 0.7, rot(total), 6, { ancora: 'middle' })
    + _folTexto(ex + wEsc + 1.6, ey + 0.9, km ? 'km' : 'm', 6) + _folTexto(ex - 1.2, ey + 3.4, `1:${_folN(den)}`, 6, { negrito: true, cor: FOLHA_COR.tinta })
  // localização no canto de baixo, à direita
  if (opts.localizacao) {
    const base = await folCarregarLocalizacao()
    const ac = _folGeoms(base.acre)
    if (ac.length) {
      const lw = Math.min(30, mw * 0.24), lh = lw * 0.66
      const ly = f + mh - lh - 1.4 - _folPt(6) - 1.2
      s += caixa(f + mw - lw - 2.2, ly - 0.8, lw + 1.6, lh + _folPt(6) + 2.6)
      s += _folInset(f + mw - lw - 1.4, ly, lw, lh, [], ac, recorte, 'Localização no Acre')
    }
  }
  const legenda = folLegendaGrupos(grupos, v)
  const fontes = []
  grupos.forEach(g => { if (g.fonte && (g.desenhos || []).some(d => _folDesenhoNoQuadro(v, d)) && !fontes.includes(g.fonte)) fontes.push(g.fonte) })
  fontes.push(fundoNome ? `Fundo: ${fundoNome} (data da imagem variável por local)` : 'Sem imagem de fundo')
  const z = grade.zona
  const referencia = `SIRGAS 2000${z ? ` · grade UTM ${z}S (EPSG:${31960 + z}), em metros` : ' · grade em graus (o recorte atravessa fusos UTM)'} · graus nas bordas · desenho em Web Mercator`
  const notaEscala = `Escala 1:${_folN(den)} na folha ${opts.formato || 'A4'} impressa a 100%; a barra vale sempre.`
  const centro = [(recorte[1] + recorte[3]) / 2, (recorte[0] + recorte[2]) / 2]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" class="fol-quadro" role="img" aria-label="${_folEsc(opts.titulo || 'Mapa')}">${s}</svg>`
  return { svg, larguraMm: W, alturaMm: H, legenda, fontes, escala: den, zona: z, referencia, notaEscala, avisos, recorte, centro }
}
// Legenda em HTML (texto pesquisável) a partir dos itens da folha/quadro
function folLegendaHTML(itens) {
  return (itens || []).map(it => {
    const sim = `<svg viewBox="-0.5 -2.5 7 5" width="20" height="14" aria-hidden="true">${_folSimbolo(0, 0, it)}</svg>`
    const txt = it.simbolo === 'degrade' && it.min != null ? `${it.label} (${_folSemTags(it.min)} a ${_folSemTags(it.max)})` : it.label
    return `<span class="fol-leg-item">${sim}<span>${_folEsc(txt)}</span></span>`
  }).join('')
}

// Legenda de quadro desenhada no PDF (jsPDF), em colunas; devolve a altura usada (mm).
function folLegendaPdf(pdf, itens, x, y, largura, colunas = 2) {
  const colW = largura / colunas
  ;(itens || []).forEach((it, k) => {
    const xx = x + (k % colunas) * colW, yy = y + Math.floor(k / colunas) * 5
    const hex = String(it.cor || '#888888').replace('#', ''), rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) || 0)
    if (it.simbolo === 'line') {
      if (it.halo) { pdf.setDrawColor(55, 65, 81); pdf.setLineWidth(1.3); pdf.line(xx, yy - 1.2, xx + 6, yy - 1.2) }
      pdf.setDrawColor(...rgb); pdf.setLineWidth(it.dash ? 0.4 : 0.7)
      if (it.dash) pdf.setLineDashPattern([1, 0.7], 0)
      pdf.line(xx, yy - 1.2, xx + 6, yy - 1.2); pdf.setLineDashPattern([], 0)
    } else if (it.simbolo === 'circle') { pdf.setFillColor(...rgb); pdf.setDrawColor(255, 255, 255); pdf.setLineWidth(0.3); pdf.circle(xx + 3, yy - 1.2, 1.3, 'FD') }
    else { pdf.setFillColor(...rgb); pdf.setDrawColor(...rgb); pdf.setLineWidth(0.3); pdf.rect(xx, yy - 2.6, 6, 3, it.somente_borda ? 'S' : 'FD') }
    pdf.setFont('DMSans', 'normal'); pdf.setFontSize(8); pdf.setTextColor(31, 41, 55)
    pdf.text(pdf.splitTextToSize(String(it.label || ''), colW - 10)[0], xx + 8, yy)
  })
  return Math.ceil((itens || []).length / colunas) * 5
}

// Limite do Acre e municípios (data/ do próprio site), uma vez por página.
let _folRefAcre = null
function folReferenciaAcre() {
  if (_folRefAcre) return _folRefAcre
  const ler = async n => { try { const r = await fetch(_FOLHA_DADOS + n); return r.ok ? await r.json() : null } catch (e) { return null } }
  _folRefAcre = Promise.all([ler('acre_estado.geojson'), ler('municipios_acre.geojson')]).then(([acre, mun]) => ({ acre, mun }))
  return _folRefAcre
}
// Grupos de referência (municípios e Acre) para quadros regionais
async function folGruposReferencia() {
  const ref = await folReferenciaAcre()
  const g = []
  if (ref.mun) g.push({ rotulo: 'Municípios', fonte: 'IBGE (municípios e limite do Acre)', desenhos: folDesenhos(ref.mun, { cor: '#64748B', preenchimento: 'none', espessura: 0.18 }),
    legenda: [{ simbolo: 'line', cor: '#64748B', label: 'Limite municipal' }] })
  if (ref.acre) g.push({ rotulo: 'Limite do Acre', fonte: 'IBGE (municípios e limite do Acre)', desenhos: folDesenhos(ref.acre, { cor: '#111827', preenchimento: 'none', espessura: 0.45 }),
    legenda: [{ simbolo: 'line', cor: '#111827', label: 'Limite do Acre' }] })
  return g
}
// Quadro → PNG (para quem não aceita vetor, como o PowerPoint). ppm = pixels por mm.
function folQuadroParaPng(q, ppm = 8) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = Math.round(q.larguraMm * ppm); c.height = Math.round(q.alturaMm * ppm)
      const ctx = c.getContext('2d'); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      try { res(c.toDataURL('image/png')) } catch (e) { rej(e) }
    }
    img.onerror = () => rej(new Error('Falha ao desenhar o mapa.'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.svg)
  })
}

// ── PDF vetorial (jsPDF + svg2pdf.js, vendorizados) ───────────────────
let _folLibs = null
function folCarregarLibs() {
  if (window.jspdf?.jsPDF && window.jspdf.jsPDF.API.svg && typeof BIOPDF_FONT_REGULAR_B64 !== 'undefined') return Promise.resolve()
  if (_folLibs) return _folLibs
  const base = (() => { try { const s = [...document.scripts].find(x => /mapa-folha\.js/.test(x.src)); return s ? new URL('./', s.src).href : '../js/' } catch (e) { return '../js/' } })()
  const carregar = src => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = base + src
    s.onload = res; s.onerror = () => rej(new Error('Falha ao carregar ' + src))
    document.head.appendChild(s)
  })
  _folLibs = (window.jspdf?.jsPDF ? Promise.resolve() : carregar('vendor/jspdf-2.5.2.umd.min.js'))
    .then(() => window.jspdf.jsPDF.API.autoTable ? null : carregar('vendor/jspdf-autotable-3.8.4.min.js'))
    .then(() => window.jspdf.jsPDF.API.svg ? null : carregar('vendor/svg2pdf-2.9.0.umd.min.js'))
    .then(() => typeof BIOPDF_FONT_REGULAR_B64 !== 'undefined' ? null : carregar('biomonitor-pdf-fonts.js'))
    .catch(e => { _folLibs = null; throw e })
  return _folLibs
}
function folNovoPdf(larguraMm, alturaMm) {
  const { jsPDF } = window.jspdf
  const pdf = new jsPDF({ unit: 'mm', format: [larguraMm, alturaMm], orientation: larguraMm > alturaMm ? 'landscape' : 'portrait', compress: true })
  pdf.addFileToVFS('DMSans-Regular.ttf', BIOPDF_FONT_REGULAR_B64); pdf.addFont('DMSans-Regular.ttf', 'DMSans', 'normal')
  pdf.addFileToVFS('DMSans-Bold.ttf', BIOPDF_FONT_BOLD_B64); pdf.addFont('DMSans-Bold.ttf', 'DMSans', 'bold')
  pdf.setFont('DMSans', 'normal')
  return pdf
}
// Desenha a folha na página ATUAL do PDF, como vetor.
async function folDesenharNoPdf(pdf, folha) {
  const el = new DOMParser().parseFromString(folha.svg, 'image/svg+xml').documentElement
  // "180mm" no width/height é para a tela; no PDF a unidade já é o mm (com "mm" o svg2pdf aumentava o desenho)
  el.setAttribute('width', folha.larguraMm); el.setAttribute('height', folha.alturaMm)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'
  host.appendChild(document.importNode(el, true))
  document.body.appendChild(host)
  // O svg2pdf parte do princípio de que a fonte atual é a normal e só troca quando muda: se a página
  // anterior (autotable) deixou o negrito ligado, TODO texto da folha sairia em negrito.
  pdf.setFont('DMSans', 'normal'); pdf.setTextColor(0, 0, 0)
  // Pela função (e não por pdf.svg): o jsPDF copia os plugins na criação, e um documento criado antes de o
  // svg2pdf carregar (PDF do CAR na UC) não teria o método.
  const desenhar = window.svg2pdf?.svg2pdf || ((el, doc, o) => doc.svg(el, o))
  try { await desenhar(host.firstChild, pdf, { x: folha.x || 0, y: folha.y || 0, width: folha.larguraMm, height: folha.alturaMm }) }
  finally { host.remove() }
}
async function folPdfDaFolha(folha) {
  await folCarregarLibs()
  const pdf = folNovoPdf(folha.larguraMm, folha.alturaMm)
  await folDesenharNoPdf(pdf, folha)
  return pdf
}
function folNomeArquivo(t) {
  return String(t || 'mapa').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'mapa'
}

// ── Janela de prévia (mesa) ───────────────────────────────────────────
// opts: { titulo, gerar: async (opcoes) → { folha, pdf? }, opcoes: html extra do formulário,
//         nomeArquivo, aoBaixar(pdf) } — a própria função "gerar" monta a folha.
function folAbrirPrevia({ titulo, gerar, nomeArquivo, formulario = true, valores = {} }) {
  document.getElementById('fol-ov')?.remove()
  const ov = document.createElement('div')
  ov.id = 'fol-ov'; ov.className = 'modal-overlay mesa-ov fol-ov'
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'fol-tit')
  const f = (n, v) => valores[n] ?? v
  ov.innerHTML = `<div class="modal fol-caixa">
    <div class="modal-header"><h3 id="fol-tit">${_folEsc(titulo)}</h3><button type="button" class="modal-close" data-fechar aria-label="Fechar">×</button></div>
    <div class="fol-corpo">
      ${formulario ? `<form class="fol-form" onsubmit="return false">
        <label>Título<input type="text" class="form-control" name="titulo" maxlength="120" value="${_folEsc(f('titulo', titulo))}"></label>
        <label>Subtítulo<input type="text" class="form-control" name="subtitulo" maxlength="160" value="${_folEsc(f('subtitulo', ''))}" placeholder="O quê, onde, período"></label>
        <label>Folha<select class="form-control" name="formato"><option value="A4">A4</option><option value="A3"${f('formato') === 'A3' ? ' selected' : ''}>A3</option></select></label>
        <label>Orientação<select class="form-control" name="orientacao"><option value="paisagem">Deitada</option><option value="retrato"${f('orientacao') === 'retrato' ? ' selected' : ''}>Em pé</option></select></label>
        <label>Fundo<select class="form-control" name="fundo">
          ${Object.entries({ tela: 'Como na tela', esri: 'Satélite (Esri)', osm: 'Ruas (OpenStreetMap)', claro: 'Cinza claro (Esri)', sem: 'Sem fundo' }).map(([k, t]) => `<option value="${k}"${f('fundo', 'tela') === k ? ' selected' : ''}>${t}</option>`).join('')}
        </select></label>
        <label class="fol-ck"><input type="checkbox" name="comImagens"${f('comImagens', true) ? ' checked' : ''}> Camadas de imagem ligadas (PRODES, MapBiomas…)</label>
        <label>Observação<textarea class="form-control" name="observacao" rows="2" maxlength="300" placeholder="Finalidade, quem pediu…">${_folEsc(f('observacao', ''))}</textarea></label>
        <button type="button" class="btn btn-secondary" data-fol="atualizar">Atualizar prévia</button>
      </form>` : ''}
      <div class="fol-previa"><div class="fol-papel" aria-live="polite">${typeof skeletonBlocoHTML === 'function' ? skeletonBlocoHTML(6) : 'Montando a folha…'}</div><ul class="fol-avisos"></ul></div>
    </div>
    <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar>Fechar</button><button type="button" class="btn btn-primary" data-fol="pdf" disabled>Baixar PDF</button></div>
  </div>`
  document.body.appendChild(ov)
  ov.style.display = 'flex'
  const fechar = () => ov.remove()
  ov.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', fechar))
  ov.addEventListener('click', e => { if (e.target === ov) fechar() })
  const lerForm = () => {
    const fm = ov.querySelector('.fol-form'); if (!fm) return {}
    const d = new FormData(fm)
    return { titulo: (d.get('titulo') || '').trim() || titulo, subtitulo: (d.get('subtitulo') || '').trim(), formato: d.get('formato'), orientacao: d.get('orientacao'), fundo: d.get('fundo'), comImagens: !!d.get('comImagens'), observacao: (d.get('observacao') || '').trim() }
  }
  let atual = null, seq = 0
  const btnPdf = ov.querySelector('[data-fol="pdf"]')
  async function atualizar() {
    const meu = ++seq
    btnPdf.disabled = true
    ov.querySelector('.fol-papel').innerHTML = typeof skeletonBlocoHTML === 'function' ? skeletonBlocoHTML(6) : 'Montando a folha…'
    let r = null
    try { r = await gerar(lerForm()) } catch (e) { console.warn('[folha]', e) }
    if (meu !== seq || !ov.isConnected) return
    if (!r || !r.folha) { ov.querySelector('.fol-papel').innerHTML = '<p class="fol-erro">Não foi possível montar a folha.</p>'; return }
    atual = r
    ov.querySelector('.fol-papel').innerHTML = r.folha.svg
    ov.querySelector('.fol-avisos').innerHTML = (r.nota ? `<li class="fol-nota">${_folEsc(r.nota)}</li>` : '') + (r.folha.avisos || []).map(a => `<li>${_folEsc(a)}</li>`).join('')
    btnPdf.disabled = false
  }
  ov.querySelector('[data-fol="atualizar"]')?.addEventListener('click', atualizar)
  ov.querySelectorAll('.fol-form select, .fol-form input[type=checkbox]').forEach(el => el.addEventListener('change', atualizar))
  btnPdf.addEventListener('click', async () => {
    if (!atual) return
    const restaura = typeof btnEspera === 'function' ? btnEspera(btnPdf) : () => {}
    try {
      const pdf = atual.pdf ? await atual.pdf() : await folPdfDaFolha(atual.folha)
      pdf.save(folNomeArquivo(lerForm().titulo || nomeArquivo || titulo) + '.pdf')
    } catch (e) {
      console.warn('[folha] pdf', e)
      if (typeof toast === 'function') toast('Não foi possível gerar o PDF: ' + (e.message || e), 'error')
    } finally { restaura() }
  })
  atualizar()
  return { ov, atualizar, atual: () => atual }
}

if (typeof module !== 'undefined') {
  module.exports = { folReferenciaAcre, folGruposReferencia, folQuadroParaPng, folLegendaPdf, folQuadro, folDesenhos, folLegendaGrupos, folVista, folEscalaNumerica, folMetrosPorMm, folGrausTexto, folQuebrar, FOLHA_PT, FOLHA_LETRA_MIN_PT }
}
