// ── SIGUC-AC · ASL Fase 2 — a tela (pages/asl.html) ──────────────────
// Leitura da planilha e contas em js/asl.js; abas Livro e Mapa em js/asl-visoes.js; banco nas migrations 418 e 429.
const _asl = { d: null, m: null, faixa: 'parado', busca: '' }
const _aslEl = id => document.getElementById(id)
const aslNome = d => _asl.d.nomes[d.c] || aslTitulo(d.nome)
const _aslCor = i => `var(--asl-${i + 1})`
const _aslTd = (rotulo, html, cls = '') => `<td data-l="${rotulo}"${cls && ` class="${cls}"`}>${html}</td>`
const _aslAbre = (c, txt = c) => `<button type="button" class="asl-link" data-ficha="${esc(c)}">${esc(txt)}</button>`
const _aslPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

async function aslCarregar() {
  const { data, error } = await db.rpc('asl_dados')
  if (error) throw error
  if (!data) throw new Error('asl_dados vazio')
  _asl.d = data
  _asl.m = data.planilha ? aslCalcular(data.planilha.demandas) : null
}

function aslRender() {
  const { d, m } = _asl
  const enviar = d.pode_editar ? `<button type="button" class="btn btn-primary" id="asl-enviar">${bico('upload')} Atualizar planilha</button>
    <input type="file" id="asl-arquivo" accept=".xlsx" hidden>` : ''
  const voltar = d.pode_editar && d.anterior ? '<button type="button" class="btn btn-secondary" id="asl-voltar">Voltar à planilha anterior</button>' : ''
  if (!m) {
    _aslEl('asl').innerHTML = `<header class="asl-cab"><div><p class="asl-sobre">ASL Fase 2, POA 3, SEMA Acre</p><h1>Nenhuma planilha carregada</h1>
      <p>${d.pode_editar ? 'Envie a planilha de execução que a FGV exporta do Monday.' : 'Quem edita o módulo ainda não enviou a planilha de execução.'}</p></div></header><div class="asl-acoes">${enviar}</div>`
    return
  }
  const t = m.total, soma = ASL_FAIXAS.reduce((s, [k]) => s + Math.max(0, t[k]), 0) || 1
  // A barra repete a legenda logo abaixo: serve ao mouse, e o teclado e o leitor de tela usam a legenda.
  _aslEl('asl').innerHTML = `
    <div class="asl-topo"><p class="asl-sobre">ASL Fase 2, POA 3, SEMA Acre</p>${aslAbasHTML()}</div>
    <div class="asl-painel" role="tabpanel" id="asl-p-mesa" aria-labelledby="asl-aba-mesa">
    <header class="asl-cab"><h1>${esc(aslManchete(t))}</h1></header>
    <section class="card asl-card" aria-label="Divisão do planejado">
      <div class="asl-barra" aria-hidden="true">${ASL_FAIXAS.map(([k, n], i) => `<button type="button" tabindex="-1" data-faixa="${k}" data-rolar title="${n}: ${aslCheio(t[k])}" style="width:${100 * Math.max(0, t[k]) / soma}%;background:${_aslCor(i)}"></button>`).join('')}</div>
      <div class="asl-faixas">${ASL_FAIXAS.map(([k, n], i) => `<button type="button" data-faixa="${k}" aria-pressed="false"><span><i style="background:${_aslCor(i)}"></i>${n}</span><strong>${aslCurto(t[k])}</strong><small>${aslPct(t[k], t.planejado)} do planejado</small></button>`).join('')}</div>
    </section>
    <div class="asl-duas"><section class="card asl-card">${_aslCadeiasHTML()}</section>
      <section class="card asl-card" id="asl-pend"></section></div>
    <section class="card asl-card" id="asl-dem"><div class="asl-card-cab"><h2 id="asl-dem-tit" aria-live="polite"></h2>
      <div class="asl-acoes"><input class="form-control" type="search" id="asl-busca" placeholder="Buscar por nome ou código" aria-label="Buscar demanda" value="${esc(_asl.busca)}"><button type="button" class="btn btn-secondary" data-faixa="">Ver todas</button></div></div>
      <div class="table-wrap"><table class="asl-tab"><thead><tr><th scope="col">Demanda</th><th scope="col">Situação</th><th scope="col" class="asl-col-mini">Divisão do planejado</th><th scope="col" class="n">Planejado</th><th scope="col" class="n" id="asl-col"></th></tr></thead><tbody id="asl-dem-corpo"></tbody></table></div></section>
    <section class="card asl-card" id="asl-con"><h2>Contratos assinados</h2>${_aslContratosHTML()}</section>
    </div>
    <div class="asl-painel" role="tabpanel" id="asl-p-livro" aria-labelledby="asl-aba-livro" hidden></div>
    <div class="asl-painel" role="tabpanel" id="asl-p-mapa" aria-labelledby="asl-aba-mapa" hidden></div>
    <footer class="asl-pe"><p>Planilha em uso: ${esc(d.planilha.nome)}, enviada em ${aslData(new Date(Date.parse(d.planilha.enviada_em) - 5 * 3600 * 1000).toISOString())}. ${_aslPlural(m.lista.length, 'demanda', 'demandas')} da SEMA Acre. As faixas usam a situação dos subitens, e as dependências vêm dos comentários da planilha.</p>
      <div class="asl-acoes">${voltar}${enviar}</div></footer>`
  aslListar()
  aslPendencias()
  aslAba(_aslV.aba)
}

