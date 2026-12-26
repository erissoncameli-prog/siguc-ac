// ── SIGUC — Leitor de painel (processo à parte) ───────────────────────────────────────────
// Acha os números na foto do painel e lê cada um, dentro do aparelho. Quem chama é js/leitor-foto.js.
// Modelos: PP-OCRv3 mobile (PaddleOCR, Apache-2.0), preparados por scripts/leitor_foto_modelos.py.
// Motor: ONNX Runtime Web 1.18.0 (MIT). Os passos seguem o RapidOCR, sem o que vira a foto de cabeça para baixo:
// aquele passo lia 098655 como 559860.

const LP_LETRAS = '0123456789.,:-/°%ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz '
const LP_PROCURA = 1440
let _lpAcha = null, _lpLe = null

self.onmessage = async e => {
  const m = e.data
  try {
    if (m.tipo === 'abrir') { await lpAbrir(m); self.postMessage({ id: m.id, ok: true }) }
    else self.postMessage({ id: m.id, ok: true, textos: await lpLer(m) })
  } catch (err) { self.postMessage({ id: m.id, erro: String(err && err.message || err) }) }
}

async function lpAbrir({ motor, wasm, acha, le }) {
  importScripts(motor)
  ort.env.wasm.numThreads = 1
  // O motor pede o próprio binário por fetch; aqui ele sai da memória. Este processo não precisa da rede para mais nada.
  self.fetch = async () => new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } })
  ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': 'ort-wasm-simd.wasm' }
  ort.env.logLevel = 'error'
  const op = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }
  _lpAcha = await ort.InferenceSession.create(new Uint8Array(acha), op)
  _lpLe = await ort.InferenceSession.create(new Uint8Array(le), op)
}

// Devolve [{ texto, certeza, caixa: { cx, cy, l, a, ang } }].
async function lpLer({ px, l, a }) {
  const img = { px: new Uint8ClampedArray(px), l, a }
  const caixas = (await lpCaixas(img)).filter(c => c.l >= c.a * 1.8), textos = []   // as marcas do velocímetro são mais quadradas
  for (const c of caixas) {
    const t = await lpTexto(img, c)
    if (t.texto) textos.push({ ...t, caixa: c })
  }
  return textos
}

// ── Onde há texto ──
async function lpCaixas(img) {
  // Foto pequena é ampliada: com 1024 pontos o leitor deixava passar o número miúdo (30 de 37 certas; com 1440, 33).
  const e = LP_PROCURA / Math.max(img.l, img.a), L = Math.max(32, Math.round(img.l * e / 32) * 32), A = Math.max(32, Math.round(img.a * e / 32) * 32)
  const ent = lpRecorte(img, { cx: img.l / 2, cy: img.a / 2, l: img.l, a: img.a, ang: 0 }, L, A, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
  const s = await _lpAcha.run({ [_lpAcha.inputNames[0]]: new ort.Tensor('float32', ent, [1, 3, A, L]) })
  const mapa = s[_lpAcha.outputNames[0]].data, fx = img.l / L, fy = img.a / A
  return lpManchas(mapa, L, A).map(c => ({ cx: c.cx * fx, cy: c.cy * fy, l: c.l * fx, a: c.a * fy, ang: c.ang }))
}

// Junta os pontos acesos em manchas e devolve o retângulo (girado) de cada uma, já com a folga que o leitor espera.
function lpManchas(mapa, L, A) {
  const ligado = new Uint8Array(L * A)
  for (let i = 0; i < mapa.length; i++) {
    if (mapa[i] > 0.3) { ligado[i] = 1; const x = i % L; if (x + 1 < L) ligado[i + 1] = 1; if (i + L < mapa.length) { ligado[i + L] = 1; if (x + 1 < L) ligado[i + L + 1] = 1 } }
  }
  const pilha = new Int32Array(L * A), saida = []
  for (let i0 = 0; i0 < ligado.length; i0++) {
    if (!ligado[i0]) continue
    let n = 0, soma = 0, acesos = 0
    const linhas = new Map()
    pilha[n++] = i0; ligado[i0] = 0
    while (n) {
      const i = pilha[--n], x = i % L, y = (i - x) / L, r = linhas.get(y)
      if (!r) linhas.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x }
      soma += mapa[i]; acesos++
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy
        if (X < 0 || Y < 0 || X >= L || Y >= A) continue
        const j = Y * L + X
        if (ligado[j]) { ligado[j] = 0; pilha[n++] = j }
      }
    }
    if (acesos < 12 || soma / acesos < 0.5) continue
    const pts = []
    linhas.forEach(([x0, x1], y) => { pts.push([x0, y]); if (x1 > x0) pts.push([x1, y]) })
    const c = lpRetangulo(pts)
    if (Math.min(c.l, c.a) < 3) continue
    const folga = 2 * (c.l * c.a * 1.6) / (2 * (c.l + c.a))
    c.l += folga; c.a += folga
    saida.push(c)
  }
  return saida
}

