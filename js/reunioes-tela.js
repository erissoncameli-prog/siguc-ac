// Painel de reuniões — aba Reuniões de Tarefas e Reuniões (pages/tarefas.html). Prefixo re. Contas em js/reunioes.js; o arquivo, em js/reunioes-relatorio.js.
// Uma leitura traz todas as reuniões que a pessoa vê; trocar o filtro não vai ao banco, a não ser para o público (gênero, cor e idade).

// velho: algo mudou em Tarefas desde a última leitura
const RE = { d: null, f: null, medida: 'reunioes', publico: new Map(), todas: false, velho: true }
const reRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^tarefa:\s*/, '') } } : r)

// A aba abriu: monta na primeira vez e relê se algo mudou. Na releitura o que estava na tela fica até a resposta chegar.
function reMostrar() {
  const el = document.getElementById('tf-reunioes')
  if (!el.firstChild) {
    el.innerHTML = `<div class="re"><div id="re-topo"></div><div id="re-corpo">${skeletonBlocoHTML(8)}</div></div>`
    el.addEventListener('click', reClique)
    el.addEventListener('change', reMudou)
  }
  if (RE.velho) { RE.velho = false; return reCarregar() }
}
async function reCarregar() {
  const { data, error } = await reRpc('reunioes_painel')
  if (error) { RE.velho = true; document.getElementById('re-corpo').innerHTML = `<div class="alert alert-danger">O painel não carregou: ${esc(error.message)} <button type="button" class="btn btn-sm btn-secondary" data-re="de-novo">Tentar de novo</button></div>`; return }
  RE.d = data; RE.publico.clear()
  RE.f = reuFiltro(imtLerEndereco(), data)
  reTopo(); rePintar()
}

// ── Alto: de quem são, filtros e botões ─────────────────────────────
const reSemSetor = d => d.reunioes.some(r => !r.setor)
const reVarios = d => d.setores.length + (reSemSetor(d) ? 1 : 0) > 1
function reTopo() {
  const { d, f } = RE, op = (l, atual) => l.map(([v, r]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join('')
  // o nome do filtro é o do campo sem o "re-"
  const campo = (id, rotulo, html) => `<label class="re-campo" for="${id}"><span>${rotulo}</span>${html}</label>`, sel = (id, rotulo, l) => campo(id, rotulo, `<select id="${id}" class="form-control" data-re-f="${id.slice(3)}">${op(l, f[id.slice(3)])}</select>`)
  const data = (id, rotulo) => campo(id, rotulo, `<input id="${id}" class="form-control" type="date" data-re-f="${id.slice(3)}" value="${esc(f[id.slice(3)])}">`)
  const frase = d.super ? 'Todas as reuniões da Secretaria.' : d.chefia ? 'As reuniões do seu setor e dos que ficam abaixo dele.' : d.tem_setor ? 'As reuniões do seu setor.' : 'Você ainda não tem setor no Sigabio: aqui aparecem só as reuniões que você marcou.'
  document.getElementById('re-topo').innerHTML = `<div class="re-topo"><p class="re-frase">${frase}</p>
    <div class="re-acoes">${d.reunioes.length ? `<button type="button" class="btn btn-secondary" data-re="baixar">${bico('download')} Baixar relatório</button>` : ''}${d.cria ? `<button type="button" class="btn btn-primary" data-re="nova">${bico('calendar')} Nova reunião</button>` : ''}</div></div>
    ${d.reunioes.length ? `<div class="re-filtros">${sel('re-per', 'Período', Object.entries(REU_PERIODOS))}${f.per === 'datas' ? data('re-de', 'De') + data('re-ate', 'Até') : ''}
      ${reVarios(d) ? sel('re-setor', 'Setor que organizou', [['', 'Todos'], ...d.setores.map(s => [s.id, s.sigla]), ...(reSemSetor(d) ? [[REU_SEM, 'Sem setor']] : [])]) : ''}${(d.projetos || []).length ? sel('re-projeto', 'Projeto', [['', 'Todos'], ...d.projetos.map(p => [p, p]), [REU_SEM, 'Sem projeto']]) : ''}</div>` : ''}`
}
function reFiltrar(muda) {
  Object.assign(RE.f, muda); RE.todas = false
  const { per, ...resto } = RE.f
  imtEndereco({ ...resto, per: per === '12m' ? '' : per })
  rePintar()
}
function reMudou(ev) {
  const id = ev.target.dataset.reF
  if (!id) return
  const v = ev.target.value, limpa = id === 'per' && v !== 'datas' ? { de: '', ate: '' } : {}
  // ao escolher as datas, começa pelo período que estava na tela
  const p = id === 'per' && v === 'datas' ? reuPeriodo(RE.f, RE.d.hoje) : null
  reFiltrar({ [id]: v, ...limpa, ...(p ? { de: p.de || '', ate: p.ate || RE.d.hoje } : {}) })
  if (id === 'per') { reTopo(); document.getElementById('re-per').focus() }
}
function reClique(ev) {
  const t = ev.target.closest('[data-re], [data-re-ver], [data-re-medida], [data-re-setor], [data-re-abrir]')
  if (!t) return
  const x = t.dataset
  if (x.re === 'de-novo') { document.getElementById('re-corpo').innerHTML = skeletonBlocoHTML(8); reCarregar(); return }
  if (x.re === 'baixar') { reBaixar(); return }
  if (x.re === 'nova') { if (TF.apoio) tfNova(true); else toast('As tarefas ainda não carregaram. Tente de novo em instantes.', 'warning'); return }
  if (x.reAbrir) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); tfAbrirNaLista(x.reAbrir); return }   // com Ctrl, o link abre noutra guia
  if (x.re === 'limpar') { RE.f = reuFiltro({}, RE.d); reFiltrar({}); reTopo(); return }
  if (x.re === 'todas') { RE.todas = true; reTabela(); const a = document.querySelectorAll('#re-lista tbody a')[RE_MOSTRA]; if (a) a.focus(); return }
  if (x.reVer) reFiltrar({ pede: RE.f.pede === x.reVer ? '' : x.reVer })
  else if (x.reMedida) { RE.medida = x.reMedida; rePintar() }
  else if ('reSetor' in x) { const v = x.reSetor || REU_SEM; reFiltrar({ setor: RE.f.setor === v ? '' : v }); reTopo() }
  const de = document.getElementById(t.id)   // a parte foi refeita: o foco volta ao mesmo botão
  if (de) de.focus({ preventScroll: true })
}