function _aslCadeiasHTML() {
  const NUM = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis']
  return _asl.m.cadeias.map(({ raiz, presas }) => `<h2>Uma demanda segura ${presas.length === 1 ? 'outra' : `outras ${NUM[presas.length] || presas.length}`}</h2>
    <div class="asl-cadeia"><button type="button" class="asl-raiz" data-ficha="${raiz.c}"><b>${raiz.c} ${esc(aslNome(raiz))}</b><strong>${aslCurto(raiz.planejado)}</strong><span>${esc(raiz.situacao || 'Sem situação')}. Termo de referência: ${esc((raiz.docs[0]?.[1] || 'sem informação').toLowerCase())}</span></button>
    <div class="asl-presas"><p>Aguardam a ${raiz.c} para começar:</p>${presas.map(p => `<div>${_aslAbre(p.c, `${p.c} ${aslNome(p)}`)}<b>${aslCurto(p.planejado)}</b></div>`).join('')}
      <div><b>Saldo total, com a ${raiz.c}</b><b>${aslCurto(presas.reduce((s, p) => s + p.saldo, raiz.saldo))}</b></div></div></div>`).join('')
    || '<h2>Nenhuma demanda presa a outra</h2><p>A planilha não traz comentários de atividade condicionada.</p>'
}

function _aslContratosHTML() {
  const l = _asl.m.contratos
  if (!l.length) return '<p>Nenhum contrato registrado na planilha.</p>'
  return `<div class="table-wrap"><table class="asl-tab"><thead><tr><th scope="col">Fornecedor</th><th scope="col">Demanda</th><th scope="col" class="n">Contratado</th><th scope="col" class="n">Realizado</th><th scope="col">Produtos</th></tr></thead><tbody>${l.map(c => `<tr>
    <th scope="row">${esc(aslTitulo(c.fornecedor || 'Sem fornecedor'))}</th>${_aslTd('Demanda', _aslAbre(c.c))}${_aslTd('Contratado', aslCheio(c.valor), 'n')}${_aslTd('Realizado', aslCheio(c.pago), 'n')}
    ${_aslTd('Produtos', `<span class="asl-prods">${c.produtos.map(p => `<span class="badge ${p.realizado ? 'badge-verde' : 'badge-cinza'}" title="${esc(p.situacao || 'sem situação')}, ${aslCheio(p.planejado)}">${esc((p.n.match(/P\d+/) || ['P'])[0])}${p.realizado ? ' realizado' : ''}</span>`).join('')}</span>`)}</tr>`).join('')}</tbody></table></div>`
}

