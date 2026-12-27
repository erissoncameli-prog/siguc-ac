// Validação de Campo: o que a sugestão de "Incêndio evitado" busca fora do sistema (vento, relevo, rios e estradas,
// o que não queima). Tudo é ajuda: fonte que não responde devolve null e a sugestão sai mesmo assim. Prefixo vcf.

// Busca vento (direção/velocidade) do dia do evento no Open-Meteo, via proxy
// da mesma origem (/api/meteo). Datas recentes (≤90 dias) vêm da API forecast
// (que cobre o passado próximo); mais antigas, do arquivo histórico. Melhor
// esforço — falha em silêncio e o modelo cai para círculo.
async function vcfVento(lat, lng, dataHoraISO) {
  try {
    const d = new Date(dataHoraISO)
    if (isNaN(d)) return null
    const dia = d.toISOString().slice(0, 10)
    const idade = Math.floor((Date.now() - d.getTime()) / 86400000)  // dias
    let url
    if (idade >= 0 && idade <= 90) {
      // forecast cobre o passado recente (past_days) — resolve eventos novos
      url = '/api/geo?svc=meteo&service=forecast'
        + `&latitude=${lat}&longitude=${lng}`
        + `&past_days=${Math.min(92, idade + 2)}&forecast_days=1`
        + '&hourly=wind_speed_10m,wind_direction_10m&timezone=auto'
    } else {
      url = '/api/geo?svc=meteo&service=archive'
        + `&latitude=${lat}&longitude=${lng}`
        + `&start_date=${dia}&end_date=${dia}`
        + '&hourly=wind_speed_10m,wind_direction_10m&timezone=auto'
    }
    const resp = await fetch(url)
    if (!resp.ok) return null
    const j = await resp.json()
    const horas = j?.hourly?.time || []
    if (!horas.length) return null
    // Índice da hora mais próxima do evento (comparando 'YYYY-MM-DDTHH').
    const alvo = dataHoraISO.slice(0, 13)
    let idx = horas.findIndex(h => h.slice(0, 13) === alvo)
    if (idx < 0) idx = horas.findIndex(h => h.slice(0, 10) === dia)  // 1ª hora do dia
    if (idx < 0) idx = Math.min(12, horas.length - 1)
    const dir = j.hourly.wind_direction_10m?.[idx]
    const vel = j.hourly.wind_speed_10m?.[idx]
    if (dir == null || vel == null) return null
    return { dir: Number(dir), kmh: Number(vel) }
  } catch (e) { return null }
}

// Amostra a elevação ao redor do ponto (API pública, sem chave) e deriva
// declividade média (%) e aspecto (rumo de descida). Best-effort — falha
// em silêncio e o modelo ignora o relevo.
async function vcfRelevo(lat, lng) {
  try {
    const d = 300  // deslocamento das amostras (m)
    const dLat = d / 111320
    const dLng = d / (111320 * Math.cos(lat * Math.PI / 180))
    // Ordem: centro, Norte, Sul, Leste, Oeste
    const lats = [lat, lat + dLat, lat - dLat, lat, lat]
    const lngs = [lng, lng, lng, lng + dLng, lng - dLng]
    const url = '/api/geo?svc=meteo&service=elevation'
      + `&latitude=${lats.join(',')}&longitude=${lngs.join(',')}`
    const resp = await fetch(url)
    if (!resp.ok) return null
    const j = await resp.json()
    const e = j?.elevation
    if (!Array.isArray(e) || e.length < 5) return null
    const [, zN, zS, zE, zW] = e
    if ([zN, zS, zE, zW].some(v => v == null)) return null
    // Gradiente (aponta morro acima): +x=leste, +y=norte
    const gx = (zE - zW) / (2 * d)
    const gy = (zN - zS) / (2 * d)
    const slopePct = Math.sqrt(gx * gx + gy * gy) * 100
    // Aspecto = rumo de DESCIDA (vetor -gradiente), bússola 0=N
    let aspect = Math.atan2(-gx, -gy) * 180 / Math.PI
    if (aspect < 0) aspect += 360
    return { slopePct: Number(slopePct.toFixed(1)), aspect: Number(aspect.toFixed(0)) }
  } catch (e) { return null }
}

