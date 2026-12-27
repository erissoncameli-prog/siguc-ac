// ── SIGUC Qualidade da Água — ficha única da coleta ───────────
// Uma ficha só para lançar o laudo, conferir, corrigir, devolver à conferência, excluir e ver o histórico.
// É janela em Campanha, Mapa e Relatórios (?coleta=<id>) e coluna em Lançar Laudos e Conferência (aguaFichaNaColuna). O papel
// fica à esquerda, com a linha do valor destacada; os valores, à direita. Peças comuns em js/agua-lancamento.js; leitura em
// js/agua-laudo-ocr.js.
//
//   aguaFichaAbrir(id | { id, arquivo, pagina }, { lista, aoSalvar, lote })
//
// `lista` = os itens da tela de onde veio, para andar de um em um. O que o papel diz só vai para o banco depois de
// confirmado pela pessoa, valor por valor. Quem espera resposta guarda a sua ficha (`f`) e confere no fim (`f === _ficha`).

let _ficha = null
let _fichaEl = null              // o elemento, criado uma vez
let _fichaTela = null            // função que dá a lista em colunas (js/lista-detalhe.js) onde a ficha mora; null = janela
let _fichaBase = null            // laboratórios, pontos e permissão: uma vez por página
const _gabaritos = new Map()     // por laboratório; null = não tem
const _fi = id => document.getElementById('fi-' + id)

// null = não carregou (e a próxima abertura tenta de novo)
async function _fichaPegarBase() {
  const r = await (_fichaBase ||= _fichaCarregarBase())
  if (!r) _fichaBase = null
  return r
}
async function _fichaCarregarBase() {
  const [labs, pontos, nivel] = await Promise.all([
    aComPrazo(db.from('agua_laboratorios').select('id,nome,ativo').order('nome'), 20000),
    aComPrazo(db.from('agua_pontos_coleta').select('id,nome,rio,municipio,codigos_alias'), 20000),
    aComPrazo(db.rpc('nivel_efetivo', { p_usuario: appState.usuario.id, p_modulo_chave: 'agua' }), 20000),
  ])
  return labs?.data && pontos?.data && nivel?.data ? { labs: labs.data, pontos: pontos.data, editar: nivel.data === 'editar' } : null
}

async function aguaGabarito(laboratorioId) {
  if (!laboratorioId) return null
  if (!_gabaritos.has(laboratorioId)) {
    const r = await aComPrazo(db.from('agua_laudo_templates').select('campos, campos_identidade')
      .eq('laboratorio_id', laboratorioId).eq('ativo', true).order('versao', { ascending: false }).limit(1).maybeSingle(), 20000)
    if (!r || r.error) return null      // não chegou: tenta de novo na próxima
    _gabaritos.set(laboratorioId, r.data)
  }
  return _gabaritos.get(laboratorioId)
}

const _fichaNome = c => [c.ponto_nome, c.ponto_rio].filter(Boolean).join(' · ')

// Conferência e Laudos: a ficha na coluna da tela. `abrir(id, { auto })` é a função da tela; `tela()` dá a peça já criada.
function aguaFichaNaColuna(abrir, tela) {
  _fichaTela = tela
  _fichaMontar()
  return { titulo: () => _ficha?.c ? _fichaNome(_ficha.c) : 'Ficha da coleta',
    abrir: (id, o) => _ficha?.id === id && _ficha.c ? _fichaTela().receber(id, o) : abrir(id, o),      // a que já está aberta só volta à vista
    el: _fichaEl, fechar: () => aguaFichaFechar(),
    podeSair: async () => _ficha?.salvando ? (toast('Salvando, aguarde.', 'info'), false) : _fichaPodeSair(),
    ocupada: () => !!_ficha && (_ficha.salvando || _ficha.excluida || !!_ficha.papel?.novo || _fichaMexido(_ficha).length > 0) }
}

function _fichaMontar() {
  if (_fichaEl) return
  const el = _fichaEl = document.createElement('div')
  el.id = 'ficha'
  el.className = _fichaTela ? 'aq-fi-casa' : 'modal-overlay'
  el.innerHTML = `<div class="${_fichaTela ? 'na-coluna' : 'modal'} aq-ficha">
    <div class="modal-header">
      <div class="aq-fi-tit"><div class="modal-title" id="fi-titulo"></div><div class="aq-fi-sub" id="fi-sub"></div></div>
      <span class="badge" id="fi-situacao" hidden></span>
      <div class="aq-fi-andar" id="fi-andar"></div>
      ${_fichaTela ? '' : `<button type="button" class="modal-close" onclick="aguaFichaFechar()" aria-label="Fechar">${bico('x')}</button>`}
    </div>
    <div class="modal-body aq-fi-corpo">
      <section class="aq-papel" id="fi-papel" aria-label="Laudo em papel"></section>
      <div class="aq-fi-dados" id="fi-dados"></div>
    </div>
    <div class="modal-footer aq-fi-acoes" id="fi-pe"></div>
  </div>`
  if (!_fichaTela) document.body.appendChild(el)
  // sem largura para os dois lados: papel em cima, valores embaixo
  new ResizeObserver(([e]) => e.target.classList.toggle('empilhada', _fichaTela ? e.contentRect.width < 620 : innerWidth <= 900)).observe(el.firstElementChild)
  el.addEventListener('input', ev => { const k = ev.target.closest('.aq-campo')?.dataset.campo; if (k) _fichaDigitou(k); else if (ev.target.id === 'fi-recebimento') _fichaAgendar() })
  el.addEventListener('focusin', ev => { const k = ev.target.closest('.aq-campo')?.dataset.campo; if (k) _fichaMarcar(k) })
  el.addEventListener('keydown', ev => {
    const k = ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.closest('.aq-campo')?.dataset.campo
    if (k) { ev.preventDefault(); _fichaConfere(k) }
  })
}

