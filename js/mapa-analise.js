// ── SIGUC-AC · Mapa das UCs — Analisar área (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md) ──
// Peça trazida do DIMA (js/mapa-analise.js de lá, mesmo autor) e adaptada às fontes do SIGUC.
// A pessoa desenha, envia (KML, KMZ, GeoJSON, shapefile .zip) ou escolhe uma área do mapa
// ("Analisar esta área" no "Neste ponto"), soma uma faixa em volta se quiser, e recebe o que
// há dentro dela:
//   • no navegador, com os arquivos do próprio site: UCs, Terras Indígenas, assentamentos,
//     municípios, ZEE Fase II e Fase III (os mesmos cruzamentos do mapa e dos relatórios);
//   • no banco, numa chamada só (mapa_analisar_area, migration 375): alertas dos últimos 90
//     dias, focos dos últimos 7 dias e por ano (temporada de fogo, a mesma série da linha do
//     tempo), embargos, autorizações de supressão (sem dado pessoal) e ocorrências;
//   • PRODES pelo /api/prodes-proxy em quadrantes (carucBuscarProdes, a mesma rotina do
//     relatório CAR na UC, carregada só aqui);
//   • se a pessoa marcar, os imóveis do CAR (SICAR, pelo /api/car-proxy).
// Nada fica guardado (decisão do dono). Resultado é orientativo: cruza desenhos de escalas
// diferentes e não substitui laudo nem análise técnica. Relatório na folha cartográfica.

const WAN_CAR_MAX_HA = 300000      // acima disso (3.000 km²) não busca o CAR: use o CAR por UC ou município
const WAN_PRODES_MAX_HA = 1000000  // acima disso o PRODES fica para o Painel de Fogo e Desmatamento
const WAN_AREA_MAX_HA = 5000000    // o mesmo limite da função do banco
const WAN_COR = '#FACC15'
const _wan = { mapa: null, area: null, nome: '', origem: '', camada: null, resCamada: null, res: null, rodando: false, cache: {} }
const _wanN = (v, c = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _wanEsc = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])))
const _wanIc = n => (typeof bico === 'function' ? bico(n) : '')
const _wanToast = (m, t) => (typeof toast === 'function' ? toast(m, t) : console.warn(m))
const _wanFaixaTexto = km => km < 1 ? Math.round(km * 1000) + ' m' : _wanN(km, km % 1 ? 1 : 0) + ' km'

function _wanJson(url) { return _wan.cache[url] || (_wan.cache[url] = (typeof _wgJson === 'function' ? _wgJson(url) : fetch(url).then(r => r.ok ? r.json() : null).catch(() => null))) }

// ── Montagem ────────────────────────────────────────────────────────────
function wanMontar(mapa) {
  _wan.mapa = mapa
  const box = document.querySelector('.wg-vista[data-vista="analise"]'); if (!box) return
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-wan]'); if (!b) return
    const a = b.dataset.wan
    if (a === 'desenhar') wanDesenhar()
    else if (a === 'arquivo') document.getElementById('wan-arquivo')?.click()
    else if (a === 'analisar') wanAnalisar()
    else if (a === 'limpar') wanLimpar()
    else if (a === 'relatorio') wanRelatorio()
    else if (a === 'enquadrar') { if (_wan.camada) mapa.fitBounds(_wan.camada.getBounds(), { padding: [40, 40] }) }
  })
  document.getElementById('wan-arquivo')?.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) wanLerArquivo(f) })
  document.getElementById('wan-faixa')?.addEventListener('change', () => { _wan.res = null; _wanDesenharArea(); _wanLimparRes() })
  document.getElementById('wan-mostrar')?.addEventListener('change', () => _wanDesenharResultado())
  _wanPainelArea()
}

