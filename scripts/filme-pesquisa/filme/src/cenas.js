// Letreiros, telas e cartões. As palavras entram na hora em que a voz as diz (som/palavras.json, no tempo do filme).
import { W, H, EM_PE, $, $$, lim, mix, ruido } from './nucleo.js'
import { geo } from './geo.js'
import { CX, passoX } from './linha.js'
import { ondePapel } from './tres.js'
import { T } from './tempo.js'
const limpa = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), css = (s, o) => Object.assign($(s).style, o)
let fala = [], tl
const divide = el => { if (el.dataset.ok) return [...el.querySelectorAll('.w')]; el.dataset.ok = 1; const f = n => { for (const c of [...n.childNodes]) if (c.nodeType === 3) { const x = document.createDocumentFragment(); c.nodeValue.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) return x.append(' '); const m = document.createElement('span'), i = document.createElement('span'); m.className = 'm'; i.className = 'w'; i.textContent = w; m.append(i); x.append(m) }); c.replaceWith(x) } else if (c.nodeType === 1 && c.tagName !== 'I' && c.tagName !== 'BR') f(c) }; f(el); return [...el.querySelectorAll('.w')] }
// entrada palavra a palavra: segue a voz a partir de t; o que a voz não diz entra logo depois da palavra anterior
function entra(sel, t, { junto = 0, dur = .8 } = {}) {
  const ws = (Array.isArray(sel) ? sel : $$(sel)).flatMap(divide); let k = fala.findIndex(f => f[1] >= t - .12), a = t
  ws.forEach((w, i) => { let q = i ? a + (junto || .09) : t; if (!junto) { const n = limpa(w.textContent), j = fala.slice(k, k + 9).findIndex(f => limpa(f[0]) === n); if (j >= 0) { q = fala[k + j][1] - .1; k += j + 1 } } a = q; tl.fromTo(w, { yPercent: 115, rotation: 5 }, { yPercent: 0, rotation: 0, duration: dur, ease: 'expo.out', immediateRender: false }, q); tl.set(w, { yPercent: 115 }, 0) })
}
const mostra = (sel, a, b, some = .4) => { tl.set(sel, { autoAlpha: 1 }, a); if (b) { tl.to(sel, { opacity: 0, y: -34, duration: some, ease: 'power2.in' }, b - some); tl.set(sel, { autoAlpha: 0 }, b) } }
const de = (sel, a, v0, v1, dur, ease = 'expo.out') => { tl.set(sel, v0, 0); tl.fromTo(sel, v0, { ...v1, duration: dur, ease, immediateRender: false }, a) }
// número que comanda um desenho: usa o próprio valor (e não um aviso de quadro), então vale ao pular para qualquer instante
const conta = (a, dur, v0, v1, ease, fn) => { const o = { _v: v0, set v(x) { this._v = x; fn(x) }, get v() { return this._v } }; tl.fromTo(o, { v: v0 }, { v: v1, duration: dur, ease, immediateRender: false }, a) }
const troca = (pai, lista) => lista.forEach(([n, q, d = .001]) => tl.to(`${pai} [data-n="${n}"]`, { opacity: 1, duration: d }, q))
const imgs = (pai, ns) => { $(pai).insertAdjacentHTML(pai === '#ec2' ? 'beforeend' : 'afterbegin', [...new Set(ns)].map(n => `<img data-n="${n}" src="a/${n}.jpg" alt="">`).join('')) }
const seq = (a, b, n0, n) => Array.from({ length: n }, (_, i) => [n0 + (i + 1), mix(a, b, i / (n - 1))])

