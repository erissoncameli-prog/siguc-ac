// ── CAR no Catálogo do Mapa das UCs · o painel da camada ────────────
// Prefixo `ctm`. Liga e desliga, escolhe a área, mostra ou esconde por situação e muda a aparência.
// Substitui a janela "Configurar", que escurecia o mapa justo quando se escolhia a cor. A carga dos
// imóveis segue em pages/mapa.html; o painel do imóvel, em js/mapa-car-painel.js.
//
// O painel da gaveta é refeito a cada abertura: tudo o que ele mostra sai das variáveis (ctmMontar),
// nunca do que estava marcado na tela. Carregar ANTES do script da página.

// Situação = a CONDIÇÃO que o SICAR informa. Fonte única de nome, cor e ordem (painel, legenda e desenho).
const CAR_SITUACOES = [
  { k: 'aguardando', nome: 'Aguardando análise', cor: '#d97706' },
  { k: 'analise', nome: 'Em análise', cor: '#2563eb' },
  { k: 'analisado', nome: 'Já analisado', cor: '#16a34a' },
  { k: 'cancelado', nome: 'Cancelado', cor: '#dc2626' },
  { k: 'outro', nome: 'Outra situação', cor: '#9ca3af' },
]
const CTM_CHAVE = 'siguc_car_aparencia'
const _ctmPadrao = () => ({ fillOpacity: .18, strokeWidth: 1.5, cores: Object.fromEntries(CAR_SITUACOES.map(s => [s.k, s.cor])) })

let _carGlobal = _ctmPadrao()                                          // aparência de todos os imóveis (a de um só fica no painel dele)
let _carStatusAtivos = new Set(CAR_SITUACOES.map(s => s.k))            // situações à vista
const _ctm = { ligado: false, onde: '', aviso: null }