async function wanDesenhar() {
  if (typeof pjDesenharForma !== 'function') return
  // a gaveta cobre parte do mapa: fecha enquanto desenha e volta com a área (ou ao cancelar)
  if (typeof wgFechar === 'function') wgFechar()
  let lay
  try { lay = await pjDesenharForma('Polygon', 'Clique no mapa para marcar os cantos da área a analisar; clique no primeiro para fechar.') }
  catch (e) { _wanToast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  if (!lay) { if (typeof wgAbrir === 'function') wgAbrir('analise'); return }
  const f = lay.toGeoJSON(); _wan.mapa.removeLayer(lay)
  wanUsarArea(f, 'Área desenhada', 'desenho')
}

async function wanLerArquivo(file) {
  const nome = file.name.replace(/\.[^.]+$/, '')
  try {
    let gj
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (ext === 'kml' || ext === 'kmz') gj = (await kmlLerArquivo(file)).geojson
    else if (ext === 'zip') { gj = await shp(await file.arrayBuffer()); if (Array.isArray(gj)) gj = { type: 'FeatureCollection', features: gj.flatMap(x => x.features || []) } }
    else gj = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
    const area = wanJuntarPoligonos(gj)
    if (!area) { _wanToast('O arquivo não tem nenhuma área (polígono).', 'warning'); return }
    wanUsarArea(area, nome, 'arquivo')
  } catch (e) { console.warn('[análise] arquivo', e); _wanToast('Não foi possível ler o arquivo. Use KML, KMZ, GeoJSON ou shapefile (.zip).', 'error') }
}

// Junta todos os polígonos de um GeoJSON numa área só (MultiPolygon)
function wanJuntarPoligonos(gj) {
  if (!gj) return null
  const feats = gj.type === 'FeatureCollection' ? gj.features : gj.type === 'Feature' ? [gj] : [{ type: 'Feature', properties: {}, geometry: gj }]
  const partes = []
  ;(feats || []).forEach(f => { const g = f && f.geometry; if (!g) return; if (g.type === 'Polygon') partes.push(g.coordinates); else if (g.type === 'MultiPolygon') partes.push(...g.coordinates) })
  if (!partes.length) return null
  return { type: 'Feature', properties: {}, geometry: partes.length === 1 ? { type: 'Polygon', coordinates: partes[0] } : { type: 'MultiPolygon', coordinates: partes } }
}

// Usa uma área (do desenho, do arquivo, do "Neste ponto" ou de um item de projeto)
function wanUsarArea(feature, nome, origem) {
  if (!feature || !feature.geometry || !/Polygon/.test(feature.geometry.type)) { _wanToast('Escolha uma área (polígono) para analisar.', 'warning'); return }
  _wan.area = { type: 'Feature', properties: {}, geometry: feature.geometry }
  _wan.nome = nome || 'Área'; _wan.origem = origem || ''
  _wan.res = null
  if (typeof wgAbrir === 'function') wgAbrir('analise')
  _wanDesenharArea()
  _wanLimparRes()
  if (_wan.camada) _wan.mapa.fitBounds(_wan.camada.getBounds(), { padding: [40, 40], maxZoom: 15 })
}

function _wanFaixa() { return Number(document.getElementById('wan-faixa')?.value || 0) }
function _wanAreaFinal() {
  const km = _wanFaixa()
  if (!_wan.area || !(km > 0)) return _wan.area
  try { return turf.buffer(_wan.area, km, { units: 'kilometers' }) } catch (e) { return _wan.area }
}

function _wanDesenharArea() {
  if (_wan.camada) { _wan.mapa.removeLayer(_wan.camada); _wan.camada = null }
  if (_wan.area) {
    const g = L.layerGroup(), fim = _wanAreaFinal()
    if (fim !== _wan.area) L.geoJSON(fim, { pane: 'wgDestaque', style: { color: WAN_COR, weight: 2, dashArray: '6 5', fillColor: WAN_COR, fillOpacity: 0.06, interactive: false } }).addTo(g)
    L.geoJSON(_wan.area, { pane: 'wgDestaque', style: { color: WAN_COR, weight: 3, fillColor: WAN_COR, fillOpacity: 0.14, interactive: false } }).addTo(g)
    _wan.camada = g.addTo(_wan.mapa)
    _wan.camada.getBounds = () => L.geoJSON(fim).getBounds()
  }
  _wanPainelArea()
}

function _wanPainelArea() {
  const el = document.getElementById('wan-area'), bt = document.querySelector('[data-wan="analisar"]')
  if (bt) { bt.disabled = !_wan.area || _wan.rodando; bt.classList.toggle('carregando', _wan.rodando) }
  if (!el) return
  el.hidden = !_wan.area
  if (!_wan.area) return
  const ha = turf.area(_wan.area) / 1e4, km = _wanFaixa(), haF = km > 0 ? turf.area(_wanAreaFinal()) / 1e4 : ha
  el.innerHTML = `<div><b>${_wanEsc(_wan.nome)}</b><span>${_wanN(ha)} ha${km > 0 ? ` · com a faixa de ${_wanFaixaTexto(km)}: ${_wanN(haF)} ha` : ''}</span></div>
    <button type="button" class="wg-btn-ic" data-wan="enquadrar" title="Enquadrar a área" aria-label="Enquadrar a área">${_wanIc('scan')}</button>
    <button type="button" class="wg-btn-ic" data-wan="limpar" title="Tirar a área" aria-label="Tirar a área">${_wanIc('x')}</button>`
}

function _wanLimparRes() {
  const r = document.getElementById('wan-res'); if (r) r.innerHTML = ''
  if (_wan.resCamada) { _wan.mapa.removeLayer(_wan.resCamada); _wan.resCamada = null }
  const mo = document.getElementById('wan-mostrar-box'); if (mo) mo.hidden = true
}

function wanLimpar() {
  if (_wan.camada) { _wan.mapa.removeLayer(_wan.camada); _wan.camada = null }
  _wan.area = null; _wan.res = null
  _wanPainelArea(); _wanLimparRes()
}

// ── Cálculo ─────────────────────────────────────────────────────────────
function wanCruzar(area, feats, rotulo) {
  const bb = turf.bbox(area), out = []
  ;(feats || []).forEach(f => {
    if (!f || !f.geometry) return
    try {
      const fb = turf.bbox(f)
      if (fb[0] > bb[2] || fb[2] < bb[0] || fb[1] > bb[3] || fb[3] < bb[1]) return
      const i = turf.intersect(area, f); if (!i) return
      const ha = turf.area(i) / 1e4; if (ha < 0.01) return
      out.push({ nome: rotulo(f.properties || {}), ha })
    } catch (e) { }
  })
  return out.sort((a, b) => b.ha - a.ha)
}

function _wanStatus(t) { const r = document.getElementById('wan-res'); if (r) r.innerHTML = `<p class="wan-status" role="status">${_wanEsc(t)}</p>` }

function _wanCarregarScript(src, teste) {
  if (teste()) return Promise.resolve()
  return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => falha(new Error(src)); document.head.appendChild(s) })
}

