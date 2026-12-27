// As nove unidades estaduais, uma de cada vez, para a tela inicial (1500 × 1200). Mesmo estilo e mesmas peças do filme; tudo é função do tempo t.
// Fica livre do que a página põe por cima: logo (até y 170) e caixa de texto (a partir de y 925); nada importante a menos de 190 da lateral (celular quase quadrado corta 150).
import { W, H, LIMA, CHAO, CLARO, im, carrega, lim, mix, io, sai, entra, mola, p } from '../filme/src/nucleo.js'
import { montaRelevo, posiciona, naTela, relevo } from './relevo.js'
const LARANJA = '#f2703d', X0 = 190, X1 = 1310, LARG = X1 - X0, BARRA = { y: 684, h: 58 }, FAIXA = { y: 180, h: 14, vao: 10 }
const g = document.getElementById('tela').getContext('2d', { alpha: false }); let geo, ucs, D, T
const num = (v, c = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), mil = v => num(v / 1000), fonte = (tam, peso = 600) => { g.font = `${peso} ${tam}px "DM Sans"` }
/* ---------- câmera ---------- */
// { k: pontos por km, mx, my: lugar olhado, ax, ay: onde ele cai na tela, el: inclinação, az: giro }
const GIRO = [-16, 13, -14, 12, 15, -15, -12, 13, -14]
const camUC = (i, t) => { const u = ucs[i], d = t - T.u[i], s = Math.sign(GIRO[i]); return { k: u.k0 * (.965 + .045 * lim(d / 10)), mx: u.c[0], my: u.c[1], ax: u.ax, ay: u.ay, el: 47 - .35 * d, az: GIRO[i] - s * 1.7 * d } }
// tamanho e lugar de cada unidade: o bloco erguido cabe na caixa livre à direita do nome, do começo ao fim do giro
const ALTO = 76, CAIXA = { x0: 800, x1: 1306, y0: 226, y1: 640 }
function encaixa(u, i) {
  const x0 = u.x0 || CAIXA.x0, L = CAIXA.x1 - x0, A = CAIXA.y1 - CAIXA.y0, dur = (T.u[i + 1] ?? T.fim) - T.u[i]; Object.assign(u, { k0: 800 / u.m, ax: 0, ay: 0 })
  const mede = () => { let b = [1e9, 1e9, -1e9, -1e9]; for (const d of [0, .33, .66, 1]) { const c = camUC(i, T.u[i] + d * dur); posiciona(c); for (const h of [0, ALTO / c.k]) for (let k = 0; k < u.q.length; k += 2) { const [x, y] = naTela(u.q[k], u.q[k + 1], h); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] } } return b }
  for (let n = 0; n < 6; n++) { const [a, b, c, d] = mede(); u.k0 *= Math.min(L / (c - a), (A - 60) / Math.max(1, d - b - 60)) }
  const [a, b, c, d] = mede(); u.ax = (x0 + CAIXA.x1 - a - c) / 2; u.ay = (CAIXA.y0 + CAIXA.y1 - b - d) / 2
}
const camAcre = t => ({ k: 1.6 + .008 * t, mx: 2, my: -14, ax: W / 2, ay: 432, el: mix(62, 46, sai(lim(t / 4))), az: mix(-3, -15, sai(lim(t / 5))) + .7 * t })
const camFim = t => ({ k: 1.52, mx: 2, my: -14, ax: W / 2, ay: 640, el: 44, az: 12 - .9 * (t - T.fim) })
// voa de um lugar a outro: afasta no meio do caminho, o bastante para os dois caberem na tela, e olha mais de cima enquanto está longe
function voa(a, b, s) {
  const d = Math.hypot(b.mx - a.mx, b.my - a.my), kg = Math.sqrt(a.k * b.k), kd = W / Math.max(d * 1.7, 1), h = Math.max(0, Math.log(Math.min(kg, 40) / kd)) + Math.max(0, Math.log(kg / 40)) * .5, r = io(s), al = Math.sin(Math.PI * s) ** 2, m = n => mix(a[n], b[n], r)
  return { k: a.k * (b.k / a.k) ** s * Math.exp(-h * al), mx: m('mx'), my: m('my'), ax: m('ax'), ay: m('ay'), el: m('el') + 12 * al, az: m('az') }
}
function camera(t) {
  const u = T.u, DV = 1.55, AD = .75; if (t < u[0] - AD) return camAcre(t)
  if (t >= T.fim - AD) return voa(camUC(8, T.fim - AD), camFim(t), lim((t - T.fim + AD) / 1.7))
  let i = 0; while (i < 8 && t >= u[i + 1] - AD) i++
  const s = lim((t - u[i] + AD) / DV); return s < 1 ? voa(i ? camUC(i - 1, u[i] - AD) : camAcre(u[0] - AD), camUC(i, t), s) : camUC(i, t)
}
/* ---------- mapa em relevo ---------- */
// quanto cada unidade está erguida e acesa
function bloco(t, i, c) {
  const a = T.u[i], b = T.u[i + 1] ?? T.fim, meu = mola(lim((t - a - .25) / 1.3)) * (1 - p(t, b - .62, b - .05)), n0 = .15 + i * .22, abre = mola(lim((t - n0) / 1.4)) * (1 - p(t, T.u[0] - .6, T.u[0] - .1)), fim = mola(lim((t - T.fim - .3 - i * .05) / 1.3)), longe = Math.max(abre, fim)
  const flash = (d, q) => d > 0 ? q * Math.max(0, 1 - d / .9) : 0; return { h: ALTO * meu + 40 * longe, luz: lim(Math.max(meu * 1.4, longe * 1.4)), brilho: flash(t - a - .25, 1.1) + (t < T.u[0] ? flash(t - n0, 1.4) : 0) + (t > T.marca ? flash(t - T.marca - .3 - i * .09, 1.1) : 0), traco: Math.max(io(lim((t - a - .02) / .85)) * (1 - p(t, b - .5, b)), t < T.u[0] ? io(lim((t - n0 + .25) / .8)) * (1 - p(t, T.u[0] - .7, T.u[0])) : fim), forca: Math.max(meu, longe) }
}
function contorno(u, c, b) { // a borda de cima, desenhada por projeção: fica nítida em qualquer distância
  if (b.traco <= .002) return; const q = u.q, h = b.h / c.k, pt = []; for (let i = 0; i < q.length; i += 2) pt.push(naTela(q[i], q[i + 1], h)); let comp = 0; for (let i = 1; i < pt.length; i++) comp += Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1])
  g.beginPath(); pt.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v)); if (b.traco >= 1) g.closePath(); g.lineJoin = 'round'; g.strokeStyle = LIMA; g.setLineDash(b.traco < 1 ? [comp * b.traco, comp * 2] : []); const f = c.k < 4 ? .62 : 1; for (const [w, al] of [[18, .1], [9, .18], [3.2, 1]]) { g.lineWidth = w * f; g.globalAlpha = al; g.stroke() } g.setLineDash([]); g.globalAlpha = 1
}
const degrade = (x0, y0, x1, y1, a) => { const d = g.createLinearGradient(x0, y0, x1, y1); d.addColorStop(0, `rgba(5,15,10,${a})`); d.addColorStop(1, 'rgba(5,15,10,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H) }
/* ---------- letra ---------- */
// palavra por palavra, subindo de dentro de uma fresta, como no filme; some para cima
function escreve(txt, x, y, tam, { t, a, b = 1e9, cor = CLARO, peso = 600, lado = 'left', passo = .09, ls = -.04, sombra = 1 }) {
  if (t < a || t > b) return 0; const fora = p(t, b - .38, b, entra), al = 1 - fora; g.save(); fonte(tam, peso); g.letterSpacing = (tam * ls).toFixed(2) + 'px'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  const ps = txt.split(' '), esp = g.measureText(' ').width, l = ps.map(q => g.measureText(q).width), tot = l.reduce((s, v) => s + v, 0) + esp * (ps.length - 1); let cx = lado === 'right' ? x - tot : lado === 'center' ? x - tot / 2 : x
  ps.forEach((q, i) => { const v = sai(lim((t - a - i * passo) / .75)); if (v > 0) { g.save(); if (v < 1) { g.beginPath(); g.rect(cx - tam * .1, y - tam * .98, l[i] + tam * .25, tam * 1.28); g.clip() } g.globalAlpha = al; if (sombra) { g.shadowColor = 'rgba(5,15,10,.75)'; g.shadowBlur = tam * .28; g.shadowOffsetY = 2 } g.fillStyle = cor; g.fillText(q, cx, y + (1 - v) * tam * 1.15 - fora * 34); g.restore() } cx += l[i] + esp }); g.restore(); return tot
}
const caixa = (x, y, w, h, r, cor, al = 1) => { if (w <= 0 || al <= 0) return; g.globalAlpha = al; g.fillStyle = cor; g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); g.globalAlpha = 1 }
/* ---------- barra: sem desmatamento (verde) e desmatada (laranja) ---------- */
function barra(x, y, w, h, u, { v = 1, d = 1, al = 1, vao = 4, r = 10, min = 3 } = {}) { // v: a área toda se enche; d: a parte desmatada aparece
  const pd = u.desm / u.area, wd = Math.max(min, (w - vao) * pd), cheio = w * v, cs = Math.min(cheio, mix(w, w - wd - vao, d)); caixa(x, y, cs, h, r, LIMA, al); if (d > 0) caixa(x + w - wd * d, y, wd * d, h, r, LARANJA, al)
}
const segm = i => { const w = (LARG - FAIXA.vao * 8) / 9; return [X0 + i * (w + FAIXA.vao), FAIXA.y, w, FAIXA.h] }
const N = 260, amostra = q => { const v = [...q, q[0]], d = [0]; for (let i = 1; i < v.length; i++) d.push(d[i - 1] + Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1])); const o = []; let k = 0; for (let i = 0; i < N; i++) { const a = d.at(-1) * i / (N - 1); while (k < d.length - 2 && d[k + 1] < a) k++; const r = (a - d[k]) / (d[k + 1] - d[k] || 1); o.push([mix(v[k][0], v[k + 1][0], r), mix(v[k][1], v[k + 1][1], r)]) } return o }
let RET
/* ---------- cenas ---------- */
function unidade(t, i, c) {
  const u = ucs[i], a = T.u[i], b = (T.u[i + 1] ?? T.fim) - .7; if (t < a - .1 || t > b + .75) return
  const y0 = 252; escreve(u.tipo, X0, y0, 41, { t, a: a + .2, b, cor: LIMA, ls: -.02 }); u.linhas.forEach((l, k) => escreve(l, X0, y0 + 98 + k * 98, 104, { t, a: a + .3 + k * .14, b }))
  const yn = y0 + 98 * u.linhas.length + 108, vn = sai(lim((t - a - .9) / 1)), n = mil(u.area * vn); const l = escreve(n, X0, yn, 88, { t, a: a + .9, b, ls: -.045 }); if (l) escreve('mil hectares', X0 + l + 18, yn, 44, { t, a: a + 1.0, b, ls: -.025 })
  // o contorno da unidade desce e vira a barra
  const m = p(t, a + 1.15, a + 1.95); if (m > 0 && t < a + 2.25) { const HM = bloco(t, i, c).h / c.k, q = u.pts, s = lim((t - a - 1.95) / .3); g.beginPath(); for (let k = 0; k < N; k++) { const n = naTela(q[k][0], q[k][1], HM), x = mix(n[0], RET[k][0], m), y = mix(n[1], RET[k][1], m); g[k ? 'lineTo' : 'moveTo'](x, y) } g.closePath(); g.lineJoin = 'round'; g.strokeStyle = LIMA; for (const [w, al] of [[14, .12], [3.4, 1]]) { g.lineWidth = w; g.globalAlpha = al * (1 - s); g.stroke() } g.globalAlpha = 1 }
  const v = p(t, a + 1.85, a + 2.45), d = p(t, a + 2.35, a + 2.95, sai), voo = p(t, b, b + .68), [sx, sy, sw, sh] = segm(i)
  if (v > 0 && t < b + .68) barra(mix(X0, sx, voo), mix(BARRA.y, sy, voo), mix(LARG, sw, voo), mix(BARRA.h, sh, voo), u, { v, d, r: mix(10, 5, voo), vao: mix(5, 2, voo) })
  const pd = u.desm / u.area * 100, casas = pd < .1 ? 2 : 1, vs = sai(lim((t - a - 1.95) / .8)), vd = sai(lim((t - a - 2.4) / .7)), yt = BARRA.y - 22
  const q1 = escreve(num(100 - pd * vd, casas) + '%', X0 + 34, yt, 60, { t, a: a + 1.95, b, passo: 0 }); if (q1) { escreve('sem desmatamento', X0 + 34 + q1 + 14, yt, 40, { t, a: a + 2.05, b, ls: -.02 }); caixa(X0, yt - 30, 22, 22, 5, LIMA, vs * (1 - p(t, b - .38, b))) }
  const q2 = escreve('desmatada', X1, yt, 40, { t, a: a + 2.45, b, lado: 'right', ls: -.02 }); if (q2) { const q3 = escreve(num(pd * vd, casas) + '%', X1 - q2 - 14, yt, 60, { t, a: a + 2.4, b, lado: 'right', passo: 0 }); caixa(X1 - q2 - q3 - 48, yt - 30, 22, 22, 5, LARANJA, vd * (1 - p(t, b - .38, b))) }
  const yh = BARRA.y + BARRA.h + 46; escreve(mil(u.area - u.desm) + ' mil hectares', X0, yh, 37, { t, a: a + 2.3, b, peso: 500, ls: -.015, passo: .05 }); escreve(mil(u.desm) + ' mil hectares' + (u.ate2007 ? ' (' + mil(u.ate2007) + ' mil até 2007)' : ''), X1, yh, 37, { t, a: a + 2.6, b, peso: 500, lado: 'right', ls: -.015, passo: .05 })
}
function sequencia(t) { // a faixa do alto: cada unidade que passa deixa a sua barra
  const al = p(t, T.u[0] - .3, T.u[0] + .4) * (1 - p(t, T.fim, T.fim + .25)); if (al <= 0) return
  for (let i = 0; i < 9; i++) { const [x, y, w, h] = segm(i), fim = (T.u[i + 1] ?? T.fim) - .02; if (t >= fim) barra(x, y, w, h, ucs[i], { al, r: 5, vao: 2 }); else { caixa(x, y, w, h, 5, CLARO, al * .24); if (t > T.u[i]) caixa(x, y, w * lim((t - T.u[i]) / (fim - .7 - T.u[i])), h, 5, CLARO, al * .5) } }
  const [a, b] = T.quatro, v = p(t, a, a + .4) * (1 - p(t, b - .3, b)); if (v > 0) { const [x] = segm(1), [x2, y, w, h] = segm(4); g.globalAlpha = v; g.strokeStyle = LIMA; g.lineWidth = 3; g.beginPath(); g.roundRect(x - 9, y - 9, x2 + w - x + 18, h + 18, 12); g.stroke(); g.globalAlpha = 1 }
}
function juntas(t) { // as nove barras descem da faixa e viram o quadro; por último, o total
  const a = T.fim; if (t < a) return; const passo = 47, y0 = 250, BX = 800, BL = 350
  escreve('desmatada até ' + D.ano, X0 + 32, 200, 34, { t, a: a + .5, ls: -.015 }); caixa(X0, 175, 22, 22, 5, LARANJA, p(t, a + .5, a + .9)); const ls = escreve('sem desmatamento', X1, 200, 34, { t, a: a + .6, ls: -.015, lado: 'right' }); if (ls) caixa(X1 - ls - 32, 175, 22, 22, 5, LIMA, p(t, a + .6, a + 1))
  ucs.forEach((u, i) => { const e = p(t, a + i * .05, a + .75 + i * .05), [sx, sy, sw, sh] = segm(i), y = y0 + i * passo, q = 100 - u.desm / u.area * 100; barra(mix(sx, BX, e), mix(sy, y - 24, e), mix(sw, BL, e), mix(sh, 26, e), u, { r: 6, vao: 3 })
    escreve(u.nome, X0, y, 36, { t, a: a + .45 + i * .06, ls: -.02 }); escreve(mil(u.area) + ' mil ha', 770, y, 32, { t, a: a + .55 + i * .06, lado: 'right', peso: 500, ls: -.01, passo: .04 }); escreve(num(q, q > 99.9 ? 2 : 1) + '%', X1, y, 38, { t, a: a + .65 + i * .06, lado: 'right', ls: -.02 }) })
  const b = T.total, l = p(t, b - .2, b + .5); g.globalAlpha = .35; g.fillStyle = CLARO; g.fillRect(X0, 652, LARG * l, 2); g.globalAlpha = 1
  const v = sai(lim((t - b) / 1.2)); escreve('As nove juntas', X0, 734, 58, { t, a: b, cor: LIMA }); escreve(`${num(D.total.area / 1e6, 2)} milhão de ha`, 860, 734, 40, { t, a: b + .3, lado: 'right', peso: 500, ls: -.015 }); escreve(num(mix(100, 100 - D.total.desm / D.total.area * 100, v)) + '%', X1, 738, 104, { t, a: b + .2, lado: 'right', passo: 0 }); barra(X0, 762, LARG, 40, D.total, { v: p(t, b + .1, b + .9), d: p(t, b + .7, b + 1.4, sai), vao: 5 })
  escreve('Fonte: INPE/PRODES. Rio Liberdade: limite do Decreto 9.716/2004. Imagem: Copernicus Sentinel-2.', W / 2, 858, 25, { t, a: T.fonte, lado: 'center', peso: 500, ls: -.01, passo: .03 })
}
function abertura(t) {
  const b = T.u[0] - .55; if (t > b) return; escreve('Nove Unidades de', X0, 694, 80, { t: t + .35, a: 0, b: b + .35 }); escreve('Conservação Estaduais', X0, 778, 80, { t: t + .35, a: .12, b: b + .35 })
  const v = sai(lim((t - 4.9) / 2.2)); escreve(num(D.total.area / 1e6 * v, 2), X1, 700, 112, { t, a: 4.9, b, cor: LIMA, lado: 'right' }); escreve('milhão de hectares', X1, 778, 37, { t, a: 5.0, b, cor: LIMA, ls: -.025, lado: 'right' })
}
function legenda(t) {
  const q = D.leg.find(q => t >= q[0] && t < q[1]); if (!q) return; let tam = 42; g.save(); g.letterSpacing = '-0.4px'; fonte(tam); let w = g.measureText(q[2]).width; if (w > LARG - 52) { tam *= (LARG - 52) / w; fonte(tam); w = g.measureText(q[2]).width }
  const al = Math.min(1, (t - q[0]) / .12, (q[1] - t) / .12), h = 66, y = 888 - h; caixa(W / 2 - w / 2 - 26, y, w + 52, h, 18, '#06120c', al * .86); g.globalAlpha = al; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q[2], W / 2, y + h / 2 + 2); g.restore(); g.globalAlpha = 1
}
function logos(t, y, esc) { // versão para fundo escuro: letras claras, brasão e barra amarela nas cores deles
  const a = im.acreLogo, s = im.semaLogo, ha = 184 * esc, hs = 112 * esc, la = ha * a.width / a.height, ls = hs * s.width / s.height, vao = 84 * esc; let x = W / 2 - (la + vao + ls) / 2
  for (const [i, h, l, d] of [[a, ha, la, 0], [s, hs, ls, .16]]) { const v = sai(lim((t - T.marca - .35 - d) / 1)); g.save(); g.globalAlpha = v; g.shadowColor = 'rgba(5,15,10,.8)'; g.shadowBlur = 26; g.drawImage(i, x, y - h / 2 + (1 - v) * 40, l, h); g.restore(); x += l + vao }
}
function quadro(t) {
  const c = camera(t), bs = ucs.map((_, i) => bloco(t, i, c)), marca = t >= T.marca, noFim = t > T.fim - .6; posiciona(c)
  const claro = t < T.u[0] ? mix(.62, .5, p(t, T.u[0] - .7, T.u[0] + .3)) : mix(.5, .6, p(t, T.fim - .5, T.fim + .5)); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(relevo(c, ucs, bs, claro * p(t, -.3, .5)), 0, 0); ucs.forEach((u, i) => contorno(u, c, bs[i]))
  if (noFim && !marca) { g.fillStyle = CHAO; g.globalAlpha = .86 * p(t, T.fim - .1, T.fim + .7); g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
  const e = t >= T.u[0] - .75 && t < T.fim + .5 ? p(t, T.u[0] - .5, T.u[0] + .5) * (1 - p(t, T.fim - .3, T.fim + .5)) : 0; if (e > 0) { degrade(X0, 0, 900, 0, .86 * e); degrade(0, 760, 0, 520, .94 * e) } if (t < T.u[0] + .5) degrade(0, 760, 0, 430, .92 * (1 - p(t, T.u[0] - .5, T.u[0] + .5))); degrade(0, 0, 0, 230, .55)
  if (marca) { degrade(0, 330, 0, 620, .9); logos(t, 330, 1); const f = 1 - p(t, T.marca, T.marca + .8); if (f > 0) { g.fillStyle = CHAO; g.globalAlpha = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1 } }
  sequencia(t); for (let k = 0; k < 9; k++) unidade(t, k, c); if (!marca) juntas(t); abertura(t); legenda(t); const s = p(t, T.marca - .45, T.marca); if (s > 0 && !marca) { g.fillStyle = CHAO; g.globalAlpha = s; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
  const f = p(t, T.dur - .7, T.dur, x => x); if (f > 0) { g.fillStyle = CHAO; g.globalAlpha = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
}
async function comeca() {
  [geo, ucs, D, T] = await Promise.all(['d/voo.json', 'd/ucs.json', 'd/dados.json', 'd/tempo.json'].map(u => fetch(u).then(r => r.json())))
  ucs.forEach((u, i) => { Object.assign(u, D.ucs[i]); const q = []; for (let k = 0; k < u.q.length; k += 2) q.push([u.q[k], u.q[k + 1]]); u.per = q.reduce((s, a, k) => { const b = q[(k + 1) % q.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1]) }, 0); const topo = q.reduce((a, b, k) => b[1] > q[a][1] ? k : a, 0), giro = [...q.slice(topo), ...q.slice(0, topo)], ar = giro.reduce((s, a, k) => { const b = giro[(k + 1) % giro.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0); u.pts = amostra(ar > 0 ? [giro[0], ...giro.slice(1).reverse()] : giro) })
  const { y, h } = BARRA; RET = amostra([[W / 2, y], [X1, y], [X1, y + h], [X0, y + h], [X0, y]])
  D.total = { area: D.ucs.reduce((s, u) => s + u.area, 0), desm: D.ucs.reduce((s, u) => s + u.desm, 0) }
  const desl = x => T.voz.find(v => x >= v[0] && x < v[1])[2]; D.leg = T.legendas.map(([a, b, s]) => [a + desl(a) - .06, b + desl(a) + .18, s]); D.leg.forEach((q, i) => { const n = D.leg[i + 1]; if (n) q[1] = Math.min(q[1], n[0]) }); T.quatro = T.quatro.map(x => x + desl(x))
  await Promise.all([document.fonts.load('600 40px "DM Sans"'), document.fonts.load('500 40px "DM Sans"'), carrega({ acre: 'a/acre.webp', acreLogo: 'a/logo-acre-claro.png', semaLogo: 'a/logo-sema-claro.png', ...Object.fromEntries(ucs.map((_, i) => ['uc' + i, `a/uc${i}.webp`])) })])
  montaRelevo(geo, ucs); ucs.forEach(encaixa); window.__timelines = { main: { duration: () => T.dur, seek: quadro } }; quadro(0); window.PRONTO = true
}
comeca().catch(e => { console.error(e.stack || e); window.ERRO = String(e.stack || e) })
