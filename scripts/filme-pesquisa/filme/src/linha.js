// A linha que atravessa o filme. Uma forma por momento, sempre com o mesmo número de pontos: entre duas formas os pontos viajam.
import { W, H, EM_PE, LIMA, lim, mix, io, sai, entra, lin, p } from './nucleo.js'
import { geo, rio, camA, camRio, naTela } from './geo.js'
import { T } from './tempo.js'
const N = 420, cv = document.getElementById('linha'), g = cv.getContext('2d')
const amostra = (q, fecha) => { const v = fecha ? [...q, q[0]] : q, d = [0]; for (let i = 1; i < v.length; i++) d.push(d[i - 1] + Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1])); const o = []; let k = 0; for (let i = 0; i < N; i++) { const a = d.at(-1) * i / (N - 1); while (k < d.length - 2 && d[k + 1] < a) k++; const r = (a - d[k]) / (d[k + 1] - d[k] || 1); o.push([mix(v[k][0], v[k + 1][0], r), mix(v[k][1], v[k + 1][1], r)]) } return o }
const ret = (x, y, w, h, r = 18) => { const o = [], c = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]; o.push([x + w / 2, y]); for (const [a, b, g0] of c) for (let k = 0; k <= 8; k++) { const t = (g0 + k * 11.25) * Math.PI / 180; o.push([a + r * Math.cos(t), b + r * Math.sin(t)]) } o.push([x + w / 2, y]); return amostra(o) }
const reta = (x0, y0, x1, y1) => Array.from({ length: N }, (_, i) => [mix(x0, x1, i / (N - 1)), mix(y0, y1, i / (N - 1))])
const onda = (t, y, amp, y1 = y) => Array.from({ length: N }, (_, i) => { const s = i / (N - 1); return [mix(-40, W + 40, s), mix(y, y1, io(s)) + amp * (Math.sin(s * 7 + t * .9) + .5 * Math.sin(s * 13 - t * .7))] })
const hexa = (x, y, r, g0 = 30) => amostra(Array.from({ length: 6 }, (_, k) => { const a = (g0 + k * 60) * Math.PI / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)] }), true)
let parqueKm, rioKm, FORMAS = []
export const CX = {} // caixas das cenas em HTML, preenchidas por cenas.js
const novo = memo => { let v; return () => v ||= memo() }
export function preparaLinha() {
  const q = geo.ucs['Parque Estadual Chandless'][2], pts = []; for (let i = 0; i < q.length; i += 2) pts.push([q[i], q[i + 1]]); const topo = pts.reduce((a, b, i) => b[1] > pts[a][1] ? i : a, 0); parqueKm = amostra([...pts.slice(topo), ...pts.slice(0, topo)], true); rioKm = amostra(rio)
  const cc = [W / 2, H * .47], B = CX
  FORMAS = [
    [0, 0, t => parqueKm.map(([x, y]) => naTela(camA(t), x, y))],
    [T.a1 - .3, .8, t => onda(t, H * .885, 12)],
    [T.a3 - .25, 1.1, t => rioKm.map(([x, y]) => naTela(camRio(t), x, y))],
    [T.b0 + .2, 1.3, t => parqueKm.map(([x, y]) => naTela(camRio(t), x, y))],
    [T.b1 - .2, .9, novo(() => reta(...B.eixo))],
    [T.b2 - .1, 1.1, novo(() => reta(cc[0] - 1, cc[1], cc[0] + 1, cc[1]))],
    [T.endereco - .15, .8, novo(() => ret(cc[0] - B.pilula[0] / 2, cc[1] - B.pilula[1] / 2, B.pilula[0], B.pilula[1], B.pilula[1] / 2))],
    [T.virada - .08, .5, novo(() => ret(-W * .6, -H * .6, W * 2.2, H * 2.2, H))],
    [T.virada + .9, .01, novo(() => reta(...B.subtitulo))],
    [T.c2 - .5, .9, t => onda(t, H * .895, 5)],
    [T.d1 - .3, .9, t => onda(t, H * .74, 3)],
    [T.e1 - .7, 1, t => onda(t, H * .915, 14)],
    [T.e3 + .5, 1.1, novo(() => reta(-40, B.passos, W + 40, B.passos))],
    [T.e4 - .4, .9, t => onda(t, H * .915, 14)],
    [T.f - .8, 1.1, t => onda(t, H * .86, 16, H * .16)],
    [T.g - .7, 1.1, novo(() => ret(...B.norma))],
    [T.g2 - .4, .9, novo(() => ret(...B.ficha))],
    [T.g3 - .3, .9, novo(() => reta(...B.hash))],
    [T.g4 - .3, 1, t => hexa(W * (EM_PE ? .5 : .66), H * .47, mix(9, EM_PE ? 260 : 215, p(t, T.protegida, T.protegida + 1.1)), 30 + (t - T.g4) * 3)],
    [T.h1 - .7, 1.2, novo(() => reta(...B.n195))],
    [T.busca - .2, .7, novo(() => reta(...B.busca))],
    [T.n117 - .4, .7, novo(() => reta(...B.n195))],
    [T.nova - .1, 1.1, novo(() => ret(...B.cartao))],
    [T.i1 - .8, 1.1, novo(() => reta(...B.palavras))],
    [T.i2 - 1.7, 1.2, novo(() => reta(...B.pergunta))],
    [T.logo - .1, .7, novo(() => reta(-40, B.logos, W + 40, B.logos))],
  ]
}
// trecho visível [de, até], brilho e resto apagado (trilho) em cada momento
function estado(t) {
  let a = 0, b = 1, al = 1, trilho = 0, cor = LIMA, larg = 5
  if (t < T.a1 - .3) b = p(t, .45, 3.1, x => io(x)); if (t > T.b0 + .2 && t < T.b1) { larg = mix(5, 3, p(t, T.b0 + .2, T.b0 + 2)) }
  if (t > T.b1 + .6 && t < T.b2) { b = p(t, T.b1 + .5, T.b2 - .7, lin); trilho = .28 } else if (t > T.b1 - .2 && t <= T.b1 + .6) { b = mix(1, 0, p(t, T.b1 + .1, T.b1 + .5)); trilho = .28 * p(t, T.b1, T.b1 + .6) }
  if (t > T.virada && t < T.virada + .9) al = 1 - p(t, T.virada + .1, T.virada + .45); if (t > T.virada + .9 && t < T.c2 - .5) b = p(t, T.c1 + .3, T.c1 + 2.2, io)
  if (t > T.d1 - .3 && t < T.e1) { b = t < T.d2 - .1 ? 1 - p(t, T.d1 - .2, T.d1 + .7, io) : p(t, T.d2 - .05, T.d2 + 1.5, io) }
  if (t > T.e3 + 1.4 && t < T.e4 - .4) { trilho = .3; const e = [[T.conferencia - .1, 1], [T.dois, 2], [T.decisao, 3], [T.decisao + 1.1, 3.5]]; let v = .5; for (const [q, n] of e) v = mix(v, n, p(t, q - .3, q + .35)); b = passoX(v) } else if (t > T.e3 + .5 && t <= T.e3 + 1.4) { b = mix(1, passoX(.5), p(t, T.e3 + .6, T.e3 + 1.4)); trilho = .3 * p(t, T.e3 + .6, T.e3 + 1.3) }
  if (t >= T.e4 - .4 && t < T.e4 + 1) b = mix(passoX(3.5), 1, p(t, T.e4 - .4, T.e4 + .8))
  if (t > T.semSinal && t < T.voltou + .4) b = mix(mix(1, .56, p(t, T.semSinal - .1, T.semSinal + .5, sai)), 1, p(t, T.volta + .1, T.voltou + .25, io))
  if (t > T.g3 && t < T.g4) b = p(t, T.g3 + .4, T.codigo + .9, lin) || 0
  if (t > T.n117 && t < T.nova) { b = mix(1, 117 / 195, p(t, T.n117, T.n117 + .9, sai)); trilho = .3 } else if (t >= T.nova && t < T.nova + 1) { b = mix(117 / 195, 1, p(t, T.nova - .1, T.nova + .6)); trilho = .3 * (1 - p(t, T.nova - .1, T.nova + .4)) }
  if (t > T.i1 + .4 && t < T.i2 - 1.7) b = p(t, T.i1 - .2, T.morador + .3, lin); else if (t > T.i1 - .8 && t <= T.i1 + .4) b = mix(1, p(t, T.i1 - .2, T.morador + .3, lin), p(t, T.i1 - .6, T.i1 + .4))
  if (t >= T.i2 - 1.7 && t < T.i2 - .4) b = 1
  if (t > T.logo) cor = '#1b6b45'
  return { a, b, al, trilho, cor, larg }
}
export const passoX = v => { const [x0, x1] = CX.passosX, x = mix(x0, x1, v / 7); return lim((x + 40) / (W + 80)) }
export function forma(t) {
  let k = 0; while (k + 1 < FORMAS.length && t >= FORMAS[k + 1][0]) k++
  const [t0, d, f] = FORMAS[k], b = f(t); if (!k || t >= t0 + d) return b
  const a = FORMAS[k - 1][2](t), e = (t - t0) / d; return b.map(([x, y], i) => { const v = io(lim(e * 1.45 - (i / N) * .45)); return [mix(a[i][0], x, v), mix(a[i][1], y, v)] })
}
export function linha(t) {
  g.clearRect(0, 0, W, H); if (t < .4) return
  const { b, al, trilho, cor, larg } = estado(t), q = forma(t), risca = (ate, w, alfa) => { const m = ate * (N - 1), n = Math.floor(m); if (m <= .01) return; g.beginPath(); g.moveTo(...q[0]); for (let i = 1; i <= n; i++) g.lineTo(...q[i]); if (n < N - 1) g.lineTo(mix(q[n][0], q[n + 1][0], m - n), mix(q[n][1], q[n + 1][1], m - n)); g.lineWidth = w; g.globalAlpha = alfa * al; g.stroke() }
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = cor; if (trilho) { g.strokeStyle = '#f6f4ec'; risca(1, 3, trilho); g.strokeStyle = cor }
  const claro = t > T.logo + .2; if (!claro) { risca(b, larg * 6, .05); risca(b, larg * 3.4, .1); risca(b, larg * 1.9, .22) } risca(b, larg, 1)
  if (t > T.protegida && t < T.h1 - .5) { g.beginPath(); q.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = cor; g.globalAlpha = .16 * p(t, T.protegida, T.protegida + 1); g.fill() }
  // cabeça de luz enquanto a linha corre, e o ponto que vira endereço
  const cab = b > .004 && b < .996 ? 1 : 0, ponto = p(t, T.b2 + .5, T.b2 + 1.1) * (1 - p(t, T.endereco - .1, T.endereco + .25)); let c = null, r = 0
  if (cab && !claro) { const m = b * (N - 1), n = Math.floor(m); c = q[Math.min(n + 1, N - 1)]; r = 26 } if (ponto > 0) { c = [W / 2, H * .47]; r = (70 + 22 * Math.sin((t - T.b2) * 10.47)) * ponto }
  if (t > T.g4 + .4 && t < T.h1 - .6 && t < T.protegida + .5) { c = [W * (EM_PE ? .5 : .66), H * .47]; r = 40 * (1 - p(t, T.protegida, T.protegida + .5)) }
  if (c && r > 0) { const d = g.createRadialGradient(...c, 0, ...c, r * 2.4); d.addColorStop(0, 'rgba(240,255,190,1)'); d.addColorStop(.16, 'rgba(214,236,130,.95)'); d.addColorStop(.3, 'rgba(201,226,101,.35)'); d.addColorStop(1, 'rgba(201,226,101,0)'); g.globalAlpha = al; g.fillStyle = d; g.fillRect(c[0] - r * 2.4, c[1] - r * 2.4, r * 4.8, r * 4.8) }
  // pulsos correndo quando o sinal volta
  if (t > T.voltou - .1 && t < T.f3 + 1) for (let k = 0; k < 4; k++) { const s = (t - T.voltou + .1) * .9 - k * .16; if (s > 0 && s < 1) { const [x, y] = q[Math.floor(mix(.5, 1, s) * (N - 1))]; g.globalAlpha = 1 - s * .5; g.fillStyle = '#f6ffd2'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill() } }
  g.globalAlpha = 1
}
