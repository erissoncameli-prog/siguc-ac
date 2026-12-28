// Pontos e Laboratórios da Água — as duas abas que não são cadastro: Etiquetas e Capacitação. Prefixo apt.

const APT_ETQ = { achadas: [], marcadas: new Set(), teto: 100, leuPendentes: false }

function aptApoioMontar() {
  document.getElementById('apt-etiquetas').innerHTML = `
    <section class="card apt-cartao"><h3 class="cad-tit">Imprimir de novo uma etiqueta</h3>
      <p class="imt-nota imt-nota-1">Para quando a impressora falhou em campo. A coleta já precisa ter chegado ao Sigabio. Sai em PDF, com 40 × 60 mm.</p>
      <form class="apt-busca" id="etq-form"><div class="apt-busca-larga">${imtRot('etq-busca', 'Código ou ponto', true)}<input class="form-control" id="etq-busca" autocomplete="off"></div>
        <div>${imtRot('etq-data-ini', 'De', true)}<input class="form-control" type="date" id="etq-data-ini"></div><div>${imtRot('etq-data-fim', 'Até', true)}<input class="form-control" type="date" id="etq-data-fim"></div>
        <button type="submit" class="btn btn-secondary">${bico('search')} Buscar</button></form>
      <div id="etq-achadas" aria-live="polite"></div>
      <button type="button" class="btn btn-primary" id="etq-btn-gerar" disabled>${bico('printer')} Gerar o PDF</button></section>
    <section class="card apt-cartao"><h3 class="cad-tit">Códigos reservados e não usados</h3>
      <p class="imt-nota imt-nota-1">Foram guardados num celular para imprimir sem internet e não viraram coleta. É normal a numeração pular. Com mais de 30 dias, vale perguntar a quem reservou.</p><div id="etq-pendentes">${skeletonBlocoHTML(3)}</div></section>`
  document.getElementById('apt-capacitacao').innerHTML = `
    <section class="card apt-cartao"><h3 class="cad-tit">Quem já fez os guias de introdução</h3>
      <p class="imt-nota imt-nota-1">É só histórico: não libera nem bloqueia nada.</p>
      <div class="apt-busca"><div>${imtRot('cap-escopo', 'Guias')}<select class="form-control" id="cap-escopo"><option value="agua-app">App de coleta</option><option value="agua-mesa">Telas do computador</option></select></div></div><div id="cap-lista" aria-live="polite"></div></section>`
  const f = document.getElementById('etq-form')
  f.addEventListener('submit', ev => { ev.preventDefault(); aptBuscarEtiquetas(f.querySelector('[type=submit]')) })
  document.getElementById('etq-achadas').addEventListener('change', ev => {
    const c = ev.target
    if (c.id === 'etq-todas') APT_ETQ.marcadas = new Set(c.checked ? APT_ETQ.achadas.map(x => x.id) : [])
    else if (c.checked) APT_ETQ.marcadas.add(c.value); else APT_ETQ.marcadas.delete(c.value)
    aptMarcadas()
  })
  document.getElementById('etq-btn-gerar').addEventListener('click', ev => aptPdfEtiquetas(ev.currentTarget))
  document.getElementById('cap-escopo').addEventListener('change', aptCapacitacao)
}

