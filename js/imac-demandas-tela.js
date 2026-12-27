// Demandas ao IMAC — tela no Painel do Gestor (migration 388). Regras em js/imac-demandas.js.
// Três colunas (27/12/2026): filtros · lista agrupada pelo que falta fazer · detalhe com o próximo passo.
// O detalhe é UM elemento só (#imd-ficha): fica na 3ª coluna quando ela cabe e vira gaveta quando não cabe
// (tela estreita, celular e a consulta "Cancelamentos observados").
// As ações são registradas num formulário dentro do detalhe, sem janela por cima da lista.

const IMD = {
  lista: [], ucs: [], usuarios: [], pode: false, eu: null, veTudo: false, chefia: false, acompanha: false, acompAte: null,
  filtro: { passo: '', assunto: '', uc: '', busca: '', minhas: false, semSei: false, todasConcluidas: false },
  prefs: { agrupar: 'passo', semFiltros: false, semDetalhe: false, fixadas: {} }, fechados: new Set(),
  vista: 'quadro', largura: '', sel: null, det: null, form: null, gaveta: false, filtrosAbertos: false, _vez: 0,
  canc: [], cancSoPedido: false,
}
const IMD_LARGA = 940, IMD_MEDIA = 680   // largura da ÁREA da página (o menu aberto tira 240 px)
const IMD_AGRUPAR = { passo: 'O que fazer', uc: 'UC', assunto: 'Assunto' }

function _imdMsg(e) {
  const m = String((e && (e.message || e.error_description)) || e || 'erro')
  return m.replace(/^imac:\s*/, '')
}

// Preferências da tela, neste aparelho. Fixadas são por pessoa: o computador pode ser dividido.
function _imdLerPrefs() {
  try { Object.assign(IMD.prefs, JSON.parse(localStorage.getItem('siguc_imac_tela') || '{}')) } catch (_) { /* padrão */ }
  if (!IMD_AGRUPAR[IMD.prefs.agrupar]) IMD.prefs.agrupar = 'passo'
  if (!IMD.prefs.fixadas || typeof IMD.prefs.fixadas !== 'object') IMD.prefs.fixadas = {}
}
function _imdGravarPrefs() { try { localStorage.setItem('siguc_imac_tela', JSON.stringify(IMD.prefs)) } catch (_) { /* só neste acesso */ } }
function _imdFixadas() { return IMD.prefs.fixadas[IMD.eu] || [] }

async function imdMontar(el, vista) {
  IMD.vista = vista || 'quadro'
  IMD.eu = appState.usuario && appState.usuario.id
  _imdLerPrefs()
  el.innerHTML = `<div class="imd" id="imd">
    <div id="imd-corpo">${skeletonBlocoHTML(6)}</div>
  </div>`
  // Gaveta vive no <body>: dentro da página ela ficaria presa ao .fade-in (transform vira
  // containing block do position:fixed e a gaveta saía cortada).
  if (!document.getElementById('imd-ficha')) {
    const aside = document.createElement('aside')
    aside.id = 'imd-ficha'
    aside.setAttribute('aria-label', 'Detalhe da demanda')
    aside.dataset.pilha = 'propria'
    aside.addEventListener('click', _imdClique)
    document.body.appendChild(aside)
    _imdVirarGaveta(aside, false)
  }
  el.addEventListener('click', _imdClique)
  const acoes = document.getElementById('imd-acoes')
  if (acoes) acoes.addEventListener('click', _imdClique)
  document.addEventListener('keydown', async ev => {
    if (ev.key !== 'Escape' || document.querySelector('.modal-overlay.aberto') || (typeof guiaEstaAberto === 'function' && guiaEstaAberto())) return
    if (IMD.form) { if (IMD.form.el.contains(document.activeElement) || IMD.gaveta) await _imdCancelarForm() } else if (IMD.gaveta) imdFecharFicha()
  })
  // no quadro seguinte: mudar as colunas dentro do aviso faz o navegador acusar "ResizeObserver loop"
  new ResizeObserver(() => requestAnimationFrame(_imdMedir)).observe(document.getElementById('imd'))
  const [pode, visao, ucs, us] = await Promise.all([
    db.rpc('pode_editar', { p_modulo_chave: 'monitoramento' }).then(r => !!r.data, () => false),
    db.rpc('imac_minha_visao').then(r => r.data || {}, () => ({})),
    db.from('unidades_conservacao').select('id,nome,gestor_id').order('nome').then(r => r.data || [], () => []),
    db.from('usuarios').select('id,nome_completo').eq('ativo', true).order('nome_completo').then(r => r.data || [], () => []),
  ])
  // chefia = secretário, diretor, chefe do DEUC ou super_admin; acompanha = técnico do DEUC liberado pela chefia (migration 390)
  IMD.chefia = !!visao.chefia; IMD.acompanha = !!visao.acompanha; IMD.acompAte = visao.valido_ate || null
  const veTudo = IMD.chefia || IMD.acompanha
  IMD.pode = pode; IMD.veTudo = veTudo; IMD.usuarios = us
  // Quem não é chefia (secretário, diretor, chefe do DEUC) só registra demanda nas UCs que gere (migration 389).
  IMD.ucsMinhas = ucs.filter(u => u.gestor_id && u.gestor_id === IMD.eu)
  IMD.ucs = veTudo ? ucs : IMD.ucsMinhas
  await imdRecarregar()
}

// Troca Demandas × Cancelamentos. O detalhe sai da coluna antes de o corpo ser refeito, senão some junto.
async function imdMudarVista(vista) {
  IMD.vista = vista
  _imdPorFicha()
  document.getElementById('imd-corpo').innerHTML = skeletonBlocoHTML(6)
  await imdRecarregar()
}

async function imdRecarregar() {
  _imdPintarAcoes()
  if (IMD.vista === 'cancelamentos') return imdCarregarCancelamentos()
  const { data, error } = await db.from('vw_imac_demandas').select('*').order('criado_em', { ascending: false }).limit(1000)
  if (IMD.vista !== 'quadro') return
  if (error) {
    _imdPorFicha(true)
    document.getElementById('imd-corpo').innerHTML = `<p class="imd-erro">Não foi possível carregar as demandas: ${esc(error.message)}</p>`
    return
  }
  IMD.lista = data || []
  imdDesenhar()
}

// Diz de quem é a visão: a regra está no banco (imac_ve_tudo / imac_acesso), aqui só a frase.
function imdEscopoTexto() {
  if (IMD.chefia) return 'Você vê as demandas de todas as UCs (secretário, diretor e chefe do DEUC veem tudo).'
  if (IMD.acompanha) return 'Você acompanha as demandas de todas as UCs, liberado pela chefia'
    + (IMD.acompAte ? ` até ${imdDataBR(IMD.acompAte)}` : '') + '.'
  const n = (IMD.ucsMinhas || []).map(u => u.nome)
  if (!n.length) return 'Você vê só as demandas que criou ou de que é responsável.'
  return `Você vê as demandas ${n.length === 1 ? 'da UC que gere' : 'das UCs que gere'} (${n.join(', ')}), além das que criou ou de que é responsável.`
}

// ── Três colunas ────────────────────────────────────────────────────
// A casca é criada uma vez; depois só os filtros e a lista são refeitos. Assim a busca não perde o
// cursor e o que está sendo digitado no detalhe não se apaga quando a lista muda.
function imdDesenhar() {
  const corpo = document.getElementById('imd-corpo')
  if (!corpo) return
  if (!document.getElementById('imt')) {
    corpo.innerHTML = `<div class="imt" id="imt">
      <button type="button" class="imt-aba imt-aba-filtros" data-imd="filtros-min" aria-label="Mostrar os filtros">${bico('chevron-right')}<span>Filtros</span></button>
      <aside class="imt-col imt-filtros" id="imt-filtros" aria-label="Filtros"></aside>
      <section class="imt-col imt-lista" aria-label="Lista de demandas">
        <div class="imt-cab">
          <label class="imt-busca">${bico('search')}<input type="search" id="imd-f-busca" placeholder="Buscar protocolo, CAR, ofício…" aria-label="Buscar demanda" value="${esc(IMD.filtro.busca)}"></label>
          <button type="button" class="imt-cab-b imt-so-estreita" data-imd="filtros-abrir" aria-expanded="false" aria-controls="imt-filtros">Filtros</button>
          <span class="imt-so-estreita" id="imt-nova"></span>
          <div class="imt-agrupar" role="group" aria-label="Agrupar por" id="imt-agrupar"></div>
        </div>
        <div class="imt-atalhos" id="imt-atalhos" role="group" aria-label="O que fazer"></div>
        <div id="imt-grupos"></div>
      </section>
      <button type="button" class="imt-aba imt-aba-detalhe" data-imd="detalhe-min" aria-label="Mostrar o detalhe">${bico('chevron-left')}<span>Detalhe</span></button>
      <div class="imt-vaga" id="imt-vaga"></div>
    </div>`
    corpo.querySelector('#imt-filtros').addEventListener('change', ev => {
      const c = ev.target.dataset.imdMarca
      if (c) { IMD.filtro[c] = ev.target.checked; _imdPintar() }
    })
    corpo.querySelector('#imd-f-busca').addEventListener('input', ev => {
      IMD.filtro.busca = ev.target.value
      clearTimeout(IMD._tBusca)
      IMD._tBusca = setTimeout(_imdPintar, 200)
    })
  }
  IMD.largura = ''
  _imdMedir()
  _imdPintar()
}

