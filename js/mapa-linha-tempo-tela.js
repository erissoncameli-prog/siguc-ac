// ── SIGUC-AC · Mapa das UCs — Linha do Tempo ────────────────────────
// Um cartão embaixo do mapa: a régua anda por ano (desde 2001) ou por dia, e o mapa mostra a imagem de satélite, o
// desmatamento e os focos daquele momento. As barras mostram a série inteira; o ano ou dia escolhido fica em cor cheia.
//
// - O que dizer de cada ano e dia: js/mapa-linha-tempo.js (funções puras). Endereço das imagens: js/mapa-camadas.js.
// - Focos do ano vêm TODOS, somados em quadrados de 5 km (mapa_focos_ano, migration 478); de perto (TL_ZOOM_PONTOS), um por
//   um. Antes o mapa desenhava só os primeiros 1.000 do ano, sem dizer.
// - A imagem anterior só sai quando a nova chega, e a reprodução espera a imagem do passo.
// - O que ela desenha entra no catálogo como 'temporaria': vai para a legenda e para a folha impressa.
// - Desmatamento e focos nunca são somados nem dividem o mesmo gráfico: período e unidade diferentes.

const TL_ANO_MIN = 2001, TL_ANO_MAX = +new Date().toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' }).slice(0, 4)      // o ano no Acre
const TL_COR = { prodes: '#dc2626', focos: '#EA580C', deter: '#166534' }      // no mapa; as barras seguem css/mapa-linha-tempo.css
const TL_S2_ANO_MIN = 2017        // antes disso, o mosaico anual do INPE
const TL_ZOOM_PONTOS = 12         // daqui para perto, os focos do ano saem um por um
const TL_POS = 'siguc_tl_pos'

let _tlAberta = false             // lido por js/mapa-alertas-tema.js: com a linha do tempo aberta, quem desenha é ela
const _tl = {
  el: null, modo: 'anos', ano: TL_ANO_MAX, dia: null, dias: 30, faixa: null, i: 0, serie: [],
  liga: { desmat: true, focos: true }, vagas: { imagem: {}, prodes: {} }, focosL: null, deterL: null,
  rotulo: null, imagem: '', aviso: [], erroDias: false, vez: 0, deb: null, tocando: 0, desenho: Promise.resolve(),
  resumo: null, parcial: null, erroResumo: {}, focosAno: {}, doDia: {}, vista: null, mes: {},
}
const _tlEl = id => document.getElementById(id)
const _tlPausa = ms => new Promise(ok => setTimeout(ok, ms))

// ── Cartão ──────────────────────────────────────────────────────────────
function _tlMontar() {
  if (_tl.el) return
  const el = _tl.el = _tlEl('timeline-bar')
  const linha = (k, nome) => `<div class="tl-linha tl-${k}">
      <div class="tl-info"><label class="ctm-chk"><input type="checkbox" checked data-tl-liga="${k}"><span>${nome}</span></label><b id="tl-n-${k}">—</b><small id="tl-d-${k}"></small></div>
      <div class="tl-graf" data-tl-graf="${k}" aria-hidden="true"><div id="tl-g-${k}"></div></div></div>`
  el.innerHTML = `<div class="tl-in">
    <header class="tl-cab" title="Arraste para mudar de lugar. Dois cliques e ela volta.">
      <span class="tl-pega">${bico('grip')}</span>
      <button type="button" class="tl-play" id="tl-play" aria-label="Reproduzir" title="Reproduzir"></button>
      <strong id="tl-val"></strong><span class="tl-gira" id="tl-gira" hidden></span>
      <div class="ctm-ops tl-modo" role="radiogroup" aria-label="A régua anda por">
        <label><input type="radio" name="tl-modo" id="tl-m-anos" value="anos" checked><span>Anos</span></label>
        <label><input type="radio" name="tl-modo" id="tl-m-dias" value="dias"><span>Dias</span></label></div>
      <select class="form-control" id="tl-mes" aria-label="Mês da imagem" hidden></select>
      <select class="form-control" id="tl-periodo" aria-label="Período" hidden>${[7, 15, 30, 60, 90].map(n => `<option value="${n}"${n === 30 ? ' selected' : ''}>Últimos ${n} dias</option>`).join('')}<option value="datas">Escolher datas</option></select>
      <span class="tl-esp"></span>
      <select class="form-control" id="tl-vel" aria-label="Velocidade da reprodução" title="Velocidade da reprodução"><option value="2200">Devagar</option><option value="1200" selected>Velocidade normal</option><option value="600">Rápido</option></select>
      <button type="button" class="wg-btn-ic" id="tl-recolher" aria-expanded="true" aria-controls="tl-corpo"></button>
      <button type="button" class="wg-btn-ic" id="tl-fechar" title="Fechar" aria-label="Fechar a linha do tempo">${bico('x')}</button>
    </header>
    <div class="tl-datas" id="tl-datas" hidden><label>De <input type="date" class="form-control" id="tl-ini" min="${TL_ANO_MIN}-07-01"></label><label>a <input type="date" class="form-control" id="tl-fim" min="${TL_ANO_MIN}-07-01"></label><span class="cpn-er" id="tl-datas-er" role="alert"></span></div>
    <div id="tl-corpo">${linha('desmat', 'Desmatamento')}${linha('focos', 'Focos de calor')}</div>
    <div class="tl-regua"><input type="range" id="tl-slider" min="0" max="1" value="1"><div class="tl-marcas" id="tl-marcas" aria-hidden="true"></div></div>
    <p class="tl-nota" id="tl-stat"></p></div>`
  L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el)
  el.addEventListener('change', e => {
    const t = e.target
    if (t.name === 'tl-modo') tlSetModo(t.value)
    else if (t.dataset.tlLiga) tlLigar(t.dataset.tlLiga, t.checked)
    else if (t.id === 'tl-periodo') t.value === 'datas' ? _tlPedirDatas() : tlSetDias(+t.value)
    else if (t.id === 'tl-ini' || t.id === 'tl-fim') tlCustomRange()
    else if (t.id === 'tl-mes') { _tl.mes[_tl.ano] = t.value; _tlIr() }
  })
  el.addEventListener('click', e => {
    const b = e.target.closest('button'), g = e.target.closest('[data-tl-graf]')
    if (b) return { 'tl-play': tlTogglePlay, 'tl-fechar': () => { toggleTimeline(); _tlEl('tl-fab')?.focus() }, 'tl-recolher': _tlRecolher }[b.id]?.()
    if (!g || _tl.serie.length < 2) return
    const r = g.firstElementChild.getBoundingClientRect(), ult = _tl.serie.length - 1
    tlParar(); _tlIr(Math.max(0, Math.min(ult, Math.round((e.clientX - r.left) / r.width * ult))))
  })
  _tlEl('tl-slider').addEventListener('input', () => { tlParar(); tlOnSlide() })
  _tlPlayIc(); _tlRecolher(false)
  _tlArrastar(el)
  // o crédito das imagens muda de largura quando a imagem troca
  const ro = new ResizeObserver(_tlMedir), credito = document.querySelector('#mapa .leaflet-control-attribution')
  ro.observe(el); if (credito) ro.observe(credito)
}