async function aguaFichaAbrir(item, opts = {}) {
  if (_ficha?.salvando) { toast('Salvando, aguarde.', 'info'); return }
  if (_ficha && !await _fichaPodeSair()) return
  _fichaSoltarPapel(_ficha)
  item = typeof item === 'string' ? { id: item } : item
  const lista = (opts.lista || []).map(i => typeof i === 'string' ? { id: i } : i)
  const f = _ficha = { item, id: item.id, lista, pos: lista.findIndex(i => i.id === item.id), aoSalvar: opts.aoSalvar, lote: !!opts.lote,
    c: null, editando: false, lidos: {}, origem: {}, alertas: [], salvando: false, vez: 0 }
  _fichaMontar()
  if (_fichaTela) _fichaTela().receber(f.id, { auto: opts.auto })
  else _fichaEl.classList.add('aberto')
  _fi('titulo').textContent = 'Coleta'
  _fi('sub').textContent = ''
  _fi('situacao').hidden = true
  _fi('andar').innerHTML = _fi('papel').innerHTML = _fi('pe').innerHTML = ''
  _fi('dados').innerHTML = skeletonBlocoHTML(8)

  const [base, c] = await Promise.all([_fichaPegarBase(), _fichaBuscar(f.id)])
  if (f !== _ficha) return
  if (!base || !c) {
    _fi('dados').innerHTML = `<div class="aq-estado alerta">${base && c === null ? 'Não encontrei esta coleta. Ela pode ter sido excluída.' : 'A coleta não carregou. Confira a internet e abra de novo.'}</div>`
    return
  }
  Object.assign(f, base)
  _fichaDesenhar(f, c)
  if (item.arquivo) _fichaPapel(f, item.arquivo, { pagina: item.pagina, nome: item.arquivo.name, novo: true })
  else if (c.laudo_url) _fichaPapelGuardado(f)
}

// null = não existe; undefined = não deu para saber
async function _fichaBuscar(id) {
  const r = await aComPrazo(db.from('vw_agua_coletas_detalhe').select('*').eq('id', id).maybeSingle(), 20000)
  return !r || r.error ? undefined : r.data
}

// ── Desenho ───────────────────────────────────────────────────
function _fichaDesenhar(f, c, editando = c.status !== 'completo') {
  f.c = c
  f.editando = f.editar && editando
  const dia = aguaCampoTexto('data_coleta', c.data_coleta)
  _fichaEl.firstElementChild.classList.toggle('sem-papel', !f.editando && !c.laudo_url && !f.item.arquivo)
  _fi('titulo').textContent = _fichaNome(c)
  if (_fichaTela) _fichaTela().titulo()
  _fi('sub').textContent = [c.codigo_amostra, aguaCampanhaTexto(c), `coletada em ${dia}${c.hora_coleta ? ' às ' + c.hora_coleta.slice(0, 5) : ''}${c.coletor_nome ? ' por ' + c.coletor_nome : ''}`, c.linha_origem_planilha != null && `linha ${c.linha_origem_planilha} da planilha`].filter(Boolean).join(' · ')
  const s = _fi('situacao')
  s.hidden = false
  s.className = 'badge ' + { aguardando_lab: 'badge-blue', quarentena: 'badge-ouro', completo: 'badge-verde' }[c.status]
  s.textContent = AGUA_SITUACAO[c.status]
  _fi('andar').classList.toggle('lote', f.lote)
  _fi('andar').innerHTML = f.lista.length > 1 && f.pos >= 0 ? `
    <button type="button" class="btn btn-xs btn-ghost" aria-label="Anterior" ${f.pos ? '' : 'disabled'} onclick="_fichaAndar(-1)">${bico('chevron-left')}</button>
    <span>${f.lote ? 'Laudo ' : ''}${f.pos + 1} de ${f.lista.length}</span>
    <button type="button" class="btn btn-xs btn-ghost" aria-label="Próxima" ${f.pos < f.lista.length - 1 ? '' : 'disabled'} onclick="_fichaAndar(1)">${bico('chevron-right')}</button>` : ''

  const conama = aguaConama(c)
  const semLab = !f.labs.some(l => l.id === c.laboratorio_id) && f.labs.filter(l => l.ativo).length === 1
  _fi('dados').innerHTML = `
    <div id="fi-nota"></div>
    ${c.status === 'quarentena' ? `<div class="aq-estado alerta"><div class="aq-estado-tit">Por que está em conferência</div>${esc(c.quarentena_motivo || 'Sem motivo registrado.')}</div>` : ''}
    <div class="aq-estado" id="fi-faltas" hidden></div>
    ${c.status === 'aguardando_lab' ? '' : `<div class="aq-fi-resumo">
      <div><strong>${aguaIqaTexto(c.iqa)}</strong> <span>${esc(c.iqa_faixa || 'Sem índice')}</span><small>IQA ${aguaIqaApoio(c)}</small></div>
      <div><strong>${esc(conama.texto)}</strong><small>${esc(conama.estado === 'violacao' ? c.conama_violacoes.map(v => AGUA_CAMPO_ROTULO[v] || v).join(', ') : conama.nota || 'Limites do CONAMA')}</small></div>
    </div>`}
    <div id="fi-alertas"></div>
    <div id="fi-identidade"></div>
    <fieldset class="aq-fi-form" id="fi-form" ${f.editando ? '' : 'disabled'}>
      <div class="grid-2">
        <div class="form-group${c.laboratorio_id ? '' : ' vazio'}"><label class="form-label" for="fi-laboratorio">Laboratório</label>
          <select class="form-control" id="fi-laboratorio" onchange="_fichaMudouLab()">${aguaLabsHTML(f.labs, c.laboratorio_id)}</select></div>
        <div class="form-group${c.data_recebimento_laboratorio ? '' : ' vazio'}"><label class="form-label" for="fi-recebimento">Chegou ao laboratório em</label>
          <input class="form-control" id="fi-recebimento" type="date" value="${esc(c.data_recebimento_laboratorio || '')}">
          <div id="fi-prazo"></div></div>
      </div>
      <div class="form-section-label">Resultados do laboratório</div>
      <div class="aq-fi-campos">${aguaCamposHTML('fi', AGUA_CAMPOS_LAB, c)}</div>
      <div class="form-section-label">Medido em campo</div>
      <div class="aq-fi-campos">${aguaCamposHTML('fi', AGUA_CAMPOS_CAMPO, c)}</div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="fi-data">Data da coleta</label><input class="form-control" id="fi-data" type="date" value="${esc(c.data_coleta || '')}"></div>
        <div class="form-group"><label class="form-label" for="fi-hora">Hora</label><input class="form-control" id="fi-hora" type="time" value="${esc((c.hora_coleta || '').slice(0, 5))}"></div>
      </div>
      <div class="form-group${c.observacoes ? '' : ' vazio'}"><label class="form-label" for="fi-observacoes">Observações</label>
        <textarea class="form-control" id="fi-observacoes" rows="2">${esc(c.observacoes || '')}</textarea></div>
    </fieldset>
    <p class="aq-fi-campo-info" id="fi-campo-info"></p>
    <div id="fi-arquivos"></div>
    <details class="aq-fi-hist" ontoggle="_fichaHistorico(this)"><summary>Histórico desta coleta</summary><div></div></details>
    ${f.editar ? '<button type="button" class="btn btn-sm btn-ghost aq-excluir" id="fi-excluir" onclick="aguaFichaExcluir()">Excluir esta coleta</button>' : ''}`
  if (semLab && f.editando) _fi('laboratorio').value = f.labs.find(l => l.ativo).id      // só há um: já vem escolhido
  aguaMostrarFaltas(_fi('faltas'), c)
  const foto = c.foto_url && fotoRef(c.foto_url)
  _fi('campo-info').innerHTML = [
    foto ? `<a data-foto-privada="${esc(foto.bucket)}|${esc(foto.path)}" target="_blank" rel="noopener">Ver a foto de campo</a>` : '',
    c.distancia_ponto_metros != null ? `Coletada a ${formatNum(Math.round(c.distancia_ponto_metros))} m do ponto cadastrado.` : '',
    c.equipamento_nome ? `Sonda: ${esc(c.equipamento_nome)}.` : '',
  ].filter(Boolean).join(' ')
  if (foto) assinarFotos(_fi('campo-info'))
  aguaMostrarArquivos(_fi('arquivos'), c, () => _ficha === f && f.c === c)
  if (!f.papel && !f.item.arquivo) _fichaPapelVazio(f)
  _fichaPe(f)
  f.inicial = _fichaDigitado()
  if (f.editando) { aguaPintarAlertas('fi', []); _fichaAvaliar(); _fichaPrazo() }
}

