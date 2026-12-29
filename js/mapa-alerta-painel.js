// ── Alerta de desmatamento no Mapa das UCs · painel de análise ──────
// Prefixo `alp`. Mesma moldura do imóvel do CAR (js/mapa-car-painel.js) e as mesmas consultas
// (js/mapa-car-dados.js). Duas leituras, sempre separadas:
// - No alerta: o que há DENTRO do desenho do alerta (o DETER traz o polígono; sem ele, 100 m em volta do ponto).
// - Em volta: o que já houve num raio de ALP_RAIO_KM, igual para todo alerta.
// O painel antigo somava o RETÂNGULO em volta da UC inteira (com terra de fora dela) e, com o INPE fora do ar,
// dizia "nenhum desmatamento". A UC inteira se lê no Painel de Fogo e Desmatamento, que tem a conta certa.
// Nada de crime, pena ou "ilegal": é imagem de satélite (docs/car/textos-para-o-juridico.md).

const ALP_RAIO_KM = 5
const ALP_TIPO = { desmatamento: 'Desmatamento', degradacao: 'Degradação da floresta', queimada: 'Queimada' }
const ALP_FONTE = { FIRMS: 'FIRMS/NASA', DETER: 'DETER/INPE', BDQUEIMADAS: 'BDQueimadas/INPE', PRODES: 'PRODES/INPE' }
const ALP_SEV = { critica: ['Severidade crítica', 'er', 'Acionar a fiscalização agora'], alta: ['Severidade alta', 'er', 'Responder em até 24 horas'],
  media: ['Severidade média', 'al', 'Conferir em campo'], baixa: ['Severidade baixa', '', 'Acompanhar pelas próximas imagens'] }
const ALP_ASV = { vigente: 'no prazo', vencida: 'vencida', suspensa: 'suspensa', cancelada: 'cancelada' }
const ALP_COR = '#7c3aed'
const ALP_ABAS = [['al', 'No alerta'], ['vo', 'Em volta']]
const _alp = { a: null, aba: 'al', dados: new Map(), camadas: {} }      // dados: por alerta, { lugar, volta, area, circulo }

const alpTipo = a => ALP_TIPO[a.tipo] || String(a.tipo || 'Alerta').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
const _alpParte = p => cpnParte('alerta-panel', p)
const _alpVale = a => _alp.a === a && cpnAberto('alerta-panel')

function alpMontar() {
  const el = cpnMoldura('alerta-panel', 'Análise do alerta')
  el.querySelector('.cpn-corpo').setAttribute('role', 'tabpanel')
  el.addEventListener('click', _alpClique)
  el.querySelector('.cpn-abas').addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
    e.preventDefault(); alpAba(e.key === 'Home' ? 'al' : e.key === 'End' ? 'vo' : _alp.aba === 'al' ? 'vo' : 'al'); document.getElementById('alp-t-' + _alp.aba)?.focus()
  })
  if (typeof MapaCatalogo !== 'undefined') MapaCatalogo.registrar({
    id: 'alerta-analise', grupo: 'monitoramento', nome: 'Análise do alerta aberto', fonte: 'DETER e PRODES/INPE, FIRMS/NASA', tipo: 'temporaria',
    ligada: () => Object.keys(_alp.camadas).length > 0,
    ligar: on => { if (!on) { _alpLimpar(); _alpChips() } },
    camadas: () => Object.values(_alp.camadas),
    legenda: () => [
      _alp.camadas.desenho && { simbolo: 'rect', cor: ALP_COR, opacidade: .2, label: 'Desenho do alerta aberto', curto: 'Alerta aberto' },
      _alp.camadas.raio && { simbolo: 'line', cor: ALP_COR, label: `${ALP_RAIO_KM} km em volta do alerta`, curto: `${ALP_RAIO_KM} km em volta` },
      _alp.camadas.anual && { simbolo: 'rect', cor: ZP_COR.anual, opacidade: .5, label: 'Desmatamento em volta do alerta, de 2008 em diante', curto: 'De 2008 em diante' },
      _alp.camadas.hist && { simbolo: 'rect', cor: ZP_COR.hist, opacidade: .5, label: 'Desmatamento em volta do alerta, até 2007', curto: 'Até 2007' },
      _alp.camadas.focos && { simbolo: 'circle', cor: CPN_COR.foco, label: 'Focos de calor em volta do alerta', curto: 'Focos de calor' },
    ].filter(Boolean),
  })
}