// Menor retângulo que contém os pontos: um dos lados encosta sempre numa aresta do contorno convexo.
function lpRetangulo(pts) {
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const vira = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const meia = lista => { const h = []; for (const p of lista) { while (h.length > 1 && vira(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  const casco = [...meia(pts), ...meia([...pts].reverse())]
  let melhor = null
  for (let i = 0; i < Math.max(1, casco.length); i++) {
    const p = casco[i] || pts[0], q = casco[(i + 1) % casco.length] || pts[0], ang = Math.atan2(q[1] - p[1], q[0] - p[0]), co = Math.cos(ang), se = Math.sin(ang)
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9
    for (const r of casco.length ? casco : pts) { const u = r[0] * co + r[1] * se, v = -r[0] * se + r[1] * co; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v) }
    const area = (u1 - u0 + 1) * (v1 - v0 + 1)
    if (!melhor || area < melhor.area) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; melhor = { area, cx: u * co - v * se, cy: u * se + v * co, l: u1 - u0 + 1, a: v1 - v0 + 1, ang } }
  }
  // O texto corre pelo lado que estiver mais perto da horizontal.
  let { cx, cy, l, a, ang } = melhor
  while (ang > Math.PI / 4) { ang -= Math.PI / 2; [l, a] = [a, l] }
  while (ang <= -Math.PI / 4) { ang += Math.PI / 2; [l, a] = [a, l] }
  return { cx, cy, l, a, ang }
}

// ── O que está escrito ──
async function lpTexto(img, c) {
  const L = Math.min(960, Math.round(48 * c.l / c.a))
  const s = await _lpLe.run({ [_lpLe.inputNames[0]]: new ort.Tensor('float32', lpContraste(lpRecorte(img, c, L, 48, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5])), [1, 3, 48, L]) })
  const { data, dims } = s[_lpLe.outputNames[0]], n = dims[2]
  let texto = '', soma = 0, qtd = 0, antes = 0
  for (let t = 0; t < dims[1]; t++) {
    let k = 0, p = -1
    for (let j = 0; j < n; j++) if (data[t * n + j] > p) { p = data[t * n + j]; k = j }
    if (k && k !== antes) { texto += LP_LETRAS[k - 1]; soma += p; qtd++ }
    antes = k
  }
  return { texto: texto.trim(), certeza: qtd ? soma / qtd : 0 }
}

// Número apagado ou aceso em cor: em cinza e do mais escuro ao mais claro, lê melhor.
function lpContraste(s) {
  const n = s.length / 3, g = new Float32Array(n)
  for (let i = 0; i < n; i++) g[i] = (s[i] + s[i + n] + s[i + 2 * n]) / 3
  const o = Float32Array.from(g).sort(), a = o[Math.floor(n * 0.03)], k = 2 / Math.max(0.1, o[Math.floor(n * 0.97)] - a)
  for (let i = 0; i < n; i++) s[i] = s[i + n] = s[i + 2 * n] = Math.max(-1, Math.min(1, (g[i] - a) * k - 1))
  return s
}

// Recorta a caixa (girada) para L×A, em ponto flutuante e canais separados na ordem azul, verde, vermelho, que é a do modelo.
// Encolhendo, cada ponto é a média dos que cobre: sem isso o número fino some.
function lpRecorte({ px, l, a }, c, L, A, media, desvio) {
  const s = new Float32Array(3 * L * A), co = Math.cos(c.ang), se = Math.sin(c.ang), ex = c.l / L, ey = c.a / A
  const nx = Math.max(1, Math.round(ex)), ny = Math.max(1, Math.round(ey)), n = nx * ny
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    let r = 0, g = 0, b = 0
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = (x + (i + 0.5) / nx) * ex - c.l / 2, v = (y + (j + 0.5) / ny) * ey - c.a / 2
      const X = Math.min(l - 1, Math.max(0, c.cx + u * co - v * se - 0.5)), Y = Math.min(a - 1, Math.max(0, c.cy + u * se + v * co - 0.5))
      const x0 = X | 0, y0 = Y | 0, dx = X - x0, dy = Y - y0, x1 = Math.min(l - 1, x0 + 1), y1 = Math.min(a - 1, y0 + 1)
      const p00 = (y0 * l + x0) * 4, p01 = (y0 * l + x1) * 4, p10 = (y1 * l + x0) * 4, p11 = (y1 * l + x1) * 4
      const w00 = (1 - dx) * (1 - dy), w01 = dx * (1 - dy), w10 = (1 - dx) * dy, w11 = dx * dy
      r += px[p00] * w00 + px[p01] * w01 + px[p10] * w10 + px[p11] * w11
      g += px[p00 + 1] * w00 + px[p01 + 1] * w01 + px[p10 + 1] * w10 + px[p11 + 1] * w11
      b += px[p00 + 2] * w00 + px[p01 + 2] * w01 + px[p10 + 2] * w10 + px[p11 + 2] * w11
    }
    const i = y * L + x, q = L * A
    s[i] = (b / n / 255 - media[0]) / desvio[0]
    s[i + q] = (g / n / 255 - media[1]) / desvio[1]
    s[i + 2 * q] = (r / n / 255 - media[2]) / desvio[2]
  }
  return s
}
