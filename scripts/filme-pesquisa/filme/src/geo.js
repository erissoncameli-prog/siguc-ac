// Fundo em 2D: satélite (três níveis no mesmo sistema de km), fotos que se abrem como clareira na copa, capas dos estudos.
import { W, H, EM_PE, LIMA, CHAO, CLARO, lim, mix, io, sai, entra, mola, p, im, tela, ruido } from './nucleo.js'
const cv = document.getElementById('fundo'), g = cv.getContext('2d', { alpha: false }), folha = tela(), fg = folha.getContext('2d')
export let geo, rio, capas = [], estudos = []
let acreEscuro, buraco
const CH = 'Parque Estadual Chandless', curto = n => n.replace(/^(Floresta Estadual d[oae]|Parque Estadual|ARIE)\s+/, '')
export const ORDEM = [CH, 'ARIE Japiim-Pentecoste', 'Floresta Estadual do Rio Liberdade', 'Floresta Estadual do Mogno', 'Floresta Estadual do Rio Gregório', 'Floresta Estadual do Afluente', 'Floresta Estadual do Antimary', 'APA Igarapé São Francisco', 'APA Lago do Amapá']
const ETQ = { [CH]: [104, -16, 1], 'Floresta Estadual do Antimary': [58, -72, 1], 'APA Igarapé São Francisco': [-54, 112, -1], 'APA Lago do Amapá': [72, 80, 1], 'Floresta Estadual do Rio Gregório': [80, 52, 1], 'Floresta Estadual do Mogno': [36, -80, 1], 'Floresta Estadual do Rio Liberdade': [-46, 110, -1], 'ARIE Japiim-Pentecoste': [-62, -80, -1], 'Floresta Estadual do Afluente': [84, -62, 1] }

