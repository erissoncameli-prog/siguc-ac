// ── SIGUC-AC · Mapa das UCs — legenda que mede ──────────────────────
// Um painel só no lugar da legenda solta e do cartão "UCs do Acre": cada cor traz a área (ou a
// contagem) do que representa, e a primeira linha diz quanto do Acre está no mapa. Desmarcar uma
// classe tira do mapa e refaz o total.
//
// Nada de camada é listado aqui: tudo vem do catálogo único (MapaCatalogo.legendaGrupos, com as
// classes desmarcadas incluídas). Camada nova = registrar no catálogo, com `valor`/`unidade` nos
// itens da legenda se houver o que medir. A folha impressa usa os mesmos itens (js/mapa-folha.js, de
// onde vêm folMedida e folCorNoPapel).
//
// Preferência (só deste navegador): siguc_mapa_legenda = { fechada, recolhidos: [id da camada] }.
// No celular o painel abre pelo botão "Legenda", como folha de baixo, e nasce fechado.

const LGM_ACRE_HA = 16421980
const _lgm = { el: null, html: '', itens: new Map(), pref: { fechada: false, recolhidos: [] }, abertaCel: false }

const _lgmEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const _lgmCel = () => window.matchMedia('(max-width: 768px)').matches
const _lgmFechada = () => _lgmCel() ? !_lgm.abertaCel : _lgm.pref.fechada

function lgmMontar() {
  _lgm.el = document.getElementById('mapa-legenda'); if (!_lgm.el) return
  _lgm.html = ''
  try { const p = JSON.parse(localStorage.getItem('siguc_mapa_legenda') || 'null'); if (p) _lgm.pref = { fechada: !!p.fechada, recolhidos: Array.isArray(p.recolhidos) ? p.recolhidos : [] } } catch (_) {}
  L.DomEvent.disableClickPropagation(_lgm.el); L.DomEvent.disableScrollPropagation(_lgm.el)
  _lgm.el.addEventListener('change', e => {
    const k = e.target.dataset?.lgmK, it = k && _lgm.itens.get(k)
    if (it && it.alternar) it.alternar(e.target.checked)
  })
  _lgm.el.addEventListener('click', e => {
    const b = e.target.closest('button[data-lgm]'); if (!b) return
    if (b.dataset.lgm === 'painel') {
      if (_lgmCel()) _lgm.abertaCel = !_lgm.abertaCel; else _lgm.pref.fechada = !_lgm.pref.fechada
    } else {
      const g = b.dataset.lgmG, r = new Set(_lgm.pref.recolhidos)
      r.has(g) ? r.delete(g) : r.add(g); _lgm.pref.recolhidos = [...r]
    }
    try { localStorage.setItem('siguc_mapa_legenda', JSON.stringify(_lgm.pref)) } catch (_) {}
    lgmAtualizar()
  })
  window.matchMedia('(max-width: 768px)').addEventListener?.('change', () => lgmAtualizar())
}

