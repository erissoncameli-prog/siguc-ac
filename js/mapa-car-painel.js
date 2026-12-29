// ── Imóvel do CAR no Mapa das UCs · painel da direita ───────────────
// A tela do imóvel aberto (prefixo `cpn`). Números, regras e frases vêm de js/mapa-car-dados.js; aqui só
// se mostra. Mesmo lugar e formato do "Neste ponto": dentro do mapa, abaixo da barra de cima; no celular,
// folha que sobe de baixo. O painel de desmatamento da zona de manejo (js/mapa-zona-painel.js) usa a
// mesma moldura (cpnMoldura/cpnMostrar), e só um dos dois fica aberto.
//
// Três abas: Imóvel (cadastro, UC, titular, vizinhos, aparência), Análise (desmatamento, focos,
// autorizações) e Marcados (a lista, que é uma só para todos os usuários).
// Um botão amarelo por vez, no rodapé. O nome do titular só é pedido na aba Imóvel: a consulta fica registrada.

Object.assign(BICON_PATHS, {   // ícones só desta tela
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
})

const CPN_LARGURA = 'siguc_car_panel_width'   // a mesma chave de sempre: a largura escolhida continua valendo
const CPN_LARG_MIN = 320, CPN_LARG_MAX = 640, CPN_LARG_PADRAO = 372
const CPN_ABAS = [['im', 'Imóvel'], ['an', 'Análise'], ['ma', 'Marcados']]
const CPN_VISTAS_LISTA = 4                     // vizinhos à vista; o resto em "Ver todos"
const CPN_ANOS_LISTA = 8

const _cpn = { aba: 'im', perguntando: false, sobre: null, todos: false, previa: null, ultimoEstilo: null, camadas: {}, recentes: new Map() }
const cpnEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const _cpnEl = id => document.getElementById(id)
const _cpnDl = linhas => `<dl class="cpn-dl">${linhas.filter(l => l && l[1]).map(([r, v, tom]) => `<div><dt>${r}</dt><dd${tom ? ` class="cpn-${tom}"` : ''}>${v}</dd></div>`).join('')}</dl>`
const _cpnEspera = n => `<div class="cpn-espera" aria-busy="true">${skeletonBlocoHTML(n)}</div>`
const _cpnSec = (titulo, html, id) => `<section class="cpn-sec"${id ? ` id="${id}"` : ''}><h3>${titulo}</h3>${html}</section>`
const _cpnFalha = (texto, acao) => `<p class="cpn-er">${texto}</p>${acao ? `<button type="button" class="btn btn-secondary cpn-b" data-cpn="${acao}">${bico('refresh-cw')}Tentar de novo</button>` : ''}`

// ── Moldura comum (imóvel e zona) ───────────────────────────────────────
function cpnMoldura(id, rotulo) {
  let el = _cpnEl(id)
  if (el) return el
  el = document.createElement('aside')
  el.id = id; el.className = 'cpn'; el.hidden = true
  el.setAttribute('aria-label', rotulo)
  el.innerHTML = `<div class="cpn-alca" role="separator" aria-orientation="vertical" aria-label="Largura do painel" tabindex="0" title="Arraste para mudar a largura"></div>
    <header class="cpn-cab"></header><div class="cpn-abas" role="tablist" hidden></div>
    <div class="cpn-corpo" tabindex="0"></div><footer class="cpn-pe" hidden></footer>`
  ;(_cpnEl('wg') || document.body).appendChild(el)
  _cpnAlca(el.querySelector('.cpn-alca'))
  return el
}
const cpnParte = (id, parte) => _cpnEl(id)?.querySelector('.cpn-' + parte) || null
// funções declaradas, não const: a página as chama (Esc, resumo) mesmo que este arquivo tenha parado no meio
function cpnAberto(id) { return !!document.getElementById(id)?.classList.contains('aberto') }
function cpnAlgumAberto() { return !!document.querySelector('.cpn.aberto') }
// Um painel por vez à direita: imóvel, zona, alerta ou resumo. Fecha os outros (ou todos).
function cpnFecharOutros(menos) {
  if (menos !== 'car') fecharDetalhesCAR()
  if (menos !== 'zona' && typeof fecharProdesZona === 'function') fecharProdesZona()
  if (menos !== 'alerta' && typeof fecharAnaliseAlertaMapa === 'function') fecharAnaliseAlertaMapa()
  if (menos !== 'resumo' && typeof arsDarLugar === 'function') arsDarLugar()      // o resumo volta quando o outro sair
}
function cpnMostrar(id, on) {
  const el = _cpnEl(id); if (!el) return
  el.hidden = !on
  el.classList.toggle('aberto', !!on)          // o "Neste ponto" vigia esta classe (js/mapa-dados.js)
  _cpnEl('wg')?.classList.toggle('cpn-aberto', cpnAlgumAberto())
  if (!on) { if (typeof arsTalvezVoltar === 'function') arsTalvezVoltar(); return }
  if (typeof wdDetalhesFechar === 'function') wdDetalhesFechar()
  if (typeof wgFechar === 'function' && window.matchMedia('(max-width: 768px)').matches) wgFechar()   // no celular as duas folhas ocupariam o mesmo lugar
}
function _cpnLarguraPor(px, gravar) {
  const w = Math.round(Math.max(CPN_LARG_MIN, Math.min(CPN_LARG_MAX, px)))
  _cpnEl('wg')?.style.setProperty('--cpn-larg', w + 'px')
  document.querySelectorAll('.cpn-alca').forEach(a => { a.setAttribute('aria-valuenow', w); a.setAttribute('aria-valuemin', CPN_LARG_MIN); a.setAttribute('aria-valuemax', CPN_LARG_MAX) })
  if (gravar) { try { localStorage.setItem(CPN_LARGURA, w) } catch (e) { } if (typeof _prefsAgendarSalvamento === 'function') _prefsAgendarSalvamento() }
  return w
}
function _cpnLarguraLer() { try { return parseInt(localStorage.getItem(CPN_LARGURA), 10) || CPN_LARG_PADRAO } catch (e) { return CPN_LARG_PADRAO } }
function _cpnAlca(alca) {
  const dono = alca.parentElement
  alca.addEventListener('pointerdown', e => {
    e.preventDefault(); alca.setPointerCapture(e.pointerId); alca.classList.add('arrastando')
    const x0 = e.clientX, w0 = dono.offsetWidth
    const mover = ev => _cpnLarguraPor(w0 + x0 - ev.clientX)
    const soltar = () => { alca.removeEventListener('pointermove', mover); alca.classList.remove('arrastando'); _cpnLarguraPor(dono.offsetWidth, true) }
    alca.addEventListener('pointermove', mover)
    alca.addEventListener('pointerup', soltar, { once: true }); alca.addEventListener('pointercancel', soltar, { once: true })
  })
  alca.addEventListener('keydown', e => {
    const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (!d) return
    e.preventDefault(); _cpnLarguraPor(dono.offsetWidth + d, true)
  })
}