// Cabe a 3ª coluna? Vale a largura da área, não a da janela: o menu e a gaveta de Ajuda tiram espaço.
function _imdMedir() {
  const el = document.getElementById('imd'), imt = document.getElementById('imt')
  if (!el || !imt || !el.clientWidth) return
  // folga para não ficar trocando quando a barra de rolagem aparece e some no limite
  const w = el.clientWidth, lim = (n, atual) => w >= (atual ? n - 20 : n)
  const l = lim(IMD_LARGA, IMD.largura === 'larga') ? 'larga' : lim(IMD_MEDIA, IMD.largura === 'media') ? 'media' : 'estreita'
  if (l === IMD.largura) return
  IMD.largura = l
  _imdClasses()
  _imdPorFicha()
  _imdPintarAcoes()
}

function _imdClasses() {
  const imt = document.getElementById('imt')
  if (!imt) return
  imt.className = `imt ${IMD.largura}${IMD.prefs.semFiltros ? ' sem-filtros' : ''}${IMD.prefs.semDetalhe ? ' sem-detalhe' : ''}${IMD.filtrosAbertos ? ' filtros-abertos' : ''}`
  const b = imt.querySelector('[data-imd="filtros-abrir"]')
  if (b) b.setAttribute('aria-expanded', String(IMD.filtrosAbertos))
}

function _imdFichaFixa() { const f = document.getElementById('imd-ficha'); return !!f && !!f.closest('#imt-vaga') }

function _imdVirarGaveta(f, aberta) {
  f.className = 'mesa-ov mesa-gaveta imd-ficha imt-det' + (aberta ? ' aberta' : '')
  f.hidden = !aberta
  IMD.gaveta = aberta
}

// Põe o detalhe no lugar certo. O elemento é MOVIDO, nunca refeito: um formulário pela metade vai junto
// (e a gaveta abre com ele, para ninguém perder o que digitou).
function _imdPorFicha(tirar) {
  const f = document.getElementById('imd-ficha'), vaga = document.getElementById('imt-vaga')
  if (!f) return
  if (vaga && !tirar && IMD.vista === 'quadro' && IMD.largura === 'larga') {
    if (_imdFichaFixa()) return
    f.className = 'imt-col imt-det'
    f.hidden = false
    IMD.gaveta = false
    vaga.appendChild(f)
    if (IMD.det && f.querySelector('.imt-det-cab')) _imdCabecaDoDetalhe()
    else _imdEscolherPrimeira()
  } else if (_imdFichaFixa()) {
    document.body.appendChild(f)
    _imdVirarGaveta(f, !!IMD.form)
    _imdCabecaDoDetalhe()
  }
}

// Na 3ª coluna o detalhe nunca fica vazio havendo demanda: abre a primeira da lista (a mais urgente).
function _imdEscolherPrimeira() {
  if (!_imdFichaFixa() || IMD.prefs.semDetalhe || IMD.form || IMD._pedindo) return
  if (IMD.sel && IMD.lista.some(d => d.id === IMD.sel)) { if (!IMD.det || IMD.det.id !== IMD.sel) imdAbrirFicha(IMD.sel, { auto: true }); return }
  const g = IMD._grupos || []
  if (g.length) { imdAbrirFicha(g[0].itens[0].id, { auto: true }); return }
  document.getElementById('imd-ficha').innerHTML = `<div class="imt-cab imt-det-cab"><h3 class="imt-cab-tit">Detalhe</h3></div><p class="imt-vazio">${IMD.lista.length ? 'Escolha uma demanda na lista.' : 'O detalhe aparece aqui quando houver demanda.'}</p>`
}

function _imdPintarAcoes() {
  const nova = `<button type="button" class="btn btn-primary" data-imd="nova">${bico('plus')} Nova demanda</button>`
  const fora = document.getElementById('imd-acoes'), dentro = document.getElementById('imt-nova')
  const mostra = IMD.pode && IMD.vista === 'quadro' && document.getElementById('imt')
  const estreita = IMD.largura === 'estreita'
  if (fora) fora.innerHTML = mostra && !estreita ? nova : ''
  if (dentro) dentro.innerHTML = mostra && estreita ? `<button type="button" class="imt-cab-b" data-imd="nova" aria-label="Nova demanda">${bico('plus')}</button>` : ''
}

// Refaz um pedaço sem perder o foco do teclado: o botão com o mesmo data-k volta a ser o focado.
function _imdTrocar(el, html) {
  const a = document.activeElement
  const k = a && el.contains(a) && a.dataset.k
  el.innerHTML = html
  if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) n.focus({ preventScroll: true }) }
}

function _imdTemFiltro() { const f = IMD.filtro; return !!(f.passo || f.assunto || f.uc || f.busca || f.minhas || f.semSei) }

function _imdPintar() {
  if (!document.getElementById('imt')) return
  const f = { ...IMD.filtro, eu: IMD.eu }
  const fac = imdFacetas(IMD.lista, f)
  const vis = imdFiltrar(IMD.lista, f)
  IMD._grupos = imdAgrupar(vis, IMD.prefs.agrupar, _imdFixadas())

  const opcao = (campo, o) => {
    const on = IMD.filtro[campo] === o.id
    return `<button type="button" class="imt-op${on ? ' on' : ''}${o.id === 'cobrar' && o.n ? ' urgente' : ''}" aria-pressed="${on}" data-imd-op="${campo}" data-v="${esc(o.id)}" data-k="${campo}-${esc(o.id)}"><span>${esc(o.rotulo)}</span><span class="imt-n">${o.n}</span></button>`
  }
  const bloco = (campo, titulo, ops) => ops.length ? `<section class="imt-fac"${campo === 'passo' ? ' id="imt-passos"' : ''}><h3 class="imt-fac-tit">${titulo}</h3>${ops.map(o => opcao(campo, o)).join('')}</section>` : ''
  const marca = (campo, rotulo, n) => `<label class="imt-marca"><input type="checkbox" data-imd-marca="${campo}" data-k="m-${campo}"${IMD.filtro[campo] ? ' checked' : ''}><span>${rotulo}</span><span class="imt-n">${n}</span></label>`
  _imdTrocar(document.getElementById('imt-filtros'), `
    <div class="imt-cab"><h2 class="imt-cab-tit">Filtros</h2><button type="button" class="imt-min" data-imd="filtros-min" data-k="min">Minimizar</button></div>
    ${bloco('passo', 'O que fazer', fac.passo)}${bloco('assunto', 'Assunto', fac.assunto)}${bloco('uc', 'Unidade de conservação', fac.uc)}
    <section class="imt-fac">${marca('minhas', 'Só as minhas', fac.minhas)}${marca('semSei', 'Sem registro no SEI', fac.semSei)}
      ${_imdTemFiltro() ? '<button type="button" class="btn btn-sm btn-secondary imt-limpar" data-imd="limpar" data-k="limpar">Limpar filtros</button>' : ''}</section>
    <section class="imt-fac imd-escopo"><p>${esc(imdEscopoTexto())}</p>
      ${IMD.chefia ? `<button type="button" class="btn btn-sm btn-secondary" data-imd="acompanhantes" data-k="acomp">${bico('users')} Quem acompanha</button>` : ''}</section>`)

  const nTodas = fac.passo.reduce((s, o) => s + o.n, 0)
  _imdTrocar(document.getElementById('imt-atalhos'),
    [{ id: '', curto: 'Todas', n: nTodas }, ...fac.passo].map(o => `<button type="button" class="imt-atalho${IMD.filtro.passo === o.id ? ' on' : ''}" aria-pressed="${IMD.filtro.passo === o.id}" data-imd-op="passo" data-v="${o.id}" data-k="at-${o.id}">${esc(o.curto)} ${o.n}</button>`).join(''))
  _imdTrocar(document.getElementById('imt-agrupar'), `<span class="imt-agrupar-rot">Agrupar por</span>${Object.entries(IMD_AGRUPAR).map(([k, r]) =>
    `<button type="button" class="imt-cab-b${IMD.prefs.agrupar === k ? ' on' : ''}" aria-pressed="${IMD.prefs.agrupar === k}" data-imd-agrupar="${k}" data-k="ag-${k}">${r}</button>`).join('')}`)

  const antigas = IMD.lista.filter(d => imdAntiga(d)).length
  _imdTrocar(document.getElementById('imt-grupos'),
    (IMD._grupos.length ? IMD._grupos.map(_imdGrupoHTML).join('')
      : `<div class="imt-vazio">${IMD.lista.length ? '<p>Nenhuma demanda com esses filtros.</p>' : `<p>Nenhuma demanda registrada ainda.${IMD.pode ? ' Comece em <strong>Nova demanda</strong>.' : ''}</p>`}
          ${_imdTemFiltro() ? '<button type="button" class="btn btn-sm btn-secondary" data-imd="limpar" data-k="limpar2">Limpar filtros</button>' : ''}</div>`)
    + (antigas ? `<div class="imt-pe"><button type="button" class="btn btn-sm btn-secondary" data-imd="todas" data-k="todas">${IMD.filtro.todasConcluidas ? 'Esconder as concluídas antigas' : `Ver as concluídas há mais de 30 dias (${antigas})`}</button></div>` : ''))
  _imdMarcarSelecionada()
  _imdEscolherPrimeira()
}

