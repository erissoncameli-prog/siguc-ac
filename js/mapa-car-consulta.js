// ── Consultar imóvel do CAR · janela do Mapa das UCs ────────────────
// Prefixo `ccs`. Procura por nome (do imóvel ou do titular), CPF, CNPJ ou número do CAR.
//
// Regras:
// - Nome e documento vêm da planilha do Acre (RPC car_buscar_local, sem CPF no retorno); número do CAR, do SICAR.
// - A SITUAÇÃO é sempre a do SICAR, lida na hora: a planilha é um retrato de ago/2025 e quase não a traz.
//   SICAR sem resposta = "não conferida", nunca a situação da planilha.
// - Nome do titular numa busca por número passa por car_consultar_local, que registra o acesso (LGPD). Por
//   isso só até CCS_NOMES resultados: procurar um pedaço de número não pode registrar 200 consultas.

const CCS_TETO = 500       // o limite de car_buscar_local
const CCS_SICAR = 200      // resultados de uma busca por pedaço do número
const CCS_NOMES = 10
const CCS_LOTE = 100       // códigos por pedido de situação
const _ccs = { linhas: [], marcados: new Set(), vez: 0, busca: null, semSicar: false }
const _ccsEl = id => document.getElementById(id)

// O que a pessoa digitou. O recibo do SICAR traz o número com pontos ("4A39.B6F4…"): eles saem.
function ccsTipo(termo) {
  const t = String(termo || '').trim().replace(/\s+/g, ' ')
  if (t.length < 3) return { tipo: '', dica: t ? 'Digite pelo menos 3 letras ou números.' : '' }
  if (/^[\d.\-/ ]+$/.test(t)) {
    const d = t.replace(/\D/g, '')
    if (d.length === 11) return { tipo: 'cpf', valor: d, dica: 'Vai procurar pelo CPF.' }
    if (d.length === 14) return { tipo: 'cnpj', valor: d, dica: 'Vai procurar pelo CNPJ.' }
    return { tipo: '', dica: `Um CPF tem 11 números e um CNPJ tem 14. Aqui há ${d.length}.` }
  }
  const c = t.toUpperCase().replace(/[.\s]/g, '')
  if (/^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/.test(c)) return { tipo: 'car', valor: c, inteiro: true, dica: 'Vai procurar pelo número do CAR.' }
  if (/^[A-Z]{2}-\d{1,7}(-[0-9A-F]*)?$/.test(c) || (/^[0-9A-F]{8,32}$/.test(c) && /\d/.test(c) && !/ /.test(t))) return { tipo: 'car', valor: c, dica: 'Vai procurar por parte do número do CAR.' }
  return { tipo: 'nome', valor: t, dica: 'Vai procurar no nome do imóvel e do titular.' }
}

function _ccsJanela() {
  let el = _ccsEl('car-consulta-overlay')
  if (el) return el
  document.body.insertAdjacentHTML('beforeend', `<div id="car-consulta-overlay" class="modal-overlay mesa-ov car-ov"><div class="modal ccs" role="document">
    <div class="modal-header"><h2 class="modal-title" id="ccs-tit">Consultar imóvel do CAR</h2><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">
      <form id="ccs-form"><label for="car-consulta-input">Nome, CPF, CNPJ ou número do CAR</label>
        <div class="ccs-busca"><input id="car-consulta-input" class="form-control" type="text" autocomplete="off" spellcheck="false" autofocus><button type="submit" class="btn" id="ccs-buscar">${bico('search')}Buscar</button></div>
        <p id="ccs-dica" class="cpn-peq" aria-live="polite"></p></form>
      <div id="ccs-res" aria-live="polite"></div></div>
    <div class="modal-footer ccs-pe"><span id="ccs-conta" role="status"></span><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button><button type="button" class="btn" id="ccs-mostrar" disabled>Mostrar no mapa</button></div></div></div>`)
  el = _ccsEl('car-consulta-overlay')
  el.setAttribute('aria-labelledby', 'ccs-tit')
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-fechar]')) fecharConsultaCAR()
    else if (e.target.closest('[data-ccs="sicar"]')) _ccsSituacoes(_ccs.vez)
    else if (e.target.closest('#ccs-mostrar')) ccsMostrar()
  })
  el.addEventListener('change', e => {
    if (e.target.id === 'ccs-todos') _ccs.marcados = new Set(e.target.checked ? _ccs.linhas.filter(_ccsPode).map(l => l.cod) : [])
    else if (e.target.dataset.cod) { if (e.target.checked) _ccs.marcados.add(e.target.dataset.cod); else _ccs.marcados.delete(e.target.dataset.cod) }
    else return
    _ccsMarcas()
  })
  _ccsEl('car-consulta-input').addEventListener('input', e => { _ccsEl('ccs-dica').textContent = ccsTipo(e.target.value).dica })
  _ccsEl('ccs-form').addEventListener('submit', e => { e.preventDefault(); ccsBuscar() })
  return el
}

