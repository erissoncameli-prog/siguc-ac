// ── SIGUC-AC · ASL Fase 2 — abas Livro de demandas e Mapa do recurso ─────
// Usa o estado e as peças de js/asl-tela.js; as contas ficam em js/asl.js.
const ASL_ABAS = [['mesa', 'Mesa de decisões'], ['livro', 'Livro de demandas'], ['mapa', 'Mapa do recurso']]
const ASL_COLUNAS = [
  ['c', 'Código', d => d.c], ['nome', 'Demanda', d => aslNome(d)], [null, 'Realizado sobre planejado'],
  ['planejado', 'Planejado', d => d.planejado, 'n'], ['realizado', 'Realizado', d => d.realizado, 'n'], ['exec', 'Execução', d => _aslExec(d), 'n'], ['saldo', 'Saldo', d => d.saldo, 'n'],
]
const _aslV = { aba: 'mesa', sit: '', ordem: 'saldo', desce: true, aberta: null }
const _aslExec = d => (d.planejado ? d.realizado / d.planejado : 0)
const _aslExecTxt = d => (d.planejado ? `${_aslNf(100 * _aslExec(d))}%` : '—')

const aslAbasHTML = () => `<div class="mesa-abas asl-abas" role="tablist" aria-label="Visões do ASL">${ASL_ABAS.map(([k, n]) => `<button type="button" class="mesa-aba" role="tab" id="asl-aba-${k}" data-aba="${k}" aria-controls="asl-p-${k}">${n}</button>`).join('')}</div>`
const aslAbaDoEndereco = () => ASL_ABAS.find(([k]) => `#${k}` === location.hash)?.[0] || 'mesa'

function aslAba(k, foco = false) {
  _aslV.aba = k
  for (const [id] of ASL_ABAS) {
    const b = _aslEl(`asl-aba-${id}`)
    b.setAttribute('aria-selected', String(id === k)); b.tabIndex = id === k ? 0 : -1
    _aslEl(`asl-p-${id}`).hidden = id !== k
    if (foco && id === k) b.focus()
  }
  const alvo = k === 'mesa' ? location.pathname + location.search : `#${k}`
  if (aslAbaDoEndereco() !== k) history.replaceState(null, '', alvo)
  if (k === 'livro') aslLivro()
  if (k === 'mapa') aslMapa()
}

// ── Livro ─────────────────────────────────────────────────────
function aslLivro() {
  const { lista, total } = _asl.m, cont = new Map()
  for (const d of lista) cont.set(aslSituacao(d), (cont.get(aslSituacao(d)) || 0) + 1)
  if (!cont.has(_aslV.sit)) _aslV.sit = ''
  if (!lista.some(d => d.c === _aslV.aberta)) _aslV.aberta = [...lista].sort((a, b) => a.saldo - b.saldo)[0].c   // a mais estourada
  const chips = [['', 'Todas', lista.length], ...[...cont].sort((a, b) => b[1] - a[1]).map(([s, n]) => [s, s, n])]
  _aslEl('asl-p-livro').innerHTML = `<header class="asl-cab"><h1>${aslCurto(total.realizado)} realizados de ${aslCurto(total.planejado)}, ou ${aslPct(total.realizado, total.planejado)}</h1></header>
    <div class="asl-acoes" role="group" aria-label="Filtrar por situação">${chips.map(([s, r, n]) => `<button type="button" class="mesa-chip${s === _aslV.sit ? ' on' : ''}" data-sit="${esc(s)}" aria-pressed="${s === _aslV.sit}">${esc(r)} ${n}</button>`).join('')}</div>
    <div class="asl-livro"><section class="card asl-card" aria-label="Demandas"><div class="table-wrap"><table class="asl-tab asl-tab-livro">
      <thead><tr>${ASL_COLUNAS.map(([k, r, , cls = '']) => (k ? `<th scope="col" class="${cls}" data-col="${k}"><button type="button" class="asl-ord" data-ordem="${k}">${r}</button></th>` : `<th scope="col" class="asl-col-mini">${r}</th>`)).join('')}</tr></thead>
      <tbody id="asl-livro-corpo"></tbody><tfoot id="asl-livro-pe"></tfoot></table></div></section>
      <aside class="card asl-card" id="asl-aberta" aria-label="Demanda aberta" aria-live="polite"></aside></div>`
  _aslLivroCorpo()
  _aslAberta()
}