function toggleTimeline() {
  _tlAberta = !_tlAberta
  _tlMontar()
  _tl.el.hidden = !_tlAberta
  const fab = _tlEl('tl-fab'); fab?.classList.toggle('ativo', _tlAberta); fab?.setAttribute('aria-pressed', _tlAberta)
  _tlEl('wg')?.classList.toggle('tl-aberta', _tlAberta)
  if (_tlAberta) {
    if (typeof cmpAtivo === 'function' && cmpAtivo()) cmpSair()      // a comparação ocupa o mesmo lugar e cobre a imagem
    if (_focosNrtLayer) { mapaL.removeLayer(_focosNrtLayer); _focosNrtLayer = null }
    if (_alertasLayer) { mapaL.removeLayer(_alertasLayer); _alertasLayer = null }
    if (!mapaL.getPane('tlPane')) { mapaL.createPane('tlPane').style.zIndex = 455; _tl.svg = L.svg({ pane: 'tlPane' }) }      // acima dos imóveis do CAR (450), que receberiam o clique
    mapaL.on('moveend', _tlMoveu)
    _tlAplicarPos(); tlSetModo(_tl.modo)
  } else {
    tlParar(); clearTimeout(_tl.deb); _tl.vez++; mapaL.off('moveend', _tlMoveu); _tlLimpar()
    if (_alertasAtivo) { renderAlertasMapa(); renderFocosMapa() }
  }
  _autoCtrl()
  _atualizarLegendaMapa()
}
function _tlLimpar() {
  Object.values(_tl.vagas).forEach(v => { [v.atual, v.nova].forEach(l => { v.nova = null; if (l) mapaL.removeLayer(l) }); v.atual = null; v.chave = '' })
  _tlTirar('focosL'); _tlTirar('deterL')
  _tl.rotulo = null; _tl.vista = null
}
const _tlTirar = k => { if (_tl[k]) { mapaL.removeLayer(_tl[k]); _tl[k] = null } }

function _tlRecolher(v) {
  const fechado = typeof v === 'boolean' ? v : !_tl.el.classList.contains('tl-recolhida'), b = _tlEl('tl-recolher')
  _tl.el.classList.toggle('tl-recolhida', fechado)
  b.innerHTML = bico(fechado ? 'chevron-up' : 'chevron-down'); b.title = fechado ? 'Mostrar os números' : 'Recolher'
  b.setAttribute('aria-expanded', !fechado); b.setAttribute('aria-label', fechado ? 'Mostrar os números da linha do tempo' : 'Recolher a linha do tempo')
}

// ── O que está ligado, o modo e o período ───────────────────────────────
function tlLigar(k, on) { _tl.liga[k] = on; _tlPintar(); _tlIr() }

