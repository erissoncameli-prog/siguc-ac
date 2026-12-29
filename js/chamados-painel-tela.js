// Chamados de TI — aba Painel, só para quem atende. Prefixo chp. Contas em js/chamados-painel.js; peças em js/painel-pecas.js; arquivo em js/chamados-painel-relatorio.js.
// Uma leitura traz os chamados desde o 1º de janeiro do ano passado; trocar filtro não vai ao banco, a não ser para um período mais antigo.

// velho: algo mudou nos chamados desde a última leitura
const CHP = { d: null, f: null, por: 'cat', todas: false, velho: true, desde: undefined }
const CHP_MOSTRA = 10

function chpMostrar() {
  const el = document.getElementById('chm-painel')
  if (!el.firstChild) {
    el.innerHTML = `<div class="re"><div id="chp-topo"></div><div id="chp-corpo" class="re-corpo">${skeletonBlocoHTML(8)}</div></div>`
    el.addEventListener('click', chpClique)
    el.addEventListener('change', chpMudou)
  }
  if (CHP.velho) return chpCarregar()
}
async function chpCarregar() {
  const pedido = CHP.f || imtLerEndereco(), hoje = CHP.d ? CHP.d.hoje : imtDia(), desde = chpDesde({ per: '12m', ...pedido }, hoje)
  CHP.velho = false
  const { data, error } = await chmRpc('chamados_painel', { p_de: desde })
  if (error) { CHP.velho = true; document.getElementById('chp-corpo').innerHTML = `<div class="alert alert-danger">O painel não carregou: ${esc(error.message)} <button type="button" class="btn btn-sm btn-secondary" data-chp="de-novo">Tentar de novo</button></div>`; return }
  CHP.d = data; CHP.desde = desde; CHP.f = chpFiltro(CHP.f || pedido, data)
  chpTopo(); chpPintar()
}

