// ── Sigabio — PRADA: folhas cartográficas (prefixo `prm`) ───────────────
// Fonte ÚNICA de mapa do PRADA: a tela, o Word e o PDF usam o mesmo quadro. Tudo é SVG em milímetros, no plano UTM,
// então a escala numérica vale de verdade na folha impressa a 100%.
//
// O que cada norma pede e onde está:
//   Decreto 7.830/2012, art. 2º, IX   planta em escala mínima de 1:50.000 ........ PRM_ESCALAS, prmEscala
//   IN MMA 2/2014, art. 11, § 2º      SIRGAS 2000; UTM com fuso e zona ........... prmReferencia
//   IN MMA 2/2014, arts. 13 e 14, III ponto de amarração; vegetação nativa, APP, uso restrito, consolidada e RL ... PRM_CLASSE, prmVertices
//   IN MMA 2/2014, art. 17            imagem georreferenciada, com data e origem .. quadro "Imagem" de cada carta
//   IN SEMA-AC 2/2025 (compensação)   escala da NBR 8196, vértices e ART na planta  PRM_ESCALAS, quadro de vértices no Word
//   Decreto 89.817/1984               título, legenda, escala numérica e gráfica, projeção, datum, convergência e declinação, fontes e datas
// Dependências: turf, proj4, prada-regras.js, prada-geo.js. Nada sai do navegador.

const PRM_ESCALAS = [500, 1000, 2000, 5000, 10000, 20000, 50000]   // NBR 8196: 1, 2 e 5 e seus múltiplos de 10
const PRM_PAPEL = { A4: [297, 210], A3: [420, 297] }, PRM_MARGEM = { esq: 25, outras: 7 }, PRM_COL = 68   // mm; margens da folha de desenho
const PRM_FONTE = 'Helvetica, Arial, sans-serif', PRM_LETRA = 2.12   // mm: 6 pt, o mínimo da folha
const PRM_LEVANTAMENTO = { '': 'Não informado', sigef: 'Certificado no SIGEF/INCRA', gnss: 'GNSS geodésico', nav: 'GPS de navegação', imagem: 'Vetorização sobre imagem georreferenciada', car: 'Desenho do CAR (SICAR)' }
// Azul é só da água, verde é só da vegetação (convenção cartográfica): APP e RL a recompor têm cor e textura próprias
const PRM_CLASSE = {
  limite: { nome: 'Limite do imóvel', traco: '#111111', esp: .55 }, mata: { nome: 'Remanescente de vegetação nativa', cor: '#BBDCB2', traco: '#4F8A48', esp: .12 },
  consolidada: { nome: 'Área consolidada', cor: '#F7EDCB', traco: '#C9B36A', esp: .1 }, rl: { nome: 'Reserva Legal existente', cor: 'none', traco: '#14532D', esp: .3, pontilhado: 1 },
  agua: { nome: 'Massa d\'água', cor: '#A9CDEB', traco: '#1E6FB8', esp: .2 }, rio: { nome: 'Curso d\'água', traco: '#1E6FB8', esp: .4 }, nascente: { nome: 'Nascente', ponto: '#1E6FB8' },
}
const PRM_RECOMPOR = { APP: { nome: 'APP a recompor', cor: '#C2185B', clara: '#FF5FA8' }, RL: { nome: 'Reserva Legal a recompor', cor: '#B45309', clara: '#FFB347', textura: 1 } }

const _pmE = _prgE, _pmN = (v, c = 0) => prdF(v, c), _pmF = v => +v.toFixed(3)
const prmZona = lon => Math.floor((lon + 180) / 6) + 1
const _pmProj = {}, prmUtm = z => _pmProj[z] ||= proj4('+proj=longlat +ellps=GRS80 +towgs84=0,0,0 +no_defs', `+proj=utm +zone=${z} +south +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs`)
const prmEpsg = z => 31960 + z   // 18S = 31978, 19S = 31979
function prmGms(v, pos, neg, casas = 0) { const u = 10 ** casas; let s = Math.round(Math.abs(v) * 3600 * u) / u; const g = Math.floor(s / 3600); s -= g * 3600; const m = Math.floor(s / 60); s -= m * 60
  return `${g}°${String(m).padStart(2, '0')}'${s.toLocaleString('pt-BR', { minimumIntegerDigits: 2, minimumFractionDigits: casas, maximumFractionDigits: casas })}" ${v < 0 ? neg : pos}` }
const _pmAng = v => { const t = Math.round(Math.abs(v) * 60); return `${Math.floor(t / 60)}°${String(t % 60).padStart(2, '0')}'` }

// ── Norte: convergência meridiana e declinação magnética (WMM 2025) ─────
let _pmWmm = null
const prmBase = () => _pmWmm ||= fetch(prgArquivo('dados/wmm2025.json')).then(r => r.json())
// D em graus, leste positivo. `ano` decimal.
function prmDeclinacao(M, lat, lon, ano) {
  const r = Math.PI / 180, a = 6378.137, b = 6356.7523142, f = lat * r, s = Math.sin(f), c = Math.cos(f), N = a * a / Math.sqrt(a * a * c * c + b * b * s * s)
  const x = N * c, z = N * (b / a) ** 2 * s, R = Math.hypot(x, z), fg = Math.atan2(z, x), ct = Math.sin(fg), st = Math.cos(fg), psi = fg - f, dt = ano - M.epoca, P = [[1]], d = [[0]]
  let X = 0, Y = 0, Z = 0
  for (let n = 1; n <= M.n; n++) {
    P[n] = []; d[n] = []; const k = (6371.2 / R) ** (n + 2)
    for (let m = 0; m <= n; m++) {
      if (m === n) { const q = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n)); P[n][n] = q * st * P[n - 1][n - 1]; d[n][n] = q * (st * d[n - 1][n - 1] + ct * P[n - 1][n - 1]) }
      else { const q = Math.sqrt((n - 1) ** 2 - m * m) || 0, w = Math.sqrt(n * n - m * m), p2 = m <= n - 2 ? P[n - 2][m] : 0, d2 = m <= n - 2 ? d[n - 2][m] : 0; P[n][m] = ((2 * n - 1) * ct * P[n - 1][m] - q * p2) / w; d[n][m] = ((2 * n - 1) * (ct * d[n - 1][m] - st * P[n - 1][m]) - q * d2) / w }
      const i = n * (n + 1) / 2 + m, g = M.g[i] + dt * (M.dg[i] || 0), h = M.h[i] + dt * (M.dh[i] || 0), C = Math.cos(m * lon * r), S = Math.sin(m * lon * r)
      X += k * (g * C + h * S) * d[n][m]; Y += k * m * (g * S - h * C) * P[n][m] / st; Z -= k * (n + 1) * (g * C + h * S) * P[n][m]
    }
  }
  return Math.atan2(Y, X * Math.cos(psi) - Z * Math.sin(psi)) / r
}
// Ângulo do norte de quadrícula em relação ao geográfico (horário positivo), medido na própria projeção
function prmConvergencia(lat, lon, z) { const u = prmUtm(z), a = u.forward([lon, lat]), b = u.forward([lon, lat + 1e-3]); return -Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI }
function prmNortes(M, lat, lon, z, iso) {
  const d = /^(\d{4})-(\d{2})/.exec(iso || '') || [0, new Date().getFullYear(), 1], ano = Math.min(2029.99, +d[1] + (+d[2] - .5) / 12), D = prmDeclinacao(M, lat, lon, ano)
  return { D, var: prmDeclinacao(M, lat, lon, ano + .5) * 60 - prmDeclinacao(M, lat, lon, ano - .5) * 60, ano: Math.floor(ano), C: prmConvergencia(lat, lon, z) }
}