// Busca as BARREIRAS locais no OpenStreetMap via Overpass, num raio ao
// redor do ponto: cursos d'água + corpos d'água (aceiro natural) E
// estradas/ramais (highway) — que também barram o fogo na fronteira.
// Devolve { geojson, n, nAgua, nEstradas }. Best-effort; falha em silêncio.
async function vcfBarreiras(lat, lng, raioM) {
  try {
    const meiaLat = (raioM || 6000) / 111320
    const meiaLng = (raioM || 6000) / (111320 * Math.cos(lat * Math.PI / 180))
    const S = lat - meiaLat, N = lat + meiaLat
    const W = lng - meiaLng, E = lng + meiaLng
    const bbox = `${S},${W},${N},${E}`
    const ql = `[out:json][timeout:25];(`
      + `way["waterway"~"^(river|riverbank|canal|stream)$"](${bbox});`
      + `way["natural"="water"](${bbox});`
      + `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|track|road)$"](${bbox});`
      + `);out geom;`
    const ctrl = new AbortController()
    const to = setTimeout(() => ctrl.abort(), 32000)
    const resp = await fetch('/api/geo?svc=overpass', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(ql),
      signal: ctrl.signal,
    })
    clearTimeout(to)
    if (!resp.ok) return null
    const j = await resp.json()
    const els = (j?.elements || []).filter(el => el.type === 'way' && Array.isArray(el.geometry))
    if (!els.length) return null

    const geometries = []
    let nAgua = 0, nEstradas = 0
    const r6 = v => Math.round(v * 1e6) / 1e6      // ~0,1 m — encolhe o payload
    for (const el of els.slice(0, 150)) {           // limita para o corpo da RPC não estourar
      let coords = el.geometry.map(g => [r6(g.lon), r6(g.lat)])
      // Afina vias muito detalhadas (mantém no máx. ~40 vértices)
      if (coords.length > 40) {
        const passo = Math.ceil(coords.length / 40)
        const fim = coords[coords.length - 1]
        coords = coords.filter((_, i) => i % passo === 0)
        if (coords[coords.length - 1] !== fim) coords.push(fim)
      }
      if (coords.length < 2) continue
      const tags = el.tags || {}
      if (tags.highway) nEstradas++; else nAgua++
      const ehPoligono = (tags.natural === 'water' || tags.waterway === 'riverbank')
      const fechado = coords.length >= 4
        && coords[0][0] === coords[coords.length - 1][0]
        && coords[0][1] === coords[coords.length - 1][1]
      if (ehPoligono && fechado) {
        geometries.push({ type: 'Polygon', coordinates: [coords] })
      } else {
        geometries.push({ type: 'LineString', coordinates: coords })
      }
    }
    if (!geometries.length) return null
    return { geojson: { type: 'GeometryCollection', geometries }, n: geometries.length, nAgua, nEstradas }
  } catch (e) { return null }
}

// ── Combustível (MapBiomas) ─────────────────────────────────────────
// Lê os tiles de uso do solo do MapBiomas via proxy da mesma origem
// (/api/geo?svc=tile, desenhado do COG oficial da Coleção 11 — ano mais
// recente), classifica cada célula pela paleta oficial e devolve as áreas
// NÃO-flamáveis (água, urbano, mineração, solo exposto, praia, rochoso) para
// subtrair da cápsula. Tiles em Web Mercator (XYZ), zoom 12 (~38 m/px).
// Até 10/2026 o servidor pedia tiles da Coleção 8 que não existem no
// bucket: vinha sempre tile vazio e nada era subtraído, em silêncio.
const VCF_MB_TILE = (z, x, y) => `/api/geo?svc=tile&z=${z}&x=${x}&y=${y}`
const VCF_MB_Z = 12
// Paleta [r,g,b,flamável?] — classes não-flamáveis marcadas false.
const VCF_MB_PALETA = [
  [31,141,73,  true],  // 3  formação florestal
  [125,201,117,true],  // 4  formação savânica
  [4,56,29,    true],  // 5  mangue
  [0,119,133,  true],  // 6  floresta alagável
  [122,89,0,   true],  // 9  silvicultura
  [81,151,153, true],  // 11 campo alagado/área úmida
  [214,188,116,true],  // 12 formação campestre
  [237,222,142,true],  // 15 pastagem
  [255,239,195,true],  // 21 mosaico de usos
  [230,158,181,true],  // 18/19 agricultura
  [245,179,200,true],  // 39 soja
  [200,150,180,true],  // 20/40/41/62 outras lavouras
  [255,255,255,true],  // 27 não observado → não exclui
  [37,50,228,  false], // 33 rio/lago/oceano (água)
  [9,16,119,   false], // 31 aquicultura
  [212,39,30,  false], // 24 área urbanizada
  [156,0,39,   false], // 30 mineração
  [219,77,79,  false], // 25 outra área não vegetada
  [255,160,122,false], // 23 praia/duna/areal
  [173,81,0,   false], // 29 afloramento rochoso
  [255,170,95, true],  // 50 restinga herbácea (cores da Coleção 11)
]
function _vcfFlamavel(r, g, b) {
  let melhor = 0, dmin = Infinity
  for (let k = 0; k < VCF_MB_PALETA.length; k++) {
    const p = VCF_MB_PALETA[k]
    const d = (r-p[0])**2 + (g-p[1])**2 + (b-p[2])**2
    if (d < dmin) { dmin = d; melhor = k }
  }
  return VCF_MB_PALETA[melhor][3]
}
// lon/lat → tile XYZ + pixel (Web Mercator), no zoom z.
function _vcfTile(lon, lat, z) {
  const n = 2 ** z
  const fx = (lon + 180) / 360 * n
  const latRad = lat * Math.PI / 180
  const fy = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n
  return { xt: Math.floor(fx), yt: Math.floor(fy), px: (fx - Math.floor(fx)) * 256, py: (fy - Math.floor(fy)) * 256 }
}
function _vcfCarregarTile(z, xt, yt) {
  return new Promise(resolve => {
    const img = new Image()          // mesma origem (/api/…) → canvas não é "tainted"
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256
        const ctx = cv.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0)
        resolve(ctx.getImageData(0, 0, 256, 256).data)
      } catch (e) { resolve(null) }
    }
    img.onerror = () => resolve(null)
    img.src = VCF_MB_TILE(z, xt, yt)
  })
}