// ── Consultas ───────────────────────────────────────────────────────────
// O desenho do alerta não vem com a lista (pesaria): é pedido ao abrir
async function _alpDesenho(a) {
  const ponto = turf.point([a._lng, a._lat])
  const r = { area: turf.circle(ponto, .1, { steps: 32 }), temDesenho: false, municipio: null, erro: null }
  if (!a.id) return r
  const { data, error } = await db.from('alertas_ambientais').select('poligono,municipio').eq('id', a.id).single()
  if (error) { r.erro = error.message; return r }
  r.municipio = data?.municipio || null
  if (/Polygon/.test(data?.poligono?.type || '')) { r.area = turf.feature({ type: data.poligono.type, coordinates: data.poligono.coordinates }); r.temDesenho = true }
  return r
}
async function _alpLugar(area) {
  const { data, error } = await db.rpc('mapa_analisar_area', { p_geojson: area.geometry })
  if (error || !data) { console.warn('[alerta] lugar', error); return { erro: true } }
  return { asv: data.asv || [], embargos: data.embargos || [], cargaEmbargos: data.embargos_carga || null }
}
function _alpDados(a) {
  let d = _alp.dados.get(a.id)
  if (!d) { d = { circulo: turf.circle([a._lng, a._lat], ALP_RAIO_KM, { steps: 64 }) }; _alp.dados.set(a.id, d) }
  return d
}
async function _alpConsultar(a) {
  const d = _alpDados(a)
  const desenho = d.desenho && !d.desenho.erro ? Promise.resolve(d.desenho) : _alpDesenho(a).then(x => (d.desenho = x))
  const pronta = d.volta && !d.volta.erro && !d.volta.focos.erro && !d.volta.incompleto
  const volta = pronta ? Promise.resolve() : _fetchProdesZona(d.circulo).then(x => { d.volta = x; if (_alpVale(a)) _alpCorpo() })
  const recentes = d.recentes !== undefined ? Promise.resolve() : cpnFocosRecentes(d.circulo).then(l => { d.recentes = l; if (_alpVale(a) && _alp.aba === 'vo') _alpCorpo() }).catch(e => console.warn('[alerta] focos recentes', e))
  const x = await desenho
  if (_alpVale(a)) { _alpDesenhar(x); _alpCorpo(); _alpRodape() }
  if (!d.lugar || d.lugar.erro) { d.lugar = await _alpLugar(x.area).catch(e => { console.warn('[alerta]', e); return { erro: true } }); if (_alpVale(a)) _alpCorpo() }
  await Promise.all([volta, recentes])
}