// ── Imagens ─────────────────────────────────────────────────────────────
// Cada imagem é um mosaico de blocos JPEG no plano UTM: x0 = oeste, y1 = norte, res = metros por pixel.
let _pmImgs = null
const _pmEnviadas = []   // imagens que o técnico enviou nesta página
const prmImagens = () => (_pmImgs ||= fetch(prgArquivo('dados/imagens.json')).then(r => r.json())).then(v => [..._pmEnviadas, ...v])
const _pmCobre = (im, b) => b[0] >= im.x0 && b[2] <= im.x0 + im.larg * im.res && b[3] <= im.y1 && b[1] >= im.y1 - im.alt * im.res
// Imagens que cobrem o imóvel inteiro, a de menor pixel primeiro
async function prmDisponiveis(p, uso) { const c = prmCena(p); if (!c) return []; return (await prmImagens()).filter(i => i.uso === uso && i.zona === c.zona && _pmCobre(i, c.bb)).sort((a, b) => a.pixel - b.pixel || a.res - b.res) }
async function prmEscolhida(p, uso) { const v = await prmDisponiveis(p, uso), id = p.imagens?.[uso]; return v.find(i => i.id === id) || v[0] || null }
// Brasão do Estado: em bytes para o Word e em texto para o SVG, que não abre arquivo de fora
let _pmBrasao = null
const prmBrasao = () => _pmBrasao ||= fetch(prgArquivo('dados/brasao.png')).then(r => { if (!r.ok) throw new Error('brasão'); return r.arrayBuffer() }).then(b => { const u = new Uint8Array(b); let s = ''; for (const x of u) s += String.fromCharCode(x); return { bytes: u, url: 'data:image/png;base64,' + btoa(s) } }).catch(e => { _pmBrasao = null; throw e })
const _pmBloco = new Map()
function _pmCarregar(url) { if (!_pmBloco.has(url)) { if (_pmBloco.size > 60) _pmBloco.clear(); _pmBloco.set(url, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('imagem ' + url)); i.src = prgArquivo(url) })) } return _pmBloco.get(url) }
// Recorte da imagem para a janela UTM [x0,y0,x1,y1], em `px` pixels de largura
async function prmRecorte(im, j, px) {
  const c = document.createElement('canvas'), k = px / (j[2] - j[0]); c.width = Math.round(px); c.height = Math.round((j[3] - j[1]) * k); const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'
  const por = (fonte, ux, uy, l, a) => x.drawImage(fonte, (ux - j[0]) * k, (j[3] - uy) * k, l * im.res * k + .6, a * im.res * k + .6)
  if (im.tela) por(im.tela, im.x0, im.y1, im.larg, im.alt)
  else { const B = im.bloco * im.res, t = []
    for (let i = Math.max(0, Math.floor((j[0] - im.x0) / B)); im.x0 + i * B < j[2] && i * im.bloco < im.larg; i++) for (let l = Math.max(0, Math.floor((im.y1 - j[3]) / B)); im.y1 - l * B > j[1] && l * im.bloco < im.alt; l++) t.push(_pmCarregar(`dados/img/${im.id}/${i}_${l}.jpg`).then(q => por(q, im.x0 + i * B, im.y1 - l * B, q.naturalWidth, q.naturalHeight)))
    await Promise.all(t) }
  return c.toDataURL('image/jpeg', .9)
}
// GeoTIFF do técnico (drone, Planet, CBERS…): reprojeta para o UTM do imóvel, no recorte da folha, e estica o contraste
async function prmLerGeotiff(arq, p, meta) {
  const c = prmCena(p); if (!c) throw new Error('Envie antes o limite do imóvel: a imagem é recortada em volta dele.')
  let t; try { t = await (await GeoTIFF.fromBlob(arq)).getImage() } catch (e) { throw new Error('Este arquivo não é um GeoTIFF legível.') }
  const k = t.getGeoKeys?.() || {}, epsg = k.ProjectedCSTypeGeoKey || k.GeographicTypeGeoKey, defs = { 4674: 0, 4326: 0, 31978: 18, 31979: 19, 32718: 18, 32719: 19 }
  if (!(epsg in defs)) throw new Error('A imagem precisa estar em SIRGAS 2000 ou WGS 84, geográficas ou UTM 18 S ou 19 S.')
  let o, r; try { o = t.getOrigin(); r = t.getResolution() } catch (e) { throw new Error('A imagem não está georreferenciada.') }
  const W = t.getWidth(), H = t.getHeight(), pl = prmPlano(p), qf = _pmQuadroFolha(pl.papel), dn = (pl.denom || 0) / 2000, lado = .68 * Math.max(c.bb[2] - c.bb[0], c.bb[3] - c.bb[1]), mx = Math.max(qf[0] * dn, lado), my = Math.max(qf[1] * dn, lado), J = [c.cx[0] - mx, c.cx[1] - my, c.cx[0] + mx, c.cx[1] + my], u = prmUtm(c.zona), zi = defs[epsg]
  const pix = (E, N) => { let q; if (zi === c.zona) q = [E, N]; else { q = u.inverse([E, N]); if (zi) q = prmUtm(zi).forward(q) } return [(q[0] - o[0]) / r[0], (q[1] - o[1]) / r[1]] }
  const quina = [[J[0], J[1]], [J[2], J[1]], [J[0], J[3]], [J[2], J[3]]].map(q => pix(...q)), b = [[c.bb[0], c.bb[1]], [c.bb[2], c.bb[1]], [c.bb[0], c.bb[3]], [c.bb[2], c.bb[3]]].map(q => pix(...q))
  if (b.some(([x, y]) => x < 0 || y < 0 || x > W || y > H)) throw new Error('A imagem não cobre o imóvel inteiro.')
  const jx = [Math.max(0, Math.floor(Math.min(...quina.map(q => q[0])))), Math.max(0, Math.floor(Math.min(...quina.map(q => q[1])))), Math.min(W, Math.ceil(Math.max(...quina.map(q => q[0])))), Math.min(H, Math.ceil(Math.max(...quina.map(q => q[1]))))]
  const resM = zi ? Math.abs(r[0]) : Math.abs(r[0]) * 111320 * Math.cos(c.centro[1] * Math.PI / 180), S = Math.min(1, 2600 / Math.max(jx[2] - jx[0], jx[3] - jx[1])), lw = Math.max(1, Math.round((jx[2] - jx[0]) * S)), lh = Math.max(1, Math.round((jx[3] - jx[1]) * S)), ns = t.getSamplesPerPixel()
  const d = await t.readRasters({ window: jx, width: lw, height: lh, samples: ns >= 3 ? [0, 1, 2] : [0], resampleMethod: 'bilinear' }), B = ns >= 3 ? [d[0], d[1], d[2]] : [d[0], d[0], d[0]]
  const lim = B.map(v => { const a = []; for (let i = 0; i < v.length; i += Math.max(1, v.length >> 15)) if (v[i] > 0) a.push(v[i]); a.sort((x, y) => x - y); return v instanceof Uint8Array ? [0, 255] : [a[Math.floor(a.length * .01)] || 0, a[Math.floor(a.length * .99)] || 1] })
  const res = Math.max(resM / S, (J[2] - J[0]) / 2600), w = Math.round((J[2] - J[0]) / res), h = Math.round((J[3] - J[1]) / res), tela = document.createElement('canvas'); tela.width = w; tela.height = h; const ctx = tela.getContext('2d'), out = ctx.createImageData(w, h), M = 24, ms = []
  for (let y = 0; y <= M; y++) for (let x = 0; x <= M; x++) ms.push(pix(J[0] + (J[2] - J[0]) * x / M, J[3] - (J[3] - J[1]) * y / M))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {   // malha de 24×24 com interpolação: erro bem menor que um pixel
    const fx = (x + .5) / w * M, fy = (y + .5) / h * M, i = Math.min(M - 1, fx | 0), l = Math.min(M - 1, fy | 0), a = fx - i, e = fy - l, q = n => { const s = l * (M + 1) + i; return (ms[s][n] * (1 - a) + ms[s + 1][n] * a) * (1 - e) + (ms[s + M + 1][n] * (1 - a) + ms[s + M + 2][n] * a) * e }
    const px = Math.floor((q(0) - jx[0]) * S), py = Math.floor((q(1) - jx[1]) * S), o4 = (y * w + x) * 4
    if (px < 0 || py < 0 || px >= lw || py >= lh) { out.data[o4] = out.data[o4 + 1] = out.data[o4 + 2] = out.data[o4 + 3] = 255; continue }
    for (let n = 0; n < 3; n++) out.data[o4 + n] = (B[n][py * lw + px] - lim[n][0]) / (lim[n][1] - lim[n][0]) * 255; out.data[o4 + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
  const im = { id: 'env-' + Math.random().toString(36).slice(2, 8), zona: c.zona, x0: J[0], y1: J[3], res, larg: w, alt: h, tela, enviada: true, resolucao: +resM.toFixed(resM < 1 ? 2 : 1), ...meta }; _pmEnviadas.push(im); return im
}

// ── Cena: o imóvel no plano UTM e a escala que cabe ─────────────────────
function prmCena(p) {
  const l = p.geo?.limite; if (!l) return null
  const centro = turf.centerOfMass(l).geometry.coordinates, zona = prmZona(centro[0]), u = prmUtm(zona), q = turf.coordAll(l).map(c => u.forward(c)), xs = q.map(c => c[0]), ys = q.map(c => c[1]), bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  return { zona, centro, bb, mc: zona * 6 - 183, cx: [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2] }
}
// Maior escala normalizada em que o imóvel cabe no quadro com folga; null = não cabe nem em 1:50.000
const prmEscala = (c, w, h, escolha) => { const cabe = d => (c.bb[2] - c.bb[0]) * 1000 / d <= w * .94 && (c.bb[3] - c.bb[1]) * 1000 / d <= h * .94; return escolha && cabe(escolha) ? escolha : PRM_ESCALAS.find(cabe) || null }
const _pmQuadroFolha = papel => { const [W, H] = PRM_PAPEL[papel]; return [W - PRM_MARGEM.esq - PRM_MARGEM.outras - PRM_COL - 2, H - 2 * PRM_MARGEM.outras] }
// Papel e escala das plantas: A4; se não couber em 1:50.000, A3
function prmPlano(p) { const c = prmCena(p); if (!c) return null; for (const papel of ['A4', 'A3']) { const [w, h] = _pmQuadroFolha(papel), d = prmEscala(c, w - 11, h - 11, +p.escala || 0); if (d) return { papel, denom: d } } return { papel: 'A3', denom: null } }

// ── Peças de SVG ────────────────────────────────────────────────────────
let _pmId = 0
const _pmT = (x, y, t, { mm = PRM_LETRA, neg, anc, cor = '#14211A', gira, halo } = {}) => { const a = `x="${_pmF(x)}" y="${_pmF(y)}" font-family="${PRM_FONTE}" font-size="${_pmF(mm)}"${neg ? ' font-weight="bold"' : ''}${anc ? ` text-anchor="${anc}"` : ''}${gira ? ` transform="rotate(${gira} ${_pmF(x)} ${_pmF(y)})"` : ''}`
  return (halo ? `<text ${a} fill="${halo}" stroke="${halo}" stroke-width="${_pmF(mm * .28)}" stroke-linejoin="round">${_pmE(t)}</text>` : '') + `<text ${a} fill="${cor}">${_pmE(t)}</text>` }
let _pmCtx = null
function _pmLarg(t, mm, neg) { _pmCtx ||= document.createElement('canvas').getContext('2d'); _pmCtx.font = `${neg ? 'bold ' : ''}100px Arial, Helvetica, sans-serif`; return _pmCtx.measureText(t).width / 100 * mm }
function _pmQuebra(t, w, mm, neg) { const l = []; let a = ''; for (const p of String(t).split(/\s+/)) { const n = a ? a + ' ' + p : p; if (a && _pmLarg(n, mm, neg) > w) { l.push(a); a = p } else a = n } if (a) l.push(a); return l }
const _pmAneis = g => g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
const _pmCam = (g, P) => { const f = /Polygon/.test(g.type) ? 'Z' : ''; return _pmAneis(g).map(r => r.map((c, i) => { const [x, y] = P(c); return (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2) }).join('') + f).join('') }
function _pmTextura(id, d, bb, cor, passo = 1.5) {   // linhas a 45° recortadas pela área (padrão de SVG não sai no PDF)
  const l = []; for (let k = bb[0] - (bb[3] - bb[1]); k < bb[2]; k += passo) l.push(`M${k.toFixed(2)} ${bb[3].toFixed(2)}L${(k + bb[3] - bb[1]).toFixed(2)} ${bb[1].toFixed(2)}`)
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${l.join('')}" fill="none" stroke="${cor}" stroke-width=".16"/></g>` }

const _pmFina = q => { const a = q.aneis[0] || []; let s = 0; for (let i = 1; i < a.length; i++) s += a[i - 1][0] * a[i][1] - a[i][0] * a[i - 1][1]; return Math.abs(s) / 2 < .25 * (q.bb[2] - q.bb[0]) * (q.bb[3] - q.bb[1]) }

// ── O quadro: imagem ou planta, grade UTM rotulada e camadas ────────────
// o: { W, H (mm, com a faixa dos rótulos), base: 'planta'|'2008'|'atual', denom, letra (fator), ppm (pixels por mm), dentro (norte e escala no mapa), destaque }
async function prmQuadro(p, o) {
  const c = prmCena(p); if (!c) return null
  const L = PRM_LETRA * (o.letra || 1), f = L * 2.3, w = o.W - 2 * f, h = o.H - 2 * f, denom = o.livre ? Math.max((c.bb[2] - c.bb[0]) / w, (c.bb[3] - c.bb[1]) / h) * 1120 : prmEscala(c, w, h, o.denom), id = 'pm' + (++_pmId); if (!denom) return null
  const k = 1000 / denom, J = [c.cx[0] - w / 2 / k, c.cx[1] - h / 2 / k, c.cx[0] + w / 2 / k, c.cx[1] + h / 2 / k], u = prmUtm(c.zona), P = ll => { const [E, N] = u.forward(ll); return [f + (E - J[0]) * k, f + (J[3] - N) * k] }
  const img = o.base === 'planta' ? null : await prmEscolhida(p, o.base), s = [], foto = !!img, leg = new Set(['limite'])
  s.push(`<clipPath id="${id}"><rect x="${_pmF(f)}" y="${_pmF(f)}" width="${_pmF(w)}" height="${_pmF(h)}"/></clipPath><g clip-path="url(#${id})"><rect x="${_pmF(f)}" y="${_pmF(f)}" width="${_pmF(w)}" height="${_pmF(h)}" fill="#FFFFFF"/>`)
  if (img) s.push(`<image x="${_pmF(f)}" y="${_pmF(f)}" width="${_pmF(w)}" height="${_pmF(h)}" preserveAspectRatio="none" href="${await prmRecorte(img, J, Math.min(w * (o.ppm || 8), (J[2] - J[0]) / img.res * 3))}"/>`)
  const casa = (d, cor, e) => `<path d="${d}" fill="none" stroke="#10160F" stroke-opacity=".75" stroke-width="${_pmF(e * 2.1)}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${cor}" stroke-width="${_pmF(e)}" stroke-linejoin="round"/>`
  const ordem = ['consolidada', 'mata', 'rl', 'agua', 'rio'], ctx = [...(p.geo.contexto || [])].sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))
  for (const x of ctx) { const t = PRM_CLASSE[x.tipo]; if (!t || (foto && !['rio', 'agua'].includes(x.tipo))) continue; const d = _pmCam(x.geometry, P); leg.add(x.tipo)
    s.push(foto ? `<path d="${d}" fill="none" stroke="#7FD6FF" stroke-width=".35"/>` : `<path d="${d}" fill="${/Polygon/.test(x.geometry.type) ? t.cor || 'none' : 'none'}" fill-rule="evenodd" stroke="${t.traco}" stroke-width="${t.esp}"${t.pontilhado ? ' stroke-dasharray="1.2 .8"' : ''} stroke-linejoin="round"/>`) }
  // áreas a recompor: na planta, por etapa; na imagem, só o contorno, para a cobertura ficar à vista
  const rot = [], etiq = [], caixas = [], bate = b => caixas.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])
  const vs = !foto && !o.dentro ? prmVertices(p) : []
  if (vs.length) { const cc = P(c.centro), todos = vs.length <= 40   // vértices e ponto de amarração (IN MMA 2/2014, art. 13, III)
    vs.forEach((q, i) => { if (!todos && i) return; const [x, y] = P(q.ll), a = Math.atan2(y - cc[1], x - cc[0]), tx = x + Math.cos(a) * 2.6, ty = y + Math.sin(a) * 2.4 + L * .35, m = _pmLarg(q.id, L) / 2; q.sim = i ? `<circle cx="${_pmF(x)}" cy="${_pmF(y)}" r=".45" fill="#FFFFFF" stroke="#111111" stroke-width=".2"/>` : `<path d="M${_pmF(x)} ${_pmF(y - 1.25)}l1.1 1.9h-2.2z" fill="#111111"/>`; caixas.push([tx - m, ty - L, tx + m, ty + L * .2], [x - .8, y - .8, x + .8, y + .8]); rot.push(_pmT(tx, ty, q.id, { mm: L, anc: 'middle', halo: '#FFFFFF' })) }); leg.add('vertice') }
  p.areas.forEach((a, i) => { if (!a.geom) return; const g = prdGrupo(a), t = PRM_RECOMPOR[g], d = _pmCam(a.geom, P), q = _pmAneis(a.geom).flat().map(P), bb = [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]; leg.add(g)
    s.push(`<g data-area="${_pmE(a.id)}" opacity="${!o.destaque || o.destaque === a.id ? 1 : .4}"><title>${_pmE(a.nome)}: ${prdF(a.ha)} ha</title>`)
    if (foto) s.push(casa(d, t.clara, .38))
    else { const fx = prgEtapas(a, p.imovel.dataTca), n = Math.max(1, ...fx.map(v => v.properties.etapa)); if (fx.length > 1) leg.add('etapa')
      for (const v of fx) { const e = v.properties.etapa, op = .85 - .6 * (e - 1) / Math.max(1, n - 1); s.push(`<path d="${_pmCam(v.geometry, P)}" fill="${t.cor}" fill-opacity="${op.toFixed(2)}" stroke="${t.cor}" stroke-width=".15"/>`)
        const m = turf.pointOnFeature(v).geometry.coordinates, z = P(m), fb = _pmAneis(v.geometry).flat().map(P), lw = Math.max(...fb.map(r => r[0])) - Math.min(...fb.map(r => r[0])), lh = Math.max(...fb.map(r => r[1])) - Math.min(...fb.map(r => r[1])); const nb = [z[0] - L * .5, z[1] - L * .5, z[0] + L * .5, z[1] + L * .5]; if (fx.length > 1 && Math.min(lw, lh) > L * 1.5 && !bate(nb)) caixas.push(nb), rot.push(_pmT(z[0], z[1] + L * .36, e, { mm: L, neg: 1, anc: 'middle', cor: '#14211A', halo: '#FFFFFF' })) }
      if (t.textura) s.push(_pmTextura(`${id}t${i}`, d, bb, t.cor)) 
      s.push(`<path d="${d}" fill="none" stroke="${t.cor}" stroke-width=".3" stroke-linejoin="round"/>`) }
    s.push('</g>')
    etiq.push({ r: `A${i + 1}`, t, bb, aneis: _pmAneis(a.geom).map(v => v.map(P)), meio: P(turf.pointOnFeature(turf.feature(a.geom)).geometry.coordinates) }) })
  // código da área: num lugar livre, nunca em cima de outra área (o leitor trocaria uma pela outra)
  const dentroDe = (q, x, y) => q.aneis.reduce((d, v) => { for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i][1] > y) !== (v[j][1] > y) && x < (v[j][0] - v[i][0]) * (y - v[i][1]) / (v[j][1] - v[i][1]) + v[i][0]) d = !d; return d }, false)
  for (const q of etiq) { const { bb, t, meio: [ax, ay] } = q, lw = _pmLarg(q.r, L * 1.15, 1) + L, lh = L * 1.75, mx = (bb[0] + bb[2]) / 2 - lw / 2, my = (bb[1] + bb[3]) / 2 - lh / 2, g = 1.6, fina = Math.min(bb[2] - bb[0], bb[3] - bb[1]) < 4 || _pmFina(q)
    const perto = [[ax + g, ay - lh - g], [ax - lw - g, ay + g], [ax + g, ay + g], [ax - lw - g, ay - lh - g]], borda = [[bb[2] + .8, my], [bb[2] + .8, my + lh * 1.3], [bb[2] + .8, my - lh * 1.3], [bb[0] - lw - .8, my], [mx, bb[3] + .8], [mx, bb[1] - lh - .8], [bb[2] + .8, bb[3] - lh], [bb[0] - lw - .8, bb[3] - lh]]
    const serve = ([x, y]) => x > f + .5 && y > f + .5 && x + lw < o.W - f - .5 && y + lh < o.H - f - .5 && !bate([x - .3, y - .3, x + lw + .3, y + lh + .3]) && !etiq.some(k => k !== q && [[x, y], [x + lw, y], [x, y + lh], [x + lw, y + lh], [x + lw / 2, y + lh / 2]].some(c => dentroDe(k, ...c)))
    const todas = fina ? [...perto, ...borda] : [...borda, ...perto], [x, y] = todas.find(serve) || [Math.min(o.W - f - lw - 1, Math.max(f + 1, ax)), Math.min(o.H - f - lh - 1, Math.max(f + 1, ay))]; caixas.push([x, y, x + lw, y + lh])
    rot.push(`<rect x="${_pmF(x)}" y="${_pmF(y)}" width="${_pmF(lw)}" height="${_pmF(lh)}" rx=".5" fill="#FFFFFF" stroke="${t.cor}" stroke-width=".2"/>` + _pmT(x + lw / 2, y + L * 1.28, q.r, { mm: L * 1.15, neg: 1, anc: 'middle', cor: t.cor })) }
  const dl = _pmCam(p.geo.limite.geometry, P); s.push(foto ? casa(dl, '#FFE600', .5) : `<path d="${dl}" fill="none" stroke="#111111" stroke-width=".55" stroke-linejoin="round"/>`)
  s.push(...vs.map(q => q.sim || ''))
  // grade UTM: passo redondo entre ~3 e 7 cm
  const passo = [50, 100, 200, 500, 1000, 2000, 5000, 10000].find(v => v * k >= (o.dentro ? 15 : 28) * (o.letra || 1)) || 10000, cg = foto ? '#FFFFFF' : '#5B6B62', og = foto ? .55 : .45, rg = []
  for (let E = Math.ceil(J[0] / passo) * passo; E < J[2]; E += passo) { const x = f + (E - J[0]) * k; s.push(`<path d="M${_pmF(x)} ${_pmF(f)}V${_pmF(f + h)}" stroke="${cg}" stroke-opacity="${og}" stroke-width=".1"/>`); if (x > f + L * 4 && x < f + w - L * 4) for (const y of [f - L * .55, f + h + L * 1.3]) rg.push(_pmT(x, y, _pmN(E) + ' mE', { mm: L, anc: 'middle' })) }
  for (let N = Math.ceil(J[1] / passo) * passo; N < J[3]; N += passo) { const y = f + (J[3] - N) * k; s.push(`<path d="M${_pmF(f)} ${_pmF(y)}H${_pmF(f + w)}" stroke="${cg}" stroke-opacity="${og}" stroke-width=".1"/>`); if (y > f + L * 5 && y < f + h - L * 5) { rg.push(_pmT(f - L * .55, y, _pmN(N) + ' mN', { mm: L, anc: 'middle', gira: -90 }), _pmT(f + w + L * 1.3, y, _pmN(N) + ' mN', { mm: L, anc: 'middle', gira: -90 })) } }
  s.push(...rot)
  if (o.dentro) { const e = prmBarra(w * .3, denom), n = await prmBase().then(M => prmNortes(M, c.centro[1], c.centro[0], c.zona, p.imovel.dataTca)).catch(() => null)
    s.push(`<rect x="${_pmF(f + 2)}" y="${_pmF(f + h - L * 3 - 2)}" width="${_pmF(e.mm + L * 4.2)}" height="${_pmF(L * 3)}" rx="1" fill="#FFFFFF" fill-opacity=".9"/>${_pmDesenhaBarra(f + 2 + L, f + h - L * 2.1 - 2, e, L)}`, `<circle cx="${_pmF(f + w - L * 3)}" cy="${_pmF(f + L * 3)}" r="${_pmF(L * 2.5)}" fill="#FFFFFF" fill-opacity=".9"/>${_pmSeta(f + w - L * 3, f + L * 4.2, L * 2.6, n?.C || 0, L)}`) }
  s.push('</g>', `<rect x="${_pmF(f)}" y="${_pmF(f)}" width="${_pmF(w)}" height="${_pmF(h)}" fill="none" stroke="#111111" stroke-width=".3"/>`, ...rg)
  return { svg: s.join(''), denom, img, leg, cena: c, J, passo, ampliada: img ? img.resolucao * k : 0 }
}
function _pmSeta(x, y, t, C, L) { return `<g transform="rotate(${_pmF(-C)} ${_pmF(x)} ${_pmF(y)})"><path d="M${_pmF(x)} ${_pmF(y - t)}L${_pmF(x + t * .3)} ${_pmF(y)}L${_pmF(x)} ${_pmF(y - t * .22)}Z" fill="#111111"/><path d="M${_pmF(x)} ${_pmF(y - t)}L${_pmF(x - t * .3)} ${_pmF(y)}L${_pmF(x)} ${_pmF(y - t * .22)}Z" fill="#FFFFFF" stroke="#111111" stroke-width=".15"/></g>` + _pmT(x, y - t - L * .25, 'N', { mm: L, neg: 1, anc: 'middle' }) }
// escala gráfica: 4 partes, a primeira dividida ao meio
function prmBarra(maxMm, denom) { const a = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20].find(v => v * 1000 / denom <= maxMm) || 20; return { m: a, mm: a * 1000 / denom } }
function _pmDesenhaBarra(x, y, e, L) { const q = e.mm / 4, kmU = e.m >= 2000, r = v => kmU ? _pmN(v / 1000, v % 1000 ? 1 : 0) : _pmN(v); return [0, 1, 2, 3].map(i => `<rect x="${_pmF(x + q * i)}" y="${_pmF(y)}" width="${_pmF(q)}" height="${_pmF(L * .5)}" fill="${i % 2 ? '#FFFFFF' : '#111111'}" stroke="#111111" stroke-width=".15"/>`).join('') + [0, 2, 4].filter(i => i !== 2 || e.mm > L * 12).map(i => _pmT(x + q * i, y + L * 1.6, r(e.m * i / 4) + (i === 4 ? kmU ? ' km' : ' m' : ''), { mm: L, anc: 'middle' })).join('') }

