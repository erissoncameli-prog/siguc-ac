// Banco público de pesquisas: estudos do acervo + pesquisas autorizadas (pesquisa_banco_publico, migration 404).
// Busca em memória, sem acento. O filtro vai para o endereço, para poder copiar o link.
;(async () => {
  const $ = id => document.getElementById(id), PAG = 30
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const falhou = () => { $('pp-conta').textContent = 'Não foi possível carregar agora. Tente de novo em alguns minutos.' }
  let db, d, n = PAG
  try { const { supabaseUrl, supabaseKey } = await loadEnv(); db = supabase.createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } }); const r = await db.rpc('pesquisa_banco_publico'); if (r.error || !r.data) throw r.error; d = r.data } catch (_) { return falhou() }
  const nome = Object.fromEntries((d.ucs || []).map(u => [u.id, u.nome]))
  const itens = [...(d.pesquisas || []).map(p => ({ ...p, k: 'pesquisa' })), ...(d.estudos || []).map(e => ({ ...e, k: 'estudo' }))]
    .map(x => ({ ...x, onde: (x.ucs || []).map(u => nome[u]).filter(Boolean).join(', ') })).map(x => ({ ...x, t: norm([x.titulo, x.autores, x.instituicao, x.resumo, x.onde, x.ano].join(' ')) }))
    .sort((a, b) => (b.ano || 0) - (a.ano || 0))
  $('pp-uc').insertAdjacentHTML('beforeend', (d.ucs || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join(''))
  const q0 = new URLSearchParams(location.search)
  $('pp-q').value = q0.get('q') || ''; $('pp-uc').value = nome[q0.get('uc')] ? q0.get('uc') : ''; $('pp-tipo').value = ['estudo', 'pesquisa'].includes(q0.get('tipo')) ? q0.get('tipo') : ''
  function desenhar() {
    const q = $('pp-q').value.trim(), uc = $('pp-uc').value, tipo = $('pp-tipo').value, pal = norm(q).split(/\s+/).filter(Boolean)
    const l = itens.filter(x => (!uc || (x.ucs || []).includes(uc)) && (!tipo || x.k === tipo) && pal.every(p => x.t.includes(p)))
    $('pp-conta').textContent = l.length ? `${l.length} ${l.length === 1 ? 'resultado' : 'resultados'}` : 'Nada encontrado com esses filtros.'
    $('pp-lista').innerHTML = l.slice(0, n).map(x => x.k === 'estudo'
      ? `<li><p class="pp-tit">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${esc(x.titulo)}</a>` : esc(x.titulo)}</p><p class="pp-meta">${esc(x.autores)}</p><p class="pp-meta">Estudo publicado${x.ano ? ' em ' + x.ano : ''} · ${esc(x.onde)}</p></li>`
      : `<li><p class="pp-tit">${esc(x.titulo)}</p><p class="pp-meta">${esc(x.instituicao || '')}</p><p class="pp-meta">Pesquisa autorizada em ${x.ano} · ${esc(x.situacao)} · ${esc(x.onde)}</p><details><summary>Ler o resumo</summary><p>${esc(x.resumo)}</p></details>${x.relatorio ? `<button type="button" class="pp-rel" data-rel="${esc(x.id)}">Abrir o relatório final</button>` : ''}</li>`).join('')
    $('pp-mais').hidden = l.length <= n
    const u = new URLSearchParams(); if (q) u.set('q', q); if (uc) u.set('uc', uc); if (tipo) u.set('tipo', tipo)
    history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''))
  }
  for (const id of ['pp-q', 'pp-uc', 'pp-tipo']) $(id).addEventListener('input', () => { n = PAG; desenhar() })
  $('pp-filtros').addEventListener('submit', ev => ev.preventDefault())
  $('pp-mais').addEventListener('click', () => { n += PAG; desenhar() })
  $('pp-lista').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-rel]'); if (!b) return
    const w = window.open('', '_blank'); b.disabled = true
    const { data } = await db.functions.invoke('pesquisa-relatorio-publico', { body: { id: b.dataset.rel } })
    b.disabled = false
    if (data?.url) { if (w) w.location = data.url; else location.href = data.url } else { w?.close(); b.textContent = 'O relatório não abriu. Tente de novo.' }
  })
  desenhar()
})()