async function tlSetModo(m) {
  tlParar()
  _tl.modo = m === 'dias' ? 'dias' : 'anos'
  _tlEl('tl-m-anos').checked = _tl.modo === 'anos'; _tlEl('tl-m-dias').checked = _tl.modo === 'dias'
  _tl.el.querySelector('.tl-in').classList.toggle('tl-dias', _tl.modo === 'dias')      // dentro do cartão: regra de @container só vale para descendente
  _tlEl('tl-periodo').hidden = _tl.modo !== 'dias'; _tlEl('tl-mes').hidden = true
  _tlEl('tl-datas').hidden = _tl.modo !== 'dias' || _tlEl('tl-periodo').value !== 'datas'
  const vez = _tl.cargaVez = (_tl.cargaVez || 0) + 1, vale = () => vez === _tl.cargaVez && _tlAberta
  if (_tl.modo === 'anos') {
    _tl.erroDias = false
    _tlSerie(tlSerieAnos(TL_ANO_MIN, TL_ANO_MAX, _tlTotais()), _tl.ano)
    if (!_tl.resumo) { const r = await _tlCarregarResumo(); if (vale()) _tlSerie(tlSerieAnos(TL_ANO_MIN, TL_ANO_MAX, r), _tl.ano) }
    return
  }
  const { de, ate } = _tlFaixa()
  _tl.esperando = true
  _tlSerie(tlSerieDias(de, ate), _tl.dia && _tl.dia >= de && _tl.dia <= ate ? _tl.dia : ate > mapaNasaUltimoDia() && de < ate ? mapaNasaUltimoDia() : ate)       // abre no último dia com foto
  const { data, error } = await db.rpc('mapa_tempo_dias', { p_de: de, p_ate: ate })
  if (!vale()) return
  _tl.esperando = false; _tl.erroDias = !!error || !Array.isArray(data)
  if (error) console.warn('[linha do tempo] dias:', error.message)
  _tlSerie(tlSerieDias(de, ate, _tl.erroDias ? null : data), _tl.dia)
}
function _tlFaixa() {
  if (_tl.faixa) return _tl.faixa
  const hoje = Date.now()
  return { de: altDia(hoje - _tl.dias * 864e5), ate: altDia(hoje) }
}
function tlSetDias(n) { _tl.dias = n; _tl.faixa = null; _tlEl('tl-periodo').value = String(n); if (_tl.modo === 'dias') tlSetModo('dias') }
function _tlPedirDatas() {
  const { de, ate } = _tlFaixa(), hoje = altDia(Date.now())
  ;[['tl-ini', de], ['tl-fim', ate]].forEach(([id, v]) => { const c = _tlEl(id); c.max = hoje; c.value = v })
  _tlEl('tl-datas').hidden = false; _tlEl('tl-datas-er').textContent = ''; _tlEl('tl-ini').focus()
}
function tlCustomRange() {
  const de = _tlEl('tl-ini').value, ate = _tlEl('tl-fim').value, er = _tlEl('tl-datas-er'), hoje = altDia(Date.now())
  er.textContent = !de || !ate ? 'Preencha as duas datas.' : de > ate ? 'A primeira data vem depois da segunda.' : ate > hoje ? 'A segunda data ainda não chegou.'
    : de < `${TL_ANO_MIN}-07-01` ? `Há dados desde 07/${TL_ANO_MIN}.` : (Date.parse(ate) - Date.parse(de)) / 864e5 > 366 ? 'Escolha um período de até um ano.' : ''
  if (er.textContent) return
  _tl.faixa = { de, ate }; tlSetModo('dias')
}

// Série nova na régua, já no ano ou dia pedido
function _tlSerie(serie, chave) {
  _tl.serie = serie
  const s = _tlEl('tl-slider'), i = serie.findIndex(x => x.chave === chave)
  s.max = Math.max(serie.length - 1, 0); s.setAttribute('aria-label', _tl.modo === 'anos' ? 'Ano' : 'Dia')
  const ler = campo => x => { const d = _tlDescrever(x)[campo]; return cpnEsc(`${x.rotulo}: ${d.n == null ? 'sem dado. ' + d.detalhe : campo === 'desmat' ? d.texto : d.texto + (d.n === 1 ? ' foco' : ' focos')}`) }
  ;['desmat', 'focos'].forEach(k => { _tlEl('tl-g-' + k).innerHTML = tlBarrasHTML(serie, k, ler(k)) })
  const corte = _tl.modo === 'anos' ? serie.findIndex(x => !x.antigo) : -1
  if (corte > 0) _tlEl('tl-g-focos').insertAdjacentElement('beforeend', Object.assign(document.createElement('span'), { className: 'tl-corte', style: `left:${((corte - .5) / (serie.length - 1) * 100).toFixed(3)}%` }))
  _tlEl('tl-marcas').innerHTML = tlMarcas(serie, _tl.modo).map(m => `<span style="left:${serie.length > 1 ? (m.i / (serie.length - 1) * 100).toFixed(3) : 50}%">${m.texto}</span>`).join('')
  _tlIr(i < 0 ? serie.length - 1 : i)
}
function _tlIr(i) { if (i != null) _tlEl('tl-slider').value = i; tlOnSlide() }

const _tlTotais = () => _tl.resumo || _tl.parcial
const _tlDescrever = s => _tl.modo === 'anos'
  ? tlDescreverAno(s.chave, _tlTotais()?.focos?.[s.chave], _tlTotais()?.prodes?.[s.chave], { erroFocos: _tl.erroResumo.focos, erroProdes: _tl.erroResumo.prodes })
  : tlDescreverDia(s, { erro: _tl.erroDias })