// Vértices do contorno externo: P1 é o mais ao norte e serve de ponto de amarração. Azimute de quadrícula e distância ao próximo.
function prmVertices(p) {
  const c = prmCena(p); if (!c) return []
  const poli = _prgPolis(p.geo.limite).map(x => x[0]).sort((a, b) => prgArea({ type: 'Polygon', coordinates: [b] }) - prgArea({ type: 'Polygon', coordinates: [a] }))[0].slice(0, -1), u = prmUtm(c.zona)
  let r = poli.map(ll => ({ ll, en: u.forward(ll) })); let s = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; s += a.en[0] * b.en[1] - b.en[0] * a.en[1] }); if (s > 0) r.reverse()   // sentido horário
  const n = r.reduce((m, q, i) => q.en[1] > r[m].en[1] ? i : m, 0); r = [...r.slice(n), ...r.slice(0, n)]
  return r.map((a, i) => { const b = r[(i + 1) % r.length], dE = b.en[0] - a.en[0], dN = b.en[1] - a.en[1]; return { id: 'P' + (i + 1), ...a, az: (Math.atan2(dE, dN) * 180 / Math.PI + 360) % 360, dist: Math.hypot(dE, dN), para: 'P' + ((i + 1) % r.length + 1) } })
}

// ── Mapa de localização: o Estado (policônica) e a situação (UTM) ───────
const _pmPoli = () => _pmProj.poli ||= proj4('+proj=longlat +ellps=GRS80 +towgs84=0,0,0 +no_defs', '+proj=poly +lat_0=0 +lon_0=-70.5 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs')
const PRM_ROTULO = { 'Santa Rosa do Purus': [-70.25, -9.72], 'Manoel Urbano': [-69.95, -9.02], 'Acrelândia': [-66.98, -9.78], 'Senador Guiomard': [-67.42, -10.06], 'Plácido de Castro': [-67.3, -10.3], 'Porto Acre': [-67.62, -9.6], 'Rodrigues Alves': [-73.1, -7.78], 'Cruzeiro do Sul': [-72.75, -8.02], 'Jordão': [-71.9, -9.3], 'Marechal Thaumaturgo': [-72.75, -9.02] }
function _pmEstado(mun, W, H, denom, { letra = 1, grade = true, munic, ponto }) {
  const u = _pmPoli(), L = PRM_LETRA * letra, f = grade ? L * 2.3 : 0, w = W - 2 * f, h = H - 2 * f, k = 1000 / denom, c = u.forward([-70.3, -9.13]), P = ll => { const q = u.forward(ll); return [f + w / 2 + (q[0] - c[0]) * k, f + h / 2 - (q[1] - c[1]) * k] }, id = 'pm' + (++_pmId), s = [`<clipPath id="${id}"><rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}"/></clipPath><g clip-path="url(#${id})"><rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}" fill="#FFFFFF"/>`], rg = []
  if (grade) { const li = (fn, a, b) => { const v = []; for (let t = 0; t <= 20; t++) v.push(P(fn(a + (b - a) * t / 20))); return v }
    for (let g = -75; g <= -66; g++) { const v = li(t => [g, t], -12.5, -6); s.push(`<path d="M${v.map(q => q.map(_pmF).join(' ')).join('L')}" fill="none" stroke="#5B6B62" stroke-opacity=".4" stroke-width=".1"/>`); const at = y => { for (let i = 1; i < v.length; i++) if ((v[i - 1][1] - y) * (v[i][1] - y) <= 0) return v[i - 1][0] + (v[i][0] - v[i - 1][0]) * (y - v[i - 1][1]) / (v[i][1] - v[i - 1][1]) }; for (const [y, ty] of [[f, f - L * .55], [f + h, f + h + L * 1.3]]) { const x = at(y); if (x > f + 4 && x < f + w - 4) rg.push(_pmT(x, ty, `${-g}° W`, { mm: L, anc: 'middle' })) } }
    for (let g = -12; g <= -6; g++) { const v = li(t => [t, g], -76, -64); s.push(`<path d="M${v.map(q => q.map(_pmF).join(' ')).join('L')}" fill="none" stroke="#5B6B62" stroke-opacity=".4" stroke-width=".1"/>`); const at = x => { for (let i = 1; i < v.length; i++) if ((v[i - 1][0] - x) * (v[i][0] - x) <= 0) return v[i - 1][1] + (v[i][1] - v[i - 1][1]) * (x - v[i - 1][0]) / (v[i][0] - v[i - 1][0]) }; for (const [x, tx] of [[f, f - L * .55], [f + w, f + w + L * 1.3]]) { const y = at(x); if (y > f + 4 && y < f + h - 4) rg.push(_pmT(tx, y, `${-g}° S`, { mm: L, anc: 'middle', gira: -90 })) } } }
  for (const m of mun.features) { const e = m.properties.nome === munic; s.push(`<path d="${_pmCam(m.geometry, P)}" fill="${e ? '#F4D35E' : '#F7EDCB'}" stroke="#7A6A3A" stroke-width="${grade ? .12 : .06}"/>`); if (grade) { const cm = turf.centerOfMass(m), t = P(PRM_ROTULO[m.properties.nome] || (turf.booleanPointInPolygon(cm, m) ? cm : turf.pointOnFeature(m)).geometry.coordinates), z = P(ponto), lg = _pmLarg(m.properties.nome, L) / 2; if (Math.abs(t[1] - .7 - z[1]) < 2.6 && Math.abs(t[0] - z[0]) < lg + 1.6) t[1] = z[1] + (t[1] - .7 > z[1] ? 4 : -2.2); rg.push(_pmT(t[0], t[1], m.properties.nome, { mm: L, anc: 'middle', neg: e, halo: '#FFFFFF' })) } }
  const q = P(ponto); s.push('</g>'); rg.push(`<circle cx="${_pmF(q[0])}" cy="${_pmF(q[1])}" r="${grade ? 1.3 : .9}" fill="#C2185B" stroke="#FFFFFF" stroke-width=".3"/>`)
  if (grade) rg.push(`<rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}" fill="none" stroke="#111111" stroke-width=".3"/>`)
  return s.join('') + rg.join('')
}
async function _pmSituacao(p, mun, W, H, denom) {
  const c = prmCena(p), L = PRM_LETRA, f = L * 2.3, w = W - 2 * f, h = H - 2 * f, k = 1000 / denom, J = [c.cx[0] - w / 2 / k, c.cx[1] - h / 2 / k, c.cx[0] + w / 2 / k, c.cx[1] + h / 2 / k], u = prmUtm(c.zona), P = ll => { const q = u.forward(ll); return [f + (q[0] - J[0]) * k, f + (J[3] - q[1]) * k] }, id = 'pm' + (++_pmId)
  const img = (await prmImagens()).filter(i => i.uso === 'atual' && i.zona === c.zona && !i.enviada && _pmCobre(i, c.bb)).sort((a, b) => b.larg * b.res - a.larg * a.res)[0], s = [`<clipPath id="${id}"><rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}"/></clipPath><g clip-path="url(#${id})"><rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}" fill="#F7EDCB"/>`], rg = []
  if (img) s.push(`<image x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}" preserveAspectRatio="none" href="${await prmRecorte(img, J, w * 8)}"/>`)
  for (const m of mun.features) { s.push(`<path d="${_pmCam(m.geometry, P)}" fill="none" stroke="#111111" stroke-width=".7" stroke-opacity=".7"/><path d="${_pmCam(m.geometry, P)}" fill="none" stroke="#FFFFFF" stroke-width=".35" stroke-dasharray="2.2 .8"/>`); const r = turf.bboxClip(m, [...u.inverse([J[0], J[1]]), ...u.inverse([J[2], J[3]])]); if (r.geometry.coordinates.flat(3).length > 7 && prgHa(r) > 3000) { const im = P(c.centro); let q = null, mel = 0
      for (let i = 1; i < 16; i++) for (let l = 1; l < 9; l++) { const x = f + w * i / 16, y = f + h * l / 9, n = Math.min(Math.hypot(x - im[0], y - im[1]), (x - f) * .9, (f + w - x) * .9, (y - f) * 2, (f + h - y) * 2); const cab = dx => turf.booleanPointInPolygon(u.inverse([J[0] + (x + dx - f) / k, J[3] - (y - 1 - f) / k]), m); if (n > mel && cab(0) && cab(-14) && cab(14)) { mel = n; q = [x, y] } }
      if (q) rg.push(_pmT(q[0], q[1], m.properties.nome, { mm: L * 1.15, neg: 1, anc: 'middle', halo: '#FFFFFF' })) } }
  const passo = 5000, d = _pmCam(p.geo.limite.geometry, P)
  for (let E = Math.ceil(J[0] / passo) * passo; E < J[2]; E += passo) { const x = f + (E - J[0]) * k; s.push(`<path d="M${_pmF(x)} ${f}V${_pmF(f + h)}" stroke="#FFFFFF" stroke-opacity=".5" stroke-width=".1"/>`); if (x > f + 9 && x < f + w - 9) for (const y of [f - L * .55, f + h + L * 1.3]) rg.push(_pmT(x, y, _pmN(E) + ' mE', { anc: 'middle' })) }
  for (let N = Math.ceil(J[1] / passo) * passo; N < J[3]; N += passo) { const y = f + (J[3] - N) * k; s.push(`<path d="M${f} ${_pmF(y)}H${_pmF(f + w)}" stroke="#FFFFFF" stroke-opacity=".5" stroke-width=".1"/>`); if (y > f + 10 && y < f + h - 10) for (const x of [f - L * .55, f + w + L * 1.3]) rg.push(_pmT(x, y, _pmN(N) + ' mN', { anc: 'middle', gira: -90 })) }
  s.push(`<path d="${d}" fill="#FFE600" fill-opacity=".35" stroke="#111111" stroke-width="1.1"/><path d="${d}" fill="none" stroke="#FFE600" stroke-width=".55"/></g>`, `<rect x="${f}" y="${f}" width="${_pmF(w)}" height="${_pmF(h)}" fill="none" stroke="#111111" stroke-width=".3"/>`)
  return { svg: s.join('') + rg.join(''), img }
}