// Chamado uma vez, em iniciarMapa, ANTES do "Neste ponto" (que vigia #car-det-panel)
function cpnMontar() {
  const el = cpnMoldura('car-det-panel', 'Imóvel do CAR')
  if (typeof zpMontar === 'function') zpMontar()
  if (typeof alpMontar === 'function') alpMontar()
  if (typeof arsMontar === 'function') arsMontar()
  _cpnLarguraPor(_cpnLarguraLer())
  el.querySelector('.cpn-corpo').setAttribute('role', 'tabpanel')
  el.addEventListener('click', _cpnClique)
  el.addEventListener('input', e => { if (e.target.closest('[data-cpn-ap]')) _cpnPreviaDosControles() })
  el.querySelector('.cpn-abas').addEventListener('keydown', e => {
    const i = CPN_ABAS.findIndex(a => a[0] === _cpn.aba), n = CPN_ABAS.length
    const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key]
    if (j === undefined) return
    e.preventDefault(); cpnAba(CPN_ABAS[j][0]); _cpnEl('cpn-t-' + CPN_ABAS[j][0])?.focus()
  })
  // Esc fecha o painel. Fase normal de propósito: janela, medição, comparador e desenho ouvem antes (captura) e param a tecla
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !cpnAlgumAberto()) return
    if (document.querySelector('.modal-overlay.aberto, .mesa-ov.aberto, #rel-modal-overlay, #rel-preview-overlay')) return
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '') && !e.target.closest('.cpn')) return
    if (cpnAberto('resumo-panel')) fecharResumoAlertas(false)
    else cpnFecharOutros()                     // a tela cheia só sai na tecla seguinte (pages/mapa.html)
  })
  if (typeof MapaCatalogo !== 'undefined') MapaCatalogo.registrar({
    id: 'car-analise', grupo: 'car', nome: 'Análise do imóvel aberto', fonte: 'PRODES/INPE e FIRMS/NASA', tipo: 'temporaria',
    ligada: () => Object.keys(_cpn.camadas).length > 0,
    ligar: on => { if (!on) { _cpnLimparCamadas(); _cpnPintarChips() } },
    camadas: () => Object.values(_cpn.camadas),
    legenda: () => [
      _cpn.camadas.depois && { simbolo: 'rect', cor: CPN_COR.a_verificar, opacidade: .5, label: 'Desmatamento depois de 2008, a verificar', curto: 'Depois de 2008, a verificar' },
      _cpn.camadas.depois && _cpn.camadas.depois._cpnAut && { simbolo: 'rect', cor: CPN_COR.autorizado, opacidade: .5, label: 'Desmatamento depois de 2008, com autorização', curto: 'Depois de 2008, com autorização' },
      _cpn.camadas.ate && { simbolo: 'rect', cor: CPN_COR.consolidado, opacidade: .5, label: 'Desmatamento até 2008 (área consolidada)', curto: 'Até 2008 (consolidada)' },
      _cpn.camadas.focos && { simbolo: 'circle', cor: CPN_COR.foco, label: 'Focos de calor no imóvel', curto: 'Focos de calor' },
    ].filter(Boolean),
  })
}

// ── Abrir, trocar de aba, fechar ────────────────────────────────────────
function abrirDetalhesCAR(f) {
  if (!f || !_cpnEl('car-det-panel')) return
  _cpnLargarPrevia(); _cpnLimparCamadas()
  cpnFecharOutros('car')
  _carAbertoFeat = f; _carAbertoCod = cpnCod(f)
  _cpn.sobre = null; _cpn.todos = false; _cpn.perguntando = false
  if (_cpn.aba === 'ma') _cpn.aba = 'im'
  _cpnCabecalho(); _cpnAbas(); _cpnRodape()
  cpnMostrar('car-det-panel', true)
  _cpnCorpo(true)
}
function fecharDetalhesCAR() {
  if (!_carAbertoFeat && !cpnAberto('car-det-panel')) return
  _cpnLargarPrevia(); _cpnLimparCamadas()
  cpnMostrar('car-det-panel', false)
  if (_carSelecionado) { try { _carSelecionado.setStyle(_estiloCAR(_carSelecionado.feature || { properties: {} }, false, false)) } catch (e) { } _carSelecionado = null }
  _carAbertoFeat = null; _carAbertoCod = null
}
function cpnAba(aba) {
  if (!CPN_ABAS.some(a => a[0] === aba)) return
  _cpnLargarPrevia()
  _cpn.aba = aba; _cpn.perguntando = false
  _cpnAbas(); _cpnRodape(); _cpnCorpo(true)
}
// O imóvel ainda é o mesmo e a aba também? (resposta que chega tarde não pinta por cima)
const _cpnVale = (cod, aba) => _carAbertoCod === cod && _cpn.aba === aba && cpnAberto('car-det-panel')

function _cpnCabecalho() {
  const cab = cpnParte('car-det-panel', 'cab'), f = _carAbertoFeat; if (!cab || !f) return
  const local = _cpnLocal(), s = cpnSituacao(f.properties, local)
  cab.innerHTML = `<div class="cpn-cab-l"><h2>${cpnEsc(local?.nom_imovel || 'Imóvel rural')}</h2>
      <button type="button" class="wg-btn-ic" data-cpn="fechar" title="Fechar" aria-label="Fechar o painel do imóvel">${bico('x')}</button></div>
    <div class="cpn-cab-l"><code>${cpnEsc(_carAbertoCod || '—')}</code>
      <button type="button" class="wg-btn-ic" data-cpn="copiar" title="Copiar o código" aria-label="Copiar o código do CAR">${bico('copy')}</button></div>
    <p class="cpn-sit${s.tom ? ' cpn-' + s.tom : ''}">${cpnEsc(s.texto)}</p>${s.sub ? `<p class="cpn-peq">${cpnEsc(s.sub)}</p>` : ''}`
}
function _cpnAbas() {
  const el = cpnParte('car-det-panel', 'abas'); if (!el) return
  const foco = el.contains(document.activeElement)
  el.hidden = false
  el.innerHTML = CPN_ABAS.map(([k, r]) => `<button type="button" role="tab" id="cpn-t-${k}" data-cpn="aba" data-v="${k}" aria-selected="${_cpn.aba === k}" tabindex="${_cpn.aba === k ? 0 : -1}">${r}${k === 'ma' ? ` <span class="cpn-n" id="car-pin-count-tab">${_carMarcados.size}</span>` : ''}</button>`).join('')
  cpnParte('car-det-panel', 'corpo')?.setAttribute('aria-labelledby', 'cpn-t-' + _cpn.aba)
  if (foco) _cpnEl('cpn-t-' + _cpn.aba)?.focus()
}
function _cpnRodape() {
  const pe = cpnParte('car-det-panel', 'pe'); if (!pe || !_carAbertoCod) return
  const marcado = _carMarcados.has(_carAbertoCod)
  pe.hidden = false
  pe.innerHTML = _cpn.aba === 'ma'
    ? `<button type="button" class="btn cpn-ouro" data-cpn="relatorio" data-v="marcados"${_carMarcados.size ? '' : ' disabled'}>${bico('file-text')}Relatório dos marcados</button>`
    : `<button type="button" class="btn cpn-ouro" data-cpn="relatorio" data-v="atual">${bico('file-text')}Gerar relatório</button>
      <button type="button" class="btn btn-secondary${marcado ? ' cpn-on' : ''}" data-cpn="marcar" aria-pressed="${marcado}">${bico('bookmark')}${marcado ? 'Marcado' : 'Marcar'}</button>
      <a class="btn btn-secondary" href="https://consultapublica.car.gov.br/publico/imoveis/index?idImovel=${encodeURIComponent(_carAbertoCod)}" target="_blank" rel="noopener noreferrer">${bico('external-link')}Ver no SICAR</a>`
}
function _cpnCorpo(topo) {
  const c = cpnParte('car-det-panel', 'corpo'); if (!c || !_carAbertoFeat) return
  if (_cpn.aba === 'im') _cpnImovel(c)
  else if (_cpn.aba === 'an') _cpnAnalise(c)
  else c.innerHTML = cpnMarcadosHTML()
  if (topo) c.scrollTop = 0
}
function _cpnPor(id, html) { const el = _cpnEl(id); if (el) el.innerHTML = html }

