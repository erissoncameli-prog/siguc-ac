// ── SIGUC-AC · Mapa das UCs — link da vista, vistas salvas e "como deixei" (WebGIS, etapa 2) ──
// Peça trazida do Mapa Interativo do DIMA (js/mapa-vista.js de lá, mesmo autor) e adaptada.
// Uma "vista" = centro, zoom, mapa de fundo, camadas ligadas (com opacidade) e a área do CAR carregada.
// • "Copiar link da vista" põe a vista no endereço (#v=…): quem abre o link (com acesso ao mapa) vê o
//   mesmo. Só vão ids de camada e coordenadas — nenhum dado de pessoa nem de imóvel além da área do CAR
//   (nome da UC, do município ou código SIPRA do assentamento).
// • Vistas salvas: guardadas no aparelho (siguc_mapa_vistas) e copiadas para a conta.
// • Como deixei: a cada mudança de camada ou de fundo a vista atual vai para siguc_mapa_ultima; ao abrir
//   o mapa (sem link), as camadas e o fundo voltam como estavam — também em outro aparelho, porque a
//   chave entra no espelho da conta (WV_CHAVES_CONTA, lido por _prefsCapturar/_prefsAplicar no mapa).
// Formato: v=lat,lng,zoom&b=fundo&l=id~opacidade,id2&car=modo~chave

const WV_MAX = 30
// Chaves do aparelho copiadas para a conta (preferencias_mapa.dados.chaves). Chave nova de preferência
// do mapa que deva valer em outro aparelho entra aqui.
const WV_CHAVES_CONTA = ['siguc_mapa_ultima', 'siguc_mapa_vistas', 'siguc_mapa_ordem', 'siguc_mapa_vista',
  'siguc_meio_fisico', 'siguc_zee', 'siguc_areas_sec', 'siguc_resumo_alertas', 'siguc_resumo_largura', 'siguc_car_aparencia']
const WV_FORA = ['acre', 'car']        // o limite do Acre sempre volta; o CAR vai pela área (car=)
const _wv = { aplicando: false, timer: null }

const _wvEsc = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const _wvIc = n => (typeof bico === 'function' ? bico(n) : '')
const _wvLer = (k, p) => { try { const v = localStorage.getItem(k); return v == null ? p : v } catch (e) { return p } }
const _wvGravarChave = (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } }

function wvAtual() {
  const m = mapaL, c = m.getCenter()
  const camadas = MapaCatalogo.lista({ ligadas: true })
    .filter(d => d.tipo !== 'temporaria' && !WV_FORA.includes(d.id))
    .map(d => { const o = d.opacidade ? MapaCatalogo.opacidade(d.id) : null; return o == null ? d.id : `${d.id}~${Math.round(o * 100)}` })
  const v = { v: `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${m.getZoom()}`, b: typeof modoMapaAtual !== 'undefined' ? modoMapaAtual : '', l: camadas.join(',') }
  const area = typeof carAreaAtual === 'function' && MapaCatalogo.ligada('car') ? carAreaAtual() : null
  if (area) v.car = `${area.modo}~${area.chave}`
  return v
}