// ── Peças ───────────────────────────────────────────────────────────
const reCaixa = (titulo, sub, html, id) => `<section class="card re-cx"${id ? ` id="${id}"` : ''}><h3>${titulo}</h3>${sub ? `<p class="re-sub">${sub}</p>` : ''}${html}</section>`
const reKpi = (valor, rotulo, sub) => `<div class="kpi-card neutro"><div class="kpi-valor">${valor}</div><div class="kpi-label">${rotulo}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`
// barra deitada, com o número ao lado: o texto diz tudo, a barra só compara
const reLinha = (nome, n, max, pct) => `<span class="re-nome">${esc(nome)}</span><span class="re-trilho" aria-hidden="true"><i style="width:${max ? (n || 0) / max * 100 : 0}%"></i></span><b>${n == null ? '—' : n + (pct ? '%' : '')}</b>`
const reBarras = l => { const m = Math.max(1, ...l.map(x => x.n)); return `<ul class="re-barras">${l.map(x => `<li>${reLinha(x.nome, x.n, m)}</li>`).join('')}</ul>` }
const reColunas = (l, k) => { const m = Math.max(1, ...l.map(c => c[k])); return `<ul class="re-colunas">${l.map(c => `<li><b>${c[k]}</b><i aria-hidden="true" style="height:${Math.round(c[k] / m * 80)}px"></i><span>${c.rotulo}${c.ano ? `<br>${c.ano}` : ''}</span></li>`).join('')}</ul>` }
const reLegenda = l => `<ul class="re-legenda">${l.map(([c, r]) => `<li><i class="re-${c}"></i>${r}</li>`).join('')}</ul>`
// partes: [classe, nome, n]. Na fatia fina o número não cabe: fica no título e no texto para leitor de tela.
function rePilha(rotulo, partes, pct, nota) {
  const t = reuSoma(partes, p => p[2]), txt = p => pct ? reuPct(p[2], t) + '%' : String(p[2])
  return `<li><span class="re-nome">${esc(rotulo)}</span>${t ? `<span class="re-pilha" aria-hidden="true">${partes.filter(p => p[2]).map(p => `<i class="re-${p[0]}" style="flex-grow:${p[2]}" title="${p[1]}: ${p[2]}${pct ? ` (${txt(p)})` : ''}">${p[2] / t >= (pct ? .16 : .1) ? txt(p) : ''}</i>`).join('')}</span><span class="imt-so-leitor">${partes.filter(p => p[2]).map(p => `${p[1]}: ${txt(p)}`).join(', ')}</span>` : `<span class="re-vazio">${nota}</span>`}</li>`
}

