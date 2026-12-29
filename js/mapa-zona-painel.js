// ── Zona de manejo no Mapa das UCs · painel de desmatamento ─────────
// Mesma moldura do painel do CAR (cpnMoldura/cpnMostrar, js/mapa-car-painel.js) e a mesma consulta ao
// PRODES e aos focos (js/mapa-car-dados.js). O que muda é a leitura: vale a regra da própria zona (SNUC e
// Plano de Manejo), sem Reserva Legal nem Código Florestal, que são do imóvel rural.
// Prefixo `zp`. A feição, o guardado e os desenhos seguem nas variáveis da página (_zonaProdes*).

const _ZONA_GRUPO_PROTECAO = new Set(['ZI', 'ZP', 'ZOC', 'ZUP', 'ZUE', 'ZUC'])
const _ZONA_GRUPO_USO = new Set(['ZEX', 'ZPR', 'ZPO', 'ZOT'])

// Usada também pela lista de todas as zonas (pages/mapa.html, _abrirRelatorioZonasLote): `cor` é do ranking
function _enquadrarZona(cod) {
  if (_ZONA_GRUPO_PROTECAO.has(cod)) return { tom: 'er', cor: '#dc2626', rotulo: 'Zona de proteção: apurar',
    texto: 'A supressão de vegetação é, em regra, vedada nesta zona. O que o PRODES mostra precisa ser apurado.' }
  if (_ZONA_GRUPO_USO.has(cod)) return { tom: 'al', cor: '#d97706', rotulo: 'Zona de uso sustentável: verificar autorização',
    texto: 'O uso é permitido, mas o PRODES mostra corte raso. Verificar se há plano de manejo aprovado ou autorização.' }
  if (cod === 'ZOA') return { tom: 'al', cor: '#ca8a04', rotulo: 'Zona de amortecimento: uso regulado',
    texto: 'Verificar se a supressão respeitou as normas do entorno.' }
  return { tom: '', cor: '#6b7280', rotulo: 'Zona sem regra cadastrada', texto: 'Avaliar caso a caso, pelo Plano de Manejo.' }
}

// Chave estável por feição (UC + código + retângulo arredondado)
function _zonaKey(f) {
  const p = f.properties || {}
  let bb = ''
  try { bb = turf.bbox(f).map(n => n.toFixed(3)).join(',') } catch (e) { }
  return `${p.uc_nome || ''}::${p.zona_codigo || ''}::${bb}`
}

// `comFocos: false` na análise de todas as zonas, que só usa o desmatamento
async function _fetchProdesZona(f, comFocos = true) {
  if (!f?.geometry) return { erro: 'Esta zona não tem desenho válido.' }
  const [pr, fo] = await Promise.allSettled([_cpnProdesFeicoes(f, 0.005), comFocos ? cpnFocosPorAno(f.geometry) : Promise.resolve(null)])
  if (pr.status === 'rejected') { console.warn('[zona] PRODES', pr.reason); return { erro: cpnErroRede(pr.reason) } }
  const anual = _cpnRecortar(f, pr.value.anual, false, []), historico = _cpnRecortar(f, pr.value.historico, true, [])
  ;[...anual.geojsonFeatures, ...historico.geojsonFeatures].forEach(x => { delete x.properties.clf })     // a leitura do Código Florestal não vale para zona
  return {
    anual, historico, totalGeral: anual.totalHa + historico.totalHa, anosAnual: Object.keys(anual.porAno).sort(),
    areaZona: parseFloat(String(f.properties?.hectares || '').replace(',', '.')) || turf.area(f) / 10000,
    incompleto: pr.value.incompleto, focos: fo.status === 'fulfilled' ? fo.value : _cpnFocosFalha(fo.reason),
  }
}
const _zpCompleta = d => !!d && !d.erro && !!d.focos && !d.focos.erro && !d.incompleto

