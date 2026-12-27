// O voo da página pública de pesquisas (prefixo pv): do Acre visto do espaço à pupila de uma perereca, conforme a rolagem.
// Um canvas só, preso na tela, atrás dos textos (que são HTML comum). Sem biblioteca e sem depender de animação do CSS: vale em todo navegador.
//   satélite: três imagens no mesmo sistema de coordenadas (km, data/pesquisas/voo.json); a mais fina entra quando a vista chega perto
//   fotos: a seguinte aparece por uma abertura na anterior, que continua se aproximando
//   fim: a pupila se dilata até ocupar a tela e as capas dos estudos passam ao lado
// Só baixa imagem quando o voo aparece na tela (quem chega por um link de estudo ou de filtro não baixa nada).
// "Menos movimento" no aparelho = cada parada é uma cena parada. Imagens e contornos: scripts/pesquisas_voo.py.
const pvGeo = fetch('../data/pesquisas/voo.json').then(r => r.json())
const pvForma = g => Object.fromEntries(Object.entries(g.ucs).map(([n, [, , p]]) => { let d = ''; for (let i = 0; i < p.length; i += 2) d += (i ? 'L' : 'M') + p[i] + ' ' + -p[i + 1]; return [n, d + 'Z'] }))   // contorno para a capa ilustrada
const pvLonge = 1.6   // mais que isso (em telas), o salto até a lista é direto, sem rolar pelo voo inteiro
const PV = (() => {
  const raiz = $('pv'), palco = $('pv-palco'), tela = $('pv-tela'), g = tela.getContext('2d', { alpha: false }), rot = $('pv-rot'), trilha = $('pv-trilha'), portal = document.querySelector('.portal')
  const calmo = matchMedia('(prefers-reduced-motion: reduce)'), CHAO = '#050f0a', LIMA = '#c9e265', CLARO = '#f6f4ec', secs = [...raiz.querySelectorAll('.pv-p')]
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, suave = t => t * t * t * (t * (t * 6 - 15) + 10), entre = (v, a, b) => suave(lim((v - a) / (b - a)))
  // foco = o bicho; passa = por onde a foto seguinte aparece (frações da foto); perto = quanto se aproxima
  const FOTOS = [
    { arq: 'mata', foco: [.5, .45], z: 1.12, passa: [.53, .47], perto: 5 },
    { arq: 'sagui', foco: [.31, .29], z: 1.06, passa: [.56, .17], perto: 5 },
    { arq: 'borboleta', foco: [.47, .46], z: 1.2, passa: [.56, .43], perto: 7 },
    { arq: 'kambo', foco: [.621, .2345], z: 1.35, passa: [.621, .2345], perto: 5 },
  ]
  // para onde vai a etiqueta de cada unidade, em px a partir do ponto; unidade nova cai no padrão
  const ETIQUETA = { 'Parque Estadual Chandless': [-54, 34], 'Floresta Estadual do Antimary': [40, -46], 'APA Igarapé São Francisco': [-64, 62], 'APA Lago do Amapá': [50, 44], 'Floresta Estadual do Rio Gregório': [44, 34], 'Floresta Estadual do Mogno': [34, -44], 'Floresta Estadual do Rio Liberdade': [-30, 62], 'ARIE Japiim-Pentecoste': [36, 44], 'Floresta Estadual do Afluente': [44, -40] }
  const CHANDLESS = 'Parque Estadual Chandless', curto = n => n.replace(/^(Floresta Estadual d[oae]|Parque Estadual|APA|ARIE)\s+/, ''), im = {}, folha = document.createElement('canvas'), fg = folha.getContext('2d')
  let vw = 0, vh = 0, dpr = 1, largo = true, tops = [], alts = [], cur = -1, viva = false, antes = 0, cena = -1, geo = null, cams = [], ucs = [], bot = [], capas = [], buraco = null, pediu = false, contaUC = null, listaCapas = null

  const carrega = n => new Promise(ok => { const i = new Image(); i.onload = async () => { try { await i.decode() } catch (_) { /* desenha assim mesmo */ } im[n] = i; pede(); ok() }; i.onerror = () => ok(); i.src = `../data/pesquisas/voo/${n}${vw * dpr <= 1100 || navigator.connection?.saveData ? '-m' : ''}.webp` })
  function mede() {
    vw = palco.clientWidth; vh = palco.clientHeight; if (!vw) return
    dpr = Math.min(devicePixelRatio || 1, vw > 1100 ? 1.5 : 2); largo = vw > vh && vw > 900
    const W = Math.round(vw * dpr), H = Math.round(vh * dpr)   // mudar o tamanho apaga o canvas: só quando mudou mesmo (no celular, a barra do navegador que some também avisa)
    if (tela.width !== W || tela.height !== H) { tela.width = folha.width = W; tela.height = folha.height = H }
    const b = raiz.getBoundingClientRect().top + scrollY; tops = secs.map(s => s.offsetTop + b); alts = secs.map(s => s.offsetHeight)
    if (geo) cameras(); cur = -1; pede()
  }
  // câmera de satélite: tela = k * km + o (o eixo y é invertido)
  function cameras() {
    const [x0, y0, x1, y1] = geo.acre, L = x1 - x0, A = y1 - y0, cam = (k, x, y, px, py) => ({ k, x: px - k * x, y: py + k * y }), tx = largo ? .66 : .5, ty = largo ? .5 : .33, ch = geo.ucs[CHANDLESS], [lx, ly] = geo.lago
    const k0 = largo ? Math.min(.83 * vw / L, .86 * vh / A) : .97 * vw / L, k1 = largo ? Math.min(.88 * vw / L, .88 * vh / A) : 1.06 * vw / L, kr = Math.max(vw / 21, vh / 15), no = (k, f) => largo ? cam(k, x1, y1, vw * .985, vh * f) : cam(k, (x0 + x1) / 2, y1, vw / 2, vh * f)
    cams = [no(k0, largo ? .11 : .15), no(k1, largo ? .1 : .17), cam(Math.max(vw / 215, vh / 150), ch[0], ch[1], vw * tx, vh * ty), cam(kr, lx, ly, vw * tx, vh * ty), cam(kr * 7, lx, ly, vw * tx, vh * ty)]
  }
  function voa(a, b, t) { // aproxima em torno do ponto que não sai do lugar entre as duas câmeras
    if (Math.abs(a.k / b.k - 1) < .001) return { k: a.k, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) }
    const k = a.k * (b.k / a.k) ** t, r = (k - a.k) / (b.k - a.k); return { k, x: mix(a.x, b.x, r), y: mix(a.y, b.y, r) }
  }
  function satelite(c, v) {
    const m = Math.max(vw, vh) / c.k, poe = (n, al) => { const i = im[n]; if (!i || al <= 0) return; const [cx, cy, l, a] = geo.nivel[n]; g.globalAlpha = al; g.drawImage(i, c.k * (cx - l / 2) + c.x, -c.k * (cy + a / 2) + c.y, l * c.k, a * c.k); g.globalAlpha = 1 }
    poe('acre', 1); poe('parque', 1 - entre(m, 260, 420)); poe('rio', 1 - entre(m, 45, 80)); if (v > 0) contornos(c, v, vw / c.k)
  }
  function contornos(c, v, km) {
    const perto = 1 - entre(km, 240, 520), some = entre(km, 34, 110)
    for (const [n] of ucs) {
      const eu = n === CHANDLESS, al = v * (eu ? some : 1 - perto), p = geo.ucs[n][2]; if (al <= .01) continue
      g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](c.k * p[i] + c.x, -c.k * p[i + 1] + c.y); g.closePath()
      g.globalAlpha = al * (eu ? .2 * (1 - perto) + .05 : .24); g.fillStyle = LIMA; g.fill(); g.globalAlpha = al; g.strokeStyle = LIMA; g.lineWidth = eu ? 1.5 + perto * 1.5 : 1.5; g.lineJoin = 'round'; g.stroke()
    }
    g.globalAlpha = 1
  }
  function rotulos(c, v) {
    rot.style.visibility = v > .02 ? '' : 'hidden'; if (v <= .02) return
    const f = vw > 700 ? 1 : .42
    ucs.forEach(([n], i) => { const [dx, dy] = ETIQUETA[n] || [44, 40], [x, y] = geo.ucs[n], px = c.k * x + c.x, py = -c.k * y + c.y, b = bot[i], w = b.offsetWidth, h = b.offsetHeight, qx = px + dx * f, qy = py + dy * f
      g.globalAlpha = v; g.strokeStyle = g.fillStyle = CLARO; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); g.beginPath(); g.arc(px, py, 3.5, 0, 7); g.fill(); g.globalAlpha = 1
      b.style.transform = `translate(${lim(dx > 0 ? qx - 16 : qx - w + 16, 4, vw - w - 4).toFixed(1)}px,${(qy - h / 2).toFixed(1)}px)`; b.style.opacity = v })
  }
  // foto: escala que cobre a tela, com o foco no ponto pedido e sem deixar borda à mostra
  const pose = (i, f, z, px, py) => { const s = Math.max(vw / i.width, vh / i.height) * z; return { s, x: lim(px - f[0] * i.width * s, vw - i.width * s, 0), y: lim(py - f[1] * i.height * s, vh - i.height * s, 0) } }
  const poe = (ctx, i, p) => ctx.drawImage(i, p.x, p.y, i.width * p.s, i.height * p.s), meio = () => [vw * (largo ? .68 : .5), vh * (largo ? .46 : .32)]
  const repouso = j => pose(im[FOTOS[j].arq], FOTOS[j].foco, FOTOS[j].z, ...meio())
  function chega(j, t) { // a foto j enquanto se aproxima do ponto de passagem
    const F = FOTOS[j], i = im[F.arq], a = repouso(j), s = a.s * F.perto ** t, r = suave(lim(t * 1.25)), cx = mix(a.x + F.passa[0] * i.width * a.s, vw * (largo ? .62 : .5), r), cy = mix(a.y + F.passa[1] * i.height * a.s, vh * (largo ? .48 : .36), r)
    return { s, cx, cy, x: lim(cx - F.passa[0] * i.width * s, vw - i.width * s, 0), y: lim(cy - F.passa[1] * i.height * s, vh - i.height * s, 0) }
  }
  function clareira() { // abertura de contorno irregular, como uma falha na copa
    const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i / n * 2 - 1, b = j / n * 2 - 1, th = Math.atan2(b, a), r = Math.hypot(a, b) / (.86 + .05 * Math.sin(th * 5 + 1) + .035 * Math.sin(th * 9 + 2.4) + .022 * Math.sin(th * 17) + .014 * Math.sin(th * 31 + 1)); d.data[(j * n + i) * 4 + 3] = 255 * (1 - suave(lim((r - .74) / .26))) }
    x.putImageData(d, 0, 0); return c
  }
  function abre(j, t, cx, cy) { // a foto j vista pela abertura; t = quanto já abriu
    const F = FOTOS[j], i = im[F.arq]; if (!i || t <= 0) return
    if (t >= 1) return poe(g, i, repouso(j))
    const [mx, my] = meio(), R = Math.hypot(vw, vh) * 1.55 * t ** 1.9 + 4
    fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, vw, vh); poe(fg, i, pose(i, F.foco, F.z * mix(.87, 1, t), mix(cx, mx, t), mix(cy, my, t)))
    if (t < .8) { fg.fillStyle = `rgba(5,15,10,${.55 * (1 - t / .8)})`; fg.fillRect(0, 0, vw, vh) }
    fg.globalCompositeOperation = 'destination-in'; fg.drawImage(buraco ||= clareira(), cx - R, cy - R, 2 * R, 2 * R); g.drawImage(folha, 0, 0, vw, vh)
  }
  function pupila(p, t) { // dilata a pupila da foto até ocupar a tela
    const i = im.kambo, x = p.x + .6212 * i.width * p.s, y = p.y + .2345 * i.height * p.s, e = entre(t, .32, .98), D = Math.hypot(vw, vh), f0 = i.width / 2048, a = mix(35 * p.s * f0, D * 1.9, e ** 2.2), b = mix(7.5 * p.s * f0, D * 1.5, e ** 2)
    g.fillStyle = CHAO; for (const [f, al] of [[1 + .1 * (1 - e), .3], [1 + .05 * (1 - e), .45], [1, 1]]) { g.globalAlpha = al * lim(t * 6); g.beginPath(); g.moveTo(x, y - a * f); g.quadraticCurveTo(x + b * 2 * f, y, x, y + a * f); g.quadraticCurveTo(x - b * 2 * f, y, x, y - a * f); g.fill() }
    g.globalAlpha = 1; return [x, y, e]
  }
  function tunel(u, cx, cy) { // as capas vêm de longe e passam ao lado; o centro fica livre para o número
    const n = capas.length, F = Math.max(vw, vh) * .5, fim = 5.2; if (!n) return
    for (let i = n - 1; i >= 0; i--) {
      const z = i / n * fim + .5 - u * (fim + .2); if (z < .1 || z > 3.4) continue
      const a = i * 2.39996, r = .95 + (i * .618 % 1) * .7, e = F / z, w = .26 * e, h = w * 4 / 3, x = cx + Math.cos(a) * r * e * (largo ? 1.25 : .8), y = cy + Math.sin(a) * r * e * (largo ? .85 : 1.2)
      if (x + w < 0 || x - w > vw || y + h < 0 || y - h > vh) continue
      g.globalAlpha = lim((3.4 - z) / 1.6) * lim((z - .1) / .25); g.drawImage(capas[i], x - w / 2, y - h / 2, w, h)
    }
    const d = g.createRadialGradient(0, 0, 0, 0, 0, 1); d.addColorStop(0, 'rgba(5,15,10,.96)'); d.addColorStop(.55, 'rgba(5,15,10,.8)'); d.addColorStop(1, 'rgba(5,15,10,0)')
    g.save(); g.translate(vw / 2, vh * .53); g.scale(vw * (largo ? .36 : .62), vh * (largo ? .52 : .3)); g.globalAlpha = lim((u + .12) * 8); g.fillStyle = d; g.fillRect(-1, -1, 2, 2); g.restore()
  }
  function desenha(y) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = CHAO; g.fillRect(0, 0, vw, vh)
    const parado = calmo.matches; let i = 0; while (i < secs.length - 1 && y + (parado ? vh / 2 : 0) >= tops[i + 1]) i++
    const s = lim((y - tops[i]) / alts[i]), h0 = (alts[i] - vh) / alts[i] * .42, t = parado ? 0 : lim((s - h0) / (1 - h0)); let veu = 1
    if (geo && i <= 3) {
      const c = voa(cams[i], cams[i + 1], suave(t) * .55 + t * .45), v = i === 0 ? entre(t, .35, .95) : 1
      satelite(c, v); rotulos(c, i === 0 ? entre(t, .6, 1) : i === 1 ? 1 - entre(t, .08, .3) : 0); if (i === 3) abre(0, lim((t - .42) / .58), vw * (largo ? .66 : .5), vh * (largo ? .5 : .33))
    } else {
      rotulos(null, 0); const j = i - 4, F = j >= 0 && j < 4 && im[FOTOS[j].arq]
      if (F) { const p = chega(j, t); poe(g, F, p); if (j < 3) abre(j + 1, lim((t - .28) / .72), p.cx, p.cy); else { const [px, py, e] = pupila(p, t); veu = 1 - e; if (t > .7) tunel((t - 1) * .3, mix(px, vw / 2, e), mix(py, vh / 2, e)) } } else if (i === 8) { veu = 0; if (!parado) tunel(s / .92, vw / 2, vh / 2) }
    }
    const dir = i === 5 ? 1 - entre(t, .3, .7) : i === 4 ? entre(t, .55, 1) : 0
    palco.style.setProperty('--e', (veu * (1 - dir)).toFixed(3)); palco.style.setProperty('--d', (veu * dir).toFixed(3)); trilha.classList.toggle('sai', y > tops[8] + vh * .75)
    secs.forEach((x, k) => { const d = (tops[k] - y) / vh, f = (y - (tops[k] + alts[k] - vh)) / vh; if (d < 1.1 && f < 1.1) x.firstElementChild.firstElementChild.style.opacity = parado ? '' : lim(d > 0 ? 1 - d * 1.9 : f > 0 && k < 8 ? 1 - f * 3 : 1).toFixed(3) })
    if (cena !== i) { cena = i; trilha.querySelectorAll('a').forEach((a, k) => k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')) }
  }
  const noVoo = () => !!vw && raiz.offsetHeight > 0 && scrollY < tops[8] + alts[8] - 90
  function quadro(agora) {
    const dt = Math.min(.05, (agora - antes) / 1000 || .016), alvo = scrollY; antes = agora
    cur = cur < 0 || Math.abs(alvo - cur) > vh * 5 || calmo.matches ? alvo : cur + (alvo - cur) * (1 - Math.exp(-dt * 11)); if (Math.abs(alvo - cur) < .3) cur = alvo
    portal.classList.toggle('pv-sobre', noVoo()); if (vw && raiz.offsetHeight && cur < tops[8] + alts[8] + 50) desenha(cur)
    if (cur !== alvo) requestAnimationFrame(quadro); else viva = false
  }
  function pede() { if (!viva) { viva = true; antes = performance.now(); requestAnimationFrame(quadro) } }
  function etiquetas() { // as unidades com estudos e contorno conhecido, da que tem mais para a que tem menos
    if (!geo || !contaUC) return
    ucs = contaUC.filter(u => u.n && geo.ucs[u.nome]).map(u => [u.nome, u.n, u.id])
    rot.innerHTML = ucs.map(([n, q, id]) => `<button type="button" tabindex="-1" data-uc="${esc(id)}"><b>${q}</b><span>${esc(curto(n))}</span></button>`).join(''); bot = [...rot.children]; cur = -1; pede()
  }
  async function pintaCapas() { // capas em imagem, para o canvas
    if (!listaCapas || capas.length || !im.kambo || calmo.matches) return
    const l = listaCapas; listaCapas = null; await document.fonts?.load('700 40px "DM Sans"').catch(() => {})
    for (const x of l) {
      const k = pcpAssunto(x), c = PCP[k], arte = k ? PCP_ARTE[k](pcpSorte(x.id), c) : pcpUnidade(x.forma, pcpSorte(x.id)), i = new Image()
      i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="248" viewBox="0 0 120 96" preserveAspectRatio="xMidYMid slice">${arte}</svg>`)
      try { await i.decode() } catch (_) { continue }
      const q = document.createElement('canvas'), z = q.getContext('2d'); q.width = 240; q.height = 320; z.beginPath(); z.roundRect ? z.roundRect(0, 0, 240, 320, 12) : z.rect(0, 0, 240, 320); z.clip()
      z.fillStyle = c[1]; z.fillRect(0, 0, 240, 236); z.drawImage(i, 0, -6, 240, 248); z.fillStyle = c[4]; z.fillRect(0, 236, 240, 84); z.fillStyle = '#fff'; z.font = '700 40px "DM Sans", sans-serif'; z.fillText(x.ano || '', 16, 278); z.font = '600 18px "DM Sans", sans-serif'; z.fillText(c[0] || curto(String(x.onde || '').split(',')[0]), 16, 303, 212); capas.push(q)
    }
    raiz.dataset.capas = capas.length; pede()
  }
  async function monta() { // na primeira vez que o voo aparece na tela
    if (pediu) return; pediu = true
    try { geo = await pvGeo } catch (_) { return }   // sem o arquivo, ficam os textos e a busca
    mede(); etiquetas(); await carrega('acre'); await carrega('parque'); await Promise.all(['rio', ...FOTOS.map(f => f.arq)].map(carrega)); raiz.dataset.pronto = Object.keys(im).length; pintaCapas()
  }
  trilha.innerHTML = '<ol>' + secs.map(s => `<li><a href="#${s.id}"><span>${s.dataset.n}</span></a></li>`).join('') + '</ol>'
  const olha = () => new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) monta() }, { rootMargin: '-2px' }).observe(raiz), direto = /[?&](estudo|q|uc|assunto|tipo)=/.test(location.search)
  if (direto) $('pp').classList.add('pp-espera'); else olha()   // link de estudo ou de filtro: o voo só volta depois que a lista estiver no lugar
  mede(); new ResizeObserver(mede).observe(raiz)
  addEventListener('scroll', pede, { passive: true }); addEventListener('resize', mede); calmo.addEventListener('change', mede)
  return { refaz: mede, solta() { $('pp').classList.remove('pp-espera'); if (direto) requestAnimationFrame(() => requestAnimationFrame(olha)) }, dados(porUC, estudos) { contaUC = porUC; listaCapas = estudos; etiquetas(); pintaCapas() } }
})()