async function vcfCombustivel(lat, lng) {
  try {
    const raioM = 3500
    const dLat = raioM / 111320
    const dLng = raioM / (111320 * Math.cos(lat * Math.PI / 180))
    const minX = lng - dLng, maxX = lng + dLng
    const minY = lat - dLat, maxY = lat + dLat

    // Tiles que cobrem a bbox no zoom nativo
    const a = _vcfTile(minX, maxY, VCF_MB_Z)   // canto NO
    const b = _vcfTile(maxX, minY, VCF_MB_Z)   // canto SE
    const xt0 = Math.min(a.xt, b.xt), xt1 = Math.max(a.xt, b.xt)
    const yt0 = Math.min(a.yt, b.yt), yt1 = Math.max(a.yt, b.yt)
    if ((xt1 - xt0) > 3 || (yt1 - yt0) > 3) return null   // segurança

    const tiles = {}
    const pend = []
    for (let xt = xt0; xt <= xt1; xt++)
      for (let yt = yt0; yt <= yt1; yt++)
        pend.push(_vcfCarregarTile(VCF_MB_Z, xt, yt).then(d => { tiles[`${xt}_${yt}`] = d }))
    await Promise.all(pend)
    if (!Object.values(tiles).some(Boolean)) return null   // nenhum tile carregou

    // Grade de amostragem ~90 m sobre a bbox
    const outW = 78, outH = 78
    const cw = (maxX - minX) / outW, ch = (maxY - minY) / outH
    const nf = new Uint8Array(outW * outH)
    for (let j = 0; j < outH; j++) {
      const cy = maxY - (j + 0.5) * ch
      for (let i = 0; i < outW; i++) {
        const cx = minX + (i + 0.5) * cw
        const t = _vcfTile(cx, cy, VCF_MB_Z)
        const data = tiles[`${t.xt}_${t.yt}`]
        if (!data) continue
        const idx = (Math.min(255, t.py | 0) * 256 + Math.min(255, t.px | 0)) * 4
        if (data[idx + 3] < 10) continue            // pixel transparente = sem dado
        if (!_vcfFlamavel(data[idx], data[idx + 1], data[idx + 2])) nf[j * outW + i] = 1
      }
    }

    // Run-length horizontal das células não-flamáveis → retângulos
    const geometries = []
    for (let j = 0; j < outH; j++) {
      let run = -1
      for (let i = 0; i <= outW; i++) {
        const on = i < outW && nf[j * outW + i]
        if (on && run < 0) run = i
        else if (!on && run >= 0) {
          const r6 = v => Math.round(v * 1e6) / 1e6
          const xA = r6(minX + run * cw), xB = r6(minX + i * cw)
          const yT = r6(maxY - j * ch),   yB = r6(maxY - (j + 1) * ch)
          geometries.push({ type: 'Polygon',
            coordinates: [[[xA, yT], [xB, yT], [xB, yB], [xA, yB], [xA, yT]]] })
          run = -1
        }
      }
    }
    if (!geometries.length) return { geojson: null, n: 0, ok: true }   // tudo flamável
    return { geojson: { type: 'GeometryCollection', geometries }, n: geometries.length, ok: true }
  } catch (e) { return null }
}