function _fichaPe(f) {
  const { c } = f, prox = f.lista[f.pos + 1]
  const b = (classe, acao, txt, id = '') => `<button type="button" class="btn ${classe}" ${id && `id="${id}"`} onclick="${acao}">${txt}</button>`
  let direita
  const ok = _fichaTela ? 'imt-btn-ouro' : 'btn-primary'
  if (!f.editar) direita = _fichaTela ? '' : b('btn-secondary', 'aguaFichaFechar()', 'Fechar')
  else if (!f.editando) direita = b('btn-secondary', 'aguaFichaDevolver()', 'Devolver à conferência', 'fi-devolver') + b(ok, 'aguaFichaCorrigir()', 'Corrigir', 'fi-corrigir')
  else if (c.status === 'completo') direita = b('btn-secondary', 'aguaFichaNaoCorrigir()', 'Cancelar') + b(ok, "aguaFichaSalvar('corrigir')", 'Salvar correção', 'fi-salvar')
  else if (c.status === 'quarentena') direita = b('btn-secondary', "aguaFichaSalvar('manter')", 'Salvar, ainda em conferência', 'fi-manter') + b(ok, "aguaFichaSalvar('completar')", 'Conferida: marcar completa', 'fi-salvar')
  else direita = (f.lote ? b('btn-secondary', '_fichaSeguir()', 'Deixar para depois', 'fi-depois') : '') + b(ok, "aguaFichaSalvar('laudo')", f.lote && prox ? 'Salvar e abrir o próximo' : 'Salvar laudo', 'fi-salvar')
  _fi('pe').innerHTML = direita
}

function _fichaNota(html, classe = 'alerta') { _fi('nota').innerHTML = html ? `<div class="aq-estado ${classe}" role="status">${html}</div>` : '' }

// O que está digitado agora, campo a campo do formulário
function _fichaDigitado() {
  return Object.fromEntries([..._fi('form').querySelectorAll('input, select, textarea')].map(e => [e.id, e.value]))
}
function _fichaMexido(f) {
  if (!f?.editando) return []
  const agora = _fichaDigitado()
  return Object.keys(agora).filter(k => agora[k] !== f.inicial[k])
}
async function _fichaPodeSair() {
  const f = _ficha
  return !f?.c || (!_fichaMexido(f).length && !f.papel?.novo) || sigucConfirmar({
    titulo: 'Sair sem salvar?', texto: 'O que você digitou nesta coleta será perdido.', ok: 'Sair sem salvar', cancelar: 'Continuar aqui', perigo: true,
  })
}

async function aguaFichaFechar(jaSalvou) {
  const f = _ficha
  if (f?.salvando) { toast('Salvando, aguarde.', 'info'); return }
  if (jaSalvou !== true && !await _fichaPodeSair()) return
  _fichaSoltarPapel(f)
  _ficha = null
  if (_fichaTela) _fichaTela().terminou(f?.id)
  else _fichaEl.classList.remove('aberto')
}
function _fichaSoltarPapel(f) { if (f?.papel?.img) URL.revokeObjectURL(f.papel.img.src) }

const _fichaOpts = f => ({ lista: f.lista, aoSalvar: f.aoSalvar, lote: f.lote })
function _fichaAndar(passo) { const f = _ficha; return aguaFichaAbrir(f.lista[f.pos + passo], _fichaOpts(f)) }
// Depois de salvar ou deixar para depois, no lote: a próxima, ou o fim.
async function _fichaSeguir(jaSalvou) {
  const f = _ficha
  if (jaSalvou !== true && !await sigucConfirmar({ titulo: 'Deixar para depois?', texto: 'Este laudo continua na fila, sem nada gravado.', ok: 'Deixar para depois', cancelar: 'Continuar aqui' })) return
  if (f !== _ficha) return
  f.editando = false
  if (f.papel) f.papel.novo = false
  return f.lista[f.pos + 1] ? _fichaAndar(1) : aguaFichaFechar(true)
}

