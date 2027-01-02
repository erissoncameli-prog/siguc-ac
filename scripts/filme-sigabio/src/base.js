// Peças comuns: tempo das falas, elementos da página e movimento. Tudo é função do tempo t, em segundos do filme.
export * from '../../filme-pesquisa/filme/src/nucleo.js'
import { W, H, EM_PE, lim, mix, io, sai, entra, p } from '../../filme-pesquisa/filme/src/nucleo.js'
export let T; export const carregaTempo = async () => { T = await (await fetch('d/tempo.json')).json(); return T }
const limpa = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')
export const cena = n => T.cenas.find(q => q.n === n), NUNCA = 1e6, pe = (h, v) => EM_PE ? v : h // pe(deitado, em pé)
// instante em que a voz chega às palavras dadas (copiadas da fala da cena); fim = quando termina a última
export function em(n, txt, fim) { if (!cena(n)) return NUNCA; const w = cena(n).palavras, a = txt.split(' ').map(limpa); for (let i = 0; i + a.length <= w.length; i++) if (a.every((x, k) => limpa(w[i + k][0]) === x)) return fim ? w[i + a.length - 1][2] : w[i][1]; throw Error(`"${txt}" não está na fala de ${n}`) }
export const E = (pai, cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; pai.append(e); return e }
export const poe = (e, o) => { const { x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0, o: op = 1 } = o; e.style.visibility = op > .003 ? 'visible' : 'hidden'; if (op <= .003) return; e.style.opacity = op; e.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg) scale(${s.toFixed(4)})` }
export const dentro = (t, a, b, e = .7, s = .45) => p(t, a, a + e, sai) * (1 - p(t, b - s, b, entra))
// janela com telas do sistema: fotos empilhadas e uma "câmera" que aproxima
// Em pé, a janela é alta (wv × hv) e mostra só uma parte da tela de cada vez, para a letra continuar grande.
export function janela(pai, wd, fotos, prop = 760 / 1280, wv = 960, hv = 1010) {
  const e = E(pai, 'jan'), v = E(e, 'v'), jw = pe(wd, wv), jh = pe(Math.round(wd * prop), hv), w = Math.max(jw, Math.round(jh / prop)), h = Math.round(w * prop); e.style.width = jw + 'px'; e.style.height = jh + 'px'; v.style.cssText = `width:${w}px;height:${h}px;right:auto;bottom:auto`; const im = fotos.map(f => { const i = E(v, '', '', 'img'); i.src = `t/${f}.jpg`; return i }), anel = E(v, 'anel')
  return { e, v, w, h, jw, jh, im,
    mostra(k, op = 1) { im.forEach((i, n) => { i.style.opacity = n < k ? 1 : n === k ? op : 0 }) },
    camera(cx, cy, k, kv) { if (EM_PE) k = kv || 1 + (k - 1) * .3; const X = lim(jw / 2 - cx * w * k, jw - w * k, 0), Y = lim(jh / 2 - cy * h * k, jh - h * k, 0); v.style.transform = `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) scale(${k.toFixed(4)})`; this.cam = [X, Y, k] },
    ponto(fx, fy) { const [X, Y, k] = this.cam || [0, 0, 1]; return [X + fx * w * k, Y + fy * h * k] },
    anel([x, y, a, b], op, f = .006) { anel.style.cssText = `left:${(x - f) * w}px;top:${(y - f * 1.6) * h}px;width:${(a + 2 * f) * w}px;height:${(b + 3.2 * f) * h}px;opacity:${op}` } }
}
export const roteiroCam = (t, l) => { let i = 0; while (i < l.length - 1 && t >= l[i + 1][0]) i++; const b = l[i], a = l[Math.max(0, i - 1)], r = i ? io(lim((t - b[0]) / (b[4] || 1.3))) : 1; return [1, 2, 3].map(k => mix(a[k], b[k], r)) }
const ICO = { sem: '<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-3-2.1M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11-3.7M12 20h.01"/>', com: '<path d="M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 20 0M12 20h.01"/>', visto: '<path d="M4 12.5l5.5 5.5L20 6.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', olho: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.6 3.3M6.5 7.6A16.600 16.600 0 0 0 2.500 12S6 18 12 18a9.300 9.300 0 0 0 4-.9M9.900 9.900a3 3 0 0 0 4.200 4.200"/>' }
export const ico = (n, l = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round">${ICO[n]}</svg>`
export function fone(pai, foto, esc = '#0d2218') {
  const e = E(pai, 'fone', `<div class="e"><img src="t/${foto}.jpg" alt=""><div class="b" style="background:${esc}"><span>9:41</span><span class="s"></span></div><div class="ok">${ico('visto', 3)}<span></span></div></div>`), s = e.querySelector('.s'), ok = e.querySelector('.ok'), img = e.querySelector('img'); let net = null
  return { e, img, rede(on) { if (on !== net) { net = on; s.innerHTML = ico(on ? 'com' : 'sem') } }, aviso(txt, op) { ok.lastElementChild.textContent = txt; ok.style.opacity = op; ok.style.transform = `translateY(${(1 - op) * 40}px)` } }
}
// título: cada palavra sobe de dentro de uma fresta
export function titulo(pai, linhas, tam, cor = '') { const e = E(pai, 't', linhas.map(l => `<span class="l">${l.split(' ').map(w => `<span class="p"><i>${w}</i></span>`).join(' ')}</span>`).join('')); e.style.fontSize = pe(tam, Math.min(tam, 104)) + 'px'; if (cor) e.style.color = cor; const i = [...e.querySelectorAll('i')]
  return { e, em(t, a, b, x, y, passo = .07) { const op = 1 - p(t, b - .4, b, entra); if (t < a || t > b) return poe(e, { o: 0 }); if (EM_PE && !e.solto) { x = 64; y = 130 } poe(e, { x, y: y - 26 * (1 - op), o: op }); i.forEach((w, k) => { w.style.transform = `translateY(${((1 - sai(lim((t - a - k * passo) / .75))) * 112).toFixed(2)}%)` }) } } }
export const conta = (v, c = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