// ── Aba Imóvel ──────────────────────────────────────────────────────────
// undefined = ainda não consultado · null = não está na planilha · { _falhou } = a consulta falhou
function _cpnLocal() {
  const l = _carDadosLocais.get(_carAbertoCod)
  return l && !l._falhou ? l : null
}
function _cpnImovel(c) {
  const f = _carAbertoFeat, cod = _carAbertoCod
  c.innerHTML = `<div id="cpn-frase">${_cpnEspera(1)}</div>
    ${_cpnSec('Unidade de conservação', _cpnEspera(2), 'cpn-uc')}
    ${_cpnSec('Imóvel', cpnImovelHTML(f, _cpnLocal()), 'cpn-im')}
    ${_cpnSec('Titular', _cpnEspera(3), 'cpn-tit')}
    ${_cpnSec('Outros CARs no mesmo lugar', _cpnEspera(2), 'cpn-ov')}
    <details class="cpn-det" id="cpn-ap"><summary>Aparência no mapa${bico('chevron-down')}</summary><div class="cpn-det-c" data-cpn-ap>${cpnAparenciaHTML(f)}</div></details>`
  let diag = null, emb = null
  const frase = () => {
    const t = cpnFrase(cpnSituacao(f.properties, _cpnLocal()), diag, _cpn.sobre), e = cpnEmbFrase(emb)
    _cpnPor('cpn-frase', t || e ? `<p class="cpn-passo">${cpnEsc(t)}${e ? ` <b class="cpn-er">${cpnEsc(e)}</b>` : ''}</p>` : '')
  }
  cpnDiagnostico(f).then(d => { diag = d; if (!_cpnVale(cod, 'im')) return; _cpnTrocar('cpn-uc', cpnUcHTML(d)); frase() })
  cpnSobreposicoes(f, _carFeatures).then(l => { if (!_cpnVale(cod, 'im')) return; _cpn.sobre = l; _cpnTrocar('cpn-ov', cpnVizinhosHTML(l, _cpn.todos)); if (diag) frase() })
  cpnEmbargos(f).then(r => { if (!_cpnVale(cod, 'im')) return; emb = r; if (diag) frase() })
  _cpnTitular(cod)
}
function _cpnTrocar(id, html) { const el = _cpnEl(id); if (el) { const h = el.querySelector('h3'); el.innerHTML = html; el.prepend(h) } }
async function _cpnTitular(cod) {
  let local
  try { local = await _buscarDadosLocais(cod) } catch (e) { local = { _falhou: true } }
  if (!_cpnVale(cod, 'im')) return
  _cpnTrocar('cpn-tit', cpnTitularHTML(local))
  if (local && !local._falhou) { _cpnCabecalho(); _cpnTrocar('cpn-im', cpnImovelHTML(_carAbertoFeat, local)) }
}

function cpnImovelHTML(f, local) {
  const p = f?.properties || {}, m = cpnModulos(p, local)
  return _cpnDl([
    ['Área declarada', `<b>${cpnN2(cpnArea(f, local))} ha</b>`],
    ['Módulos fiscais', m ? `${cpnN2(m)}${cpnPequena(m) ? '<small>Pequena propriedade (até 4 módulos)</small>' : ''}` : ''],
    ['Município', cpnEsc(p.municipio || local?.nom_munici || '—')],
    ['Tipo', cpnEsc(cpnTipo(p.tipo_imovel))],
    _carPaAtual ? ['Assentamento (INCRA)', cpnEsc(_carUCAtual || '—')] : null,
    ['Inscrição no CAR', cpnData(p.dat_criacao || p.dat_criaca || local?.dat_criaca)],
  ])
}
function cpnUcHTML(d) {
  if (d.erro) return `<p class="cpn-er">Não foi possível conferir: ${cpnEsc(d.erro)}</p>`
  if (!d.ucs.length) return '<p>O imóvel não toca nenhuma unidade de conservação.</p>'
  return d.ucs.map(u => `<div class="cpn-uc"><p><b>${u.pct === 100 ? 'Todo dentro' : cpnN1(u.pct) + '% dentro'}</b> da UC ${cpnEsc(u.rotulo)}</p>
    <div class="cpn-bar"><i style="width:${Math.max(1, u.pct)}%"></i></div><p class="cpn-peq">${cpnN2(u.ha)} ha${u.grupo ? ', ' + u.grupo : ''}</p></div>`).join('')
}
const CPN_CLASSE = { 'Verde': ['Verde: em conformidade, segundo o SICAR', 'ok'], 'Amarelo': ['Amarelo: pendências a resolver', 'al'], 'Vermelho': ['Vermelho: fora de conformidade, segundo o SICAR', 'er'], 'Não Classificado': ['Não classificado: análise pendente', ''] }
function cpnTitularHTML(l) {
  if (l?._falhou) return _cpnFalha('Não foi possível consultar o cadastro agora.', 'titular')
  if (!l) return '<p>Este CAR não está na planilha de cadastro do sistema, que é de agosto de 2025. Por isso o nome não aparece.</p>'
  const cl = CPN_CLASSE[l.nome_class] || (l.nome_class ? [l.nome_class, ''] : null)
  return _cpnDl([
    ['Nome', cpnEsc(l.nome_compl || '—')], ['CPF ou CNPJ', l.cpf_cnpj ? cpnEsc(cpnMascararDoc(l.cpf_cnpj)) : ''],
    ['Relação', cpnEsc(l.tipo_docum || '')], ['Documento', cpnEsc(l.nome_docum || '')], ['Classificação', cl ? cpnEsc(cl[0]) : '', cl?.[1]],
  ]) + '<p class="cpn-peq">Dados da planilha de agosto de 2025. Esta consulta fica registrada com o seu nome.</p>'
}
function cpnVizinhosHTML(lista, todos) {
  if (!lista.length) return `<p>Nenhum entre os ${cpnPlural((_carFeatures || []).length, 'imóvel carregado', 'imóveis carregados')} no mapa.</p>`
  const vis = todos ? lista : lista.slice(0, CPN_VISTAS_LISTA)
  return `<ul class="cpn-lista">${vis.map(o => `<li><button type="button" data-cpn="ir" data-v="${cpnEsc(o.cod)}"><span><b${o.cancelado ? ' class="cpn-er"' : ''}>${cpnEsc(o.status)}</b>
      <small>${cpnEsc(_cpnCodCurto(o.cod))}, ${cpnN2(o.area)} ha no total</small></span><b>${o.cobre ? 'cobre tudo' : cpnN2(o.ha) + ' ha'}</b>${bico('chevron-right')}</button></li>`).join('')}</ul>
    ${lista.length > vis.length ? `<button type="button" class="wg-link" data-cpn="todos">Ver todos os ${lista.length}</button>` : ''}
    <p class="cpn-peq">Compara só com os imóveis carregados no mapa.</p>`
}
const _cpnCodCurto = c => { const s = String(c || ''); return s.length > 24 ? s.slice(0, 15) + '…' + s.slice(-4) : s }

