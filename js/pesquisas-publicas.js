// Banco público de pesquisas: estudos do acervo + pesquisas autorizadas (pesquisa_banco_publico, migration 404).
// Busca em memória, sem acento. O filtro vai para o endereço, para poder copiar o link. ?estudo=<id> mostra um estudo só.
// Fotos e mapa só escolhem um filtro da lista: assunto novo = PP_ASSUNTO, js/pesquisa-capas.js, js/pesquisa-acervo.js (PAC_ASSUNTO) e a trava do banco (migration 428).
const PP_ASSUNTO = {
  mamiferos: ['Mamíferos', 'macaco', 'Macaco-de-cheiro numa árvore'], aves: ['Aves', 'ariramba', 'Ariramba, ave verde de bico longo'],
  repteis: ['Anfíbios e répteis', 'anolis', 'Lagarto amarelo e verde'], insetos: ['Insetos', 'panacea', 'Borboleta de asas vermelhas e pretas'],
  plantas: ['Palmeiras e outras plantas', 'jarina', 'Jarina, palmeira da floresta'], bambu: ['Bambu', 'taboca', 'Taboca, o bambu nativo do Acre'],
  aguas: ['Lagos e rios', 'capivara', 'Capivara no capim'], manejo: ['Manejo da floresta', 'cupuacu', 'Fruto do cupuaçu'],
}
// "Comece por aqui": só aparece o que está na lista e com o texto completo aberto.
const PP_COMECE = [
  ['d63ce5e5-1969-4ec1-a08e-cab9c4f04916', 'kambo', 'Perereca verde grande sobre um galho', 'Quais anfíbios e répteis vivem perto e longe dos rios no Parque Chandless?', 'Em português'],
  ['cd0cfef2-8d91-427b-9f9b-aeef3cf07fa0', 'cutiara', 'Cutiara, um roedor pequeno, na areia', 'Que mamíferos vivem no Parque Chandless?', 'Em inglês'],
  ['73802582-f705-404e-9d9f-a026adf05e8d', 'mata', 'Interior de floresta com bambu', 'O manejo dá certo numa floresta cheia de bambu?', 'Em inglês'],
]
;(async () => {
  const PAG = 30
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const falhou = () => { $('pp-resumo').textContent = ''; $('pp-conta').textContent = 'Não foi possível carregar agora. Tente de novo em alguns minutos.' }
  let d, n = PAG
  try { await ptPronto; const r = await db.rpc('pesquisa_banco_publico'); if (r.error || !r.data) throw r.error; d = r.data } catch (_) { return falhou() }
  const nome = Object.fromEntries((d.ucs || []).map(u => [u.id, u.nome]))
  const itens = [...(d.pesquisas || []).map(p => ({ ...p, k: 'pesquisa' })), ...(d.estudos || []).map(e => ({ ...e, k: 'estudo' }))]
    .map(x => ({ ...x, onde: (x.ucs || []).map(u => nome[u]).filter(Boolean).join(', ') })).map(x => ({ ...x, t: norm([x.titulo, x.autores, x.instituicao, x.resumo, x.referencia, x.onde, x.ano, ...(x.assuntos || []).map(a => PP_ASSUNTO[a]?.[0])].join(' ')) }))
    .sort((a, b) => (b.ano || 0) - (a.ano || 0))
  $('pp-uc').insertAdjacentHTML('beforeend', (d.ucs || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join(''))
  $('pp-assunto').insertAdjacentHTML('beforeend', Object.entries(PP_ASSUNTO).map(([k, [r]]) => `<option value="${k}">${r}</option>`).join(''))
  const q0 = new URLSearchParams(location.search)
  $('pp-q').value = q0.get('q') || ''; $('pp-uc').value = nome[q0.get('uc')] ? q0.get('uc') : ''; $('pp-tipo').value = ['estudo', 'pesquisa', 'aberto'].includes(q0.get('tipo')) ? q0.get('tipo') : ''
  $('pp-assunto').value = PP_ASSUNTO[q0.get('assunto')] ? q0.get('assunto') : ''
  let so = itens.some(x => x.id === q0.get('estudo')) ? q0.get('estudo') : null
  if (d.email) $('pp-direitos').insertAdjacentHTML('beforeend', ` Achou um erro ou é autor e quer liberar o seu texto? <a href="mailto:${esc(encodeURIComponent(d.email))}">Escreva para a SEMA/AC</a>.`)
  const LER = { aberto: 'Ler o estudo', resumo: 'Ver o resumo', restrito: 'Ver na revista' }
  const ponto = s => (s = String(s || '').trim(), !s || /[.!?]$/.test(s) ? s : s + '.')
  const citacao = x => [ponto(x.autores), ponto(x.titulo), ponto(x.referencia || x.ano), x.link && 'Disponível em: ' + x.link].filter(Boolean).join(' ')
  const pedido = x => `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent('Pedido de estudo: ' + x.titulo.slice(0, 90))}&body=${encodeURIComponent('Gostaria de ler este estudo:\n\n' + citacao(x) + '\n\nMeu nome:\nPara que vou usar:')}`
  const LIC = { 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', 'dominio-publico': 'domínio público' }
  const direito = p => p.motivo === 'licenca' ? 'Licença ' + LIC[p.licenca] : p.motivo === 'sema' ? 'Documento da SEMA/AC' : 'Publicado com autorização do autor'
  const mb = b => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB')
  let forma = {} // contorno das unidades, chega com o mapa
  const capas = {} // link da primeira página, só de estudo com PDF no site
  const fora = '<span class="pp-oculto"> (abre em outra aba)</span>'
  function acoes(x) { // um botão que decide; o resto é texto
    const pedir = x.acesso !== 'aberto' && !x.pdf && d.email && esc(pedido(x)), id = esc(x.id), l = []
    if (x.pdf) l.push(`<button type="button" class="btn btn-primary" data-ler="${id}">Ler aqui</button><button type="button" class="pp-leve" data-baixar="${id}">Baixar PDF (${mb(x.pdf.tamanho)})</button>`)
    if (x.link) l.push(`<a class="${x.pdf ? 'pp-leve' : 'btn btn-' + (x.acesso === 'aberto' ? 'primary' : 'secondary')}" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${x.pdf ? 'Página do estudo' : LER[x.acesso] || 'Ver a página'}${fora}</a>`)
    if (pedir) l.push(`<a class="${x.link ? 'pp-leve' : 'btn btn-secondary'}" href="${pedir}">Pedir à SEMA/AC</a>`)
    return l.join('') + `<button type="button" class="pp-leve" data-cita="${id}">Copiar citação</button>`
  }
  const estudo = x => { const corpo = `<div class="pp-linha"><div><p class="pp-tit"><a href="?estudo=${esc(x.id)}" data-so="${esc(x.id)}">${esc(x.titulo)}</a></p><p class="pp-meta">${esc(x.autores)}</p>${x.referencia ? `<p class="pp-meta">${esc(x.referencia)}</p>` : ''}
      <p class="pp-meta">Estudo publicado${x.ano ? ' em ' + x.ano : ''} · ${esc(x.onde)}${x.acesso === 'restrito' && !x.pdf ? ' · acesso restrito na revista' : ''}</p>${x.pdf ? `<p class="pp-meta">${esc(direito(x.pdf))}</p>` : x.acesso === 'aberto' ? '' : `<p class="pp-nota">Não encontramos o texto completo aberto na internet. ${d.email ? 'Peça ao autor ou à SEMA/AC.' : 'Peça ao autor.'}</p>`}</div>
      <div class="pp-acoes">${acoes(x)}</div></div>`
    return x.pdf?.capa ? `<li class="pp-com-capa"><button type="button" class="pp-capa" data-ler="${esc(x.id)}" aria-label="Ler aqui: ${esc(x.titulo)}"><img data-capa="${esc(x.id)}" alt=""></button>${corpo}</li>`
      : `<li class="pp-com-capa pp-ilus"><a class="pp-capa" href="?estudo=${esc(x.id)}" data-so="${esc(x.id)}" tabindex="-1" aria-hidden="true">${pcpCapa(x, { grande: !!so, forma: forma[nome[(x.ucs || [])[0]]]?.d })}</a>${corpo}</li>` }
  async function porCapas() {
    const imgs = [...document.querySelectorAll('#pp-lista [data-capa]')], falta = imgs.map(i => i.dataset.capa).filter(id => !(id in capas))
    for (let i = 0; i < falta.length; i += 60) { const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { capas: falta.slice(i, i + 60) } }).catch(() => ({})); Object.assign(capas, data?.capas) }
    imgs.forEach(i => { if (capas[i.dataset.capa]) i.src = capas[i.dataset.capa] })
  }
  const leAqui = x => x.acesso === 'aberto' || !!x.pdf || !!x.relatorio
  // vai até a lista e põe o foco no título dela, para quem usa teclado ou leitor de tela
  function irLista() { const h = $('pp-titulo'); h.focus({ preventScroll: true }); $('pp-estudos').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  function escolher(f, ir = true) { $('pp-q').value = f.q || ''; $('pp-uc').value = f.uc || ''; $('pp-assunto').value = f.as || ''; $('pp-tipo').value = ''; so = null; n = PAG; desenhar(); if (ir) irLista() }
  function montarFotos() {
    const est = itens.filter(x => x.k === 'estudo'), num = k => est.filter(x => (x.assuntos || []).includes(k)).length, foto = (f, alt) => `<span class="pp-foto"><img src="../data/pesquisas/${f}.webp" alt="${alt}" loading="lazy"></span>`
    const temas = Object.entries(PP_ASSUNTO).filter(([k]) => num(k))
    $('pp-temas').innerHTML = temas.map(([k, [r, f, alt]]) => `<button type="button" data-as="${k}">${foto(f, alt)}<b>${r}</b><small>${num(k)} ${num(k) === 1 ? 'estudo' : 'estudos'}</small></button>`).join(''); $('pp-assuntos').hidden = !temas.length
    const dest = PP_COMECE.filter(([id]) => est.some(x => x.id === id && leAqui(x)))
    $('pp-destaques').innerHTML = dest.map(([id, f, alt, per, ling]) => { const x = est.find(y => y.id === id); return `<a href="?estudo=${id}" data-so="${id}">${foto(f, alt)}<span><b>${per}</b><small>${esc(x.titulo)}, ${x.ano}. ${ling}</small><i>Ver este estudo</i></span></a>` }).join(''); $('pp-comece').hidden = !dest.length
  }
  async function montarMapa() { // --i (ordem) e --p (tamanho) alimentam css/pesquisas-movimento.css
    const l = (d.ucs || []).map(u => ({ ...u, n: itens.filter(x => x.k === 'estudo' && (x.ucs || []).includes(u.id)).length })).filter(u => u.n).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome))
    if (!l.length) return
    $('pp-ucs').innerHTML = l.map(u => `<button type="button" style="--p:${(u.n / l[0].n).toFixed(3)}" data-uc="${esc(u.id)}">${esc(u.nome)}<b>${u.n}</b></button>`).join(''); $('pp-onde').hidden = false
    try { // sem o desenho, a relação ao lado basta
      const m = await (await fetch('../data/pesquisas/mapa.json')).json(), c = l.filter(u => m.ucs[u.nome]); forma = m.ucs
      if (c.length) $('pp-mapa').innerHTML = `<svg viewBox="-6 -6 772 ${m.altura + 12}" role="img" aria-label="Mapa do Acre com o número de estudos em cada unidade. Os números estão na relação de unidades."><path class="pp-m-ac" pathLength="1" d="${m.acre}"/>${c.map((u, i) => `<path class="pp-m-uc" style="--i:${i}" data-uc="${esc(u.id)}" d="${m.ucs[u.nome].d}"/>`).join('')}${c.map((u, i) => `<circle class="pp-m-b" style="--i:${i}" data-uc="${esc(u.id)}" cx="${m.ucs[u.nome].x}" cy="${m.ucs[u.nome].y}" r="${(5 + Math.sqrt(u.n) * 2.4).toFixed(1)}"><title>${esc(u.nome)}: ${u.n}</title></circle>`).join('')}</svg>`
    } catch (_) { /* idem */ }
    desenhar()
  }
  function desenhar() {
    const q = $('pp-q').value.trim(), uc = $('pp-uc').value, tipo = $('pp-tipo').value, as = $('pp-assunto').value, pal = norm(q).split(/\s+/).filter(Boolean)
    const l = itens.filter(x => so ? x.id === so : (!uc || (x.ucs || []).includes(uc)) && (!as || (x.assuntos || []).includes(as)) && (!tipo || (tipo === 'aberto' ? leAqui(x) : x.k === tipo)) && pal.every(p => x.t.includes(p)))
    const abertos = l.filter(leAqui).length
    $('pp').classList.toggle('pp-um', !!so); $('pp-titulo').textContent = so ? 'Estudo' : as && !uc && !q ? PP_ASSUNTO[as][0] : uc && !as && !q ? nome[uc] : q || uc || as || tipo ? 'Resultado da busca' : 'Todos os estudos'
    $('pp-resumo').textContent = q ? (l.length ? `${l.length} ${l.length === 1 ? 'resultado' : 'resultados'} para essa busca.` : 'Nada encontrado com essas palavras.') : `${itens.length} ${(d.pesquisas || []).length ? 'estudos e pesquisas' : 'estudos'}, ${itens.filter(leAqui).length} com o texto completo aberto.`
    document.querySelectorAll('[data-as]').forEach(b => b.setAttribute('aria-pressed', b.dataset.as === as)); document.querySelectorAll('.pp-ucs [data-uc]').forEach(b => b.setAttribute('aria-pressed', b.dataset.uc === uc)); document.querySelectorAll('#pp-mapa [data-uc]').forEach(b => b.classList.toggle('on', b.dataset.uc === uc))
    $('pp-limpar').hidden = !(q || uc || as || tipo); document.querySelector('.pp-filtros').hidden = !!so
    $('pp-conta').textContent = l.length ? `${l.length} ${l.length === 1 ? 'resultado' : 'resultados'}${abertos && !so ? `, ${abertos} com o texto completo aberto` : ''}` : 'Nada encontrado com esses filtros.'
    $('pp-lista').innerHTML = l.slice(0, n).map(x => x.k === 'estudo'
      ? estudo(x)
      : `<li><p class="pp-tit">${esc(x.titulo)}</p><p class="pp-meta">${esc(x.instituicao || '')}</p><p class="pp-meta">Pesquisa autorizada em ${x.ano} · ${esc(x.situacao)} · ${esc(x.onde)}</p><details><summary>Ler o resumo</summary><p>${esc(x.resumo)}</p></details>${x.relatorio ? `<button type="button" class="btn btn-secondary" data-rel="${esc(x.id)}">Abrir o relatório final</button>` : ''}</li>`).join('')
    porCapas()
    $('pp-mais').hidden = l.length <= n
    $('pp-todos').hidden = !so
    const u = new URLSearchParams(); if (so) u.set('estudo', so); if (q) u.set('q', q); if (uc) u.set('uc', uc); if (as) u.set('assunto', as); if (tipo) u.set('tipo', tipo)
    history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''))
  }
  for (const id of ['pp-q', 'pp-uc', 'pp-tipo', 'pp-assunto']) $(id).addEventListener('input', () => { n = PAG; so = null; desenhar() })
  $('pp-todos').addEventListener('click', () => { so = null; desenhar(); irLista() })
  $('pp-form').addEventListener('submit', ev => { ev.preventDefault(); irLista() })
  $('pp-limpar').addEventListener('click', () => { escolher({}, false); $('pp-titulo').focus({ preventScroll: true }) })
  $('pp-assuntos').addEventListener('click', ev => { const b = ev.target.closest('[data-as]'); if (b) escolher({ as: b.dataset.as }) })
  $('pp-onde').addEventListener('click', ev => { const b = ev.target.closest('[data-uc]'); if (b) escolher({ uc: b.dataset.uc }) })
  $('pp-comece').addEventListener('click', ev => { const a = ev.target.closest('[data-so]'); if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); so = a.dataset.so; desenhar(); scrollTo(0, 0); $('pp-todos').focus() } })
  $('pp-mais').addEventListener('click', () => { n += PAG; desenhar() })
  $('pp-lista').addEventListener('click', async ev => {
    const a = ev.target.closest('[data-so]'), c = ev.target.closest('[data-cita]')
    if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); so = a.dataset.so; desenhar(); scrollTo(0, 0); $('pp-todos').focus(); return }
    if (c) {
      const txt = citacao(itens.find(x => x.id === c.dataset.cita))
      try { await navigator.clipboard.writeText(txt); c.textContent = 'Citação copiada'; setTimeout(() => { c.textContent = 'Copiar citação' }, 2500) } catch (_) { window.prompt('Copie a citação:', txt) }
      return
    }
    const le = ev.target.closest('[data-ler]'), ba = ev.target.closest('[data-baixar]')
    if (le || ba) {
      const bt = le || ba, x = itens.find(y => y.id === (le ? bt.dataset.ler : bt.dataset.baixar)), rot = bt.innerHTML, img = bt.matches('.pp-capa')
      bt.disabled = true; if (!img) bt.textContent = 'Abrindo…'
      try {
        const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { estudo: x.id } })
        if (!data?.url) throw 0
        if (ba) location.href = data.baixar
        else { if (!window.lerPdf) await new Promise((ok, er) => { const s = document.createElement('script'); s.src = '../js/ler-pdf.js'; s.onload = ok; s.onerror = er; document.head.appendChild(s) }); await lerPdf({ url: data.url, baixar: data.baixar, titulo: x.titulo }) }
        bt.innerHTML = rot
      } catch (_) { (img ? bt.parentElement.querySelector('.pp-acoes [data-ler]') : bt).textContent = 'Não abriu. Tente de novo' }
      bt.disabled = false; if (le) bt.focus()
      return
    }
    const b = ev.target.closest('[data-rel]'); if (!b) return
    const w = window.open('', '_blank'); b.disabled = true
    const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { id: b.dataset.rel } })
    b.disabled = false
    if (data?.url) { if (w) w.location = data.url; else location.href = data.url } else { w?.close(); b.textContent = 'O relatório não abriu. Tente de novo.' }
  })
  montarFotos(); desenhar(); montarMapa()
  if (!so && [...q0.keys()].some(k => ['q', 'uc', 'tipo', 'assunto'].includes(k))) $('pp-estudos').scrollIntoView()
})()
