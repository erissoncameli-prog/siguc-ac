// ── SIGUC-AC · Mapa das UCs — Projetos de acompanhamento (WebGIS, etapa 3) ──
// Plano: docs/mapa-ucs/plano-webgis.md. Banco: migrations 373/373b/373c.
// Um projeto junta áreas, linhas, pontos e feições guardadas do "Neste ponto", uma vista
// do mapa (camadas e enquadramento), as pessoas que participam, quem segue, um diário
// (só inclusão) e o histórico de tudo o que mudou. Quem vê: quem criou, as pessoas escolhidas
// e — se marcado "setor" — a linha do setor de quem criou (a própria unidade, acima e abaixo).
// A regra mora no banco (projeto_pode); a tela só esconde o botão que o banco recusaria.
// Desenho e edição com Leaflet-Geoman Free 2.20.9 (MIT, js/vendor/), carregado no 1º uso.

const PJ_GEOMAN = '../js/vendor/leaflet-geoman-2.20.9'
const PJ_STATUS = { rascunho: 'Rascunho', em_analise: 'Em análise', concluido: 'Concluído', arquivado: 'Arquivado' }
const PJ_TIPO = { verificacao_campo: 'Verificação de campo', sobrevoo: 'Sobrevoo', analise_imagem: 'Análise de imagem', fiscalizacao: 'Fiscalização', outro: 'Outro' }
const PJ_VIS = { setor: 'O setor', pessoas: 'Só as pessoas escolhidas', privado: 'Só eu' }
const PJ_CORES = ['#2563EB', '#DC2626', '#16A34A', '#D97706', '#7C3AED', '#0891B2', '#DB2777', '#FACC15']
const PJ_ITEM_TIPO = { area: 'Área', linha: 'Linha', ponto: 'Ponto', feicao: 'Feição guardada' }

let _projetosLayer = null
const _pj = { mapa: null, lista: null, filtro: 'todos', busca: '', aberto: null, det: null, desenho: null, geoman: null, camadaOn: true }

const _pjEsc = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const _pjIc = n => (typeof bico === 'function' ? bico(n) : '')
const _pjNum = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _pjData = d => d ? new Date(d).toLocaleDateString('pt-BR') : ''
const _pjDataHora = d => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
// Mensagem do banco "projeto: texto" → só o texto
const _pjErro = e => String(e?.message || e || 'Erro').replace(/^projeto:\s*/, '')
const _pjToast = (m, t) => { if (typeof toast === 'function') toast(m, t) }
// títulos antigos nasceram com emoji (gerados a partir do alerta); a tela não mostra emoji
const _pjTitulo = t => String(t ?? '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/^\s*[—-]?\s*/, '').trim()

function _pjMedida(it) {
  if (it.medida_ha != null && Number(it.medida_ha) > 0) return `${_pjNum(it.medida_ha, Number(it.medida_ha) < 10 ? 2 : 1)} ha`
  if (it.medida_m != null && Number(it.medida_m) > 0) return Number(it.medida_m) >= 1000 ? `${_pjNum(it.medida_m / 1000, 2)} km` : `${_pjNum(it.medida_m, 0)} m`
  return ''
}

// ── Camada no mapa ───────────────────────────────────────────────────────
function pjMontar(mapa) {
  _pj.mapa = mapa
  _projetosLayer = L.layerGroup()
  if (_pj.camadaOn) _projetosLayer.addTo(mapa)
  // botões das janelas e do "Neste ponto" (o conteúdo é HTML montado em outro lugar)
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pj-abrir]')
    if (b) { e.preventDefault(); pjAbrir(b.dataset.pjAbrir) }
  })
}

// desenho ou edição em curso: o "Neste ponto" não abre (o clique é do desenho)
const pjDesenhando = () => !!_pj.desenho

async function pjCarregarMapa() {
  if (!_projetosLayer) return
  const { data, error } = await db.rpc('projetos_itens_mapa')
  if (error) { console.warn('[projetos]', error); return }
  _projetosLayer.clearLayers()
  const projetos = new Set()
  ;(data || []).forEach(r => {
    let g; try { g = JSON.parse(r.geojson) } catch (e) { return }
    projetos.add(r.projeto_id)
    const cor = r.cor || '#2563EB'
    const props = { Projeto: _pjTitulo(r.titulo), Item: r.nome, 'Situação': PJ_STATUS[r.status] || r.status, Medida: _pjMedida(r) || '', _projeto_id: r.projeto_id, _item_id: r.item_id }
    const lay = L.geoJSON({ type: 'Feature', geometry: g, properties: props }, {
      style: () => ({ color: cor, weight: 2.5, opacity: 0.95, fillColor: cor, fillOpacity: 0.16, dashArray: r.status === 'rascunho' ? '6 4' : null }),
      pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 7, color: '#fff', weight: 2, fillColor: cor, fillOpacity: 1 }),
    })
    lay.bindPopup(() => `<div class="camada-popup pj-pop">
      <div class="cp-layer">
        <div class="pj-pop-proj">Projeto</div>
        <div class="cp-layer-nome">${_pjEsc(_pjTitulo(r.titulo))}</div>
        <div class="cp-row"><strong>${_pjEsc(PJ_ITEM_TIPO[r.tipo_item] || 'Item')}</strong><span>${_pjEsc(r.nome)}</span></div>
        ${_pjMedida(r) ? `<div class="cp-row"><strong>Medida</strong><span>${_pjEsc(_pjMedida(r))}</span></div>` : ''}
        <div class="cp-row"><strong>Situação</strong><span>${_pjEsc(PJ_STATUS[r.status] || r.status)}</span></div>
        <button type="button" class="btn btn-primary btn-sm pj-pop-btn" data-pj-abrir="${_pjEsc(r.projeto_id)}">${_pjIc('chevron-right')}Abrir projeto</button>
      </div></div>`)
    lay.addTo(_projetosLayer)
  })
  const badge = document.getElementById('projetos-count-badge')
  if (badge) { badge.textContent = projetos.size; badge.style.display = projetos.size ? '' : 'none' }
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}