function _aslMini(d) {
  const base = Math.max(d.planejado, d.realizado, 1)
  return `<span class="asl-mini" role="img" aria-label="${aslPct(d.realizado, d.planejado)} realizado">${ASL_FAIXAS.map(([k], i) => (d.f[k] > 0 ? `<i style="width:${100 * d.f[k] / base}%;background:${_aslCor(i)}"></i>` : '')).join('')}</span>`
}

// Com busca, procura em todas as demandas; sem busca, mostra as da faixa escolhida.
function aslListar() {
  const q = _asl.busca.trim().toLowerCase(), faixa = q ? null : ASL_FAIXAS.find(f => f[0] === _asl.faixa), k = faixa?.[0]
  const v = d => (k ? d.f[k] : d.saldo)
  const l = _asl.m.lista.filter(d => (q ? `${d.c} ${aslNome(d)} ${d.nome} ${d.atividade}`.toLowerCase().includes(q) : !k || Math.abs(v(d)) > .005)).sort((a, b) => v(b) - v(a))
  _aslEl('asl-dem-tit').textContent = q ? `Demandas encontradas: ${l.length}` : faixa ? `${faixa[1]}: ${_aslPlural(l.length, 'demanda', 'demandas')}` : `Todas as ${l.length} demandas`
  const col = k ? 'Nesta faixa' : 'Saldo'
  _aslEl('asl-col').textContent = col
  _aslEl('asl-dem-corpo').innerHTML = l.map(d => `<tr><th scope="row">${_aslAbre(d.c, `${d.c} ${aslNome(d)}`)}</th>${_aslTd('Situação', esc(d.situacao || 'sem informação'))}${_aslTd('Divisão', _aslMini(d))}${_aslTd('Planejado', aslCheio(d.planejado), 'n')}${_aslTd(col, aslCheio(v(d)), v(d) < 0 ? 'n asl-neg' : 'n')}</tr>`).join('')
    || '<tr><td colspan="5">Nenhuma demanda encontrada.</td></tr>'
  document.querySelectorAll('#asl .asl-faixas button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.faixa === k)))
}

// ── Pendências ────────────────────────────────────────────────
function aslPendencias() {
  const ed = _asl.d.pode_editar, h = aslHoje()
  const linha = p => `<tr><td data-l="Feito"><input type="checkbox" data-feito="${p.id}" aria-label="Marcar como feita: ${esc(p.acao)}"${p.feito ? ' checked' : ''}${ed ? '' : ' disabled'}></td>
    <th scope="row">${ed ? `<button type="button" class="asl-link" data-edita="${p.id}">${esc(p.acao)}</button>` : esc(p.acao)}${p.demanda ? ` <span class="asl-min">${esc(p.demanda)}</span>` : ''}${!ed && p.obs ? `<span class="asl-obs">${esc(p.obs)}</span>` : ''}</th>
    ${_aslTd('Com quem', esc(p.com_quem || 'A definir'))}${_aslTd('Prazo', p.prazo ? aslData(p.prazo) + (!p.feito && p.prazo < h ? ' (vencido)' : '') : 'sem prazo', !p.feito && p.prazo && p.prazo < h ? 'asl-neg' : '')}${_aslTd('Valor', Number(p.valor) ? aslCurto(Number(p.valor)) : '—', 'n')}</tr>`
  const cabeca = '<thead><tr><th scope="col">Feito</th><th scope="col">Ação</th><th scope="col">Com quem está</th><th scope="col">Prazo</th><th scope="col" class="n">Valor</th></tr></thead>'
  const tabela = l => `<div class="table-wrap"><table class="asl-tab asl-tab-pend">${cabeca}<tbody>${l.map(linha).join('')}</tbody></table></div>`
  const abertas = _asl.d.pendencias.filter(p => !p.feito).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9') || (b.valor || 0) - (a.valor || 0))
  const feitas = _asl.d.pendencias.filter(p => p.feito)
  _aslEl('asl-pend').innerHTML = `<div class="asl-card-cab"><h2>O que precisa de decisão</h2>${ed ? '<button type="button" class="btn btn-secondary" id="asl-nova">Nova pendência</button>' : ''}</div>
    ${abertas.length ? tabela(abertas) : '<p>Nenhuma pendência aberta.</p>'}${feitas.length ? `<details><summary>Feitas (${feitas.length})</summary>${tabela(feitas)}</details>` : ''}`
}

// `.select()` é de propósito: UPDATE barrado pela RLS volta sem erro e com zero linhas.
async function aslGravar(fn, ok) {
  try {
    const { data, error } = await fn()
    if (error) throw error
    if (!data?.length) throw new Error('nenhuma linha gravada')
  } catch (e) {
    console.error(e)
    toast('Não foi possível salvar. Confira os campos e tente de novo.', 'error')
    aslPendencias()
    return false
  }
  toast(ok, 'success')
  try { await aslCarregar() } catch (e) { console.error(e); toast('Salvo, mas a tela não atualizou. Recarregue a página.', 'warning') }
  aslPendencias()
  return true
}

function _aslJanela(titulo, corpo, rodape, form = false) {
  _aslEl('asl-janela')?.remove()
  const ov = document.createElement('div')
  ov.id = 'asl-janela'; ov.className = 'modal-overlay aberto asl-jan'
  const tag = form ? 'form' : 'div'
  ov.innerHTML = `<div class="modal"><${tag} class="asl-jan-in"><div class="modal-header"><h2 class="modal-title">${esc(titulo)}</h2><button type="button" class="modal-close" aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">${corpo}</div>${rodape ? `<div class="modal-footer">${rodape}</div>` : ''}</${tag}></div>`
  ov.querySelectorAll('.modal-close, [data-fechar]').forEach(b => b.addEventListener('click', () => ov.remove()))
  document.body.appendChild(ov)
  return ov
}

function aslEditar(id) {
  const p = _asl.d.pendencias.find(x => x.id === id) || {}
  const campo = (n, r, html, cls = '') => `<label class="${cls}"><span>${r}</span>${html}</label>`
  const inp = (n, tipo, extra = '') => `<input class="form-control" name="${n}" type="${tipo}" value="${esc(String(p[n] ?? ''))}" ${extra}>`
  const ov = _aslJanela(id ? 'Editar pendência' : 'Nova pendência', `<div class="asl-form">
    ${campo('acao', 'Ação', inp('acao', 'text', 'required maxlength="160"'), 'larga')}${campo('com_quem', 'Com quem está', inp('com_quem', 'text', 'maxlength="80"'))}
    ${campo('demanda', 'Demanda', `<select class="form-control" name="demanda"><option value="">Nenhuma</option>${_asl.m.lista.map(d => `<option value="${d.c}"${d.c === p.demanda ? ' selected' : ''}>${d.c} ${esc(aslNome(d))}</option>`).join('')}${p.demanda && !_asl.m.lista.some(d => d.c === p.demanda) ? `<option value="${esc(p.demanda)}" selected>${esc(p.demanda)} (fora da planilha em uso)</option>` : ''}</select>`)}
    ${campo('prazo', 'Prazo', inp('prazo', 'date'))}${campo('valor', 'Valor em jogo (R$)', inp('valor', 'number', 'min="0" step="0.01"'))}
    ${campo('obs', 'Anotações', `<textarea class="form-control" name="obs" rows="3" maxlength="1000">${esc(p.obs)}</textarea>`, 'larga')}</div>`,
  `${id ? '<button type="button" class="btn btn-ghost" id="asl-excluir">Excluir</button>' : ''}<button type="button" class="btn btn-secondary" data-fechar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button>`, true)
  ov.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault()
    const pronto = btnEspera(ov.querySelector('[type=submit]'))
    const v = Object.fromEntries([...new FormData(ev.target)].map(([k, x]) => [k, x.trim() || null]))
    const t = db.from('asl_pendencias')
    if (await aslGravar(() => (id ? t.update(v).eq('id', id) : t.insert(v)).select('id'), 'Pendência salva.')) ov.remove()
    else pronto()
  })
  ov.querySelector('#asl-excluir')?.addEventListener('click', async () => {
    if (!await sigucConfirmar({ titulo: 'Excluir esta pendência?', texto: `"${p.acao}" sai da lista para todos.`, ok: 'Excluir', perigo: true })) return
    if (await aslGravar(() => db.from('asl_pendencias').update({ excluida_em: new Date().toISOString() }).eq('id', id).select('id'), 'Pendência excluída.')) ov.remove()
  })
}