// A régua andou: números na hora, mapa logo depois
function tlOnSlide() {
  _tl.i = +_tlEl('tl-slider').value
  const s = _tl.serie[_tl.i]; if (!s) return
  _tl[_tl.modo === 'anos' ? 'ano' : 'dia'] = s.chave
  _tlPintar()
  clearTimeout(_tl.deb)
  _tl.deb = setTimeout(() => { _tl.desenho = _tlDesenhar() }, _tl.tocando ? 0 : 170)
}

function _tlPintar() {
  const s = _tl.serie[_tl.i]; if (!s || !_tl.el) return
  const d = _tlDescrever(s), espera = _tl.modo === 'anos' ? !_tlTotais() : _tl.esperando
  _tlEl('tl-val').textContent = s.rotulo
  ;['desmat', 'focos'].forEach(k => {
    const on = _tl.liga[k], linha = _tl.el.querySelector('.tl-' + k)
    linha.classList.toggle('tl-off', !on)
    _tlEl('tl-n-' + k).textContent = espera ? '' : d[k].texto; _tlEl('tl-d-' + k).textContent = espera ? 'Buscando…' : d[k].detalhe
    const g = _tlEl('tl-g-' + k); g.querySelector('.tl-sel')?.classList.remove('tl-sel'); g.children[_tl.i]?.classList.add('tl-sel')
  })
  const fala = k => _tl.liga[k] ? [`${k === 'desmat' ? 'desmatamento' : 'focos de calor'} ${d[k].n == null ? 'sem dado' : d[k].texto}`] : []
  _tlEl('tl-slider').setAttribute('aria-valuetext', [s.rotulo, ...(espera ? [] : [...fala('desmat'), ...fala('focos')])].join(', '))
  _tlNota(d)
}
function _tlNota(d) {
  const t = [...d.avisos, ..._tl.aviso]
  if (_tl.modo === 'anos' && _tl.liga.focos && d.focos.n && !_tl.aviso.length) t.push(_tl.vista ? 'Focos um por um.' : 'Cada ponto soma os focos de um quadrado de 5 km: aproxime para ver um por um.')
  if (_tl.imagem) t.push(_tl.imagem)
  _tlEl('tl-stat').textContent = t.join(' ')
}

// ── Mapa ────────────────────────────────────────────────────────────────
async function _tlDesenhar() {
  const vez = ++_tl.vez, vale = () => _tlAberta && vez === _tl.vez, anos = _tl.modo === 'anos'
  const gira = setTimeout(() => { if (vale()) _tlEl('tl-gira').hidden = false }, 350)
  _tl.aviso = []
  const imagem = anos ? _tlImagemAno(_tl.ano, vale) : _tlImagemDia(_tl.dia)
  const prodes = _tlTrocar('prodes', anos && _tl.liga.desmat && _tl.ano >= TL_PRODES_DESDE ? 'p' + _tl.ano : '', 160, () => mapaProdesLayer(L, { ano: _tl.ano, opacidade: 90, cor: TL_COR.prodes }))
  await Promise.all([imagem, prodes, anos ? _tlFocosDoAno(vale) : _tlDesenharDia(vale)])
  clearTimeout(gira)
  if (!vale()) return
  _tlEl('tl-gira').hidden = true
  _tlPintar(); _atualizarLegendaMapa()
}

// Troca sem piscar: a imagem anterior só sai quando a nova chega (ou em 6 s). `chave` vazia = tirar
function _tlTrocar(vaga, chave, z, criar) {
  const v = _tl.vagas[vaga]
  if (v.chave === chave) return v.pronta || Promise.resolve()
  v.chave = chave
  const sobra = v.nova; v.nova = null; if (sobra) mapaL.removeLayer(sobra)
  if (!chave) { if (v.atual) mapaL.removeLayer(v.atual); v.atual = null; return (v.pronta = Promise.resolve()) }
  const nova = v.nova = criar()
  return (v.pronta = new Promise(ok => {
    const fim = () => {
      clearTimeout(t); nova.off('load', fim); nova.off('remove', fim)
      if (v.nova === nova) { if (v.atual) mapaL.removeLayer(v.atual); v.atual = nova; v.nova = null; nova.setZIndex(z) }
      ok()
    }
    const t = setTimeout(fim, 6000)
    nova.on('load', fim); nova.on('remove', fim)
    nova.addTo(mapaL); nova.setZIndex(z + 1)
  }))
}
const _tlCamada = vaga => _tl.vagas[vaga].nova || _tl.vagas[vaga].atual || null
function _tlImagem(rotulo, frase) { _tl.rotulo = rotulo; _tl.imagem = frase; _tlPintar(); _atualizarLegendaMapa() }