// ── Primeira linha: quanto do Acre está no mapa (UCs e, se ligadas, Terras Indígenas) ──
function lgmResumo() {
  const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`
  const ha = v => Math.round(v).toLocaleString('pt-BR') + ' ha'
  const ucLigada = MapaCatalogo.ligada('uc'), tiLigada = MapaCatalogo.ligada('ti')
  if (!ucLigada && !tiLigada) return { titulo: 'Legenda', sub: '' }
  const nomes = new Set(Array.from(document.querySelectorAll('[data-uc-nome]:checked')).map(e => e.dataset.ucNome))
  const ucs = ucLigada ? _ucsFeaturesVisiveis().map(f => f.properties).filter(p => !nomes.size || nomes.has(p.nome)) : []
  const tis = tiLigada ? (_tiGeojson?.features || []).length : 0
  const haUC = ucs.reduce((s, p) => s + uctAreaHa(p), 0), haTI = tiLigada ? tiAreaHa() : 0
  if (!ucs.length && !tis) return { titulo: 'Nenhuma UC no mapa', sub: 'Marque uma categoria abaixo' }
  const pct = ((haUC + haTI) / LGM_ACRE_HA * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const oque = [ucs.length && n(ucs.length, 'UC', 'UCs'), tis && n(tis, 'Terra Indígena', 'TIs')].filter(Boolean).join(' e ')
  const esf = [...new Set(ucs.map(p => String(p.esfera || '').toLowerCase()))]
  const PLURAL = { estadual: 'estaduais', federal: 'federais', municipal: 'municipais' }
  const quais = esf.length === 1 ? `só ${PLURAL[esf[0]] || esf[0]}` : ['estadual', 'federal', 'municipal'].filter(e => esf.includes(e)).map(e => PLURAL[e]).join(', ').replace(/, ([^,]+)$/, ' e $1')
  const sub = tis && ucs.length ? `UCs ${ha(haUC)} (${quais}), TIs ${ha(haTI)}` : tis ? ha(haTI) : `${ha(haUC)}, ${quais}`
  // as TIs só se sobrepõem a UCs federais (conferido no desenho: cerca de 115 mil ha)
  const nota = tis && esf.includes('federal') ? 'Parte das TIs coincide com UCs federais e está contada nas duas.' : ''
  return { titulo: `${pct}% do Acre em ${oque}`, sub, nota }
}

// ── Linhas ──
function _lgmLinha(it, k, max, def) {
  const med = folMedida(it)
  const nome = `<span class="lgm-nome">${_lgmEsc(MapaCatalogo.rotuloCurto(it, def))}</span>`
  const barra = max ? `<span class="lgm-barra"><i style="width:${Math.max(1, (it.valor || 0) / max * 100).toFixed(1)}%;background:${folCorNoPapel(it.cor)}"></i></span>` : ''
  const dica = _lgmEsc((it.titulo || it.label || '').replace(/<[^>]*>/g, ''))
  const miolo = `${CART.simboloSVG(it)}${nome}<span class="lgm-med">${med}</span>${barra}`
  if (!it.alternar) return `<div class="lgm-li" title="${dica}">${miolo}</div>`
  _lgm.itens.set(k, it)
  return `<label class="lgm-li lgm-chk${it.ligado ? '' : ' off'}" title="${dica}"><input type="checkbox" data-lgm-k="${_lgmEsc(k)}"${it.ligado ? ' checked' : ''}>${miolo}</label>`
}

function _lgmGrupo({ def, itens }) {
  const linhas = () => {
    const comArea = itens.length > 1 && itens.every(i => i.unidade === 'ha')
    const max = comArea ? Math.max(...itens.map(i => i.valor || 0)) : 0
    return itens.map((it, i) => it.simbolo === 'degrade' ? CART.degradeHTML({ ...it, label: _lgmEsc(MapaCatalogo.rotuloCurto(it, def)) }) : _lgmLinha(it, it.chave || def.id + ':' + i, max, def)).join('')
  }
  // camada de uma classe só: uma linha, sem título
  if (itens.length === 1) {
    const it = itens[0]
    return `<div class="lgm-g lgm-um">${it.simbolo === 'degrade' ? CART.degradeHTML({ ...it, label: _lgmEsc(it.label) }) : _lgmLinha({ ...it, curto: it.curto || String(it.label || '').replace(/<[^>]*>/g, '') }, it.chave || def.id, 0)}</div>`
  }
  const fechado = _lgm.pref.recolhidos.includes(def.id)
  const off = itens.filter(i => i.alternar && !i.ligado).length
  return `<div class="lgm-g"><button type="button" class="lgm-gt" data-lgm="grupo" data-lgm-g="${_lgmEsc(def.id)}" aria-expanded="${!fechado}">
      <span>${_lgmEsc(def.titulo || def.nome)}</span>${off ? `<small>${off} ${off === 1 ? 'oculta' : 'ocultas'}</small>` : ''}${bico('chevron-down')}</button>
    ${fechado ? '' : `<div class="lgm-ls">${linhas()}</div>`}</div>`
}

function lgmAtualizar() {
  const el = _lgm.el; if (!el || typeof MapaCatalogo === 'undefined') return
  // referência (limite do Acre, municípios) por último: é apoio, não tema
  const grupos = MapaCatalogo.legendaGrupos({ ocultas: true }).sort((a, b) => (a.def.grupo === 'referencia') - (b.def.grupo === 'referencia'))
  el.hidden = !grupos.length
  _lgm.itens.clear()
  const r = lgmResumo(), fechada = _lgmFechada()
  el.classList.toggle('fechada', fechada)
  const html = `<header class="lgm-cab"><div class="lgm-res" aria-live="polite"><div class="lgm-tit">${_lgmEsc(r.titulo)}</div>${r.sub ? `<div class="lgm-sub">${_lgmEsc(r.sub)}</div>` : ''}</div>
      <button type="button" class="lgm-bt" data-lgm="painel" aria-expanded="${!fechada}" aria-controls="lgm-corpo" aria-label="${fechada ? 'Abrir' : 'Recolher'} a legenda"><span>Legenda</span>${bico('chevron-down')}</button></header>
    <div class="lgm-corpo" id="lgm-corpo"${fechada ? ' hidden' : ''}>${grupos.map(_lgmGrupo).join('')}${r.nota ? `<p class="lgm-nota">${_lgmEsc(r.nota)}</p>` : ''}</div>`
  if (html === _lgm.html) return
  // o foco e a rolagem sobrevivem ao redesenho (marcar várias caixas seguidas pelo teclado)
  const f = el.contains(document.activeElement) ? document.activeElement.dataset : null
  const sel = f && (f.lgmK ? `[data-lgm-k="${CSS.escape(f.lgmK)}"]` : f.lgmG ? `[data-lgm-g="${CSS.escape(f.lgmG)}"]` : '[data-lgm="painel"]')
  const topo = document.getElementById('lgm-corpo')?.scrollTop || 0
  el.innerHTML = _lgm.html = html
  document.getElementById('lgm-corpo').scrollTop = topo
  if (sel) el.querySelector(sel)?.focus({ preventScroll: true })
}
