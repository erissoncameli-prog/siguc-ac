// "O CAR nas unidades de conservação" (1500 × 1200), no mesmo estilo e com o mesmo mapa em relevo do vídeo das nove unidades. Tudo é função do tempo t.
// window.TEMPO diz a versão: d/completa.json ou d/curta.json (tempo.py). K(s) = instante do filme em que a voz chega ao segundo s da gravação.
// Livre do que a página põe por cima (e das logos da versão completa): y 170 a 900, x 190 a 1310. Imóveis de exemplo são inventados; telas do sistema vêm de telas.js, com dados inventados.
import { W, H, LIMA, CHAO, CLARO, im, carrega, lim, mix, io, sai, entra, mola, p, ruido } from '../filme/src/nucleo.js'
import { montaRelevo, posiciona, naTela, relevo } from '../unidades/relevo.js'
const LARANJA = '#f2703d', AMBAR = '#ffc04d', CINZA = '#c4cfc6', FUNDO = '#0d2218', X0 = 190, X1 = 1310, LARG = X1 - X0, TAU = Math.PI * 2
const g = document.getElementById('tela').getContext('2d', { alpha: false }); let geo, ucs, CAR, N, T, SIL, PV, ordem = {}
const num = (v, c = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), PUBLICAS = [1, 2, 3, 4, 5, 6], ADMITE = [0, 7, 8]
const K = s => { const l = T.voz, v = l.find(q => s >= q[0] && s <= q[1]) || l.reduce((a, b) => { const d = q => Math.max(q[0] - s, s - q[1]); return d(b) < d(a) ? b : a }); return v[2] + s - v[0] } // dentro do pedaço; no vão, o pedaço mais perto
/* ---------- câmera e mapa ---------- */
const ACRE = { k: 1.62, mx: 2, my: -14, ax: W / 2, ay: 432, el: 50, az: -9 }, leve = o => d => ({ ...ACRE, ...o, az: (o.az ?? -9) + .5 * d, k: (o.k ?? 1.62) * (1 + .0025 * d) })
const camUC = (i, o) => d => { const u = ucs[i], s = i % 2 ? 1 : -1; return { k: 800 / u.m * o.k * (1 + .006 * d), mx: u.c[0], my: u.c[1], ax: o.ax, ay: o.ay, el: 50 - .3 * d, az: s * (13 - 1.3 * d) } }
const nove = v => Array(9).fill(v), so = (l, v) => nove(0).map((_, i) => l.includes(i) ? v : 0)
const MUNDO = { // câmera (segundos desde o começo da cena), altura de cada unidade em pontos, luz do chão, véu escuro por cima, degradê de baixo [y, força] e do lado [x, força]
  abertura: { cam: d => ({ ...ACRE, k: 1.6 + .008 * d, ay: 420, el: mix(62, 48, sai(lim(d / 4))), az: mix(-3, -14, sai(lim(d / 5))) + .7 * d }), alt: nove(40), claro: .62, baixo: [430, .94] },
  alertas: { cam: leve({ k: 1.42, ay: 412 }), alt: nove(22), claro: .55, baixo: [470, .95] },
  prodes: { cam: leve({ ay: 470 }), alt: nove(0), claro: .24, veu: .5 },
  focos: { cam: leve({ k: 1.3, ay: 344 }), alt: nove(16), claro: .5, baixo: [440, .96] },
  car: { cam: camUC(6, { k: .92, ax: 1010, ay: 470 }), alt: so([6], 70), claro: .5, baixo: [560, .9], lado: [960, .93] },
  onde: { cam: leve({ ay: 470 }), alt: nove(0), claro: .2, veu: .55 },
  cancelados: { cam: camUC(4, { k: 1.12, ax: 1030, ay: 420 }), alt: so([4], 70), claro: .45, baixo: [640, .95], lado: [940, .92] },
  validos: { cam: leve({ k: 1.4, ay: 362 }), alt: so(PUBLICAS, 26), claro: .5, baixo: [440, .95] },
  todoDia: { cam: leve({ ay: 470 }), alt: nove(0), claro: .2, veu: .52 }, perguntas: { cam: leve({ ay: 470, az: -4 }), alt: nove(0), claro: .2, veu: .56 },
  repete: { cam: leve({ ay: 470 }), alt: nove(0), claro: .2, veu: .52 }, providencia: { cam: leve({ ay: 470, az: -4 }), alt: nove(0), claro: .2, veu: .56 },
  fecho: { cam: leve({ k: 1.52, ay: 575, el: 46 }), alt: nove(40), claro: .6, baixo: [690, .7] },
}
MUNDO.cruza = MUNDO.car; const MARCA = { cam: d => ({ ...ACRE, k: 1.52, ay: 640, el: 44, az: 6 - .9 * d }), alt: nove(40), claro: .6 }
function voa(a, b, s) { // afasta no meio do caminho, o bastante para os dois lugares caberem na tela
  const d = Math.hypot(b.mx - a.mx, b.my - a.my), kg = Math.sqrt(a.k * b.k), kd = W / Math.max(d * 1.7, 1), h = Math.max(0, Math.log(Math.min(kg, 40) / kd)) * (d > 1 ? 1 : 0), r = io(s), al = Math.sin(Math.PI * s) ** 2, m = n => mix(a[n], b[n], r)
  return { k: a.k * (b.k / a.k) ** r * Math.exp(-h * al), mx: m('mx'), my: m('my'), ax: m('ax'), ay: m('ay'), el: m('el') + (d > 1 ? 10 * al : 0), az: m('az') }
}
const AD = .55, DV = 1.5, cena = t => { let i = 0; while (i < T.cenas.length - 1 && t >= T.cenas[i + 1].c - AD) i++; return i }
function mundo(t) {
  if (T.marca && t >= T.marca) return { c: MARCA.cam(t - T.marca), alt: MARCA.alt.map((a, i) => a * mola(lim((t - T.marca + .3 - i * .05) / 1.2))), claro: .6, veu: 0, m: MARCA, i: -1, s: 1 }
  const i = cena(t), q = T.cenas[i], m = MUNDO[q.n], a = i ? MUNDO[T.cenas[i - 1].n] : null, t0 = q.c - AD, s = i ? lim((t - t0) / DV) : 1, r = io(s)
  const c = s < 1 ? voa(a.cam(t0 - T.cenas[i - 1].c), m.cam(t - q.c), s) : m.cam(t - q.c)
  return { c, alt: m.alt.map((h, k) => { const de = a ? a.alt[k] : 0; const v = i ? mola(lim((t - t0 - .15 - k * .035) / 1.25)) : mola(lim((t - .1 - k * .2) / 1.4)); return Math.max(0, mix(de, h, v)) }), claro: a ? mix(a.claro, m.claro, r) : m.claro * p(t, -.3, .5), veu: mix(a?.veu || 0, m.veu || 0, r), m, i, s }
}
const caminho = (q, f) => { g.beginPath(); for (let k = 0; k < q.length; k += 2) { const [x, y] = f(q[k], q[k + 1]); g[k ? 'lineTo' : 'moveTo'](x, y) } g.closePath() }
const brilho = (cor, l = 3.2, al = 1) => { if (al <= 0) return; g.lineJoin = 'round'; g.strokeStyle = cor; for (const [w, a] of [[l * 5.6, .1], [l * 2.8, .18], [l, 1]]) { g.lineWidth = w; g.globalAlpha = a * al; g.stroke() } g.globalAlpha = 1 }
/* ---------- letra e formas ---------- */
const fonte = (tam, peso = 600) => { g.font = `${peso} ${tam}px "DM Sans"` }, largura = (txt, tam, { peso = 600, ls = -.035 } = {}) => { g.save(); fonte(tam, peso); g.letterSpacing = (tam * ls).toFixed(2) + 'px'; const w = g.measureText(txt).width; g.restore(); return w }
// palavra por palavra, subindo de dentro de uma fresta; some para cima
function escreve(txt, x, y, tam, { t, a, b = 1e9, cor = CLARO, peso = 600, lado = 'left', passo = .08, ls = -.035, al = 1 }) {
  if (t < a || t > b) return; const fora = p(t, b - .36, b, entra); g.save(); fonte(tam, peso); g.letterSpacing = (tam * ls).toFixed(2) + 'px'; g.textBaseline = 'alphabetic'
  const ps = txt.split(' '), esp = g.measureText(' ').width, l = ps.map(q => g.measureText(q).width), tot = l.reduce((s, v) => s + v, 0) + esp * (ps.length - 1); let cx = lado === 'right' ? x - tot : lado === 'center' ? x - tot / 2 : x
  ps.forEach((q, i) => { const v = sai(lim((t - a - i * passo) / .7)); if (v > 0) { g.save(); if (v < 1) { g.beginPath(); g.rect(cx - tam * .1, y - tam * .98, l[i] + tam * .25, tam * 1.28); g.clip() } g.globalAlpha = al * (1 - fora); g.shadowColor = 'rgba(5,15,10,.8)'; g.shadowBlur = tam * .26; g.fillStyle = cor; g.fillText(q, cx, y + (1 - v) * tam * 1.15 - fora * 30); g.restore() } cx += l[i] + esp }); g.restore()
}
const caixa = (x, y, w, h, r, cor, al = 1) => { if (w <= 0 || h <= 0 || al <= 0) return; g.globalAlpha = al; g.fillStyle = cor; g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); g.globalAlpha = 1 }
const degrade = (x0, y0, x1, y1, a) => { if (a <= 0) return; const d = g.createLinearGradient(x0, y0, x1, y1); d.addColorStop(0, `rgba(5,15,10,${a})`); d.addColorStop(1, 'rgba(5,15,10,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H) }
const cor2 = (a, b, v) => { const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = n(a), y = n(b); return '#' + x.map((q, i) => Math.round(mix(q, y[i], lim(v))).toString(16).padStart(2, '0')).join('') }
function ponto(x, y, r, cor, al = 1, anel = 0) { // anel: 0 a 1, a onda que sai quando o ponto acende
  g.fillStyle = cor; g.globalAlpha = .16 * al; g.beginPath(); g.arc(x, y, r * 2.6, 0, TAU); g.fill(); g.globalAlpha = .95 * al; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill()
  if (anel > 0 && anel < 1) { g.globalAlpha = (1 - anel) * .8; g.strokeStyle = cor; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 22 * sai(anel), 0, TAU); g.stroke() } g.globalAlpha = 1
}
function anos(serie, t, a, fim, x, y, w, h, cor, acende) { // barras que sobem ano a ano; acende[ano] = instante em que a barra fica forte
  const ks = Object.keys(serie), m = Math.max(...Object.values(serie)), l = w / ks.length, some = 1 - p(t, fim - .36, fim); ks.forEach((k, i) => { const v = sai(lim((t - a - i * .1) / .8)), s = acende[k] ? p(t, acende[k], acende[k] + .4) : 0, alt = h * serie[k] / m * v; caixa(x + i * l + 9, y - alt, l - 18, alt, 7, cor, mix(.42, 1, s) * some)
    const sobe = acende.sobe?.[k] ? 28 * p(t, acende.sobe[k], acende.sobe[k] + .4) : 0; escreve(num(serie[k] * v), x + (i + .5) * l, y - alt - 14 - sobe, 33, { t, a: a + i * .1, b: fim, lado: 'center', cor: cor2(CINZA, CLARO, s), ls: -.02, passo: 0 }); escreve(k, x + (i + .5) * l, y + 42, 33, { t, a: a + i * .06, b: fim, lado: 'center', peso: 500, cor: cor2('#a9b8ad', CLARO, s), ls: -.02 }) }); return { l, y: v => y - h * v / m }
}
const desl = (q, x, y, e = 1, tr = 0) => q.map((v, k) => (k % 2 ? y : x) + v * e + (tr ? Math.sin(k * 2.3) * tr : 0)), reto = (a, b) => [a, b]
const IMOVEL = [0, 40, 120, 0, 330, 30, 360, 190, 300, 330, 90, 350, 20, 220] // desenho inventado, nunca um imóvel de verdade
/* ---------- cenas: (t, q = cena, m = mundo) ---------- */
const CENAS = {
  abertura(t, q) {
    const b = K(6.2), b2 = q.f - .15; escreve('Nove unidades de', X0, 694, 80, { t: t + .35, a: 0, b: b + .35 }); escreve('conservação estaduais', X0, 778, 80, { t: t + .35, a: .12, b: b + .35 })
    const v = sai(lim((t - K(3.28)) / 1.8)); escreve(num(1.43 * v, 2), X1, 700, 112, { t, a: K(3.28), b: b2, cor: LIMA, lado: 'right', passo: 0, ls: -.045 }); escreve('milhão de hectares', X1, 778, 37, { t, a: K(3.45), b: b2, cor: LIMA, ls: -.025, lado: 'right' })
    escreve('Como vigiar', X0, 690, 96, { t, a: b + .05, b: b2 }); escreve('tudo isso?', X0, 784, 96, { t, a: b + .22, b: b2 })
  },
  alertas(t, q, m) {
    const a = K(10.96), z = K(14.35), X = km => a + (km + 330) / 640 * (z - a), xb = mix(-330, 310, (t - a) / (z - a)) // a faixa do satélite varre o mapa de oeste para leste, e cada alerta acende quando ela passa
    if (t > a - .4 && t < z + .5) { const f = lim((t - a + .4) / .4) * lim((z + .5 - t) / .5), l = [[xb - 46, 175], [xb, 175], [xb, -165], [xb - 46, -165]].map(v => naTela(...v)), d = g.createLinearGradient(...l[0], ...l[1]); d.addColorStop(0, 'rgba(201,226,101,0)'); d.addColorStop(1, 'rgba(201,226,101,.34)'); g.globalAlpha = f; g.fillStyle = d; g.beginPath(); l.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v)); g.fill(); g.beginPath(); g.moveTo(...l[1]); g.lineTo(...l[2]); brilho(LIMA, 2, f) }
    const some = 1 - p(t, q.f - .5, q.f); N.pontosAlerta.forEach(([x, y, i], j) => { const n = X(x) + ruido(j) * .12, v = mola(lim((t - n) / .5)); if (t > n) ponto(...naTela(x, y, m.alt[i] / m.c.k), 5.5 * v, LARANJA, some, (t - n) / .7) })
    const n = nove(0); N.pontosAlerta.forEach(v => n[v[2]]++); ucs.forEach((u, i) => { if (!n[i]) return; const s = K(14.56) + i * .1, v = mola(lim((t - s) / .6)); if (t < s) return; const [x, y] = naTela(u.c[0], u.c[1], m.alt[i] / m.c.k), yy = y - 46 - (i === 2 ? 14 : 0), w = largura(n[i] + '', 32, { ls: -.02 }) + 26; caixa(x - w / 2, yy - 31 * v, w, 42 * v, 11, '#06120c', .88 * some); escreve(n[i] + '', x, yy + 1, 32, { t, a: s, b: q.f - .1, lado: 'center', cor: '#ffb08c', ls: -.02 }) })
    const b = K(18.05); escreve('O satélite aponta,', X0, 668, 74, { t, a: a, b }); escreve('o sistema localiza', X0, 752, 74, { t, a: K(14.5), b, cor: LIMA })
    const c = K(18.14), w = largura('85', 190, { ls: -.05 }), v = lim((t - c) / (K(20.96) - c)); escreve(num(85 * io(v)), X0, 730, 190, { t, a: c, b: q.f - .1, cor: LARANJA, ls: -.05, passo: 0 }); escreve('alertas de desmatamento', X0 + w + 34, 668, 54, { t, a: c + .25, b: q.f - .1 }); escreve('em 12 meses, somando 868 hectares', X0 + w + 34, 726, 44, { t, a: c + .5, b: q.f - .1, peso: 500, ls: -.025 })
  },
  prodes(t, q) {
    const b = q.f - .1; escreve('Desmatamento nas nove unidades', X0, 236, 58, { t, a: q.c, b }); escreve('hectares por ano, medidos pelo INPE', X0, 288, 38, { t, a: q.c + .2, b, peso: 500, cor: CINZA, ls: -.02 })
    const h = K(26.6), e = anos(N.prodes, t, q.c + .25, b, X0 - 9, 735, LARG + 18, 360, LARANJA, { 2025: K(22.4), 2022: K(28.0), sobe: { 2025: h } }), y = e.y(4167 / 2), x = X0 - 9 + e.l * 5 - 9, v = p(t, h, h + .8) * (1 - p(t, b - .36, b))
    if (v > 0) { g.setLineDash([12, 9]); g.strokeStyle = CLARO; g.lineWidth = 3; g.globalAlpha = .9 * v; g.beginPath(); g.moveTo(x, y); g.lineTo(mix(x, X1 + 9, v), y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; escreve('metade', x + 14, y - 50, 32, { t, a: h + .2, b, ls: -.02 }); escreve('de 2022', x + 14, y - 16, 32, { t, a: h + .3, b, ls: -.02 }) }
  },
  focos(t, q, m) {
    const b = q.f - .1, some = 1 - p(t, b - .4, b + .1); N.pontosFoco.forEach(([x, y, i], j) => { const n = K(30.25) + ruido(j) * 2.4; if (t < n) return; const v = lim((t - n) / .3), z = .72 + .28 * Math.sin(t * 5 + ruido(j + 9) * TAU); ponto(...naTela(x, y, m.alt[i] / m.c.k), 3.2 * mix(2.2, 1, v), AMBAR, some * v * z, j % 5 ? 0 : (t - n) / .7) })
    const c = K(32.9), w = largura('763', 132, { ls: -.05 }); escreve(num(763 * io(lim((t - c) / (K(36.2) - c)))), X0, 566, 132, { t, a: c, b, cor: AMBAR, ls: -.05, passo: 0 }); escreve('focos na temporada de 2025', X0 + w + 26, 518, 46, { t, a: c + .25, b }); escreve('o menor número em oito anos', X0 + w + 26, 566, 38, { t, a: K(37.5), b, peso: 500, ls: -.02 })
    anos(N.focos, t, c - .2, b, X0 - 9, 760, LARG + 18, 104, AMBAR, { 2025: K(35.2) })
  },
  car(t, q, m, curta) {
    const b = q.f - .1, h = 70, f = (x, y) => naTela(x, y, m.alt[6] / m.c.k), a = curta ? q.c + .2 : K(42.3), z = curta ? K(151.6) : K(46.4), some = 1 - p(t, b - .3, b + .1); PV[6].forEach(([l, j]) => { const v = p(t, a + ruido(j) * (z - a - .4), a + ruido(j) * (z - a - .4) + .5); if (v <= 0) return; caminho(l, f); g.strokeStyle = CLARO; g.lineWidth = mix(4, 1.5, v); g.globalAlpha = mix(1, .52, v) * lim(v * 3) * some * lim(m.alt[6] / h); g.stroke() }); g.globalAlpha = 1
    if (!curta) { escreve('O satélite', X0, 340, 92, { t, a: K(40.16), b: K(43.7) }); escreve('mostra onde', X0, 432, 92, { t, a: K(40.9), b: K(43.7), cor: LIMA }) }
    const [c1, c2, c3, c4] = curta ? [K(150.7), K(151.3), K(153.5), K(155.75)] : [K(43.9), K(44.7), K(46.7), K(48.95)]; escreve('CAR', X0, 340, 170, { t, a: c1 - .1, b, cor: LIMA, ls: -.05 }); escreve('Cadastro', X0, 424, 64, { t, a: c2, b }); escreve('Ambiental Rural', X0, 490, 64, { t, a: c2 + .5, b }); escreve('Quem preenche é o declarante.', X0, 676, 46, { t, a: c3, b, peso: 500, ls: -.025 }); escreve('Não é título de terra.', X0, 742, 58, { t, a: c4, b, cor: LIMA })
  },
  cruza(t, q, m) { CENAS.car(t, q, m, true) },
  onde(t, q, m) { // o contorno de cada unidade sai do mapa e vai para o seu grupo
    const b = q.f - .1, some = 1 - p(t, b - .36, b), M = 720, v1 = K(54.2), v2 = K(63.7), f = (i, a, x, y, l, h, cor, s) => { const m1 = p(t, a, a + 1), S = SIL[i], e = Math.min(l / S.l, h / S.a), q2 = ucs[i].q, pt = []; for (let k = 0; k < q2.length; k += 2) { const [mx, my] = naTela(q2[k], q2[k + 1], 0); pt.push(mix(mx, x + l / 2 + (q2[k] - S.x) * e, m1), mix(my, y + h / 2 - (q2[k + 1] - S.y) * e, m1)) } caminho(pt, reto); const c = cor2(CLARO, cor, s); g.fillStyle = c; g.globalAlpha = mix(.1, .22, s) * some; g.fill(); brilho(c, 2.4, some * mix(.75, 1, s) * p(t, q.c - .4, q.c)) }
    const s1 = p(t, v1, v1 + .5), s2 = p(t, v2, v2 + .5); escreve('CAR permitido', X0, 236, 62, { t, a: v1 - .1, b, cor: LIMA })
    ADMITE.forEach((i, k) => { const a = K(51.4) + k * .35; f(i, a, X0, 288 + k * 148, 130, 104, LIMA, s1); const [n, o] = [['ARIE', 'Japiim-Pentecoste'], ['APA Igarapé', 'São Francisco'], ['APA Lago', 'do Amapá']][k]; escreve(n, X0 + 152, 334 + k * 148, 36, { t, a: a + .7, b, ls: -.03 }); escreve(o, X0 + 152, 374 + k * 148, 36, { t, a: a + .8, b, ls: -.03 }) })
    escreve('783 cadastros válidos', X0, 772, 42, { t, a: K(55.9), b, cor: LIMA, ls: -.025 }); g.fillStyle = CLARO; g.globalAlpha = .28 * some; g.fillRect(M - 36, 196, 2, 590 * p(t, q.c + .3, q.c + 1.3)); g.globalAlpha = 1
    escreve('Terra pública', M, 236, 62, { t, a: v2 - .1, b, cor: LARANJA }); PUBLICAS.forEach((i, k) => { const x = M + (k % 2) * 298, y = 282 + (k >> 1) * 148, a = K(60.35) - .1 + k * .3; f(i, q.c - .25 + k * .1, x, y, 100, 92, LARANJA, s2); escreve(['Rio', 'Floresta', 'Rio', 'Floresta', 'Parque', 'Floresta'][k], x + 116, y + 42, 36, { t, a, b, ls: -.025 }); escreve(['Liberdade', 'do Mogno', 'Gregório', 'do Afluente', 'Chandless', 'do Antimary'][k], x + 116, y + 82, 36, { t, a: a + .1, b, ls: -.025 }) }); escreve('Imóvel particular não cabe', M, 772, 42, { t, a: K(65.4), b, cor: LARANJA, ls: -.025 })
  },
  cancelados(t, q, m) {
    const i = 4, b = q.f - .1, some = (1 - p(t, b - .3, b + .1)) * lim(m.alt[i] / 70), f = (x, y) => naTela(x, y, m.alt[i] / m.c.k), a = K(68.7), z = K(72.2); g.save(); caminho(ucs[i].q, f); g.clip()
    PV['c4'].forEach(([l, j]) => { const v = p(t, a + ruido(j) * 1.5, a + ruido(j) * 1.5 + .5), s = p(t, z + ruido(j + 5) * 1.1, z + ruido(j + 5) * 1.1 + .4); if (v <= 0) return; caminho(l, f); g.fillStyle = s ? LARANJA : CLARO; g.globalAlpha = mix(.1, .3, s) * v * some; g.fill(); g.strokeStyle = cor2(CLARO, '#ffd0ba', s); g.lineWidth = mix(4, 1.6, v); g.globalAlpha = .9 * lim(v * 3) * some; if (s > .5) g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]) }); g.restore(); g.globalAlpha = 1
    escreve('Mesmo assim,', X0, 330, 84, { t, a: q.c + .3, b: K(70.2) }); escreve('chegaram', X0, 418, 84, { t, a: K(69.2), b: K(70.2), cor: LARANJA }); const c = K(70.3); escreve('Mais de', X0, 262, 54, { t, a: c, b }); escreve(num(1300 * io(lim((t - c) / 1.5))), X0, 412, 172, { t, a: c + .1, b, cor: LARANJA, ls: -.05, passo: 0 }); escreve('já cancelados', X0, 476, 54, { t, a: K(71.9), b })
    const d = K(75.5); escreve(num(97 * io(lim((t - d) / 1.5))) + '%', X0, 740, 122, { t, a: d, b, ls: -.05, passo: 0 }); escreve('da Floresta do Afluente estava', X0 + 268, 690, 41, { t, a: K(73.7), b, peso: 500, ls: -.025 }); escreve('em cadastros hoje cancelados', X0 + 268, 740, 41, { t, a: K(75.2), b, peso: 500, ls: -.025 })
  },
  validos(t, q, m) {
    const b = q.f - .1, a = K(78.3), some = 1 - p(t, b - .36, b), P = PUBLICAS.flatMap(i => CAR[i].p.map(v => [...v, i])), ini = j => a + j / 76 * 1.7; let n = 0; P.forEach(([x, y, i], o) => { const j = ordem.v[o], s = ini(j); if (t < s) return; n++; ponto(...naTela(x, y, m.alt[i] / m.c.k), 6 * mola(lim((t - s) / .5)), LARANJA, some, (t - s) / .7) })
    const w = largura('76', 190, { ls: -.05 }); escreve(n + '', X0, 640, 190, { t, a, b, cor: LARANJA, ls: -.05, passo: 0 }); escreve('imóveis particulares seguem válidos,', X0 + w + 30, 582, 47, { t, a: K(79.2), b }); escreve('com a maior parte em área pública', X0 + w + 30, 638, 47, { t, a: K(82), b })
    const l = (LARG - 24) / 2; [['76 de 76', 'inscritos após a criação', 1, 85], ['75 de 76', 'inscritos de 2025 para cá', 75 / 76, 88.4]].forEach(([n, r, v, s], k) => { const x = X0 + k * (l + 24), c = K(s); escreve(n, x, 720, 44, { t, a: c, b, ls: -.03 }); escreve(r, x + l, 720, 34, { t, a: c + .2, b, peso: 500, lado: 'right', ls: -.02 }); const e = p(t, c, c + .4) * some; caixa(x, 738, l, 22, 6, CLARO, .2 * e); caixa(x, 738, l * v * p(t, c + .2, c + 1.6), 22, 6, LARANJA, some) })
  },
  todoDia(t, q) {
    const b = q.f - .1, some = 1 - p(t, b - .36, b), a0 = q.c + .1, L = 545, B0 = [0, 30, 150, 0, 330, 10, 350, 150, 180, 180, 30, 150], B1 = [0, 30, 150, 0, 330, 10, 350, 230, 190, 280, 30, 260]; escreve('Todo dia, uma comparação', X0, 240, 66, { t, a: q.c, b })
    const novo = K(97.8), mudou = K(98.8), canc = K(100.05), forma = (q2, cor, al, tr) => { caminho(q2, reto); g.fillStyle = cor; g.globalAlpha = .16 * al; g.fill(); g.globalAlpha = 1; if (tr) g.setLineDash([10, 8]); brilho(cor, 2.6, al); g.setLineDash([]) }
    ;[['Ontem', 0, a0 + .2], ['Hoje', 1, K(94.7)]].forEach(([n, h, s]) => { const v = sai(lim((t - s) / .8)); if (t < s) return; const x = X0 + h * 575 * v, al = some * lim((t - s) / .3); caixa(x, 292, L, 420, 18, FUNDO, .92 * al); if (h && v > .98) { g.globalAlpha = some * p(t, s + .7, s + 1); g.strokeStyle = LIMA; g.lineWidth = 2; g.beginPath(); g.roundRect(x, 292, L, 420, 18); g.stroke(); g.globalAlpha = 1 } escreve(n, x + 30, 346, 40, { t, a: s + .1, b, cor: CINZA, ls: -.02 })
      const m1 = h ? p(t, mudou, mudou + .7) : 0, c1 = h ? p(t, canc, canc + .5) : 0, e = k => al * (h ? 1 : p(t, s + .3 + k * .15, s + .7 + k * .15)); forma(desl(IMOVEL, x + 44, 378, .5), CLARO, e(0)); forma(desl(B0.map((v2, k) => mix(v2, B1[k], m1)), x + 54, 584, .4), cor2(CLARO, AMBAR, m1), e(1)); forma(desl([0, 0, 260, 20, 300, 180, 200, 300, 40, 280], x + 296, 376, .58), cor2(CLARO, LARANJA, c1), e(2), c1 > .5)
      if (h) { const n1 = mola(lim((t - novo) / .6)); if (t > novo) { const cx = x + 400, cy = 625, D = desl([20, 20, 240, 0, 280, 200, 120, 260, 0, 180], x + 330, 560, .5).map((v2, k) => mix(k % 2 ? cy : cx, v2, n1)); forma(D, LIMA, al * lim(n1 * 2)) } escreve('novo', x + 362, 632, 34, { t, a: novo + .15, b, cor: LIMA, ls: -.02 }); escreve('mudou', x + 74, 650, 32, { t, a: mudou + .3, b, cor: AMBAR, ls: -.02 }); escreve('cancelado', x + 318, 474, 28, { t, a: canc + .2, b, cor: '#ffb08c', ls: -.02 }) } }); escreve('Exemplo ilustrativo', X1, 756, 27, { t, a: a0 + .6, b, peso: 500, lado: 'right', cor: '#a9b8ad', ls: -.01 })
  },
  perguntas(t, q) {
    const b = q.f - .1, some = 1 - p(t, b - .36, b), Q = [['Quanto está dentro?', 103.83, 'dentro'], ['Em qual zona?', 105.75, 'zona'], ['Desmate após 2008?', 106.8, 'prodes'], ['Tinha autorização?', 109.44], ['Teve foco de calor?', 110.8, 'focos'], ['Está embargado?', 112.45, 'embargo'], ['Sobrepõe o vizinho?', 113.6, 'sobrepoe']]; escreve('O exame de cada imóvel', X0, 236, 62, { t, a: q.c, b })
    Q.forEach(([n, s, c], k) => { const a = K(s) - .1, e = p(t, q.c + .5 + k * .08, q.c + 1 + k * .08) * some, v = p(t, a, a + .3), y = 288 + k * 70; caixa(X0, y, 500, 58, 14, FUNDO, .95 * e); if (v > 0) { g.globalAlpha = v * some; g.strokeStyle = LIMA; g.lineWidth = 2.5; g.beginPath(); g.roundRect(X0, y, 500, 58, 14); g.stroke(); g.globalAlpha = 1 } caixa(X0 + 20, y + 18, 22, 22, 6, cor2('#4b5f52', LIMA, v), e); escreve(n, X0 + 62, y + 41, 38, { t, a: q.c + .55 + k * .08, b, ls: -.025, cor: cor2('#a9b8ad', CLARO, v) }) })
    const e0 = p(t, q.c + .5, q.c + 1.3) * (1 - p(t, K(103.6), K(103.9))) * some; if (e0 > 0) { caminho(desl(IMOVEL, 850, 312, .95), reto); g.fillStyle = LIMA; g.globalAlpha = .14 * e0; g.fill(); brilho(LIMA, 3.4, e0) } const c = Q.filter(v => v[2]); c.forEach(([, s, n], k) => { const a = K(s) - .05, z = k + 1 < c.length ? K(c[k + 1][1]) - .05 : b; if (t > a && t < z + .4) cartao(n, 730, 290, 580, 440, t, a, z, some) }); escreve('Tela do sistema, com dados inventados', X1, 782, 27, { t, a: K(103.9), b, peso: 500, lado: 'right', cor: '#a9b8ad', ls: -.01 })
  },
  repete(t, q) {
    const b = q.f - .1, some = 1 - p(t, b - .36, b), x = 800, y = 236, e = 1.36, a = K(117.6), c = K(119.3), d = p(t, c, c + 1.3), A = desl(IMOVEL, x, y, e), B = desl(IMOVEL, x + 9 + (1 - d) * 170, y + 7 + (1 - d) * 46, e, 9)
    const v = p(t, a, a + .9) * some; if (t > c) { caminho(B, reto); g.fillStyle = LIMA; g.globalAlpha = .16 * lim(d * 3) * some; g.fill(); g.globalAlpha = 1; brilho(LIMA, 4, lim(d * 3) * some) } if (v > 0) { caminho(A, reto); g.fillStyle = LARANJA; g.globalAlpha = .1 * v * (1 - d); g.fill(); g.setLineDash([18, 13]); g.lineDashOffset = -t * 14; g.lineWidth = 5; g.strokeStyle = LARANJA; g.globalAlpha = v; g.stroke(); g.setLineDash([]); g.globalAlpha = 1 }
    escreve('O que passa', X0, 280, 66, { t, a: q.c + .3, b: K(119.2) }); escreve('despercebido', X0, 352, 66, { t, a: K(116.2), b: K(119.2), cor: LARANJA }); escreve('Mesmo terreno,', X0, 280, 66, { t, a: K(119.3), b }); escreve('outro número?', X0, 352, 66, { t, a: K(120.6), b })
    const s = K(121.95), n = Math.round(29 * io(lim((t - s) / 2.1))); escreve(n + '', X0, 600, 200, { t, a: s, b, cor: LARANJA, ls: -.05, passo: 0 }); escreve('dos 76 quase repetem', X0, 666, 44, { t, a: K(122.9), b, peso: 500, ls: -.025 }); escreve('o desenho de um cancelado', X0, 718, 44, { t, a: K(124.4), b, peso: 500, ls: -.025 }); for (let k = 0; k < 76; k++) caixa(X0 + k * 7.1, 746, 4.6, 34, 2, k < n ? LARANJA : CLARO, (k < n ? 1 : .26) * p(t, s + k * .006, s + .3 + k * .006) * some)
    ;[['cancelado', LARANJA, 442, a + .4], ['válido hoje', LIMA, 500, c + .5]].forEach(([n2, cor, yy, s2]) => { caixa(870, yy - 22, 22, 22, 5, cor, p(t, s2, s2 + .3) * some); escreve(n2, 906, yy, 38, { t, a: s2, b, ls: -.02 }) }); escreve('Exemplo ilustrativo', X1, 780, 27, { t, a: a + .5, b, peso: 500, lado: 'right', cor: '#a9b8ad', ls: -.01 })
  },
  providencia(t, q) { // a linha verde passa pelas quatro etapas; embaixo, a tela de cada uma
    const b = q.f - .1, some = 1 - p(t, b - .36, b), E = [['Prioridade', 127.1, 'prioridade'], ['Aviso', 130.95, 'aviso'], ['Pedido ao IMAC', 133.4, 'pedido'], ['Conferência', 135.8, 'conferencia']], xs = [0, 290, 500, 850].map(v => X0 + v + 14), T0 = E.map(e => K(e[1]) - (e[1] < 128 ? .2 : .15)); escreve('Do alerta à providência', X0, 236, 62, { t, a: q.c, b })
    let px = xs[0]; for (let k = 1; k < 4; k++) px = mix(px, xs[k], p(t, T0[k] - .35, T0[k] + .1)); g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = CLARO; g.globalAlpha = .2 * some * p(t, q.c, q.c + .5); g.beginPath(); g.moveTo(xs[0], 296); g.lineTo(xs[3], 296); g.stroke(); g.beginPath(); g.moveTo(xs[0], 296); g.lineTo(px, 296); brilho(LIMA, 5, some * p(t, q.c, q.c + .4))
    E.forEach(([n, , c], k) => { const v = mola(lim((t - T0[k]) / .5)), l = p(t, T0[k], T0[k] + .3); g.fillStyle = CHAO; g.globalAlpha = some; g.beginPath(); g.arc(xs[k], 296, 19, 0, TAU); g.fill(); g.globalAlpha = some * mix(.35, 1, l); g.fillStyle = cor2(CLARO, LIMA, l); g.beginPath(); g.arc(xs[k], 296, mix(8, 13, v), 0, TAU); g.fill(); g.globalAlpha = 1; escreve(n, xs[k] - 14, 358, 40, { t, a: q.c + .3 + k * .1, b, cor: cor2('#8fa395', CLARO, l), ls: -.03 }); const z = k < 3 ? T0[k + 1] : b; if (t > T0[k] && t < z + .4) cartao(c, X0, 392, LARG, 372, t, T0[k], z, some) }); escreve('Telas do sistema, com dados inventados', X1, 800, 27, { t, a: q.c + .8, b, peso: 500, lado: 'right', cor: '#a9b8ad', ls: -.01 })
  },
  fecho(t, q, m) {
    const b = q.f - (T.marca ? .1 : -9); N.pontosAlerta.forEach(([x, y, i], j) => { const n = K(140.4) + ruido(j) * .8; if (t > n) ponto(...naTela(x, y, m.alt[i] / m.c.k), 4.6, LARANJA, 1, (t - n) / .7) })
    escreve('Satélite e cadastro', W / 2, 252, 84, { t, a: K(140.3), b, lado: 'center' }); escreve('no mesmo mapa', W / 2, 340, 84, { t, a: K(141.5), b, lado: 'center', cor: LIMA })
    escreve(T.marca ? 'Fontes: INPE (DETER e PRODES), NASA/FIRMS e SICAR, consultados em 27/12/2026.' : 'Fontes: SICAR e INPE/DETER, consultados em 27/12/2026.', W / 2, 772, 28, { t, a: K(143.1), b, lado: 'center', peso: 500, ls: -.01, passo: .03, cor: CINZA }); escreve('Imagem: Copernicus Sentinel-2.', W / 2, 806, 28, { t, a: K(143.6), b, lado: 'center', peso: 500, ls: -.01, passo: .03, cor: CINZA })
  },
}
/* ---------- telas do sistema ---------- */
// pedaços de cada foto, em pontos da tela original: [foto, x, y, largura, altura]; vários pedaços são empilhados
const TELAS = { dentro: [['dentro', 0, 0, 0, 92]], zona: [['zona', 0, 0, 0, 80]], prodes: [['prodes', 0, 0, 191, 105]], focos: [['focos', 0, 0, 191, 105]], sobrepoe: [['sobrepoe', 0, 0, 191, 124]], embargo: [['prioridade', 134, 180, 160, 75]], prioridade: [['prioridade', 2, 2, 296, 180]], aviso: [['aviso', 8, 72, 444, 170]], pedido: [['pedido', 1, 0, 459, 142], ['pedido', 1, 868, 459, 132]], conferencia: [['conferencia', 1, 0, 459, 142], ['conferencia', 1, 424, 459, 100]] }
function cartao(n, X, Y, L, A, t, a, z, al) { // entra de baixo, sai para cima encolhendo
  const P = TELAS[n].map(([f, x, y, w, h]) => [f, x, y, w || im[f].width / 4, h]), w = P[0][3], h = P.reduce((s, q) => s + q[4], 0), e = Math.min(L / w, A / h), v = sai(lim((t - a) / .65)), s = p(t, z - .05, z + .35), k = e * mix(1, .94, s), cw = w * k, ch = h * k, x = X + (L - cw) / 2, y = Y + (A - ch) / 2 + (1 - v) * 70 - s * 34, op = al * lim(v * 1.6) * (1 - s); if (op <= 0) return
  g.save(); g.globalAlpha = op; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#141c17'; g.beginPath(); g.roundRect(x, y, cw, ch, 18); g.fill(); g.shadowColor = 'transparent'; g.clip(); g.imageSmoothingQuality = 'high'; let yy = y; for (const [f, sx, sy, sw, sh] of P) { g.drawImage(im[f], sx * 4, sy * 4, sw * 4, sh * 4, x, yy, cw, sh * k + .5); yy += sh * k } g.restore()
  g.globalAlpha = op * .75; g.strokeStyle = LIMA; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, cw, ch, 18); g.stroke(); g.globalAlpha = 1
}
/* ---------- por cima de tudo ---------- */
function legenda(t) {
  const q = T.leg.find(q => t >= q[0] && t < q[1]); if (!q) return; let tam = 42; g.save(); g.letterSpacing = '-0.4px'; fonte(tam); let w = g.measureText(q[2]).width; if (w > LARG - 52) { tam *= (LARG - 52) / w; fonte(tam); w = g.measureText(q[2]).width }
  const al = Math.min(1, (t - q[0]) / .12, (q[1] - t) / .12); caixa(W / 2 - w / 2 - 26, 822, w + 52, 66, 18, '#06120c', al * .88); g.globalAlpha = al; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q[2], W / 2, 857); g.restore(); g.globalAlpha = 1
}
function logos(t) {
  const a = im.acreLogo, s = im.semaLogo, la = 184 * a.width / a.height, ls = 112 * s.width / s.height; let x = W / 2 - (la + 84 + ls) / 2
  for (const [i, h, l, d] of [[a, 184, la, 0], [s, 112, ls, .16]]) { const v = sai(lim((t - T.marca - .35 - d) / 1)); g.save(); g.globalAlpha = v; g.shadowColor = 'rgba(5,15,10,.8)'; g.shadowBlur = 26; g.drawImage(i, x, 330 - h / 2 + (1 - v) * 40, l, h); g.restore(); x += l + 84 }
}
const escuro = v => { if (v > 0) { g.globalAlpha = v; g.fillStyle = CHAO; g.fillRect(0, 0, W, H); g.globalAlpha = 1 } }
function quadro(t) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; const m = mundo(t), marca = T.marca && t >= T.marca; posiciona(m.c); g.drawImage(relevo(m.c, ucs, m.alt.map(h => ({ h, luz: lim(h / 14), brilho: 0 })), m.claro), 0, 0)
  ucs.forEach((u, i) => { if (m.alt[i] > .5) { caminho(u.q, (x, y) => naTela(x, y, m.alt[i] / m.c.k)); brilho(LIMA, m.c.k < 4 ? 2 : 3.2, lim(m.alt[i] / 14)) } }); escuro(m.veu)
  if (m.i >= 0) for (const k of [m.i - 1, m.i]) { if (k < 0) continue; const o = MUNDO[T.cenas[k].n], f = k === m.i ? (m.i ? io(m.s) : 1) : 1 - io(m.s); if (o.lado) degrade(X0, 0, o.lado[0], 0, o.lado[1] * f); if (o.baixo) degrade(0, 810, 0, o.baixo[0], o.baixo[1] * f) } degrade(0, 0, 0, 230, .5)
  if (marca) { degrade(0, 330, 0, 620, .9); logos(t); escuro(1 - p(t, T.marca, T.marca + .8)) } else for (const q of T.cenas) if (t > q.c - .6 && t < q.f + .1 || q === T.cenas.at(-1) && t >= q.f) CENAS[q.n](t, q, m)
  legenda(t); if (T.marca && !marca) escuro(p(t, T.marca - .45, T.marca)); escuro(p(t, T.dur - .7, T.dur, x => x))
}
async function comeca() {
  [geo, ucs, CAR, N, T] = await Promise.all(['d/voo.json', 'd/ucs.json', 'd/car.json', 'd/numeros.json', window.TEMPO].map(u => fetch(u).then(r => r.json())))
  await Promise.all([document.fonts.load('600 40px "DM Sans"'), document.fonts.load('500 40px "DM Sans"'), carrega({ acre: 'a/acre.webp', acreLogo: 'a/logo-acre-claro.png', semaLogo: 'a/logo-sema-claro.png', ...Object.fromEntries(ucs.map((_, i) => ['uc' + i, `a/uc${i}.webp`])), ...Object.fromEntries([...new Set(Object.values(TELAS).flat().map(q => q[0]))].map(n => [n, `t/${n}.png`])) })])
  ucs.forEach(u => { u.k0 = 800 / u.m }); SIL = ucs.map(u => { let b = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < u.q.length; k += 2) b = [Math.min(b[0], u.q[k]), Math.min(b[1], u.q[k + 1]), Math.max(b[2], u.q[k]), Math.max(b[3], u.q[k + 1])]; return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, l: b[2] - b[0], a: b[3] - b[1] } })
  PV = { 6: [...CAR[6].c, ...CAR[6].v, ...CAR[6].o].map((q, j) => [q, j]), c4: CAR[4].c.map((q, j) => [q, j]) }; const n = PUBLICAS.reduce((s, i) => s + CAR[i].p.length, 0); ordem.v = Array.from({ length: n }, (_, j) => j).sort((a, b) => ruido(a) - ruido(b)).reduce((o, v, k) => { o[v] = k; return o }, [])
  montaRelevo(geo, ucs); window.__timelines = { main: { duration: () => T.dur, seek: quadro } }; quadro(0); window.PRONTO = true
}
comeca().catch(e => { console.error(e.stack || e); window.ERRO = String(e.stack || e) })