function abrirConsultaCAR() {
  const el = _ccsJanela()
  _ccs.vez++; _ccs.linhas = []; _ccs.marcados = new Set(); _ccs.busca = null; _ccs.semSicar = false
  _ccsEl('car-consulta-input').value = ''; _ccsEl('ccs-dica').textContent = ''; _ccsEl('ccs-res').innerHTML = ''
  _ccsMarcas()
  el.classList.add('aberto')
}
function fecharConsultaCAR() { _ccs.vez++; _ccsEl('car-consulta-overlay')?.classList.remove('aberto') }

async function _ccsSicar(cql, max) {      // só os atributos: o desenho é pedido ao mostrar no mapa
  const j = await _carFetchJson(`${CAR_WFS_BASE}?service=WFS&version=1.1.0&request=GetFeature&typeName=sicar:sicar_imoveis_ac&outputFormat=application/json&maxFeatures=${max}`
    + `&propertyName=cod_imovel,status_imovel,condicao,municipio,area,tipo_imovel,data_atualizacao&CQL_FILTER=${encodeURIComponent(cql)}`)
  return (j.features || []).map(f => f.properties).filter(p => p?.cod_imovel)
}
function _ccsPorSicar(l, p) {
  const s = cpnSituacao(p)
  l.sit = { texto: s.texto, tom: s.tom }; l.sicar = true
  l.area = parseFloat(p.area) || l.area; l.municipio = p.municipio || l.municipio
}

async function ccsBuscar() {
  const q = ccsTipo(_ccsEl('car-consulta-input').value), res = _ccsEl('ccs-res')
  _ccsEl('ccs-dica').textContent = q.dica
  if (!q.tipo) { if (!q.dica) _ccsEl('ccs-dica').textContent = 'Digite o que procurar.'; _ccsEl('car-consulta-input').focus(); return }
  const vez = ++_ccs.vez, fim = btnEspera(_ccsEl('ccs-buscar'))
  _ccs.linhas = []; _ccs.marcados = new Set(); _ccs.busca = q; _ccs.semSicar = false; _ccsMarcas()
  res.innerHTML = `<p class="cpn-peq" role="status">Procurando…</p>${skeletonBlocoHTML(4)}`
  try {
    let linhas
    if (q.tipo === 'car') {
      linhas = (await _ccsSicar(q.inteiro ? `cod_imovel='${q.valor}'` : `cod_imovel LIKE '%${q.valor}%'`, CCS_SICAR)).map(p => { const l = { cod: p.cod_imovel, planilha: null }; _ccsPorSicar(l, p); return l })
      if (vez !== _ccs.vez) return
      if (linhas.length <= CCS_NOMES) await Promise.all(linhas.map(async l => {
        try { const d = await _buscarDadosLocais(l.cod); l.planilha = !!d; if (d) { l.imovel = d.nom_imovel; l.titular = d.nome_compl } } catch (e) { console.warn('[car] cadastro', e) }
      }))
    } else {
      const { data, error } = await db.rpc('car_buscar_local', { p_tipo: q.tipo, p_termo: q.valor })
      if (error) throw new Error(error.message)
      linhas = (data || []).filter(r => r.cod_imovel).map(r => ({ cod: r.cod_imovel, imovel: r.nom_imovel, titular: r.nome_compl, municipio: r.nom_munici, area: r.num_area_i != null ? Number(r.num_area_i) : null, planilha: true, sit: null }))
    }
    if (vez !== _ccs.vez) return
    _ccs.linhas = linhas
    if (linhas.length === 1) _ccs.marcados.add(linhas[0].cod)
    _ccsPintar()
    if (q.tipo !== 'car' && linhas.length) _ccsSituacoes(vez)
  } catch (e) {
    if (vez !== _ccs.vez) return
    console.warn('[car] consulta', e)
    res.innerHTML = `<p class="cpn-er">${q.tipo === 'car' ? 'O SICAR não respondeu.' : 'A busca falhou.'} Não quer dizer que o imóvel não existe. Tente de novo.</p>`
  } finally { fim() }
}