function wvParaTexto(v) { return Object.entries(v).filter(([, x]) => x).map(([k, x]) => `${k}=${encodeURIComponent(x)}`).join('&') }
function wvDeTexto(t) {
  const q = new URLSearchParams(String(t || '').replace(/^#/, ''))
  if (!q.get('v') && !q.get('l')) return null
  return { v: q.get('v') || '', b: q.get('b') || '', l: q.get('l') || '', car: q.get('car') || '' }
}

// Aplica uma vista. opts.semEnquadrar: só camadas e fundo (o "como deixei" não move o mapa).
async function wvAplicar(v, opts = {}) {
  if (!v) return false
  _wv.aplicando = true
  try {
    if (v.b && typeof MODOS_MAPA !== 'undefined' && MODOS_MAPA[v.b] && v.b !== modoMapaAtual && typeof _aplicarBasemap === 'function') _aplicarBasemap(v.b)
    if (!opts.semEnquadrar && v.v) {
      const [lat, lng, z] = v.v.split(',').map(Number)
      if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) mapaL.setView([lat, lng], isFinite(z) ? z : mapaL.getZoom(), { animate: false })
    }
    const pedidas = (v.l || '').split(',').filter(Boolean).map(x => { const [id, op] = x.split('~'); return { id, op: op == null || op === '' ? null : Number(op) / 100 } })
    const ids = new Set(pedidas.map(p => p.id))
    // desliga o que não faz parte da vista (menos o limite do Acre; o CAR só se a vista não tiver área)
    for (const d of MapaCatalogo.lista({ ligadas: true })) {
      if (d.tipo === 'temporaria' || ids.has(d.id) || d.id === 'acre' || (d.id === 'car' && v.car)) continue
      try { await MapaCatalogo.ligar(d.id, false) } catch (e) { console.warn('[vista]', d.id, e) }
    }
    for (const p of pedidas) {
      if (!MapaCatalogo.obter(p.id)) continue
      try {
        if (!MapaCatalogo.ligada(p.id)) await MapaCatalogo.ligar(p.id, true)
        if (p.op != null && isFinite(p.op)) MapaCatalogo.opacidade(p.id, Math.max(0, Math.min(1, p.op)))
      } catch (e) { console.warn('[vista]', p.id, e) }
    }
    if (v.car && typeof carAbrirArea === 'function') {
      const i = v.car.indexOf('~')
      if (i > 0) { try { await carAbrirArea(v.car.slice(0, i), v.car.slice(i + 1)) } catch (e) { console.warn('[vista] CAR', e) } }
    }
    return true
  } finally {
    _wv.aplicando = false
    wvLembrar()
  }
}

// Ao abrir a página: #v=… no endereço vale mais que o "como deixei"
async function wvAplicarAoAbrir() {
  const doLink = wvDeTexto(location.hash)
  if (doLink && doLink.v) {
    try { history.replaceState(null, '', location.pathname + location.search) } catch (e) { }
    const ok = await wvAplicar(doLink)
    if (ok && typeof toast === 'function') toast('Vista do link aberta.', 'success')
    return
  }
  // como deixei: camadas e fundo voltam; o enquadramento não (abre no Acre) e a área do CAR também não
  // (é uma consulta ao SICAR a cada abertura; o link e as vistas salvas trazem a área)
  const ultima = wvDeTexto(_wvLer('siguc_mapa_ultima', ''))
  if (ultima) { ultima.car = ''; await wvAplicar(ultima, { semEnquadrar: true }) }
}

function wvLink() { return location.origin + location.pathname + '#' + wvParaTexto(wvAtual()) }

async function wvCopiarLink() {
  const link = wvLink()
  const ok = () => { if (typeof toast === 'function') toast('Link desta vista copiado. Quem abrir vê o mesmo enquadramento e as mesmas camadas (precisa ter acesso ao mapa).', 'success') }
  try { await navigator.clipboard.writeText(link); ok(); return link } catch (e) { /* sem área de transferência: copia pelo campo */ }
  const i = document.createElement('input'); i.value = link; document.body.appendChild(i); i.select()
  try { document.execCommand('copy'); ok() } catch (e) { if (typeof toast === 'function') toast('Copie o link: ' + link, 'info') }
  i.remove()
  return link
}

// "Como deixei": grava a vista atual (com atraso, para não gravar a cada camada de uma vista aplicada)
function wvLembrar() {
  clearTimeout(_wv.timer)
  _wv.timer = setTimeout(() => {
    if (_wv.aplicando || typeof mapaL === 'undefined' || !mapaL) return
    const t = wvParaTexto(wvAtual())
    if (t === _wvLer('siguc_mapa_ultima', '')) return
    _wvGravarChave('siguc_mapa_ultima', t)
    if (typeof _prefsAgendarSalvamento === 'function') _prefsAgendarSalvamento()
  }, 600)
}

// Chaves do aparelho para a conta (e de volta)
function wvChavesConta() {
  const o = {}
  WV_CHAVES_CONTA.forEach(k => { const v = _wvLer(k, null); if (v != null) o[k] = v })
  return o
}
function wvChavesAplicar(o) {
  if (!o || typeof o !== 'object') return
  WV_CHAVES_CONTA.forEach(k => { if (typeof o[k] === 'string') _wvGravarChave(k, o[k]) })
}

// ── Vistas salvas ───────────────────────────────────────────────────────
function wvLista() { try { const l = JSON.parse(_wvLer('siguc_mapa_vistas', '[]')); return Array.isArray(l) ? l.filter(x => x && x.nome && x.v) : [] } catch (e) { return [] } }
function _wvGravarLista(l) {
  _wvGravarChave('siguc_mapa_vistas', JSON.stringify(l.slice(0, WV_MAX)))
  if (typeof _prefsAgendarSalvamento === 'function') _prefsAgendarSalvamento()
}

function wvSalvar(nome) {
  nome = String(nome || '').trim().slice(0, 60)
  if (!nome) { if (typeof toast === 'function') toast('Dê um nome para a vista.', 'warning'); return false }
  const l = wvLista().filter(x => x.nome.toLowerCase() !== nome.toLowerCase())
  l.unshift({ nome, v: wvParaTexto(wvAtual()), em: new Date().toISOString() })
  _wvGravarLista(l); wvRender()
  if (typeof toast === 'function') toast('Vista salva.', 'success')
  return true
}

async function wvRemover(i) {
  const x = wvLista()[i]; if (!x) return
  const ok = typeof sigucConfirmar === 'function'
    ? await sigucConfirmar({ titulo: 'Apagar a vista?', texto: `A vista "${x.nome}" sai da lista. As camadas do mapa não mudam.`, ok: 'Apagar', perigo: true })
    : true
  if (!ok) return
  const l = wvLista(); l.splice(i, 1); _wvGravarLista(l); wvRender()
}
function wvAbrir(i) { const x = wvLista()[i]; if (x) wvAplicar(wvDeTexto(x.v)) }

function wvRender() {
  const ul = document.getElementById('wv-lista'); if (!ul) return
  const l = wvLista()
  ul.innerHTML = l.length ? l.map((x, i) => `<li><button type="button" class="wv-abrir" data-wv="abrir" data-i="${i}" title="Abrir a vista ${_wvEsc(x.nome)}">${_wvIc('bookmark')}<span>${_wvEsc(x.nome)}</span></button>
      <button type="button" class="wg-btn-ic" data-wv="remover" data-i="${i}" title="Apagar a vista" aria-label="Apagar a vista ${_wvEsc(x.nome)}">${_wvIc('trash')}</button></li>`).join('')
    : '<li class="wv-vazio">Nenhuma vista salva ainda.</li>'
}

function wvMontar() {
  const box = document.getElementById('wv-box'); if (!box) return
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-wv]'); if (!b) return
    if (b.dataset.wv === 'salvar') { const inp = document.getElementById('wv-nome'); if (wvSalvar(inp.value)) inp.value = '' }
    else if (b.dataset.wv === 'abrir') wvAbrir(Number(b.dataset.i))
    else if (b.dataset.wv === 'remover') wvRemover(Number(b.dataset.i))
  })
  document.getElementById('wv-nome')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (wvSalvar(e.target.value)) e.target.value = '' } })
  document.addEventListener('mapa:catalogo', wvLembrar)
  wvRender()
}