function pjCamadaLigar(on) {
  _pj.camadaOn = !!on
  if (!_projetosLayer || !_pj.mapa) return
  if (on && !_pj.mapa.hasLayer(_projetosLayer)) _projetosLayer.addTo(_pj.mapa)
  if (!on && _pj.mapa.hasLayer(_projetosLayer)) _pj.mapa.removeLayer(_projetosLayer)
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}
const pjCamadaLigada = () => !!(_projetosLayer && _pj.mapa && _pj.mapa.hasLayer(_projetosLayer) && _projetosLayer.getLayers().length)

// ── Painel (tema "Projetos" da gaveta) ───────────────────────────────────
function pjPainelHTML() { return '<div id="pj-raiz" class="pj" aria-live="polite"></div>' }

function pjMontarPainel(raiz) {
  raiz = raiz || document.getElementById('pj-raiz'); if (!raiz) return
  if (!raiz._pjLigado) { raiz.addEventListener('click', _pjAcao); raiz.addEventListener('input', _pjEntrada); raiz._pjLigado = true }
  if (_pj.aberto && _pj.det) { _pjRenderDetalhe(raiz); return }
  _pjRenderLista(raiz)
  if (!_pj.lista) pjRecarregarLista()
}

async function pjRecarregarLista() {
  const { data, error } = await db.rpc('projetos_listar')
  if (error) { _pjToast('Não foi possível carregar os projetos: ' + _pjErro(error), 'error'); _pj.lista = []; }
  else _pj.lista = data || []
  const raiz = document.getElementById('pj-raiz')
  if (raiz && !_pj.aberto) _pjRenderLista(raiz)
}

const _pjNorm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function _pjListaFiltrada() {
  // cada palavra procurada precisa aparecer (em qualquer ordem) no título, UC, dono ou setor
  const palavras = _pjNorm(_pj.busca).split(/\s+/).filter(Boolean)
  return (_pj.lista || []).filter(p => {
    if (_pj.filtro !== 'todos' && p.relacao !== _pj.filtro) return false
    const alvo = _pjNorm(`${p.titulo} ${p.uc_nome || ''} ${p.dono_nome || ''} ${p.unidade_sigla || ''}`)
    return palavras.every(w => alvo.includes(w))
  })
}

function _pjRenderLista(raiz) {
  const lista = _pj.lista
  const conta = k => (lista || []).filter(p => k === 'todos' || p.relacao === k).length
  const chip = (k, r) => `<button type="button" class="mesa-chip${_pj.filtro === k ? ' on' : ''}" aria-pressed="${_pj.filtro === k}" data-pj="filtro" data-v="${k}">${r}<span class="pj-chip-n">${lista ? conta(k) : ''}</span></button>`
  const vis = _pjListaFiltrada()
  raiz.innerHTML = `
    <p class="pj-intro">Áreas, pontos e anotações que a equipe acompanha. Cada projeto guarda também a vista do mapa.</p>
    <div class="pj-barra">
      <button type="button" class="btn btn-primary btn-sm" data-pj="novo">${_pjIc('plus')}Novo projeto</button>
      <button type="button" class="btn btn-secondary btn-sm" data-pj="recarregar" title="Atualizar a lista" aria-label="Atualizar a lista">${_pjIc('refresh-cw')}</button>
    </div>
    <div class="pj-chips" role="group" aria-label="Filtrar projetos">
      ${chip('todos', 'Todos')}${chip('meu', 'Meus')}${chip('comigo', 'Comigo')}${chip('setor', 'Do setor')}
    </div>
    <input type="search" class="form-control pj-busca" data-pj-in="busca" placeholder="Procurar projeto…" aria-label="Procurar projeto" value="${_pjEsc(_pj.busca)}">
    <div class="pj-lista">${!lista ? (typeof skeletonBlocoHTML === 'function' ? skeletonBlocoHTML(3) : '<p class="pj-vazio">Carregando…</p>')
      : !vis.length ? `<p class="pj-vazio">${lista.length ? 'Nenhum projeto neste filtro.' : 'Nenhum projeto ainda. Crie o primeiro e desenhe a área que quer acompanhar.'}</p>`
      : vis.map(p => `<button type="button" class="pj-cartao" data-pj="abrir" data-id="${_pjEsc(p.id)}">
          <span class="pj-cartao-tit">${_pjEsc(_pjTitulo(p.titulo))}</span>
          <span class="pj-cartao-sub">${_pjEsc([p.unidade_sigla, p.relacao === 'meu' ? 'Seu' : p.dono_nome].filter(Boolean).join(' · '))}</span>
          <span class="pj-cartao-pe">
            <span class="pj-selo pj-st-${_pjEsc(p.status)}">${_pjEsc(PJ_STATUS[p.status] || p.status)}</span>
            <span>${p.n_itens} ${p.n_itens === 1 ? 'item' : 'itens'}</span>
            ${p.n_diario ? `<span>${p.n_diario} ${p.n_diario === 1 ? 'anotação' : 'anotações'}</span>` : ''}
            ${p.segue ? `<span class="pj-segue">${_pjIc('bell')}Seguindo</span>` : ''}
            ${p.visibilidade === 'privado' ? `<span>${_pjIc('eye-off')}Só você</span>` : ''}
          </span></button>`).join('')}
    </div>`
}

// ── Abrir um projeto ─────────────────────────────────────────────────────
async function pjAbrir(id) {
  _pj.aberto = id; _pj.det = null
  if (typeof _layerBarAtiva !== 'undefined' && _layerBarAtiva === 'projetos') { const r = document.getElementById('pj-raiz'); if (r) r.innerHTML = typeof skeletonBlocoHTML === 'function' ? skeletonBlocoHTML(4) : '' }
  else if (typeof wgAbrirTema === 'function') wgAbrirTema('projetos')
  else if (typeof toggleLayerBar === 'function') toggleLayerBar('projetos')
  if (typeof wgAbrir === 'function' && typeof _layerBarAtiva !== 'undefined' && _layerBarAtiva === 'projetos') wgAbrir('catalogo')
  await pjRecarregarDetalhe()
}

async function pjRecarregarDetalhe() {
  const id = _pj.aberto; if (!id) return
  const { data, error } = await db.rpc('projeto_detalhe', { p_projeto: id })
  if (id !== _pj.aberto) return
  if (error) { _pjToast(_pjErro(error), 'error'); _pj.aberto = null; _pj.det = null; pjMontarPainel(); return }
  _pj.det = data
  const raiz = document.getElementById('pj-raiz'); if (raiz) _pjRenderDetalhe(raiz)
}