// Planet, se a conta tiver os mosaicos; Sentinel-2 da época seca (2017 em diante); antes, o mosaico anual do INPE. A foto de
// um dia não representa um ano: nos anos antigos ela sai com faixa preta e fumaça sobre o Acre.
async function _tlImagemAno(ano, vale) {
  const lista = (await _tlMosaicosPorAno())?.[ano]
  if (!vale()) return
  _tlMeses(ano, lista)
  if (lista?.length) {
    const m = lista.find(x => x.name === _tl.mes[ano]) || _tlEscolherMosaico(lista)
    _tlEl('tl-mes').value = m.name
    _tlImagem(`Planet · ${m.label} · 5 m`, `Imagem Planet de ${m.label}, 5 m.`)
    return _tlTrocar('imagem', 'planet' + m.name, 140, () => mapaPlanetLayer(L, m.name, 100))
  }
  if (ano >= TL_S2_ANO_MIN) {
    _tlImagem(`Sentinel-2 · época seca de ${ano} · 10 m`, `Imagem Sentinel-2 da época seca de ${ano}, 10 m.`)
    return _tlTrocar('imagem', 's2' + ano, 140, () => mapaSentinelLayer(L, { ano, opacidade: 100 }))
  }
  _tlImagem(`Mosaico do INPE · ${ano} · 30 m`, 'Imagem do INPE em cor falsa: verde é vegetação, rosa é área aberta. O tom muda a cada ano.')
  return _tlTrocar('imagem', 'inpe' + ano, 140, () => mapaInpeMosaicoLayer(L, { ano, opacidade: 100 }))
}
function _tlImagemDia(dia) {
  if (dia > mapaNasaUltimoDia()) { _tlImagem(null, 'A foto de hoje ainda não saiu.'); return _tlTrocar('imagem', '') }
  _tlImagem(null, 'Foto do dia da NASA, 250 m: nuvem sai branca, fumaça sai cinza.')
  return _tlTrocar('imagem', 'nasa' + dia, 140, () => {
    const c = mapaNasaLayer(L, { produto: 'cor', dia, opacidade: 100 })
    c.on('nasa', e => { if (_tlCamada('imagem') === c) _tlImagem(e.satelite ? `NASA ${e.satelite} · ${tlDiaBR(dia)}` : null, e.satelite ? 'Foto do dia da NASA, 250 m: nuvem sai branca, fumaça sai cinza.' : 'A NASA não tem imagem deste dia ou não respondeu.') })
    return c
  })
}
async function _tlMosaicosPorAno() {
  const info = await _planetCarregarMosaicos()
  if (!info?.disponivel || !info.mosaicos?.length) return null
  const porAno = {}
  info.mosaicos.forEach(m => { const ano = parseInt((m.data || '').slice(0, 4), 10); if (ano) (porAno[ano] = porAno[ano] || []).push(m) })
  Object.values(porAno).forEach(l => l.sort((a, b) => a.data.localeCompare(b.data)))
  return porAno
}
// O da época seca (jun a set), com menos nuvem; sem ele, o mais novo do ano
function _tlEscolherMosaico(lista) { return lista.filter(m => { const mm = +m.data.slice(5, 7); return mm >= 6 && mm <= 9 }).pop() || lista[lista.length - 1] }
function _tlMeses(ano, lista) {
  const s = _tlEl('tl-mes'); s.hidden = !(lista?.length > 1)
  if (!s.hidden) s.innerHTML = lista.map(m => `<option value="${cpnEsc(m.name)}">${cpnEsc(m.label)}</option>`).join('')
}

// ── Focos do ano ────────────────────────────────────────────────────────
function _tlFocosAno(ano) {
  return _tl.focosAno[ano] ||= (async () => {
    const { data, error } = await db.rpc('mapa_focos_ano', { p_ano: ano })
    if (error || !data) { console.warn('[linha do tempo] focos do ano:', error?.message); delete _tl.focosAno[ano]; return null }
    return data
  })()
}
// Área do ponto = nº de focos, na mesma escala em todos os anos. De longe os quadrados quase se encostam (5 km ≈ 4 px no
// zoom 7): ponto maior que isso vira um tapete que esconde o desmatamento e a imagem
const _tlRaio = n => Math.min(Math.max(.8, .34 * Math.sqrt(n)) * 1.55 ** (mapaL.getZoom() - 7), 24)
const _tlBorda = () => ({ stroke: mapaL.getZoom() >= 9 })
const _tlCirculo = (lat, lon, raio, o) => L.circleMarker([lat, lon], { pane: 'tlPane', renderer: _tl.svg, radius: raio, color: '#fff', weight: .8, fillColor: TL_COR.focos, fillOpacity: .8, raioMinFolha: .15, ...o })