async function _wanProdes(area, ha) {
  if (ha > WAN_PRODES_MAX_HA) return { erro: 'área maior que 1 milhão de ha: veja o desmatamento no Painel de Fogo e Desmatamento.' }
  await _wanCarregarScript('../js/car-uc-relatorio.js', () => typeof carucBuscarProdes === 'function')
  const pr = await carucBuscarProdes([turf.bbox(area)])
  const r = carucProdesDoImovel(area, pr)
  const anos = Object.keys(r.por_ano).map(Number).sort((a, b) => a - b)
  // polígonos recortados para o mapa e o relatório (até 1500 de cada)
  const recortar = (lista, lim) => {
    const out = [], bb = turf.bbox(area)
    for (const { f, bb: fb } of lista) {
      if (out.length >= lim) break
      if (fb[0] > bb[2] || fb[2] < bb[0] || fb[1] > bb[3] || fb[3] < bb[1]) continue
      try { const i = turf.intersect(area, f); if (i && turf.area(i) >= 100) out.push({ ...i, properties: { ano: f.properties?.year || f.properties?.ano || null } }) } catch (e) { }
    }
    return out
  }
  return {
    porAno: r.por_ano, anos, anualHa: r.total_ha, ate2007Ha: r.ate2007_ha, posMarcoHa: r.pos_marco_ha,
    totalHa: r.total_ha + r.ate2007_ha, falhas: pr.falhas, quadrantes: pr.quadrantes,
    anual: recortar(pr.anual, 1500), historico: recortar(pr.historico, 1500),
  }
}

async function _wanCar(area, ha) {
  if (ha > WAN_CAR_MAX_HA) return { erro: 'área grande demais para buscar no SICAR (mais de 3.000 km²). Use o CAR por UC ou por município no Catálogo.' }
  if (typeof _carFetchJson !== 'function' || typeof CAR_WFS_BASE === 'undefined') return { erro: 'consulta ao SICAR indisponível nesta tela.' }
  const b = turf.bbox(area), bbox = `${b[0]},${b[1]},${b[2]},${b[3]},EPSG:4326`, pag = 1000
  const url = i => `${CAR_WFS_BASE}?service=WFS&version=1.1.0&request=GetFeature&typeName=sicar:sicar_imoveis_ac&outputFormat=application/json&BBOX=${bbox}&maxFeatures=${pag}&startIndex=${i * pag}`
  const p0 = await _carFetchJson(url(0))
  const total = p0.numberMatched || p0.totalFeatures || (p0.features || []).length
  const feats = [...(p0.features || [])]
  const n = Math.min(Math.ceil(total / pag), 10)
  if (n > 1) (await Promise.all(Array.from({ length: n - 1 }, (_, i) => _carFetchJson(url(i + 1))))).forEach(p => feats.push(...(p.features || [])))
  const lista = []
  feats.forEach(f => {
    try {
      if (!f.geometry || !turf.booleanIntersects(area, f)) return
      let haNa = null; try { const i = turf.intersect(area, f); haNa = i ? turf.area(i) / 1e4 : 0 } catch (e) { }
      const p = f.properties || {}
      lista.push({ cod: p.cod_imovel, situacao: p.ind_status || p.des_condic || '', tipo: p.ind_tipo || '', area: parseFloat(p.area) || null, haNa, geom: f.geometry })
    } catch (e) { }
  })
  lista.sort((a, b) => (b.haNa || 0) - (a.haNa || 0))
  return { lista, cortado: total > n * pag }
}