function pjFecharDetalhe() {
  _pj.aberto = null; _pj.det = null
  const raiz = document.getElementById('pj-raiz'); if (raiz) { _pjRenderLista(raiz); pjRecarregarLista() }
}

function _pjVisTexto(p) {
  if (p.visibilidade === 'privado') return 'Só você vê (e a gestão do sistema).'
  if (p.visibilidade === 'pessoas') return 'Vê quem criou e as pessoas escolhidas.'
  return p.unidade_sigla ? `Vê o setor ${p.unidade_sigla} (a própria unidade, a chefia acima e as unidades abaixo) e as pessoas escolhidas.`
    : 'Quem criou não tem setor cadastrado: vê quem tem acesso ao Mapa das UCs.'
}

function _pjRenderDetalhe(raiz) {
  const d = _pj.det, p = d.projeto, ed = !!d.permissoes?.editar, ger = !!d.permissoes?.gerir
  const itens = d.itens || []
  raiz.innerHTML = `
    <button type="button" class="pj-voltar" data-pj="voltar">${_pjIc('chevron-left')}Projetos</button>
    <div class="pj-cab">
      <h3 class="pj-titulo">${_pjEsc(_pjTitulo(p.titulo))}</h3>
      <div class="pj-meta">
        <span class="pj-selo pj-st-${_pjEsc(p.status)}">${_pjEsc(PJ_STATUS[p.status] || p.status)}</span>
        <span>${_pjEsc(PJ_TIPO[p.tipo] || p.tipo)}</span>${p.uc_nome ? `<span>${_pjEsc(p.uc_nome)}</span>` : ''}
      </div>
      <p class="pj-vis">${_pjIc(p.visibilidade === 'privado' ? 'eye-off' : 'users')}${_pjEsc(_pjVisTexto(p))}</p>
      <p class="pj-dono">Criado por ${_pjEsc(p.dono_nome || '—')} em ${_pjData(p.criado_em)}</p>
      ${p.observacoes ? `<p class="pj-obs">${_pjEsc(p.observacoes)}</p>` : ''}
    </div>
    <div class="pj-acoes">
      <button type="button" class="btn btn-secondary btn-sm" data-pj="enquadrar"${itens.length ? '' : ' disabled'}>${_pjIc('scan')}Enquadrar</button>
      <button type="button" class="btn btn-secondary btn-sm" data-pj="vista-abrir"${p.vista ? '' : ' disabled'} title="${p.vista ? 'Vista guardada em ' + _pjEsc(_pjDataHora(p.vista_em)) + (p.vista_por_nome ? ' por ' + _pjEsc(p.vista_por_nome) : '') : 'Ainda sem vista guardada'}">${_pjIc('layers')}Abrir a vista</button>
      ${ed ? `<button type="button" class="btn btn-secondary btn-sm" data-pj="vista-guardar" title="Guarda o enquadramento, o fundo e as camadas ligadas agora">${_pjIc('bookmark')}Guardar a vista</button>` : ''}
      <button type="button" class="btn btn-secondary btn-sm" data-pj="seguir" aria-pressed="${!!d.segue}">${_pjIc('bell')}${d.segue ? 'Seguindo' : 'Seguir'}</button>
      ${ger ? `<button type="button" class="btn btn-secondary btn-sm" data-pj="editar">${_pjIc('edit')}Dados</button>` : ''}
    </div>

    <section class="pj-sec" aria-labelledby="pj-sec-itens">
      <h4 class="pj-sec-t" id="pj-sec-itens">No mapa <span>${itens.length}</span></h4>
      ${ed ? `<div class="pj-desenhar" role="group" aria-label="Desenhar no projeto">
        <button type="button" class="btn btn-sm btn-secondary" data-pj="desenhar" data-v="area">${_pjIc('polygon')}Área</button>
        <button type="button" class="btn btn-sm btn-secondary" data-pj="desenhar" data-v="linha">${_pjIc('ruler')}Linha</button>
        <button type="button" class="btn btn-sm btn-secondary" data-pj="desenhar" data-v="ponto">${_pjIc('pin')}Ponto</button>
      </div>` : ''}
      ${itens.length ? `<ul class="pj-itens">${itens.map(it => `<li class="pj-item" data-item="${_pjEsc(it.id)}">
          <span class="pj-cor" style="background:${_pjEsc(it.cor)}" aria-hidden="true"></span>
          <span class="pj-item-txt"><span class="pj-item-nome">${_pjEsc(it.nome)}</span>
            <span class="pj-item-sub">${_pjEsc([PJ_ITEM_TIPO[it.tipo], _pjMedida(it), it.origem?.camada ? 'de ' + it.origem.camada : ''].filter(Boolean).join(' · '))}</span></span>
          <span class="pj-item-acoes">
            <button type="button" class="pj-ib" data-pj="item-enquadrar" title="Enquadrar" aria-label="Enquadrar ${_pjEsc(it.nome)}">${_pjIc('scan')}</button>
            ${ed ? `<button type="button" class="pj-ib" data-pj="item-editar" title="Nome, cor e descrição" aria-label="Editar dados de ${_pjEsc(it.nome)}">${_pjIc('edit')}</button>
            ${it.tipo !== 'feicao' ? `<button type="button" class="pj-ib" data-pj="item-desenho" title="Mudar o desenho" aria-label="Mudar o desenho de ${_pjEsc(it.nome)}">${_pjIc('polygon')}</button>` : ''}
            <button type="button" class="pj-ib pj-ib-perigo" data-pj="item-remover" title="Tirar do projeto" aria-label="Tirar ${_pjEsc(it.nome)} do projeto">${_pjIc('trash')}</button>` : ''}
          </span></li>`).join('')}</ul>`
        : `<p class="pj-vazio">${ed ? 'Desenhe uma área, linha ou ponto, ou guarde uma feição pelo "Neste ponto" (clique numa área do mapa).' : 'O projeto ainda não tem nada no mapa.'}</p>`}
    </section>

    <section class="pj-sec" aria-labelledby="pj-sec-pessoas">
      <h4 class="pj-sec-t" id="pj-sec-pessoas">Pessoas <span>${(d.pessoas || []).length}</span>
        ${ger ? `<button type="button" class="pj-link" data-pj="pessoas">Escolher</button>` : ''}</h4>
      ${(d.pessoas || []).length ? `<ul class="pj-pessoas">${d.pessoas.map(x => `<li><span>${_pjEsc(x.nome)}</span><span class="pj-papel">${x.papel === 'editor' ? 'Edita' : 'Lê'}</span></li>`).join('')}</ul>`
        : '<p class="pj-vazio">Ninguém escolhido além de quem criou.</p>'}
      <p class="pj-nota">${d.n_seguidores ? `${d.n_seguidores} ${d.n_seguidores === 1 ? 'pessoa segue' : 'pessoas seguem'} o projeto.` : 'Ninguém segue o projeto ainda.'}</p>
    </section>

    <section class="pj-sec" aria-labelledby="pj-sec-diario">
      <h4 class="pj-sec-t" id="pj-sec-diario">Diário <span>${(d.diario || []).length}</span></h4>
      <div class="pj-anotar">
        <label class="pj-oculto" for="pj-diario-txt">Nova anotação</label>
        <textarea id="pj-diario-txt" class="form-control" rows="2" maxlength="4000" placeholder="O que foi visto, decidido ou combinado…"></textarea>
        <div class="pj-anotar-pe">
          ${itens.length ? `<select id="pj-diario-item" class="form-control" aria-label="Sobre qual item"><option value="">Sobre o projeto</option>${itens.map(it => `<option value="${_pjEsc(it.id)}">${_pjEsc(it.nome)}</option>`).join('')}</select>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-pj="anotar">Anotar</button>
        </div>
        <p class="pj-nota">Anotações não se apagam nem se alteram: ficam como registro do acompanhamento.</p>
      </div>
      <ul class="pj-diario">${(d.diario || []).map(x => {
        const it = x.item_id && itens.find(i => i.id === x.item_id)
        return `<li><div class="pj-diario-cab"><b>${_pjEsc(x.autor_nome || '—')}</b><span>${_pjDataHora(x.criado_em)}</span></div>
          ${it ? `<div class="pj-diario-item">${_pjEsc(it.nome)}</div>` : ''}<p>${_pjEsc(x.texto)}</p></li>`
      }).join('')}</ul>
    </section>

    <details class="pj-sec pj-hist">
      <summary class="pj-sec-t">Histórico <span>${(d.eventos || []).length}</span></summary>
      <ul class="pj-eventos">${(d.eventos || []).map(x => `<li><span>${_pjDataHora(x.criado_em)}</span> <b>${_pjEsc(x.usuario_nome || '—')}</b> — ${_pjEsc(x.resumo)}</li>`).join('')}</ul>
    </details>`
}

function _pjEntrada(e) {
  const el = e.target.closest('[data-pj-in]'); if (!el) return
  if (el.dataset.pjIn === 'busca') {
    _pj.busca = el.value
    const raiz = document.getElementById('pj-raiz'); if (!raiz) return
    const pos = el.selectionStart
    _pjRenderLista(raiz)
    const novo = raiz.querySelector('[data-pj-in="busca"]'); if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos) } catch (x) { } }
  }
}

function _pjAcao(e) {
  const b = e.target.closest('[data-pj]'); if (!b || b.disabled) return
  const a = b.dataset.pj, d = _pj.det
  const item = () => d && (d.itens || []).find(i => i.id === b.closest('[data-item]')?.dataset.item)
  if (a === 'filtro') { _pj.filtro = b.dataset.v; _pjRenderLista(document.getElementById('pj-raiz')) }
  else if (a === 'recarregar') { _pj.lista = null; _pjRenderLista(document.getElementById('pj-raiz')); pjRecarregarLista(); pjCarregarMapa() }
  else if (a === 'novo') pjNovo()
  else if (a === 'abrir') pjAbrir(b.dataset.id)
  else if (a === 'voltar') pjFecharDetalhe()
  else if (a === 'editar') pjForm(d.projeto)
  else if (a === 'enquadrar') pjEnquadrar(d.itens || [])
  else if (a === 'item-enquadrar') { const it = item(); if (it) pjEnquadrar([it]) }
  else if (a === 'item-editar') { const it = item(); if (it) pjItemForm(it) }
  else if (a === 'item-desenho') { const it = item(); if (it) pjEditarDesenho(it) }
  else if (a === 'item-remover') { const it = item(); if (it) pjItemRemover(it) }
  else if (a === 'desenhar') pjDesenhar(b.dataset.v)
  else if (a === 'vista-guardar') pjVistaGuardar()
  else if (a === 'vista-abrir') pjVistaAbrir()
  else if (a === 'seguir') pjSeguir(!d.segue)
  else if (a === 'pessoas') pjPessoas()
  else if (a === 'anotar') pjAnotar(b)
}

// ── Enquadrar, vista, seguir, anotar ─────────────────────────────────────
function _pjFolga() {
  const w = document.getElementById('wg')
  const esq = w && w.classList.contains('wg-aberta') && !window.matchMedia('(max-width: 768px)').matches ? 470 : 60
  const dir = w && w.classList.contains('wg-det-aberto') ? 380 : 60
  return { paddingTopLeft: [esq, 90], paddingBottomRight: [dir, 70], maxZoom: 17 }
}
function pjEnquadrar(itens) {
  let b = null
  itens.forEach(it => { try { const lb = L.geoJSON(it.geometria).getBounds(); if (lb.isValid()) b = b ? b.extend(lb) : lb } catch (e) { } })
  if (b && _pj.mapa) _pj.mapa.fitBounds(b, _pjFolga())
}

async function pjVistaGuardar() {
  if (typeof wvAtual !== 'function') return
  const v = wvAtual()
  const { error } = await db.rpc('projeto_vista_salvar', { p_projeto: _pj.aberto, p_vista: v })
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  _pjToast('Vista guardada no projeto: enquadramento, fundo e camadas ligadas.', 'success')
  pjRecarregarDetalhe()
}
async function pjVistaAbrir() {
  const v = _pj.det?.projeto?.vista; if (!v || typeof wvAplicar !== 'function') return
  await wvAplicar(v)
  pjCamadaLigar(true)
}

async function pjSeguir(seguir) {
  const { error } = await db.rpc('projeto_seguir', { p_projeto: _pj.aberto, p_segue: seguir })
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  _pjToast(seguir ? 'Você passa a seguir este projeto.' : 'Você deixou de seguir este projeto.', 'info')
  _pj.lista = null
  pjRecarregarDetalhe()
}

async function pjAnotar(btn) {
  const txt = document.getElementById('pj-diario-txt'), sel = document.getElementById('pj-diario-item')
  const texto = (txt?.value || '').trim()
  if (texto.length < 3) { _pjToast('Escreva a anotação (pelo menos 3 letras).', 'warning'); txt?.focus(); return }
  const volta = typeof btnEspera === 'function' ? btnEspera(btn) : () => { }
  const { error } = await db.rpc('projeto_diario_anotar', { p_projeto: _pj.aberto, p_item: sel?.value || null, p_texto: texto })
  volta()
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  _pj.lista = null
  await pjRecarregarDetalhe()
}

// ── Janelas (formulários) ────────────────────────────────────────────────
// .modal-overlay + .mesa-ov: tokens do tema e pilha da mesa (Esc, Tab, foco). pj-ov sobe o z-index
// para a faixa dos painéis do mapa (acima do mapa em tela cheia).
function _pjJanela(titulo, corpo, { ok = 'Salvar', largura = 480 } = {}) {
  return new Promise(res => {
    const ov = document.createElement('div')
    ov.className = 'modal-overlay mesa-ov pj-ov aberto'
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="pj-jan-t" style="max-width:${largura}px">
      <div class="modal-header"><span class="modal-title" id="pj-jan-t">${_pjEsc(titulo)}</span>
        <button type="button" class="modal-close" data-fechar aria-label="Fechar">${_pjIc('x')}</button></div>
      <div class="modal-body pj-form">${corpo}</div>
      <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button>
        <button type="button" class="btn btn-primary" data-pj-ok>${_pjEsc(ok)}</button></div></div>`
    const fechar = v => { ov.remove(); res(v) }
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('[data-fechar]')) { fechar(null); return }
      if (e.target.closest('[data-pj-ok]')) { const r = ov._validar ? ov._validar(ov) : ov; if (r) fechar(r) }
    })
    document.body.appendChild(ov)
    setTimeout(() => ov.querySelector('input,textarea,select')?.focus(), 30)
    _pjJanela.ultima = ov
  })
}