// ── Abrir e fechar ──────────────────────────────────────────────────────
function abrirAnaliseAlertaMapa(chave) {
  const a = window[chave]
  if (!a) { toast('Este alerta saiu da lista. Clique nele de novo.', 'warning'); return }
  if (!a._lat || !a._lng) { toast('Este alerta está sem a posição.', 'error'); return }
  try { mapaL.closePopup() } catch (e) { }
  cpnFecharOutros('alerta'); _alpLimpar()
  if (typeof _resumoAberto !== 'undefined' && _resumoAberto) fecharResumoAlertas(false)      // os dois ficam à direita; não conta como a pessoa dispensar o resumo
  _alp.a = a; _alp.aba = 'al'
  const sev = ALP_SEV[a.severidade]
  _alpParte('cab').innerHTML = `<div class="cpn-cab-l"><h2>${cpnEsc(alpTipo(a))}</h2><button type="button" class="wg-btn-ic" data-alp="fechar" title="Fechar" aria-label="Fechar o painel do alerta">${bico('x')}</button></div>
    ${sev ? `<p class="cpn-sit${sev[1] ? ' cpn-' + sev[1] : ''}">${sev[0]}</p>` : ''}<p class="cpn-peq">${cpnEsc([ALP_FONTE[a.fonte] || a.fonte, a.data_referencia ? 'imagem de ' + cpnData(a.data_referencia) : ''].filter(Boolean).join(', '))}</p>`
  cpnMostrar('alerta-panel', true)
  _alpAbas(); _alpRodape(); _alpCorpo(true)
  _alpConsultar(a).catch(e => console.warn('[alerta]', e))
}
function fecharAnaliseAlertaMapa() {
  if (!_alp.a && !cpnAberto('alerta-panel')) return
  _alp.a = null; _alpLimpar()
  cpnMostrar('alerta-panel', false)
}
function alpAba(aba) { _alp.aba = aba; _alpAbas(); _alpCorpo(true) }
function _alpAbas() {
  const el = _alpParte('abas'); el.hidden = false
  el.innerHTML = ALP_ABAS.map(([k, r]) => `<button type="button" role="tab" id="alp-t-${k}" data-alp="aba" data-v="${k}" aria-selected="${k === _alp.aba}" tabindex="${k === _alp.aba ? 0 : -1}">${r}</button>`).join('')
  _alpParte('corpo').setAttribute('aria-labelledby', 'alp-t-' + _alp.aba)
}
function _alpRodape() {
  const pe = _alpParte('pe'), x = _alp.a && _alp.dados.get(_alp.a.id)?.desenho; pe.hidden = false
  pe.innerHTML = `<button type="button" class="btn cpn-ouro" data-alp="projeto">${bico('polygon')}Criar projeto</button>
    <button type="button" class="btn btn-secondary" data-alp="ir">${bico('target')}Ver no mapa</button>
    <button type="button" class="btn btn-secondary" data-alp="area"${x?.temDesenho ? '' : ' disabled title="Este alerta não tem desenho, só o ponto"'}>${bico('polygon')}Analisar área</button>`
}
function _alpCorpo(topo) {
  const c = _alpParte('corpo'), a = _alp.a; if (!c || !a) return
  const y = topo ? 0 : c.scrollTop
  c.innerHTML = _alp.aba === 'al' ? alpAlertaHTML(a, _alpDados(a)) : alpVoltaHTML(a, _alpDados(a))
  c.scrollTop = y
}