async function wanAnalisar() {
  if (!_wan.area || _wan.rodando) return
  const area = _wanAreaFinal(), km = _wanFaixa(), ha = turf.area(area) / 1e4
  if (ha > WAN_AREA_MAX_HA) { _wanToast(`Área grande demais (${_wanN(ha, 0)} ha). O limite é 5 milhões de ha.`, 'warning'); return }
  _wan.rodando = true; _wanPainelArea()
  const comCar = !!document.getElementById('wan-car')?.checked
  const res = { nome: _wan.nome, origem: _wan.origem, km, ha, haBase: turf.area(_wan.area) / 1e4, area, base: _wan.area, em: new Date() }
  try {
    res.perimetroKm = (area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates).reduce((s, pol) => s + turf.length(turf.lineString(pol[0]), { units: 'kilometers' }), 0)
    const c = turf.pointOnFeature(area).geometry.coordinates; res.centro = [c[1], c[0]]
  } catch (e) { }

  _wanStatus('Cruzando com as UCs, terras indígenas, assentamentos e municípios…')
  const [uc, ti, pa, mun] = await Promise.all(['uc_acre', 'ti_acre', 'assentamentos_acre', 'municipios_acre'].map(n => _wanJson(`../data/${n}.geojson`)))
  res.uc = uc ? wanCruzar(area, uc.features, p => p.nome_full || (p.sigla ? `${p.sigla} ${p.nome}` : p.nome)) : { erro: 'arquivo das UCs não carregou' }
  res.ti = ti ? wanCruzar(area, ti.features, p => p.terrai_nome) : { erro: 'arquivo das Terras Indígenas não carregou' }
  res.pa = pa ? wanCruzar(area, pa.features, p => p.nome_completo || p.nome) : { erro: 'arquivo dos assentamentos não carregou' }
  res.mun = mun ? wanCruzar(area, mun.features, p => p.nome) : { erro: 'arquivo dos municípios não carregou' }

  _wanStatus('Cruzando com o ZEE e consultando o banco, o PRODES e o CAR…')
  const tarefas = {
    zee2: (async () => { if (typeof _zeeCarregar !== 'function') throw new Error('ZEE indisponível'); if (typeof zeeManifesto === 'function') await zeeManifesto(); const reg = await _zeeCarregar('fase2_gestao'); return wanCruzar(area, reg.gj.features, p => p._titulo || (p.zona ? 'Zona ' + p.zona : 'Zona')) })(),
    zee3: (async () => { if (typeof zimCarregar !== 'function') throw new Error('ZEE indisponível'); const gj = await zimCarregar(); if (!gj) throw new Error('o arquivo do ZEE Fase III não carregou'); return zimDoImovel(area, zimPreparar(gj, turf.bbox(area))).map(c => ({ nome: zimRotulo(c), ha: c.ha })) })(),
    banco: (async () => { const { data, error } = await db.rpc('mapa_analisar_area', { p_geojson: area.geometry }); if (error) throw new Error(String(error.message || error).replace(/^analise:\s*/, '')); return data })(),
    prodes: _wanProdes(area, ha),
    car: comCar ? _wanCar(area, ha) : Promise.resolve(null),
  }
  const chaves = Object.keys(tarefas)
  const saidas = await Promise.allSettled(chaves.map(k => tarefas[k]))
  chaves.forEach((k, i) => { res[k] = saidas[i].status === 'fulfilled' ? saidas[i].value : { erro: saidas[i].reason?.message || 'falha' } })
  _wan.res = res; _wan.rodando = false; _wanPainelArea()
  const box = document.getElementById('wan-res'); if (box) box.innerHTML = wanResultadoHTML(res)
  const mo = document.getElementById('wan-mostrar-box'); if (mo) mo.hidden = false
  _wanDesenharResultado()
}

// ── Resultado no mapa (PRODES, alertas, focos, CAR) ─────────────────────
const WAN_CORES = { ate2007: '#B45309', anual: '#DC2626', alerta: '#7C3AED', foco: '#EA580C', car: '#2563EB' }

function _wanDesenharResultado() {
  if (_wan.resCamada) { _wan.mapa.removeLayer(_wan.resCamada); _wan.resCamada = null }
  const r = _wan.res; if (!r || !document.getElementById('wan-mostrar')?.checked) return
  const g = L.layerGroup()
  const pr = r.prodes
  if (pr && !pr.erro) {
    if (pr.historico.length) L.geoJSON({ type: 'FeatureCollection', features: pr.historico }, { style: { color: WAN_CORES.ate2007, weight: 0.6, fillColor: WAN_CORES.ate2007, fillOpacity: 0.35 }, interactive: false }).addTo(g)
    if (pr.anual.length) L.geoJSON({ type: 'FeatureCollection', features: pr.anual }, { style: { color: WAN_CORES.anual, weight: 0.6, fillColor: WAN_CORES.anual, fillOpacity: 0.45 }, interactive: false }).addTo(g)
  }
  const b = r.banco
  if (b && !b.erro) {
    ;(b.alertas || []).forEach(a => {
      if (a.poligono) L.geoJSON(a.poligono, { style: { color: WAN_CORES.alerta, weight: 2, fill: false }, interactive: false }).addTo(g)
      else if (a.lat != null) L.circleMarker([a.lat, a.lng], { radius: 5, color: WAN_CORES.alerta, weight: 2, fill: false, interactive: false }).addTo(g)
    })
    ;(b.focos || []).forEach(f => L.circleMarker([f.lat, f.lon], { radius: 4, color: '#fff', weight: 1, fillColor: WAN_CORES.foco, fillOpacity: 1, interactive: false }).addTo(g))
  }
  if (r.car && !r.car.erro) r.car.lista.forEach(c => L.geoJSON(c.geom, { style: { color: WAN_CORES.car, weight: 1, fill: false }, interactive: false }).addTo(g))
  _wan.resCamada = g.addTo(_wan.mapa)
}

// ── Resultado na gaveta ─────────────────────────────────────────────────
function _wanTab(titulo, lista, total, vazio) {
  if (lista && lista.erro) return `<div class="wan-sec"><h3>${titulo}</h3><p class="wan-nota">Não consultado: ${_wanEsc(lista.erro)}</p></div>`
  if (!lista || !lista.length) return `<div class="wan-sec"><h3>${titulo}</h3><p class="wan-nota">${vazio}</p></div>`
  return `<div class="wan-sec"><h3>${titulo} <span>${lista.length}</span></h3><table class="wan-tab"><tbody>${lista.slice(0, 12).map(x => `<tr><td>${_wanEsc(x.nome)}</td><td class="n">${_wanN(x.ha)} ha</td><td class="n">${_wanN(x.ha / total * 100, 1)}%</td></tr>`).join('')}</tbody></table>${lista.length > 12 ? `<p class="wan-nota">e mais ${lista.length - 12} (todas no relatório).</p>` : ''}</div>`
}