// ── Filtros ─────────────────────────────────────────────────────────
function chpTopo() {
  const { d, f } = CHP, el = document.getElementById('chp-topo')
  if (!d.chamados.length) { el.innerHTML = ''; return }
  const op = (l, atual) => l.map(([v, r]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join('')
  const campo = (k, rotulo, html) => `<label class="re-campo" for="chp-f-${k}"><span>${rotulo}</span>${html}</label>`, data = (k, r) => campo(k, r, `<input id="chp-f-${k}" class="form-control" type="date" data-chp-f="${k}" value="${esc(f[k])}">`)
  const sel = (k, rotulo, l) => campo(k, rotulo, `<select id="chp-f-${k}" class="form-control" data-chp-f="${k}">${op(l, f[k])}</select>`)
  // prioridade e "como pediram" só ocupam lugar quando estão filtrando: chega-se a elas pela comparação
  const campos = Object.entries(CHP_COMPARA).filter(([k]) => f[k] || (['cat', 'setor', 'quem'].includes(k) && chpValores(d, k).length > 1))
  el.innerHTML = `<div class="re-topo"><div class="re-filtros chp-filtros">${sel('per', 'Período', Object.entries(REU_PERIODOS))}${f.per === 'datas' ? data('de', 'De') + data('ate', 'Até') : ''}${campos.map(([k, c]) => sel(k, c.rotulo, [['', 'Todos'], ...chpValores(d, k).map(v => [v || CHP_SEM, c.nome(d, v)])])).join('')}</div>
    <div class="re-acoes"><button type="button" class="btn btn-secondary" data-chp="baixar">${bico('download')} Baixar relatório</button></div></div>`
}
function chpFiltrarPor(muda) {
  Object.assign(CHP.f, muda); CHP.todas = false
  const { per, ...resto } = CHP.f
  imtEndereco({ ...resto, per: per === '12m' ? '' : per })
  if (CHP.desde && chpDesde(CHP.f, CHP.d.hoje) === null) { document.getElementById('chp-corpo').innerHTML = skeletonBlocoHTML(8); return chpCarregar() }   // período mais antigo do que o que já veio
  chpTopo(); chpPintar()
}
async function chpMudou(ev) {
  const k = ev.target.dataset.chpF
  if (!k) return
  const v = ev.target.value, limpa = k === 'per' && v !== 'datas' ? { de: '', ate: '' } : {}
  const p = k === 'per' && v === 'datas' ? reuPeriodo(CHP.f, CHP.d.hoje) : null   // ao escolher as datas, começa pelo período que estava na tela
  await chpFiltrarPor({ [k]: v, ...limpa, ...(p ? { de: p.de || '', ate: p.ate || CHP.d.hoje } : {}) })
  const de = document.getElementById('chp-f-' + k)
  if (de) de.focus({ preventScroll: true })
}
async function chpClique(ev) {
  const t = ev.target.closest('[data-chp], [data-chp-ver], [data-chp-por], [data-chp-so], [data-chp-abrir], [data-chp-equip]')
  if (!t) return
  const x = t.dataset, id = t.id
  if (x.chp === 'de-novo') { document.getElementById('chp-corpo').innerHTML = skeletonBlocoHTML(8); chpCarregar(); return }
  if (x.chp === 'baixar') { chpBaixar(); return }
  if (x.chp === 'limpar') { CHP.f = chpFiltro({}, CHP.d); chpFiltrarPor({}); return }
  if (x.chp === 'todas') { CHP.todas = true; chpTabela(); const a = document.querySelectorAll('#chp-lista tbody a')[CHP_MOSTRA]; if (a) a.focus(); return }
  if (x.chpAbrir || x.chpEquip) {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return   // com Ctrl, o link abre noutra guia
    ev.preventDefault()
    if (x.chpAbrir) cheChamado(x.chpAbrir); else cheVer(x.chpEquip)
    return
  }
  if (x.chpVer) await chpFiltrarPor({ pede: CHP.f.pede === x.chpVer ? '' : x.chpVer })
  else if (x.chpPor) { CHP.por = x.chpPor; chpPintar() }
  else if ('chpSo' in x) { const v = x.chpSo || CHP_SEM; await chpFiltrarPor({ [CHP.por]: CHP.f[CHP.por] === v ? '' : v }) }
  const de = document.getElementById(id)   // a parte foi refeita: o foco volta ao mesmo botão
  if (de) de.focus({ preventScroll: true })
}

// ── Corpo ───────────────────────────────────────────────────────────
function chpPintar() {
  const { d, f } = CHP, el = document.getElementById('chp-corpo')
  if (!d.chamados.length) { el.innerHTML = reCaixa('Ainda não há chamados', '', '<p class="re-sub">Quando eles chegarem, aqui aparece quantos são, quanto tempo levam, se saem no prazo, que nota as pessoas dão e quais equipamentos mais dão problema.</p>'); return }
  const c = chpContas(d, f), meses = chpMeses(d, f), linhas = chpFiltrar(d, f), max = Math.max(1, ...meses.flatMap(m => [m.chegaram, m.resolvidos])), porAno = meses.length && meses[0].chave.length === 4 ? 'ano' : 'mês'
  const atencao = reCaixa('Pede atenção', 'Agora, sem olhar o período', `<div class="re-atencao">${Object.entries(CHP_ATENCAO).map(([k, a]) => { const n = linhas.filter(a.vale).length; return `<button type="button" id="chp-ver-${k}" data-chp-ver="${k}" class="${n ? 'tem' : ''}" aria-pressed="${f.pede === k}"${n || f.pede === k ? '' : ' disabled'}><b>${n}</b> <span>${a.frase[n === 1 ? 0 : 1]}</span></button>` }).join('')}</div>`)
  if (!c.chegaram && !c.resolvidos) { el.innerHTML = `${atencao}${reCaixa('Nenhum chamado neste período, com estes filtros', '', '<button type="button" class="btn btn-secondary" data-chp="limpar">Limpar filtros</button>')}<div id="chp-lista"></div>`; if (f.pede) chpTabela(); return }
  const nNotas = reuSoma(c.notas, n => n)
  el.innerHTML = `<div class="re-kpis">${[
      reKpi(c.chegaram, c.chegaram === 1 ? 'chamado chegou' : 'chamados chegaram', [c.abertos && reuQtd(c.abertos, 'ainda aberto', 'ainda abertos'), c.cancelados && reuQtd(c.cancelados, 'cancelado', 'cancelados')].filter(Boolean).join(' e ')),
      reKpi(chpParte(c.prazo), 'resolvidos no prazo', c.resolvidos ? c.resolvidos < 5 ? '' : `${c.prazo[0]} de ${c.prazo[1]}` : 'nenhum resolvido no período'),
      reKpi(chpTempo(c.tempo, d.dia_min), 'para resolver', c.tempo == null ? '' : 'metade levou menos que isso; só conta o expediente'),
      reKpi(chpNota(c.nota), 'de nota média, de\u00a01\u00a0a\u00a05', nNotas ? reuQtd(nNotas, 'pessoa respondeu', 'pessoas responderam') : 'ninguém deu nota')].join('')}</div>
    ${atencao}
    ${meses.length > 1 ? `<div class="re-dois">${reCaixa(`Chegaram por ${porAno}`, 'Pelo dia do pedido', reColunas(meses, 'chegaram', max))}${reCaixa(`Resolvidos por ${porAno}`, 'Pelo dia em que ficou pronto', reColunas(meses, 'resolvidos', max))}</div>` : ''}
    ${chpComparar()}
    <div class="re-dois">${chpEquipamentosHTML()}${chpAtendimento(c, nNotas)}</div>
    <div id="chp-lista"></div>`
  chpTabela()
}
const _chpCel = (rotulo, html, cls = '') => `<td data-r="${rotulo}" class="${cls}${html === '—' ? ' re-nada' : ''}">${html}</td>`
function chpComparar() {
  const { d, f, por } = CHP, c = CHP_COMPARA[por], l = chpCompara(d, f, por), max = Math.max(1, ...l.map(x => x.chegaram)), sel = f[por] === CHP_SEM ? '' : f[por]
  const parte = p => { const t = chpParte(p); return p[1] >= 5 ? `${t} <span class="imt-meta">(${p[0]} de ${p[1]})</span>` : t }
  return reCaixa('Comparar', 'O clique no nome filtra o painel', `<div class="re-seg chp-seg" role="group" aria-label="Comparar por">${Object.entries(CHP_COMPARA).map(([k, x]) => `<button type="button" id="chp-por-${k}" data-chp-por="${k}" aria-pressed="${k === por}">${x.rotulo}</button>`).join('')}</div>
    <div class="table-wrap"><table class="re-tab chp-comp"><thead><tr><th>${c.rotulo}</th><th>Chegaram</th><th>No prazo</th><th>Para resolver</th><th>Nota</th></tr></thead><tbody>${l.map((x, i) => `<tr class="${f[por] && sel !== x.id ? 'fraco' : ''}"><td class="re-tit"><button type="button" class="imt-link chp-lk" id="chp-so-${i}" data-chp-so="${esc(x.id)}" aria-pressed="${!!f[por] && sel === x.id}">${esc(x.nome)}</button></td>
      <td data-r="Chegaram" class="chp-barra"><span><span class="re-trilho" aria-hidden="true"><i style="width:${x.chegaram / max * 100}%"></i></span><b>${x.chegaram}</b></span></td>${_chpCel('No prazo', parte(x.prazo))}${_chpCel('Para resolver', chpTempo(x.tempo, d.dia_min))}${_chpCel('Nota', x.nota == null ? '—' : `${chpNota(x.nota)} <span class="imt-meta">(${reuQtd(reuSoma(x.notas, n => n), 'resposta', 'respostas')})</span>`)}</tr>`).join('')}</tbody></table></div>`)
}
function chpEquipamentosHTML() {
  const { d, f } = CHP, l = chpEquipamentos(d, f), mostra = l.slice(0, 8)
  return reCaixa('Equipamentos que mais deram problema', l.length ? 'Com mais de um chamado no período. O nome abre a ficha, com o que já foi consertado.' : 'Nenhum equipamento teve mais de um chamado no período.',
    l.length ? `<ul class="cad-itens chp-equips">${mostra.map(e => `<li><span><a class="imt-link" href="chamados.html?equipamento=${esc(e.id)}" data-chp-equip="${esc(e.id)}">${esc(chmEquipNome(e))}</a><span class="imt-meta">${esc([chmMaiuscula(chmEquipNum(e)), e.setor].filter(Boolean).join(' · ')) } · último em ${reuBr(e.ultimo)}${e.abertos ? ` · <b class="imt-alerta">${reuQtd(e.abertos, 'aberto', 'abertos')}</b>` : ''}</span></span><b class="chp-n">${e.n}</b></li>`).join('')}</ul>${l.length > mostra.length ? `<p class="imt-nota">E mais ${l.length - mostra.length}. Todos estão no relatório em Excel.</p>` : ''}` : '')
}
function chpAtendimento(c, nNotas) {
  const { d } = CHP, frase = [c.resposta != null && `A primeira resposta veio em até ${chpTempo(Math.max(1, c.resposta), d.dia_min)} em metade dos chamados, e ${chpParte(c.prazoResposta)}${c.prazoResposta[1] < 5 ? '' : ` (${c.prazoResposta[0]} de ${c.prazoResposta[1]})`} no prazo.`, c.resolvidos && `${c.reabertos[0] ? `${reuQtd(c.reabertos[0], 'foi reaberto', 'foram reabertos')} depois de resolvidos` : 'Nenhum precisou ser reaberto'}.`, c.qr && `${reuQtd(c.qr, 'chegou', 'chegaram')} pelo QR Code.`].filter(Boolean)
  return reCaixa('Como foi o atendimento', nNotas ? 'As notas de quem pediu' : 'Ninguém deu nota neste período', `${nNotas ? reBarras([5, 4, 3, 2, 1].map(n => ({ nome: `${n} · ${CHM_NOTA[n]}`, n: c.notas[n - 1] }))) : ''}<p class="re-sub chp-frase">${frase.join(' ')}</p>`)
}
function chpTabela() {
  const { d, f } = CHP, a = CHP_ATENCAO[f.pede], l = chpLinhas(d, f), mostra = CHP.todas || a ? l : l.slice(0, CHP_MOSTRA), ano = d.hoje.slice(0, 4)
  const linha = r => `<tr><td class="re-dia">${reuBr(r.dia).slice(0, 5)}${r.dia.slice(0, 4) === ano ? '' : '/' + r.dia.slice(0, 4)}</td><td class="re-tit"><a class="imt-link" href="chamados.html?item=${esc(r.id)}" data-chp-abrir="${esc(r.id)}">${esc(r.titulo)}</a> <span class="imt-meta">${esc(r.codigo)}</span></td>
    ${_chpCel('Assunto', esc(d.categorias[r.cat] || r.cat))}${_chpCel('Setor', esc(r.setor || '—'))}${_chpCel('Situação', `${chpAberto(r) && (r.venceu || r.parado_dias >= 5) ? `<span class="re-pede">${chpSituacao(r)}${r.venceu ? ', fora do prazo' : ''}</span>` : chpSituacao(r)}`)}
    ${_chpCel('Para resolver', r.solucao == null ? '—' : `${chpTempo(r.solucao, d.dia_min)}${r.solucao_ok ? '' : ' <span class="re-pede">fora do prazo</span>'}`)}${_chpCel('Nota', r.nota ? String(r.nota) : '—', 'num')}</tr>`
  document.getElementById('chp-lista').innerHTML = reCaixa(a ? `Chamados que ${a.frase[1].replace(/^parados/, 'estão parados')}` : 'Os chamados do período', `${mostra.length < l.length ? `Os ${mostra.length} mais novos de ${l.length}` : reuQtd(l.length, 'chamado', 'chamados')}. O nome abre a ficha.`,
    `<div class="table-wrap"><table class="re-tab"><thead><tr><th>Dia</th><th>Chamado</th><th>Assunto</th><th>Setor</th><th>Situação</th><th>Para resolver</th><th class="num">Nota</th></tr></thead><tbody>${mostra.map(linha).join('')}</tbody></table></div>${mostra.length < l.length ? '<button type="button" class="btn btn-secondary re-mais" data-chp="todas">Mostrar todos</button>' : ''}`)
}