function _imdGrupoHTML(g) {
  const fechado = IMD.fechados.has(g.id)
  return `<section class="imt-grupo${fechado ? ' fechado' : ''}${g.id === 'cobrar' ? ' urgente' : ''}" data-grupo="${esc(g.id)}">
    <h3 class="imt-grupo-h"><button type="button" aria-expanded="${!fechado}" data-imd-grupo="${esc(g.id)}" data-k="g-${esc(g.id)}">${bico('chevron-down')}<span>${esc(g.rotulo)}</span><span class="imt-n">${g.itens.length}</span>${g.dica ? `<span class="imt-dica">${esc(g.dica)}</span>` : ''}</button></h3>
    ${fechado ? '' : g.itens.map(_imdLinhaHTML).join('')}
  </section>`
}

function _imdLinhaHTML(d) {
  const a = IMD_ASSUNTOS[d.assunto] || IMD_ASSUNTOS.outro
  const s = imdSituacaoCurta(d), fixa = _imdFixadas().includes(d.id)
  const extra = [d.reiteracoes ? `${d.reiteracoes}ª cobrança` : '', imdSemSei(d) ? '<span class="imt-alerta">Sem registro no SEI</span>' : (d.sei_processo && !d.reiteracoes ? 'Registrada no SEI' : '')].filter(Boolean).join(' · ')
  return `<div class="imt-linha" data-id="${esc(d.id)}">
    <button type="button" class="imt-fixar" data-imd-fixar="${esc(d.id)}" data-k="f-${esc(d.id)}" aria-pressed="${fixa}" aria-label="${fixa ? 'Tirar do topo' : 'Fixar no topo'}: ${esc(d.protocolo)}" title="${fixa ? 'Tirar do topo' : 'Fixar no topo (neste aparelho)'}">${bico('bookmark')}</button>
    <button type="button" class="imt-abre" data-imd-abrir="${esc(d.id)}" data-k="a-${esc(d.id)}">
      <span class="imt-txt"><span class="imt-tit">${esc(d.titulo)}</span><span class="imt-meta">${esc(d.uc_nome || 'Sem UC')} · ${esc(a.rotulo)} · <span class="imt-prot">${esc(d.protocolo)}</span></span></span>
      <span class="imt-sit"><span class="imt-${s.nivel}">${esc(s.texto)}</span>${extra ? `<span class="imt-meta">${extra}</span>` : ''}</span>
    </button>
  </div>`
}

function _imdMarcarSelecionada(mostrar) {
  document.querySelectorAll('#imt-grupos .imt-linha').forEach(l => {
    const on = l.dataset.id === IMD.sel && (IMD.gaveta || (_imdFichaFixa() && !IMD.prefs.semDetalhe))
    l.classList.toggle('sel', on)
    const b = l.querySelector('.imt-abre')
    if (on) { b.setAttribute('aria-current', 'true'); if (mostrar) l.scrollIntoView({ block: 'nearest' }) } else b.removeAttribute('aria-current')
  })
}

async function _imdClique(ev) {
  if (ev._imd) return   // o detalhe na 3ª coluna está dentro da área: o clique passa por dois ouvintes
  ev._imd = true
  const t = ev.target.closest('[data-imd],[data-imd-op],[data-imd-agrupar],[data-imd-grupo],[data-imd-fixar],[data-imd-acao],[data-imd-abrir],[data-imd-doc],[data-imd-canc],[data-imd-copiar]')
  if (!t) return
  const ds = t.dataset
  if (ds.imdAcao !== undefined) {
    const d = IMD.det
    if (!d || !(await _imdPodeDescartar())) return
    if (ds.imdAcao === 'editar') imdAbrirForm(d)
    else if (ds.imdAcao === 'sei') imdAbrirSei(d)
    else imdAbrirAcao(d, ds.imdAcao)
    return
  }
  if (ds.imdOp !== undefined) { IMD.filtro[ds.imdOp] = IMD.filtro[ds.imdOp] === ds.v ? '' : ds.v; _imdPintar(); return }
  if (ds.imdAgrupar !== undefined) { IMD.prefs.agrupar = ds.imdAgrupar; IMD.fechados.clear(); _imdGravarPrefs(); _imdPintar(); return }
  if (ds.imdGrupo !== undefined) { if (!IMD.fechados.delete(ds.imdGrupo)) IMD.fechados.add(ds.imdGrupo); _imdPintar(); return }
  if (ds.imdFixar !== undefined) {
    const f = _imdFixadas()
    IMD.prefs.fixadas[IMD.eu] = f.includes(ds.imdFixar) ? f.filter(x => x !== ds.imdFixar) : [...f, ds.imdFixar]
    _imdGravarPrefs(); _imdPintar()
    return
  }
  if (ds.imdDoc !== undefined) { imdAbrirDocumento(ds.imdBucket, ds.imdDoc, t); return }
  if (ds.imdCopiar !== undefined) { _imdCopiar(ds.imdCopiar, t); return }
  if (ds.imdCanc !== undefined) { IMD.cancSoPedido = !IMD.cancSoPedido; imdDesenharCancelamentos(); return }
  if (ds.imdAbrir) { imdAbrirFicha(ds.imdAbrir); return }
  const a = ds.imd
  if (a === 'nova') imdAbrirForm(null)
  else if (a === 'todas') { IMD.filtro.todasConcluidas = !IMD.filtro.todasConcluidas; _imdPintar() }
  else if (a === 'limpar') {
    Object.assign(IMD.filtro, { passo: '', assunto: '', uc: '', busca: '', minhas: false, semSei: false })
    document.getElementById('imd-f-busca').value = ''
    _imdPintar()
  } else if (a === 'filtros-abrir') {
    IMD.filtrosAbertos = !IMD.filtrosAbertos; _imdClasses()
    if (IMD.filtrosAbertos) document.getElementById('imt-filtros').scrollIntoView({ block: 'start' })
  }
  else if (a === 'filtros-min') {
    if (IMD.largura === 'estreita') IMD.filtrosAbertos = false
    else { IMD.prefs.semFiltros = !IMD.prefs.semFiltros; _imdGravarPrefs() }
    _imdClasses()
    const alvo = IMD.largura === 'estreita' ? '[data-imd="filtros-abrir"]' : IMD.prefs.semFiltros ? '.imt-aba-filtros' : '#imt-filtros .imt-min'
    document.querySelector('#imt ' + alvo).focus()
  } else if (a === 'detalhe-min') {
    IMD.prefs.semDetalhe = !IMD.prefs.semDetalhe; _imdGravarPrefs(); _imdClasses(); _imdMarcarSelecionada(); _imdEscolherPrimeira()
    const alvo = document.querySelector(IMD.prefs.semDetalhe ? '.imt-aba-detalhe' : '#imd-ficha .imt-min')
    if (alvo) alvo.focus()
  }
  else if (a === 'fechar-ficha') { if (await _imdPodeDescartar()) imdFecharFicha() }
  else if (a === 'cancelar-form') _imdCancelarForm()
  else if (a === 'acompanhantes') imdAbrirAcompanhantes()
}

// ── Detalhe ─────────────────────────────────────────────────────────
// auto = a tela escolheu sozinha (primeira da lista): não mexe no endereço nem no foco.
async function imdAbrirFicha(id, { auto = false } = {}) {
  const el = document.getElementById('imd-ficha')
  if (!el || !(await _imdPodeDescartar())) return
  const fixa = _imdFichaFixa(), vez = ++IMD._vez
  IMD.sel = id
  IMD.det = null
  IMD._pedindo = true
  if (fixa) {
    if (IMD.prefs.semDetalhe && !auto) { IMD.prefs.semDetalhe = false; _imdGravarPrefs(); _imdClasses() }
  } else if (!IMD.gaveta) {
    IMD._origem = document.activeElement
    _imdVirarGaveta(el, false)
    el.hidden = false
    IMD.gaveta = true
    requestAnimationFrame(() => { if (IMD.gaveta) el.classList.add('aberta') })
  }
  _imdMarcarSelecionada(!auto)
  el.innerHTML = `${_imdCabecaHTML({ protocolo: 'Carregando…' })}<div class="imt-det-corpo">${skeletonBlocoHTML(8)}</div>`
  const { data, error } = await db.rpc('imac_demanda_detalhe', { p_id: id })
  if (vez !== IMD._vez) return   // a pessoa já abriu outra
  IMD._pedindo = false
  if (error || !data) { el.querySelector('.imt-cab-tit').textContent = 'Detalhe'; el.querySelector('.imt-det-corpo').innerHTML = `<p class="imt-vazio">${esc(error ? _imdMsg(error) : 'Demanda não encontrada.')}</p>`; return }
  IMD.det = data
  el.innerHTML = imdFichaHTML(data)
  if (IMD.gaveta) { const f = el.querySelector('[data-imd="fechar-ficha"]'); if (f) f.focus() }
  if (!auto) { try { history.replaceState(null, '', location.pathname + '?visao=imac&demanda=' + encodeURIComponent(id)) } catch (_) { /* sem histórico */ } }
}