async function _tlFocosDoAno(vale) {
  _tlTirar('deterL')
  const ano = _tl.ano
  if (!_tl.liga.focos) { _tlTirar('focosL'); _tl.vista = null; return }
  if (_tl.tocando && ano < TL_ANO_MAX) _tlFocosAno(ano + 1)      // o passo seguinte já vem vindo
  if (await _tlPontosDaVista(ano, vale) || !vale()) return
  const d = await _tlFocosAno(ano)
  if (!vale()) return
  _tlTirar('focosL'); _tl.vista = null
  if (!d) { _tl.aviso.push('Os focos não carregaram no mapa.'); return }
  _tl.focosL = L.featureGroup(d.quadras.map(([lat, lon, n]) => Object.assign(_tlCirculo(lat, lon, _tlRaio(n), _tlBorda()), { _tlN: n })))
    .bindPopup(l => `<div class="camada-popup alp-balao"><div class="cp-layer"><h3>${cpnPlural(l._tlN, 'foco', 'focos')} de calor</h3><p>Em ${ano}, num quadrado de 5 km</p><div class="cp-row">Aproxime o mapa para ver um por um.</div></div></div>`, { maxWidth: 250 }).addTo(mapaL)
}
// De perto: os focos daquele pedaço, um por um, com dia e satélite. Devolve true se desenhou
async function _tlPontosDaVista(ano, vale) {
  if (mapaL.getZoom() < TL_ZOOM_PONTOS) return false
  const v = mapaL.getBounds()
  if (_tl.vista?.ano === ano && _tl.vista.b.contains(v) && _tl.focosL) return true
  const b = v.pad(.25)
  const { data, error } = await _buscarTudo(() => db.from('vw_focos_linha_tempo').select('lat,lon,source,frp,acq_date').eq('ano', ano).gte('lat', b.getSouth()).lte('lat', b.getNorth()).gte('lon', b.getWest()).lte('lon', b.getEast()).order('acq_date').order('lat').order('lon'))
  if (!vale()) return true
  if (error) { console.warn('[linha do tempo] focos de perto:', error.message); return false }
  _tlTirar('focosL'); _tl.vista = { ano, b }
  const linha = (r, t) => t ? `<div class="cp-row"><strong>${r}</strong><span>${cpnEsc(t)}</span></div>` : ''
  _tl.focosL = L.featureGroup(data.map(f => Object.assign(_tlCirculo(f.lat, f.lon, 6), { _tlF: f })))
    .bindPopup(l => { const f = l._tlF; return `<div class="camada-popup alp-balao"><div class="cp-layer"><h3>Foco de calor</h3><p>${tlDiaBR(f.acq_date)}</p>${linha('Satélite', /VIIRS/i.test(f.source || '') ? 'VIIRS' : 'MODIS')}${linha('Força', f.frp == null ? '' : cpnN1(f.frp) + ' MW')}${linha('Ponto', `${Number(f.lat).toFixed(5)}, ${Number(f.lon).toFixed(5)}`)}</div></div>` }, { maxWidth: 250 }).addTo(mapaL)
  return true
}
function _tlMoveu() {
  if (_tl.modo !== 'anos' || !_tl.liga.focos) return
  const perto = mapaL.getZoom() >= TL_ZOOM_PONTOS
  if (perto ? !(_tl.vista && _tl.vista.b.contains(mapaL.getBounds())) : !!_tl.vista) { clearTimeout(_tl.deb); _tl.deb = setTimeout(() => { _tl.desenho = _tlDesenhar() }, 250) }
  else if (!perto && _tl.focosL) { const b = _tlBorda(); _tl.focosL.eachLayer(c => { c.setStyle(b); c.setRadius(_tlRaio(c._tlN)) }) }
}

// ── Focos e alertas do dia ──────────────────────────────────────────────
// Pedidos ao banco para aquele dia (do Acre): o painel de Alertas só guarda o período dele. null = não veio ou não existe
async function _tlDoDia(dia) {
  if (_tl.doDia[dia]) return _tl.doDia[dia]
  await _geoPrepararRecorte()
  const de = Date.parse(dia + 'T05:00:00Z'), iso = ms => new Date(ms).toISOString(), md = dia.slice(5)      // meia-noite do Acre (UTC-5)
  const semFoco = dia < TL_FOCO_DIA_DESDE && (md < '07-01' || md > '11-04')
  const [f, d] = await Promise.all([
    semFoco ? { data: null } : dia < TL_FOCO_DIA_DESDE
      ? _buscarTudo(() => db.from('vw_focos_linha_tempo').select('lat,lon,source,frp,acq_date').eq('ano', +dia.slice(0, 4)).eq('acq_date', dia).order('lat').order('lon'))
      : _buscarTudo(() => db.from('focos_calor').select('id,lat,lon,data_hora,satelite,fonte,frp,confianca').eq('fonte', 'FIRMS').gte('data_hora', iso(de)).lt('data_hora', iso(de + 864e5)).order('id')),
    dia < TL_DETER_DESDE ? { data: null } : _buscarTudo(() => db.from('alertas_ambientais').select('id,tipo,severidade,fonte,uc_id,uc_nome,area_ha,data_referencia,geom').eq('fonte', 'DETER').eq('ativo', true).eq('tipo', 'desmatamento').eq('data_referencia', dia).order('id')),
  ])
  const focos = f.data && (dia < TL_FOCO_DIA_DESDE ? f.data : f.data.filter(cpnFocoDaSerie)).filter(x => geoNoAcre(x.lat, x.lon))
  if (d.data) geoClassificar(d.data, a => geoLatLngDeGeom(a.geom))
  const r = { focos, deter: d.data && d.data.filter(a => a._noAcre && a._lat && a._lng).map(a => ({ ...a, uc_nome: a.uc_nome || a._ucNome })), erro: { focos: !!f.error, deter: !!d.error } }
  if (!f.error && !d.error && dia < altDia(Date.now())) _tl.doDia[dia] = r
  return r
}
async function _tlDesenharDia(vale) {
  const dia = _tl.dia, r = await _tlDoDia(dia), s = _tl.serie[_tl.i]
  if (!vale()) return
  _tl.vista = null; _tlTirar('focosL'); _tlTirar('deterL')
  if (r.erro.focos && _tl.liga.focos) _tl.aviso.push('Os focos não carregaram no mapa.')
  if (r.erro.deter && _tl.liga.desmat) _tl.aviso.push('Os alertas de desmatamento não carregaram no mapa.')
  // a consulta do período falhou: os números deste dia saem do que veio para o mapa
  if (_tl.erroDias && s?.chave === dia) { s.focos = r.focos ? r.focos.length : null; s.alertas = r.deter ? r.deter.length : null; s.desmat = r.deter ? r.deter.reduce((t, a) => t + (Number(a.area_ha) || 0), 0) : null }
  if (_tl.liga.focos && r.focos?.length) {
    const muitos = r.focos.length > 400
    _tl.focosL = L.layerGroup(r.focos.map(f => {
      const c = { ...f, _ucNome: geoUCEm(Number(f.lat), Number(f.lon)) }
      const m = muitos ? _tlCirculo(f.lat, f.lon, 5) : L.marker([f.lat, f.lon], { icon: _focoFogoIcon(TL_COR.focos, r.focos.length <= 200), corFolha: TL_COR.focos })
      return m.bindPopup(() => f.data_hora ? altFocoBalaoHTML(c) : `<div class="camada-popup alp-balao"><div class="cp-layer"><h3>Foco de calor</h3><p>${tlDiaBR(f.acq_date)}</p><div class="cp-row"><strong>UC</strong><span>${cpnEsc(c._ucNome || 'Fora das UCs')}</span></div><div class="cp-row"><strong>Satélite</strong><span>${/VIIRS/i.test(f.source || '') ? 'VIIRS' : 'MODIS'}</span></div></div></div>`, { maxWidth: 250 })
    })).addTo(mapaL)
  }
  if (_tl.liga.desmat && r.deter?.length) _tl.deterL = L.layerGroup(r.deter.map(a => {
    const chave = `_alerta_${a.id}`; window[chave] = a
    return L.marker([a._lat, a._lng], { icon: _alertaMarkerIcon('desmatamento', a.severidade, r.deter.length <= 200), corFolha: TL_COR.deter }).bindPopup(alpBalaoHTML(a, chave), { maxWidth: 260 })
  })).addTo(mapaL)
}