function _aslLivroCorpo() {
  const { sit, ordem, desce } = _aslV, valor = ASL_COLUNAS.find(c => c[0] === ordem)[2]
  const l = _asl.m.lista.filter(d => !sit || aslSituacao(d) === sit)
    .sort((a, b) => { const x = valor(a), y = valor(b), r = typeof x === 'number' ? x - y : x.localeCompare(y, 'pt-BR'); return desce ? -r : r })
  const max = Math.max(1, ..._asl.m.lista.map(d => Math.max(d.planejado, d.realizado))), soma = k => l.reduce((s, d) => s + d[k], 0)
  const geral = { planejado: soma('planejado'), realizado: soma('realizado'), saldo: soma('saldo') }
  _aslEl('asl-livro-corpo').innerHTML = l.map(d => `<tr data-linha="${d.c}">${_aslTd('Código', d.c)}<th scope="row"><button type="button" class="asl-link" data-abre="${d.c}">${esc(aslNome(d))}</button><span class="asl-obs${d.situacao === 'Parada' ? ' asl-neg' : ''}">${esc(d.situacao || 'Sem situação')}</span></th>
    ${_aslTd('', `<span class="asl-trilho" role="img" aria-label="${_aslExecTxt(d)} executado"><i style="width:${100 * d.planejado / max}%"></i><b class="${d.saldo < 0 ? 'passou' : ''}" style="width:${100 * d.realizado / max}%"></b></span>`)}
    ${_aslTd('Planejado', _aslNf(d.planejado), 'n')}${_aslTd('Realizado', _aslNf(d.realizado), 'n')}${_aslTd('Execução', _aslExecTxt(d), 'n')}${_aslTd('Saldo', _aslMenos(d.saldo), d.saldo < 0 ? 'n asl-neg' : 'n')}</tr>`).join('')
  _aslEl('asl-livro-pe').innerHTML = `<tr>${_aslTd('Demandas', l.length)}<th scope="row">Total${sit ? ` em ${esc(sit)}` : ''}</th><td class="asl-vago"></td>
    ${_aslTd('Planejado', _aslNf(geral.planejado), 'n')}${_aslTd('Realizado', _aslNf(geral.realizado), 'n')}${_aslTd('Execução', _aslExecTxt(geral), 'n')}${_aslTd('Saldo', _aslMenos(geral.saldo), 'n')}</tr>`
  document.querySelectorAll('#asl-p-livro [data-col]').forEach(th => (th.dataset.col === ordem ? th.setAttribute('aria-sort', desce ? 'descending' : 'ascending') : th.removeAttribute('aria-sort')))
  document.querySelectorAll('#asl-p-livro [data-sit]').forEach(b => { b.classList.toggle('on', b.dataset.sit === sit); b.setAttribute('aria-pressed', String(b.dataset.sit === sit)) })
  _aslMarcaAberta()
}
const _aslMenos = v => `${v <= -.5 ? '−' : ''}${_aslNf(Math.abs(v))}`

function _aslMarcaAberta() {
  document.querySelectorAll('#asl-livro-corpo tr').forEach(tr => tr.classList.toggle('aberta', tr.dataset.linha === _aslV.aberta))
}

const _aslBarrasHTML = (l, cor) => {
  const max = Math.max(1, ...l.map(x => x.v))
  return `<ul class="asl-barras">${l.map(x => `<li><span>${x.html || esc(x.nome)}</span><b>${aslCurto(x.v)}</b><i style="width:${100 * Math.max(0, x.v) / max}%;background:${x.cor || cor}"></i></li>`).join('')}</ul>`
}
const aslGastosHTML = demandas => {
  const g = aslGastos(demandas)
  return g.length ? _aslBarrasHTML(g.map(x => ({ ...x, nome: x.nome + (x.n && demandas.length === 1 ? `, ${_aslPlural(x.n, 'item', 'itens')}` : '') })), 'var(--asl-gasto)') : '<p>Nada foi gasto ainda.</p>'
}