// ── Corpo ───────────────────────────────────────────────────────────
const RE_GENERO = [['mulher', 'Mulheres'], ['homem', 'Homens'], ['outro', 'Outro'], ['nao_disse', 'Não informado']]
const RE_TAREFAS = [['feitas', 'Concluídas'], ['andam', 'Em andamento'], ['vencidas', 'Vencidas']]
function rePintar() {
  const { d, f } = RE, el = document.getElementById('re-corpo'), l = reuFiltrar(d, f)
  if (!d.reunioes.length) { el.innerHTML = reCaixa('Nenhuma reunião por aqui ainda', '', `<p class="re-sub">${d.cria ? 'Marque a primeira. Ela entra neste painel sozinha, com a lista de presença e as tarefas que saírem dela.' : 'Elas aparecem aqui quando alguém do setor marcar.'}</p>`); return }
  if (!l.length) { el.innerHTML = reCaixa('Nenhuma reunião com estes filtros', '', '<p class="re-sub">Troque o período, o setor ou o projeto.</p><button type="button" class="btn btn-secondary" data-re="limpar">Limpar filtros</button>'); return }
  const c = reuContas(l), col = reuColunas(l, f, d.hoje), varios = reVarios(d)
  el.innerHTML = `${c.realizadas ? `<div class="re-kpis">${[
      reKpi(c.realizadas, c.realizadas === 1 ? 'reunião realizada' : 'reuniões realizadas', [c.marcadas && `mais ${reuQtd(c.marcadas, 'marcada', 'marcadas')}`, c.canceladas && reuQtd(c.canceladas, 'cancelada', 'canceladas')].filter(Boolean).join(' e ')),
      reKpi(c.presencas, c.presencas === 1 ? 'presença' : 'presenças', c.presencas ? `de cerca de ${reuQtd(c.pessoas, 'pessoa', 'pessoas')}` : ''), reKpi(c.comparecimento == null ? '—' : c.comparecimento + '%', 'dos chamados compareceram', c.comparecimento == null ? 'ninguém assinou a lista' : ''),
      reKpi(c.concluidas == null ? '—' : c.concluidas + '%', 'das tarefas concluídas', c.tarefas ? `de ${reuQtd(c.tarefas, 'que saiu', 'que saíram')} das reuniões` : 'nenhuma saiu das reuniões')].join('')}</div>` : ''}
    ${reCaixa('Pede atenção', c.realizadas ? '' : 'Nenhuma reunião aconteceu ainda neste período.', `<div class="re-atencao">${Object.entries(REU_ATENCAO).map(([k, a]) => { const n = l.filter(a.vale).length; return `<button type="button" id="re-ver-${k}" data-re-ver="${k}" class="${n ? 'tem' : ''}" aria-pressed="${f.pede === k}"${n || f.pede === k ? '' : ' disabled'}><b>${n}</b> <span>${a.frase[n === 1 ? 0 : 1]}</span></button>` }).join('')}</div>`)}
    ${c.realizadas ? `${col.length > 1 ? `<div class="re-dois">${reCaixa(col[0].chave.length === 4 ? 'Reuniões por ano' : 'Reuniões por mês', 'Quantas aconteceram', reColunas(col, 'reunioes'))}${reCaixa(col[0].chave.length === 4 ? 'Presenças por ano' : 'Presenças por mês', 'Quem assinou a lista, da SEMA e de fora', reColunas(col, 'presencas'))}</div>` : ''}
    <div class="re-dois">${varios ? reSetores() : ''}${reOrigens(l, c)}</div>
    ${d.super || d.chefia ? `<div id="re-publico">${reCaixa('Quem participou', '', skeletonBlocoHTML(4))}</div>` : ''}
    <div class="re-dois"><div id="re-genero" hidden></div>${reTarefas(l, c)}</div>` : ''}
    <div id="re-lista"></div>`
  reTabela()
  if (c.realizadas && (d.super || d.chefia)) rePublico()
}
function reSetores() {
  const m = REU_MEDIDAS[RE.medida], s = reuSetores(RE.d, RE.f, RE.medida), max = m.pct ? 100 : Math.max(1, ...s.map(x => x.valor || 0)), sel = RE.f.setor === REU_SEM ? '' : RE.f.setor
  return reCaixa('Por setor que organizou', 'O clique no setor filtra o painel', `<div class="re-seg" role="group" aria-label="O que comparar">${Object.entries(REU_MEDIDAS).map(([k, x]) => `<button type="button" id="re-m-${k}" data-re-medida="${k}" aria-pressed="${k === RE.medida}">${x.rotulo}</button>`).join('')}</div>
    <ul class="re-barras re-cliques">${s.map(x => `<li><button type="button" id="re-s-${x.id || 'sem'}" data-re-setor="${esc(x.id)}" aria-pressed="${!!RE.f.setor && sel === x.id}" class="${RE.f.setor && sel !== x.id ? 'fraco' : ''}">${reLinha(x.sigla, x.valor, max, m.pct)}</button></li>`).join('')}</ul>${m.pct ? '<p class="imt-nota">Reunião em que ninguém assinou a lista fica fora desta conta.</p>' : ''}`)
}
function reOrigens(l, c) {
  const o = reuOrigens(RE.d, l), max = Math.max(1, ...[...o.sema.linhas, ...o.fora.linhas].map(x => x.n)), lista = x => `<ul class="re-barras">${x.linhas.map(y => `<li>${reLinha(y.nome, y.n, max)}</li>`).join('')}</ul>`
  return reCaixa('De onde são os participantes', c.presencas ? `Presenças: ${o.sema.total} da SEMA e ${o.fora.total} de fora` : 'Ninguém assinou a lista nestas reuniões', `${o.sema.total ? lista(o.sema) : ''}${o.fora.total ? `${o.sema.total ? '<h4>De fora</h4>' : ''}${lista(o.fora)}` : ''}`)
}
function reTarefas(l, c) {
  const s = reVarios(RE.d) ? reuSetores(RE.d, RE.f).filter(x => !RE.f.setor || x.id === (RE.f.setor === REU_SEM ? '' : RE.f.setor)) : [{ sigla: 'Tarefas', reunioes: reuRealizadas(l) }]
  const partes = x => { const k = reuContas(x.reunioes); return [['feitas', 'Concluídas', k.feitas], ['andam', 'Em andamento', k.abertas - k.vencidas], ['vencidas', 'Vencidas', k.vencidas]] }
  return reCaixa('O que saiu das reuniões', c.tarefas ? `Tarefas criadas a partir delas: ${c.tarefas}${c.vencidas ? `, ${reuQtd(c.vencidas, 'vencida', 'vencidas')}` : ''}` : 'Nenhuma tarefa ainda. Na ficha da reunião, use “Criar tarefa a partir desta”.', c.tarefas ? `${reLegenda(RE_TAREFAS)}<ul class="re-pilhas">${s.map(x => rePilha(x.sigla, partes(x), false, 'nenhuma tarefa')).join('')}</ul>` : '')
}