export function caixas() {
  CX.eixo = [300, 820, 1620, 820]; CX.pilula = [980, 124]; CX.subtitulo = [112, 752, 1000, 752]; CX.passos = 836; CX.passosX = [232, 1690]
  CX.norma = [994, 144, 812, 712, 22]; CX.ficha = [954, 134, 862, 752, 22]; CX.hash = [110, 790, 1720, 790]; CX.n195 = [112, 610, 860, 610]; CX.busca = [112, 690, 860, 690]; CX.cartao = [954, 204, 862, 602, 22]
  CX.palavras = [112, 250, 112, 800]; CX.pergunta = [112, 900, 1240, 900]; CX.logos = 672
  if (EM_PE) Object.assign(CX, { pilula: [860, 124], subtitulo: [82, 1428, 960, 1428], n195: [82, 1524, 998, 1524], palavras: [84, 978, 84, 1500], pergunta: [82, 1396, 960, 1396], logos: 930 })
}
export async function preparaTelas() {
  const ns = ['conta0', ...seq(0, 1, 'conta', 7).map(x => x[0]), 'proj0', 'uc1', ...seq(0, 1, 'titulo', 10).map(x => x[0]), ...seq(0, 1, 'resumo', 8).map(x => x[0]), 'proj1', 'equipe0', 'equipe1', 'equipe2', 'docs0', 'docs1', 'docs2', 'docs3', 'docs4', 'st1', 'st2', 'st3', 'inicio']
  imgs('#tl', ns); imgs('#ec1', ['app-credencial', 'app-semrede', 'app-inicio', 'app-offline', 'app-coleta', 'app-fila', 'app-fila2', 'app-credencial2']); imgs('#ec2', ['app-conferir'])
  // na pilha, quem vem depois fica por cima
  const ordem = ['conta0', 'conta1', 'conta2', 'conta3', 'conta4', 'conta5', 'conta6', 'conta7', ...ns.slice(8)]; ordem.forEach((n, i) => $(`#tl [data-n="${n}"]`).style.zIndex = i)
  ;['app-credencial', 'app-inicio', 'app-semrede', 'app-offline', 'app-coleta', 'app-fila', 'app-fila2', 'app-credencial2'].forEach((n, i) => $(`#ec1 [data-n="${n}"]`).style.zIndex = i)
  const q = window.qrcode(0, 'M'); q.addData('https://sema.ac.gov.br'); q.make(); css('#qr', { backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(q.createSvgTag({ cellSize: 8, margin: 2 }))}")` })
  const u = geo.ucs['Floresta Estadual do Antimary'][2], xs = u.filter((_, i) => i % 2 === 0), ys = u.filter((_, i) => i % 2).map(v => -v), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  $('#silhueta').setAttribute('viewBox', `${b[0] - 1} ${b[1] - 1} ${b[2] - b[0] + 2} ${b[3] - b[1] + 2}`); $('#silhueta').innerHTML = `<path d="M${xs.map((x, i) => x + ' ' + ys[i]).join('L')}Z" fill="#c9e26566" stroke="#1b6b45" stroke-width=".7" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/>`
  await Promise.all($$('#cenas img').map(i => i.decode().catch(() => console.error('imagem', i.src))))
}
export function monta(linhaDoTempo, palavras) {
  tl = linhaDoTempo; fala = palavras; const L = 'none'
  /* 1 — três perguntas */
  mostra('#a0', T.a0 - .3, T.a1 - .02, .3); entra('#a0 h1', T.a0); entra('#a0 p', T.a0 + .75, { junto: .05 })
  mostra('#a1', T.a1 - .2, T.a2 - .1, .3); entra('#a1 h1', T.a1); de('#a1 .lima', T.a1 + .7, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, .6); de('#a1 .cred', T.a1 + .85, { opacity: 0 }, { opacity: 1 }, .5)
  mostra('#a2', T.a2 - .2, T.a3 - .1, .3); entra('#a2 h1', T.a2); de('#a2 .lima', T.a2 + .8, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, .6); de('#a2 .cred', T.a2 + .95, { opacity: 0 }, { opacity: 1 }, .5)
  mostra('#a3', T.a3 - .2, T.b0 - .35, .4); entra('#a3 h1', T.a3); de('#a3 .lima', T.a3 + .9, { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, .6)
  /* 2 — nove unidades, trinta anos, um endereço */
  mostra('#b0', T.nove - .3, T.b1 + .05); entra('#b0 h1', T.nove)
  mostra('#b1', T.b1 - .2, T.b2 + .25); entra('#b1 h1', T.b1); de('#b1 .lima', T.b1 + 1.4, { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, .8)
  css('#ano1', { left: CX.eixo[0] + 'px' }); mostra('#ano1', T.b1 + .5, T.b2 + .1, .25); de('#ano1', T.b1 + .5, { opacity: 0 }, { opacity: 1 }, .4)
  const e2 = $('#ano2'); mostra('#ano2', T.b1 + 1.15, T.b2 + .1, .25)
  conta(T.b1 + .5, T.b2 - 1.2 - T.b1, 0, 1, L, v => { e2.style.left = mix(CX.eixo[0], CX.eixo[2], v) + 'px'; e2.textContent = 1991 + Math.round(32 * v) })
  tl.set('#b2', { autoAlpha: 1 }, T.endereco + .45); for (let k = 0; k < 3; k++) { tl.set('#b2', { opacity: 0 }, T.endereco + .85 + k * .6); tl.set('#b2', { opacity: 1 }, T.endereco + 1.15 + k * .6) } tl.set('#b2', { autoAlpha: 0 }, T.virada - .04)
  /* 3 — a abertura */
  mostra('#c1', T.virada + .1, T.c2 + .05, .4); de('#c1 .lima', T.virada + .5, { opacity: 0, x: -40 }, { opacity: 1, x: 0 }, 1); entra('#c1 h1', T.virada + .2, { junto: .075, dur: 1.1 })
  tl.set('#c2', { autoAlpha: 1 }, T.c2 - .6); [T.pesquisa - .42, T.cuida, T.saber].forEach((q, i) => { const s = `#pn${i}`; de(s, q - .42, { yPercent: i % 2 ? -101 : 101 }, { yPercent: 0 }, .95, 'expo.inOut'); tl.set(s, { yPercent: i % 2 ? -101 : 101 }, 0); tl.fromTo(`${s} i`, { scale: 1.32, x: 30 - i * 30 }, { scale: 1.04, x: 0, duration: T.d1 - q + .4, ease: 'power2.out', immediateRender: false }, q - .4); entra(`${s} h2`, i ? q + .16 : T.pesquisa - .05, { junto: .07 }) })
  ;[0, 1, 2].forEach(i => tl.to(`#pn${i}`, { yPercent: i % 2 ? 101 : -101, duration: .6, ease: 'expo.in' }, T.d1 - .95 + i * .06)); tl.set('#c2', { autoAlpha: 0 }, T.d1 - .1)
  /* 4 — os papéis */
  mostra('#d1', T.pedidos - .3, T.d2, .45); entra('#d1 h1', T.pedidos); entra('#d1 .v', T.nao)
  mostra('#d2', T.caminho - .3, T.e1 - .5, .4); entra('#d2 h1', T.caminho - .25, { junto: .12 })
  ;[T.d2 + .9, T.d2 + 1.3, T.d2 + 1.7].forEach((q, i) => { css(`#no${i}`, { left: ondePapel(i)[0] + 'px' }); mostra(`#no${i}`, q, T.e1 - .5, .3); de(`#no${i}`, q, { opacity: 0, y: 24 }, { opacity: 1, y: 0 }, .6) })
  /* 5 — o pedido, passo a passo */
  tl.set('#palco', { autoAlpha: 1 }, T.e1 - .5); const J = '#jan', foca = (t, fx, fy, s, sx, sy, r, d = 1.1, ease = 'power3.inOut', _ = EM_PE && (sx = 545, sy = 470, s *= .94)) => tl.to(J, { x: sx - fx * s, y: sy - (fy + 34) * s, scale: s, ...r, duration: d, ease }, t)
  tl.set(J, { x: 1500, y: 260, scale: 1, rotationY: -46, rotationX: 14, rotationZ: 4, opacity: 0 }, 0); tl.to(J, { opacity: 1, duration: .3 }, T.e1 - .5); foca(T.e1 - .5, 560, 300, 1.16, 1390, 470, { rotationY: -13, rotationX: 5, rotationZ: 0 }, 1.6, 'expo.out')
  troca('#tl', [['conta0', T.e1 - .6], ...seq(T.conta + .1, T.conta + .75, 'conta', 7), ['proj0', T.unidade - .08], ['uc1', T.unidade + .62], ...seq(T.projeto + .05, T.projeto + .85, 'titulo', 10), ...seq(T.projeto + .9, T.projeto + 1.4, 'resumo', 8), ['proj1', T.projeto + 1.5], ['equipe0', T.equipe - .08], ['equipe1', T.equipe + .3], ['equipe2', T.equipe + .65], ['docs0', T.documentos - .08], ...seq(T.documentos + .25, T.documentos + 1.1, 'docs', 4), ['st1', T.e3 - .35], ['st2', T.dois - .1], ['st3', T.decisao - .1], ['inicio', T.e4 - .05]])
  foca(T.conta - .5, 440, 250, 1.42, 1330, 430, { rotationY: -10, rotationX: 4 }); foca(T.unidade - .35, 524, 600, 1.62, 1330, 610, { rotationY: -8, rotationX: 3 }, .9); foca(T.projeto - .3, 600, 330, 1.34, 1340, 440, { rotationY: -11, rotationX: 4 }, .9); foca(T.equipe - .3, 660, 330, 1.4, 1350, 460, { rotationY: -8, rotationX: 4 }, .9); foca(T.documentos - .3, 660, 380, 1.36, 1350, 470, { rotationY: -12, rotationX: 4 }, .9)
  mostra('#e1', T.e1 - .2, T.e2 - .05); entra('#e1 .lima', T.e1); [T.conta, T.unidade, T.projeto, T.equipe, T.documentos].forEach((q, i, a) => { const s = `#lista li:nth-child(${i + 1})`; entra(s, q, { junto: .07 }); if (a[i + 1]) tl.to(s, { opacity: .38, duration: .4 }, a[i + 1] - .1) })
  foca(T.e2 - .1, 620, 330, 1.12, 1390, 500, { rotationY: -20, rotationX: 8 }, 1.2); tl.fromTo('#tl', { filter: 'brightness(1)' }, { filter: 'brightness(.62)', duration: .6, immediateRender: false }, T.rascunho - .4); tl.to('#tl', { filter: 'brightness(1)', duration: .4 }, T.e3 - .4)
  mostra('#e2', T.rascunho - .3, T.e3 - .1); entra('#e2 h1', T.rascunho - .1); mostra('#chip', T.rascunho - .1, T.e3 - .1, .3); de('#chip', T.rascunho - .1, { scale: .4, opacity: 0, rotation: -5 }, { scale: 1, opacity: 1, rotation: 0 }, .9, 'elastic.out(1,.62)')
  foca(T.e3 - .4, 580, 170, 1.42, 960, 330, { rotationY: 0, rotationX: 6 }, 1.2); tl.to('#palco', { '--mx': '-12%', '--my': '72%', duration: 1, ease: 'power2.inOut' }, T.e3 - .4); tl.to('#palco', { '--mx': '37%', '--my': '100%', duration: .9, ease: 'power2.inOut' }, T.e4 - .35)
  const NP = ['Envio', 'Conferência', 'Pareceres', 'Decisão', 'Termo', 'Em campo', 'Relatórios', 'Encerrada'], px = i => passoX(i) * (W + 80) - 40; $('#passos').innerHTML = NP.map((n, i) => `<i style="left:${px(i)}px;top:${CX.passos}px"></i><span style="left:${px(i)}px">${n}</span>`).join(''); const ip = $$('#passos i'), sp = $$('#passos span')
  tl.set('#passos', { autoAlpha: 1 }, T.e3 + .8); ip.forEach((e, i) => { de(e, T.e3 + 1 + i * .06, { scale: 0 }, { scale: 1 }, .5, 'back.out(2.4)'); tl.set(e, { scale: 0 }, 0); tl.set(sp[i], { opacity: 0 }, 0); tl.to(sp[i], { opacity: .5, duration: .4 }, T.e3 + 1.05 + i * .06) })
  ;[T.e3 + 1.2, T.conferencia, T.dois + .2, T.decisao + .2].forEach((q, i) => { tl.to(ip[i], { backgroundColor: '#c9e265', scale: 1.5, duration: .3 }, q); tl.to(ip[i], { scale: 1.15, duration: .4 }, q + .3); tl.to(sp[i], { opacity: 1, duration: .25 }, q) }); tl.to('#passos', { opacity: 0, duration: .35 }, T.e4 - .4); tl.set('#passos', { autoAlpha: 0 }, T.e4)
  ;[['#s1', T.dois + .1, T.decisao - .1], ['#s2', T.dois + .4, T.decisao - .1], ['#s3', T.decisao, T.e4 - .1]].forEach(([s, a, b]) => { mostra(s, a, b, .25); de(s, a, { scale: .5, opacity: 0, x: 80 }, { scale: 1, opacity: 1, x: 0 }, .7, 'back.out(1.7)') })
  foca(T.e4 - .25, 580, 250, 1.36, 1380, 430, { rotationY: -14, rotationX: 5 }, 1.1); mostra('#e4', T.falta - 1, T.f - .35); entra('#e4 h1', T.falta - .3); css('#anel', { left: '158px', top: '186px', width: '836px', height: '240px' }); tl.to('#anel', { opacity: 1, duration: .3 }, T.falta); tl.fromTo('#anel', { scale: 1.12 }, { scale: 1, duration: .7, ease: 'expo.out', immediateRender: false }, T.falta)
  tl.to(J, { x: '-=2100', rotationY: 38, duration: .8, ease: 'power3.in' }, T.f - .95); tl.set('#palco', { autoAlpha: 0 }, T.f - .1)
  /* 6 — no meio da mata */
  tl.set('#campo', { autoAlpha: 1 }, T.f - .4); const FX = EM_PE ? 325 : 1150, FY = EM_PE ? 165 : 88; tl.set('#fone1', { x: FX + 30, y: H + 70, rotationY: -70, rotationZ: 9 }, 0); tl.set('#fone2', { x: 2050, y: 90, rotationY: -60, rotationZ: 0 }, 0)
  tl.to('#fone1', { x: FX, y: FY, rotationY: -17, rotationZ: 3, duration: 1.7, ease: 'expo.out' }, T.f - .3); tl.to('#fone1', { rotationY: -7, rotationZ: 1.4, duration: 6.5, ease: 'sine.inOut' }, T.f + 1.4); tl.to('#fone1', { rotationY: -20, rotationZ: 2.6, duration: 5, ease: 'sine.inOut' }, T.registra - 1)
  troca('#ec1', [['app-credencial', T.f - .4], ['app-inicio', T.f2, .3], ['app-semrede', T.semSinal + .1], ['app-offline', T.registra + .75, .15], ['app-coleta', T.coleta - .1], ['app-fila', T.volta - .35, .2], ['app-fila2', T.voltou + .1, .15], ['app-credencial2', T.f3 - .05, .2]]); de('#ec1 [data-n="app-coleta"]', T.coleta - .1, { xPercent: 100 }, { xPercent: 0 }, .5)
  tl.set('#tq', { left: 118, top: 397 }, 0); tl.fromTo('#tq', { scale: .3, opacity: 0 }, { scale: 1, opacity: 1, duration: .25, immediateRender: false }, T.registra + .35); tl.to('#tq', { scale: 1.9, opacity: 0, duration: .45 }, T.registra + .62)
  mostra('#sinal', T.f2 - .1, T.f3 - .1, .3); de('#sinal', T.f2 - .1, { opacity: 0 }, { opacity: 1 }, .3); $$('#sinal rect').forEach((e, i) => { tl.to(e, { opacity: .16, duration: .12 }, T.semSinal + .5 - i * .16); tl.to(e, { opacity: 1, duration: .15 }, T.volta + .3 + i * .22) })
  mostra('#f1', T.f - .1, T.f2 - .1); entra('#f1 h1', T.f + 1.2); mostra('#f2', T.f2, T.registra - .1); entra('#f2 h1', T.semSinal - .15); mostra('#f2b', T.registra - .2, T.volta - .9); entra('#f2b .v', T.registra); mostra('#f2c', T.volta - 1.1, T.f3 - .1); entra('#f2c h1', T.volta - .95); mostra('#f3', T.f3 - .1, T.g - .35); entra('#f3 h1', T.f3)
  tl.to('#fone1', { x: 1000, y: 100, rotationY: 14, rotationZ: -2, duration: 1.1, ease: 'power3.inOut' }, T.f3 - .3); tl.to('#fone2', { x: 1440, rotationY: -16, rotationZ: 2, duration: 1.2, ease: 'expo.out' }, T.f3 - .1)
  tl.fromTo('#varre', { top: 285 }, { top: 548, duration: .75, ease: 'sine.inOut', repeat: 2, yoyo: true, immediateRender: false }, T.f3 + .3); tl.to('#ec2 [data-n="app-conferir"]', { opacity: 1, duration: .12 }, T.valida - .1); tl.fromTo('#ec2', { boxShadow: '0 0 0 0 #c9e265' }, { boxShadow: '0 0 0 16px #c9e26500', duration: .9, immediateRender: false }, T.valida)
  tl.to('#fone1', { y: -1100, rotationZ: -8, duration: .8, ease: 'power3.in' }, T.g - 1.1); tl.to('#fone2', { y: -1100, rotationZ: 8, duration: .8, ease: 'power3.in' }, T.g - 1); tl.set('#campo', { autoAlpha: 0 }, T.g - .1)
  /* 7 — norma e segurança */
  mostra('#g1', T.g - .1, T.g2 - .1); entra('#g1 .v:nth-child(1)', T.norma); entra('#g1 .v:nth-child(2)', T.lgpd - 1.1)
  const papel = (s, a, b) => { mostra(s, a, b, .4); de(s, a, { opacity: 0, y: 90, rotationX: -14, transformPerspective: 1800 }, { opacity: 1, y: 0, rotationX: 0 }, 1.1) }
  papel('#norma', T.g - .4, T.g2 - .4); tl.fromTo('#norma img', { y: 0 }, { y: -88, duration: T.g2 - T.g, ease: L, immediateRender: false }, T.g - .4)
  mostra('#g2', T.g2 - .1, T.g3 - .05); entra('#g2 h1', T.g2); entra('#g2 .v', T.nada); papel('#ficha', T.g2 - .42, T.g3 - .1)
  $$('#ficha .pes').forEach((e, i) => { const d = e.querySelector('dd'), txt = d.dataset.x, q = [T.g2, T.tel, T.email][i]; d.textContent = txt; conta(q + .25, .55, 0, 1, L, v => { d.textContent = [...txt].map((c, k) => /\s/.test(c) ? c : k / txt.length < v ? '•' : v > 0 && ruido(k * 7 + Math.floor(v * 14)) > .55 ? '•' : c).join('') }); tl.to(e, { height: 0, opacity: 0, duration: .55, ease: 'power3.inOut' }, T.nada + .15 + i * .12) })
  mostra('#g3', T.g3 - .1, T.g4 - .05, .3); entra('#g3 h1', T.g3); mostra('#arq', T.g3 + .5, T.g4 - .05, .3); de('#arq', T.g3 + .5, { opacity: 0, x: -40 }, { opacity: 1, x: 0 }, .7); tl.set('#estado', { opacity: 0 }, 0); tl.fromTo('#estado', { opacity: 0, scale: .6 }, { opacity: 1, scale: 1, duration: .5, ease: 'back.out(2)', immediateRender: false }, T.codigo + 1)
  const h1 = window.HASHES[0], h2 = window.HASHES[1], hx = $('#hash'), ho = { v: 0, w: 0 }, pinta = () => { const n = Math.floor(ho.v * 64), hex = '0123456789abcdef'; hx.innerHTML = [...h1].map((c, k) => (k === 32 ? '\n' : '') + (k >= n + 5 ? ' ' : k >= n ? hex[Math.floor(ruido(k * 3 + Math.floor(ho.v * 200)) * 16)] : ho.w <= 0 ? c : ho.w < 1 && ruido(k + 3) > ho.w ? hex[Math.floor(ruido(k * 5 + Math.floor(ho.w * 30)) * 16)] : `<b>${h2[k]}</b>`)).join('') }
  mostra('#hash', T.g3 + .5, T.g4 - .05, .3); conta(T.g3 + .55, 1.7, 0, 1, L, v => { ho.v = v; pinta() }); conta(T.alterado - .15, .5, 0, 1, L, v => { ho.w = v; pinta() })
  const es = $('#estado'); tl.set(es, { textContent: 'Íntegro', backgroundColor: '#c9e265' }, T.g3); tl.set(es, { textContent: 'Arquivo alterado', backgroundColor: '#ff9b73' }, T.alterado - .1); tl.fromTo(es, { scale: 1.3 }, { scale: 1, duration: .5, ease: 'expo.out', immediateRender: false }, T.alterado - .1)
  mostra('#g4', T.g4 - .1, T.h1 - .35); entra('#g4 h1', T.g4 + .95, { junto: .12 }); entra('#g4 .v', T.protegida + .25, { junto: .12 }); mostra('#coord', T.g4 + .2, T.protegida + .55, .5); de('#coord', T.g4 + .3, { opacity: 0 }, { opacity: 1 }, .4); tl.to('#coord', { filter: 'blur(16px)', duration: .5 }, T.protegida)
  /* 8 — o que volta para todos */
  mostra('#h1', T.h1 - .2, T.n195 - .25); entra('#h1 h1', T.h1 + .1)
  const n1 = $('#n1'), num = v => { n1.textContent = Math.round(v) }; mostra('#h2', T.n195 - .3, T.busca - .1); de('#n1', T.n195 - .3, { opacity: 0, scale: .82, transformOrigin: '0 60%' }, { opacity: 1, scale: 1 }, .9); conta(T.n195 - .3, 1, 0, 195, 'power3.out', num); mostra('#l1', T.n195 + .5, T.busca - .1); entra('#l1', T.n195 + .7)
  mostra('#h3', T.busca - .15, T.n117 - .2); de('#h3 p', T.busca - .1, { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, .6); const dg = $('#digita'); tl.set(dg, { textContent: '' }, T.busca); [...'palmeiras'].forEach((_, i) => tl.set(dg, { textContent: 'palmeiras'.slice(0, i + 1) }, T.busca + .3 + i * .085)); mostra('#l2', T.busca + 1.25, T.n117 - .2); de('#l2', T.busca + 1.25, { opacity: 0, y: 24 }, { opacity: 1, y: 0 }, .6)
  tl.set('#h2', { autoAlpha: 1, y: 0, opacity: 1 }, T.n117 - .15); conta(T.n117 - .1, .9, 195, 117, 'power3.out', num); de('#n1', T.n117 - .15, { opacity: 0 }, { opacity: 1 }, .3); tl.to('#h2', { opacity: 0, y: -34, duration: .4 }, T.nova - .3); tl.set('#h2', { autoAlpha: 0 }, T.nova + .12); mostra('#l3', T.n117 + .6, T.nova - .05); entra('#l3', T.n117 + 1)
  mostra('#h5', T.nova - .1, T.i1 - .35); entra('#h5 h1', T.nova); papel('#cartao', T.autorizada - 1.2, T.i1 - .35); [T.estuda, T.qual, T.inst].forEach((q, i) => { const s = `#cartao dl:nth-of-type(${i + 1}) dd`; de(s, q - .1, { color: '#10241a00', backgroundColor: '#e4eae4' }, { color: '#10241a', backgroundColor: '#e4eae400' }, .5, 'power2.out') }); tl.set('#silhueta path', { strokeDashoffset: 1, fillOpacity: 0 }, 0); tl.to('#silhueta path', { strokeDashoffset: 0, duration: .8, ease: 'power2.inOut' }, T.qual); tl.to('#silhueta path', { fillOpacity: 1, duration: .5 }, T.qual + .7)
  /* 9 — a pergunta é sua */
  tl.set('#i1', { autoAlpha: 1 }, T.i1 - .2); $$('#i1 .v').forEach((e, i) => entra([e], [T.i1, T.servidor, T.estudante, T.morador][i], { junto: .1 })); tl.to('#i1', { opacity: 0, x: -60, duration: .7, ease: 'power2.in' }, T.i2 - 2.1); tl.set('#i1', { autoAlpha: 0 }, T.i2 - 1.35)
  tl.set('#i2', { autoAlpha: 1 }, T.i2 - .3); entra('#i2 h1', T.i2); tl.set('#cp', { opacity: 0 }, 0); for (let k = 0; k < 6; k++) { tl.set('#cp', { opacity: 1 }, T.i2 + 1.15 + k * .6); tl.set('#cp', { opacity: 0 }, T.i2 + 1.45 + k * .6) } tl.to('#i2', { opacity: 0, duration: .3 }, T.logo - .3); tl.set('#i2', { autoAlpha: 0 }, T.logo)
  tl.fromTo('#creme', { opacity: 0 }, { opacity: 1, duration: .5, ease: 'power2.inOut', immediateRender: false }, T.logo - .2); mostra('#fim', T.logo + .1); entra('#fim h1', T.logo + .3, { junto: .06 }); de('#fim p:nth-of-type(1)', T.logo + .9, { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, .7); entra('#site', T.logo + 1.1, { junto: .1, dur: 1 })
  mostra('#logos', T.logo + 1.2); $$('#logos img').forEach((e, i) => { tl.set(e, { opacity: 0 }, 0); tl.fromTo(e, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .8, ease: 'expo.out', immediateRender: false }, T.logo + 1.3 + i * .15) }); mostra('#creditos', T.logo + 1.9); de('#creditos', T.logo + 1.9, { opacity: 0 }, { opacity: 1 }, .8)
}