// ── Totais por ano ──────────────────────────────────────────────────────
// Vêm do banco (migration 340), nunca de constante no código. O comparador também usa os anos do PRODES daqui
async function _tlCarregarResumo() {
  if (_tl.resumo) return _tl.resumo
  const [f, p] = await Promise.all([
    db.from('focos_resumo_ano').select('ano,focos,origem,periodo_ini,periodo_fim'),
    db.from('prodes_resumo_ano').select('ano,poligonos,area_ha'),
  ])
  _tl.erroResumo = { focos: !!f.error, prodes: !!p.error }
  if (f.error || p.error) console.warn('[linha do tempo] totais por ano:', f.error?.message, p.error?.message)
  const r = { focos: tlIndexarPorAno(f.data), prodes: tlIndexarPorAno(p.data) }
  if (!f.error && !p.error) _tl.resumo = r      // só guarda o que deu certo: a próxima abertura tenta de novo
  else _tl.parcial = r
  return r
}

// ── Reprodução ──────────────────────────────────────────────────────────
async function tlTogglePlay() {
  if (_tl.tocando) { tlParar(); return }
  const vez = _tl.tocando = Date.now(); _tlPlayIc()
  if (_tl.i >= _tl.serie.length - 1) _tlIr(0)
  while (_tl.tocando === vez) {
    await _tlPausa(60)      // o desenho deste passo começa no próximo instante
    await Promise.all([_tlPausa(+_tlEl('tl-vel').value), Promise.race([_tl.desenho, _tlPausa(8000)])])
    if (_tl.tocando !== vez) return
    if (_tl.i >= _tl.serie.length - 1) break      // chegou ao fim: para. Tocar de novo começa do início
    _tlIr(_tl.i + 1)
  }
  if (_tl.tocando === vez) tlParar()
}
function tlParar() { if (_tl.tocando) { _tl.tocando = 0; _tlPlayIc() } }
function _tlPlayIc() {
  const b = _tlEl('tl-play'), on = !!_tl.tocando; if (!b) return
  b.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${on ? '<rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/>' : '<polygon points="7 4 20 12 7 20"/>'}</svg>`
  b.title = on ? 'Parar' : 'Reproduzir'; b.setAttribute('aria-label', b.title)
}

// ── Lugar do cartão ─────────────────────────────────────────────────────
const _tlSoltavel = () => window.matchMedia('(min-width: 769px)').matches
function _tlAplicarPos(p) {
  const el = _tl.el, casa = _tlEl('mapa')
  if (!p) { try { p = JSON.parse(localStorage.getItem(TL_POS) || 'null') } catch (e) {} }
  const solta = !!p && _tlSoltavel()
  _tlEl('wg')?.classList.toggle('tl-solta', solta)
  el.style.left = solta ? Math.max(4, Math.min(p.x, casa.clientWidth - el.offsetWidth - 4)) + 'px' : ''
  el.style.top = solta ? Math.max(4, Math.min(p.y, casa.clientHeight - el.offsetHeight - 30)) + 'px' : ''
}
function _tlArrastar(el) {
  const cab = el.querySelector('.tl-cab'), guardar = v => { try { v ? localStorage.setItem(TL_POS, JSON.stringify(v)) : localStorage.removeItem(TL_POS) } catch (e) {} ; _prefsAgendarSalvamento() }
  let ini = null
  cab.addEventListener('pointerdown', e => {
    if (e.button || !_tlSoltavel() || e.target.closest('button, select, label, input')) return
    const r = el.getBoundingClientRect(), m = _tlEl('mapa').getBoundingClientRect()
    ini = { x: e.clientX, y: e.clientY, ox: r.left - m.left, oy: r.top - m.top, andou: false }
    cab.setPointerCapture(e.pointerId)
  })
  cab.addEventListener('pointermove', e => {
    if (!ini) return
    const dx = e.clientX - ini.x, dy = e.clientY - ini.y
    if (!ini.andou && Math.hypot(dx, dy) < 5) return
    ini.andou = true; _tlAplicarPos({ x: ini.ox + dx, y: ini.oy + dy })
  })
  const fim = () => { if (ini?.andou) guardar({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }); ini = null }
  cab.addEventListener('pointerup', fim); cab.addEventListener('pointercancel', fim)
  cab.addEventListener('dblclick', e => { if (!e.target.closest('button, select, label, input')) { guardar(null); _tlAplicarPos() } })
}
// A altura do cartão empurra a legenda e os controles de baixo do mapa (css/mapa-linha-tempo.css)
function _tlMedir() {
  const el = _tl.el, wg = _tlEl('wg'), casa = _tlEl('mapa'); if (!el || el.hidden || !wg) return
  wg.style.setProperty('--tl-h', Math.ceil(el.offsetHeight) + 'px')
  // só sobe o canto que o cartão cobriria (medido sem a subida de antes, que esconde parte do canto)
  wg.classList.remove('tl-sobe-left', 'tl-sobe-right')
  const r = el.getBoundingClientRect()
  ;['left', 'right'].forEach(lado => {
    const cobre = [...casa.querySelectorAll(`.leaflet-bottom.leaflet-${lado} > *`)].some(c => { const q = c.getBoundingClientRect(); return q.width && q.left < r.right + 6 && q.right > r.left - 6 })
    wg.classList.toggle('tl-sobe-' + lado, cobre)
  })
  if (wg.classList.contains('tl-solta')) _tlAplicarPos()
}

// ── Legenda e folha impressa ────────────────────────────────────────────
function tlMontarCatalogo() {
  const de = () => _tl.modo === 'anos' ? `de ${_tl.ano}` : `de ${tlDiaBR(_tl.dia)}`, base = { grupo: 'monitoramento', tipo: 'temporaria' }
  const med = (k, unidade) => { const s = _tl.serie[_tl.i]; return s?.[k] ? { valor: s[k], unidade } : {} }
  MapaCatalogo.registrarFamilia('tempo', () => !_tlAberta ? [] : [
    { ...base, id: 'tempo:imagem', nome: _tl.rotulo || 'Imagem', fonte: _tl.rotulo || null, ligada: () => !!(_tl.rotulo && _tlCamada('imagem')), ligar: on => { if (!on) toggleTimeline() }, camadas: () => [_tlCamada('imagem')],
      legenda: () => [{ simbolo: 'rect', cor: '#6B7280', opacidade: .7, label: _tl.rotulo, curto: _tl.rotulo.replace(/ · \d+ m$/, '').replace(' · ', ', ') }] },
    { ...base, id: 'tempo:prodes', nome: `Desmatamento ${de()}`, fonte: 'PRODES/INPE', consultar: true, ligada: () => !!_tlCamada('prodes') && !!_tl.serie[_tl.i]?.desmat, ligar: on => _tlLigarCaixa('desmat', on), camadas: () => [_tlCamada('prodes')],
      legenda: () => [{ simbolo: 'rect', cor: TL_COR.prodes, opacidade: .9, label: `Desmatamento ${de()}`, ...med('desmat', 'ha') }] },
    { ...base, id: 'tempo:deter', nome: `Desmatamento ${de()}`, fonte: 'DETER/INPE', ligada: () => !!_tl.deterL, ligar: on => _tlLigarCaixa('desmat', on), camadas: () => [_tl.deterL],
      legenda: () => [{ simbolo: 'circle', cor: TL_COR.deter, label: `Alertas de desmatamento ${de()}`, ...med('alertas', 'n') }] },
    { ...base, id: 'tempo:focos', nome: `Focos de calor ${de()}`, fonte: 'FIRMS/NASA', ligada: () => !!_tl.focosL, ligar: on => _tlLigarCaixa('focos', on), camadas: () => [_tl.focosL],
      legenda: () => [{ simbolo: 'circle', cor: TL_COR.focos, label: `Focos de calor ${de()}`, ...med('focos', 'n') }] },
  ], 0)
}
function _tlLigarCaixa(k, on) { const c = _tl.el.querySelector(`[data-tl-liga="${k}"]`); c.checked = !!on; tlLigar(k, !!on) }
