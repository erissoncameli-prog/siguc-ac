// Banco público de pesquisas: estudos do acervo + pesquisas autorizadas (pesquisa_banco_publico, migration 404).
// Busca em memória, sem acento. O filtro vai para o endereço, para poder copiar o link. ?estudo=<id> mostra um estudo só, com todas as ações.
// O voo (js/pesquisas-voo.js) só escolhe um filtro da mesma lista. Todo número da página sai daqui, nunca do HTML.
// Assunto novo = PP_ASSUNTO, js/pesquisa-capas.js, js/pesquisa-acervo.js (PAC_ASSUNTO) e a trava do banco (migration 428).
const PP_ASSUNTO = { aguas: 'Lagos e rios', plantas: 'Palmeiras e outras plantas', manejo: 'Manejo da floresta', bambu: 'Bambu', mamiferos: 'Mamíferos', aves: 'Aves', repteis: 'Anfíbios e répteis', insetos: 'Insetos' }
;(async () => {
  const PAG = 30
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const falhou = () => { PV.solta(); $('pp-conta').textContent = 'Não foi possível carregar agora. Tente de novo em alguns minutos.' }
  let d, n = PAG
  try { await ptPronto; const r = await db.rpc('pesquisa_banco_publico'); if (r.error || !r.data) throw r.error; d = r.data } catch (_) { return falhou() }
  const nome = Object.fromEntries((d.ucs || []).map(u => [u.id, u.nome]))
  const itens = [...(d.pesquisas || []).map(p => ({ ...p, k: 'pesquisa' })), ...(d.estudos || []).map(e => ({ ...e, k: 'estudo' }))]
    .map(x => ({ ...x, onde: (x.ucs || []).map(u => nome[u]).filter(Boolean).join(', ') })).map(x => ({ ...x, t: norm([x.titulo, x.autores, x.instituicao, x.resumo, x.referencia, x.onde, x.ano, ...(x.assuntos || []).map(a => PP_ASSUNTO[a])].join(' ')) }))
    .sort((a, b) => (b.ano || 0) - (a.ano || 0))
  $('pp-uc').insertAdjacentHTML('beforeend', (d.ucs || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join(''))
  const q0 = new URLSearchParams(location.search)
  $('pp-q').value = q0.get('q') || ''; $('pp-uc').value = nome[q0.get('uc')] ? q0.get('uc') : ''; $('pp-tipo').value = ['estudo', 'pesquisa', 'aberto'].includes(q0.get('tipo')) ? q0.get('tipo') : ''
  let as = PP_ASSUNTO[q0.get('assunto')] ? q0.get('assunto') : ''
  let so = itens.some(x => x.id === q0.get('estudo')) ? q0.get('estudo') : null
  if (d.email) $('pp-direitos').insertAdjacentHTML('beforeend', ` Achou um erro ou é autor e quer liberar o seu texto? <a href="mailto:${esc(encodeURIComponent(d.email))}">Escreva para a SEMA/AC</a>.`)
  const LER = { aberto: 'Ler o estudo', resumo: 'Ver o resumo', restrito: 'Ver na revista' }
  const ponto = s => (s = String(s || '').trim(), !s || /[.!?]$/.test(s) ? s : s + '.')
  const citacao = x => [ponto(x.autores), ponto(x.titulo), ponto(x.referencia || x.ano), x.link && 'Disponível em: ' + x.link].filter(Boolean).join(' ')
  const pedido = x => `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent('Pedido de estudo: ' + x.titulo.slice(0, 90))}&body=${encodeURIComponent('Gostaria de ler este estudo:\n\n' + citacao(x) + '\n\nMeu nome:\nPara que vou usar:')}`
  const LIC = { 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', 'dominio-publico': 'domínio público' }
  const direito = p => p.motivo === 'licenca' ? 'Licença ' + LIC[p.licenca] : p.motivo === 'sema' ? 'Documento da SEMA/AC' : 'Publicado com autorização do autor'
  const mb = b => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1).replace('.', ',') + ' MB')
  let forma = {} // contorno das unidades, chega com o arquivo do voo
  const capas = {} // link da primeira página, só de estudo com PDF no site
  const fora = '<span class="pp-oculto"> (abre em outra aba)</span>'
  const conta1 = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
  // Na lista, um botão por estudo; as outras ações ficam na página do estudo, para a lista não virar um painel de botões.
  function acoes(x, ficha) {
    const pedir = x.acesso !== 'aberto' && !x.pdf && d.email && esc(pedido(x)), id = esc(x.id), l = []
    if (x.pdf) l.push(`<button type="button" class="btn btn-primary" data-ler="${id}">Ler aqui</button><button type="button" class="pp-leve" data-baixar="${id}">Baixar PDF (${mb(x.pdf.tamanho)})</button>`)
    if (x.link) l.push(`<a class="${x.pdf ? 'pp-leve' : 'btn btn-' + (x.acesso === 'aberto' ? 'primary' : 'secondary')}" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${x.pdf ? 'Página do estudo' : LER[x.acesso] || 'Ver a página'}${fora}</a>`)
    if (pedir) l.push(`<a class="${x.link ? 'pp-leve' : 'btn btn-secondary'}" href="${pedir}">Pedir à SEMA/AC</a>`)
    return ficha ? l.join('') + `<button type="button" class="pp-leve" data-cita="${id}">Copiar citação</button>` : l[0]?.replace(/<button type="button" class="pp-leve".*/, '') || ''
  }
  const titulo = x => `<p class="pp-tit"><a href="?estudo=${esc(x.id)}" data-so="${esc(x.id)}">${esc(x.titulo)}</a></p>`
  const capa = x => x.pdf?.capa ? `<button type="button" class="pp-capa" data-ler="${esc(x.id)}" aria-label="Ler aqui: ${esc(x.titulo)}"><img data-capa="${esc(x.id)}" alt=""></button>`
    : `<a class="pp-capa pp-ilus" href="?estudo=${esc(x.id)}" data-so="${esc(x.id)}" tabindex="-1" aria-hidden="true">${pcpCapa(x, { grande: !!so, forma: forma[nome[(x.ucs || [])[0]]] })}</a>`
  const cartao = x => `<li data-id="${esc(x.id)}">${capa(x)}${titulo(x)}<p class="pp-meta pp-aut">${esc(x.k === 'estudo' ? x.autores : x.instituicao || '')}</p><p class="pp-meta">${x.k === 'estudo' ? esc([x.ano, x.onde].filter(Boolean).join(' · ')) : `Pesquisa autorizada em ${esc(x.ano)} · ${esc(x.onde)}`}</p>
      <div class="pp-acoes">${x.k === 'estudo' ? acoes(x) : x.relatorio ? `<button type="button" class="btn btn-secondary" data-rel="${esc(x.id)}">Abrir o relatório final</button>` : ''}</div></li>`
  const ficha = x => `<li class="pp-ficha" data-id="${esc(x.id)}">${capa(x)}<div>${titulo(x)}${x.k === 'estudo'
    ? `<p>${esc(x.autores)}</p>${x.referencia ? `<p class="pp-meta">${esc(x.referencia)}</p>` : ''}<p class="pp-meta">Estudo publicado${x.ano ? ' em ' + esc(x.ano) : ''} · ${esc(x.onde)}${x.acesso === 'restrito' && !x.pdf ? ' · acesso restrito na revista' : ''}</p>
      ${x.pdf ? `<p class="pp-meta">${esc(direito(x.pdf))}</p>` : x.acesso === 'aberto' ? '' : `<p class="pp-nota">Não encontramos o texto completo aberto na internet. ${d.email ? 'Peça ao autor ou à SEMA/AC.' : 'Peça ao autor.'}</p>`}<div class="pp-acoes">${acoes(x, true)}</div>`
    : `<p>${esc(x.instituicao || '')}</p><p class="pp-meta">Pesquisa autorizada em ${esc(x.ano)} · ${esc(x.situacao)} · ${esc(x.onde)}</p>${x.resumo ? `<p class="pp-resumo">${esc(x.resumo)}</p>` : ''}<div class="pp-acoes">${x.relatorio ? `<button type="button" class="btn btn-secondary" data-rel="${esc(x.id)}">Abrir o relatório final</button>` : ''}</div>`}</div></li>`
  async function porCapas() {
    const imgs = [...document.querySelectorAll('#pp-lista [data-capa]')], falta = imgs.map(i => i.dataset.capa).filter(id => !(id in capas))
    for (let i = 0; i < falta.length; i += 60) { const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { capas: falta.slice(i, i + 60) } }).catch(() => ({})); Object.assign(capas, data?.capas) }
    imgs.forEach(i => { if (capas[i.dataset.capa]) i.src = capas[i.dataset.capa] })
  }
  const leAqui = x => x.acesso === 'aberto' || !!x.pdf || !!x.relatorio
  const calmo = matchMedia('(prefers-reduced-motion: reduce)')
  // vai até a lista e põe o foco no título dela, para quem usa teclado ou leitor de tela
  function irLista() { const e = $('pp-estudos'), longe = Math.abs(e.getBoundingClientRect().top) > innerHeight * pvLonge; $('pp-titulo').focus({ preventScroll: true }); e.scrollIntoView({ behavior: longe || calmo.matches ? 'instant' : 'smooth' }) }
  function escolher(f, ir = true) { $('pp-q').value = f.q || ''; $('pp-uc').value = f.uc || ''; as = f.as || ''; $('pp-tipo').value = ''; so = null; n = PAG; desenhar(); if (ir) irLista() }
  function abrir(id) { so = id; desenhar(); scrollTo({ top: 0, behavior: 'instant' }); $('pp-todos').focus() }
  function textosDoVoo() {
    const est = itens.filter(x => x.k === 'estudo'), num = k => est.filter(x => (x.assuntos || []).includes(k)).length, tem = new Set(est.map(x => x.id)), ab = itens.filter(leAqui).length, EXT = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez']
    const porUC = (d.ucs || []).map(u => ({ ...u, n: est.filter(x => (x.ucs || []).includes(u.id)).length })).filter(u => u.n).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome)), k = porUC.length
    $('pp-temas').innerHTML = Object.entries(PP_ASSUNTO).filter(([a]) => num(a)).map(([a, r]) => `<button type="button" data-as="${a}">${r}<span>${num(a)}</span></button>`).join('')
    if (est.length) $('pv-total').textContent = `${conta1(est.length, 'estudo', 'estudos')} em ${EXT[k] || k} ${k === 1 ? 'unidade estadual' : 'unidades estaduais'}`
    $('pv-num').textContent = est.length; $('pv-num').hidden = !est.length; $('pv-abertos').textContent = `${ab} com o texto completo aberto`; $('pv-abertos').hidden = !ab
    // parada cujo estudo saiu da lista fica só com a pergunta; assunto sem estudo perde o botão
    document.querySelectorAll('#pv [data-de]').forEach(e => { e.hidden = !tem.has(e.dataset.de) }); document.querySelectorAll('#pv [data-so]').forEach(e => { e.hidden = !tem.has(e.dataset.so) })
    document.querySelectorAll('#pv [data-as]').forEach(e => { const q = num(e.dataset.as); e.hidden = !q; e.textContent = `${PP_ASSUNTO[e.dataset.as]}: ${conta1(q, 'estudo', 'estudos')}` })
    document.querySelectorAll('#pv [data-voo-uc]').forEach(e => { const u = porUC.find(y => y.nome === e.dataset.vooUc); e.hidden = !u; if (u) { e.dataset.uc = u.id; e.textContent = u.n === 1 ? 'Ver o estudo do parque' : `Ver os ${u.n} estudos do parque` } })
    const r = est.map(x => ({ ...x, forma: forma[nome[(x.ucs || [])[0]]] })), sorte = new Map(r.map(x => [x.id, pcpSorte(x.id)()])); r.sort((a, b) => sorte.get(a.id) - sorte.get(b.id))
    PV.dados(porUC, [...r.filter(x => (x.assuntos || []).length), ...r.filter(x => !(x.assuntos || []).length)].slice(0, 84).sort((a, b) => sorte.get(a.id) - sorte.get(b.id)))
  }
  function desenhar(desliza = false) {
    const q = $('pp-q').value.trim(), uc = $('pp-uc').value, tipo = $('pp-tipo').value, pal = norm(q).split(/\s+/).filter(Boolean), filtrou = !!(q || uc || as || tipo)
    const l = itens.filter(x => so ? x.id === so : (!uc || (x.ucs || []).includes(uc)) && (!as || (x.assuntos || []).includes(as)) && (!tipo || (tipo === 'aberto' ? leAqui(x) : x.k === tipo)) && pal.every(p => x.t.includes(p)))
    const abertos = l.filter(leAqui).length, lista = $('pp-lista'), antes = desliza && !calmo.matches ? new Map([...lista.children].map(e => [e.dataset.id, e.getBoundingClientRect()])) : null
    $('pp').classList.toggle('pp-um', !!so); PV.refaz(); $('pp-titulo').textContent = so ? 'Estudo' : as && !uc && !q ? PP_ASSUNTO[as] : uc && !as && !q ? nome[uc] : filtrou ? 'Resultado da busca' : 'Encontre um estudo'
    document.querySelectorAll('#pp-temas [data-as]').forEach(b => b.setAttribute('aria-pressed', b.dataset.as === as))
    $('pp-limpar').hidden = !filtrou; $('pp-todos').hidden = !so
    $('pp-conta').textContent = l.length ? `${filtrou || so ? conta1(l.length, 'resultado', 'resultados') : conta1(l.length, 'estudo', (d.pesquisas || []).length ? 'estudos e pesquisas' : 'estudos')}${abertos && !so ? `, ${abertos} com o texto completo aberto` : ''}` : 'Nada encontrado com esses filtros. Tente outra palavra.'
    lista.innerHTML = so ? l.map(ficha).join('') : l.slice(0, n).map(cartao).join('')
    porCapas(); $('pp-mais').hidden = l.length <= n
    if (antes) [...lista.children].forEach((e, i) => { // quem continua na lista desliza para o lugar novo; quem entrou aparece
      const a = antes.get(e.dataset.id), b = e.getBoundingClientRect(); if (b.top > innerHeight * 1.3 || b.bottom < 0) return
      if (a) { if (a.x !== b.x || a.y !== b.y) e.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' }) } else e.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(i, 12) * 16, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })
    })
    const u = new URLSearchParams(); if (so) u.set('estudo', so); if (q) u.set('q', q); if (uc) u.set('uc', uc); if (as) u.set('assunto', as); if (tipo) u.set('tipo', tipo)
    history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''))
  }
  for (const id of ['pp-q', 'pp-uc', 'pp-tipo']) $(id).addEventListener('input', () => { n = PAG; so = null; desenhar(true) })
  $('pp-todos').addEventListener('click', () => { so = null; desenhar(); irLista() })
  $('pp-form').addEventListener('submit', ev => { ev.preventDefault(); irLista() })
  $('pv-form').addEventListener('submit', ev => { ev.preventDefault(); escolher({ q: $('pv-q').value.trim() }) })
  $('pp-limpar').addEventListener('click', () => { escolher({}, false); $('pp-titulo').focus({ preventScroll: true }) })
  $('pp-temas').addEventListener('click', ev => { const b = ev.target.closest('[data-as]'); if (b) { as = b.dataset.as === as ? '' : b.dataset.as; so = null; n = PAG; desenhar(true) } })
  $('pv').addEventListener('click', ev => {
    const a = ev.target.closest('[data-so], [data-as], [data-uc]'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return
    ev.preventDefault(); if (a.dataset.so) abrir(a.dataset.so); else escolher({ as: a.dataset.as, uc: a.dataset.uc })
  })
  $('pp-mais').addEventListener('click', () => { n += PAG; desenhar() })
  $('pp-lista').addEventListener('click', async ev => {
    const a = ev.target.closest('[data-so]'), c = ev.target.closest('[data-cita]')
    if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); abrir(a.dataset.so); return }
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
  document.querySelector('meta[name="theme-color"]').dataset.fixo = ''; document.querySelector('meta[name="theme-color"]').content = '#050F0A'   // página sempre escura
  textosDoVoo(); desenhar()
  pvGeo.then(g => { forma = pvForma(g); textosDoVoo(); desenhar() }).catch(() => { /* sem contorno, a capa sai lisa */ })
  PV.solta(); if (!so && [...q0.keys()].some(k => ['q', 'uc', 'tipo', 'assunto'].includes(k))) $('pp-estudos').scrollIntoView({ behavior: 'instant' })
})()