function _pjCoresHTML(atual) {
  return `<div class="pj-cores" role="radiogroup" aria-label="Cor">${PJ_CORES.map(c => `<label class="pj-cor-op"><input type="radio" name="pj-cor" value="${c}"${c.toLowerCase() === String(atual || PJ_CORES[0]).toLowerCase() ? ' checked' : ''}><span style="background:${c}" title="${c}"></span></label>`).join('')}</div>`
}

function pjNovo(opts = {}) {
  const a = opts.alerta
  const titulo = a ? `Verificação de ${a.tipo || 'alerta'} — ${a.uc_nome || 'área sem UC'}${a.data_referencia ? ' — ' + a.data_referencia : ''}` : ''
  return pjForm(null, { titulo, uc_nome: a?.uc_nome || '', uc_id: a?.uc_id || '', alerta: a })
}

async function pjForm(p, pre = {}) {
  const v = p || { titulo: pre.titulo || '', tipo: 'verificacao_campo', status: 'rascunho', visibilidade: 'setor', uc_nome: pre.uc_nome || '', observacoes: '' }
  const a = pre.alerta
  const corpo = `
    ${a ? `<p class="pj-nota pj-alerta">Ligado ao alerta ${_pjEsc(a.tipo || '')}${a.severidade ? ' (' + _pjEsc(a.severidade) + ')' : ''} · ${_pjEsc(a.fonte || '')}${a._lat ? ' — o local do alerta entra como ponto do projeto.' : ''}</p>` : ''}
    <div class="form-group"><label class="form-label" for="pj-f-titulo">Título</label>
      <input id="pj-f-titulo" class="form-control" maxlength="200" value="${_pjEsc(_pjTitulo(v.titulo))}" placeholder="Ex.: Verificação do desmatamento na FE do Antimary"></div>
    <div class="pj-2col">
      <div class="form-group"><label class="form-label" for="pj-f-tipo">Tipo</label>
        <select id="pj-f-tipo" class="form-control">${Object.entries(PJ_TIPO).map(([k, r]) => `<option value="${k}"${k === v.tipo ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label" for="pj-f-status">Situação</label>
        <select id="pj-f-status" class="form-control">${Object.entries(PJ_STATUS).filter(([k]) => p || k !== 'arquivado').map(([k, r]) => `<option value="${k}"${k === v.status ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
    </div>
    <div class="form-group"><label class="form-label" for="pj-f-uc">Unidade de conservação (opcional)</label>
      <input id="pj-f-uc" class="form-control" maxlength="200" value="${_pjEsc(v.uc_nome || '')}"></div>
    <fieldset class="form-group pj-vis-op"><legend class="form-label">Quem vê</legend>
      ${Object.entries(PJ_VIS).map(([k, r]) => `<label><input type="radio" name="pj-f-vis" value="${k}"${k === v.visibilidade ? ' checked' : ''}> ${r}</label>`).join('')}
      <p class="pj-nota">"O setor" é a sua unidade, a chefia acima dela e as unidades abaixo. A gestão do sistema vê todos, menos os marcados "Só eu".</p></fieldset>
    <div class="form-group"><label class="form-label" for="pj-f-obs">Observações</label>
      <textarea id="pj-f-obs" class="form-control" rows="3" maxlength="4000">${_pjEsc(v.observacoes || '')}</textarea></div>`
  const pr = _pjJanela(p ? 'Dados do projeto' : 'Novo projeto', corpo, { ok: p ? 'Salvar' : 'Criar projeto' })
  const ov = _pjJanela.ultima
  ov._validar = o => {
    const t = o.querySelector('#pj-f-titulo').value.trim()
    if (t.length < 3) { _pjToast('Dê um título ao projeto (pelo menos 3 letras).', 'warning'); o.querySelector('#pj-f-titulo').focus(); return null }
    return o
  }
  const o = await pr; if (!o) return
  const dados = {
    titulo: o.querySelector('#pj-f-titulo').value.trim(), tipo: o.querySelector('#pj-f-tipo').value,
    status: o.querySelector('#pj-f-status').value, uc_nome: o.querySelector('#pj-f-uc').value.trim(),
    uc_id: p ? (p.uc_id || '') : (pre.uc_id || ''), alerta_id: a?.id || '',
    visibilidade: o.querySelector('input[name="pj-f-vis"]:checked')?.value || 'setor',
    observacoes: o.querySelector('#pj-f-obs').value.trim(),
  }
  const { data: id, error } = await db.rpc('projeto_salvar', { p_projeto: p ? p.id : null, p_dados: dados })
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  if (!p && a && isFinite(a._lat) && isFinite(a._lng)) {
    const r = await db.rpc('projeto_item_salvar', { p_projeto: id, p_item: { tipo: 'ponto', nome: 'Local do alerta', cor: '#DC2626', geometria: { type: 'Point', coordinates: [Number(a._lng), Number(a._lat)] }, origem: { camada: 'Alertas ambientais', alerta_id: a.id || null } } })
    if (r.error) _pjToast('Projeto criado, mas o ponto do alerta não entrou: ' + _pjErro(r.error), 'warning')
  }
  _pjToast(p ? 'Projeto atualizado.' : 'Projeto criado. Agora desenhe o que quer acompanhar.', 'success')
  _pj.lista = null
  await pjAbrir(id)
  pjCarregarMapa()
}

async function pjItemForm(it) {
  const corpo = `<div class="form-group"><label class="form-label" for="pj-i-nome">Nome</label>
      <input id="pj-i-nome" class="form-control" maxlength="160" value="${_pjEsc(it.nome || '')}"></div>
    <div class="form-group"><span class="form-label">Cor</span>${_pjCoresHTML(it.cor)}</div>
    <div class="form-group"><label class="form-label" for="pj-i-desc">Descrição (opcional)</label>
      <textarea id="pj-i-desc" class="form-control" rows="3" maxlength="2000">${_pjEsc(it.descricao || '')}</textarea></div>
    ${_pjMedida(it) ? `<p class="pj-nota">Medida do desenho: ${_pjEsc(_pjMedida(it))} (não registral).</p>` : ''}`
  const pr = _pjJanela(it.id ? 'Dados do item' : 'Guardar no projeto', corpo)
  _pjJanela.ultima._validar = o => {
    if (!o.querySelector('#pj-i-nome').value.trim()) { _pjToast('Dê um nome ao item.', 'warning'); o.querySelector('#pj-i-nome').focus(); return null }
    return o
  }
  const o = await pr; if (!o) return null
  return pjItemSalvar({ ...it, nome: o.querySelector('#pj-i-nome').value.trim(), cor: o.querySelector('input[name="pj-cor"]:checked')?.value || it.cor, descricao: o.querySelector('#pj-i-desc').value.trim() }, it._projeto)
}

async function pjItemSalvar(it, projeto = _pj.aberto) {
  const p_item = { id: it.id || null, tipo: it.tipo, nome: it.nome, cor: it.cor, descricao: it.descricao || '', geometria: it.geometria, origem: it.origem || null }
  const { data, error } = await db.rpc('projeto_item_salvar', { p_projeto: projeto, p_item })
  if (error) { _pjToast(_pjErro(error), 'error'); return null }
  _pj.lista = null
  if (projeto === _pj.aberto) await pjRecarregarDetalhe()
  pjCarregarMapa()
  return data
}

async function pjItemRemover(it) {
  const ok = typeof sigucConfirmar === 'function'
    ? await sigucConfirmar({ titulo: 'Tirar do projeto?', texto: `"${it.nome}" sai do mapa do projeto. O registro continua no histórico.`, ok: 'Tirar', perigo: true })
    : window.confirm('Tirar do projeto?')
  if (!ok) return
  const { error } = await db.rpc('projeto_item_remover', { p_item: it.id, p_motivo: null })
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  _pj.lista = null
  await pjRecarregarDetalhe(); pjCarregarMapa()
}

// ── Desenho com Geoman ───────────────────────────────────────────────────
const PJ_ESTILO = { color: '#FACC15', weight: 3, fillColor: '#FACC15', fillOpacity: 0.15 }

function pjGeoman() {
  const m = _pj.mapa
  if (m && m.pm) return Promise.resolve()
  if (_pj.geoman) return _pj.geoman
  _pj.geoman = new Promise((ok, falha) => {
    if (!document.querySelector(`link[href="${PJ_GEOMAN}.css"]`)) { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = PJ_GEOMAN + '.css'; document.head.appendChild(css) }
    const liga = () => {
      try {
        // o mapa nasceu antes da biblioteca: liga o Geoman nele e nas camadas que já existem (para o encaixe)
        if (!m.pm) { if (L.PM.reInitLayer) L.PM.reInitLayer(m); if (!m.pm && L.PM.Map) m.pm = new L.PM.Map(m) }
        m.eachLayer(l => { try { if (!l.pm && L.PM.reInitLayer) L.PM.reInitLayer(l) } catch (e) { } })
        try { m.pm.setLang('pt_br') } catch (e) { }
        m.pm.setGlobalOptions({ snappable: true, snapDistance: 15, allowSelfIntersection: false, templineStyle: { color: '#FACC15' }, hintlineStyle: { color: '#FACC15', dashArray: '5 5' }, pathOptions: PJ_ESTILO })
        ok()
      } catch (e) { falha(e) }
    }
    if (window.L && L.PM) { liga(); return }
    const sc = document.createElement('script'); sc.src = PJ_GEOMAN + '.min.js'
    sc.onload = liga
    sc.onerror = () => { _pj.geoman = null; falha(new Error('Geoman')) }
    document.head.appendChild(sc)
  })
  return _pj.geoman
}

function _pjBarra(texto, { concluir, cancelar }) {
  _pjBarraFechar()
  const b = document.createElement('div')
  b.className = 'pj-barra-desenho'; b.id = 'pj-barra-desenho'; b.setAttribute('role', 'status')
  b.innerHTML = `<span>${texto}</span>${concluir ? '<button type="button" class="btn btn-primary btn-sm" data-pjd="ok">Concluir</button>' : ''}<button type="button" class="btn btn-secondary btn-sm" data-pjd="cancelar">Cancelar</button>`
  b.addEventListener('click', e => { e.stopPropagation(); const x = e.target.closest('[data-pjd]'); if (!x) return; if (x.dataset.pjd === 'ok') concluir(); else cancelar() })
  ;['mousedown', 'dblclick', 'touchstart'].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()))
  ;(document.getElementById('wg') || document.body).appendChild(b)
  // Esc em captura: cancela o desenho antes que feche janela ou saia da tela cheia
  const tecla = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); cancelar() } }
  window.addEventListener('keydown', tecla, true)
  b._sair = () => window.removeEventListener('keydown', tecla, true)
  return b
}
function _pjBarraFechar() { const b = document.getElementById('pj-barra-desenho'); if (b) { b._sair && b._sair(); b.remove() } }