// "Analisado, aguardando regularização" já passou pela análise: não é "aguardando análise"
function _carStatusKey(condicao) {
  const c = String(condicao || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return c.includes('cancel') ? 'cancelado' : c.startsWith('analisado') ? 'analisado' : c.includes('aguardando') ? 'aguardando' : c.includes('analise') ? 'analise' : 'outro'
}
const _carCor = k => _carGlobal.cores[k] || '#9ca3af'

function ctmLerAparencia() {
  try {
    const g = JSON.parse(localStorage.getItem(CTM_CHAVE) || 'null'); if (!g) return
    const p = _ctmPadrao()
    if (g.fillOpacity >= 0 && g.fillOpacity <= 1) p.fillOpacity = g.fillOpacity
    if (g.strokeWidth >= .5 && g.strokeWidth <= 5) p.strokeWidth = g.strokeWidth
    CAR_SITUACOES.forEach(s => { if (/^#[0-9a-f]{6}$/i.test(g.cores?.[s.k] || '')) p.cores[s.k] = g.cores[s.k] })
    _carGlobal = p
  } catch (e) { }
}
ctmLerAparencia()
function _ctmGravar() {
  try { localStorage.setItem(CTM_CHAVE, JSON.stringify(_carGlobal)) } catch (e) { }
  if (typeof _prefsAgendarSalvamento === 'function') _prefsAgendarSalvamento()
}

const _ctmEl = id => document.getElementById(id)
const _ctmNum = n => Number(n || 0).toLocaleString('pt-BR')

// ── O painel ────────────────────────────────────────────────────────────
function ctmHTML() {
  const modo = (v, r) => `<label><input type="radio" name="car-modo" value="${v}"${_carModo === v ? ' checked' : ''} onchange="carModoChange('${v}')"><span>${r}</span></label>`
  const area = (v, id, rotulo, vazio, ao, extra) => `<div id="car-wrap-${v}"><label class="ctm-rot" for="${id}">${rotulo}</label>
      <select id="${id}" class="form-control" onchange="${ao}(this.value)"><option value="">${vazio}</option></select>${extra || ''}</div>`
  const entorno = (id, on, ao, r) => `<label class="ctm-chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''} onchange="${ao}(this.checked)"><span>${r}</span></label>`
  return `<div class="ctm">
    <label class="ctm-chk ctm-liga"><input type="checkbox" id="car-toggle" onchange="toggleCamadaCAR(this)"><span>Mostrar os imóveis no mapa</span></label>
    <button type="button" class="btn btn-secondary ctm-larga" onclick="abrirConsultaCAR()">${bico('search')}Consultar por nome, CPF ou número</button>
    <div id="car-filtros-wrap" hidden>
      <div class="ctm-ops" role="radiogroup" aria-label="Escolher a área por">${modo('uc', 'UC')}${modo('municipio', 'Município')}${modo('pa', 'Assentamento')}</div>
      ${area('uc', 'car-sel-uc', 'Unidade de conservação', 'Escolha uma UC', 'carregarDadosCAR', entorno('car-bbox-mode', _carBboxMode, 'carBboxModeChange', 'Incluir o entorno da UC'))}
      ${area('mun', 'car-sel-municipio', 'Município', 'Escolha um município', 'carregarDadosCARMunicipio')}
      ${area('pa', 'car-sel-pa', 'Projeto de assentamento (INCRA)', 'Escolha um assentamento', 'carregarDadosCARAssentamento', entorno('car-pa-bbox', _carPaBbox, 'carPaBboxChange', 'Incluir o entorno do assentamento') + '<div id="car-pa-tipos" class="ctm-tipos" hidden></div>')}
      <p id="car-status-txt" class="ctm-status" role="status"></p>
      <div id="car-legenda-inline" hidden></div>
      <details class="ctm-ap"><summary>Aparência${bico('chevron-down')}</summary><div>
        ${_ctmFaixa('fillOpacity', 'Cor de dentro', 0, 100, 5)}${_ctmFaixa('strokeWidth', 'Linha', .5, 5, .5)}
        <p class="cpn-peq">A cor de cada situação se muda no quadrado ao lado dela.</p>
        <button type="button" class="wg-link" data-ctm="padrao">Voltar ao padrão</button></div></details>
    </div>
    <p class="cpn-peq">Dados públicos do SICAR, lidos na hora.</p>
  </div>`
}
const _ctmFaixaTexto = k => k === 'fillOpacity' ? Math.round(_carGlobal.fillOpacity * 100) + '%' : _carGlobal.strokeWidth.toLocaleString('pt-BR') + ' px'
const _ctmFaixa = (k, r, min, max, passo) => `<label class="cpn-faixa"><span>${r}</span><input type="range" min="${min}" max="${max}" step="${passo}" value="${k === 'fillOpacity' ? Math.round(_carGlobal.fillOpacity * 100) : _carGlobal.strokeWidth}" data-ctm-ap="${k}"><output>${_ctmFaixaTexto(k)}</output></label>`

// Chamado por toggleLayerBar depois de pôr o painel na gaveta: reabrir mostra o que está no mapa
async function ctmMontar() {
  const t = _ctmEl('car-toggle'); if (!t) return
  t.checked = _ctm.ligado
  _ctmMostrarArea()
  _ctmEl('car-filtros-wrap').hidden = !_ctm.ligado
  ctmResumo()
  if (_ctm.ligado) await ctmListas()
}
function _ctmMostrarArea() {
  ;[['uc', 'uc'], ['mun', 'municipio'], ['pa', 'pa']].forEach(([id, modo]) => { const el = _ctmEl('car-wrap-' + id); if (el) el.hidden = _carModo !== modo })
}
// Enche a lista do modo atual e deixa escolhida a área que está no mapa
async function ctmListas() {
  if (_carModo === 'municipio') await _popularFiltroMunicipio()
  else if (_carModo === 'pa') await _popularFiltroCarPA()
  else { if (!_ucGeojson) await _carregarUC(); _popularFiltroCarUC('car-sel-uc') }
  const a = carAreaAtual(), sel = _ctmEl({ uc: 'car-sel-uc', municipio: 'car-sel-municipio', pa: 'car-sel-pa' }[_carModo])
  if (sel) sel.value = a && a.modo === _carModo ? a.chave : ''
}

// ── Frase do que está no mapa, e o andamento da carga ───────────────────
function ctmAviso(texto, tom) { _ctm.aviso = texto ? { texto, tom } : null; ctmResumo() }
function ctmResumo() {
  const el = _ctmEl('car-status-txt'), lista = _ctmEl('car-legenda-inline'); if (!el) return
  const n = (_carFeatures || []).length, vistos = n ? _carFeatures.filter(f => _carStatusAtivos.has(_carStatusKey(f.properties?.condicao))).length : 0
  el.className = 'ctm-status' + (_ctm.aviso?.tom ? ' cpn-' + _ctm.aviso.tom : '')
  if (_ctm.aviso) el.textContent = _ctm.aviso.texto
  else if (!n) el.textContent = ''
  else {
    const ha = _carFeatures.reduce((s, f) => s + (parseFloat(f.properties?.area) || 0), 0)
    el.innerHTML = `<b>${cpnPlural(n, 'imóvel', 'imóveis')}</b>${_ctm.onde ? ' ' + cpnEsc(_ctm.onde) : ''}${ha >= 1 ? `, ${_ctmNum(Math.round(ha))} ha` : ''}.${vistos < n ? ` <span class="cpn-al">${vistos ? `Só ${cpnPlural(vistos, 'está', 'estão')} à vista.` : 'Todos estão escondidos.'}</span>` : ''}`
  }
  if (!lista) return
  const conta = {}; (_carFeatures || []).forEach(f => { const k = _carStatusKey(f.properties?.condicao); conta[k] = (conta[k] || 0) + 1 })
  lista.hidden = !n
  // a paleta aberta não pode sumir quando a cor muda: só refaz quando o que ela mostra mudou
  const assin = JSON.stringify([conta, [..._carStatusAtivos].sort()]); if (lista.dataset.assin === assin) return
  lista.dataset.assin = assin
  lista.innerHTML = `<p class="ctm-rot">Situação</p>${CAR_SITUACOES.filter(s => conta[s.k]).map(s => `<div class="ctm-linha">
      <label class="ctm-chk"><input type="checkbox" data-ctm-st="${s.k}"${_carStatusAtivos.has(s.k) ? ' checked' : ''}><span>${s.nome}</span></label><span class="cpn-n">${_ctmNum(conta[s.k])}</span>
      <button type="button" class="ctm-cor" style="background:${_carCor(s.k)}" data-ctm="cor" data-v="${s.k}" title="Mudar a cor" aria-label="Mudar a cor de ${s.nome}" aria-expanded="false"></button></div>`).join('')}
    ${vistos < n ? '<button type="button" class="wg-link" data-ctm="todas">Mostrar todas</button>' : ''}`
}

function _ctmRedesenhar() { if (_ctm.ligado && _carFeatures.length) _aplicarCamadaCAR(); else ctmResumo() }
function _ctmCor(k, cor) {
  _carGlobal.cores[k] = cor; _ctmGravar()
  document.querySelectorAll(`.ctm-cor[data-v="${k}"]`).forEach(b => { b.style.background = cor })
  document.querySelectorAll('.ctm-paleta .ap-cor').forEach(b => { const s = b.dataset.cor.toLowerCase() === cor.toLowerCase(); b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s) })
  _ctmRedesenhar()
}
function _ctmPaleta(botao) {
  const k = botao.dataset.v, linha = botao.closest('.ctm-linha'), aberta = linha.nextElementSibling?.classList.contains('ctm-paleta')
  document.querySelectorAll('.ctm-paleta').forEach(p => p.remove())
  document.querySelectorAll('.ctm-cor').forEach(b => b.setAttribute('aria-expanded', 'false'))
  if (aberta) return
  botao.setAttribute('aria-expanded', 'true')
  const padrao = CAR_SITUACOES.find(s => s.k === k), cores = [[padrao.cor, 'Cor padrão'], ...AP_CORES], atual = _carCor(k).toLowerCase()
  // com createElement, sem HTML em texto (como a paleta das UCs, js/mapa-uc-tipos.js)
  const caixa = document.createElement('div')
  caixa.className = 'ctm-paleta ap-cores'; caixa.setAttribute('role', 'group'); caixa.setAttribute('aria-label', 'Cor de ' + padrao.nome)
  cores.forEach(([c, n]) => {
    const b = document.createElement('button'), sel = c.toLowerCase() === atual
    b.type = 'button'; b.className = 'ap-cor' + (sel ? ' sel' : ''); b.style.background = c; b.title = n
    b.dataset.ctm = 'escolher'; b.dataset.v = k; b.dataset.cor = c
    b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', sel)
    caixa.append(b)
  })
  const outra = document.createElement('label'), rotulo = document.createElement('span'), campo = document.createElement('input')
  outra.className = 'ap-cor-outra'; outra.title = 'Outra cor'; rotulo.textContent = 'Outra'
  campo.type = 'color'; campo.value = atual; campo.dataset.ctmOutra = k
  outra.append(rotulo, campo); caixa.append(outra)
  linha.after(caixa)
}

document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-ctm]'); if (!b) return
  const a = b.dataset.ctm
  if (a === 'cor') _ctmPaleta(b)
  else if (a === 'escolher') _ctmCor(b.dataset.v, b.dataset.cor)
  else if (a === 'todas') { _carStatusAtivos = new Set(CAR_SITUACOES.map(s => s.k)); _ctmRedesenhar() }
  else if (a === 'padrao') {
    _carGlobal = _ctmPadrao(); _ctmGravar()
    document.querySelectorAll('[data-ctm-ap]').forEach(i => { const k = i.dataset.ctmAp; i.value = k === 'fillOpacity' ? _carGlobal.fillOpacity * 100 : _carGlobal.strokeWidth; i.nextElementSibling.textContent = _ctmFaixaTexto(k) })
    document.querySelectorAll('.ctm-paleta').forEach(p => p.remove())
    document.querySelectorAll('.ctm-cor').forEach(x => { x.style.background = _carCor(x.dataset.v); x.setAttribute('aria-expanded', 'false') })
    _ctmRedesenhar()
  }
})
document.addEventListener('change', e => {
  const k = e.target.dataset?.ctmSt; if (!k) return
  if (e.target.checked) _carStatusAtivos.add(k); else _carStatusAtivos.delete(k)
  _ctmRedesenhar()
  document.querySelector(`[data-ctm-st="${k}"]`)?.focus()      // a lista é refeita: o foco fica na mesma caixa
})
document.addEventListener('input', e => {
  const d = e.target.dataset || {}
  if (d.ctmOutra) _ctmCor(d.ctmOutra, e.target.value)
  else if (d.ctmAp) {
    _carGlobal[d.ctmAp] = d.ctmAp === 'fillOpacity' ? e.target.value / 100 : parseFloat(e.target.value)
    e.target.nextElementSibling.textContent = _ctmFaixaTexto(d.ctmAp)
    _ctmGravar(); _ctmRedesenhar()
  }
})