function imdFecharFicha() {
  const el = document.getElementById('imd-ficha')
  if (!el || !IMD.gaveta) return
  el.classList.remove('aberta')
  IMD.gaveta = false
  setTimeout(() => { if (!IMD.gaveta && !_imdFichaFixa()) el.hidden = true }, 220)
  _imdMarcarSelecionada()
  try { history.replaceState(null, '', location.pathname + '?visao=' + (IMD.vista === 'quadro' ? 'imac' : 'cancelamentos')) } catch (_) { /* sem histórico */ }
  if (IMD._origem && IMD._origem.isConnected) IMD._origem.focus()
  else { const l = document.querySelector(`#imt-grupos [data-imd-abrir="${CSS.escape(IMD.sel || '')}"]`); if (l) l.focus() }
}

function _imdCabecaHTML(d) {
  return `<div class="imt-cab imt-det-cab"><h3 class="imt-cab-tit imt-prot">${esc(d.protocolo)}</h3>${_imdFichaFixa()
    ? '<button type="button" class="imt-min" data-imd="detalhe-min">Minimizar</button>'
    : `<button type="button" class="imt-cab-b imt-fechar" data-imd="fechar-ficha" data-fechar aria-label="Fechar">${bico('x')}</button>`}</div>`
}
function _imdCabecaDoDetalhe() {
  const c = document.querySelector('#imd-ficha .imt-det-cab')
  if (c && IMD.det) c.outerHTML = _imdCabecaHTML(IMD.det)
}

function _imdPassoHTML(d) {
  const prox = imdProximoPasso(d)
  return prox ? `<h4 class="imt-so-leitor">Próximo passo</h4><p>${esc(prox.texto)}</p>
    ${IMD.pode ? `<button type="button" class="btn imt-btn-ouro" data-imd-acao="${prox.acao}">${esc(prox.rotulo)}</button>` : ''}` : ''
}

function imdFichaHTML(d) {
  const a = IMD_ASSUNTOS[d.assunto] || IMD_ASSUNTOS.outro
  const s = imdSituacaoCurta(d), passo = _imdPassoHTML(d)
  const outras = IMD.pode ? imdOutrasAcoes(d) : []
  const linha = (rot, val) => val ? `<div class="imd-dl-l"><dt>${esc(rot)}</dt><dd>${val}</dd></div>` : ''
  const doc = (bucket, path, rot) => path ? `<button type="button" class="btn btn-xs btn-secondary" data-imd-doc="${esc(path)}" data-imd-bucket="${esc(bucket || 'imac-documentos')}">${bico('file-text')} ${esc(rot)}</button>` : ''
  const vinc = (d.vinculos_detalhe || []).map(v => {
    const sic = v.tipo === 'car' ? imdSicarFrase(v) : null
    return `<li class="imd-vinc"><span class="imd-vinc-tipo">${esc({ car: 'CAR', alerta: 'Alerta', ocorrencia: 'Ocorrência', embargo: 'Embargo', projeto: 'Projeto' }[v.tipo] || v.tipo)}</span>
      <span class="imd-vinc-rot ${v.tipo === 'car' ? 'imd-cod' : ''}">${esc(v.rotulo || v.ref)}</span>
      ${sic ? `<span class="imd-sicar ${sic.nivel}">${esc(sic.texto)}</span>` : ''}</li>`
  }).join('')
  const evs = (d.eventos || []).slice().reverse().map(e => `<li class="imd-ev imd-ev-${esc(e.tipo)}">
      <div class="imd-ev-quando">${esc(new Date(e.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))} · ${esc(e.por_nome || 'Sistema')}</div>
      <div class="imd-ev-txt">${esc(e.descricao)}</div>
      ${e.documento_path ? doc(e.documento_bucket, e.documento_path, 'Abrir anexo') : ''}</li>`).join('')
  const prazoData = imdPrazo(d) ? ` · prazo ${imdDataBR(d.prazo_em)}` : ''
  return `${_imdCabecaHTML(d)}
    <div class="imt-det-corpo">
      <header class="imt-det-topo">
        <h4 class="imt-det-tit">${esc(d.titulo)}</h4>
        <p class="imt-meta">${esc(d.uc_nome || 'Sem UC')} · ${esc(a.rotulo)}</p>
        <p class="imt-det-sit imt-${s.nivel}">${esc(s.texto)}${esc(prazoData)}</p>
      </header>
      <section class="imt-passo" id="imt-passo"${passo ? '' : ' hidden'}>${passo}</section>
      <section class="imd-sec"><h4>Dados</h4><dl class="imd-dl">
        ${linha('Documento', esc((IMD_TIPOS[d.tipo_documento] || {}).rotulo || d.tipo_documento))}
        ${linha('Responsável', esc(d.responsavel_nome || '—'))}
        ${linha('Enviada em', d.enviado_em ? esc(imdDataBR(d.enviado_em)) : '')}
        ${linha('Ofício', esc(d.numero_oficio || ''))}
        ${linha('Processo no IMAC', esc(d.numero_processo || ''))}
        ${linha('Prazo', d.prazo_em ? esc(imdDataBR(d.prazo_em)) + ` (${d.prazo_dias} dias)` : '')}
        ${linha('Cobranças', d.reiteracoes ? String(d.reiteracoes) : '')}
        ${linha('Resposta', d.resposta_resultado ? esc(IMD_RESULTADOS[d.resposta_resultado] + ' em ' + imdDataBR(d.resposta_em) + (d.resposta_numero ? ' · ' + d.resposta_numero : '')) : '')}
        ${linha('Resumo da resposta', esc(d.resposta_resumo || ''))}
        ${linha('Conclusão', esc(d.conclusao || ''))}
        ${linha('Arquivada por', esc(d.arquivado_motivo || ''))}
        ${linha('Dossiê do CAR na UC', esc(d.dossie_protocolo || ''))}
      </dl>
      ${d.descricao ? `<p class="imd-desc">${esc(d.descricao)}</p>` : ''}
      <div class="imd-docs">${doc(d.documento_bucket, d.documento_path, d.dossie_protocolo ? 'PDF do dossiê' : 'Documento enviado')}${doc('imac-documentos', d.resposta_path, 'Resposta do IMAC')}</div>
      </section>
      ${imdSeiSecaoHTML(d)}
      <section class="imd-sec"><h4>O que esta demanda trata</h4>${vinc ? `<ul class="imd-vincs">${vinc}</ul>` : '<p class="imd-nota">Nada ligado.</p>'}
        ${(d.vinculos_detalhe || []).some(v => v.tipo === 'car') ? '<p class="imd-nota">A situação no SICAR vem da foto diária das UCs estaduais; CAR fora delas é conferido pelo código no mesmo horário. O cancelamento visto no SICAR fica registrado aqui mesmo que o IMAC não responda.</p>' : ''}
      </section>
      ${outras.length ? `<section class="imd-sec"><h4>Outras ações</h4><div class="imd-outras">${outras.map(x => `<button type="button" class="btn btn-sm btn-secondary" data-imd-acao="${x}">${esc(IMD_ACAO_ROTULO[x] || x)}</button>`).join('')}</div></section>` : ''}
      <section class="imd-sec"><h4>Linha do tempo</h4><ol class="imd-evs">${evs}</ol></section>
    </div>`
}

// ── Formulário dentro do detalhe ────────────────────────────────────
// Toma o lugar do "próximo passo" e devolve a mesma interface da janela ({ el, ok, fechar }).
function imdFormDetalhe(titulo, corpo, rotuloOk, perigo) {
  const el = document.getElementById('imt-passo')
  el.hidden = false
  el.classList.add('com-form')
  el.innerHTML = `<form class="imt-form" aria-label="${esc(titulo)}" novalidate><h4 class="imt-form-tit">${esc(titulo)}</h4>${corpo}
    <div class="imt-form-pe"><button type="submit" class="btn ${perigo ? 'btn-danger' : 'imt-btn-ouro'}" data-ok>${esc(rotuloOk)}</button><button type="button" class="btn btn-secondary" data-imd="cancelar-form">Cancelar</button></div></form>`
  const form = el.firstElementChild
  IMD.form = { el: form, sujo: false }
  form.addEventListener('submit', ev => ev.preventDefault())
  form.addEventListener('input', () => { if (IMD.form) IMD.form.sujo = true })
  const campo = form.querySelector('input:not([type=hidden]), select, textarea')
  if (campo) campo.focus({ preventScroll: true })
  form.scrollIntoView({ block: 'nearest' })
  return { el: form, ok: form.querySelector('[data-ok]'), fechar: _imdFecharForm }
}