function _aslAberta() {
  const d = _asl.m.lista.find(x => x.c === _aslV.aberta), passou = d.saldo < 0
  _aslEl('asl-aberta').innerHTML = `<div><p>Demanda aberta: ${d.c}</p><h2>${esc(aslNome(d))}</h2></div>
    <div><strong class="asl-grande${passou ? ' asl-neg' : ''}">${_aslExecTxt(d)}</strong><p>${passou ? `do planejado. Passou ${aslCurto(-d.saldo)} dos ${aslCurto(d.planejado)} previstos.` : `executado. Faltam ${aslCurto(d.saldo)} de ${aslCurto(d.planejado)}.`}</p></div>
    <div><h3>Como foi gasto</h3>${aslGastosHTML([d])}</div>
    <p>${esc(d.situacao || 'Sem situação')}. Linha do POA: ${esc(d.linha || 'sem informação')}.</p>
    <button type="button" class="btn btn-secondary" data-ficha="${d.c}">Ver a ficha${d.itens.length ? ` e ${_aslPlural(d.itens.length, 'subitem', 'subitens')}` : ''}</button>`
}

// Em tela estreita não há painel ao lado (css/asl.css): ali o clique abre a ficha, que traz os mesmos gastos.
function aslAbrirNoLivro(c) {
  _aslV.aberta = c
  _aslMarcaAberta()
  _aslAberta()
  if (!matchMedia('(min-width: 1280px)').matches) aslFicha(c)
}

// ── Mapa ──────────────────────────────────────────────────────
function aslMapa() {
  const { lista, total } = _asl.m, temas = aslPorTema(lista, _asl.d.temas || {})
  const semGasto = lista.filter(d => d.realizado <= 0 && d.planejado > 0).sort((a, b) => b.planejado - a.planejado)
  const parado = semGasto.reduce((s, d) => s + d.planejado, 0), cor = d => `var(--asl-t-${temas.find(t => t.lista.includes(d))?.k || 'sem'})`
  _aslEl('asl-p-mapa').innerHTML = `<header class="asl-cab"><h1>${semGasto.length ? `${aslCurto(parado)} de ${aslCurto(total.planejado)} estão em demandas que ainda não gastaram nada` : 'Todas as demandas já começaram a gastar'}</h1>
      <p>O tamanho de cada bloco é o valor planejado. A parte escura, de baixo para cima, é o que já foi realizado.</p></header>
    <section class="card asl-card" aria-label="Planejado por tema"><div class="asl-mapa" id="asl-mapa">${temas.map(t => `<div class="asl-tema" style="flex:${t.planejado} 1 0;--fundo:var(--asl-f-${t.k || 'sem'});--cheio:var(--asl-t-${t.k || 'sem'})">
      <div class="asl-tema-cab"><h2>${t.nome}</h2><p>${aslCurto(t.realizado)} de ${aslCurto(t.planejado)}, <b>${aslPct(t.realizado, t.planejado)}</b></p></div><div class="asl-blocos" data-tema="${t.k}"></div></div>`).join('')}</div></section>
    <div class="asl-duas asl-iguais"><section class="card asl-card"><h2>Em que o recurso foi gasto</h2>${aslGastosHTML(lista)}</section>
      <section class="card asl-card"><h2>Maiores demandas sem gasto</h2>${semGasto.length ? _aslBarrasHTML(semGasto.slice(0, 6).map(d => ({ html: _aslAbre(d.c, `${d.c} ${aslNome(d)}`), v: d.planejado, cor: cor(d) }))) : '<p>Nenhuma.</p>'}</section></div>
    <p class="asl-nota">Os temas são uma proposta de agrupamento, não vêm da planilha.${_asl.d.pode_editar ? ' Para mudar o tema de uma demanda, clique no bloco dela.' : ''}</p>`
  _aslDesenharBlocos()
}