function _wanData(d) { if (!d) return '—'; const s = String(d).slice(0, 10).split('-'); return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(d) }

function wanResultadoHTML(r) {
  const pr = r.prodes, b = r.banco || {}
  const prodesH = !pr || pr.erro ? `<p class="wan-nota">PRODES não consultado${pr?.erro ? ': ' + _wanEsc(pr.erro) : ''}. A falta do dado não significa ausência de desmatamento.</p>`
    : (pr.totalHa > 0.01 ? `<p><b>${_wanN(pr.totalHa)} ha</b> desmatados (${_wanN(pr.totalHa / r.ha * 100, 1)}% da área): ${_wanN(pr.ate2007Ha)} ha até 2007 e ${_wanN(pr.anualHa)} ha de 2008 em diante (${_wanN(pr.posMarcoHa)} ha depois de 22/07/2008).</p>
      ${pr.anos.length ? `<table class="wan-tab"><tbody>${pr.anos.slice().reverse().slice(0, 10).map(a => `<tr><td>${a}</td><td class="n">${_wanN(pr.porAno[a])} ha</td></tr>`).join('')}</tbody></table>` : ''}`
      : '<p>O PRODES não registra desmatamento na área.</p>')
      + (pr && pr.falhas ? `<p class="wan-alerta">${pr.falhas} parte(s) da área não responderam no PRODES: o total pode estar incompleto.</p>` : '')
  let banco
  if (b.erro) banco = `<p class="wan-nota">Alertas, focos, embargos e autorizações não consultados: ${_wanEsc(b.erro)}</p>`
  else {
    const al = b.alertas || [], fo = b.focos || [], emb = b.embargos || [], asv = b.asv || []
    const fa = b.focos_ano
    banco = `<p><b>${al.length}</b> alerta(s) nos últimos 90 dias${al.length ? ` (${_wanN(al.reduce((t, a) => t + (Number(a.area_na_analise_ha ?? a.area_ha) || 0), 0))} ha na área)` : ''}.</p>
      <p><b>${fo.length}</b> foco(s) de calor nos últimos 7 dias.</p>
      ${Array.isArray(fa) && fa.length ? `<p>Focos por ano (temporada de fogo, 1º/jul a 4/nov): ${fa.slice(-5).map(x => `${x.ano}: <b>${x.focos}</b>`).join(' · ')}.</p>` : (b.focos_ano_nota ? `<p class="wan-nota">${_wanEsc(b.focos_ano_nota)}</p>` : '')}
      <p><b>${emb.filter(e => e.situacao === 'vigente').length}</b> embargo(s) vigente(s) de ${emb.length} na área · <b>${asv.length}</b> autorização(ões) de supressão (ASV) com o ponto central na área${asv.length ? `, ${asv.filter(a => /vigente/i.test(a.situacao)).length} no prazo` : ''}.</p>
      ${Array.isArray(b.ocorrencias) ? `<p><b>${b.ocorrencias.length}</b> ocorrência(s) registrada(s) com ponto na área.</p>` : ''}`
  }
  const car = r.car == null ? '' : r.car.erro ? `<p class="wan-nota">CAR: ${_wanEsc(r.car.erro)}</p>`
    : `<p><b>${r.car.lista.length}</b> imóvel(is) do CAR tocam a área${r.car.lista.length ? ` (${_wanN(r.car.lista.reduce((t, c) => t + (c.haNa || 0), 0))} ha dentro dela)` : ''}.${r.car.cortado ? ' Lista cortada em 10 mil imóveis.' : ''}</p>`
  return `<div class="wan-resumo">
      <div><span>Área analisada</span><b>${_wanN(r.ha)} ha</b></div>
      <div><span>Perímetro</span><b>${_wanN(r.perimetroKm || 0)} km</b></div>
      <div><span>Desmatamento PRODES</span><b>${pr && !pr.erro ? _wanN(pr.totalHa) + ' ha' : '—'}</b></div>
    </div>
    ${r.km > 0 ? `<p class="wan-nota">Inclui uma faixa de ${_wanFaixaTexto(r.km)} em volta (área escolhida: ${_wanN(r.haBase)} ha).</p>` : ''}
    <div class="wan-acoes"><button type="button" class="btn btn-primary btn-sm" data-wan="relatorio">${_wanIc('printer')}Relatório (A4)</button></div>
    ${_wanTab('Unidades de Conservação', r.uc, r.ha, 'Nenhuma UC na área.')}
    ${_wanTab('Terras Indígenas', r.ti, r.ha, 'Nenhuma Terra Indígena na área.')}
    ${_wanTab('Assentamentos (INCRA)', r.pa, r.ha, 'Nenhum assentamento na área.')}
    ${_wanTab('Municípios', r.mun, r.ha, 'Fora dos municípios do Acre.')}
    ${_wanTab('ZEE Fase II (lei em vigor)', r.zee2, r.ha, 'Fora do ZEE Fase II.')}
    ${_wanTab('ZEE Fase III (subsídio, sem lei)', r.zee3, r.ha, 'Fora do ZEE Fase III.')}
    <div class="wan-sec"><h3>Desmatamento (PRODES)</h3>${prodesH}</div>
    <div class="wan-sec"><h3>Alertas, focos, embargos e autorizações</h3>${banco}</div>
    ${car ? `<div class="wan-sec"><h3>Imóveis do CAR</h3>${car}</div>` : ''}
    <p class="wan-aviso">Análise orientativa: cruza desenhos de escalas diferentes (ZEE 1:250 mil, PRODES 30 m). Não substitui laudo nem análise técnica. Nada desta análise fica guardado.</p>`
}