// ── Aba "No alerta" ─────────────────────────────────────────────────────
const _alpUC = a => a.uc_nome || null
// O que o PRODES já registrava dentro do desenho (sai da consulta do entorno, que contém o alerta)
function alpJaAberto(d) {
  if (!d.volta || d.volta.erro || !d.desenho?.temDesenho) return null
  const an = _cpnRecortar(d.desenho.area, d.volta.anual.geojsonFeatures, false, []), hi = _cpnRecortar(d.desenho.area, d.volta.historico.geojsonFeatures, true, [])
  const anos = Object.keys(an.porAno).sort()
  return { ha: an.totalHa + hi.totalHa, ate: anos.length ? anos[anos.length - 1] : '2007', antigo: hi.totalHa }
}
function alpFrase(a, d) {
  const mun = d.desenho?.municipio, uc = _alpUC(a), ja = alpJaAberto(d)
  const t = `Alerta${a.area_ha ? ` de ${cpnN2(a.area_ha)} ha` : ''}${uc ? ` dentro da UC ${uc}` : ' fora das UCs'}${mun ? `, em ${mun}` : ''}.`
  return t + (ja && ja.ha >= .1 ? ` O PRODES já registrava ${cpnN2(ja.ha)} ha desmatados nesse lugar até ${ja.ate}.` : '')
}
function alpVerificar(a, d) {
  const l = [], ja = alpJaAberto(d), asv = d.lugar && !d.lugar.erro ? d.lugar.asv : null
  if (ALP_SEV[a.severidade]) l.push(`<b>${ALP_SEV[a.severidade][2]}:</b> é o indicado para ${ALP_SEV[a.severidade][0].toLowerCase()}.`)
  if (_alpUC(a)) l.push('Se o Plano de Manejo permite a atividade nesse lugar. Na UC, o que for contrário a ele é proibido (Lei 9.985/2000, art. 28).')
  if (a.tipo === 'desmatamento') {
    l.push(!asv ? 'Se há autorização de desmate no IBAMA ou no IMAC.' : asv.length ? 'Se a área aberta cabe na autorização que aparece acima.' : 'Se há autorização estadual, no IMAC. Na base do IBAMA não há nenhuma nesse lugar.')
    if (ja && ja.antigo >= .1) l.push('Se é área aberta antes de 2008: parte do lugar já aparecia desmatada até 2007.')
  } else if (a.tipo === 'degradacao') l.push('Em campo, se houve corte de madeira, fogo ou abertura da mata. O satélite mostra a floresta alterada, não a causa.')
  else if (a.tipo === 'queimada') l.push('Se há autorização de queima.')
  return l
}
function alpAlertaHTML(a, d) {
  const x = d.desenho, lu = d.lugar, uc = _alpUC(a), vig = lu && !lu.erro ? lu.embargos.filter(e => e.situacao === 'vigente') : []
  const coord = `${a._lat.toFixed(5)}, ${a._lng.toFixed(5)}`
  const registros = !lu ? _cpnEspera(2) : lu.erro ? `<p class="cpn-er">Não foi possível consultar. Isso não quer dizer que não há embargo nem autorização.</p><button type="button" class="btn btn-secondary cpn-b" data-alp="repetir">${bico('refresh-cw')}Tentar de novo</button>`
    : `<ul class="cpn-asv">${vig.length ? vig.slice(0, 5).map(e => `<li class="cpn-er"><b>Embargo vigente do ${cpnEsc(_REL_EMB_FONTE[e.fonte] || e.fonte)}</b><small>${[e.data_embargo ? 'De ' + cpnData(e.data_embargo) : '', e.num_termo ? 'termo ' + cpnEsc(e.num_termo) : e.num_auto ? 'auto ' + cpnEsc(e.num_auto) : '', e.area_ha != null ? `área embargada de ${cpnN2(e.area_ha)} ha` : ''].filter(Boolean).join(', ')}</small></li>`).join('') + (vig.length > 5 ? `<li>E mais ${vig.length - 5}.</li>` : '')
        : `<li>${lu.cargaEmbargos ? 'Nenhum embargo vigente do IBAMA nem do IMAC.' : 'A base de embargos não está carregada.'}</li>`}
      ${lu.asv.length ? lu.asv.slice(0, 5).map(v => `<li><b>Autorização nº ${cpnEsc(v.numero || '')}</b><small>${[cpnEsc(ALP_ASV[v.situacao] || v.situacao || ''), v.data_validade ? 'até ' + cpnData(v.data_validade) : '', v.area_ha != null ? cpnN2(v.area_ha) + ' ha' : ''].filter(Boolean).join(', ')}</small></li>`).join('') : '<li>Nenhuma autorização de desmate na base do IBAMA.</li>'}</ul>`
  return `<p class="cpn-passo"><b>${cpnEsc(alpFrase(a, d))}</b>${vig.length ? ` <b class="cpn-er">${vig.length === 1 ? 'Há embargo vigente' : `Há ${vig.length} embargos vigentes`} nesse lugar.</b>` : ''}</p>
    ${_cpnSec('Embargo e autorização nesse lugar', registros)}
    ${_cpnSec('O que verificar', `<ul class="alp-ver">${alpVerificar(a, d).map(t => `<li>${t}</li>`).join('')}</ul>`)}
    ${_cpnSec('Onde', _cpnDl([['UC', uc ? cpnEsc(uc) : 'Fora das UCs'], ['Município', cpnEsc(x?.municipio || '')], ['Área do alerta', a.area_ha ? cpnN2(a.area_ha) + ' ha' : ''],
      ['Coordenada', `<span class="cpn-n">${coord}</span> <button type="button" class="wg-link" data-alp="copiar" data-v="${coord}">Copiar</button>`]]))}
    ${x?.erro ? '<p class="cpn-al cpn-aviso">O desenho do alerta não veio: a consulta usou 100 m em volta do ponto.</p>' : ''}`
}