// ── Etiquetas ───────────────────────────────────────────────────────
async function aptBuscarEtiquetas(botao) {
  const v = id => document.getElementById(id).value.trim(), de = v('etq-data-ini'), ate = v('etq-data-fim'), termo = v('etq-busca').replace(/[,()"\\%*]/g, ' ').trim()   // vírgula e parêntese mudam o sentido do filtro
  if (de && ate && ate < de) { toast('A data final vem antes da inicial.', 'warning'); return }
  let q = db.from('vw_agua_coletas_detalhe').select('id,codigo_amostra,ponto_nome,codigo_ana,ponto_rio,data_coleta,hora_coleta,coletor_nome,ponto_lat,ponto_lng')
    .not('codigo_amostra', 'is', null).order('data_coleta', { ascending: false }).order('codigo_amostra').limit(APT_ETQ.teto)
  if (termo) q = q.or(`codigo_amostra.ilike.%${termo}%,ponto_nome.ilike.%${termo}%`)
  if (de) q = q.gte('data_coleta', de)
  if (ate) q = q.lte('data_coleta', ate)
  const volta = btnEspera(botao), { data, error } = await q
  volta()
  const cx = document.getElementById('etq-achadas')
  APT_ETQ.achadas = data || []; APT_ETQ.marcadas = new Set()
  if (error) cx.innerHTML = `<p class="imt-erro imt-nota-1">A busca não funcionou. Confira a internet e tente de novo.</p>`
  else if (!data.length) cx.innerHTML = '<p class="imt-nota imt-nota-1">Nenhuma coleta encontrada.</p>'
  else cx.innerHTML = `${data.length === APT_ETQ.teto ? `<p class="imt-nota imt-alerta">Aparecem só as ${APT_ETQ.teto} mais novas. Use o período para achar as outras.</p>` : ''}
    <div class="table-wrap cad-tabela"><table><thead><tr><th><label class="imt-check"><input type="checkbox" id="etq-todas"> <span>Todas</span></label></th><th>Ponto</th><th>Data</th><th>Quem coletou</th></tr></thead><tbody>${data.map(c =>
      `<tr><td><label class="imt-check"><input type="checkbox" value="${esc(c.id)}"> <span class="imt-cod">${esc(c.codigo_amostra)}</span></label></td><td>${esc([c.ponto_nome, c.ponto_rio].filter(Boolean).join(' · '))}</td><td>${formatData(c.data_coleta)}${c.hora_coleta ? ' ' + esc(String(c.hora_coleta).slice(0, 5)) : ''}</td><td>${esc(c.coletor_nome || 'Não informado')}</td></tr>`).join('')}</tbody></table></div>`
  aptMarcadas()
}
function aptMarcadas() {
  const n = APT_ETQ.marcadas.size, b = document.getElementById('etq-btn-gerar'), todas = document.getElementById('etq-todas')
  document.querySelectorAll('#etq-achadas tbody input').forEach(i => { i.checked = APT_ETQ.marcadas.has(i.value) })
  if (todas) { todas.checked = n === APT_ETQ.achadas.length; todas.indeterminate = n > 0 && !todas.checked }
  b.disabled = !n
  b.innerHTML = `${bico('printer')} ${n ? `Gerar o PDF com ${imtQtd(n, 'etiqueta', 'etiquetas')}` : 'Gerar o PDF'}`
}
async function aptPdfEtiquetas(botao) {
  const lista = APT_ETQ.achadas.filter(c => APT_ETQ.marcadas.has(c.id)), volta = btnEspera(botao)
  try {
    const pdf = await aguaEtiquetaMontarPdfLote(lista.map(c => ({ codigo_amostra: c.codigo_amostra, ponto_nome: c.ponto_nome, rio: c.ponto_rio, codigo_ana: c.codigo_ana, data_coleta: c.data_coleta, hora_coleta: c.hora_coleta, coletor_nome: c.coletor_nome, lat: c.ponto_lat, lng: c.ponto_lng })))
    aguaEtiquetaBaixarPdf(pdf, `etiquetas-${imtDia(new Date())}.pdf`)
  } catch (e) { toast('O PDF não foi gerado. Tente de novo.', 'error') } finally { volta() }
}
async function aptPendentes() {
  if (APT_ETQ.leuPendentes) return
  const { data, error } = await db.rpc('agua_codigos_reservados_pendentes'), cx = document.getElementById('etq-pendentes')
  APT_ETQ.leuPendentes = !error
  cx.innerHTML = error ? '<p class="imt-erro imt-nota-1">Os códigos não carregaram. Abra a aba de novo.</p>'
    : cadLinhas((data || []).map(r => [`<span class="imt-cod">${esc(r.codigo)}</span>`, esc(`${r.reservado_por_nome || 'Pessoa não encontrada'} · ${formatData(r.reservado_em)}`), `<span class="${r.dias_desde_reserva > 30 ? 'imt-alerta' : 'imt-meta'}">${r.dias_desde_reserva ? `há ${imtQtd(r.dias_desde_reserva, 'dia', 'dias')}` : 'hoje'}</span>`]), 'Nenhum código parado.')
}

// ── Capacitação ─────────────────────────────────────────────────────
// A função do banco (migration 327) decide quem vê e devolve só nome e conclusão. Os títulos dos guias são os do próprio site.
async function aptCapacitacao() {
  const escopo = document.getElementById('cap-escopo').value, cx = document.getElementById('cap-lista')
  cx.innerHTML = skeletonBlocoHTML(4)
  const [{ data, error }, guias] = await Promise.all([db.rpc('capacitacao_relatorio', { p_escopo: escopo }), escopo === 'agua-app' ? AGUA_GUIAS.guias : SigucAjuda.guiasDoEscopo('agua', escopo)])
  if (escopo !== document.getElementById('cap-escopo').value) return   // trocou enquanto esperava
  if (error) { cx.innerHTML = '<p class="imt-erro imt-nota-1">A lista não carregou. Confira a internet e abra a aba de novo.</p>'; return }
  // guia que saiu do site ou mudou de nome continua contando, pelo código antigo: apagar seria reescrever o histórico
  const nome = Object.fromEntries(guias.map(g => [g.slug, g.titulo])), pessoas = new Map()
  for (const l of data || []) {
    const p = pessoas.get(l.usuario_id) || { nome: l.nome, guias: new Set(), ultimo: '' }
    p.guias.add(nome[l.guia] || l.guia)
    if (l.concluido_em > p.ultimo) p.ultimo = l.concluido_em
    pessoas.set(l.usuario_id, p)
  }
  const l = [...pessoas.values()].sort((a, b) => b.guias.size - a.guias.size || a.nome.localeCompare(b.nome, 'pt-BR'))
  cx.innerHTML = cadLinhas(l.map(p => [esc(p.nome), esc([...p.guias].join(' · ')), `<span class="imt-meta">${p.guias.size} de ${guias.length}, o último em ${formatData(p.ultimo)}</span>`]), 'Ninguém concluiu um guia deste grupo ainda.')
}