function _imdFecharForm() {
  IMD.form = null
  const el = document.getElementById('imt-passo')
  if (!el || !IMD.det) return
  el.classList.remove('com-form')
  el.innerHTML = _imdPassoHTML(IMD.det)
  el.hidden = !el.innerHTML
}

// Trocar de demanda, fechar ou cancelar com algo digitado pergunta antes.
async function _imdPodeDescartar() {
  if (IMD.form && IMD.form.sujo && !(await sigucConfirmar({ titulo: 'Descartar o que foi digitado?', texto: 'O registro ainda não foi salvo.', ok: 'Descartar', cancelar: 'Continuar digitando', perigo: true }))) return false
  if (IMD.form) _imdFecharForm()
  return true
}
async function _imdCancelarForm() {
  if (!(await _imdPodeDescartar())) return
  const b = document.querySelector('#imt-passo button') || document.querySelector('#imd-ficha .imt-det-cab button')
  if (b) b.focus({ preventScroll: true })
}

async function imdAbrirDocumento(bucket, path, btn) {
  const restaurar = btnEspera(btn)
  try {
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 300)
    if (error) throw error
    window.open(data.signedUrl, '_blank', 'noopener')
  } catch (e) { toast('Não foi possível abrir o arquivo: ' + _imdMsg(e), 'error') } finally { restaurar() }
}

// ── Janela genérica ─────────────────────────────────────────────────
function imdJanela(titulo, corpo, rotuloOk, largura) {
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto imd-ov'   // imd-ov: acima da gaveta da ficha (z 250)
  ov.innerHTML = `<div class="modal imd-janela" style="max-width:${largura || 560}px" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="modal-header"><div class="modal-title">${esc(titulo)}</div><button type="button" class="modal-close" data-fechar aria-label="Fechar">✕</button></div>
    <div class="modal-body">${corpo}</div>
    <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button><button type="button" class="btn btn-primary" data-ok>${esc(rotuloOk)}</button></div></div>`
  document.body.appendChild(ov)
  const fechar = () => ov.remove()
  ov.addEventListener('click', ev => { if (ev.target === ov || ev.target.closest('[data-fechar]')) fechar() })
  setTimeout(() => { const i = ov.querySelector('.modal-body input, .modal-body select, .modal-body textarea'); if (i) i.focus() }, 30)
  return { el: ov, fechar, ok: ov.querySelector('[data-ok]') }
}

async function _imdEnviarArquivo(demandaId, input) {
  const file = input && input.files && input.files[0]
  if (!file) return {}
  if (file.size > 25 * 1024 * 1024) throw new Error('arquivo maior que 25 MB')
  const buf = await file.arrayBuffer()
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('')
  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf'
  const path = `${demandaId}/${crypto.randomUUID()}.${ext}`
  const { error } = await db.storage.from('imac-documentos').upload(path, file, { contentType: file.type || 'application/pdf', upsert: false })
  if (error) throw error
  return { documento_path: path, documento_sha256: hash }
}

// ── Ações ───────────────────────────────────────────────────────────
function imdAbrirAcao(d, acao) {
  if (!d) return
  const hoje = imdHoje()
  const campo = {
    numero: (rot, obrig) => `<label class="imd-rot" for="imd-a-num">${esc(rot)}${obrig ? '' : ' <span class="imd-opc">(opcional)</span>'}</label><input class="form-control" id="imd-a-num" maxlength="120" placeholder="Ex.: Ofício nº 123/2026/SEMA">`,
    data: rot => `<label class="imd-rot" for="imd-a-data">${esc(rot)}</label><input class="form-control" type="date" id="imd-a-data" value="${hoje}" max="${hoje}">`,
    prazo: () => `<label class="imd-rot" for="imd-a-prazo">Prazo para o IMAC responder (dias)</label><input class="form-control" type="number" id="imd-a-prazo" min="1" max="365" value="${d.prazo_dias || 30}">`,
    texto: (rot, obrig) => `<label class="imd-rot" for="imd-a-txt">${esc(rot)}${obrig ? '' : ' <span class="imd-opc">(opcional)</span>'}</label><textarea class="form-control" id="imd-a-txt" rows="4" maxlength="3000"></textarea>`,
    arquivo: rot => `<label class="imd-rot" for="imd-a-arq">${esc(rot)} <span class="imd-opc">(opcional, PDF/imagem/Word até 25 MB)</span></label><input class="form-control" type="file" id="imd-a-arq" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx">`,
  }
  let corpo = '', titulo = IMD_ACAO_ROTULO[acao] || acao, ok = 'Salvar'
  if (acao === 'enviar') {
    corpo = campo.numero('Nº do ofício do envio', true) + campo.data('Data do envio') + campo.prazo() + campo.arquivo('Cópia do documento enviado')
    ok = 'Registrar envio'
  } else if (acao === 'em_analise') {
    corpo = campo.numero('Nº do processo aberto no IMAC', true) + campo.texto('Observação', false)
  } else if (acao === 'reiterar') {
    corpo = `<p class="imd-nota">A cobrança fica na mesma demanda e o prazo recomeça a contar da data abaixo.</p>` + campo.numero('Nº do ofício de cobrança', true) + campo.data('Data da cobrança') + campo.prazo() + campo.arquivo('Cópia da cobrança')
    ok = 'Registrar cobrança'
  } else if (acao === 'responder') {
    corpo = `<label class="imd-rot" for="imd-a-res">Resultado</label><select class="form-control" id="imd-a-res"><option value="">Escolha…</option>${Object.entries(IMD_RESULTADOS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>`
      + campo.data('Data da resposta') + campo.numero('Nº do ofício ou parecer de resposta', false) + campo.texto('Resumo da resposta', true) + campo.arquivo('Resposta do IMAC')
      + `<label class="imd-check imd-mt"><input type="checkbox" id="imd-a-concluir" checked> Concluir a demanda com esta resposta</label>`
    ok = 'Registrar resposta'
  } else if (acao === 'concluir') {
    corpo = campo.texto(d.situacao === 'respondido' ? 'Observação' : 'Por que concluir sem resposta oficial do IMAC?', d.situacao !== 'respondido')
    ok = 'Concluir'
  } else if (acao === 'confirmar_sicar') {
    corpo = `<p>A mudança vista no SICAR atende o que foi pedido? Confirmar marca a demanda como atendida — você ainda pode registrar a resposta oficial depois.</p>` + campo.texto('Observação', false)
    ok = 'Sim, atende'
  } else if (acao === 'descartar_sicar') {
    corpo = `<p>A demanda volta a aguardar o IMAC.</p>` + campo.texto('Por que a mudança no SICAR não atende?', true)
    ok = 'Não atende'
  } else if (acao === 'arquivar') {
    corpo = campo.texto('Motivo do arquivamento', true); ok = 'Arquivar'
  } else if (acao === 'reabrir') {
    corpo = campo.texto('Motivo da reabertura', true); ok = 'Reabrir'
  } else if (acao === 'nota') {
    corpo = campo.texto('Anotação', false) + campo.arquivo('Arquivo'); ok = 'Salvar'
  }
  const j = imdFormDetalhe(titulo, corpo, ok, acao === 'arquivar')
  j.ok.addEventListener('click', async () => {
    const v = id => { const e = j.el.querySelector('#' + id); return e ? e.value : '' }
    const p = { numero: v('imd-a-num'), data: v('imd-a-data'), prazo_dias: v('imd-a-prazo'), texto: v('imd-a-txt'), resultado: v('imd-a-res') }
    const cc = j.el.querySelector('#imd-a-concluir'); if (cc) p.concluir = cc.checked
    const restaurar = btnEspera(j.ok)
    try {
      Object.assign(p, await _imdEnviarArquivo(d.id, j.el.querySelector('#imd-a-arq')))
      const { error } = await db.rpc('imac_demanda_acao', { p_id: d.id, p_acao: acao, p })
      if (error) throw error
      toast('Demanda atualizada.', 'success')
      j.fechar()
      await imdRecarregar()
      await imdAbrirFicha(d.id)
    } catch (e) { toast(_imdMsg(e), 'error') } finally { restaurar() }
  })
}

