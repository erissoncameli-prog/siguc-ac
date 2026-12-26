// Leitor de PDF em tela cheia, sem sair da página. lerPdf({ url, baixar, titulo }) resolve quando a pessoa fecha.
// Só desenha as páginas perto da tela (tese de 200 páginas não cabe na memória do celular) e solta as que ficaram longe.
window.lerPdf = async ({ url, baixar, titulo }) => {
  const pdfjs = await import('/js/vendor/pdfjs/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = '/js/vendor/pdfjs/pdf.worker.min.mjs'
  const doc = await pdfjs.getDocument({ url }).promise, p1 = (await doc.getPage(1)).getViewport({ scale: 1 })
  const d = document.createElement('dialog'); d.className = 'lp'; d.setAttribute('aria-label', 'Leitura do estudo')
  d.innerHTML = `<div class="lp-topo"><p class="lp-tit"></p><span class="lp-pag" role="status"></span><button type="button" class="btn btn-secondary" data-z="-1" aria-label="Diminuir a letra">A−</button><button type="button" class="btn btn-secondary" data-z="1" aria-label="Aumentar a letra">A+</button><a class="btn btn-secondary" data-baixar>Baixar</a><button type="button" class="btn btn-primary" data-fechar>Fechar</button></div><div class="lp-corpo" tabindex="0" aria-label="Páginas do estudo"></div>`
  const corpo = d.querySelector('.lp-corpo'), pag = d.querySelector('.lp-pag')
  d.querySelector('.lp-tit').textContent = titulo; d.querySelector('[data-baixar]').href = baixar
  const onde = document.querySelector('.portal') || document.body // dentro do .portal: é lá que valem as cores do tema
  onde.appendChild(d)
  d.showModal(); document.documentElement.style.overflow = 'hidden'
  let zoom = 1, larg = 0, atual = 1
  const folhas = [...Array(doc.numPages)].map((_, i) => { const f = document.createElement('div'); f.className = 'lp-folha'; f.dataset.n = i + 1; corpo.appendChild(f); return f })
  const medir = () => { larg = Math.round(Math.min(corpo.clientWidth - 16, 900) * zoom); folhas.forEach(f => { f.style.width = larg + 'px'; if (!f.dataset.r) f.style.height = larg * p1.height / p1.width + 'px' }) }
  async function pintar(f) {
    if (f.dataset.w === String(larg)) return
    const w = larg; f.dataset.w = w
    const pg = await doc.getPage(+f.dataset.n), v1 = pg.getViewport({ scale: 1 }), dens = Math.min(window.devicePixelRatio || 1, 2), v = pg.getViewport({ scale: w / v1.width * dens }), c = document.createElement('canvas')
    c.width = v.width; c.height = v.height; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Página ' + f.dataset.n)
    f.dataset.r = 1; f.style.height = w * v1.height / v1.width + 'px'
    try { await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise } catch (_) { delete f.dataset.w; return }
    if (f.dataset.w === String(w)) f.replaceChildren(c)
  }
  const perto = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) pintar(e.target); else { delete e.target.dataset.w; e.target.replaceChildren() } }), { root: corpo, rootMargin: '120% 0px' })
  const contar = () => { const m = corpo.scrollTop + corpo.clientHeight / 3; const f = folhas.findLast(x => x.offsetTop - corpo.offsetTop <= m) || folhas[0]; atual = +f.dataset.n; pag.textContent = `${atual} de ${doc.numPages}` }
  const refazer = () => { const n = atual; medir(); folhas[n - 1].scrollIntoView(); perto.disconnect(); folhas.forEach(f => perto.observe(f)) }
  medir(); folhas.forEach(f => perto.observe(f)); contar(); corpo.focus()
  corpo.addEventListener('scroll', contar, { passive: true })
  let t; const mudou = () => { clearTimeout(t); t = setTimeout(refazer, 200) }; addEventListener('resize', mudou)
  d.addEventListener('click', ev => { const z = ev.target.closest('[data-z]'); if (z) { zoom = Math.min(3, Math.max(0.6, zoom * (z.dataset.z > 0 ? 1.25 : 0.8))); refazer() } else if (ev.target.closest('[data-fechar]')) d.close() })
  await new Promise(ok => d.addEventListener('close', ok))
  removeEventListener('resize', mudou); perto.disconnect(); document.documentElement.style.overflow = ''; d.remove(); doc.destroy()
}