// ── Aba "Em volta" ──────────────────────────────────────────────────────
function alpVoltaHTML(a, d) {
  const v = d.volta, uc = _alpUC(a)
  if (!v) return `<p class="cpn-peq cpn-carrega" role="status">Consultando o INPE e os focos de calor…</p>${_cpnEspera(3)}${_cpnSec('Ano a ano', _cpnEspera(4))}`
  if (v.erro) return `<section class="cpn-sec"><p class="cpn-er">${cpnEsc(v.erro)} A falta do dado não quer dizer que não houve desmatamento.</p><button type="button" class="btn btn-secondary cpn-b" data-alp="repetir">${bico('refresh-cw')}Tentar de novo</button></section>`
  const ha = turf.area(d.circulo) / 10000, sem = v.totalGeral < .01, ult = v.anosAnual[v.anosAnual.length - 1], nr = d.recentes?.length || 0
  const frase = sem ? (v.incompleto ? `Nenhum desmatamento encontrado até ${ALP_RAIO_KM} km, mas parte da consulta ao INPE falhou.` : `O PRODES não registra desmatamento até ${ALP_RAIO_KM} km do alerta.`)
    : `${cpnN2(v.totalGeral)} ha desmatados até ${ALP_RAIO_KM} km do alerta${ult ? `, o mais recente em ${ult}` : ', todos até 2007'}.`
  const chips = [['raio', `${ALP_RAIO_KM} km em volta`], ['anual', 'Desmate de 2008 em diante'], ['hist', 'Desmate até 2007'], ['focos', 'Focos de calor']]
  return `${nr ? `<p class="cpn-er cpn-aviso">${bico('flame')}<b>${cpnPlural(nr, 'foco', 'focos')} de calor em volta nos últimos 3 dias.</b></p>` : ''}
    <p class="cpn-passo"><b>${cpnEsc(frase)}</b></p>
    ${v.incompleto ? '<p class="cpn-al cpn-aviso">Parte da consulta ao INPE falhou: o total pode ser maior.</p>' : ''}
    ${cpnNumerosHTML([[`${cpnN2(v.totalGeral)} ha`, `desmatados, ${cpnN1(v.totalGeral / ha * 100)}% da área`], [`${cpnN2(v.historico.totalHa)} ha`, 'até 2007'], [v.focos.erro ? '?' : cpnN2(v.focos.total), v.focos.erro ? 'focos não consultados' : 'focos de calor']])}
    ${_cpnSec('Ano a ano', cpnAnosHTML(v) + (v.focos.erro ? '<button type="button" class="wg-link" data-alp="repetir">Consultar os focos de novo</button>' : ''))}
    ${_cpnSec('Mostrar no mapa', `<div class="cpn-chips">${chips.map(([k, r]) => `<button type="button" class="mesa-chip" data-alp="camada" data-v="${k}" aria-pressed="${!!_alp.camadas[k]}">${r}</button>`).join('')}</div>`)}
    ${uc && a.uc_id ? _cpnSec('A UC inteira', `<a class="wg-link" href="painel-fogo-desmatamento.html#onde=uc&uc=${encodeURIComponent(a.uc_id)}">Fogo e desmatamento em ${cpnEsc(uc)}</a>`) : ''}
    <details class="cpn-det"><summary>Fontes e precisão${bico('chevron-down')}</summary><div class="cpn-det-c"><p>O raio de ${ALP_RAIO_KM} km dá ${cpnN2(ha)} ha. Não é a área de nenhum imóvel: para isso, clique no CAR.</p>
      <p>O PRODES (INPE) usa imagens de 30 m. Para uso oficial, confirme no INPE. O ano PRODES vai de agosto a julho.</p><p>Focos: satélites MODIS e VIIRS (NASA), de julho a 4 de novembro de cada ano.</p>
      <a class="btn btn-secondary cpn-b" href="https://terrabrasilis.dpi.inpe.br/app/dashboard/deforestation/biomes/amazon/increments" target="_blank" rel="noopener noreferrer">${bico('external-link')}Painel oficial do PRODES</a></div></details>`
}

