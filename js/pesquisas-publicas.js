// Banco público de pesquisas: estudos do acervo + pesquisas autorizadas (pesquisa_banco_publico, migration 404).
// Busca em memória, sem acento. O filtro vai para o endereço, para poder copiar o link. ?estudo=<id> mostra um estudo só.
;(async () => {
  const PAG = 30
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const falhou = () => { $('pp-conta').textContent = 'Não foi possível carregar agora. Tente de novo em alguns minutos.' }
  let d, n = PAG
  try { await ptPronto; const r = await db.rpc('pesquisa_banco_publico'); if (r.error || !r.data) throw r.error; d = r.data } catch (_) { return falhou() }
  const nome = Object.fromEntries((d.ucs || []).map(u => [u.id, u.nome]))
  const itens = [...(d.pesquisas || []).map(p => ({ ...p, k: 'pesquisa' })), ...(d.estudos || []).map(e => ({ ...e, k: 'estudo' }))]
    .map(x => ({ ...x, onde: (x.ucs || []).map(u => nome[u]).filter(Boolean).join(', ') })).map(x => ({ ...x, t: norm([x.titulo, x.autores, x.instituicao, x.resumo, x.referencia, x.onde, x.ano].join(' ')) }))
    .sort((a, b) => (b.ano || 0) - (a.ano || 0))
  $('pp-uc').insertAdjacentHTML('beforeend', (d.ucs || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join(''))
  const q0 = new URLSearchParams(location.search)
  $('pp-q').value = q0.get('q') || ''; $('pp-uc').value = nome[q0.get('uc')] ? q0.get('uc') : ''; $('pp-tipo').value = ['estudo', 'pesquisa', 'aberto'].includes(q0.get('tipo')) ? q0.get('tipo') : ''
  let so = itens.some(x => x.id === q0.get('estudo')) ? q0.get('estudo') : null
  if (d.email) $('pp-direitos').insertAdjacentHTML('beforeend', ` Achou um erro ou é autor e quer liberar o seu texto? <a href="mailto:${esc(encodeURIComponent(d.email))}">Escreva para a SEMA/AC</a>.`)
  const LER = { aberto: 'Ler na fonte', resumo: 'Ver o resumo na fonte', restrito: 'Ver na fonte (acesso restrito)' }
  const ponto = s => (s = String(s || '').trim(), !s || /[.!?]$/.test(s) ? s : s + '.')
  const citacao = x => [ponto(x.autores), ponto(x.titulo), ponto(x.referencia || x.ano), x.link && 'Disponível em: ' + x.link].filter(Boolean).join(' ')
  const pedido = x => `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent('Pedido de estudo: ' + x.titulo.slice(0, 90))}&body=${encodeURIComponent('Gostaria de ler este estudo:\n\n' + citacao(x) + '\n\nMeu nome:\nPara que vou usar:')}`
  const LIC = { 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', 'dominio-publico': 'domínio público' }
  const direito = p => p.motivo === 'licenca' ? 'Licença ' + LIC[p.licenca] : p.motivo === 'sema' ? 'Documento da SEMA/AC' : 'Publicado com autorização do autor'
  const mb = b => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB')
  const capas = {} // link da primeira página, só de estudo com PDF no site
  const estudo = x => `<li${x.pdf?.capa ? ' class="pp-com-capa"' : ''}>${x.pdf?.capa ? `<button type="button" class="pp-capa" data-ler="${esc(x.id)}" aria-label="Ler aqui: ${esc(x.titulo)}"><img data-capa="${esc(x.id)}" alt=""></button><div>` : ''}<p class="pp-tit"><a href="?estudo=${esc(x.id)}" data-so="${esc(x.id)}">${esc(x.titulo)}</a></p><p class="pp-meta">${esc(x.autores)}</p>${x.referencia ? `<p class="pp-meta">${esc(x.referencia)}</p>` : ''}
      <p class="pp-meta">Estudo publicado${x.ano ? ' em ' + x.ano : ''} · ${esc(x.onde)}</p>${x.pdf ? `<p class="pp-meta">${esc(direito(x.pdf))}</p>` : x.acesso === 'aberto' ? '' : `<p class="pp-nota">Não encontramos o texto completo aberto na internet. ${d.email ? 'Peça ao autor ou à SEMA/AC.' : 'Peça ao autor.'}</p>`}
      <div class="pp-acoes">${x.pdf ? `<button type="button" class="btn btn-primary pp-rel" data-ler="${esc(x.id)}">Ler aqui</button><button type="button" class="btn btn-secondary pp-rel" data-baixar="${esc(x.id)}">Baixar PDF (${mb(x.pdf.tamanho)})</button>` : ''}${x.link ? `<a class="btn ${x.acesso === 'aberto' && !x.pdf ? 'btn-primary' : 'btn-secondary'} pp-rel" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${LER[x.acesso] || 'Ver na fonte'}<span class="pp-oculto"> (abre em outra aba)</span></a>` : ''}${x.acesso !== 'aberto' && !x.pdf && d.email ? `<a class="btn btn-secondary pp-rel" href="${esc(pedido(x))}">Pedir à SEMA/AC</a>` : ''}<button type="button" class="btn btn-secondary pp-rel" data-cita="${esc(x.id)}">Copiar citação</button></div>${x.pdf?.capa ? '</div>' : ''}</li>`
  async function porCapas() {
    const imgs = [...document.querySelectorAll('#pp-lista [data-capa]')], falta = imgs.map(i => i.dataset.capa).filter(id => !(id in capas))
    for (let i = 0; i < falta.length; i += 60) { const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { capas: falta.slice(i, i + 60) } }).catch(() => ({})); Object.assign(capas, data?.capas) }
    imgs.forEach(i => { if (capas[i.dataset.capa]) i.src = capas[i.dataset.capa] })
  }
  function desenhar() {
    const q = $('pp-q').value.trim(), uc = $('pp-uc').value, tipo = $('pp-tipo').value, pal = norm(q).split(/\s+/).filter(Boolean)
    const l = itens.filter(x => so ? x.id === so : (!uc || (x.ucs || []).includes(uc)) && (!tipo || (tipo === 'aberto' ? x.acesso === 'aberto' || x.pdf || x.relatorio : x.k === tipo)) && pal.every(p => x.t.includes(p)))
    $('pp-conta').textContent = l.length ? `${l.length} ${l.length === 1 ? 'resultado' : 'resultados'}` : 'Nada encontrado com esses filtros.'
    $('pp-lista').innerHTML = l.slice(0, n).map(x => x.k === 'estudo'
      ? estudo(x)
      : `<li><p class="pp-tit">${esc(x.titulo)}</p><p class="pp-meta">${esc(x.instituicao || '')}</p><p class="pp-meta">Pesquisa autorizada em ${x.ano} · ${esc(x.situacao)} · ${esc(x.onde)}</p><details><summary>Ler o resumo</summary><p>${esc(x.resumo)}</p></details>${x.relatorio ? `<button type="button" class="btn btn-secondary pp-rel" data-rel="${esc(x.id)}">Abrir o relatório final</button>` : ''}</li>`).join('')
    porCapas()
    $('pp-mais').hidden = l.length <= n
    $('pp-todos').hidden = !so
    const u = new URLSearchParams(); if (so) u.set('estudo', so); if (q) u.set('q', q); if (uc) u.set('uc', uc); if (tipo) u.set('tipo', tipo)
    history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''))
  }
  for (const id of ['pp-q', 'pp-uc', 'pp-tipo']) $(id).addEventListener('input', () => { n = PAG; so = null; desenhar() })
  $('pp-todos').addEventListener('click', () => { so = null; desenhar(); $('pp-q').focus() })
  $('pp-filtros').addEventListener('submit', ev => ev.preventDefault())
  $('pp-mais').addEventListener('click', () => { n += PAG; desenhar() })
  $('pp-lista').addEventListener('click', async ev => {
    const a = ev.target.closest('[data-so]'), c = ev.target.closest('[data-cita]')
    if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); so = a.dataset.so; desenhar(); $('pp-todos').focus(); return }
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
  desenhar()
})()