// ── O público: outra leitura, já somada e com a trava de 5 respostas ─
async function rePublico() {
  const p = reuParametros(RE.f, RE.d.hoje), chave = JSON.stringify(p)
  let r = RE.publico.get(chave)
  if (!r) { r = await reRpc('reunioes_publico', p); if (!r.error) RE.publico.set(chave, r) }
  const el = document.getElementById('re-publico')
  if (!el || JSON.stringify(reuParametros(RE.f, RE.d.hoje)) !== chave) return   // o filtro mudou enquanto lia
  if (r.error || !r.data) { el.innerHTML = reCaixa('Quem participou', `Esta parte não carregou${r.error ? ': ' + esc(r.error.message) : '.'}`, '<button type="button" class="btn btn-sm btn-secondary" data-re="de-novo">Tentar de novo</button>'); return }
  const x = r.data
  el.innerHTML = reCaixa('Quem participou', esc(reuPublicoTexto(x)), x.genero ? `<div class="re-tres">${Object.entries(REU_PUBLICO).map(([k, [rotulo]]) => `<div><h4>${rotulo}</h4>${reBarras(reuPublicoLinhas(x, k))}</div>`).join('')}</div>` : '')
  const g = document.getElementById('re-genero'), s = x.por_setor.filter(y => y.genero)
  g.hidden = !reVarios(RE.d) || !s.length
  if (!g.hidden) g.innerHTML = reCaixa('Gênero em cada setor', 'Parte das respostas, nas reuniões que o setor organizou', `${reLegenda(RE_GENERO)}<ul class="re-pilhas">${x.por_setor.map(y => ({ ...y, sigla: reuSigla(RE.d, y.setor) })).sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR')).map(y => rePilha(y.sigla, y.genero ? RE_GENERO.map(([k, n]) => [k, n, y.genero[k] || 0]) : [], true, 'menos de 5 respostas')).join('')}</ul>`)
}