// ── Relatório na folha cartográfica ─────────────────────────────────────
function wanExtras(r) {
  const extras = [], desenhos = [], legenda = []
  const pr = r.prodes
  if (pr && !pr.erro) {
    if (pr.historico.length) { pr.historico.forEach(f => desenhos.push({ tipo: 'area', geom: f.geometry, cor: WAN_CORES.ate2007, preenchimento: WAN_CORES.ate2007, opacidade: 0.45, espessura: 0.1 })); legenda.push({ simbolo: 'rect', cor: WAN_CORES.ate2007, opacidade: 0.5, label: 'Desmatamento PRODES até 2007' }) }
    if (pr.anual.length) { pr.anual.forEach(f => desenhos.push({ tipo: 'area', geom: f.geometry, cor: WAN_CORES.anual, preenchimento: WAN_CORES.anual, opacidade: 0.55, espessura: 0.1 })); legenda.push({ simbolo: 'rect', cor: WAN_CORES.anual, opacidade: 0.6, label: 'Desmatamento PRODES de 2008 em diante' }) }
    if (desenhos.length) extras.push({ rotulo: 'Desmatamento', fonte: 'PRODES/INPE (TerraBrasilis)', desenhos: desenhos.splice(0), legenda: legenda.splice(0) })
  }
  const b = r.banco
  if (b && !b.erro) {
    const ds = [], lg = []
    ;(b.alertas || []).forEach(a => { if (a.poligono) ds.push({ tipo: 'area', geom: a.poligono, cor: WAN_CORES.alerta, preenchimento: 'none', opacidade: 0, espessura: 0.5 }); else if (a.lat != null) ds.push({ tipo: 'ponto', geom: { type: 'Point', coordinates: [a.lng, a.lat] }, cor: WAN_CORES.alerta, preenchimento: '#FFFFFF', opacidade: 1, raio: 1.2, espessura: 0.4 }) })
    if ((b.alertas || []).length) lg.push({ simbolo: 'rect', somente_borda: true, cor: WAN_CORES.alerta, opacidade: 1, label: 'Alertas dos últimos 90 dias' })
    ;(b.focos || []).forEach(f => ds.push({ tipo: 'ponto', geom: { type: 'Point', coordinates: [f.lon, f.lat] }, cor: '#FFFFFF', preenchimento: WAN_CORES.foco, opacidade: 1, raio: 1.1, espessura: 0.3 }))
    if ((b.focos || []).length) lg.push({ simbolo: 'circle', cor: WAN_CORES.foco, opacidade: 1, label: 'Focos de calor dos últimos 7 dias' })
    if (ds.length) extras.push({ rotulo: 'Alertas e focos', fonte: 'INPE (DETER, BDQueimadas) e NASA FIRMS, recebidos pelo SIGUC-AC', desenhos: ds, legenda: lg })
  }
  if (r.car && !r.car.erro && r.car.lista.length) extras.push({ rotulo: 'CAR', fonte: 'SICAR (consulta na hora)', desenhos: r.car.lista.slice(0, 2000).map(c => ({ tipo: 'area', geom: c.geom, cor: WAN_CORES.car, preenchimento: 'none', opacidade: 0, espessura: 0.25 })), legenda: [{ simbolo: 'rect', somente_borda: true, cor: WAN_CORES.car, opacidade: 1, label: 'Imóveis do CAR' }] })
  const ar = [{ tipo: 'area', geom: r.base.geometry, cor: WAN_COR, preenchimento: 'none', opacidade: 0, espessura: 0.9 }], lgA = [{ simbolo: 'rect', somente_borda: true, cor: WAN_COR, opacidade: 1, label: 'Área analisada' }]
  if (r.km > 0) { ar.unshift({ tipo: 'area', geom: r.area.geometry, cor: WAN_COR, preenchimento: 'none', opacidade: 0, espessura: 0.5, tracejado: '2 1.2' }); lgA.push({ simbolo: 'line', dash: true, cor: WAN_COR, opacidade: 1, label: `Faixa de ${_wanFaixaTexto(r.km)}` }) }
  extras.push({ rotulo: 'Área analisada', fonte: 'SIGUC-AC (área escolhida na hora)', desenhos: ar, legenda: lgA })
  return extras
}

