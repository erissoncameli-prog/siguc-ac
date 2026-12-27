// Capa ilustrada dos estudos sem PDF liberado (prefixo pcp). Nada vem do PDF, que é obra dos autores: o desenho sai do assunto e do
// código do estudo, então muda de um para outro e é sempre o mesmo para o mesmo estudo. A capa verdadeira, quando existe, vence.
// Assunto novo = uma linha em PCP e um desenho em PCP_ARTE. Estudo com mais de um assunto usa o primeiro desta ordem.
const PCP = { // nome curto, fundo, traço, apoio, faixa do texto
  insetos: ['Insetos', '#F1DFC4', '#1C1512', '#D8432A', '#7A1C10'], aves: ['Aves', '#0F6A63', '#5FCDB8', '#EE8E35', '#0A423F'],
  mamiferos: ['Mamíferos', '#D8B987', '#6A4A27', '#C29E68', '#573C1D'], repteis: ['Anfíbios e répteis', '#E2BC36', '#2E2F14', '#A8C64B', '#5A4808'],
  bambu: ['Bambu', '#34410F', '#A9B84A', '#D6DC86', '#39460F'], plantas: ['Plantas', '#17492F', '#7FBF7A', '#B9DD9A', '#123A25'],
  aguas: ['Lagos e rios', '#1C5A4A', '#9AD3D8', '#5BA7B4', '#0F3E50'], manejo: ['Manejo da floresta', '#C98F55', '#7A4520', '#E3B782', '#532D12'],
  '': ['', '#CFE0D2', '#1F6B45', '#EEF4EC', '#123A26'],
}
const pcpAssunto = x => Object.keys(PCP).find(k => k && (x.assuntos || []).includes(k)) || ''
function pcpSorte(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const pcpN = v => v.toFixed(1), pcpSuave = p => { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = v => v.map(pcpN).join(' '); return 'M' + q(m(p.at(-1), p[0])) + p.map((a, i) => 'Q' + q(a) + ' ' + q(m(a, p[(i + 1) % p.length]))).join('') + 'Z' }
const PCP_ARTE = {
  // tronco cortado: os anéis de crescimento
  manejo(r, [, , l, s]) {
    const cx = 25 + r() * 70, cy = 20 + r() * 60, f = [r() * 6, r() * 6, r() * 6], g = [.05 + r() * .06, .03 + r() * .03, .015], n = 11; let R = 112, o = ''
    for (let i = 0; i < n; i++) { const p = [...Array(28)].map((_, k) => { const t = k / 28 * 6.283, q = R * (1 + g[0] * Math.sin(2 * t + f[0]) + g[1] * Math.sin(3 * t + f[1]) + g[2] * Math.sin(7 * t + f[2] + i * .3)); return [cx + q * Math.cos(t), cy + q * Math.sin(t) * .92] }); o += `<path d="${pcpSuave(p)}" fill="${i % 2 ? s : 'none'}" fill-opacity=".5" stroke="${l}" stroke-width="${pcpN(.8 + r() * 2)}"/>`; R -= 6 + r() * 7; if (R < 4) break }
    const a = r() * 6.283; return o + `<path d="M${pcpN(cx)} ${pcpN(cy)}L${pcpN(cx + 90 * Math.cos(a))} ${pcpN(cy + 90 * Math.sin(a))}" stroke="${l}" stroke-width="1.6"/><circle cx="${pcpN(cx)}" cy="${pcpN(cy)}" r="2.4" fill="${l}"/>`
  },
  // rio de meandros visto do alto, com um lago de meandro abandonado
  aguas(r, [, , l, s]) {
    const w = 1.45 + r() * .4, per = 84 + r() * 34, f = r() * 6.283, gira = -.6 + r() * 1.2, pts = []; let x = 0, y = 0
    for (let i = 0; i < 420; i++) { const t = gira + w * Math.sin(i / per * 6.283 + f); x += Math.cos(t) * 1.5; y += Math.sin(t) * 1.5; if (i % 5 === 0) pts.push([x, y]) }
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length, pt = pts.map(p => [p[0] - mx + 60, p[1] - my + 46]), d = 'M' + pt[0].map(pcpN).join(' ') + pt.slice(1, -1).map((p, i) => 'Q' + p.map(pcpN).join(' ') + ' ' + p.map((v, k) => pcpN((v + pt[i + 2][k]) / 2)).join(' ')).join('')
    const ox = 14 + r() * 92, oy = r() < .5 ? 10 + r() * 6 : 82 + r() * 6, q = 6 + r() * 3, a = Math.round(r() * 360)
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${s}" stroke-opacity=".38" stroke-width="19"/><path d="${d}" stroke="${l}" stroke-width="7"/><path d="M${pcpN(-q)} ${pcpN(q * .5)}A${pcpN(q)} ${pcpN(q)} 0 1 1 ${pcpN(q)} ${pcpN(q * .5)}" transform="translate(${pcpN(ox)} ${pcpN(oy)}) rotate(${a})" stroke="${l}" stroke-width="4"/></g>`
  },
  // folha de palmeira
  plantas(r, [, , l, s]) {
    const folha = (bx, by, ang, len, cor, op) => { let o = ''; const cur = -.5 + r(), n = 17; let x = bx, y = by, a = ang; for (let i = 0; i < n; i++) { const L = len * .52 * Math.sin((i + 2.2) / (n + 2.4) * 3.14) + 5; for (const e of [-1, 1]) { const t = a + e * (.95 - i * .025), ex = x + Math.cos(t) * L, ey = y + Math.sin(t) * L, px = Math.cos(t + 1.57) * 2.3, py = Math.sin(t + 1.57) * 2.3, hx = x + Math.cos(t) * L * .42, hy = y + Math.sin(t) * L * .42; o += `M${pcpN(x)} ${pcpN(y)}Q${pcpN(hx + px)} ${pcpN(hy + py)} ${pcpN(ex)} ${pcpN(ey)}Q${pcpN(hx - px)} ${pcpN(hy - py)} ${pcpN(x)} ${pcpN(y)}` } x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; a += cur * .09 } return `<path d="${o}" fill="${cor}" fill-opacity="${op}"/>` }
    const e = r() < .5, bx = e ? -6 : 126, a = e ? -.75 : -2.39; return folha(60 + (r() - .5) * 60, 112, -1.57 + (r() - .5) * .7, 118, l, .38) + folha(bx, 98 + r() * 12, a + (r() - .5) * .5, 138, s, 1)
  },
  // colmos de bambu com os nós
  bambu(r, [, , l, s]) { let x = -6, o = ''; while (x < 122) { const w = 7 + r() * 15, c = [l, s, '#7F9130', '#5F7122'][Math.floor(r() * 4)]; o += `<rect x="${pcpN(x)}" y="-2" width="${pcpN(w)}" height="100" fill="${c}"/><rect x="${pcpN(x + w * .7)}" y="-2" width="${pcpN(w * .3)}" height="100" fill="#1E2706" fill-opacity=".22"/>`; for (let y = r() * 40 - 6; y < 100; y += 26 + r() * 20) o += `<path d="M${pcpN(x - 1)} ${pcpN(y)}h${pcpN(w + 2)}" stroke="#26300A" stroke-width="2"/><path d="M${pcpN(x)} ${pcpN(y + 2.2)}h${pcpN(w)}" stroke="#F1F3C8" stroke-opacity=".7" stroke-width="1.2"/>`; x += w + (r() < .3 ? 5 + r() * 6 : 1.2) } return o },
  // penas abertas em leque
  aves(r, [, , l, s]) { const e = r() < .5, n = 8, g = 6 + r() * 7; return `<g transform="translate(${e ? 8 : 112} 108)${e ? '' : ' scale(-1 1)'}">` + [...Array(n)].map((_, i) => { const c = i % 3 === 1 ? s : l, L = 104 + r() * 20, w = 8 + r() * 3; return `<g transform="rotate(${pcpN(-8 + i * (72 + g) / n)})"><path d="M0 0C${pcpN(-w)} ${pcpN(-L * .4)} ${pcpN(-w * 1.15)} ${pcpN(-L * .85)} 0 ${pcpN(-L)}C${pcpN(w * 1.15)} ${pcpN(-L * .85)} ${pcpN(w)} ${pcpN(-L * .4)} 0 0Z" fill="${c}" stroke="#0A423F" stroke-width="1.6"/><path d="M0 0V${pcpN(-L + 5)}" stroke="#0A423F" stroke-width="1.1"/><circle cy="${pcpN(-L * .82)}" r="${pcpN(w * .42)}" fill="#0A423F"/></g>` }).join('') + '</g>' },
  // pele pintada
  repteis(r, [, , l, s]) { let o = ''; const p = 9 + r() * 3, f = r() * 6; for (let j = -1; j * p * .82 < 104; j++) for (let i = -1; i * p < 128; i++) { const x = i * p + (j % 2 ? p / 2 : 0) + (r() - .5) * 2.6, y = j * p * .82 + Math.sin(i * .5 + f) * 4, k = r(); if (k < .1) continue; const R = (k < .22 ? 3.9 : 2.3) + r() * 1.5; o += `<ellipse cx="${pcpN(x)}" cy="${pcpN(y)}" rx="${pcpN(R)}" ry="${pcpN(R * .78)}" fill="${k > .93 ? s : l}"/>` } return o },
  // rastro de pegadas na areia
  mamiferos(r, [, , l, s]) { const a = -.45 + r() * .9, o = []; const pe = (x, y, t, c, op) => `<g transform="translate(${pcpN(x)} ${pcpN(y)}) rotate(${pcpN(t)}) scale(1.28)" fill="${c}" fill-opacity="${op}"><path d="M0 -1C5 -1 8 4 7 8C6 11 3 10 0 10S-6 11 -7 8C-8 4 -5 -1 0 -1Z"/><ellipse cx="-8" cy="-3" rx="2.5" ry="3.7" transform="rotate(-24 -8 -3)"/><ellipse cx="-3" cy="-8" rx="2.6" ry="4"/><ellipse cx="3.4" cy="-8" rx="2.6" ry="4"/><ellipse cx="8.2" cy="-3" rx="2.5" ry="3.7" transform="rotate(24 8.2 -3)"/></g>`
    for (let i = 0; i < 5; i++) o.push(`<path d="M-4 ${pcpN(8 + i * 21)}q32 ${pcpN(-9 + r() * 6)} 64 0t64 0" fill="none" stroke="${s}" stroke-width="${pcpN(2 + r() * 2)}"/>`)
    for (let i = -1; i < 5; i++) { const y = 104 - i * 25, x = 60 + a * (52 - y) * .9 + (i % 2 ? 15 : -15); o.push(pe(x, y, a * -52 + (r() - .5) * 14, l, 1)) } return o.join('') },
  // asas abertas
  insetos(r, [, , l, s]) { const w = 40 + r() * 12, h = 34 + r() * 8, b = .5 + r() * .2, y = 48, asa = `<path d="M0 6C${pcpN(w * .3)} ${pcpN(-h * 1.1)} ${pcpN(w * 1.05)} ${pcpN(-h * 1.15)} ${pcpN(w)} ${pcpN(-h * .55)}C${pcpN(w * .95)} ${pcpN(-h * .1)} ${pcpN(w * .5)} 4 0 6Z" fill="${l}"/><path d="M0 6C${pcpN(w * .5)} 2 ${pcpN(w * .95)} ${pcpN(h * .25)} ${pcpN(w * .72)} ${pcpN(h * .8)}C${pcpN(w * .5)} ${pcpN(h * 1.25)} ${pcpN(w * .1)} ${pcpN(h * .7)} 0 6Z" fill="${l}"/><path d="M3 3C${pcpN(w * .25)} ${pcpN(-h * .7)} ${pcpN(w * b)} ${pcpN(-h * .85)} ${pcpN(w * b)} ${pcpN(-h * .5)}C${pcpN(w * b)} ${pcpN(-h * .1)} ${pcpN(w * .3)} 1 3 3Z" fill="${s}"/><path d="M4 9C${pcpN(w * .35)} 6 ${pcpN(w * .7)} ${pcpN(h * .3)} ${pcpN(w * .55)} ${pcpN(h * .66)}C${pcpN(w * .4)} ${pcpN(h * .95)} ${pcpN(w * .12)} ${pcpN(h * .6)} 4 9Z" fill="${s}"/><path d="M${pcpN(w * .7)} ${pcpN(-h * .82)}L${pcpN(w * .84)} ${pcpN(-h * .3)}" stroke="#FFF6E6" stroke-width="${pcpN(3 + r() * 3)}" stroke-linecap="round"/>${[0, 1, 2].map(i => `<circle cx="${pcpN(w * (.3 + i * .15))}" cy="${pcpN(h * (.84 - i * .1))}" r="1.5" fill="#FFF6E6"/>`).join('')}`
    return `<g transform="translate(60 ${y}) rotate(${pcpN(-10 + r() * 20)}) scale(1.02)">${asa}<g transform="scale(-1 1)">${asa}</g><path d="M0 -4V22" stroke="${l}" stroke-width="4.5" stroke-linecap="round"/><path d="M0 -5Q-3 -16 -11 -21M0 -5Q3 -16 11 -21" fill="none" stroke="${l}" stroke-width="1.3" stroke-linecap="round"/></g>` },
}
// sem assunto: a forma da unidade, em curvas de nível; a cor muda de um estudo para outro
const PCP_CHAO = [['#CFE0D2', '#EEF4EC', '#1F6B45'], ['#E7D9B8', '#F6EFDC', '#7A5A1E'], ['#C6DCE4', '#EAF4F7', '#1D5B73'], ['#E3CDBF', '#F6EAE2', '#8A3F22']]
function pcpUnidade(d, r) {
  const [f, s, l] = PCP_CHAO[Math.floor(r() * 4)], fundo = `<rect width="120" height="96" fill="${f}"/>`
  if (!d) return fundo
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), e = Math.max(...ys), k = Math.min(96 / (b - a), 74 / (e - c)), t = `translate(60 48) scale(${k.toFixed(3)}) translate(${pcpN(-(a + b) / 2)} ${pcpN(-(c + e) / 2)})`
  return fundo + `<g transform="${t}" stroke-linejoin="round">${[34, 25, 16, 8].map((w, i) => `<path d="${d}" fill="none" stroke="${i % 2 ? f : s}" stroke-width="${pcpN(w / k)}"/>`).join('')}<path d="${d}" fill="${l}"/></g>`
}
// Autores saem como no cadastro, cortados em duas linhas: abreviar por regra trocaria crédito de autor.
// forma = contorno da unidade (data/pesquisas/mapa.json), só para estudo sem assunto. Decorativa: quem usa leitor de tela já tem o título ao lado.
function pcpCapa(x, { grande = false, forma = '' } = {}) {
  const k = pcpAssunto(x), c = PCP[k], r = pcpSorte(x.id)
  const rot = c[0] || String(x.onde || '').split(',')[0].replace(/^(Floresta Estadual d[oae]|Parque Estadual|APA|ARIE)\s+/, '')
  return `<span class="pcp${grande ? ' pcp-g' : ''}" style="--f:${c[1]};--b:${c[4]}"><span class="pcp-arte"><svg viewBox="0 0 120 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${k ? PCP_ARTE[k](r, c) : pcpUnidade(forma, r)}</svg></span>
    <span class="pcp-txt">${grande ? `<b>${esc(x.titulo)}</b><small>${esc(x.autores)}</small>` : ''}<i>${esc(x.ano || '')}</i><em>${esc(rot)}</em></span></span>`
}