function _pjPrepararDesenho() {
  if (typeof medDesativar === 'function') medDesativar()
  if (typeof wdDetalhesFechar === 'function') wdDetalhesFechar()
  if (_pj.desenho) _pj.desenho()
  if (typeof wgFechar === 'function' && window.matchMedia('(max-width: 768px)').matches) wgFechar()
}

async function pjDesenhar(tipo) {
  if (!_pj.aberto) return
  try { await pjGeoman() } catch (e) { _pjToast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  _pjPrepararDesenho()
  const m = _pj.mapa, forma = tipo === 'area' ? 'Polygon' : tipo === 'linha' ? 'Line' : 'Marker'
  const projeto = _pj.aberto
  const lay = await new Promise(res => {
    const fim = l => { m.off('pm:create', criou); try { m.pm.disableDraw() } catch (e) { } _pjBarraFechar(); _pj.desenho = null; res(l) }
    const criou = e => fim(e.layer)
    m.on('pm:create', criou)
    m.pm.enableDraw(forma, { snappable: true, snapDistance: 15, finishOn: forma === 'Line' ? 'dblclick' : null, continueDrawing: false })
    _pjBarra(tipo === 'area' ? 'Clique no mapa para marcar os cantos da área; clique no primeiro para fechar. Encaixa nos desenhos vizinhos.'
      : tipo === 'linha' ? 'Clique no mapa para marcar os pontos da linha; duplo clique termina.'
        : 'Clique no mapa onde fica o ponto.', { cancelar: () => fim(null) })
    _pj.desenho = () => fim(null)
  })
  if (!lay) return
  const geometria = lay.toGeoJSON().geometry
  m.removeLayer(lay)
  const n = (_pj.det?.itens || []).filter(i => i.tipo === tipo).length + 1
  await pjItemForm({ tipo, nome: `${PJ_ITEM_TIPO[tipo]} ${n}`, cor: PJ_CORES[(_pj.det?.itens || []).length % PJ_CORES.length], geometria, _projeto: projeto })
}

async function pjEditarDesenho(it) {
  try { await pjGeoman() } catch (e) { _pjToast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  _pjPrepararDesenho()
  const m = _pj.mapa
  const lay = L.geoJSON(it.geometria, { style: () => PJ_ESTILO, pointToLayer: (f, ll) => L.marker(ll) }).getLayers()[0]
  if (!lay) return
  lay.addTo(m)
  try { L.PM.reInitLayer && L.PM.reInitLayer(lay) } catch (e) { }
  pjEnquadrar([it])
  if (_pj.mapa.hasLayer(_projetosLayer)) _projetosLayer.eachLayer(g => g.eachLayer && g.eachLayer(x => { if (x.feature?.properties?._item_id === it.id) x.setStyle && x.setStyle({ opacity: 0.25, fillOpacity: 0.05 }) }))
  if (lay.pm) lay.pm.enable({ snappable: true, snapDistance: 15, allowSelfIntersection: false, draggable: it.tipo === 'ponto' })
  await new Promise(res => {
    const sair = () => { try { lay.pm && lay.pm.disable() } catch (e) { } m.removeLayer(lay); _pjBarraFechar(); _pj.desenho = null; res() }
    _pjBarra(it.tipo === 'ponto' ? `Arraste o ponto <b>${_pjEsc(it.nome)}</b> para o novo lugar.`
      : `Mudando <b>${_pjEsc(it.nome)}</b>: arraste os cantos; clique no meio de um lado para criar um canto; botão direito num canto apaga.`, {
      concluir: async () => {
        const geometria = lay.toGeoJSON().geometry
        sair()
        await pjItemSalvar({ ...it, geometria })
      },
      cancelar: () => { sair(); pjCarregarMapa() },
    })
    _pj.desenho = () => { sair(); pjCarregarMapa() }
  })
}


// ── Pessoas ──────────────────────────────────────────────────────────────
async function pjPessoas() {
  const d = _pj.det; if (!d) return
  let escolhidas = (d.pessoas || []).map(x => ({ usuario_id: x.usuario_id, nome: x.nome, papel: x.papel }))
  const corpo = `<p class="pj-nota">Quem você escolher vê o projeto mesmo fora do setor. "Edita" pode desenhar, guardar feições e a vista; só quem criou (e a gestão) muda os dados e as pessoas.</p>
    <div class="form-group"><label class="form-label" for="pj-p-busca">Procurar pessoa</label>
      <input id="pj-p-busca" class="form-control" type="search" autocomplete="off" placeholder="Digite o nome…">
      <ul class="pj-p-res" id="pj-p-res" role="listbox" aria-label="Pessoas encontradas"></ul></div>
    <ul class="pj-p-lista" id="pj-p-lista"></ul>`
  const pr = _pjJanela('Pessoas do projeto', corpo, { largura: 520 })
  const ov = _pjJanela.ultima
  const lista = ov.querySelector('#pj-p-lista'), res = ov.querySelector('#pj-p-res'), busca = ov.querySelector('#pj-p-busca')
  const desenhar = () => {
    lista.innerHTML = escolhidas.length ? escolhidas.map((x, i) => `<li><span>${_pjEsc(x.nome)}</span>
      <select class="form-control" data-i="${i}" aria-label="Papel de ${_pjEsc(x.nome)}"><option value="leitor"${x.papel === 'leitor' ? ' selected' : ''}>Lê</option><option value="editor"${x.papel === 'editor' ? ' selected' : ''}>Edita</option></select>
      <button type="button" class="pj-ib pj-ib-perigo" data-tirar="${i}" aria-label="Tirar ${_pjEsc(x.nome)}">${_pjIc('x')}</button></li>`).join('')
      : '<li class="pj-vazio">Ninguém escolhido.</li>'
  }
  desenhar()
  lista.addEventListener('change', e => { const s = e.target.closest('select[data-i]'); if (s) escolhidas[+s.dataset.i].papel = s.value })
  lista.addEventListener('click', e => { const b = e.target.closest('[data-tirar]'); if (b) { escolhidas.splice(+b.dataset.tirar, 1); desenhar() } })
  let t = null, seq = 0
  busca.addEventListener('input', () => {
    clearTimeout(t)
    const q = busca.value.trim()
    if (q.length < 2) { res.innerHTML = ''; return }
    t = setTimeout(async () => {
      const meu = ++seq
      const { data } = await db.from('usuarios').select('id,nome_completo,perfil').eq('ativo', true).neq('perfil', 'brigadista').ilike('nome_completo', `%${q.replace(/[%_]/g, '')}%`).order('nome_completo').limit(8)
      if (meu !== seq) return
      const dono = d.projeto.criado_por
      const op = (data || []).filter(u => u.id !== dono && !escolhidas.some(x => x.usuario_id === u.id))
      res.innerHTML = op.length ? op.map(u => `<li><button type="button" data-add="${_pjEsc(u.id)}" data-nome="${_pjEsc(u.nome_completo)}">${_pjEsc(u.nome_completo)}</button></li>`).join('') : '<li class="pj-vazio">Ninguém encontrado.</li>'
    }, 250)
  })
  res.addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return
    escolhidas.push({ usuario_id: b.dataset.add, nome: b.dataset.nome, papel: 'leitor' })
    res.innerHTML = ''; busca.value = ''; busca.focus(); desenhar()
  })
  const o = await pr; if (!o) return
  const { error } = await db.rpc('projeto_pessoas_salvar', { p_projeto: _pj.aberto, p_pessoas: escolhidas.map(x => ({ usuario_id: x.usuario_id, papel: x.papel })) })
  if (error) { _pjToast(_pjErro(error), 'error'); return }
  _pjToast('Pessoas do projeto atualizadas.', 'success')
  _pj.lista = null
  pjRecarregarDetalhe()
}