function _wanPaginasTexto(pdf, ctx, r) {
  const sec = (t) => _pjrSecao(pdf, ctx, t), tab = (h, b, c) => _pjrTabela(pdf, ctx, h, b, c)
  const lista = (titulo, l) => {
    sec(titulo)
    if (l && l.erro) { tab(['Situação'], [['Não consultado: ' + l.erro]]); return }
    tab(['Nome', 'Área na análise', '% da área'], (l || []).map(x => [x.nome, `${_wanN(x.ha)} ha`, `${_wanN(x.ha / r.ha * 100, 1)}%`]), { 1: { cellWidth: 32, halign: 'right' }, 2: { cellWidth: 22, halign: 'right' } })
  }
  sec('Área analisada')
  tab(['Campo', 'Valor'], [
    ['Nome', r.nome],
    ['Origem', r.origem === 'desenho' ? 'desenhada no mapa' : r.origem === 'arquivo' ? 'arquivo enviado' : r.origem === 'projeto' ? 'item de projeto' : 'escolhida no mapa'],
    ['Área', `${_wanN(r.ha)} ha (${_wanN(r.ha / 100)} km²)`],
    ['Perímetro', `${_wanN(r.perimetroKm || 0)} km`],
    ['Faixa em volta', r.km > 0 ? `${_wanFaixaTexto(r.km)} (área escolhida: ${_wanN(r.haBase)} ha)` : 'sem faixa'],
    ['Centro (graus, SIRGAS 2000)', r.centro && typeof folGrausTexto === 'function' ? folGrausTexto(r.centro[0], r.centro[1]) : '—'],
    ['Centro (UTM)', r.centro && typeof folUtmTexto === 'function' ? (folUtmTexto(r.centro[0], r.centro[1]) || '—') : '—'],
  ], { 0: { cellWidth: 52, fontStyle: 'bold' } })
  lista('Unidades de Conservação', r.uc)
  lista('Terras Indígenas', r.ti)
  lista('Assentamentos (INCRA)', r.pa)
  lista('Municípios', r.mun)
  lista('ZEE Fase II (Lei Estadual nº 1.904/2007)', r.zee2)
  lista('ZEE Fase III (aprovado pelo CEMAF, sem lei)', r.zee3)

  const pr = r.prodes
  sec('Desmatamento (PRODES/INPE)')
  if (!pr || pr.erro) tab(['Situação'], [[`Não consultado${pr?.erro ? ': ' + pr.erro : ''}. A falta do dado não significa ausência de desmatamento.`]])
  else {
    tab(['Até 2007', 'De 2008 em diante', 'Depois de 22/07/2008', 'Total', '% da área'], [[`${_wanN(pr.ate2007Ha)} ha`, `${_wanN(pr.anualHa)} ha`, `${_wanN(pr.posMarcoHa)} ha`, `${_wanN(pr.totalHa)} ha`, `${_wanN(pr.totalHa / r.ha * 100, 1)}%`]])
    if (pr.anos.length) tab(['Ano PRODES', 'Desmatamento'], pr.anos.map(a => [String(a), `${_wanN(pr.porAno[a])} ha`]), { 1: { halign: 'right' } })
    if (pr.falhas) tab(['Aviso'], [[`${pr.falhas} parte(s) da área não responderam no PRODES: o total pode estar incompleto.`]])
  }

  const b = r.banco || {}
  sec('Alertas, focos, embargos e autorizações')
  if (b.erro) tab(['Situação'], [['Não consultado: ' + b.erro]])
  else {
    const al = b.alertas || []
    tab(['Alertas (90 dias)', 'Focos (7 dias)', 'Embargos (vigentes)', 'ASV', 'Ocorrências'], [[String(al.length), String((b.focos || []).length), `${(b.embargos || []).length} (${(b.embargos || []).filter(e => e.situacao === 'vigente').length})`, String((b.asv || []).length), Array.isArray(b.ocorrencias) ? String(b.ocorrencias.length) : 'sem acesso']])
    if (al.length) tab(['Data', 'Fonte', 'Tipo', 'Área do alerta', 'Área na análise'], al.map(a => [_wanData(a.data_referencia || a.data_deteccao), String(a.fonte || '—').toUpperCase(), a.tipo || '—', a.area_ha != null ? `${_wanN(a.area_ha)} ha` : '—', a.area_na_analise_ha != null ? `${_wanN(a.area_na_analise_ha)} ha` : 'ponto']))
    if (Array.isArray(b.focos_ano) && b.focos_ano.length) tab(['Ano (temporada de fogo)', 'Focos'], b.focos_ano.map(x => [String(x.ano), String(x.focos)]), { 1: { halign: 'right' } })
    if ((b.embargos || []).length) tab(['Fonte', 'Termo / auto', 'Data', 'Situação', 'Área', 'Nº do CAR'], b.embargos.map(e => [String(e.fonte || '').toUpperCase(), e.num_termo || e.num_auto || '—', _wanData(e.data_embargo), e.situacao || '—', e.area_ha != null ? `${_wanN(e.area_ha)} ha` : '—', e.cod_car || '—']))
    if ((b.asv || []).length) tab(['ASV', 'Emissão', 'Validade', 'Situação', 'Área', 'Nº do CAR'], b.asv.map(a => [a.numero || '—', _wanData(a.data_emissao), _wanData(a.data_validade), a.situacao || '—', a.area_ha != null ? `${_wanN(a.area_ha)} ha` : '—', a.cod_imovel || '—']))
    if (Array.isArray(b.ocorrencias) && b.ocorrencias.length) tab(['Data', 'Ocorrência', 'Tipo', 'Gravidade', 'Situação'], b.ocorrencias.map(o => [_wanData(o.data_ocorrencia), o.titulo || '—', o.tipo || '—', o.severidade || '—', o.status || '—']))
  }
  if (r.car) {
    sec('Imóveis do CAR (SICAR)')
    if (r.car.erro) tab(['Situação'], [['Não consultado: ' + r.car.erro]])
    else tab(['Nº do CAR', 'Situação', 'Tipo', 'Área declarada', 'Área na análise'], r.car.lista.map(c => [c.cod || '—', c.situacao || '—', c.tipo || '—', c.area != null ? `${_wanN(c.area)} ha` : '—', c.haNa != null ? `${_wanN(c.haNa)} ha` : '—']), { 0: { cellWidth: 70 } })
  }
  pdf.setFont('DMSans', 'normal'); pdf.setFontSize(7); pdf.setTextColor(107, 114, 128)
  const nota = pdf.splitTextToSize(`Análise orientativa feita em ${r.em.toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco' })}: cruza desenhos de escalas diferentes (ZEE 1:250 mil, PRODES 30 m, limites de UC, TI e assentamentos dos órgãos responsáveis). Áreas calculadas sobre o desenho, sem valor registral. Não substitui laudo nem análise técnica.`, ctx.W - 2 * ctx.m)
  if (ctx.y > ctx.H - ctx.base - 12) { pdf.addPage([ctx.W, ctx.H], ctx.W > ctx.H ? 'landscape' : 'portrait'); ctx.y = ctx.topo }
  pdf.text(nota, ctx.m, ctx.y)
}

