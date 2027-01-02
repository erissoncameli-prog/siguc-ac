// O mapa em relevo por trás de tudo (o mesmo do vídeo das nove unidades): paradas da câmera, unidades que se erguem, pontos e linhas.
import { W, H, EM_PE, pe, NUNCA, LIMA, CHAO, lim, mix, io, mola, p, sai, im, em, cena, ruido } from './base.js'
import { montaRelevo, posiciona, naTela, relevo, NITIDEZ } from '../../filme-pesquisa/unidades/relevo.js'
export { naTela }
export const g = document.getElementById('tela').getContext('2d', { alpha: false }), LAR = '#ff6b3d', TAU = Math.PI * 2; export let ucs, PAR
const nove = v => Array(9).fill(v), so = (i, v) => nove(0).map((_, k) => k === i ? v : 0), ACRE = { k: 1.98, mx: 0, my: -16, ax: W / 2, ay: 470, el: 52, az: -8 }, emPe = o => EM_PE ? { ...o, ax: W / 2, k: o.k * .64, ay: (o.ay ?? 470) + 430 } : o
export const AREA = 3 // unidade em que fica a área de exemplo do vídeo (sem nome na tela)
const leve = (o = {}) => d => emPe({ ...ACRE, ...o, az: (o.az ?? -8) + .45 * d, k: (o.k ?? 1.98) * (1 + .002 * d) }), perto = (i, o) => d => { const u = ucs[i]; return { k: 800 / u.m * (o.kv && EM_PE ? o.kv : o.k) * (1 + .006 * d), mx: u.c[0] + (o.dx || 0), my: u.c[1] + (o.dy || 0), ax: pe(o.ax, o.axv ?? W / 2), ay: pe(o.ay, o.ayv ?? 800), el: o.el ?? 50, az: (o.az ?? 10) - .9 * d } }
export function preparaMundo(geo, u) {
  NITIDEZ.filtro = 4
  ucs = u; ucs.forEach(q => { q.k0 = Math.max(800 / q.m, 9) }); montaRelevo(geo, ucs); const e = (n, x, d = 0) => em(n, x) + d, c = n => cena(n) ? cena(n).c - .5 : NUNCA, FUNDO = { claro: .5, veu: .42 }
  PAR = [
    { t: 0, cam: d => emPe({ ...ACRE, k: 1.72 + .05 * d, el: mix(70, 52, sai(lim(d / 4))), az: -16 + 1.4 * d }), alt: nove(0), claro: .82 },
    { t: e('pergunta', 'Uma área', .2), dv: 2.3, cam: perto(AREA, { k: 1.9, ax: 620, ay: 560, kv: 1.5, ayv: 620, az: 12 }), alt: nove(0), claro: .8 },
    { t: c('problema'), cam: perto(AREA, { k: 1.05, ax: 960, ay: 520, kv: .9, ayv: 790, az: 4 }), alt: nove(0), claro: .62, veu: .2 },
    { t: e('sigabio', 'O Sigabio', -.45), dv: 2, cam: leve({ ay: 520, k: 1.85 }), alt: nove(34), claro: .5, veu: .1 },
    { t: c('mapa'), cam: leve({ az: -2 }), alt: nove(0), ...FUNDO },
    { t: c('vigilancia'), cam: leve({ k: 1.98, ay: 590, az: -10 }), alt: nove(20), claro: .62 },
    { t: e('vigilancia', 'Entrou um', -.5), cam: perto(4, { k: 1.25, ax: 1240, ay: 480, kv: 1.1, ayv: 900, az: -12 }), alt: so(4, 70), claro: .55 },
    { t: e('vigilancia', 'O gestor', -.4), cam: leve({ az: 4 }), alt: nove(0), ...FUNDO },
    { t: c('campo'), cam: leve({ k: 2.15, az: 2, ay: 430 }), alt: nove(0), claro: .72, veu: .14 },
    { t: c('vida'), cam: leve({ az: -6 }), alt: nove(0), ...FUNDO },
    { t: c('familias'), cam: leve({ az: 0 }), alt: nove(0), claro: .16, veu: .7 },
    { t: c('quem'), cam: leve({ az: -4 }), alt: nove(0), claro: .14, veu: .74 },
    { t: c('equipe'), cam: leve({ az: 3 }), alt: nove(0), ...FUNDO },
    { t: c('projetos'), cam: leve({ az: -6 }), alt: nove(0), ...FUNDO },
    { t: c('contratos'), cam: leve({ az: 5 }), alt: nove(0), ...FUNDO },
    { t: c('resposta'), dv: 2, cam: perto(AREA, { k: 1.35, ax: 520, ay: 520, kv: 1.05, ayv: 560, az: 8 }), alt: so(AREA, 64), claro: .7 },
    { t: c('fecho'), dv: 2, cam: leve({ ay: 560, k: 1.9, az: -12 }), alt: nove(36), claro: .6 },
  ].filter(q => q.t < NUNCA / 2).sort((a, b) => a.t - b.t)
}
function voa(a, b, s) { // afasta no meio do caminho, o bastante para os dois lugares caberem na tela
  const d = Math.hypot(b.mx - a.mx, b.my - a.my), kg = Math.sqrt(a.k * b.k), kd = W / Math.max(d * 1.7, 1), h = Math.max(0, Math.log(Math.min(kg, 40) / kd)) * (d > 1 ? 1 : 0), r = io(s), al = Math.sin(Math.PI * s) ** 2, m = n => mix(a[n], b[n], r)
  return { k: a.k * (b.k / a.k) ** r * Math.exp(-h * al), mx: m('mx'), my: m('my'), ax: m('ax'), ay: m('ay'), el: m('el') + (d > 60 ? 8 * al : 0), az: m('az') }
}
export let M // o que está desenhado agora: câmera, alturas
export function mundo(t) {
  let i = 0; while (i < PAR.length - 1 && t >= PAR[i + 1].t) i++; const b = PAR[i], a = PAR[i - 1], dv = b.dv || 1.5, s = a ? lim((t - b.t) / dv) : 1, r = io(s), c = s < 1 ? voa(a.cam(b.t - a.t), b.cam(t - b.t), s) : b.cam(t - b.t)
  const alt = b.alt.map((h, k) => Math.max(0, mix(a ? a.alt[k] : 0, h, a ? mola(lim((t - b.t - .15 - k * .04) / 1.25)) : 1))), claro = a ? mix(a.claro, b.claro, r) : b.claro, veu = a ? mix(a.veu || 0, b.veu || 0, r) : b.veu || 0; M = { c, alt }
  NITIDEZ.tamanho = veu >= .4 && alt.every(h => h < 1) ? .5 : 1; posiciona(c); g.globalAlpha = 1; g.drawImage(relevo(c, ucs, alt.map(h => ({ h, luz: lim(h / 30), brilho: 0 })), claro), 0, 0, W, H)
  ucs.forEach((u, k) => { if (alt[k] < 1) return; const n = []; for (let j = 0; j < u.q.length; j += 2) n.push(naTela(u.q[j], u.q[j + 1], alt[k] / c.k)); g.beginPath(); n.forEach((q, j) => g[j ? 'lineTo' : 'moveTo'](...q)); g.closePath(); brilho(LIMA, c.k < 4 ? 1.8 : 3, lim(alt[k] / 18)) })
  if (veu > 0) { g.globalAlpha = veu; g.fillStyle = CHAO; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
  const mm = Math.min(W, H), v = g.createRadialGradient(W / 2, H * .46, mm * .5, W / 2, H * .46, mm * pe(1.15, 1.35)); v.addColorStop(0, 'rgba(5,15,10,0)'); v.addColorStop(1, 'rgba(5,15,10,.75)'); g.fillStyle = v; g.fillRect(0, 0, W, H)
}
export const brilho = (cor, l = 3, al = 1, x = g) => { if (al <= 0) return; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = cor; for (const [w, a] of [[l * 5.6, .1], [l * 2.8, .18], [l, 1]]) { x.lineWidth = w; x.globalAlpha = a * al; x.stroke() } x.globalAlpha = 1 }
export function ponto(x, y, r, cor, al = 1, anel = 0, k = g) { k.fillStyle = cor; k.globalAlpha = .18 * al; k.beginPath(); k.arc(x, y, r * 2.6, 0, TAU); k.fill(); k.globalAlpha = al; k.beginPath(); k.arc(x, y, r, 0, TAU); k.fill(); if (anel > 0 && anel < 1) { k.globalAlpha = (1 - anel) * .9 * al; k.strokeStyle = cor; k.lineWidth = 2.5; k.beginPath(); k.arc(x, y, r + 46 * sai(anel), 0, TAU); k.stroke() } k.globalAlpha = 1 }
// a área de exemplo: desenho inventado, nunca um alerta de verdade
const FORMA = [-1, -.5, -.3, -1, .5, -.8, 1, -.1, .6, .5, .7, 1, -.1, .9, -.8, .5]
export const centroArea = () => { const u = ucs[AREA]; return [u.c[0] + u.m * .03, u.c[1] - u.m * .02] }
export function area(t, a, al = 1, alto = 0) {
  const v = mola(lim((t - a) / .9)), [cx, cy] = centroArea(), e = ucs[AREA].m * .03 * v, z = alto / M.c.k; if (t < a || al <= 0) return; g.beginPath(); for (let k = 0; k < FORMA.length; k += 2) g[k ? 'lineTo' : 'moveTo'](...naTela(cx + FORMA[k] * e, cy + FORMA[k + 1] * e, z)); g.closePath(); g.globalAlpha = .55 * al; g.fillStyle = LAR; g.fill(); g.globalAlpha = 1; brilho(LAR, 4, al)
  const [x, y] = naTela(cx, cy, z); for (const d of [0, .9, 1.8]) { const q = ((t - a + 2.7 - d) % 2.7) / 2.7; if (t > a + d) ponto(x, y, 7, LAR, al, q) } return [x, y]
}
export const naUC = (i, j, n) => { const u = ucs[i]; let x, y, k = 0; do { x = u.c[0] + (ruido(j * 7.1 + k) - .5) * u.m * .8; y = u.c[1] + (ruido(j * 3.3 + k + 50) - .5) * u.m * .55; k++ } while (!dentroDe(u.q, x, y) && k < 40); return [x, y] }
export const dentroDe = (q, x, y) => { let d = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > y) !== (q[j + 1] > y) && x < (q[j] - q[i]) * (y - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) d = !d; return d }