function zpMontar() {
  const el = cpnMoldura('zona-prodes-panel', 'Desmatamento na zona de manejo')
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-zp]'); if (!b) return
    if (b.dataset.zp === 'fechar') fecharProdesZona()
    else if (b.dataset.zp === 'analisar') abrirProdesZona(_zonaProdesFeatAtual)
    else if (b.dataset.zp === 'camada') _zpCamada(b.dataset.v, b)
  })
  if (typeof MapaCatalogo !== 'undefined') MapaCatalogo.registrar({
    id: 'zona-analise', grupo: 'territorio', nome: 'Análise da zona aberta', fonte: 'PRODES/INPE e FIRMS/NASA', tipo: 'temporaria',
    ligada: () => Object.values(_prodesZonaLayers).some(Boolean),
    ligar: on => { if (!on) { _limparProdesZonaLayers(); _zpPintarChips() } },
    camadas: () => Object.values(_prodesZonaLayers).filter(Boolean),
    legenda: () => [
      _prodesZonaLayers.anual && { simbolo: 'rect', cor: ZP_COR.anual, opacidade: .5, label: 'Desmatamento na zona, de 2008 em diante', curto: 'De 2008 em diante' },
      _prodesZonaLayers.hist && { simbolo: 'rect', cor: ZP_COR.hist, opacidade: .5, label: 'Desmatamento na zona, até 2007', curto: 'Até 2007' },
      _prodesZonaLayers.focos && { simbolo: 'circle', cor: CPN_COR.foco, label: 'Focos de calor na zona', curto: 'Focos de calor' },
    ].filter(Boolean),
  })
}
const ZP_COR = { anual: '#dc2626', hist: '#c2410c' }

function analisarProdesZona(zid) {
  const f = _zonaFeatRegistro.get(zid)
  if (!f) { toast('Zona não encontrada. Clique nela de novo no mapa.', 'warning'); return }
  try { mapaL.closePopup() } catch (e) { }
  abrirProdesZona(f)
}

function abrirProdesZona(f) {
  if (!f || !document.getElementById('zona-prodes-panel')) return
  _limparProdesZonaLayers(); cpnFecharOutros('zona')
  _zonaProdesFeatAtual = f
  const p = f.properties || {}, meta = _zonaMeta(p.zona_codigo, p._corCamada), corpo = cpnParte('zona-prodes-panel', 'corpo'), key = _zonaKey(f)
  cpnParte('zona-prodes-panel', 'cab').innerHTML = `<div class="cpn-cab-l"><h2>${cpnEsc(meta.nome || p.zona_nome || 'Zona de manejo')}</h2>
      <button type="button" class="wg-btn-ic" data-zp="fechar" title="Fechar" aria-label="Fechar o painel da zona">${bico('x')}</button></div>
    <p class="cpn-peq">${cpnEsc([p.zona_codigo, p.uc_nome].filter(Boolean).join(', '))}</p>`
  cpnMostrar('zona-prodes-panel', true)
  corpo.scrollTop = 0
  const g = _zonaProdesCache.get(key)
  if (_zpCompleta(g)) { corpo.innerHTML = zpHTML(g, f); return }
  corpo.innerHTML = `<p class="cpn-peq cpn-carrega" role="status">Consultando o INPE e os focos de calor…</p>${_cpnEspera(3)}${_cpnSec('Ano a ano', _cpnEspera(4))}`
  _fetchProdesZona(f).then(d => {
    _zonaProdesCache.set(key, d)
    if (_zonaProdesFeatAtual === f && cpnAberto('zona-prodes-panel')) corpo.innerHTML = zpHTML(d, f)
  })
}
function fecharProdesZona() {
  cpnMostrar('zona-prodes-panel', false)
  _zonaProdesFeatAtual = null
  _limparProdesZonaLayers()
}