// ── Aparência no mapa ───────────────────────────────────────────────────
// Enquanto se mexe, é uma PRÉVIA (cpnPrevia, lida por _estiloCAR): só "Salvar" grava, e o que é salvo vale para todos.
const cpnPrevia = cod => _cpn.previa && _cpn.previa.cod === cod ? _cpn.previa : null
function _cpnEstiloDe(f) {
  const c = _carMarcados.get(cpnCod(f)) || {}, base = _carCor(_carStatusKey(f.properties?.condicao))
  return { fill: c.fill_color || base, fo: Math.round((c.fill_opacity ?? _carGlobal.fillOpacity) * 100), stroke: c.stroke_color || base, sw: c.stroke_width ?? _carGlobal.strokeWidth }
}
function cpnAparenciaHTML(f) {
  const e = _cpnEstiloDe(f), u = _cpn.ultimoEstilo, repete = u && u.cod !== cpnCod(f)
  return `<div class="ap-bloco cpn-ap" data-ap-chave="car">
      <div class="ap-rot">Preenchimento</div>${_apAmostrasCor('cs-fill', e.fill)}
      <div class="ap-rot">Borda</div>${_apAmostrasCor('cs-stroke', e.stroke)}
      <label class="cpn-faixa"><span>Opacidade</span><input type="range" id="cs-fo" min="0" max="100" step="5" value="${e.fo}"><output>${e.fo}%</output></label>
      <label class="cpn-faixa"><span>Espessura</span><input type="range" id="cs-sw" min="0.5" max="6" step="0.5" value="${e.sw}"><output>${cpnN1(e.sw)}</output></label></div>
    ${repete ? '<button type="button" class="wg-link" data-cpn="repetir">Repetir a do último imóvel</button>' : ''}
    <div class="cpn-dois"><button type="button" class="btn btn-secondary" data-cpn="ap-salvar">Salvar</button><button type="button" class="btn btn-secondary" data-cpn="ap-padrao">Voltar ao padrão</button></div>
    <p class="cpn-peq">O que for salvo vale para todos os usuários, e o imóvel entra nos marcados.</p>`
}
function _cpnPreviaDosControles() {
  const v = id => _cpnEl(id)?.value; if (!v('cs-fill')) return
  _cpn.previa = { cod: _carAbertoCod, fill_color: v('cs-fill'), fill_opacity: Number(v('cs-fo')) / 100, stroke_color: v('cs-stroke'), stroke_width: Number(v('cs-sw')) }
  _cpnEl('cs-fo').nextElementSibling.textContent = v('cs-fo') + '%'; _cpnEl('cs-sw').nextElementSibling.textContent = cpnN1(v('cs-sw'))
  _atualizarLayerCAR(_carAbertoCod)
}
function _cpnLargarPrevia() { const cod = _cpn.previa?.cod; _cpn.previa = null; if (cod) _atualizarLayerCAR(cod) }
function _cpnRepetir() {
  const u = _cpn.ultimoEstilo; if (!u) return
  _cpnEl('cs-fill').value = u.fill_color; _cpnEl('cs-stroke').value = u.stroke_color; _cpnEl('cs-fo').value = Math.round(u.fill_opacity * 100); _cpnEl('cs-sw').value = u.stroke_width
  _cpnPreviaDosControles()
  if (typeof apAtualizar === 'function') apAtualizar(document.querySelector('.cpn-ap'))
}
async function _cpnSalvarAparencia(btn) {
  _cpnPreviaDosControles()
  const e = _cpn.previa; if (!e) return
  const { cod, ...estilo } = e
  const fim = btnEspera(btn)
  const ok = await _cpnGravarMarcado(cod, estilo); fim()
  if (!ok) return
  _cpn.ultimoEstilo = e; _cpn.previa = null
  _cpnMarcadosMudou(cod); toast('Aparência salva para todos.', 'success')
}
async function _cpnAparenciaPadrao(btn) {
  const cod = _carAbertoCod, vazio = { fill_color: null, fill_opacity: null, stroke_color: null, stroke_width: null }
  _cpn.previa = null
  if (_carMarcados.has(cod)) { const fim = btnEspera(btn); const ok = await _cpnGravarMarcado(cod, vazio); fim(); if (!ok) return; toast('O imóvel voltou à cor da situação.', 'success') }
  _cpnMarcadosMudou(cod)
  const c = document.querySelector('#cpn-ap .cpn-det-c'); if (c && _carAbertoFeat) c.innerHTML = cpnAparenciaHTML(_carAbertoFeat)
}