// ── Guardar no projeto (a partir do "Neste ponto") ───────────────────────
// it = item do painel: { folha (camada Leaflet com feature), camada (nome), nome, defId }
const PJ_ORIGEM_MAX_CAMPOS = 20
function _pjOrigem(it) {
  const props = {}
  const p = it.folha?.feature?.properties || {}
  Object.keys(p).filter(k => !k.startsWith('_') && p[k] != null && typeof p[k] !== 'object').slice(0, PJ_ORIGEM_MAX_CAMPOS)
    .forEach(k => { props[k] = typeof p[k] === 'string' ? p[k].slice(0, 200) : p[k] })
  return { camada: it.camada || '', camada_id: it.defId || '', nome: it.nome || '', props }
}

async function pjGuardarFeicao(it) {
  if (!it?.folha?.toGeoJSON) return
  if (!_pj.lista) await pjRecarregarLista()
  const editaveis = (_pj.lista || []).filter(p => p.pode_editar && p.status !== 'arquivado')
  let geometria = it.folha.toGeoJSON().geometry
  // feição gigante (UC inteira): simplifica para caber no limite do banco
  const nVert = JSON.stringify(geometria.coordinates || []).split('],[').length
  if (nVert > 20000 && window.turf?.simplify) { try { geometria = turf.simplify({ type: 'Feature', geometry: geometria, properties: {} }, { tolerance: 0.0001, highQuality: false }).geometry } catch (e) { } }
  const corpo = `<div class="form-group"><label class="form-label" for="pj-g-proj">Projeto</label>
      <select id="pj-g-proj" class="form-control">${editaveis.map(p => `<option value="${_pjEsc(p.id)}"${p.id === _pj.aberto ? ' selected' : ''}>${_pjEsc(_pjTitulo(p.titulo))}</option>`).join('')}<option value="__novo">Novo projeto…</option></select></div>
    <div class="form-group"><label class="form-label" for="pj-i-nome">Nome no projeto</label>
      <input id="pj-i-nome" class="form-control" maxlength="160" value="${_pjEsc([it.camada, it.nome].filter(Boolean).join(' — ').slice(0, 160))}"></div>
    <div class="form-group"><span class="form-label">Cor</span>${_pjCoresHTML(PJ_CORES[1])}</div>
    <p class="pj-nota">Guarda o desenho e os dados desta feição como estão hoje (${_pjEsc(it.camada || 'camada')}). Se a fonte mudar depois, o projeto mantém esta cópia.</p>`
  const pr = _pjJanela('Guardar no projeto', corpo)
  _pjJanela.ultima._validar = o => {
    if (!o.querySelector('#pj-i-nome').value.trim()) { _pjToast('Dê um nome ao item.', 'warning'); return null }
    return o
  }
  const o = await pr; if (!o) return
  let projeto = o.querySelector('#pj-g-proj').value
  const item = { tipo: 'feicao', nome: o.querySelector('#pj-i-nome').value.trim(), cor: o.querySelector('input[name="pj-cor"]:checked')?.value || PJ_CORES[1], geometria, origem: _pjOrigem(it) }
  if (projeto === '__novo') {
    const { data: id, error } = await db.rpc('projeto_salvar', { p_projeto: null, p_dados: { titulo: item.nome, visibilidade: 'setor' } })
    if (error) { _pjToast(_pjErro(error), 'error'); return }
    projeto = id
  }
  const r = await pjItemSalvar(item, projeto)
  if (r) { _pjToast('Guardado no projeto.', 'success'); await pjAbrir(projeto) }
}

// ── Compatibilidade com quem chamava a tela antiga ───────────────────────
function abrirModalProjeto(alerta) { return pjNovo({ alerta: alerta || null }) }
function carregarProjetos() { return pjCarregarMapa() }