// ── A lista ─────────────────────────────────────────────────────────
const RE_MOSTRA = 10
function reTabela() {
  const { d, f } = RE, a = REU_ATENCAO[f.pede], l = reuFiltrar(d, f).filter(r => !a || a.vale(r)), mostra = RE.todas || a ? l : l.slice(0, RE_MOSTRA), varios = reVarios(d)
  const cel = (rotulo, html, cls = '') => `<td data-r="${rotulo}" class="${cls}${html === '—' ? ' re-nada' : ''}">${html}</td>`
  const linha = r => {
    const [s, pede] = reuSituacao(r), feita = r.estado === 'realizada', n = r.feitas + r.abertas
    return `<tr><td class="re-dia">${reuBr(r.dia).slice(0, 5)}${r.dia.slice(0, 4) === d.hoje.slice(0, 4) ? '' : '/' + r.dia.slice(0, 4)}</td><td class="re-tit"><a class="imt-link" href="tarefas.html?item=${esc(r.id)}" data-re-abrir="${esc(r.id)}">${esc(r.titulo)}</a>${r.restrita ? ' <span class="imt-meta">restrita</span>' : ''}</td>
      ${varios ? cel('Setor', esc(reuSigla(d, r.setor))) : ''}${cel('Projeto', esc(r.projeto || '—'))}${cel('Vieram', !feita ? '—' : r.presencas.length ? `${reuDaLista(r)} de ${r.chamados}` : '<span class="re-pede">sem lista</span>', 'num')}${cel('De fora', feita && r.presencas.length ? reuDeFora(r) : '—', 'num')}
      ${cel('Situação', pede ? `<span class="re-pede">${s}</span>` : s)}${cel('Tarefas', `${reuTarefas(r)}${r.vencidas ? ` <span class="re-pede">${reuQtd(r.vencidas, 'vencida', 'vencidas')}</span>` : ''}`)}</tr>`
  }
  document.getElementById('re-lista').innerHTML = reCaixa(a ? `Reuniões que ${a.frase[1]}` : 'Todas as reuniões', `${mostra.length < l.length ? `As ${mostra.length} mais recentes de ${l.length}` : reuQtd(l.length, 'reunião', 'reuniões')}. O nome abre a ficha.`,
    `<div class="table-wrap"><table class="re-tab"><thead><tr><th>Dia</th><th>Reunião</th>${varios ? '<th>Setor</th>' : ''}<th>Projeto</th><th class="num">Vieram</th><th class="num">De fora</th><th>Situação</th><th>Tarefas feitas</th></tr></thead><tbody>${mostra.map(linha).join('')}</tbody></table></div>
    ${mostra.length < l.length ? `<button type="button" class="btn btn-secondary re-mais" data-re="todas">Mostrar todas</button>` : ''}`)
}
