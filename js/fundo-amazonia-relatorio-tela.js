// ── SIGUC-AC · Fundo Amazônia — aba Relatório (pages/fundo-amazonia.html) ──
// Emite o relatório técnico (js/fundo-amazonia-relatorio.js) e mantém o que ele
// não calcula: textos de análise e fotos de evidência (migration 385).
// Usa da página: _fa, faCarregar, faRender, faGravar, faJanela.

const FA_BUCKET = 'fa-evidencias'
const FA_FOTOS_MAX = 4

function faRelatorioHTML() {
  const { c, d } = _fa, edita = d.pode_editar, avisos = famRelAvisos(c, d)
  const pend = d.evidencias.flatMap(e => e.fotos).filter(f => !f.url).length
  const linha = (nome, t, alvo) => {
    const dias = t?.texto ? famDias(t.posicao, famHoje()) : null
    const figs = t ? d.evidencias.filter(e => e.texto_id === t.id) : []
    return `<tr><th scope="row">${edita ? `<button type="button" class="fam-link" onclick="${alvo}">${esc(nome)}</button>` : esc(nome)}
      ${figs.map(e => { const falta = e.fotos.filter(f => !f.url).length, rot = `Figura: ${e.legenda}`
        return `<span class="fam-min">${edita ? `<button type="button" class="fam-link fam-fig" onclick="faEditarFigura('${e.id}')">${esc(rot)}</button>` : esc(rot)} (${falta ? `<b class="fam-neg">${falta === 1 ? 'falta 1 foto' : `faltam ${falta} fotos`}</b>` : e.fotos.length === 1 ? '1 foto' : `${e.fotos.length} fotos`})</span>` }).join('')}</th>
      <td>${dias == null ? 'Sem texto, fica fora' : `${famDataBr(t.posicao)}${dias > FAM_REL_DIAS_TEXTO ? '<span class="fam-min fam-neg">Revisar</span>' : ''}`}</td></tr>`
  }
  const secao = ([s, r]) => linha(r, d.textos.find(t => t.secao === s), `faEditarTexto('${s}')`)
  const corte = FAM_REL_SECOES.findIndex(s => s[0] === 'contratacoes')
  const produto = p => {
    const l = d.textos.filter(t => t.produto === p.codigo)
    return `<tr class="fam-grupo"><th scope="rowgroup" colspan="2"><div class="fam-card-cab">${esc(`${p.codigo} ${p.area || p.nome}`)}${edita ? `<button type="button" class="fam-link" onclick="faEditarTexto('produto', null, '${p.codigo}')">Nova parte</button>` : ''}</div></th></tr>
      ${l.map(t => linha(t.titulo || 'Abertura do capítulo', t, `faEditarTexto('produto', '${t.id}')`)).join('')}`
  }
  return `<section class="card fam-card"><div class="fam-card-cab"><h2>Relatório técnico</h2><button type="button" class="btn btn-primary" id="fam-emitir" onclick="faEmitir(this)">Emitir relatório (Word)</button></div>
      <p>O arquivo é montado na hora, no padrão ABNT, com os valores, itens, processos e prazos que estão no sistema. Os textos abaixo entram como estão, com a data de cada um.</p>
      ${avisos.length ? `<h3 class="fam-h3">Antes de emitir</h3><ul class="fam-hist">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p>Os dados estão em dia.</p>'}</section>
    <section class="card fam-card"><div class="fam-card-cab"><h2>Textos e figuras</h2>${edita && d.textos.length ? `<div class="fam-filtros">
        ${pend ? `<button type="button" class="btn btn-secondary" id="fam-btn-fotos" onclick="document.getElementById('fam-fotos').click()">Enviar fotos pendentes (${pend})</button>
        <input type="file" id="fam-fotos" accept="image/jpeg,image/png" multiple hidden onchange="faEnviarPendentes(this)">` : ''}
        <button type="button" class="btn btn-secondary" onclick="faEditarFigura()">Nova figura</button></div>` : ''}</div>
      <div class="table-wrap"><table class="fam-tab fam-tab-textos"><thead><tr><th>Parte do relatório</th><th>Posição</th></tr></thead><tbody>
        ${FAM_REL_SECOES.slice(0, corte).map(secao).join('')}${d.produtos.map(produto).join('')}
        <tr class="fam-grupo"><th scope="rowgroup" colspan="2">Fechamento</th></tr>${FAM_REL_SECOES.slice(corte).map(secao).join('')}</tbody></table></div></section>`
}

async function faEmitir(btn) {
  const pronto = btnEspera(btn)
  try {
    await faCarregar()   // o relatório sai com o que está no banco agora, não com o que a tela carregou
    const { c, d } = _fa, avisos = famRelAvisos(c, d)
    if (avisos.length && !await sigucConfirmar({ titulo: 'Emitir com estes avisos?', ok: 'Emitir', texto: `${avisos.join('\n\n')}\n\nO relatório também registra estes avisos.` })) return
    const u = appState.usuario || {}
    const r = await famRelGerar(c, d, { cab: await getCabecalhoRelatorio(), autor: { nome: u.nome_completo, cargo: u.cargo }, urlFoto: fotoUrlAssinada })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(r.blob); a.download = r.nome
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    toast('Relatório emitido.', 'success')
    if (r.faltas.length) sigucAviso({ titulo: 'Fotos que não entraram', texto: `Não foi possível abrir: ${r.faltas.join(', ')}. O relatório saiu sem elas.` })
  } catch (e) {
    console.error(e)
    sigucAviso({ titulo: 'Relatório não emitido', texto: 'Não foi possível montar o arquivo. Confira a internet e tente de novo.' })
  } finally { pronto(); if (_fa.aba === 'relatorio') faRender() }
}

// ── Textos ────────────────────────────────────────────────────────
function faEditarTexto(secao, id, produto) {
  const ehProduto = secao === 'produto', [, rotulo, dica] = FAM_REL_SECOES.find(s => s[0] === secao) || []
  const t = _fa.d.textos.find(x => (ehProduto ? x.id === id : x.secao === secao))
  const prod = t?.produto || produto
  const ordem = t?.ordem ?? Math.max(0, ..._fa.d.textos.filter(x => x.produto === prod).map(x => x.ordem)) + 1
  faJanela(ehProduto ? `${prod}: ${t ? t.titulo || 'abertura do capítulo' : 'nova parte'}` : rotulo, [
    ...(ehProduto ? [['titulo', 'Título', 'text', t?.titulo, { dica: 'Em branco, o texto abre o capítulo.' }], ['ordem', 'Ordem no capítulo', 'number', ordem]] : []),
    ['texto', 'Texto', 'textarea', t?.texto, { linhas: 14, dica: `${dica ? `${dica} ` : ''}Linha em branco separa parágrafos. Linha com "- " vira item de lista.` }],
    ['posicao', 'As informações são de', 'date', famHoje(), { obrig: true, dica: t ? `Última posição: ${famDataBr(t.posicao)}` : '' }],
  ], v => {
    v.texto ||= ''
    if (ehProduto) v.ordem = Math.round(v.ordem || 0)
    return (t ? db.from('fa_relatorio_textos').update(v).eq('id', t.id) : db.from('fa_relatorio_textos').insert({ ...v, secao, produto: ehProduto ? prod : null })).select('id')
  }, ehProduto && t ? '<button type="button" class="btn btn-danger fam-tirar">Tirar do relatório</button>' : '')
  faLigarTirar('fa_relatorio_textos', t, 'O texto e as figuras desta parte deixam de sair no relatório.')
}

function faLigarTirar(tabela, reg, texto) {
  document.querySelector('#fam-janela .fam-tirar')?.addEventListener('click', async () => {
    if (!await sigucConfirmar({ titulo: 'Tirar do relatório?', texto, ok: 'Tirar', perigo: true })) return
    if (await faGravar(() => db.from(tabela).update({ ativo: false }).eq('id', reg.id).select('id'), 'Retirado do relatório.')) document.getElementById('fam-janela')?.remove()
  })
}

// ── Figuras ───────────────────────────────────────────────────────
const faCaminho = url => fotoRef(url)?.path
async function faSubirFoto(evidencia, arq) {
  const blob = await otimizarFoto(arq, { formato: 'image/jpeg' })   // o Word não lê WebP
  const caminho = `${evidencia}/${crypto.randomUUID()}.${blob.type === 'image/png' ? 'png' : 'jpg'}`
  const { error } = await db.storage.from(FA_BUCKET).upload(caminho, blob, { contentType: blob.type })
  if (error) throw Object.assign(error, { aviso: `A foto ${arq.name} não foi enviada. Use JPG ou PNG.` })
  return { arquivo: arq.name, url: db.storage.from(FA_BUCKET).getPublicUrl(caminho).data.publicUrl }
}
const faApagarFotos = fotos => { const l = fotos.map(f => f.url && faCaminho(f.url)).filter(Boolean); return l.length ? db.storage.from(FA_BUCKET).remove(l).catch(console.error) : null }

function faEditarFigura(id) {
  const e = _fa.d.evidencias.find(x => x.id === id), fotos = e?.fotos || []
  const partes = _fa.d.textos.filter(t => t.secao === 'produto').map(t => [t.id, `${t.produto} ${t.titulo || 'Abertura do capítulo'}`])
  if (!partes.length) return sigucAviso({ titulo: 'Escreva uma parte primeiro', texto: 'A figura entra dentro de uma parte de um dos produtos. Use "Nova parte" no produto desejado.' })
  faJanela(e ? 'Figura' : 'Nova figura', [['legenda', 'Legenda', 'text', e?.legenda, { obrig: true, larga: true }], ['texto_id', 'Parte do relatório', partes, e?.texto_id, { larga: true }],
    ['fonte', 'Fonte da imagem', 'text', e?.fonte || 'acervo da SEMA', { obrig: true }], ['ordem', 'Ordem', 'number', e?.ordem ?? 0]],
  async v => {
    const ov = document.getElementById('fam-janela')
    const fora = new Set([...ov.querySelectorAll('.fam-fotos input:checked')].map(x => Number(x.value)))
    const ficam = fotos.filter((_, i) => !fora.has(i)), novas = [...ov.querySelector('#fam-novas').files]
    if (ficam.length + novas.length > FA_FOTOS_MAX) throw { aviso: `Cada figura aceita até ${FA_FOTOS_MAX} fotos.` }
    const chave = e?.id || crypto.randomUUID(), subiram = []
    try {
      for (const f of novas) subiram.push(await faSubirFoto(chave, f))
      const reg = { ...v, ordem: Math.round(v.ordem || 0), fotos: [...ficam, ...subiram] }
      const r = await (e ? db.from('fa_evidencias').update(reg).eq('id', chave) : db.from('fa_evidencias').insert({ id: chave, ...reg })).select('id')
      if (r.error || !r.data?.length) throw r.error || new Error('nenhuma linha gravada')
      await faApagarFotos(fotos.filter((_, i) => fora.has(i)))
      return r
    } catch (err) { await faApagarFotos(subiram); throw err }
  }, `${fotos.length ? `<div class="fam-fotos">${fotos.map((f, i) => `<label>${f.url ? `<img ${fotoAttr(f.url)} alt="Foto ${i + 1}">` : '<span class="fam-sem-foto">Foto ainda não enviada</span>'}
      <span><input type="checkbox" value="${i}"> Tirar ${esc(f.arquivo)}</span></label>`).join('')}</div>` : ''}
    <label class="fam-arquivos"><span>Acrescentar fotos (JPG ou PNG, até ${FA_FOTOS_MAX} por figura)</span><input type="file" id="fam-novas" class="form-control" accept="image/jpeg,image/png" multiple></label>
    ${e ? '<button type="button" class="btn btn-danger fam-tirar">Tirar do relatório</button>' : ''}`)
  assinarFotos(document.getElementById('fam-janela'))
  faLigarTirar('fa_evidencias', e, 'A figura deixa de sair no relatório.')
}

// Várias fotos de uma vez: cada uma vai para a vaga que tem o mesmo nome de arquivo.
async function faEnviarPendentes(input) {
  const arqs = new Map([...input.files].map(f => [f.name.toLowerCase(), f]))
  input.value = ''
  if (!arqs.size) return
  const pronto = btnEspera(document.getElementById('fam-btn-fotos'))
  let ok = 0
  const falhas = []
  for (const e of _fa.d.evidencias) {
    if (!e.fotos.some(f => !f.url && arqs.has(f.arquivo.toLowerCase()))) continue
    const subiram = []
    try {
      const fotos = []
      for (const f of e.fotos) {
        const arq = !f.url && arqs.get(f.arquivo.toLowerCase())
        if (arq) { const n = { ...await faSubirFoto(e.id, arq), arquivo: f.arquivo }; subiram.push(n); fotos.push(n) } else fotos.push(f)
      }
      const { data, error } = await db.from('fa_evidencias').update({ fotos }).eq('id', e.id).select('id')
      if (error || !data?.length) throw error || new Error('nenhuma linha gravada')
      ok += subiram.length
    } catch (err) { console.error(err); await faApagarFotos(subiram); falhas.push(e.legenda) }
  }
  pronto()
  try { await faCarregar() } catch (err) { console.error(err) }
  faRender()
  if (ok) toast(ok === 1 ? '1 foto enviada.' : `${ok} fotos enviadas.`, 'success')
  if (falhas.length) sigucAviso({ titulo: 'Fotos não enviadas', texto: `Tente de novo para: ${falhas.join('; ')}.` })
  else if (!ok) sigucAviso({ titulo: 'Nenhuma foto combinou', texto: 'O nome do arquivo precisa ser igual ao da vaga na figura. Para uma foto com outro nome, abra a figura e acrescente por lá.' })
}