// ── Ficha da demanda ──────────────────────────────────────────
function aslFicha(c) {
  const d = _asl.m.lista.find(x => x.c === c)
  if (!d) return
  const docs = d.docs.filter(x => x[1] && x[1] !== 'N/A').map(x => `${x[0]}: ${esc(x[1].toLowerCase())}`).join('; ')
  const tema = _asl.d.temas?.[c] || ''
  const ov = _aslJanela(`${d.c} ${aslNome(d)}`, `<div class="asl-ficha"><p>${esc(d.atividade)}</p>
    <dl>${[['Planejado', d.planejado], ['Realizado', d.realizado], ['Saldo', d.saldo]].map(([r, v]) => `<div><dt>${r}</dt><dd${v < 0 ? ' class="asl-neg"' : ''}>${aslCheio(v)}</dd></div>`).join('')}</dl>
    <p>${esc(d.situacao || 'Sem situação')}${d.espera ? `, aguardando a demanda ${esc(d.espera)}` : ''}. ${d.fim ? `Cronograma de ${aslData(d.inicio)} a ${aslData(d.fim)}.` : 'Sem cronograma na planilha.'} Linha do POA: ${esc(d.linha || 'sem informação')}.</p>
    ${_asl.d.pode_editar ? `<label class="asl-tema-sel"><span>Tema no Mapa do recurso</span><select class="form-control" id="asl-tema"><option value="">Sem tema</option>${ASL_TEMAS.map(([k, n]) => `<option value="${k}"${k === tema ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
    ${d.realizado ? `<h3>Como foi gasto</h3>${aslGastosHTML([d])}` : ''}<h3>Documentos</h3><p>${docs || 'Nenhum exigido.'}</p><h3>Subitens (${d.itens.length})</h3>
    ${d.itens.length ? `<div class="table-wrap"><table class="asl-tab"><thead><tr><th scope="col">Item</th><th scope="col">Situação</th><th scope="col" class="n">Realizado</th></tr></thead><tbody>${d.itens.map(i => `<tr><th scope="row">${esc(aslItemNome(i.n))}${i.fornecedor && i.fornecedor !== 'N/A' ? `<span class="asl-obs">${esc(i.fornecedor)}</span>` : ''}</th>${_aslTd('Situação', esc(i.situacao || 'sem situação'))}${_aslTd('Realizado', aslCheio(i.realizado), 'n')}</tr>`).join('')}</tbody></table></div>` : '<p>Nenhum subitem registrado.</p>'}<div id="asl-bens"></div></div>`)
  if (typeof patDoProjeto === 'function') patDoProjeto('asl-fase-2').then(r => { const e = ov.querySelector('#asl-bens'); if (r) e.innerHTML = patBensHTML(r, c) })   // js/patrimonio-projeto.js
  ov.querySelector('#asl-tema')?.addEventListener('change', async ev => {
    const s = ev.target
    s.disabled = true
    if (!await aslMudarTema(c, s.value)) s.value = _asl.d.temas?.[c] || ''
    s.disabled = false
  })
}

// ── Planilha nova ─────────────────────────────────────────────
function _aslExcelJS() {
  return window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, falha) => {
    const s = document.createElement('script')
    s.src = '../js/vendor/exceljs-4.4.0.bare.min.js'
    s.onload = () => ok(window.ExcelJS)
    s.onerror = () => falha(new Error('O leitor de planilhas não carregou. Tente de novo.'))
    document.head.append(s)
  })
}