// ── Desenhos no mapa ────────────────────────────────────────────────────
function _alpLimpar() {
  const havia = Object.keys(_alp.camadas).length
  Object.values(_alp.camadas).forEach(l => mapaL.removeLayer(l)); _alp.camadas = {}
  if (havia) _atualizarLegendaMapa()
}
const _alpChips = () => document.querySelectorAll('#alerta-panel [data-alp="camada"]').forEach(b => b.setAttribute('aria-pressed', !!_alp.camadas[b.dataset.v]))
function _alpDesenhar(x) {
  if (!x.temDesenho || _alp.camadas.desenho) return
  _alp.camadas.desenho = L.geoJSON(x.area, { interactive: false, style: { color: ALP_COR, weight: 2.5, fillColor: ALP_COR, fillOpacity: .12 } }).addTo(mapaL)
  _atualizarLegendaMapa()
}
async function _alpCamada(k, btn) {
  const a = _alp.a, d = a && _alpDados(a); if (!d) return
  if (_alp.camadas[k]) { mapaL.removeLayer(_alp.camadas[k]); delete _alp.camadas[k]; _alpChips(); _atualizarLegendaMapa(); return }
  let camada
  if (k === 'raio') camada = L.geoJSON(d.circulo, { interactive: false, style: { color: ALP_COR, weight: 2, dashArray: '6 5', fill: false } })
  else if (!d.volta || d.volta.erro) return
  else if (k === 'focos') {
    if (d.volta.focos.erro || !d.volta.focos.total) { toast(d.volta.focos.erro ? 'Os focos de calor não puderam ser consultados.' : 'Não há foco de calor em volta deste alerta.', 'info'); return }
    const fim = btnEspera(btn); let pts
    try { pts = await cpnFocosPontos(d.circulo, d.volta.focos.porAno) } catch (e) { console.warn('[alerta] pontos dos focos', e); toast('Não foi possível buscar os pontos dos focos agora.', 'error'); return } finally { fim() }
    if (!_alpVale(a) || _alp.camadas.focos) return
    camada = cpnCamadaFocos(pts)
  } else {
    const feats = (k === 'anual' ? d.volta.anual : d.volta.historico).geojsonFeatures
    if (!feats.length) { toast(k === 'anual' ? 'Não há desmatamento de 2008 em diante em volta deste alerta.' : 'Não há desmatamento de até 2007 em volta deste alerta.', 'info'); return }
    camada = cpnCamadaProdes(feats, () => ZP_COR[k])
  }
  _alp.camadas[k] = camada.addTo(mapaL)
  _alpChips(); _atualizarLegendaMapa()
}

async function _alpClique(e) {
  const b = e.target.closest('[data-alp]'), a = _alp.a; if (!b || !a) return
  const d = _alpDados(a)
  switch (b.dataset.alp) {
    case 'fechar': fecharAnaliseAlertaMapa(); break
    case 'aba': alpAba(b.dataset.v); break
    case 'camada': _alpCamada(b.dataset.v, b); break
    case 'projeto': abrirModalProjeto(a); break
    case 'copiar': try { await navigator.clipboard.writeText(b.dataset.v); toast('Coordenada copiada.', 'success') } catch (err) { toast('O navegador não deixou copiar. Selecione o número e copie.', 'warning') } break
    case 'area': if (d.desenho?.temDesenho) { fecharAnaliseAlertaMapa(); wanUsarArea(d.desenho.area, `Alerta de ${cpnData(a.data_referencia)}`, ALP_FONTE[a.fonte] || a.fonte) } break
    case 'ir': cpnEnquadrar(L.geoJSON(d.desenho?.area || turf.point([a._lng, a._lat])).getBounds(), 15); break
    case 'repetir': if (d.volta?.erro || d.volta?.focos?.erro) d.volta = null; if (d.lugar?.erro) d.lugar = null; _alpCorpo(); _alpConsultar(a).catch(err => console.warn('[alerta]', err)); break
  }
}

// ── O balão do alerta no mapa ───────────────────────────────────────────
function alpBalaoHTML(a, chave) {
  const s = ALP_SEV[a.severidade], linha = (r, v) => v ? `<div class="cp-row"><strong>${r}</strong><span>${v}</span></div>` : ''
  return `<div class="camada-popup alp-balao"><div class="cp-layer"><h3>${cpnEsc(alpTipo(a))}</h3>${s ? `<p class="${s[1] ? 'cpn-' + s[1] : ''}">${s[0]}</p>` : ''}
    ${linha('UC', cpnEsc(a.uc_nome || 'Fora das UCs'))}${linha('Área', a.area_ha ? cpnN2(a.area_ha) + ' ha' : '')}${linha('Imagem', cpnData(a.data_referencia) || '')}${linha('Fonte', cpnEsc(ALP_FONTE[a.fonte] || a.fonte || ''))}
    <button type="button" class="btn btn-primary" onclick="abrirAnaliseAlertaMapa('${chave}')">Analisar</button>
    <button type="button" class="btn btn-secondary" onclick="abrirModalProjeto(window['${chave}'])">Criar projeto</button></div></div>`
}
