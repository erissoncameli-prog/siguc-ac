// Junta as camadas. O montador (HyperFrames) leva a linha do tempo a cada quadro; o fundo, o 3D e a linha são desenhados no mesmo passo.
import { carrega, im, tela } from './nucleo.js'
import { preparaGeo, preparaCapas, cameras, fundo } from './geo.js'
import { preparaTres, tres } from './tres.js'
import { preparaLinha, linha } from './linha.js'
import { caixas, preparaTelas, monta } from './cenas.js'
import { DUR, T } from './tempo.js'
async function comeca() {
  await Promise.all([document.fonts.load('600 40px "DM Sans"'), document.fonts.load('700 40px "DM Sans"'), document.fonts.load('400 40px "DM Mono"'), carrega({ acre: 'a/acre.webp', parque: 'a/parque.webp', rio: 'a/rio.webp', mata: 'a/mata.webp', sagui: 'a/sagui.webp', kambo: 'a/kambo.webp' })])
  const b = tela(im.mata.width, im.mata.height), x = b.getContext('2d'); x.filter = 'blur(9px) brightness(.8)'; x.drawImage(im.mata, 0, 0); im.mataBorrada = b
  await preparaGeo(); await preparaCapas(); cameras(T); caixas(); preparaTres(); preparaLinha(); await preparaTelas()
  const palavras = await fetch('d/palavras.json').then(r => r.json()), tl = gsap.timeline({ paused: true }); monta(tl, palavras)
  const relogio = { set t(v) { this._t = v; fundo(v, T); tres(v); linha(v) }, get t() { return this._t || 0 } }
  tl.fromTo(relogio, { t: 0 }, { t: DUR, duration: DUR, ease: 'none' }, 0); if (window.FORMATO?.cortes) { // versão curta: mostra só alguns trechos do filme, com um leve avanço a cada corte
    const cs = window.FORMATO.cortes, c = document.getElementById('c'); let s = 0; const l = cs.map(([a, b]) => [s, s += b - a, a])
    window.__timelines = { main: { duration: () => s, seek(t) { const [i, , a] = l.find(x => t < x[1]) || l.at(-1), u = Math.min(1, (t - i) / .5); tl.seek(a + t - i); c.style.transform = `scale(${1 + .05 * (1 - u) ** 3})` } } }
  } else window.__timelines = { ...(window.__timelines || {}), main: tl }
  window.PRONTO = true
}
comeca().catch(e => { console.error(e.stack || e); window.ERRO = String(e.stack || e) })