function aguaFichaCorrigir() { _fichaDesenhar(_ficha, _ficha.c, true); _fi('f-' + AGUA_CAMPOS_LAB[0][0]).focus() }
async function aguaFichaNaoCorrigir() { const f = _ficha; if (await _fichaPodeSair()) { f.lidos = {}; _fichaDesenhar(f, f.c) } }

// ── Papel ─────────────────────────────────────────────────────
function _fichaPapelVazio(f, erro) {
  _fi('papel').innerHTML = `<div class="aq-papel-vazio">
    ${bico('file-text')}
    <p>${erro || (f.c.laudo_url ? 'Carregando o laudo…' : f.editando ? 'Escolha o PDF ou a foto do laudo. O Sigabio lê os valores e mostra cada um no papel para você conferir.' : 'Esta coleta não tem laudo anexado.')}</p>
    ${f.editando && (erro || !f.c.laudo_url) ? '<label class="btn btn-secondary">Escolher o laudo<input type="file" id="fi-arquivo" accept="application/pdf,image/*" onchange="_fichaEscolheu(this)"></label>' : ''}
  </div>`
}

function _fichaEscolheu(input) {
  const arquivo = input.files[0], f = _ficha
  input.value = ''
  if (!arquivo) return
  if (arquivo.size > 10 * 1024 * 1024) { toast('O arquivo do laudo deve ter no máximo 10 MB.', 'error'); return }
  _fichaPapel(f, arquivo, { nome: arquivo.name, novo: true })
}

async function _fichaPapelGuardado(f) {
  const ref = fotoRef(f.c.laudo_url)
  const r = ref && await aComPrazo(db.storage.from(ref.bucket).download(ref.path), 60000)
  if (f !== _ficha || f.papel?.novo) return
  if (!r?.data) { _fichaPapelVazio(f, 'O laudo guardado não carregou. Os valores continuam ao lado.'); return }
  const pdf = /\.pdf$/i.test(ref.path)
  _fichaPapel(f, new File([r.data], ref.path.split('/').pop(), { type: pdf ? 'application/pdf' : r.data.type || 'image/jpeg' }), { nome: 'Laudo guardado' })
}

// Mostra o papel e, se é um laudo novo de laboratório com gabarito, já lê.
async function _fichaPapel(f, arquivo, { pagina = 1, nome, novo = false }) {
  const vez = ++f.vez
  const vale = () => f === _ficha && vez === f.vez
  _fi('papel').innerHTML = `<div class="aq-papel-vazio"><p>Abrindo o laudo…</p></div>`
  const folha = await aComPrazo(aguaLaudoFolha(arquivo, pagina), 60000)
  if (!vale()) return
  if (!folha) { _fichaPapelVazio(f, 'Não consegui abrir este arquivo. Ele precisa ser PDF ou foto.'); return }
  _fichaSoltarPapel(f)
  f.papel = { ...folha, arquivo, pagina, nome, novo }
  f.lidos = {}
  _fi('papel').innerHTML = `
    <div class="aq-papel-barra">
      <span class="aq-papel-nome" title="${esc(nome)}">${esc(nome)}</span>
      ${folha.paginas > 1 ? `<button type="button" class="btn btn-xs btn-ghost" aria-label="Página anterior" ${pagina > 1 ? '' : 'disabled'} onclick="_fichaPagina(-1)">${bico('chevron-left')}</button>
      <span>página ${pagina} de ${folha.paginas}</span>
      <button type="button" class="btn btn-xs btn-ghost" aria-label="Próxima página" ${pagina < folha.paginas ? '' : 'disabled'} onclick="_fichaPagina(1)">${bico('chevron-right')}</button>` : ''}
      <button type="button" class="btn btn-xs btn-ghost" id="fi-zoom" aria-pressed="false" onclick="_fichaZoom(this)">${bico('search')} Ampliar</button>
      ${f.editando ? `<button type="button" class="btn btn-xs btn-secondary" id="fi-ler" onclick="_fichaLer()">Ler o papel</button>
      <label class="btn btn-xs btn-ghost">${novo ? 'Trocar' : 'Outro laudo'}<input type="file" id="fi-arquivo" accept="application/pdf,image/*" onchange="_fichaEscolheu(this)"></label>` : ''}
    </div>
    <div class="aq-papel-lupa" id="fi-lupa" hidden></div>
    <div class="aq-papel-folha" id="fi-folha" tabindex="0" aria-label="Página do laudo"><div class="aq-papel-caixa"><div class="aq-papel-marca" id="fi-marca" hidden></div></div></div>
    <div class="aq-papel-status" id="fi-leitura" role="status"></div>`
  folha.img.alt = 'Laudo do laboratório'
  _fi('folha').firstElementChild.prepend(folha.img)
  if (_fi('ler')) _fi('ler').hidden = !/pdf$/i.test(arquivo.type)
  if (novo && f.editando) _fichaLer()
}
function _fichaPagina(passo) { const { papel } = _ficha; return _fichaPapel(_ficha, papel.arquivo, { ...papel, pagina: papel.pagina + passo }) }
function _fichaZoom(btn) {
  const amplo = _fi('folha').classList.toggle('amplo')
  btn.setAttribute('aria-pressed', amplo)
  if (_ficha.marcado) _fichaMarcar(_ficha.marcado)
}