// ── A folha inteira ─────────────────────────────────────────────────────
const PRM_FOLHAS = [['local', 'Mapa de localização e situação'], ['2008', 'Carta-imagem do marco legal'], ['atual', 'Carta-imagem da situação atual'], ['planta', 'Planta ambiental e de recomposição']]
const prmReferencia = c => [`Projeção UTM, fuso ${c.zona} S, meridiano central ${-c.mc}° W`, `Datum horizontal SIRGAS 2000 (EPSG ${prmEpsg(c.zona)})`, 'Origem: Equador (+10.000 km) e meridiano central (+500 km)']
async function prmFolha(p, qual, orgao = true) {   // orgao: brasão no alto da coluna; sai quando a legenda precisa do espaço
  const pl = prmPlano(p); if (!pl?.denom) return null
  const [W, H] = PRM_PAPEL[pl.papel], x0 = PRM_MARGEM.esq, m = PRM_MARGEM.outras, [qw, qh] = _pmQuadroFolha(pl.papel), cx = x0 + qw + 2, im = p.imovel, M = await prmBase(), { mun } = await prgBases(), n = PRM_FOLHAS.findIndex(f => f[0] === qual) + 1, c = prmCena(p), L = PRM_LETRA, LH = L * 1.24, cw = PRM_COL
  const s = [`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`, `<rect x="${x0}" y="${m}" width="${W - x0 - m}" height="${H - 2 * m}" fill="none" stroke="#111111" stroke-width=".5"/>`, `<path d="M${cx - 1} ${m}V${H - m}" stroke="#111111" stroke-width=".25"/>`], el = new Set(['moldura']); let y = m + 1, fundo = H - m
  const risco = () => { s.push(`<path d="M${cx - 1} ${_pmF(y)}H${W - m}" stroke="#111111" stroke-width=".18"/>`); y += 1 }, cab = t => { s.push(_pmT(cx + 1, y + L * 1.05, t, { neg: 1 })); y += LH * 1.25 }
  const linhas = (v, o = {}) => { for (const t of v.filter(Boolean)) for (const l of _pmQuebra(t, cw - 3 - (o.rec || 0), L, o.neg)) { s.push(_pmT(cx + 1 + (o.rec || 0), y + L, l, o)); y += LH } }
  // quadro(s) do mapa
  let leg = new Set(['limite']), img = null, q = null, escTxt, escBar
  if (qual === 'local') { const h1 = Math.round(qh * .5), DE = pl.papel === 'A4' ? 5e6 : 2e6 * 2.5, DS = 2e5, sit = await _pmSituacao(p, mun, qw, qh - h1, DS); img = sit.img
    s.push(`<g transform="translate(${x0} ${m})">${_pmEstado(mun, qw, h1, DE, { munic: im.municipio, ponto: c.centro })}</g>`, `<g transform="translate(${x0} ${m + h1})">${sit.svg}</g>`); leg = new Set(['imovelLocal', 'municipio', 'divisa'])
    escTxt = [['Estado', DE], ['Situação', DS]]; el.add('grade') }
  else { q = await prmQuadro(p, { W: qw, H: qh, base: qual, denom: pl.denom, ppm: 9 }); if (!q) return null; if (qual !== 'planta' && !q.img) return null; s.push(`<g transform="translate(${x0} ${m})">${q.svg}</g>`); leg = q.leg; img = q.img; escTxt = [['', q.denom]]; el.add('grade') }
  // título
  if (orgao) { const br = await prmBrasao().catch(() => null), tx = br ? cx + 9.5 : cx + 1; if (br) s.push(`<image x="${cx + 1}" y="${_pmF(y)}" width="7.2" height="7.08" href="${br.url}"/>`); s.push(_pmT(tx, y + 3.1, 'ESTADO DO ACRE', { neg: 1 }), _pmT(tx, y + 3.1 + LH, 'Secretaria de Estado do Meio Ambiente')); y += 7.7; risco(); el.add('orgao') }
  for (const l of _pmQuebra(PRM_FOLHAS[n - 1][1], cw - 3, 3.6, 1)) { s.push(_pmT(cx + 1, y + 3.4, l, { mm: 3.6, neg: 1 })); y += 4.3 } y += .6
  linhas([`PRADA: ${im.nome || 'imóvel sem nome'}`], { neg: 1 }); linhas([[im.municipio && im.municipio + ', Acre', im.zona && 'Zona ' + im.zona + ' do ZEE'].filter(Boolean).join('. '), im.car && 'CAR ' + im.car, `Área: ${prdF(prdNum(im.area))} ha`, p.demo && 'DEMONSTRAÇÃO: o limite e as áreas são inventados. Não é um imóvel existente.'], {}); y += .6; risco(); el.add('titulo')
  // localização no Estado
  if (qual !== 'local') { const DI = 15e6, lh = 33; s.push(`<g transform="translate(${cx} ${_pmF(y)})">${_pmEstado(mun, cw - 2, lh - 4, DI, { grade: false, munic: im.municipio, ponto: c.centro })}</g>`, _pmT(cx + (cw - 2) / 2, y + lh - 1.6, `Localização no Acre, 1:${_pmN(DI)}`, { anc: 'middle' })); y += lh; risco(); el.add('localizacao') }
  // escala e nortes
  { const t0 = y, nt = prmNortes(M, c.centro[1], c.centro[0], c.zona, im.dataTca), ex = cx + 1, D = escTxt.at(-1)[1]
    cab('Escala'); for (const [r, d] of escTxt) { s.push(_pmT(ex, y + 3, `${r ? r + ' ' : ''}1:${_pmN(d)}`, { mm: escTxt.length > 1 ? 2.6 : 3.6, neg: 1 })); y += escTxt.length > 1 ? 3.4 : 4.8 } const e = prmBarra(30, D); s.push(_pmDesenhaBarra(ex + 1.5, y + .6, e, L)); y += L * 2.6 + 1; linhas([`1 cm = ${D >= 1e5 ? _pmN(D / 1e5) + ' km' : _pmN(D / 100) + ' m'}, impresso a 100%`], {})
    const nx = W - m - 13, ny = t0 + 17, r = (a, t, cor, tr) => { const z = a * Math.PI / 180, l = 12; return `<path d="M${nx} ${_pmF(ny)}L${_pmF(nx + Math.sin(z) * l)} ${_pmF(ny - Math.cos(z) * l)}" stroke="${cor}" stroke-width=".3"${tr ? ' stroke-dasharray="1 .6"' : ''}/>` }, ab = v => v < 0 ? -1 : 1
    const vis = v => ab(v) * Math.max(9, Math.min(28, Math.abs(v) * 2.2))   // diagrama aberto para se ler; o valor certo vai escrito
    const aq = vis(nt.C) * .9, am = vis(nt.D); const la = (a, t) => { const e = a < 0, z = a * Math.PI / 180; return _pmT(nx + Math.sin(z) * 12.3 + (e ? .5 : -.5), ny - Math.cos(z) * 12.3 - .5, t, { anc: e ? 'end' : 'start', neg: 1 }) }
    s.push(`<path d="M${nx} ${_pmF(ny - 12)}l1.3 3.6h-2.6z" fill="#111111"/>`, r(0, '', '#111111'), r(aq, '', '#1E6FB8'), r(am === aq ? am * 2 : am, '', '#B45309', 1), _pmT(nx + (aq < 0 ? -.5 : .5), ny - 12.8, 'NG', { anc: aq < 0 ? 'start' : 'end', neg: 1 }), la(aq, 'NQ'), la(am, 'NM'), _pmT(nx, ny + LH, 'sem escala', { anc: 'middle' })); y = Math.max(y, ny + LH * 1.5)
    linhas([`Convergência meridiana (NG a NQ): ${_pmAng(nt.C)} ${nt.C < 0 ? 'W' : 'E'}`, `Declinação magnética (NG a NM): ${_pmAng(nt.D)} ${nt.D < 0 ? 'W' : 'E'} em ${nt.ano}, variando ${_pmN(Math.abs(nt.var), 1)}' ${nt.var < 0 ? 'W' : 'E'} por ano (WMM 2025)`]); y += .6; risco(); el.add('escala').add('norte') }
  // legenda: só o que foi desenhado
  cab('Convenções'); { const foto = qual === '2008' || qual === 'atual', sim = (d, t) => { s.push(d(cx + 1, y + .2)); const ls = _pmQuebra(t, cw - 12, L); ls.forEach((l, i) => s.push(_pmT(cx + 9, y + L + i * LH, l))); y += Math.max(1, ls.length) * LH + .55 }
    const ln = (cor, e, tr, casa) => (x, v) => (casa ? `<path d="M${x} ${_pmF(v + 1.2)}h6" stroke="#10160F" stroke-width="${e * 2.1}"/>` : '') + `<path d="M${x} ${_pmF(v + 1.2)}h6" stroke="${cor}" stroke-width="${e}"${tr ? ` stroke-dasharray="${tr}"` : ''}/>`, cx2 = (cor, tr, op = 1, tx) => (x, v) => `<rect x="${x}" y="${_pmF(v)}" width="6" height="2.3" fill="${cor}" fill-opacity="${op}" stroke="${tr}" stroke-width=".2"/>` + (tx ? [0, 1, 2].map(i => `<path d="M${x + .3 + i * 1.6} ${_pmF(v + 2.3)}l2.3 -2.3" stroke="${tr}" stroke-width=".16"/>`).join('') : '')
    if (leg.has('imovelLocal')) { sim((x, v) => `<circle cx="${x + 3}" cy="${_pmF(v + 1.1)}" r="1.1" fill="#C2185B"/>`, 'Posição do imóvel no Estado'); sim(cx2('#F4D35E', '#7A6A3A'), `Município: ${im.municipio || 'não informado'}`); sim(ln('#FFFFFF', .35, '2.2 .8', 1), 'Divisa de município'); sim(ln('#FFE600', .55, '', 1), 'Limite do imóvel') }
    else { sim(foto ? ln('#FFE600', .5, '', 1) : ln('#111111', .55), 'Limite do imóvel'); if (leg.has('vertice')) { sim((x, v) => `<path d="M${x + 3} ${_pmF(v)}l1.1 1.9h-2.2z" fill="#111111"/>`, 'P1: ponto de amarração'); if (prmVertices(p).length <= 40) sim((x, v) => `<circle cx="${x + 3}" cy="${_pmF(v + 1.1)}" r=".5" fill="#FFFFFF" stroke="#111111" stroke-width=".2"/>`, 'Vértice do imóvel') }
      for (const t of ['mata', 'consolidada', 'rl']) if (leg.has(t)) sim(cx2(PRM_CLASSE[t].cor === 'none' ? '#FFFFFF' : PRM_CLASSE[t].cor, PRM_CLASSE[t].traco), PRM_CLASSE[t].nome)
      if (foto && (leg.has('agua') || leg.has('rio'))) sim(ln('#7FD6FF', .35, '', 1), 'Água'); if (!foto && leg.has('agua')) sim(cx2(PRM_CLASSE.agua.cor, PRM_CLASSE.agua.traco), PRM_CLASSE.agua.nome); if (!foto && leg.has('rio')) sim(ln(PRM_CLASSE.rio.traco, .4), PRM_CLASSE.rio.nome)
      p.areas.forEach((a, i) => { if (!a.geom) return; const t = PRM_RECOMPOR[prdGrupo(a)]; sim(foto ? ln(t.clara, .38, '', 1) : cx2(t.cor, t.cor, .5, t.textura), `A${i + 1} ${a.nome || 'Área'}, ${prdF(a.ha)} ha (${prdGrupo(a) === 'APP' ? 'APP' : 'Reserva Legal'} a recompor)`) })
      if (leg.has('etapa')) linhas(['Número dentro da área: etapa de 2 anos.']) } } y += .5; risco(); el.add('legenda')
  cab('Sistema de referência'); linhas([...(qual === 'local' ? ['Estado: projeção policônica, meridiano central 70°30\' W, SIRGAS 2000', 'Situação:'] : []), ...prmReferencia(c), q && `Centro: ${prmGms(c.centro[1], 'N', 'S')}, ${prmGms(c.centro[0], 'E', 'W')}. Grade a cada ${_pmN(q.passo)} m`]); y += .5; risco(); el.add('referencia')
  if (img) { cab('Imagem'); linhas([`${img.satelite}${img.sensor ? '/' + img.sensor : ''}, ${prdDataBR(img.data) || 'data não informada'}${qual === 'local' ? ' (situação)' : ''}`, `Pixel de ${_pmN(img.resolucao, img.resolucao % 1 ? 1 : 0)} m. ${img.composicao || 'Composição não informada'}`, img.cena && img.cena[0].toUpperCase() + img.cena.slice(1), `Fonte: ${img.fonte || 'não informada'}.${img.credito ? ' ' + img.credito + '.' : ''}`, q && q.ampliada > .5 && `Imagem ampliada: cada pixel ocupa ${_pmN(q.ampliada, 1)} mm na folha. As divisas vêm do desenho, não dela.`]); y += .5; risco(); el.add('imagem') }
  // rodapé da coluna, de baixo para cima
  { const t = [`Limite do imóvel: ${(PRM_LEVANTAMENTO[im.levantamento] || PRM_LEVANTAMENTO['']).toLowerCase()}.`, 'Divisas municipais: IBGE (generalizadas).', qual === 'planta' && p.fonteMapa && `Cobertura: ${p.fonteMapa}`, 'Classe de exatidão (PEC) não avaliada.'].filter(Boolean).flatMap(l => _pmQuebra(l, cw - 3, L)), rt = [`Responsável técnico: ${p.rt.nome || '____________________'}`, `Registro: ${p.rt.registro || '______________'}  ART: ${p.rt.art || '______________'}`, `Elaboração: ${prdDataBR(prmHoje())}. Protótipo Sigabio`].flatMap(l => _pmQuebra(l, cw - 3, L))
    const alt = LH * 1.25 + t.length * LH + 2 + rt.length * LH + 9 + 6; let yb = fundo - alt; if (yb < y) { s.push(`<!-- coluna cheia: ${_pmF(y - yb)} mm -->`); el.add('apertada') } y = Math.max(yb, y)
    if (yb > y - .01) s.push(`<path d="M${cx - 1} ${_pmF(y)}H${W - m}" stroke="#111111" stroke-width=".18"/>`); y += .8; cab('Fontes'); linhas(t); y += .5; risco(); linhas(rt); y += 7; s.push(`<path d="M${cx + 8} ${_pmF(y)}H${W - m - 8}" stroke="#111111" stroke-width=".15"/>`, _pmT(cx + (cw - 2) / 2, y + LH, 'assinatura', { anc: 'middle' })); el.add('fontes').add('responsavel')
    s.push(_pmT(cx + 1, fundo - 1.4, `Folha ${n} de ${PRM_FOLHAS.length}`, { mm: 2.6, neg: 1 }), _pmT(W - m - 1.5, fundo - 1.4, `${pl.papel}, ${W} × ${H} mm`, { anc: 'end' })); el.add('folha') }
  if (orgao && el.has('apertada')) return prmFolha(p, qual, false)
  return { qual, titulo: PRM_FOLHAS[n - 1][1], W, H, papel: pl.papel, denom: q?.denom || null, img, ampliada: q?.ampliada, elementos: [...el], sobra: fundo - y, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" role="img" aria-label="${_pmE(PRM_FOLHAS[n - 1][1])}">${s.join('')}</svg>` }
}
const prmHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
async function prmFolhas(p) { const v = []; for (const [k] of PRM_FOLHAS) v.push(await prmFolha(p, k)); return v.filter(Boolean) }
// Mapa da tela: o mesmo quadro, com letra maior e o norte e a escala dentro. Sem escala numérica: ela só vale no papel.
async function prmTela(p, base, destaque) { const q = await prmQuadro(p, { W: 150, H: 132, base, letra: 1.75, ppm: 9, dentro: true, livre: true, destaque }); return q && { ...q, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 132" role="img" aria-label="Mapa do imóvel com grade UTM, norte e escala">${q.svg}</svg>` } }
// Folha em imagem, para o Word (200 pontos por polegada)
function prmJpeg(f, ppp = 200) { return new Promise((ok, no) => { const i = new Image(), k = ppp / 25.4; i.onload = () => { const c = document.createElement('canvas'); c.width = Math.round(f.W * k); c.height = Math.round(f.H * k); const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); c.toBlob(async b => b ? ok(new Uint8Array(await b.arrayBuffer())) : no(new Error('folha')), 'image/jpeg', .9) }; i.onerror = () => no(new Error('folha')); i.src = URL.createObjectURL(new Blob([f.svg], { type: 'image/svg+xml' })) }) }
// PDF vetorial no tamanho exato do papel
async function prmPdf(p) { const fs = await prmFolhas(p); if (!fs.length) return null; const pdf = new jspdf.jsPDF({ unit: 'mm', format: [fs[0].W, fs[0].H], orientation: 'landscape', compress: true })
  for (const [i, f] of fs.entries()) { if (i) pdf.addPage([f.W, f.H], 'landscape'); const e = new DOMParser().parseFromString(f.svg.replace(/width="\d+mm" height="\d+mm"/, `width="${f.W}" height="${f.H}"`), 'image/svg+xml').documentElement; document.body.append(e); e.style.cssText = 'position:absolute;left:-9999px'; try { await svg2pdf.svg2pdf(e, pdf, { x: 0, y: 0, width: f.W, height: f.H }) } finally { e.remove() } }
  return pdf.output('blob') }

// ── Conferência cartográfica ────────────────────────────────────────────
async function prmConferir(p) {
  const r = [], add = (nivel, texto, base) => r.push({ nivel, texto, base, onde: 'mapas' }), IN = 'IN MMA 2/2014, '
  if (!p.geo?.limite) { add('falta', 'Envie o limite do imóvel: sem ele não há planta nem carta-imagem.', IN + 'arts. 13, III, e 14, III'); return r }
  const pl = prmPlano(p), tem = t => (p.geo.contexto || []).some(x => x.tipo === t), i08 = await prmEscolhida(p, '2008'), iat = await prmEscolhida(p, 'atual')
  if (!pl.denom) add('erro', 'O imóvel não cabe em A3 na escala mínima de 1:50.000. Divida a planta em mais folhas.', 'Decreto 7.830/2012, art. 2º, IX'); else add('ok', `Planta em 1:${_pmN(pl.denom)}, papel ${pl.papel}, UTM SIRGAS 2000 fuso ${prmCena(p).zona} S.`, 'Decreto 7.830/2012, art. 2º, IX; ' + IN + 'art. 11, § 2º; NBR 8196')
  const falta = [['mata', 'vegetação nativa'], ['consolidada', 'área consolidada'], ['rio', 'hidrografia']].filter(x => !tem(x[0])).map(x => x[1]); if (falta.length) add('falta', `A planta ainda não mostra: ${falta.join(', ')}. Envie o desenho no passo Áreas.`, IN + 'arts. 13, III, e 14, III')
  if (p.areas.some(a => !a.geom)) add('falta', 'Há área sem desenho: ela não aparece nos mapas.', 'Decreto 9.025/2018, art. 4º, § 1º, III')
  if (!p.imovel.levantamento) add('falta', 'Diga como o limite foi levantado (SIGEF, GNSS, vetorização sobre imagem).', IN + 'art. 17, III')
  if (!i08) add('falta', 'Não há imagem de 2008 que cubra o imóvel. Envie um GeoTIFF da época, no passo Mapas.', IN + 'arts. 17 e 24'); else if (!i08.data) add('falta', 'Informe a data da imagem de 2008.', IN + 'art. 17'); else if (i08.data > '2008-07-22') add('atencao', `A imagem de 2008 é de ${prdDataBR(i08.data)}, depois do marco de 22/07/2008.`, 'Lei 12.651/2012, art. 3º, IV'); else add('ok', `Imagem do marco legal: ${i08.satelite}, ${prdDataBR(i08.data)}.`, 'Lei 12.651/2012, art. 3º, IV')
  if (!iat) add('falta', 'Não há imagem atual que cubra o imóvel. Envie um GeoTIFF no passo Mapas.', IN + 'art. 17'); else { if (!iat.data) add('falta', 'Informe a data da imagem atual.', IN + 'art. 17'); else if (prdSomaAnos(iat.data, 2) < prmHoje()) add('atencao', `A imagem atual tem mais de 2 anos (${prdDataBR(iat.data)}).`, 'Critério de trabalho'); if (pl.denom && iat.resolucao * 1000 / pl.denom > .5) add('atencao', `O pixel de ${_pmN(iat.resolucao, iat.resolucao % 1 ? 1 : 0)} m é grosseiro para 1:${_pmN(pl.denom)}. Para interpretar divisa e faixa de APP, use imagem de 2 m (CBERS-4A) ou melhor.`, 'Critério de trabalho: pixel de até 0,5 mm na folha') }
  if (!p.rt?.art) add('atencao', 'Planta sem número de ART.', 'IN SEMA 2/2025 (exigida na compensação)')
  return r
}
if (typeof module !== 'undefined') module.exports = {}