// ── Embargos ────────────────────────────────────────────────────────────
const CPN_SEC_EMB = () => _cpnSec('Embargos ambientais', _cpnEspera(2), 'cpn-emb')
function cpnEmbargosHTML(r) {
  if (r.falhou) return _cpnFalha('Não foi possível consultar os embargos. Isso não quer dizer que não há embargo.', 'embargos')
  const cargas = ['ibama', 'imac'].map(k => [_REL_EMB_FONTE[k], (r.atualizacao || []).find(x => x.fonte === k)]), sem = cargas.filter(c => !c[1]).map(c => c[0])
  const base = cargas.filter(c => c[1]).map(([n, c]) => `${n}, lida em ${cpnData(c.executado_em)}`).join('; ')
  const pe = `<p class="cpn-peq">${base ? `Bases: ${base}.` : ''}${sem.length ? ` Sem carga no sistema: ${sem.join(' e ')}.` : ''}</p>`
  if (!r.lista.length) return (sem.length === 2 ? '<p class="cpn-al">As bases de embargo não estão carregadas: não dá para dizer se há embargo.</p>' : `<p>Nenhum embargo ${sem.length ? `do ${cargas.find(c => c[1])[0]}` : 'do IBAMA nem do IMAC'} sobre este imóvel.</p>`) + pe
  return `<ul class="cpn-asv">${r.lista.map(e => `<li${e.situacao === 'vigente' ? ' class="cpn-er"' : ''}><b>${cpnEsc(cpnEmbFonte(e))}, ${cpnEsc((_REL_EMB_SIT[e.situacao] || e.situacao || '').toLowerCase())}</b>${e.ha != null ? `, sobre ${cpnN2(e.ha)} ha do imóvel` : ', ligado pelo nº do CAR'}
      <small>${[e.data_embargo ? 'Embargo de ' + cpnData(e.data_embargo) : '', e.num_termo ? 'termo ' + cpnEsc(e.num_termo) : e.num_auto ? 'auto ' + cpnEsc(e.num_auto) : '', e.area_ha != null ? `área embargada de ${cpnN2(e.area_ha)} ha` : ''].filter(Boolean).join(', ')}</small></li>`).join('')}</ul>${pe}`
}

// ── Aba Análise ─────────────────────────────────────────────────────────
function _cpnAnalise(c) {
  const f = _carAbertoFeat, cod = _carAbertoCod
  const embargos = () => cpnEmbargos(f).then(r => { if (_cpnVale(cod, 'an')) _cpnTrocar('cpn-emb', cpnEmbargosHTML(r)) })
  if (cpnAnalisePronta(cod)) { c.innerHTML = cpnAnaliseHTML(_carProdesCache.get(cod)); embargos() }
  else {
    c.innerHTML = `<p class="cpn-peq cpn-carrega" role="status">Consultando o INPE, as autorizações e os focos de calor…</p>${_cpnEspera(2)}${CPN_SEC_EMB()}${_cpnSec('Ano a ano', _cpnEspera(4))}${_cpnSec('Código Florestal', _cpnEspera(4))}`
    embargos()       // não espera o INPE
    cpnAnalise(f).then(a => { if (_cpnVale(cod, 'an')) { c.innerHTML = cpnAnaliseHTML(a); _cpnRecentes(cod); embargos() } })
  }
  if (!_cpn.recentes.has(cod)) cpnFocosRecentes(f).then(l => { _cpn.recentes.set(cod, l.length); if (_cpnVale(cod, 'an')) _cpnRecentes(cod) }).catch(e => console.warn('[car] focos recentes', e))
  else _cpnRecentes(cod)
}
// Só avisa quando HÁ foco: sem resposta do satélite não se diz "nenhum"
function _cpnRecentes(cod) {
  const n = _cpn.recentes.get(cod)
  _cpnPor('cpn-recentes', n ? `<p class="cpn-er cpn-aviso">${bico('flame')}<b>${cpnPlural(n, 'foco', 'focos')} de calor dentro do imóvel nos últimos 3 dias.</b></p>` : '')
}
// Linhas ano a ano (desmatamento e focos), do mais novo para o mais antigo. Usada também na zona de manejo.
function cpnAnosHTML(a) {
  const focos = new Map(a.focos.porAno.map(x => [String(x.ano), x.total])), anos = [...new Set([...a.anosAnual, ...focos.keys()])].sort().reverse()
  if (!anos.length) return `<p>${a.focos.erro ? 'Sem desmatamento anual. Os focos de calor não puderam ser consultados.' : 'Nenhum desmatamento anual nem foco de calor.'}</p>`
  const mx = Math.max(...Object.values(a.anual.porAno), 0.01)
  const cor = y => a.anual.geojsonFeatures.find(x => x.properties.ano === y)?.properties.clf?.cor || CPN_COR.a_verificar
  const linha = y => { const ha = a.anual.porAno[y] || 0, n = focos.get(y); return `<tr><th scope="row">${y}</th><td class="cpn-tb">${ha ? `<span class="cpn-bar"><i style="width:${Math.max(2, ha / mx * 100).toFixed(1)}%;background:${cor(y)}"></i></span>` : ''}</td><td>${ha ? cpnN2(ha) : '–'}</td><td>${a.focos.erro ? '?' : n || '–'}</td></tr>` }
  const tab = l => `<table class="cpn-anos"><thead><tr><th scope="col">Ano</th><th scope="col"><span class="cpn-so-leitor">Desmatamento em barra</span></th><th scope="col">Desmate (ha)</th><th scope="col">Focos</th></tr></thead><tbody>${l.map(linha).join('')}</tbody></table>`
  return tab(anos.slice(0, CPN_ANOS_LISTA)) + (anos.length > CPN_ANOS_LISTA ? `<details class="cpn-mais"><summary>Ver mais ${anos.length - CPN_ANOS_LISTA} anos${bico('chevron-down')}</summary>${tab(anos.slice(CPN_ANOS_LISTA))}</details>` : '')
}
const cpnNumerosHTML = l => `<div class="cpn-nums">${l.map(([v, r]) => `<div><b>${v}</b><span>${r}</span></div>`).join('')}</div>`
function cpnAnaliseHTML(a) {
  if (!a || a.erro) return `<section class="cpn-sec">${_cpnFalha(cpnEsc(a?.erro || 'A consulta falhou.') + ' A falta do dado não quer dizer que não houve desmatamento.', 'analisar')}</section>${CPN_SEC_EMB()}`
  const rl = cpnReservaLegal(a), cores = new Set(a.anual.geojsonFeatures.map(x => x.properties.clf.tipo))
  const leg = [['a_verificar', 'Vermelho: a verificar'], ['autorizado', 'Verde: com autorização'], ['consolidado', 'Marrom: até 2008']].filter(x => cores.has(x[0])).map(x => x[1]).join('. ')
  const asv = !a.asvBase ? _cpnFalha('A base de autorizações não respondeu.', 'analisar')
    : a.asvList.length ? `<ul class="cpn-asv">${a.asvList.map(x => `<li><b>Nº ${cpnEsc(x.num_asv || '—')}</b>, ${cpnEsc(({ vigente: 'no prazo', vencida: 'vencida', suspensa: 'suspensa', cancelada: 'cancelada' })[x.status] || x.status || 'situação não informada')}<small>${x.area_ha != null ? cpnN2(x.area_ha) + ' ha, ' : ''}de ${cpnData(x.data_emissao) || '?'} a ${cpnData(x.data_validade) || '?'}${x.tipo_supressao ? '. ' + cpnEsc(x.tipo_supressao) : ''}</small></li>`).join('')}</ul>`
      : `<p>Nenhuma autorização ligada a este CAR na base do IBAMA${a.asvCarga ? `, lida em ${cpnData(a.asvCarga)}` : ''}.</p>`
  return `<div id="cpn-recentes"></div><p class="cpn-passo"><b>${cpnEsc(cpnManchete(a))}</b></p>
    ${a.incompleto ? '<p class="cpn-al cpn-aviso">Parte da consulta ao INPE falhou: o total pode ser maior.</p>' : ''}
    ${cpnNumerosHTML([[`${cpnN2(a.totalGeral)} ha`, `desmatados, ${cpnN1(a.areaCAR ? a.totalGeral / a.areaCAR * 100 : 0)}% do imóvel`], [`${cpnN2(a.haConsolidado)} ha`, 'até 2008'], [a.focos.erro ? '?' : cpnN2(a.focos.total), a.focos.erro ? 'focos não consultados' : 'focos de calor dentro']])}
    ${CPN_SEC_EMB()}
    ${_cpnSec('Ano a ano', cpnAnosHTML(a) + (leg ? `<p class="cpn-peq">${leg}.</p>` : '') + (a.focos.erro ? `<button type="button" class="wg-link" data-cpn="analisar">Consultar os focos de novo</button>` : ''))}
    ${_cpnSec('Código Florestal', _cpnDl([['Até 2008', `${cpnN2(a.haConsolidado)} ha<small>Área consolidada</small>`], ['Com autorização', a.asvBase ? `${cpnN2(a.haAutorizado)} ha` : 'Não consultado'],
      ['A verificar', `<b>${cpnN2(a.haAVerificar)} ha</b>`, a.haAVerificar >= 0.01 ? 'er' : ''], ['Reserva Legal', `${cpnEsc(rl.texto)}<small>${cpnEsc(rl.sub)}</small>`, rl.tom]]))}
    ${_cpnSec('Autorizações de desmate', asv)}
    ${_cpnSec('Mostrar no mapa', `<div class="cpn-chips">${[['depois', 'Desmate depois de 2008'], ['ate', 'Desmate até 2008'], ['focos', 'Focos de calor']].map(([k, r]) => `<button type="button" class="mesa-chip" data-cpn="camada" data-v="${k}" aria-pressed="${!!_cpn.camadas[k]}">${r}</button>`).join('')}</div>`)}
    <details class="cpn-det"><summary>Texto da análise${bico('chevron-down')}</summary><div class="cpn-det-c">${cpnTextoAnalise(a).map(t => `<p>${cpnEsc(t)}</p>`).join('')}<p><b>Recomendação:</b> ${cpnEsc(cpnRecomendacao(a))}</p></div></details>
    <details class="cpn-det"><summary>Fontes e precisão${bico('chevron-down')}</summary><div class="cpn-det-c"><p>${cpnPlural(a.historico.nIntersect, 'polígono', 'polígonos')} até 2007 e ${cpnPlural(a.anual.nIntersect, 'polígono anual', 'polígonos anuais')} do PRODES tocam o imóvel.</p>
      <p>O PRODES (INPE) usa imagens de 30 m. Para uso oficial, confirme no INPE. O ano PRODES vai de agosto a julho.</p><p>Focos: satélites MODIS e VIIRS (NASA), de julho a 4 de novembro de cada ano.</p>
      <a class="btn btn-secondary cpn-b" href="https://terrabrasilis.dpi.inpe.br/app/dashboard/deforestation/biomes/amazon/increments" target="_blank" rel="noopener noreferrer">${bico('external-link')}Painel oficial do PRODES</a></div></details>`
}