async function aslImportar(input) {
  const arq = input.files[0]
  input.value = ''
  if (!arq) return
  const pronto = btnEspera(_aslEl('asl-enviar'))
  try {
    const lib = await _aslExcelJS()
    const abas = await aslAbas(lib, await arq.arrayBuffer()).catch(() => { throw new Error('Não consegui abrir este arquivo. Envie o .xlsx exportado do Monday.') })
    const demandas = aslLer(abas), n = aslCalcular(demandas).total, a = _asl.m?.total
    const lin = (r, novo, atual) => `${r}: ${novo}${a ? ` (hoje: ${atual})` : ''}`
    const ok = await sigucConfirmar({ titulo: 'Usar esta planilha?', ok: 'Usar planilha nova', texto: [arq.name, lin('Demandas', demandas.length, _asl.m?.lista.length),
      ...['planejado', 'realizado', 'saldo'].map(k => lin(aslTitulo(k), aslCheio(n[k]), a && aslCheio(a[k])))].join('\n\n') })
    if (ok) await _aslTrocar(() => db.rpc('asl_planilha_enviar', { p: { nome: arq.name, demandas } }), 'Planilha atualizada.')
  } catch (e) {
    console.error(e)
    sigucAviso({ titulo: 'Planilha não carregada', texto: e?.message?.replace(/^asl: /, '') || 'Não foi possível ler o arquivo.' })
  } finally { pronto() }
}