function _aslDesenharBlocos() {
  const mapa = _aslEl('asl-mapa')
  if (!mapa || !mapa.clientWidth) return
  const temas = aslPorTema(_asl.m.lista, _asl.d.temas || {}), maior = Math.max(...temas.map(t => t.planejado))
  const empilhado = getComputedStyle(mapa).flexDirection === 'column'
  let primeiro = true
  for (const t of temas) {
    const cx = mapa.querySelector(`[data-tema="${t.k}"]`)
    // Empilhado (celular), a altura é que acompanha o valor do tema.
    const w = cx.clientWidth, h = empilhado ? Math.max(150, Math.round(440 * t.planejado / maior)) : 520
    cx.style.height = `${h}px`
    cx.innerHTML = aslBlocos(t.lista.map(d => d.planejado), w, h).map((r, i) => {
      const d = t.lista[i], exec = 100 * Math.min(1, Math.max(0, _aslExec(d))), nome = aslNome(d), dica = `${d.c} ${nome}: ${aslCurto(d.planejado)}, ${_aslExecTxt(d)} realizado`
      const grande = r.w >= 190 && r.h >= 96, medio = r.w >= 120 && r.h >= 84
      const rotulo = grande || medio ? `<b>${esc(nome)}</b><small>${d.c}, ${aslCurto(d.planejado)}, ${_aslExecTxt(d)}</small>` : r.w >= 44 && r.h >= 26 ? `<b>${d.c}</b>` : ''
      const tab = primeiro ? 0 : -1
      primeiro = false
      return `<button type="button" tabindex="${tab}" data-ficha="${d.c}" title="${esc(dica)}" aria-label="${esc(dica)}" class="${grande ? 'grande' : ''}" style="left:${100 * r.x / w}%;top:${100 * r.y / h}%;width:${100 * r.w / w}%;height:${100 * r.h / h}%"><i style="height:${exec}%"></i>${rotulo && `<span>${rotulo}</span>`}</button>`
    }).join('')
  }
}

async function aslMudarTema(c, tema) {
  const { error } = await db.rpc('asl_tema_definir', { p_codigo: c, p_tema: tema || null })
  if (error) { console.error(error); toast('Não foi possível mudar o tema. Tente de novo.', 'error'); return false }
  _asl.d.temas = { ..._asl.d.temas, [c]: tema }
  if (_aslV.aba === 'mapa') aslMapa()
  toast('Tema salvo.', 'success')
  return true
}

function aslVisoesLigar(raiz) {
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('button')
    if (!b) return
    const { aba, sit, ordem, abre } = b.dataset
    if (aba) aslAba(aba)
    else if (sit != null) { _aslV.sit = sit; _aslLivroCorpo() }
    else if (ordem) {
      const texto = ['c', 'nome'].includes(ordem)
      _aslV.desce = _aslV.ordem === ordem ? !_aslV.desce : !texto
      _aslV.ordem = ordem
      _aslLivroCorpo()
    } else if (abre) aslAbrirNoLivro(abre)
  })
  // Setas: entre as abas e entre os blocos do mapa (uma parada de Tab em cada conjunto).
  raiz.addEventListener('keydown', ev => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]
    const conj = ev.target.closest('.asl-abas, .asl-mapa')
    if (!passo || !conj || ev.target.tagName !== 'BUTTON') return
    ev.preventDefault()
    const l = [...conj.querySelectorAll('button')], b = l[(l.indexOf(ev.target) + passo + l.length) % l.length]
    if (b.dataset.aba) aslAba(b.dataset.aba, true)
    else { ev.target.tabIndex = -1; b.tabIndex = 0; b.focus() }
  })
  addEventListener('hashchange', () => { if (_asl.m) aslAba(aslAbaDoEndereco()) })
  let larg = 0
  new ResizeObserver(() => { if (_aslV.aba === 'mapa' && raiz.clientWidth !== larg) { larg = raiz.clientWidth; _aslDesenharBlocos() } }).observe(raiz)
}