// ── Desenhos da análise no mapa (saem ao fechar ou trocar de imóvel) ────
function _cpnLimparCamadas() {
  const havia = Object.keys(_cpn.camadas).length
  Object.values(_cpn.camadas).forEach(l => { try { mapaL.removeLayer(l) } catch (e) { } })
  _cpn.camadas = {}
  if (havia && typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}
const _cpnPintarChips = () => document.querySelectorAll('#car-det-panel [data-cpn="camada"]').forEach(b => b.setAttribute('aria-pressed', !!_cpn.camadas[b.dataset.v]))
// Manchas do PRODES com o ano escrito nas de 1 ha ou mais
function cpnCamadaProdes(feats, corDe) {
  const manchas = L.geoJSON({ type: 'FeatureCollection', features: feats }, {
    style: x => { const c = corDe(x); return { fillColor: c, fillOpacity: .5, color: c, weight: 2, opacity: 1 } },
    onEachFeature: (x, l) => l.bindTooltip(`<b>Desmatamento ${cpnEsc(x.properties.ano)}</b><br>${cpnN2(x.properties.ha_calc)} ha${x.properties.clf ? '<br>' + cpnEsc(x.properties.clf.label) : ''}`, { sticky: true }),
  })
  const anos = L.geoJSON({ type: 'FeatureCollection', features: feats.filter(x => x.properties.ha_calc >= 1) }, { interactive: false, style: { stroke: false, fill: false },
    onEachFeature: (x, l) => { l.bindTooltip(String(x.properties.ano), { permanent: true, direction: 'center', className: 'prodes-ano-label', interactive: false }); l.on('add', () => l.openTooltip()) } })
  return L.featureGroup([manchas, anos])
}
const cpnCamadaFocos = pts => L.layerGroup(pts.map(p => L.circleMarker([p.lat, p.lon], { radius: 5, fillColor: CPN_COR.foco, fillOpacity: .9, color: '#fff', weight: 1.5 }).bindTooltip(`<b>Foco de calor</b><br>${cpnData(p.data)}, ${cpnEsc(p.sat || '')}`, { sticky: true })))
async function _cpnCamada(k, btn) {
  if (_cpn.camadas[k]) { mapaL.removeLayer(_cpn.camadas[k]); delete _cpn.camadas[k]; _cpnPintarChips(); _atualizarLegendaMapa(); return }
  const cod = _carAbertoCod, f = _carAbertoFeat, a = _carProdesCache.get(cod); if (!a || a.erro) return
  let camada = null
  if (k === 'focos') {
    if (a.focos.erro) { toast('Os focos de calor não puderam ser consultados.', 'warning'); return }
    if (!a.focos.total) { toast('Não há foco de calor dentro deste imóvel.', 'info'); return }
    const fim = btnEspera(btn); let pts
    try { pts = await cpnFocosPontos(f, a.focos.porAno) } catch (e) { console.warn('[car] pontos dos focos', e); toast('Não foi possível buscar os pontos dos focos agora.', 'error'); return } finally { fim() }
    if (_carAbertoCod !== cod || _cpn.camadas.focos) return
    camada = cpnCamadaFocos(pts)
  } else {
    const consolidado = x => x.properties.clf.tipo === 'consolidado'
    const feats = k === 'ate' ? [...a.historico.geojsonFeatures, ...a.anual.geojsonFeatures.filter(consolidado)] : a.anual.geojsonFeatures.filter(x => !consolidado(x))
    if (!feats.length) { toast(k === 'ate' ? 'Não há desmatamento de até 2008 neste imóvel.' : 'Não há desmatamento depois de 2008 neste imóvel.', 'info'); return }
    camada = cpnCamadaProdes(feats, x => x.properties.clf.cor)
    camada._cpnAut = feats.some(x => x.properties.clf.tipo === 'autorizado')
  }
  _cpn.camadas[k] = camada.addTo(mapaL)
  _cpnPintarChips(); _atualizarLegendaMapa()
}

// ── Aba Marcados ────────────────────────────────────────────────────────
function cpnMarcadosHTML() {
  const l = [..._carMarcados.entries()], ha = l.reduce((s, [, r]) => s + (parseFloat(r.area) || 0), 0), n = (_carFeatures || []).length
  return `<section class="cpn-sec"><h3>${l.length ? `${cpnPlural(l.length, 'imóvel marcado', 'imóveis marcados')}, ${cpnN2(ha)} ha` : 'Nenhum imóvel marcado'}</h3>
      <p class="cpn-peq">A lista é uma só: todos os usuários veem e podem mudar.</p>
      ${l.length ? `<ul class="cpn-lista">${l.map(([cod, r]) => `<li><button type="button" data-cpn="ir" data-v="${cpnEsc(cod)}"><span><b>${cpnEsc(r.municipio || 'Município não informado')}, ${cpnN2(r.area)} ha</b><small>${cpnEsc(cod)}</small></span></button>
        <button type="button" class="wg-btn-ic" data-cpn="desmarcar" data-v="${cpnEsc(cod)}" title="Desmarcar" aria-label="Desmarcar ${cpnEsc(cod)}">${bico('x')}</button></li>`).join('')}</ul>
      ${_cpn.perguntando ? `<p class="cpn-pergunta"><b>Tirar todos da lista?</b> Eles saem para todos os usuários, com a aparência salva.</p><div class="cpn-dois"><button type="button" class="btn btn-secondary" data-cpn="limpar-nao">Cancelar</button><button type="button" class="btn btn-secondary cpn-perigo" data-cpn="limpar-sim">Tirar todos</button></div>`
        : `<button type="button" class="btn btn-secondary cpn-perigo cpn-b" data-cpn="limpar">${bico('trash')}Tirar todos</button>`}` : '<p>Abra um imóvel no mapa e use <b>Marcar</b>.</p>'}</section>
    <section class="cpn-sec"><h3>${n === 1 ? 'O imóvel carregado' : `Os ${n.toLocaleString('pt-BR')} imóveis carregados`}</h3>
      <p>Consulta desmatamento e focos de cada um e marca todos, para o relatório em conjunto. Leva alguns minutos quando são muitos, e dá para cancelar.</p>
      <button type="button" class="btn btn-secondary cpn-b" data-cpn="lote"${n ? '' : ' disabled'}>Analisar e marcar todos</button></section>`
}
async function _cpnGravarMarcado(cod, extra) {
  const f = (_carFeatures || []).find(x => cpnCod(x) === cod) || (cod === _carAbertoCod ? _carAbertoFeat : null), p = f?.properties || {}, antes = _carMarcados.get(cod) || {}
  const linha = { cod_imovel: cod, area: parseFloat(p.area) || antes.area || null, municipio: p.municipio || antes.municipio || null, condicao: p.condicao || antes.condicao || null, ...(extra || {}), atualizado_em: new Date().toISOString() }
  const { error } = await db.from('car_marcados').upsert(linha, { onConflict: 'cod_imovel' })
  if (error) { toast('Não foi possível gravar: ' + error.message, 'error'); return false }
  _carMarcados.set(cod, { ...antes, ...linha })
  return true
}
function _cpnMarcadosMudou(cod) {
  if (cod) _atualizarLayerCAR(cod)
  _atualizarContadorPins(); _cpnRodape()
  if (_cpn.aba === 'ma') _cpnCorpo()
}
async function toggleMarcarCAR(btn) {
  const cod = _carAbertoCod; if (!cod) return
  const fim = btnEspera(btn), marcar = !_carMarcados.has(cod)
  const ok = marcar ? await _cpnGravarMarcado(cod) : await _cpnApagarMarcados([cod]); fim()
  if (ok) { _cpnMarcadosMudou(cod); toast(marcar ? 'Imóvel marcado.' : 'Imóvel desmarcado.', 'success'); cpnParte('car-det-panel', 'pe')?.querySelector('[data-cpn="marcar"]')?.focus() }
}
async function _cpnApagarMarcados(cods) {
  for (let i = 0; i < cods.length; i += 60) {       // os códigos vão no endereço do pedido, que tem tamanho máximo
    const lote = cods.slice(i, i + 60), { error } = await db.from('car_marcados').delete().in('cod_imovel', lote)
    if (error) { toast('Não foi possível desmarcar: ' + error.message, 'error'); return false }
    lote.forEach(c => { _carMarcados.delete(c); _atualizarLayerCAR(c) })
  }
  return true
}
function _atualizarContadorPins() { _cpnPor('car-pin-count-tab', String(_carMarcados.size)) }

function _atualizarLayerCAR(cod) {
  _carLayer?.eachLayer(l => { if (cpnCod(l.feature) === cod) l.setStyle(_estiloCAR(l.feature, false, _carSelecionado === l)) })
}
// Leva o mapa ao imóvel e abre o painel dele
function irParaCAR(cod) {
  let l = null
  _carLayer?.eachLayer(x => { if (!l && cpnCod(x.feature) === cod) l = x })
  if (!l) {
    const carregado = (_carFeatures || []).some(f => cpnCod(f) === cod)
    toast(carregado ? 'A situação deste imóvel está desmarcada no painel do CAR.' : 'Este imóvel não está carregado. Procure o código na busca do mapa.', 'warning'); return
  }
  cpnEnquadrar(l.getBounds(), 17, true)
  _selecionarCAR(l.feature, l)
}
// Enquadra no pedaço do mapa que está à vista: nem atrás da gaveta, nem atrás do painel (à direita; no celular, embaixo)
function cpnEnquadrar(limites, maxZoom = 17, comPainel = cpnAlgumAberto()) {
  const t = mapaL.getSize(), largo = window.matchMedia('(min-width: 769px)').matches
  let esq = largo && _cpnEl('wg')?.classList.contains('wg-aberta') ? 470 : largo ? 110 : 30
  let dir = largo && comPainel ? _cpnLarguraLer() + 40 : 40
  const baixo = !largo && comPainel ? Math.round(t.y * .66) + 20 : 60
  const leg = _cpnEl('mapa-legenda')?.offsetHeight > t.y * .3 ? _cpnEl('mapa-legenda').offsetWidth + 10 : 0      // legenda aberta também cobre
  if (largo && t.x - esq - dir - leg >= 260) dir += leg
  if (t.x - esq - dir < 220) esq = Math.max(30, t.x - dir - 220)       // janela estreita: melhor um pouco atrás da gaveta do que sem lugar
  try { mapaL.fitBounds(limites, { maxZoom, paddingTopLeft: [esq, 60], paddingBottomRight: [dir, Math.min(baixo, t.y - 160)] }) } catch (e) { }
}
const carEnquadrar = () => { if (_carLayer) cpnEnquadrar(_carLayer.getBounds()) }

// ── Vários de uma vez ───────────────────────────────────────────────────
let _analiseLoteCancel = false
async function analisarMarcarTodosCAR() {
  const feats = (_carFeatures || []).filter(f => cpnCod(f) && f.geometry)
  if (!feats.length) { toast('Nenhum imóvel do CAR carregado.', 'warning'); return }
  if (feats.length > 30 && !await sigucConfirmar({ titulo: `Analisar e marcar ${feats.length.toLocaleString('pt-BR')} imóveis?`, texto: 'O sistema consulta o PRODES, as autorizações e os focos de cada um. Pode levar alguns minutos, e dá para cancelar no meio.', ok: 'Começar' })) return
  _analiseLoteCancel = false
  cpnProgresso(feats.length, 'Analisando os imóveis', 'Desmatamento, autorizações e focos de cada um.')
  const feitos = [], fila = feats.slice()
  let falhas = 0
  await Promise.all(Array.from({ length: Math.min(3, feats.length) }, async () => {
    while (fila.length && !_analiseLoteCancel) {
      const f = fila.shift()
      try { const [, a] = await Promise.all([cpnDiagnostico(f), cpnAnalise(f)]); if (a.erro || a.parcial) falhas++ } catch (e) { falhas++; console.warn('[car] lote', e) }
      feitos.push(f); cpnProgressoAndar(feitos.length, feats.length)
    }
  }))
  if (feitos.length) await _marcarTodosCAR(feitos)
  cpnProgressoFim()
  const f = falhas ? ` Em ${falhas}, parte da consulta falhou e será refeita no relatório.` : ''
  if (_analiseLoteCancel) toast(`Cancelado: ${feitos.length} de ${feats.length} já foram analisados e marcados.${f}`, 'warning')
  else toast(`${cpnPlural(feitos.length, 'imóvel analisado e marcado', 'imóveis analisados e marcados')}.${f}`, falhas ? 'warning' : 'success')
}
async function _marcarTodosCAR(feats) {
  const linhas = feats.filter(f => !_carMarcados.has(cpnCod(f))).map(f => ({ cod_imovel: cpnCod(f), area: parseFloat(f.properties.area) || null, municipio: f.properties.municipio || null, condicao: f.properties.condicao || null, atualizado_em: new Date().toISOString() }))
  if (linhas.length) {
    const { error } = await db.from('car_marcados').upsert(linhas, { onConflict: 'cod_imovel' })
    if (error) { toast('Não foi possível marcar os imóveis: ' + error.message, 'error'); return }
    linhas.forEach(r => _carMarcados.set(r.cod_imovel, r))
  }
  _cpnMarcadosMudou()
}
// Janela de andamento, usada também pela análise das zonas e pelo relatório de vários imóveis
function cpnProgresso(total, titulo, texto) {
  cpnProgressoFim()
  const el = document.createElement('div')
  el.id = 'analise-prog-overlay'; el.className = 'modal-overlay mesa-ov aberto cpn-prog'; el.dataset.esc = 'nao'
  el.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cpn-prog-t"><h2 id="cpn-prog-t">${cpnEsc(titulo)}</h2><p>${cpnEsc(texto)}</p>
    <div class="cpn-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0" aria-label="${cpnEsc(titulo)}"><i style="width:0"></i></div>
    <div class="cpn-prog-pe"><span id="cpn-prog-n" role="status">0 de ${total.toLocaleString('pt-BR')}</span><button type="button" class="btn btn-secondary">Cancelar</button></div></div>`
  const b = el.querySelector('button')
  b.addEventListener('click', () => { _analiseLoteCancel = true; b.disabled = true; b.textContent = 'Cancelando' })
  document.body.appendChild(el)
}
function cpnProgressoAndar(n, total) {
  const el = _cpnEl('analise-prog-overlay'); if (!el) return
  el.querySelector('.cpn-bar').setAttribute('aria-valuenow', n)
  el.querySelector('.cpn-bar i').style.width = (total ? n / total * 100 : 0) + '%'
  _cpnPor('cpn-prog-n', `${n.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`)
}
function cpnProgressoFim() { _cpnEl('analise-prog-overlay')?.remove() }

// ── Cliques do painel ───────────────────────────────────────────────────
async function _cpnClique(ev) {
  const b = ev.target.closest('[data-cpn]'); if (!b || b.disabled) return
  const v = b.dataset.v
  switch (b.dataset.cpn) {
    case 'fechar': fecharDetalhesCAR(); break
    case 'copiar': try { await navigator.clipboard.writeText(_carAbertoCod); toast('Código do CAR copiado.', 'success') } catch (e) { toast('O navegador não deixou copiar. Selecione o código e copie.', 'warning') } break
    case 'aba': cpnAba(v); break
    case 'ir': irParaCAR(v); break
    case 'todos': _cpn.todos = true; _cpnTrocar('cpn-ov', cpnVizinhosHTML(_cpn.sobre || [], true)); break
    case 'titular': _cpnTrocar('cpn-tit', _cpnEspera(3)); _cpnTitular(_carAbertoCod); break
    case 'analisar': _cpnCorpo(true); break
    case 'embargos': { const cod = _carAbertoCod; _cpnTrocar('cpn-emb', _cpnEspera(2)); cpnEmbargos(_carAbertoFeat).then(r => { if (_cpnVale(cod, 'an')) _cpnTrocar('cpn-emb', cpnEmbargosHTML(r)) }); break }
    case 'camada': _cpnCamada(v, b); break
    case 'marcar': toggleMarcarCAR(b); break
    case 'desmarcar': if (await _cpnApagarMarcados([v])) { _cpnMarcadosMudou(); toast('Imóvel desmarcado.', 'success') } break
    case 'limpar': _cpn.perguntando = true; _cpnCorpo(); document.querySelector('[data-cpn="limpar-nao"]')?.focus(); break
    case 'limpar-nao': _cpn.perguntando = false; _cpnCorpo(); break
    case 'limpar-sim': { const fim = btnEspera(b), ok = await _cpnApagarMarcados([..._carMarcados.keys()]); fim(); _cpn.perguntando = false; _cpnMarcadosMudou(); if (ok) toast('A lista de marcados está vazia.', 'success'); break }
    case 'lote': analisarMarcarTodosCAR(); break
    case 'relatorio': abrirModalRelatorio(v); break
    case 'repetir': _cpnRepetir(); break
    case 'ap-salvar': _cpnSalvarAparencia(b); break
    case 'ap-padrao': _cpnAparenciaPadrao(b); break
  }
}