// ── Nova demanda / editar ───────────────────────────────────────────
function imdAbrirForm(d) {
  const novo = !d
  const ass = (d && d.assunto) || IMD.filtro.assunto || 'car'
  const bloqueado = d && d.situacao !== 'rascunho'
  const vincAtuais = (d && (d.vinculos_detalhe || d.vinculos)) || []
  const corpo = `
    <div class="imd-passo"><span class="imd-passo-n">1</span> Assunto</div>
    <div class="imd-chips" role="radiogroup" aria-label="Assunto" id="imd-n-ass">${Object.entries(IMD_ASSUNTOS).map(([k, a]) =>
      `<button type="button" class="mesa-chip${k === ass ? ' on' : ''}" role="radio" aria-checked="${k === ass}" data-v="${k}"${bloqueado ? ' disabled' : ''}>${bico(a.icone)} ${esc(a.rotulo)}</button>`).join('')}</div>
    <div class="imd-passo"><span class="imd-passo-n">2</span> Documento e o que ele trata</div>
    <label class="imd-rot" for="imd-n-tipo">Tipo de documento</label><select class="form-control" id="imd-n-tipo"${bloqueado ? ' disabled' : ''}></select>
    <label class="imd-rot" for="imd-n-tit">Assunto da demanda (aparece na lista)</label><input class="form-control" id="imd-n-tit" maxlength="200" value="${esc((d && d.titulo) || '')}" placeholder="Ex.: Cancelamento de CAR sobreposto à ESEC">
    <div class="imd-2col">
      <div><label class="imd-rot" for="imd-n-uc">UC</label><select class="form-control" id="imd-n-uc"><option value="">Sem UC</option>${(d && d.uc_id && !IMD.ucs.some(u => u.id === d.uc_id) ? [{ id: d.uc_id, nome: d.uc_nome || 'UC atual' }, ...IMD.ucs] : IMD.ucs).map(u => `<option value="${esc(u.id)}"${d && d.uc_id === u.id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>
      <div><label class="imd-rot" for="imd-n-resp">Responsável</label><select class="form-control" id="imd-n-resp">${IMD.usuarios.map(u => `<option value="${esc(u.id)}"${((d && d.responsavel_id) || IMD.eu) === u.id ? ' selected' : ''}>${esc(u.nome_completo)}</option>`).join('')}</select></div>
    </div>
    <div id="imd-n-vinc"></div>
    <label class="imd-rot" for="imd-n-desc">Descrição <span class="imd-opc">(opcional)</span></label><textarea class="form-control" id="imd-n-desc" rows="3" maxlength="3000">${esc((d && d.descricao) || '')}</textarea>
    <div class="imd-passo"><span class="imd-passo-n">3</span> Registro no SEI <span class="imd-opc">(opcional — pode preencher depois)</span></div>
    ${_imdSeiCampos('imd-n', d)}
    ${novo ? `<div class="imd-passo"><span class="imd-passo-n">4</span> Envio</div>
    <label class="imd-check"><input type="checkbox" id="imd-n-jaenv"> Já foi enviado ao IMAC</label>
    <div id="imd-n-env" hidden>
      <div class="imd-2col">
        <div><label class="imd-rot" for="imd-n-num">Nº do ofício</label><input class="form-control" id="imd-n-num" maxlength="120" placeholder="Ex.: Ofício nº 123/2026/SEMA"></div>
        <div><label class="imd-rot" for="imd-n-data">Data do envio</label><input class="form-control" type="date" id="imd-n-data" value="${imdHoje()}" max="${imdHoje()}"></div>
      </div>
    </div>` : ''}
    <label class="imd-rot" for="imd-n-prazo">Prazo para o IMAC responder (dias)</label><input class="form-control imd-curto" type="number" id="imd-n-prazo" min="1" max="365" value="${(d && d.prazo_dias) || 30}">`
  const j = imdJanela(novo ? 'Nova demanda ao IMAC' : 'Editar ' + d.protocolo, corpo, novo ? 'Salvar demanda' : 'Salvar alterações', 680)
  const st = { assunto: ass, sel: new Map(vincAtuais.filter(v => v.tipo !== 'car').map(v => [v.tipo + '|' + v.ref, v])) }
  const carIni = vincAtuais.filter(v => v.tipo === 'car').map(v => v.ref).join('\n')

  const tipos = () => {
    const s = j.el.querySelector('#imd-n-tipo')
    const ops = Object.entries(IMD_TIPOS).filter(([, t]) => t.assuntos.includes(st.assunto))
    const atual = (d && d.tipo_documento) || s.value
    s.innerHTML = ops.map(([k, t]) => `<option value="${k}"${k === atual ? ' selected' : ''}>${esc(t.rotulo)}</option>`).join('')
  }
  const vinculos = async () => {
    const box = j.el.querySelector('#imd-n-vinc')
    const uc = j.el.querySelector('#imd-n-uc').value
    if (st.assunto === 'car') {
      box.innerHTML = `<label class="imd-rot" for="imd-n-car">Números do CAR <span class="imd-opc">(um por linha)</span></label>
        <textarea class="form-control imd-cod" id="imd-n-car" rows="3" placeholder="AC-1200500-…">${esc(box.dataset.car ?? carIni)}</textarea><p class="imd-nota" id="imd-n-car-av"></p>`
      const ta = box.querySelector('#imd-n-car')
      const av = () => { box.dataset.car = ta.value; const r = imdLerCodigosCar(ta.value); box.querySelector('#imd-n-car-av').textContent = (r.validos.length ? `${r.validos.length} CAR reconhecido(s).` : '') + (r.invalidos.length ? ` Não reconhecido: ${r.invalidos.slice(0, 3).join(', ')}${r.invalidos.length > 3 ? '…' : ''}` : '') }
      ta.addEventListener('input', av); av()
      return
    }
    if (st.assunto === 'outro') { box.innerHTML = ''; return }
    const tipo = { alertas: 'alerta', ocorrencias: 'ocorrencia', embargos: 'embargo', projetos: 'projeto' }[st.assunto]
    box.innerHTML = `<div class="imd-rot">Itens ligados</div><div class="imd-pick">${skeletonBlocoHTML(2)}</div>`
    let rows = []
    try {
      if (tipo === 'alerta') {
        let q = db.from('alertas_ambientais').select('id,fonte,tipo,data_referencia,area_ha,uc_nome').order('data_referencia', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: `${String(r.fonte || '').toUpperCase()} · ${String(r.tipo || '').replace(/_/g, ' ')} · ${imdDataBR(r.data_referencia)}${r.area_ha ? ' · ' + formatNum(r.area_ha, 1) + ' ha' : ''}${!uc && r.uc_nome ? ' · ' + r.uc_nome : ''}` }))
      } else if (tipo === 'ocorrencia') {
        let q = db.from('ocorrencias').select('id,titulo,tipo,data_ocorrencia').order('data_ocorrencia', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: `${r.titulo || String(r.tipo).replace(/_/g, ' ')} · ${imdDataBR(r.data_ocorrencia)}` }))
      } else if (tipo === 'projeto') {
        let q = db.from('projetos_analise').select('id,titulo,status').order('criado_em', { ascending: false }).limit(60)
        if (uc) q = q.eq('uc_id', uc)
        rows = ((await q).data || []).map(r => ({ ref: r.id, rotulo: r.titulo }))
      }
    } catch (_) { rows = [] }
    const pick = box.querySelector('.imd-pick')
    const sel = [...st.sel.values()].filter(v => v.tipo === tipo)
    const todos = [...sel.map(v => ({ ref: v.ref, rotulo: v.rotulo })), ...rows.filter(r => !st.sel.has(tipo + '|' + r.ref))]
    pick.innerHTML = (tipo === 'embargo'
      ? `<div class="imd-2col"><input class="form-control" id="imd-n-emb" placeholder="Nº do termo ou do auto de infração"><button type="button" class="btn btn-sm btn-secondary" id="imd-n-emb-b">${bico('search')} Procurar</button></div><div id="imd-n-emb-r"></div>`
      : '') + (todos.length ? todos.map(r => `<label class="imd-check imd-pick-l"><input type="checkbox" data-ref="${esc(r.ref)}" data-rot="${esc(r.rotulo)}"${st.sel.has(tipo + '|' + r.ref) ? ' checked' : ''}> ${esc(r.rotulo)}</label>`).join('')
      : (tipo === 'embargo' ? '' : `<p class="imd-vazio">Nenhum item ${uc ? 'nesta UC' : 'encontrado'}.</p>`))
    pick.addEventListener('change', ev => {
      const c = ev.target.closest('input[data-ref]'); if (!c) return
      const k = tipo + '|' + c.dataset.ref
      if (c.checked) st.sel.set(k, { tipo, ref: c.dataset.ref, rotulo: c.dataset.rot }); else st.sel.delete(k)
    })
    const bEmb = pick.querySelector('#imd-n-emb-b')
    if (bEmb) bEmb.addEventListener('click', async () => {
      const termo = pick.querySelector('#imd-n-emb').value.trim().replace(/[%,()]/g, '')
      if (termo.length < 3) return
      const { data } = await db.from('embargos_ambientais').select('id,fonte,num_termo,num_auto,data_embargo').or(`num_termo.ilike.%${termo}%,num_auto.ilike.%${termo}%`).limit(20)
      pick.querySelector('#imd-n-emb-r').innerHTML = (data || []).map(r => {
        const rot = `${String(r.fonte).toUpperCase()} · ${r.num_termo ? 'Termo ' + r.num_termo : 'Auto ' + (r.num_auto || '—')} · ${imdDataBR(r.data_embargo)}`
        return `<label class="imd-check imd-pick-l"><input type="checkbox" data-ref="${r.id}" data-rot="${esc(rot)}"${st.sel.has('embargo|' + r.id) ? ' checked' : ''}> ${esc(rot)}</label>`
      }).join('') || '<p class="imd-vazio">Nada encontrado.</p>'
    })
  }
  tipos(); vinculos()
  j.el.querySelector('#imd-n-ass').addEventListener('click', ev => {
    const b = ev.target.closest('[data-v]'); if (!b || b.disabled) return
    st.assunto = b.dataset.v
    j.el.querySelectorAll('#imd-n-ass [data-v]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on) })
    tipos(); vinculos()
  })
  j.el.querySelector('#imd-n-uc').addEventListener('change', () => { if (st.assunto !== 'car' && st.assunto !== 'outro') vinculos() })
  const je = j.el.querySelector('#imd-n-jaenv')
  if (je) je.addEventListener('change', () => { j.el.querySelector('#imd-n-env').hidden = !je.checked })

  j.ok.addEventListener('click', async () => {
    const v = id => j.el.querySelector('#' + id)?.value ?? ''
    let vinc = []
    if (st.assunto === 'car') {
      const r = imdLerCodigosCar(v('imd-n-car') || j.el.querySelector('#imd-n-vinc').dataset.car || '')
      if (r.invalidos.length) { toast('Confira os números do CAR: ' + r.invalidos.slice(0, 3).join(', '), 'warning'); return }
      vinc = r.validos.map(ref => ({ tipo: 'car', ref }))
    } else {
      vinc = [...st.sel.values()].map(x => ({ tipo: x.tipo, ref: x.ref }))
    }
    const p = { id: d ? d.id : null, assunto: st.assunto, tipo_documento: v('imd-n-tipo'), titulo: v('imd-n-tit'), uc_id: v('imd-n-uc'),
      responsavel_id: v('imd-n-resp'), descricao: v('imd-n-desc'), prazo_dias: v('imd-n-prazo'), vinculos: vinc }
    if (bloqueado) { p.assunto = d.assunto; p.tipo_documento = d.tipo_documento }
    const enviar = je && je.checked
    if (enviar && v('imd-n-num').trim().length < 3) { toast('Informe o nº do ofício do envio.', 'warning'); return }
    if (!imdSeiProcessoOk(v('imd-n-seiproc'))) { toast('Nº do processo SEI fora do formato (ex.: 0000.000000/2026-00).', 'warning'); return }
    if (!imdSeiDocumentoOk(v('imd-n-seidoc'))) { toast('Nº do documento SEI: só algarismos.', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    try {
      const { data: id, error } = await db.rpc('imac_demanda_salvar', { p })
      if (error) throw error
      const sp = imdSeiNormProcesso(v('imd-n-seiproc')), sd = imdSeiNormDocumento(v('imd-n-seidoc'))
      if (sp !== ((d && d.sei_processo) || '') || sd !== ((d && d.sei_documento) || '')) {
        const r = await db.rpc('imac_demanda_sei', { p_id: id, p_processo: sp, p_documento: sd })
        if (r.error) toast('Demanda salva, mas o registro no SEI não foi gravado: ' + _imdMsg(r.error), 'warning')
      }
      if (enviar) {
        const r = await db.rpc('imac_demanda_acao', { p_id: id, p_acao: 'enviar', p: { numero: v('imd-n-num'), data: v('imd-n-data'), prazo_dias: v('imd-n-prazo') } })
        if (r.error) toast('Demanda salva, mas o envio não foi registrado: ' + _imdMsg(r.error), 'warning')
      }
      toast(novo ? 'Demanda registrada.' : 'Demanda atualizada.', 'success')
      j.fechar()
      await imdRecarregar()
      imdAbrirFicha(id)
    } catch (e) { toast(_imdMsg(e), 'error') } finally { restaurar() }
  })
}

// ── Cancelamentos observados ────────────────────────────────────────
async function imdCarregarCancelamentos() {
  const corpo = document.getElementById('imd-corpo')
  const { data, error } = await db.from('vw_imac_cancelamentos_observados').select('*').order('situacao_desde', { ascending: false }).limit(1000)
  if (error) { corpo.innerHTML = `<p class="imd-erro">Não foi possível carregar: ${esc(error.message)}</p>`; return }
  IMD.canc = data || []
  if (!IMD.lista.length) IMD.lista = ((await db.from('vw_imac_demandas').select('id,protocolo,situacao')).data) || []
  imdDesenharCancelamentos()
}

function imdDesenharCancelamentos() {
  const corpo = document.getElementById('imd-corpo')
  const lista = IMD.cancSoPedido ? IMD.canc.filter(c => c.demanda_id) : IMD.canc
  const comPedido = IMD.canc.filter(c => c.demanda_id).length
  corpo.innerHTML = `
    <div class="imd-topo"><div>
      <h2 class="imd-titulo">Cancelamentos observados no SICAR</h2>
      <p class="imd-sub">CARs que a foto diária viu passar a cancelados (UCs estaduais) e CARs de demandas conferidos pelo código. A data é o intervalo entre duas fotos — o SICAR não publica a data do cancelamento. Quando há pedido da SEMA, ele aparece ao lado.</p>
    </div></div>
    <div class="imd-hoje">
      <span class="imd-hoje-c neutro"><span class="imd-hoje-n">${IMD.canc.length}</span><span>cancelamento${IMD.canc.length === 1 ? '' : 's'} observado${IMD.canc.length === 1 ? '' : 's'}</span></span>
      <button type="button" class="imd-hoje-c ok${IMD.cancSoPedido ? ' on' : ''}" data-imd-canc aria-pressed="${IMD.cancSoPedido}"><span class="imd-hoje-n">${comPedido}</span><span>com pedido de origem da SEMA</span></button>
    </div>
    ${lista.length ? `<div class="table-wrap"><table class="table imd-tab">
      <thead><tr><th>CAR</th><th>UC</th><th>Cancelado entre</th><th>Pedido de origem</th></tr></thead>
      <tbody>${lista.map(c => `<tr>
        <td><span class="imd-cod">${esc(c.cod_imovel)}</span><br><span class="imd-nota">${esc(c.tipo_imovel || '')}${c.municipio ? ' · ' + esc(c.municipio) : ''}</span></td>
        <td>${esc(c.uc_nome || '—')}</td>
        <td>${esc(imdDataBR(c.situacao_desde_min))} e ${esc(imdDataBR(c.situacao_desde))}</td>
        <td>${c.demanda_id ? `<button type="button" class="btn btn-xs btn-secondary" data-imd-abrir="${esc(c.demanda_id)}">${esc(c.protocolo)}</button>
            <br><span class="imd-nota">${esc((IMD_TIPOS[c.tipo_documento] || {}).rotulo || '')} · enviado em ${esc(imdDataBR(c.enviado_em))}${c.resposta_resultado ? ' · ' + esc(IMD_RESULTADOS[c.resposta_resultado]) : ' · sem resposta oficial'}</span>`
          : '<span class="imd-nota">Sem pedido da SEMA</span>'}</td></tr>`).join('')}</tbody></table></div>`
      : `<p class="imd-vazio">${IMD.canc.length ? 'Nenhum cancelamento com pedido de origem.' : 'Nenhum cancelamento observado desde o início da foto diária (20/12/2026).'}</p>`}`
}

if (typeof module !== 'undefined') module.exports = { imdMontar }


// ── Quem acompanha todas as demandas (migration 390) ────────────────
// A chefia libera técnicos do DEUC para ver e agir em todas as demandas. A regra (só lotados no DEUC,
// motivo, prazo, revogar) está no banco; aqui só a lista e as janelas.
async function imdAbrirAcompanhantes() {
  const j = imdJanela('Quem acompanha todas as demandas', `<div id="imd-acomp">${skeletonBlocoHTML(5)}</div>`, 'Pronto', 680)
  j.ok.addEventListener('click', j.fechar)
  j.el.querySelector('.modal-footer [data-fechar]').remove()
  const caixa = j.el.querySelector('#imd-acomp')
  const desenhar = async () => {
    const { data, error } = await db.rpc('imac_acompanhantes_lista')
    if (error) { caixa.innerHTML = `<p class="imd-erro">${esc(_imdMsg(error))}</p>`; return }
    const lista = (data || [])
    const linha = p => {
      const a = p.acompanhamento
      let sit
      if (p.chefia) sit = `<span class="imd-acomp-sit">${bico('eye')} Vê tudo pelo cargo</span>`
      else if (!p.no_deuc) sit = `<span class="imd-acomp-sit alerta">Saiu do DEUC — o acesso não vale mais</span>`
      else if (a && a.vencido) sit = `<span class="imd-acomp-sit alerta">Prazo vencido em ${esc(imdDataBR(a.valido_ate))}</span>`
      else if (a) sit = `<span class="imd-acomp-sit ok">${bico('check')} Acompanha tudo${a.valido_ate ? ' até ' + esc(imdDataBR(a.valido_ate)) : ''}</span>`
      else if ((p.ucs || []).length) sit = `<span class="imd-acomp-sit">Vê as demandas ${p.ucs.length === 1 ? 'da UC que gere' : 'das UCs que gere'}</span>`
      else sit = `<span class="imd-acomp-sit">Vê só o que criou ou de que é responsável</span>`
      const det = a ? `<span class="imd-acomp-det">${esc(a.motivo)} — liberado por ${esc(a.concedido_por || '—')} em ${esc(imdDataBR(String(a.concedido_em).slice(0, 10)))}</span>` : ''
      const ucs = (p.ucs || []).length ? `<span class="imd-acomp-det">Gestor(a): ${esc(p.ucs.join(', '))}</span>` : ''
      let acoes = ''
      if (!p.chefia && a) acoes = `<button type="button" class="btn btn-xs btn-secondary" data-ac="editar" data-u="${esc(p.usuario_id)}">Alterar</button>
          <button type="button" class="btn btn-xs btn-danger" data-ac="revogar" data-u="${esc(p.usuario_id)}">Revogar</button>`
      else if (!p.chefia && p.no_deuc) acoes = `<button type="button" class="btn btn-xs btn-primary" data-ac="liberar" data-u="${esc(p.usuario_id)}">Liberar</button>`
      return `<li class="imd-acomp-li"><div class="imd-acomp-info"><strong>${esc(p.nome)}</strong>${sit}${ucs}${det}</div><div class="imd-acomp-acoes">${acoes}</div></li>`
    }
    caixa.innerHTML = `<p class="imd-sub">Quem é liberado aqui vê e age em todas as demandas ao IMAC, como a chefia, mas não libera outras pessoas.
        Só aparecem servidores lotados no DEUC; quem sair do departamento perde o acesso sozinho.</p>
      ${lista.length ? `<ul class="imd-acomp-lista">${lista.map(linha).join('')}</ul>`
        : '<p class="imd-vazio">Nenhum servidor lotado no DEUC. Cadastre a lotação na Estrutura Organizacional.</p>'}`
    caixa.querySelectorAll('[data-ac]').forEach(b => b.addEventListener('click', () => {
      const p = lista.find(x => x.usuario_id === b.dataset.u)
      if (b.dataset.ac === 'revogar') _imdAcompRevogar(p, desenhar)
      else _imdAcompLiberar(p, desenhar)
    }))
  }
  await desenhar()
}

function _imdAcompLiberar(p, depois) {
  const a = p.acompanhamento
  const j = imdJanela(a ? 'Alterar acompanhamento' : 'Liberar acompanhamento', `
    <p class="imd-sub"><strong>${esc(p.nome)}</strong> passará a ver e agir em todas as demandas ao IMAC.</p>
    <label class="imd-rot" for="imd-ac-motivo">Motivo</label>
    <textarea class="form-control" id="imd-ac-motivo" rows="3" placeholder="Ex.: técnico do DEUC que prepara e acompanha os ofícios ao IMAC">${esc(a ? a.motivo : '')}</textarea>
    <label class="imd-rot" for="imd-ac-ate">Até quando <span class="imd-opc">(opcional)</span></label>
    <input class="form-control" type="date" id="imd-ac-ate" min="${imdHoje()}" value="${esc(a && a.valido_ate ? a.valido_ate : '')}">
    <p class="imd-nota">Sem data, vale enquanto a pessoa estiver lotada no DEUC.</p>`, a ? 'Salvar' : 'Liberar', 520)
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#imd-ac-motivo').value.trim()
    const ate = j.el.querySelector('#imd-ac-ate').value || null
    if (motivo.length < 10) { toast('Escreva o motivo (pelo menos 10 letras).', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_acompanhante_salvar', { p_usuario: p.usuario_id, p_motivo: motivo, p_valido_ate: ate })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast(a ? 'Acompanhamento alterado.' : `${p.nome} passou a acompanhar todas as demandas.`, 'success')
    j.fechar(); depois()
  })
}

function _imdAcompRevogar(p, depois) {
  const j = imdJanela('Revogar acompanhamento', `
    <p class="imd-sub"><strong>${esc(p.nome)}</strong> volta a ver só as demandas das UCs que gere e as que criou ou de que é responsável.</p>
    <label class="imd-rot" for="imd-ac-rmotivo">Motivo</label>
    <textarea class="form-control" id="imd-ac-rmotivo" rows="3" placeholder="Ex.: mudou de função dentro do departamento"></textarea>`, 'Revogar', 520)
  j.ok.classList.replace('btn-primary', 'btn-danger')
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#imd-ac-rmotivo').value.trim()
    if (motivo.length < 10) { toast('Escreva o motivo (pelo menos 10 letras).', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_acompanhante_revogar', { p_id: p.acompanhamento.id, p_motivo: motivo })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast('Acompanhamento revogado.', 'success')
    j.fechar(); depois()
  })
}


// ── Registro no SEI (migration 393) ─────────────────────────────────
// Campos do processo e do documento no SEI. A conferência do formato também está no banco (imac_demanda_sei).
function _imdSeiCampos(pref, d) {
  return `<div class="imd-2col">
      <div><label class="imd-rot" for="${pref}-seiproc">Nº do processo no SEI</label>
        <input class="form-control imd-cod" id="${pref}-seiproc" maxlength="40" inputmode="numeric" autocomplete="off" value="${esc((d && d.sei_processo) || '')}" placeholder="0000.000000/2026-00"></div>
      <div><label class="imd-rot" for="${pref}-seidoc">Nº do documento no SEI</label>
        <input class="form-control imd-cod" id="${pref}-seidoc" maxlength="15" inputmode="numeric" autocomplete="off" value="${esc((d && d.sei_documento) || '')}" placeholder="Ex.: 10094128"></div>
    </div>
    <p class="imd-nota">O número do documento é o que aparece ao lado dele na árvore do processo no SEI.</p>`
}

function imdSeiSecaoHTML(d) {
  const tem = d.sei_processo || d.sei_documento
  const copiar = (val, rot) => `<button type="button" class="btn btn-xs btn-secondary" data-imd-copiar="${esc(val)}" aria-label="Copiar ${esc(rot)}">${bico('clipboard')} Copiar</button>`
  const botao = IMD.pode && !['arquivado'].includes(d.situacao)
    ? `<button type="button" class="btn btn-xs btn-secondary" data-imd-acao="sei">${tem ? 'Corrigir' : 'Registrar nº do SEI'}</button>` : ''
  if (!tem) {
    return `<section class="imd-sec"><h4>Registro no SEI</h4>
      <p class="imd-sei-falta">${imdSemSei(d) ? 'Ainda sem o nº do processo no SEI.' : 'Sem registro no SEI.'}</p>${botao}</section>`
  }
  return `<section class="imd-sec"><h4>Registro no SEI</h4><dl class="imd-dl">
      ${d.sei_processo ? `<div class="imd-dl-l"><dt>Processo</dt><dd><span class="imd-cod">${esc(d.sei_processo)}</span> ${copiar(d.sei_processo, 'nº do processo')}</dd></div>` : ''}
      ${d.sei_documento ? `<div class="imd-dl-l"><dt>Documento</dt><dd><span class="imd-cod">${esc(d.sei_documento)}</span> ${copiar(d.sei_documento, 'nº do documento')}</dd></div>` : ''}
      ${d.sei_registrado_em ? `<div class="imd-dl-l"><dt>Registrado em</dt><dd>${esc(new Date(d.sei_registrado_em).toLocaleDateString('pt-BR'))}</dd></div>` : ''}
    </dl>${botao}</section>`
}

function imdAbrirSei(d) {
  if (!d) return
  const j = imdFormDetalhe('Registro no SEI', `${_imdSeiCampos('imd-s', d)}
    <p class="imd-nota">Para apagar o registro, deixe os dois campos em branco. Cada mudança fica na linha do tempo.</p>`, 'Salvar')
  j.ok.addEventListener('click', async () => {
    const proc = j.el.querySelector('#imd-s-seiproc').value, doc = j.el.querySelector('#imd-s-seidoc').value
    if (!imdSeiProcessoOk(proc)) { toast('Nº do processo SEI fora do formato (ex.: 0000.000000/2026-00).', 'warning'); return }
    if (!imdSeiDocumentoOk(doc)) { toast('Nº do documento SEI: só algarismos.', 'warning'); return }
    const restaurar = btnEspera(j.ok)
    const { error } = await db.rpc('imac_demanda_sei', { p_id: d.id, p_processo: imdSeiNormProcesso(proc), p_documento: imdSeiNormDocumento(doc) })
    restaurar()
    if (error) { toast(_imdMsg(error), 'error'); return }
    toast('Registro no SEI salvo.', 'success')
    j.fechar()
    await imdRecarregar()
    imdAbrirFicha(d.id)
  })
}

async function _imdCopiar(texto, btn) {
  try {
    await navigator.clipboard.writeText(texto)
    const antes = btn.innerHTML
    btn.innerHTML = `${bico('check')} Copiado`
    setTimeout(() => { btn.innerHTML = antes }, 1500)
  } catch (_) { toast('Não foi possível copiar. Selecione o número e copie à mão.', 'warning') }
}