// Destaca no papel a linha do valor e mostra o recorte ampliado. Só quando o papel já foi lido (senão o lugar é suposição).
function _fichaMarcar(campo) {
  const f = _ficha, caixa = f?.gabarito?.campos?.[campo], marca = _fi('marca')
  if (!marca) return
  const ha = !!caixa && !!f.lidos[campo]
  f.marcado = ha ? campo : null
  marca.hidden = _fi('lupa').hidden = !ha
  if (!ha) return
  marca.style.top = caixa.top * 100 + '%'
  marca.style.height = caixa.height * 100 + '%'
  _fi('lupa').innerHTML = `<span>${esc(AGUA_CAMPO_ROTULO[campo])} no papel</span><img src="${f.lidos[campo].recorteDataURL}" alt="Recorte do laudo">`
  const folha = _fi('folha')
  folha.scrollTo({ top: caixa.top * f.papel.img.clientHeight - folha.clientHeight / 2, left: f.papel.img.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

// ── Leitura do papel ──────────────────────────────────────────
async function _fichaLer() {
  const f = _ficha, { papel } = f, vez = f.vez
  const vale = () => f === _ficha && vez === f.vez && papel === f.papel
  const status = t => { if (vale()) _fi('leitura').textContent = t }
  if (!/pdf$/i.test(papel.arquivo.type)) return
  const lab = _fi('laboratorio').value
  if (!lab) { status('Escolha o laboratório para o Sigabio ler os valores.'); return }
  const btn = _fi('ler')
  btn.disabled = true
  _fi('identidade').innerHTML = ''
  try {
    const gabarito = f.gabarito = await aguaGabarito(lab)
    if (!vale()) return
    if (!gabarito) { status('Este laboratório ainda não tem modelo de leitura. Digite os valores olhando o papel.'); return }
    const ponto = f.pontos.find(p => p.id === f.c.ponto_id) || { id: f.c.ponto_id, nome: f.c.ponto_nome, rio: f.c.ponto_rio, municipio: f.c.ponto_municipio }
    const lido = await aguaLaudoProcessarPdf(papel.arquivo, {
      template: gabarito, pagina: papel.pagina, coletaAberta: { data_coleta: f.c.data_coleta }, ponto, pontos: f.pontos, continuar: vale, onProgresso: status,
    })
    if (!lido || !vale()) return
    status('')
    f.leitura = lido
    _fichaIdentidade(f)
  } catch (e) {
    console.warn('[ficha] leitura', e)
    status('Não consegui ler este papel. Digite os valores olhando para ele.')
  } finally { if (vale() && _fi('ler')) _fi('ler').disabled = false }
}

function _fichaRecorte(campo, naTela) {
  const url = _ficha.leitura.identidade.recortes?.[campo], rotulo = campo === 'data_coleta' ? 'Data' : 'Lugar'
  return `<div class="aq-recorte-lin"><span class="aq-recorte-rot">${rotulo} no papel</span>
    ${url ? `<img src="${url}" alt="Recorte do laudo: ${rotulo.toLowerCase()}" class="aq-recorte-img">` : '<span>sem recorte</span>'}
    <span>nesta coleta: <strong>${esc(campo === 'data_coleta' ? aguaCampoTexto(campo, naTela) : naTela)}</strong></span></div>`
}

// Contradição bloqueia tudo, sem saída. Ilegível não é contradição: a pessoa olha o recorte e libera.
function _fichaIdentidade(f, liberada) {
  const { identidade: id, dataRecebimento } = f.leitura, el = _fi('identidade')
  if (id.nivel === 'divergente') {
    el.innerHTML = `<div class="aq-estado erro" role="alert"><div class="aq-estado-tit">Este laudo parece ser de outra coleta. Nada foi preenchido.</div>
      ${id.problemas.map(p => _fichaRecorte(p.campo, p.tela)).join('')}</div>`
    return
  }
  if (id.nivel === 'nao_confirmado' && !liberada) {
    el.innerHTML = `<div class="aq-estado alerta"><div class="aq-estado-tit">Confirme que este laudo é desta coleta</div>
      <div class="aq-estado-txt">${id.avisos.some(a => a.motivo === 'so_rio') ? 'O papel diz só o rio, e há mais de um ponto nele.' : 'Parte da identificação saiu ilegível.'}</div>
      ${id.avisos.map(a => _fichaRecorte(a.campo, a.tela)).join('')}
      <button type="button" class="btn btn-sm btn-secondary aq-mt8" onclick="_fichaIdentidade(_ficha, true)">Olhei o papel: é desta coleta</button></div>`
    return
  }
  el.innerHTML = `<div class="aq-estado ok">${liberada ? 'Você confirmou que o laudo é desta coleta.' : 'É desta coleta: a data e o lugar conferem.'}
    ${id.avisos.some(a => a.motivo === 'ano_ilegivel') ? 'O ano saiu ilegível no papel, mas o dia e o mês batem.' : ''}</div>`
  if (dataRecebimento && !_fi('recebimento').value) _fi('recebimento').value = dataRecebimento
  _fichaPropor(f)
}

// O que foi lido entra nos campos vazios, marcado para conferir. Campo que já tem valor nunca é trocado: só compara.
function _fichaPropor(f) {
  for (const [campo, l] of Object.entries(f.leitura.campos)) {
    const input = _fi('f-' + campo)
    if (!input) continue
    const casas = f.gabarito.campos[campo]?.casas_decimais ?? 2      // com as casas do papel: "6,00", para comparar de relance
    const texto = l.valor == null ? '' : (l.censurado ? '<' : '') + aNumeroNoCampo((l.censurado ? l.limiteDeteccao : l.valor).toFixed(casas))
    const atual = aguaLerValor(input.value), novo = aguaLerValor(texto)
    const estado = !texto ? 'ilegivel' : !input.value.trim() ? 'conferir' : atual.valor === novo.valor && atual.limite === novo.limite ? 'igual' : 'difere'
    if (estado === 'conferir') { input.value = texto; f.origem[campo] = 'parser' }
    f.lidos[campo] = { texto, estado, recorteDataURL: l.recorteDataURL }
    _fichaPintarLido(campo)
  }
  _fichaContarLidos()
  _fichaAgendar()
  const primeiro = _fichaPendentes()[0]
  if (primeiro) _fi('f-' + primeiro).focus()
}
// na ordem da tela
const _fichaPendentes = () => AGUA_CAMPOS_TODOS.map(([k]) => k).sort((a, b) => AGUA_CAMPOS_LAB.some(([k]) => k === b) - AGUA_CAMPOS_LAB.some(([k]) => k === a))
  .filter(k => _ficha.lidos[k]?.estado === 'conferir')

function _fichaPintarLido(campo) {
  const el = _fi('l-' + campo), l = _ficha.lidos[campo]
  const HTML = {
    conferir: `<img src="${l?.recorteDataURL}" alt="${esc(AGUA_CAMPO_ROTULO[campo])} no papel"><span class="aq-alerta-txt">confira no papel</span> <button type="button" class="btn btn-xs btn-secondary" onclick="_fichaConfere('${campo}')">Confere</button>`,
    confirmado: '<span class="aq-ok-txt">lido, confirmado</span>', corrigido: '<span class="aq-ok-txt">corrigido por você</span>',
    igual: '<span class="aq-ok-txt">igual ao papel</span>', ilegivel: `<img src="${l?.recorteDataURL}" alt="${esc(AGUA_CAMPO_ROTULO[campo])} no papel"><span class="aq-alerta-txt">não consegui ler: digite</span>`,
    difere: `<img src="${l?.recorteDataURL}" alt="${esc(AGUA_CAMPO_ROTULO[campo])} no papel"><span class="aq-alerta-txt">no papel parece ${esc(l?.texto || '')}</span> <button type="button" class="btn btn-xs btn-secondary" onclick="_fichaUsarLido('${campo}')">Usar</button>`,
  }
  el.innerHTML = l ? HTML[l.estado] : ''
  el.closest('.aq-campo').classList.toggle('conferir', l?.estado === 'conferir')
}
// Não há "confirmar todos": o leitor troca um dígito (0,297 vira 0,257) sem dar sinal de dúvida. É valor por valor.
function _fichaContarLidos() {
  const n = _fichaPendentes().length
  _fi('leitura').textContent = !n ? 'Todos os valores lidos foram conferidos.' : `${n === 1 ? 'Falta conferir 1 valor' : `Faltam conferir ${n} valores`}. Compare com o recorte; Enter confirma e vai ao próximo.`
}
// "Confere" no botão ou Enter no campo: marca e vai para o próximo que falta.
function _fichaConfere(campo) {
  const f = _ficha, l = f.lidos[campo]
  if (l?.estado === 'conferir') { l.estado = 'confirmado'; _fichaPintarLido(campo); _fichaContarLidos() }
  const ordem = [..._fi('form').querySelectorAll('.aq-campo')].map(e => e.dataset.campo)
  const falta = _fichaPendentes()
  const destino = falta.find(k => ordem.indexOf(k) > ordem.indexOf(campo)) || falta[0] || (l ? null : ordem[ordem.indexOf(campo) + 1])
  if (destino) { _fi('f-' + destino).focus(); _fi('f-' + destino).select() }
}
function _fichaUsarLido(campo) {
  const f = _ficha
  _fi('f-' + campo).value = f.lidos[campo].texto
  f.lidos[campo].estado = 'confirmado'
  f.origem[campo] = 'parser'
  _fichaPintarLido(campo)
  _fichaAgendar()
}
function _fichaDigitou(campo) {
  const f = _ficha, l = f.lidos[campo]
  if (l) {
    const igual = _fi('f-' + campo).value === l.texto
    l.estado = igual ? 'confirmado' : 'corrigido'
    _fichaPintarLido(campo)
    _fichaContarLidos()
    f.origem[campo] = igual ? 'parser' : l.texto ? 'corrigido_apos_parser' : 'digitado'
  }
  _fichaAgendar()
}
function _fichaMudouLab() { if (_ficha.papel?.novo && !Object.keys(_ficha.lidos).length) _fichaLer() }

// ── Alertas e prazo (regras no banco) ─────────────────────────
let _fichaTimer = null
function _fichaAgendar() { clearTimeout(_fichaTimer); _fichaTimer = setTimeout(() => { _fichaAvaliar(); _fichaPrazo() }, 500) }

// [] = nada a conferir; null = a conferência não respondeu
async function _fichaAvaliar() {
  const f = _ficha
  if (!f?.editando) return []
  const vez = f.avaliacao = (f.avaliacao || 0) + 1
  const r = await aComPrazo(aguaAlertasAvaliar(db, { pontoId: f.c.ponto_id, ordem: f.c.campanha_ordem, valores: aguaLerFormulario('fi').valores, campanhaId: f.c.campanha_id, coletaId: f.id }), 15000)
  if (f === _ficha && vez === f.avaliacao && f.editando) aguaPintarAlertas('fi', r)
  return r
}
async function _fichaPrazo() {
  const f = _ficha, recebimento = _fi('recebimento')?.value
  if (!f?.editando) return
  const { valores } = aguaLerFormulario('fi'), presentes = Object.keys(valores).filter(k => valores[k] != null)
  const r = recebimento && presentes.length ? await aComPrazo(db.rpc('agua_prazo_preservacao_alertas', { p_data_coleta: f.c.data_coleta, p_data_recebimento: recebimento, p_parametros: presentes }), 15000) : null
  if (f !== _ficha || !_fi('prazo')) return
  const n = r?.data?.length
  _fi('prazo').innerHTML = !n ? '' : `<div class="aq-prazo alerta">${n === 1 ? '1 parâmetro chegou' : n + ' parâmetros chegaram'} depois do prazo de preservação. É só um registro.</div>`
}

// ── Gravação ──────────────────────────────────────────────────
// 'laudo' lança; 'manter' e 'completar' saem da conferência; 'corrigir' mexe numa completa.
async function aguaFichaSalvar(acao) {
  const f = _ficha
  if (!f?.c || f.salvando) return
  const lido = aguaLerFormulario('fi')
  if (aguaAcusarInvalido('fi', lido)) return
  const v = id => _fi(id).value.trim() || null
  if (!v('data')) { toast('Informe a data da coleta.', 'error'); _fi('data').focus(); return }
  if (acao === 'laudo' && !v('laboratorio')) { toast('Escolha o laboratório.', 'error'); _fi('laboratorio').focus(); return }
  const falta = _fichaPendentes()
  if (falta.length) { toast(falta.length === 1 ? 'Falta conferir 1 valor no papel.' : `Faltam conferir ${falta.length} valores no papel.`, 'error'); _fi('f-' + falta[0]).focus(); return }
  const temLab = AGUA_CAMPOS_LAB.some(([k]) => lido.valores[k] != null)
  if (acao === 'completar' && !temLab) { toast('Preencha ao menos um resultado de laboratório antes de marcar como completa.', 'error'); return }

  const depois = { ...lido.valores, censurados: lido.censurados, laboratorio_id: v('laboratorio'), data_recebimento_laboratorio: v('recebimento'),
    data_coleta: v('data'), hora_coleta: v('hora'), observacoes: v('observacoes') }
  f.salvando = true
  let soltar = () => {}
  try {
    soltar = aguaTravarEnquantoSalva(_fi(acao === 'manter' ? 'manter' : 'salvar'))
    clearTimeout(_fichaTimer)
    const alertas = await _fichaAvaliar()
    if (acao !== 'manter') {      // guardar uma dúvida é sempre permitido
      const bloqueios = aguaAlertasBloqueios(alertas)
      if (bloqueios.length) { toast(`Valor impossível: ${bloqueios.map(a => AGUA_ALERTA_PARAM_ROTULO[a.parametro] || a.parametro).join(', ')}. Corrija antes de salvar.`, 'error'); return }
      if (!await aguaConfirmarAlertas(alertas, 'Salvar mesmo assim')) return
    }

    // Só vai para o banco o que mudou.
    const nomes = Object.fromEntries(f.labs.map(l => [l.id, l.nome]))
    const mudou = aguaMudancas(f.c, depois, nomes)
    const campos = Object.fromEntries(mudou.map(m => [m.campo, depois[m.campo]]))
    const valores = mudou.filter(m => m.campo in lido.valores)
    if (valores.length) {
      campos.censurados = lido.censurados
      campos.origem_dados = { ...f.c.origem_dados, ...Object.fromEntries(valores.map(m => [m.campo, depois[m.campo] == null ? undefined : f.origem[m.campo] || 'digitado'])) }
    }
    if (acao === 'laudo') {
      campos.status = temLab ? 'completo' : 'quarentena'
      campos.quarentena_motivo = temLab ? null : 'Laudo anexado sem nenhum resultado de laboratório preenchido.'
    }
    if (acao === 'completar') Object.assign(campos, { status: 'completo', quarentena_motivo: null })
    const novoPapel = f.papel?.novo
    if (!Object.keys(campos).length && !novoPapel) { toast('Nada mudou nesta coleta.', 'info'); return }

    // No lote, um laudo por página. Fora dele, um PDF de várias páginas pode ser um laudo só: quem sabe é a pessoa.
    const soPagina = novoPapel && f.papel.paginas > 1 && (f.lote || await sigucConfirmar({ titulo: `Este PDF tem ${f.papel.paginas} páginas`, ok: `Só a página ${f.papel.pagina}`, cancelar: 'O arquivo inteiro',
      texto: 'O que é o laudo desta coleta? Se o arquivo traz laudos de outras coletas, guarde só a página dela.' }))

    const gravados = mudou.filter(m => m.tinha && AGUA_CAMPOS_COM_MOTIVO.includes(m.campo)).map(m => m.texto)
    if (novoPapel && f.c.laudo_url) gravados.push('Arquivo do laudo: entra um novo; o anterior fica no histórico')
    const r = await reautenticar({ motivo: acao === 'laudo' ? 'lançar este laudo' : 'salvar esta coleta', justificativa: !!gravados.length, mudancas: gravados })
    if (!r) return
    if (novoPapel) Object.assign(campos, await aguaEnviarLaudo(f.id, soPagina ? await aguaLaudoSepararPagina(f.papel.arquivo, f.papel.pagina) : f.papel.arquivo))
    await aguaGravar('agua_atualizar_coleta', { p_id: f.id, p_campos: campos, p_justificativa: r.justificativa, p_versao: f.c.atualizado_em ?? null })
    toast({ laudo: temLab ? `Laudo de ${f.c.codigo_amostra || f.c.ponto_nome} lançado.` : 'Nenhum resultado foi preenchido. A coleta foi para a Conferência.',
      manter: `${f.c.ponto_nome}: salva, ainda em conferência.`, completar: `${f.c.ponto_nome}: conferida e completa.`, corrigir: 'Correção salva.' }[acao], temLab || acao !== 'laudo' ? 'success' : 'info')
    await _fichaSalvou(f, acao === 'corrigir')
  } catch (e) {
    if (e?.message?.includes('VERSAO_ANTIGA')) await _fichaJuntar(f)
    else { console.error('[ficha]', e); toast(aguaErroAoSalvar(e), 'error') }
  } finally { f.salvando = false; soltar() }
}

async function _fichaSalvou(f, ficaAberta) {
  f.salvando = f.editando = false
  if (f.papel) f.papel.novo = false
  f.aoSalvar?.(f.id)
  if (f !== _ficha) return
  if (f.lote) return _fichaSeguir(true)
  if (!ficaAberta) return aguaFichaFechar(true)
  return aguaFichaAbrir(f.item.arquivo ? f.id : f.item, _fichaOpts(f))
}

// Outra pessoa salvou no meio: mostra o que ela mudou e devolve o que você digitou por cima. Nada é gravado aqui.
async function _fichaJuntar(f) {
  const nova = await _fichaBuscar(f.id)
  if (f !== _ficha) return
  if (!nova) { toast(nova === null ? 'Outra pessoa excluiu esta coleta enquanto você editava.' : 'Outra pessoa salvou esta coleta e não consegui buscar a versão dela. Tente de novo.', 'error'); return }
  const digitado = _fichaDigitado(), meus = _fichaMexido(f), antiga = f.c
  const delas = aguaMudancas(antiga, nova, Object.fromEntries(f.labs.map(l => [l.id, l.nome])))
  _fichaDesenhar(f, nova, true)
  for (const id of meus) if (_fi(id.slice(3))) _fi(id.slice(3)).value = digitado[id]
  for (const k of Object.keys(f.lidos)) _fichaPintarLido(k)
  const dosDois = delas.filter(m => meus.includes('fi-f-' + m.campo)).map(m => AGUA_CAMPO_ROTULO[m.campo])
  _fichaNota(`<div class="aq-estado-tit">Outra pessoa salvou esta coleta enquanto você editava</div>
    <ul>${delas.map(m => `<li>${esc(m.texto)}</li>`).join('') || '<li>Sem mudança nos valores.</li>'}</ul>
    <div class="aq-estado-txt">O que você digitou continua aqui. ${dosDois.length ? `Vocês dois mudaram ${esc(dosDois.join(', '))}: ficou o seu. ` : ''}Confira e salve de novo.</div>`)
  _fi('nota').scrollIntoView({ block: 'nearest' })
}

// ── Devolver, excluir e desfazer ──────────────────────────────
async function _fichaAcao(botao, motivo, funcao, args, ok) {
  const f = _ficha
  if (f.salvando) return
  f.salvando = true
  let soltar = () => {}
  try {
    const r = await reautenticar({ motivo })
    if (!r) return
    soltar = aguaTravarEnquantoSalva(botao)
    await aguaGravar(funcao, { p_id: f.id, ...args(r.justificativa) })
    f.salvando = false
    await ok(f)
  } catch (e) {
    if (e?.message?.includes('VERSAO_ANTIGA')) await _fichaJuntar(f)
    else { console.error('[ficha]', e); toast(aguaErroAoSalvar(e), 'error') }
  } finally { f.salvando = false; soltar() }
}
function aguaFichaDevolver() {
  return _fichaAcao(_fi('devolver'), 'devolver esta coleta à conferência. O que você escrever aparece para quem for conferir', 'agua_atualizar_coleta',
    j => ({ p_campos: { status: 'quarentena', quarentena_motivo: 'Devolvida à conferência: ' + j }, p_justificativa: j, p_versao: _ficha.c.atualizado_em ?? null }),
    f => { toast('A coleta voltou para a Conferência.', 'success'); return _fichaSalvou(f, true) })
}
async function aguaFichaExcluir() {
  const f = _ficha
  if (f.salvando || !await sigucConfirmar({ titulo: 'Excluir esta coleta?', perigo: true, ok: 'Excluir',
    texto: `${f.c.ponto_nome}, ${aguaCampoTexto('data_coleta', f.c.data_coleta)}.\n\nEla sai das listas, dos relatórios e do painel público. O registro fica guardado e a exclusão pode ser desfeita.` })) return
  return _fichaAcao(_fi('excluir'), 'excluir esta coleta', 'agua_excluir_coleta', j => ({ p_justificativa: j }), f => {
    f.editando = false
    f.excluida = true                    // a tela não troca a ficha enquanto dá para desfazer
    if (f.papel) f.papel.novo = false
    f.aoSalvar?.(f.id)
    _fi('situacao').textContent = 'Excluída'
    _fi('situacao').className = 'badge badge-erro'
    _fi('dados').innerHTML = `<div class="aq-estado">Coleta excluída. Se foi engano, desfaça agora.<div class="aq-mt8"><button type="button" class="btn btn-secondary" id="fi-desfazer" onclick="aguaFichaDesfazer()">Desfazer a exclusão</button></div></div>`
    _fi('pe').innerHTML = '<button type="button" class="btn btn-primary" onclick="aguaFichaFechar(true)">Fechar</button>'
  })
}
async function aguaFichaDesfazer() {
  const f = _ficha, soltar = btnEspera(_fi('desfazer'))
  try {
    await aguaGravar('agua_restaurar_coleta', { p_id: f.id, p_justificativa: 'Exclusão desfeita em seguida por quem excluiu.' })
    f.aoSalvar?.(f.id)
    toast('A coleta voltou.', 'success')
    if (f === _ficha) await aguaFichaAbrir(f.id, _fichaOpts(f))
  } catch (e) { toast(aguaErroAoSalvar(e), 'error') } finally { soltar() }
}

// ── Histórico ─────────────────────────────────────────────────
async function _fichaHistorico(detalhe) {
  const f = _ficha, caixa = detalhe.lastElementChild
  if (!detalhe.open || caixa.dataset.pronto) return
  caixa.innerHTML = skeletonBlocoHTML(4)
  const r = await aComPrazo(db.rpc('agua_coleta_historico', { p_id: f.id }), 20000)
  if (f !== _ficha) return
  if (!r || r.error) { caixa.innerHTML = '<p class="aq-estado alerta">O histórico não carregou. Feche e abra este quadro de novo.</p>'; return }
  caixa.dataset.pronto = 1
  caixa.innerHTML = aguaHistoricoHTML(r.data || [])
}
function aguaHistoricoHTML(lista) {
  if (!lista.length) return '<p class="aq-sem-dado">Nenhuma mudança registrada.</p>'
  return `<ol class="aq-hist">${lista.map(h => {
    const m = (h.mudancas || []).map(x => x.campo === 'excluido_em' ? (x.para ? 'Coleta excluída' : 'Exclusão desfeita')
      : `${AGUA_CAMPO_ROTULO[x.campo] || x.campo}: ${x.de == null && x.de_limite == null ? '' : 'de ' + aguaCampoTexto(x.campo, x.de, x.de_limite) + ' para '}${aguaCampoTexto(x.campo, x.para, x.para_limite)}`)
    const li = m.map(t => `<li>${esc(t)}</li>`)
    return `<li><strong>${esc(h.quem || 'Rotina do sistema')}</strong> <time>${new Date(h.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</time>
      ${h.justificativa ? `<q>${esc(h.justificativa)}</q>` : ''}
      ${h.operacao === 'INSERT' ? '<p>Registro criado.</p>' : `<ul>${li.slice(0, 6).join('')}</ul>${li.length > 6 ? `<details><summary>mais ${li.length - 6}</summary><ul>${li.slice(6).join('')}</ul></details>` : ''}`}</li>`
  }).join('')}</ol>`
}