function zpHTML(d, f) {
  const p = f?.properties || {}
  if (!d || d.erro) return `<section class="cpn-sec"><p class="cpn-er">${cpnEsc(d?.erro || 'A consulta falhou.')} A falta do dado não quer dizer que não houve desmatamento.</p>
    <button type="button" class="btn btn-secondary cpn-b" data-zp="analisar">${bico('refresh-cw')}Tentar de novo</button></section>`
  const enq = _enquadrarZona(p.zona_codigo), meta = _zonaMeta(p.zona_codigo, p._corCamada), sem = d.totalGeral < 0.01, pct = d.areaZona > 0 ? d.totalGeral / d.areaZona * 100 : 0
  const frase = sem ? (d.incompleto ? 'Nenhum desmatamento encontrado, mas parte da consulta ao INPE falhou.' : 'O PRODES não registra desmatamento nesta zona.')
    : `${cpnN2(d.totalGeral)} ha desmatados na zona${d.anosAnual.length ? `, o mais recente em ${d.anosAnual[d.anosAnual.length - 1]}` : ', todos até 2007'}.`
  return `<p class="cpn-passo"><b>${cpnEsc(frase)}</b></p>
    ${d.incompleto ? '<p class="cpn-al cpn-aviso">Parte da consulta ao INPE falhou: o total pode ser maior.</p>' : ''}
    ${cpnNumerosHTML([[`${cpnN2(d.totalGeral)} ha`, `desmatados, ${cpnN1(pct)}% da zona`], [`${cpnN2(d.historico.totalHa)} ha`, 'até 2007'], [d.focos.erro ? '?' : cpnN2(d.focos.total), d.focos.erro ? 'focos não consultados' : 'focos de calor dentro']])}
    ${sem ? '' : _cpnSec('Regra da zona', `<p${enq.tom ? ` class="cpn-${enq.tom}"` : ''}><b>${cpnEsc(enq.rotulo)}</b></p><p>${cpnEsc(enq.texto)}</p>${meta.base_legal ? `<p class="cpn-peq">Base: ${cpnEsc(meta.base_legal)}</p>` : ''}`)}
    ${_cpnSec('Ano a ano', cpnAnosHTML(d) + (d.focos.erro ? '<button type="button" class="wg-link" data-zp="analisar">Consultar os focos de novo</button>' : ''))}
    ${_cpnSec('Mostrar no mapa', `<div class="cpn-chips">${[['anual', 'Desmate de 2008 em diante'], ['hist', 'Desmate até 2007'], ['focos', 'Focos de calor']].map(([k, r]) => `<button type="button" class="mesa-chip" data-zp="camada" data-v="${k}" aria-pressed="${!!_prodesZonaLayers[k]}">${r}</button>`).join('')}</div>`)}
    <details class="cpn-det"><summary>Fontes e precisão${bico('chevron-down')}</summary><div class="cpn-det-c"><p>Área da zona: ${cpnN2(d.areaZona)} ha.</p>
      <p>O PRODES (INPE) usa imagens de 30 m. Para uso oficial, confirme no INPE. O ano PRODES vai de agosto a julho.</p><p>Focos: satélites MODIS e VIIRS (NASA), de julho a 4 de novembro de cada ano.</p>
      <a class="btn btn-secondary cpn-b" href="https://terrabrasilis.dpi.inpe.br/app/dashboard/deforestation/biomes/amazon/increments" target="_blank" rel="noopener noreferrer">${bico('external-link')}Painel oficial do PRODES</a></div></details>`
}

// ── Desenhos da zona no mapa ────────────────────────────────────────────
function _limparProdesZonaLayers() {
  let havia = false
  ;['anual', 'hist', 'focos'].forEach(t => { if (_prodesZonaLayers[t]) { mapaL.removeLayer(_prodesZonaLayers[t]); _prodesZonaLayers[t] = null; havia = true } })
  if (havia) _atualizarLegendaMapa()
}
const _zpPintarChips = () => document.querySelectorAll('#zona-prodes-panel [data-zp="camada"]').forEach(b => b.setAttribute('aria-pressed', !!_prodesZonaLayers[b.dataset.v]))
async function _zpCamada(k, btn) {
  if (_prodesZonaLayers[k]) { mapaL.removeLayer(_prodesZonaLayers[k]); _prodesZonaLayers[k] = null; _zpPintarChips(); _atualizarLegendaMapa(); return }
  const f = _zonaProdesFeatAtual, d = f && _zonaProdesCache.get(_zonaKey(f)); if (!d || d.erro) return
  let camada
  if (k === 'focos') {
    if (d.focos.erro || !d.focos.total) { toast(d.focos.erro ? 'Os focos de calor não puderam ser consultados.' : 'Não há foco de calor dentro desta zona.', 'info'); return }
    const fim = btnEspera(btn); let pts
    try { pts = await cpnFocosPontos(f, d.focos.porAno) } catch (e) { console.warn('[zona] pontos dos focos', e); toast('Não foi possível buscar os pontos dos focos agora.', 'error'); return } finally { fim() }
    if (_zonaProdesFeatAtual !== f || _prodesZonaLayers.focos) return
    camada = cpnCamadaFocos(pts)
  } else {
    const feats = (k === 'anual' ? d.anual : d.historico).geojsonFeatures
    if (!feats.length) { toast(k === 'anual' ? 'Não há desmatamento de 2008 em diante nesta zona.' : 'Não há desmatamento de até 2007 nesta zona.', 'info'); return }
    camada = cpnCamadaProdes(feats, () => ZP_COR[k])
  }
  _prodesZonaLayers[k] = camada.addTo(mapaL)
  _zpPintarChips(); _atualizarLegendaMapa()
}