async function _wanMoldurasTexto(pdf, ctx, timbre, protocolo, total) {
  for (let i = 2; i <= total; i++) {
    pdf.setPage(i)
    const t = folTimbreSVG(ctx.W, ctx.m, timbre, { modulo: 'Análise de área — Mapa das UCs', protocolo })
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ctx.W} ${ctx.H}" width="${ctx.W}mm" height="${ctx.H}mm">${t.svg}${folRodapeSVG(ctx.W, ctx.H, ctx.m, { cab: timbre?.cab, protocolo, pagina: i, total })}</svg>`
    await folDesenharNoPdf(pdf, { svg, larguraMm: ctx.W, alturaMm: ctx.H })
  }
}

async function wanRelatorio() {
  const r = _wan.res
  if (!r || typeof folAbrirPrevia !== 'function') return
  let timbre = null, protocolo = null
  const preparar = (async () => {
    const [t, p] = await Promise.all([
      folPrepararTimbre('monitoramento'),
      (async () => { try { return typeof gerarProtocolo === 'function' ? await gerarProtocolo() : null } catch (e) { return null } })(),
      folCarregarLibs(),
    ])
    timbre = t; protocolo = p
  })()
  const bb = turf.bbox(r.area), fx = Math.max((bb[2] - bb[0]) * 0.15, 0.005), fy = Math.max((bb[3] - bb[1]) * 0.15, 0.005)
  const bbox = [bb[0] - fx, bb[1] - fy, bb[2] + fx, bb[3] + fy]
  const nomePessoa = (typeof appState !== 'undefined' && appState.usuario && (appState.usuario.nome_completo || appState.usuario.nome)) || null
  const titulo = 'Análise de área: ' + r.nome
  const subtitulo = `${_wanN(r.ha)} ha${r.km > 0 ? ' com faixa de ' + _wanFaixaTexto(r.km) : ''} · ${r.em.toLocaleDateString('pt-BR')}`
  const gerarFolha = (o, total) => {
    const lido = folLerMapa(bbox, { mapa: _wan.mapa })
    let fundo = o.fundo || 'esri', fundoNota = null
    if (fundo === 'tela') {
      const modo = typeof modoMapaAtual !== 'undefined' ? modoMapaAtual : 'satelite'
      fundo = FOLHA_FUNDO_DA_TELA[modo] || 'esri'
      if (['satelite', 'hibrido', 'ruas'].includes(modo)) fundoNota = 'na tela: Google, que não libera a imagem para impressão'
    }
    return folMontar({ ...o, bbox, fundo, fundoNota, lido, extras: wanExtras(r), timbre, protocolo, elaborador: nomePessoa,
      origem: 'análise de área', modulo: 'Análise de área — Mapa das UCs', pagina: { n: 1, total } })
  }
  const montar = async (o, folhaPronta) => {
    const [W, H] = o.orientacao === 'retrato' ? [...FOLHA_FORMATOS[o.formato || 'A4']].reverse() : FOLHA_FORMATOS[o.formato || 'A4']
    const pdf = folNovoPdf(W, H)
    const ctx = { W, H, m: 8, topo: 30, base: 14, y: 30 }
    pdf.addPage([W, H], W > H ? 'landscape' : 'portrait')
    _wanPaginasTexto(pdf, ctx, r)
    const total = pdf.internal.getNumberOfPages()
    const folha = folhaPronta || await gerarFolha(o, total)
    pdf.setPage(1)
    await folDesenharNoPdf(pdf, folha)
    await _wanMoldurasTexto(pdf, ctx, timbre, protocolo, total)
    return { pdf, total, folha }
  }
  folAbrirPrevia({
    titulo, valores: { titulo, subtitulo, fundo: 'esri' }, nomeArquivo: 'analise-de-area',
    gerar: async o => {
      await preparar
      const res = await montar(o)
      return { folha: res.folha, nota: `O PDF tem ${res.total} ${res.total === 1 ? 'página' : 'páginas'}: esta folha e ${res.total - 1} com o que há dentro da área.`, pdf: async () => (await montar(o, res.folha)).pdf }
    },
  })
}