// Situação ao vivo, em lotes. Quem o SICAR não devolve não tem desenho para mostrar no mapa.
async function _ccsSituacoes(vez) {
  const faltam = _ccs.linhas.filter(l => !l.sicar && l.sicar !== false), lotes = []
  for (let i = 0; i < faltam.length; i += CCS_LOTE) lotes.push(faltam.slice(i, i + CCS_LOTE))
  _ccs.semSicar = false; _ccsPintar()
  let falhou = false
  await Promise.all(Array.from({ length: Math.min(3, lotes.length) }, async () => {
    while (lotes.length && vez === _ccs.vez) {
      const lote = lotes.shift()
      try {
        const props = new Map((await _ccsSicar(`cod_imovel IN (${lote.map(l => `'${l.cod.replace(/'/g, "''")}'`).join(',')})`, lote.length)).map(p => [p.cod_imovel, p]))
        lote.forEach(l => { const p = props.get(l.cod); if (p) _ccsPorSicar(l, p); else { l.sicar = false; _ccs.marcados.delete(l.cod) } })
      } catch (e) { falhou = true; console.warn('[car] situação', e) }
      if (vez === _ccs.vez) _ccsPintar()
    }
  }))
  if (vez === _ccs.vez) { _ccs.semSicar = falhou; _ccsPintar() }
}

const _ccsPode = l => l.sicar !== false
function _ccsLinhaHTML(l) {
  const nome = l.imovel || l.titular || 'Imóvel sem nome na planilha'
  const sub = l.imovel && l.titular ? `Titular: ${l.titular}` : l.planilha === false ? 'Fora da planilha do Acre: o nome do titular não está disponível' : ''
  const sit = l.sit ? `<span class="ccs-s${l.sit.tom ? ' cpn-' + l.sit.tom : ''}">${cpnEsc(l.sit.texto)}</span>`
    : l.sicar === false ? '<span class="ccs-s">Não está mais no SICAR</span>' : `<span class="ccs-s cpn-peq">${_ccs.semSicar ? 'Situação não conferida' : 'Conferindo no SICAR…'}</span>`
  return `<li><label class="ccs-l${_ccsPode(l) ? '' : ' ccs-fora'}"><input type="checkbox" data-cod="${cpnEsc(l.cod)}"${_ccs.marcados.has(l.cod) ? ' checked' : ''}${_ccsPode(l) ? '' : ' disabled'}>
    <span class="ccs-q"><b>${cpnEsc(nome)}</b>${sub ? `<small>${cpnEsc(sub)}</small>` : ''}<code>${cpnEsc(l.cod)}</code></span>
    <span class="ccs-o">${cpnEsc(l.municipio || '')}<small>${l.area ? cpnN2(l.area) + ' ha' : ''}</small></span>${sit}</label></li>`
}
function _ccsPintar() {
  const res = _ccsEl('ccs-res'), n = _ccs.linhas.length, q = _ccs.busca; if (!res || !q) return
  if (!n) {
    res.innerHTML = `<p><b>Nenhum imóvel encontrado.</b></p><p class="cpn-peq">${q.tipo === 'car' ? 'Confira o número do CAR. O SICAR do Acre não tem nenhum com esse trecho.' : 'A planilha do Acre é de agosto de 2025: um CAR mais novo só aparece pelo número.'}</p>`
    _ccsMarcas(); return
  }
  const foco = document.activeElement?.dataset?.cod, topo = res.querySelector('.ccs-lista')?.scrollTop || 0
  const cheio = q.tipo === 'car' ? n >= CCS_SICAR : n >= CCS_TETO
  res.innerHTML = `<div class="ccs-topo"><p><b>${cpnPlural(n, 'imóvel', 'imóveis')}</b>${cheio ? '. Há mais: escreva mais do nome ou do número.' : ''}</p>${n > 1 ? '<label class="ctm-chk"><input type="checkbox" id="ccs-todos"><span>Marcar todos</span></label>' : ''}</div>
    ${_ccs.semSicar ? `<p class="cpn-al">O SICAR não respondeu: a situação não foi conferida. <button type="button" class="wg-link" data-ccs="sicar">Tentar de novo</button></p>` : ''}
    ${q.tipo === 'car' && n > CCS_NOMES ? '<p class="cpn-peq">O nome do titular aparece ao abrir cada imóvel.</p>' : ''}
    <ul class="ccs-lista">${_ccs.linhas.map(_ccsLinhaHTML).join('')}</ul>`
  res.querySelector('.ccs-lista').scrollTop = topo
  if (foco) [...res.querySelectorAll('[data-cod]')].find(x => x.dataset.cod === foco)?.focus({ preventScroll: true })
  _ccsMarcas()
}
function _ccsMarcas() {
  const n = _ccs.marcados.size, podem = _ccs.linhas.filter(_ccsPode).length, todos = _ccsEl('ccs-todos'), mostrar = _ccsEl('ccs-mostrar'); if (!mostrar) return
  document.querySelectorAll('#ccs-res [data-cod]').forEach(x => { x.checked = _ccs.marcados.has(x.dataset.cod) })
  if (todos) { todos.checked = podem > 0 && n === podem; todos.indeterminate = n > 0 && n < podem }
  _ccsEl('ccs-conta').textContent = _ccs.linhas.length ? (n ? cpnPlural(n, 'marcado', 'marcados') : 'Nenhum marcado') : ''
  mostrar.disabled = !n
  // um botão amarelo por vez: primeiro o Buscar, depois o Mostrar
  for (const [b, ouro] of [[mostrar, n > 0], [_ccsEl('ccs-buscar'), !n]]) { b.classList.toggle('car-ouro', ouro); b.classList.toggle('btn-secondary', !ouro) }
}

async function ccsMostrar() {
  const cods = [..._ccs.marcados]; if (!cods.length) return
  const fim = btnEspera(_ccsEl('ccs-mostrar')), vez = _ccs.vez
  try {
    const feats = (await _fetchCARgeomsPorCodigos(cods)).filter(f => f.geometry)
    if (vez !== _ccs.vez) return                                     // a janela foi fechada no meio
    if (!feats.length) { toast('O SICAR não devolveu o desenho destes imóveis.', 'error'); return }
    if (!_ctmEl('car-toggle') && typeof wgAbrirTema === 'function') wgAbrirTema('car')
    if (!_ctm.ligado) await toggleCamadaCAR({ checked: true })
    // imóvel procurado aparece mesmo que a situação dele esteja escondida no painel do CAR
    feats.forEach(f => _carStatusAtivos.add(_carStatusKey(f.properties?.condicao)))
    _carFeatures = feats; _carUCAtual = 'Consulta: ' + feats.length; _carPaAtual = null; _ctm.onde = 'da consulta'; _ctm.aviso = null
    await _carregarMarcados()
    fecharDetalhesCAR(); _aplicarCamadaCAR(); ctmListas()
    fecharConsultaCAR()
    if (feats.length === 1) irParaCAR(cpnCod(feats[0]))
    else { if (window.matchMedia('(max-width: 768px)').matches && typeof wgFechar === 'function') wgFechar(); carEnquadrar() }
    const fora = cods.length - feats.length
    if (fora) toast(`${cpnPlural(fora, 'imóvel ficou', 'imóveis ficaram')} de fora: o SICAR não devolveu o desenho.`, 'warning')
  } catch (e) {
    console.warn('[car] mostrar', e); toast('O SICAR não respondeu. Tente de novo em instantes.', 'error')
  } finally { fim(); _ccsMarcas() }
}