async function _aslTrocar(fn, ok) {
  const { error } = await fn()
  if (error) throw error
  await aslCarregar()
  aslRender()
  toast(ok, 'success')
}

async function aslVoltar() {
  const b = _asl.d.anterior
  if (!await sigucConfirmar({ titulo: 'Voltar à planilha anterior?', texto: `Passa a valer ${b.nome}. A planilha de agora continua guardada.`, ok: 'Voltar' })) return
  const pronto = btnEspera(_aslEl('asl-voltar'))
  try { await _aslTrocar(() => db.rpc('asl_planilha_usar', { p_id: b.id }), 'Planilha trocada.') }
  catch (e) { console.error(e); toast('Não foi possível trocar a planilha. Tente de novo.', 'error') }
  finally { pronto() }
}

function aslLigar(raiz) {
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('button')
    if (!b) return
    if ('faixa' in b.dataset) {
      _asl.faixa = b.dataset.faixa; _asl.busca = ''; _aslEl('asl-busca').value = ''
      aslListar()
      if ('rolar' in b.dataset) _aslEl('asl-dem').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    } else if (b.dataset.ficha) aslFicha(b.dataset.ficha)
    else if (b.dataset.edita) aslEditar(b.dataset.edita)
    else if (b.id === 'asl-nova') aslEditar()
    else if (b.id === 'asl-enviar') _aslEl('asl-arquivo').click()
    else if (b.id === 'asl-voltar') aslVoltar()
  })
  raiz.addEventListener('input', ev => { if (ev.target.id === 'asl-busca') { _asl.busca = ev.target.value; aslListar() } })
  raiz.addEventListener('change', ev => {
    const { id, dataset, checked } = ev.target
    if (id === 'asl-arquivo') aslImportar(ev.target)
    else if (dataset.feito) {
      ev.target.disabled = true
      aslGravar(() => db.from('asl_pendencias').update({ feito: checked }).eq('id', dataset.feito).select('id'), checked ? 'Marcada como feita.' : 'Pendência reaberta.')
    }
  })
}

async function aslIniciar(layout) {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  _aslEl('app').innerHTML = layout() + `<div class="fade-in asl" id="asl">${skeletonBlocoHTML(8)}</div></div></div></div>`
  try {
    await aslCarregar()
    _aslV.aba = aslAbaDoEndereco()
    aslRender()
    aslLigar(_aslEl('asl'))
    aslVisoesLigar(_aslEl('asl'))
  } catch (e) {
    console.error(e)
    const semAcesso = String(e?.code) === '42501' || /sem acesso/.test(e?.message || '')
    _aslEl('asl').innerHTML = `<p class="mesa-nota">${semAcesso ? 'Você não tem acesso ao módulo ASL. Peça a liberação à administração do Sigabio.' : 'Não foi possível carregar os dados. Tente recarregar a página.'}</p>`
  }
  if (typeof _sigucBarCompleta === 'function') _sigucBarCompleta()
}
