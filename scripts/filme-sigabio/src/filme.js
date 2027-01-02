// "Sigabio: da floresta ao contrato" (1920 × 1080, 4 minutos). seek(t) desenha o instante t; grava.js percorre.
import { carregaTempo, carrega, lim, p, W, H, entra } from './base.js'
import * as MU from './mundo.js'
import { montaCenas } from './cenas.js'
;(async () => {
  const j = async f => (await fetch(f)).json(), T = await carregaTempo(), geo = await j('d/voo.json'), ucs = await j('d/ucs.json'), caixas = await j('t/caixas.json'), arvore = await j('d/setores.json')
  await carrega({ acre: 'a/acre.webp', ...Object.fromEntries(ucs.map((_, i) => ['uc' + i, `a/uc${i}.webp`])) }); await Promise.all([500, 600, 700].map(w => document.fonts.load(w + ' 40px "DM Sans"')))
  MU.preparaMundo(geo, ucs); const C = await montaCenas(T, caixas, arvore), leg = document.getElementById('leg'), ex = document.getElementById('exemplo'), preto = document.getElementById('preto'), cima = document.getElementById('cima').getContext('2d'); let dita = null, modo = 1
  await Promise.all([...document.images].map(i => i.decode().catch(() => console.error('sem imagem ' + i.src))))
  const todos = [...document.querySelectorAll('#palco>*,#letras>*')], seek = t => { todos.forEach(e => { e.style.visibility = 'hidden' })
    MU.mundo(t); cima.clearRect(0, 0, W, H); let e = 0; for (const c of C) { const v = c(t, cima) || 0; if (Math.abs(v) > Math.abs(e)) e = v }
    if (e && Math.sign(e) !== modo) { modo = Math.sign(e); ex.textContent = modo > 0 ? 'Telas reais, com dados de exemplo' : 'Ilustração, com dados de exemplo' } ex.style.opacity = Math.abs(e); const l = T.leg.find(q => t >= q[0] && t < q[1]), x = l ? `<span>${l[2]}</span>` : ''; if (x !== dita) leg.innerHTML = dita = x
    preto.style.opacity = Math.max(1 - p(t, 0, 1.4), p(t, T.dur - .9, T.dur - .05, entra))
  }
  window.__timelines = { main: { seek } }; seek(0); window.PRONTO = true
})().catch(e => { window.ERRO = e.message; console.error(e) })