export async function preparaGeo() {
  [geo, rio] = await Promise.all([fetch('d/voo.json').then(r => r.json()), fetch('d/rio.json').then(r => r.json())])
  acreEscuro = tela(im.acre.width, im.acre.height); const x = acreEscuro.getContext('2d'); x.filter = 'grayscale(.75) brightness(.46)'; x.drawImage(im.acre, 0, 0)
  const n = 512; buraco = tela(n, n); const b = buraco.getContext('2d'), d = b.createImageData(n, n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i / n * 2 - 1, c = j / n * 2 - 1, th = Math.atan2(c, a), r = Math.hypot(a, c) / (.86 + .05 * Math.sin(th * 5 + 1) + .035 * Math.sin(th * 9 + 2.4) + .022 * Math.sin(th * 17) + .014 * Math.sin(th * 31 + 1)); d.data[(j * n + i) * 4 + 3] = 255 * (1 - io(lim((r - .74) / .26))) }
  b.putImageData(d, 0, 0)
}
// capas dos 195 estudos, com o mesmo desenho da plataforma (js/pesquisa-capas.js)
export async function preparaCapas() {
  const pub = await fetch('d/estudos.json').then(r => r.json()); estudos = pub.sort((a, b) => a.ano - b.ano)
  const forma = Object.fromEntries(Object.entries(geo.ucs).map(([n, [, , q]]) => { let d = ''; for (let i = 0; i < q.length; i += 2) d += (i ? 'L' : 'M') + q[i] + ' ' + -q[i + 1]; return [n, d + 'Z'] }))
  capas = await Promise.all(estudos.map(async x => {
    const k = window.pcpAssunto(x), c = window.PCP[k], arte = k ? window.PCP_ARTE[k](window.pcpSorte(x.id), c) : window.pcpUnidade(forma[x.onde], window.pcpSorte(x.id)), i = new Image()
    i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="310" viewBox="0 0 120 96" preserveAspectRatio="xMidYMid slice">${arte}</svg>`); try { await i.decode() } catch (_) { /* fica a cor */ }
    const q = tela(300, 400), z = q.getContext('2d'); z.beginPath(); z.roundRect(0, 0, 300, 400, 15); z.clip(); z.fillStyle = c[1]; z.fillRect(0, 0, 300, 295); z.drawImage(i, 0, -8, 300, 310); z.fillStyle = c[4]; z.fillRect(0, 295, 300, 105); z.fillStyle = '#fff'; z.font = '700 50px "DM Sans"'; z.fillText(x.ano, 20, 347); z.font = '600 22px "DM Sans"'; z.fillText(c[0] || curto(x.onde || ''), 20, 379, 262); return q
  }))
}
/* ---------- satélite ---------- */
export const cam = (km, x, y, px = W / 2, py = H / 2) => { const k = Math.max(W, H * 1.3) / km; return { k, x: px - k * x, y: py + k * y } }
export function voa(a, b, t) { const k = a.k * (b.k / a.k) ** t, r = Math.abs(a.k / b.k - 1) < .001 ? t : (k - a.k) / (b.k - a.k); return { k, x: mix(a.x, b.x, r), y: mix(a.y, b.y, r) } }
export const naTela = (c, x, y) => [c.k * x + c.x, -c.k * y + c.y]
function mapa(z, c, escuro = 0, luz = 1) {
  const m = W / c.k, poe = (i, n, al) => { if (al <= 0) return; const [cx, cy, l, a] = geo.nivel[n]; z.globalAlpha = al; z.drawImage(i, c.k * (cx - l / 2) + c.x, -c.k * (cy + a / 2) + c.y, l * c.k, a * c.k); z.globalAlpha = 1 }
  poe(im.acre, 'acre', 1); poe(im.parque, 'parque', 1 - io(lim((m - 230) / 190))); poe(im.rio, 'rio', 1 - io(lim((m - 36) / 34))); if (escuro > 0) poe(acreEscuro, 'acre', escuro)
  if (luz < 1) { z.fillStyle = CHAO; z.globalAlpha = 1 - luz; z.fillRect(0, 0, W, H); z.globalAlpha = 1 }
}
const traca = (z, c, q) => { z.beginPath(); for (let i = 0; i < q.length; i += 2) z[i ? 'lineTo' : 'moveTo'](c.k * q[i] + c.x, -c.k * q[i + 1] + c.y); z.closePath() }
// acende uma unidade: v de 0 a 1; o resto do Acre fica apagado
function unidade(z, c, n, v, rot = 0) {
  if (v <= 0) return; const [x, y, q] = geo.ucs[n], [cx, cy, l, a] = geo.nivel.acre, brilho = Math.max(0, 1 - v) ** 1.5, f = lim(v * 3)
  z.save(); traca(z, c, q); z.clip(); z.globalAlpha = f; z.filter = 'brightness(1.5)'; z.drawImage(im.acre, c.k * (cx - l / 2) + c.x, -c.k * (cy + a / 2) + c.y, l * c.k, a * c.k); z.filter = 'none'; z.fillStyle = LIMA; z.globalAlpha = f * (.2 + .8 * brilho); z.fillRect(0, 0, W, H); z.restore()
  traca(z, c, q); z.lineJoin = 'round'; z.strokeStyle = LIMA; for (const [w, al] of [[16, .1], [8, .2], [2.6, 1]]) { z.lineWidth = w * (1 + brilho); z.globalAlpha = f * al; z.stroke() } z.globalAlpha = 1
  if (rot > 0) { const [dx, dy, s] = ETQ[n], [px, py] = naTela(c, x, y), r = sai(lim(rot)), qx = px + dx * r, qy = py + dy * r; z.globalAlpha = lim(rot * 2); z.strokeStyle = z.fillStyle = CLARO; z.lineWidth = 1.8; z.beginPath(); z.moveTo(px, py); z.lineTo(qx, qy); z.stroke(); z.beginPath(); z.arc(px, py, 5, 0, 7); z.fill(); z.globalAlpha = lim(rot * 2 - .8); z.font = '600 27px "DM Sans"'; z.textAlign = s > 0 ? 'left' : 'right'; z.lineWidth = 8; z.strokeStyle = CHAO; z.lineJoin = 'round'; z.strokeText(curto(n), qx + 9 * s, qy + 9); z.fillText(curto(n), qx + 9 * s, qy + 9); z.textAlign = 'left'; z.globalAlpha = 1 }
}
/* ---------- fotos ---------- */
const pose = (i, f, z, px, py) => { const s = Math.max(W / i.width, H / i.height) * z; return { s, x: lim(px - f[0] * i.width * s, W - i.width * s, 0), y: lim(py - f[1] * i.height * s, H - i.height * s, 0) } }
const foto = (z, n, f, zoom, px, py, brilho = 1) => { const i = im[n], q = pose(i, f, zoom, px, py); z.drawImage(i, q.x, q.y, i.width * q.s, i.height * q.s); if (brilho < 1) { z.fillStyle = CHAO; z.globalAlpha = 1 - brilho; z.fillRect(0, 0, W, H); z.globalAlpha = 1 } }
const degrade = (z, x0, y0, x1, y1, a0, a1) => { const d = z.createLinearGradient(x0, y0, x1, y1); d.addColorStop(0, `rgba(5,15,10,${a0})`); d.addColorStop(1, `rgba(5,15,10,${a1})`); z.fillStyle = d; z.fillRect(0, 0, W, H) }
// a cena nova aparece por uma abertura irregular na anterior
function abre(v, cx, cy, pinta) {
  if (v <= 0) return; if (v >= 1) return pinta(g)
  const R = Math.hypot(W, H) * 1.6 * v ** 1.8 + 4; fg.globalCompositeOperation = 'source-over'; fg.globalAlpha = 1; fg.clearRect(0, 0, W, H); pinta(fg); if (v < .8) { fg.fillStyle = `rgba(5,15,10,${.5 * (1 - v / .8)})`; fg.fillRect(0, 0, W, H) }
  fg.globalCompositeOperation = 'destination-in'; fg.drawImage(buraco, cx - R, cy - R, 2 * R, 2 * R); fg.globalCompositeOperation = 'source-over'; g.drawImage(folha, 0, 0)
}
/* ---------- capas ---------- */
// as capas vêm de longe e passam ao lado; junta = quanto já foram puxadas para o centro
function tunel(u, cx, cy, junta = 0, alfa = 1) {
  const n = capas.length, FO = Math.max(W, H) * .5, fim = 7.5
  for (let i = n - 1; i >= 0; i--) {
    let z = i / n * fim + .35 - u; if (z < .1 || z > 3.6) continue
    const a = i * 2.39996 + junta * 2.2, r = (.95 + (i * .618 % 1) * .75) * (1 - junta), e = FO / z, w = .25 * e * (1 - junta) ** 1.4, h = w * 4 / 3, x = cx + Math.cos(a) * r * e * (EM_PE ? .8 : 1.25), y = cy + Math.sin(a) * r * e * (EM_PE ? 1.2 : .85)
    if (w < 1 || x + w < 0 || x - w > W || y + h < 0 || y - h > H) continue
    g.globalAlpha = alfa * lim((3.6 - z) / 1.6) * lim((z - .1) / .25); g.drawImage(capas[i], x - w / 2, y - h / 2, w, h)
  }
  g.globalAlpha = 1
}
// parede com os 195 estudos: 15 colunas por 13 linhas, um por capa
const COL = 15, LIN = 13
function parede(t, T) {
  const total = capas.length, cw = 58, ch = cw * 4 / 3, px = 66, py = 82.5, x0 = EM_PE ? (W - COL * px) / 2 + 4 : W - 90 - COL * px, y0 = EM_PE ? 168 : (H - LIN * py) / 2 + 2, afasta = p(t, T.h1, T.n195 + .9, x => sai(x)), z = mix(9.5, 1, afasta), fx = x0 + 7.5 * px, fy = y0 + 6.5 * py
  const busca = p(t, T.busca + .5, T.busca + 1.3) * (1 - p(t, T.n117 - .5, T.n117)), aberto = p(t, T.n117 - .1, T.n117 + 1), some = p(t, T.nova - .5, T.nova + .5)
  let posA = 0, posB = 0; const ord = capas.map((_, i) => i), nB = estudos.filter(e => e.acesso === 'aberto').length
  for (const i of ord) {
    const e = estudos[i], col = i % COL, lin = Math.floor(i / COL), eh = (e.assuntos || []).includes('plantas'), ab = e.acesso === 'aberto'
    const nasce = p(t, T.h1 - .3 + ruido(i) * 1.1, T.h1 + .6 + ruido(i) * 1.1, sai); if (nasce <= 0) { if (eh) posA++; if (ab) posB++; continue }
    let x = x0 + col * px, y = y0 + lin * py, esc = 1, al = nasce, ouro = 0
    if (eh) { const k = posA++, b = io(lim(busca * 1.5 - (k / 45) * .5)); if (b > 0) { const c2 = k % 9, l2 = Math.floor(k / 9), X = x0 + 24 + c2 * 106, Y = y0 + 195 + l2 * 142; x = mix(x, X, b); y = mix(y, Y, b); esc = mix(1, 1.62, b) } } else al *= 1 - busca * .97
    if (ab) { const k = posB++, b = io(lim(aberto * 1.6 - (k / nB) * .6)); if (b > 0) { const c2 = k % 13, l2 = Math.floor(k / 13); x = mix(x, x0 + 6 + c2 * 75.5, b); y = mix(y, y0 + 118 + l2 * 94, b); esc = mix(1, 1.12, b); ouro = b } } else al *= 1 - aberto * .985
    al *= 1 - some; if (al < .01) continue
    const X = W / 2 + (x + cw / 2 - fx) * z + (fx - W / 2) * afasta, Y = H / 2 + (y + ch / 2 - fy) * z + (fy - H / 2) * afasta, w = cw * esc * z * (1 - some * .25), h = ch * esc * z * (1 - some * .25); if (X + w < 0 || X - w > W || Y + h < 0 || Y - h > H) continue
    g.globalAlpha = al; g.drawImage(capas[i], X - w / 2, Y - h / 2 + (1 - nasce) * 60 - some * 120, w, h)
    if (ouro > 0) { g.strokeStyle = LIMA; g.lineWidth = 2.5; g.globalAlpha = al * ouro * .9; g.beginPath(); g.roundRect(X - w / 2 - 2, Y - h / 2 - 2 - some * 120, w + 4, h + 4, 5); g.stroke() }
  }
  g.globalAlpha = 1
}
// claridade verde ao fundo, que se move devagar: tira o chapado das cenas sem imagem
function aura(t, T) {
  const a = p(t, T.virada, T.virada + 1.5) * (1 - p(t, T.logo - .5, T.logo)); if (a <= 0) return
  for (const [x, y, r, c, f] of [[.72 + .1 * Math.sin(t * .11), .42 + .12 * Math.cos(t * .13), .62, '24,74,48', .62], [.16 + .08 * Math.cos(t * .09), .92, .5, '16,52,40', .5]]) { const d = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W); d.addColorStop(0, `rgba(${c},${f * a})`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(0, 0, W, H) }
}
/* ---------- pó de luz na mata ---------- */
function polen(t, al) { if (al <= 0) return; g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 46; i++) { const v = .02 + ruido(i) * .05, x = ((ruido(i + 50) + t * v * .35 + Math.sin(t * .5 + i) * .012) % 1) * W, y = ((ruido(i + 90) - t * v * .3 + 9) % 1) * H, r = 1.5 + ruido(i + 7) * 5, b = .25 + .75 * Math.abs(Math.sin(t * (.5 + ruido(i)) + i)); const d = g.createRadialGradient(x, y, 0, x, y, r * 4); d.addColorStop(0, `rgba(214,236,140,${.55 * b * al})`); d.addColorStop(1, 'rgba(214,236,140,0)'); g.fillStyle = d; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8) } g.globalCompositeOperation = 'source-over' }
/* ---------- câmeras do satélite ---------- */
export let camA, camRio, camAcre
export function cameras(T) {
  const [chx, chy] = geo.ucs[CH], [lx, ly] = geo.lago, tx = EM_PE ? .5 : .63
  camA = t => voa(cam(300, chx + 6, chy - 2, W * (EM_PE ? .5 : .68), H * (EM_PE ? .36 : .5)), cam(168, chx + 4, chy, W * (EM_PE ? .5 : .68), H * (EM_PE ? .36 : .5)), p(t, 0, T.a1 + 1, x => sai(x * .8) / sai(.8)))
  const r0 = cam(11, lx, ly, W * tx, H * (EM_PE ? .34 : .44)), r1 = cam(24, lx, ly, W * tx, H * (EM_PE ? .34 : .44)), k = EM_PE ? W / 800 : 1.846, final = EM_PE ? { k, x: W / 2 + 3, y: H * .33 } : { k, x: 1034, y: 495 }
  camAcre = final
  camRio = t => t < T.b0 - .5 ? voa(r0, r1, lim((t - T.a3 + .6) / (T.b0 - .5 - T.a3 + .6))) : voa(r1, final, io(lim((t - T.b0 + .5) / 2.5)))
}
/* ---------- o fundo inteiro no tempo t ---------- */
export function fundo(t, T) {
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = CHAO; g.fillRect(0, 0, W, H); aura(t, T)
  for (const [q, x, y, f] of [[T.virada, .5, .465, .85], [T.n195 - .1, EM_PE ? .5 : .74, EM_PE ? .37 : .5, .3]]) if (t >= q - .02 && t < q + .9) { const k = p(t, q, q + .9, sai), d = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, W * (.08 + .85 * k)); d.addColorStop(0, `rgba(226,245,150,${f * (1 - k) ** 1.4})`); d.addColorStop(.5, `rgba(150,200,90,${.4 * f * (1 - k)})`); d.addColorStop(1, 'rgba(40,90,50,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H) }
  if (t < T.a2 - .5) { // Chandless do alto, depois o sagui
    if (t < T.a1 + .7) { const c = camA(t); mapa(g, c, 0, p(t, .15, 1.7)); degrade(g, 0, H, 0, H * .3, .88, 0); if (!EM_PE) degrade(g, 0, 0, W * .6, 0, .6, 0) }
    const v = lim((t - (T.a1 - .42)) / .85); abre(v, W * (EM_PE ? .5 : .68), H * .47, z => sagui(z, t, T))
  } else if (t < T.b0 - .4) {
    if (t < T.a3 + .5) { if (t < T.a2 + .6) sagui(g, t, T); abre(lim((t - (T.a2 - .45)) / .85), W * .34, H * .33, z => mata(z, t, T)) }
    if (t > T.a3 - .5) abre(lim((t - (T.a3 - .45)) / .85), W * .6, H * .42, z => { z.fillStyle = CHAO; z.fillRect(0, 0, W, H); mapa(z, camRio(t)); degrade(z, 0, H, 0, H * .35, .9, 0) })
  } else if (t < T.b2 + 2.2) { // afasta até o Acre; só as nove unidades ficam acesas
    if (t < T.b1 + .9) {
      const c = camRio(t), fora = p(t, T.b1 - .55, T.b1 + .5, entra), esc = p(t, T.b0 + .7, T.b0 + 2), c2 = { k: c.k * (1 - fora * .45), x: W / 2 + (c.x - W / 2) * (1 - fora * .45), y: H * .48 + (c.y - H * .48) * (1 - fora * .45) }
      mapa(g, c2, esc, 1); degrade(g, 0, H, 0, H * .4, .85 * (1 - esc), 0); ORDEM.forEach((n, i) => { const a = i ? T.nove + (i - 1) * .3 : T.b0 + 1.7, v = lim((t - a) / 1.1); unidade(g, c2, n, v, lim((t - a - .15) / .5) * (1 - lim(fora * 7))) }); if (fora > 0) { g.fillStyle = CHAO; g.globalAlpha = fora; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
    }
    if (t > T.b1 - .3) { const u = mix(0, 5.4, lim((t - T.b1 + .3) / (T.b2 - T.b1 + .6))), j = p(t, T.b2 - .15, T.b2 + 1.15, entra); tunel(u, W / 2, H * .47, j, p(t, T.b1 - .3, T.b1 + .5) * (1 - j * .2)); const d = g.createRadialGradient(W / 2, H * .47, 0, W / 2, H * .47, W * .42); d.addColorStop(0, `rgba(5,15,10,${.93 * (1 - j)})`); d.addColorStop(.6, `rgba(5,15,10,${.7 * (1 - j)})`); d.addColorStop(1, 'rgba(5,15,10,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H) }
  } else if (t > T.f - .6 && t < T.g + .4) { // a mata, atrás do telefone
    const v = p(t, T.f - .5, T.f + .4), q = p(t, T.g - .5, T.g + .2), sem = p(t, T.semSinal, T.semSinal + .5) * (1 - p(t, T.volta, T.volta + .6)); g.globalAlpha = v * (1 - q); foto(g, 'mataBorrada', [.5, .45], 1.12 + (t - T.f) * .008, W * (.5 + Math.sin((t - T.f) * .16) * .02), H * .47); g.globalAlpha = 1; g.fillStyle = CHAO; g.globalAlpha = .34 + sem * .3; g.fillRect(0, 0, W, H); g.globalAlpha = 1; degrade(g, 0, 0, W * .75, 0, .72, 0); polen(t, v * (1 - q) * (1 - sem * .6))
  } else if (t > T.g4 - .5 && t < T.h1 + .3) { const v = p(t, T.g4 - .45, T.g4 + .4) * (1 - p(t, T.h1 - .5, T.h1 + .2)); g.globalAlpha = v; const c = voa(cam(30, geo.lago[0], geo.lago[1], W * .66, H * .47), cam(20, geo.lago[0], geo.lago[1], W * .66, H * .47), lim((t - T.g4) / 4)); mapa(g, c, 0, .92); g.globalAlpha = 1; degrade(g, 0, 0, W * .62, 0, .9, 0) }
  if (t > T.h1 - .4 && t < T.nova + .7) { parede(t, T); const v = EM_PE ? 0 : p(t, T.h1 - .5, T.h1 + .3); degrade(g, W * .12, 0, W * .56, 0, .96 * v * (1 - p(t, T.n195 - .4, T.n195 + .4)), 0) }
  if (t > T.i2 - 1.9 && t < T.logo + .2) { const v = p(t, T.i2 - 1.8, T.i2 - .5), z = 1.05 + 1.5 * p(t, T.i2 - 1.8, T.logo + 1, x => x ** 1.5); g.globalAlpha = v; foto(g, 'kambo', [.621, .2345], z, W * (EM_PE ? .5 : .66), H * (EM_PE ? .3 : .4)); g.globalAlpha = 1; degrade(g, 0, H, 0, H * .28, .93 * v, 0); degrade(g, 0, 0, W * .7, 0, .5 * v, 0) }
}
const sagui = (z, t, T) => { const v = p(t, T.a1 - .4, T.a1 + 2.6, sai), e = p(t, T.a2 - .8, T.a2 + .4, entra); foto(z, 'sagui', [.31, .29], mix(2.5, 1.07, v) * (1 + e * 1.4), mix(W * .5, W * (EM_PE ? .42 : .33), v), mix(H * .5, H * .34, v)); degrade(z, W, H, W * .35, H * .3, .9, 0) }
const mata = (z, t, T) => { const v = lim((t - T.a2 + .5) / 4), e = p(t, T.a3 - .8, T.a3 + .4, entra); foto(z, 'mata', [.53, .47], (1.12 + .2 * v) * (1 + e), W * (.62 - .06 * v), H * .45); degrade(z, 0, H, W * .55, H * .1, .92, 0) }
