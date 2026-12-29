// ── Imóvel do CAR no Mapa das UCs · dados e regras ──────────────────
// Fonte única (prefixo `cpn`) do que se diz de UM imóvel: o painel (js/mapa-car-painel.js) e o
// relatório em PDF (js/relatorio-car.js) leem daqui, para nunca dizerem números diferentes.
//
// Regras:
// - Situação: sempre a do SICAR ao vivo (_relSituacaoAtual, js/relatorio-car.js), nunca a da planilha.
// - UC: pelo DESENHO do imóvel, em qualquer forma de carregar o CAR (UC, município, assentamento, consulta).
// - Focos: dentro do polígono, pela RPC mapa_analisar_area (mesma definição da linha do tempo). O
//   /api/focos-proxy conta o RETÂNGULO em volta: só serve para os focos das últimas horas, filtrados aqui.
// - Autorização (ASV): RPC mapa_asv, pelo nº do CAR ou pelo ponto dentro do imóvel. "Não há autorização"
//   só se a consulta respondeu.
// - Falha de consulta nunca vira zero: PRODES, focos e autorizações dizem que não foram consultados.
// - Desmate sem autorização localizada é "a verificar". O sistema não afirma infração nem crime
//   (textos em revisão pelo Jurídico: docs/car/textos-para-o-juridico.md).

const CPN_HA_MIN = 0.1                // abaixo disso é ruído de divisa
const CPN_PRODES_MARCO = 2009         // o ano PRODES 2009 vai de ago/2008 a jul/2009: 1º inteiro depois de 22/07/2008 (= CARUC_PRODES_MARCO)
const CPN_PRODES_TETO = 2000          // o /api/prodes-proxy corta aqui, em silêncio
const CPN_COR = { consolidado: '#c2410c', autorizado: '#16a34a', a_verificar: '#dc2626', foco: '#f97316' }   // cores de dado, as mesmas no mapa e no PDF

const cpnN2 = v => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const cpnN1 = v => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const cpnPlural = (n, um, varios) => `${Number(n).toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
const cpnCod = f => f?.properties?.cod_imovel || null

// Data pura fica como está; data com hora é lida no dia do Acre
function cpnData(v) {
  if (!v) return ''
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split('-').reverse().join('/')
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR', { timeZone: 'America/Rio_Branco' })
}

const CPN_TIPO = { IRU: 'Imóvel rural (IRU)', AST: 'Assentamento (AST)', PCT: 'Povos e comunidades tradicionais (PCT)' }
const cpnTipo = t => CPN_TIPO[String(t || '').toUpperCase()] || t || '—'

// A planilha vence onde só ela tem o dado; módulos e área também vêm do SICAR (m_fiscal)
const cpnModulos = (p, local) => parseFloat(local?.num_modulo) || parseFloat(p?.m_fiscal) || parseFloat(p?.mod_fiscal) || 0
const cpnPequena = m => m > 0 && m <= 4
const cpnArea = (f, local) => parseFloat(local?.num_area_i) || parseFloat(f?.properties?.area) || (f?.geometry ? turf.area(f) / 10000 : 0)

// O formato de car_mascarar_documento (banco), o mesmo do CAR na UC. Um formato só, de propósito: dois
// recortes diferentes do mesmo CPF, juntos, mostrariam o número inteiro.
function cpnMascararDoc(v) {
  const d = String(v ?? '').replace(/\D/g, '')
  if (!d) return ''
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : d.length === 14 ? `**.${d.slice(2, 5)}.${d.slice(5, 8)}/****-**` : '***'
}

// Situação + condição, como o SICAR informa. `tom` é a cor do texto na tela.
function cpnSituacao(p, local) {
  const s = _relSituacaoAtual(local || {}, p || {})
  const cod = String(p?.status_imovel || local?.ind_status || '').trim().toUpperCase()
  const cond = String(s.condicao || '').trim()
  const cancelado = cod === 'CA' || /cancel/i.test(cond)
  const minus = cond ? cond.charAt(0).toLowerCase() + cond.slice(1) : ''
  const status = s.status && s.status !== '—' && s.status !== cond ? s.status : ''
  const texto = cancelado ? (/cancel/i.test(cond) ? cond : 'Cancelado' + (minus ? ', ' + minus : ''))
    : [status, minus].filter(Boolean).join(', ') || 'Situação não informada pelo SICAR'
  const tom = cancelado || cod === 'SU' ? 'er' : cod === 'PE' || /aguardando|pend/i.test(cond) ? 'al' : /em an[aá]lise/i.test(cond) ? 'in' : cod === 'AT' ? 'ok' : ''
  const atual = cpnData(p?.data_atualizacao)
  const sub = (cancelado ? 'O SICAR não informa a data do cancelamento. ' : '') + (atual ? `Última atualização no SICAR em ${atual}` : '')
  return { texto: texto.charAt(0).toUpperCase() + texto.slice(1), sub: sub.trim(), tom, cancelado }
}

// ── UCs que o imóvel toca ───────────────────────────────────────────────
let _cpnUcs = null
async function cpnUcsGeo() {
  if (typeof _ucGeojson !== 'undefined' && _ucGeojson?.features?.length) return _ucGeojson.features
  if (!_cpnUcs) _cpnUcs = fetch('../data/uc_acre.geojson').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() }).then(g => g.features || [])
  try { return await _cpnUcs } catch (e) { _cpnUcs = null; throw e }
}

const _cpnToca = (a, b) => !(a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1])
function _cpnIntersecao(a, b) {
  try { return turf.intersect(a, b) } catch (e) { return null }
}
const _cpnHaComum = (a, b) => { const i = _cpnIntersecao(a, b); return i ? turf.area(i) / 10000 : 0 }

const cpnUcNome = p => (p?.categoria ? p.categoria + ' ' : p?.sigla ? p.sigla + ' ' : '') + (p?.nome || '')
const cpnUcGrupo = p => p?.grupo === 'PI' ? 'proteção integral' : p?.grupo === 'US' ? 'uso sustentável' : ''

async function cpnDiagnosticar(f) {
  if (!f?.geometry) return { erro: 'O SICAR não trouxe o desenho deste imóvel.' }
  const desenhoHa = turf.area(f) / 10000, bb = turf.bbox(f), areaCAR = parseFloat(f.properties?.area) || desenhoHa
  let feats
  try { feats = await cpnUcsGeo() } catch (e) { return { erro: 'Os limites das UCs não carregaram.', areaCAR } }
  const ucs = []
  for (const uc of feats) {
    if (!uc.geometry || !_cpnToca(turf.bbox(uc), bb)) continue
    const ha = _cpnHaComum(f, uc)
    if (ha < CPN_HA_MIN) continue
    const pct = Math.min(100, ha / desenhoHa * 100)
    ucs.push({ nome: uc.properties?.nome || '', rotulo: cpnUcNome(uc.properties), grupo: cpnUcGrupo(uc.properties), ha: pct >= 99.95 ? areaCAR : ha, pct: pct >= 99.95 ? 100 : pct })
  }
  ucs.sort((a, b) => b.ha - a.ha)
  return { erro: null, areaCAR, ucs, emUC: ucs.length > 0, ucNome: ucs[0]?.nome || null, areaUC: ucs[0]?.ha || 0, pctUC: ucs[0]?.pct || 0 }
}

// ── Outros CARs no mesmo lugar (só entre os carregados no mapa) ─────────
async function cpnSobreposicoes(f, lista) {
  if (!f?.geometry) return []
  const cod = cpnCod(f), bb = turf.bbox(f), base = turf.area(f) / 10000, out = []
  let feitos = 0
  for (const o of (lista || [])) {
    if (!o?.geometry || cpnCod(o) === cod || !_cpnToca(turf.bbox(o), bb)) continue
    const ha = _cpnHaComum(f, o)
    if (++feitos % 40 === 0) await new Promise(r => setTimeout(r))      // imóvel enorme cruza centenas: não travar a tela
    if (ha < CPN_HA_MIN) continue
    const pct = Math.min(100, ha / base * 100), s = cpnSituacao(o.properties)
    out.push({ cod: cpnCod(o), ha, pct, cobre: pct >= 99.5, area: parseFloat(o.properties?.area) || turf.area(o) / 10000,
      cancelado: s.cancelado, status: s.cancelado ? 'Cancelado' : _traduzStatusCAR(o.properties?.status_imovel || o.properties?.ind_status || '').replace('—', 'CAR'), inscrito: o.properties?.dat_criacao || null })
  }
  return out.sort((a, b) => b.ha - a.ha)
}

// ── Autorizações de desmate (ASV) ───────────────────────────────────────
let _cpnAsv = null
function cpnAsvBase() {
  if (!_cpnAsv) {
    _cpnAsv = (async () => {
      const { data, error } = await db.rpc('mapa_asv')
      if (error || !data) throw new Error(error?.message || 'sem resposta')
      return { lista: data.asv || [], carga: data.carga || null }
    })()
    _cpnAsv.catch(() => { _cpnAsv = null })      // falhou: a próxima abertura tenta de novo
  }
  return _cpnAsv
}
async function cpnAsvDoImovel(f) {
  const base = await cpnAsvBase(), cod = String(cpnCod(f) || '').toUpperCase()
  const dentro = a => { try { return a.lat != null && turf.booleanPointInPolygon(turf.point([a.lon, a.lat]), f) } catch (e) { return false } }
  return { carga: base.carga, lista: base.lista.filter(a => (cod && String(a.cod_imovel || '').toUpperCase() === cod) || dentro(a)).map(a => ({
    num_asv: a.numero, area_ha: a.area_ha, data_emissao: a.data_emissao, data_validade: a.data_validade, tipo_supressao: a.finalidade, status: a.situacao })) }
}

// ── Embargos (IBAMA e IMAC): a regra é _relEmbargos (js/relatorio-car.js), a mesma do PDF ──
const _cpnEmb = new Map()
function cpnEmbargos(f) {
  const cod = cpnCod(f)
  if (_cpnEmb.has(cod)) return Promise.resolve(_cpnEmb.get(cod))
  return _cpnUmaVez('e' + cod, async () => { const r = await _relEmbargos(f?.geometry ? turf.feature(f.geometry) : null, cod); if (!r.falhou) _cpnEmb.set(cod, r); return r })
}
const cpnEmbVigentes = r => (r?.lista || []).filter(e => e.situacao === 'vigente')
const cpnEmbFonte = e => _REL_EMB_FONTE[e.fonte] || String(e.fonte || '').toUpperCase()
function cpnEmbFrase(r) {
  const v = cpnEmbVigentes(r); if (!v.length) return ''
  if (v.length > 1) return `Há ${v.length} embargos vigentes (${[...new Set(v.map(cpnEmbFonte))].join(' e ')}).`
  return `Há embargo vigente do ${cpnEmbFonte(v[0])} ${v[0].ha != null ? `sobre ${cpnN2(v[0].ha)} ha` : 'ligado a este CAR'}.`
}

// Desmate de um ano PRODES: consolidado (até 22/07/2008), com autorização no prazo daquele ano, ou a verificar
function cpnClassificar(ano, asvs) {
  if (!ano || ano < CPN_PRODES_MARCO) return { tipo: 'consolidado', cor: CPN_COR.consolidado, label: 'Até 2008 (área consolidada)' }
  const no = (asvs || []).some(a => a.data_emissao && a.data_validade && Number(String(a.data_emissao).slice(0, 4)) <= ano && Number(String(a.data_validade).slice(0, 4)) >= ano)
  return no ? { tipo: 'autorizado', cor: CPN_COR.autorizado, label: 'Com autorização' } : { tipo: 'a_verificar', cor: CPN_COR.a_verificar, label: 'A verificar' }
}

// ── Focos de calor dentro do polígono ───────────────────────────────────
async function cpnFocosPorAno(geometria) {
  const { data, error } = await db.rpc('mapa_analisar_area', { p_geojson: geometria })
  if (error || !data) throw new Error(String(error?.message || 'sem resposta').replace(/^analise:\s*/, ''))
  if (!Array.isArray(data.focos_ano)) throw new Error(data.focos_ano_nota || 'focos por ano não calculados')
  const porAno = data.focos_ano.map(x => ({ ano: Number(x.ano), total: Number(x.focos) })).sort((a, b) => a.ano - b.ano)
  return { porAno, total: porAno.reduce((s, x) => s + x.total, 0), anoMin: porAno[0]?.ano ?? null, anoMax: porAno[porAno.length - 1]?.ano ?? null, erro: null }
}
const _cpnFocosFalha = e => ({ porAno: [], total: null, anoMin: null, anoMax: null, erro: e?.message || 'sem resposta' })

// Focos das últimas horas (satélite NOAA-20): o serviço responde pelo retângulo, aqui fica só o de dentro
async function cpnFocosRecentes(f) {
  const b = turf.bbox(f)
  const r = await fetch(`/api/focos-proxy?minLon=${b[0]}&minLat=${b[1]}&maxLon=${b[2]}&maxLat=${b[3]}`, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json()
  return (j.recentes?.focos || []).filter(x => { try { return turf.booleanPointInPolygon(turf.point([x.lon, x.lat]), f) } catch (e) { return false } })
}

// Pontos dos focos, para desenhar. Só os anos que a contagem trouxe: série histórica e, no ano que ela
// ainda não cobre, a coleta diária na temporada, com um VIIRS por vez (regra de vw_focos_linha_tempo; pela
// view a consulta por retângulo passa de 8 s, por isso as tabelas).
// O Suomi NPP (N) foi aposentado em 02/11/2026 e o NOAA-20 (N20) entrou no lugar: a mesma data de focos_viirs_troca(), no banco
const cpnFocoDaSerie = x => !/^N/.test(x.satelite) || (x.satelite === 'N') === (Date.parse(x.data_hora) < Date.UTC(2026, 10, 2))
async function cpnFocosPontos(f, porAno) {
  const b = turf.bbox(f), dentro = x => { try { return turf.booleanPointInPolygon(turf.point([Number(x.lon), Number(x.lat)]), f) } catch (e) { return false } }
  const caixa = q => q.gte('lat', b[1]).lte('lat', b[3]).gte('lon', b[0]).lte('lon', b[2])
  const s = await _buscarTudo(() => caixa(db.from('focos_calor_ac').select('id,ano,lat,lon,source,acq_date').is('dentro_acre', true)).order('id'))
  if (s.error) throw new Error(s.error.message)
  const pts = (s.data || []).filter(dentro).map(x => ({ lat: Number(x.lat), lon: Number(x.lon), ano: Number(x.ano), data: x.acq_date, sat: /VIIRS/i.test(x.source || '') ? 'VIIRS' : 'MODIS' }))
  const tem = new Set(pts.map(p => p.ano))
  for (const { ano } of porAno.filter(a => !tem.has(a.ano))) {
    const d = await _buscarTudo(() => caixa(db.from('focos_calor').select('id,lat,lon,satelite,data_hora').eq('fonte', 'FIRMS').in('satelite', ['N', 'N20', 'Terra', 'Aqua'])
      .gte('data_hora', `${ano}-07-01T05:00:00Z`).lt('data_hora', `${ano}-11-05T05:00:00Z`)).order('id'))
    if (d.error) throw new Error(d.error.message)
    ;(d.data || []).filter(x => cpnFocoDaSerie(x) && dentro(x)).forEach(x => pts.push({ lat: x.lat, lon: x.lon, ano, data: x.data_hora, sat: /^N/.test(x.satelite) ? 'VIIRS' : 'MODIS' }))
  }
  return pts
}

// ── PRODES dentro de um polígono (imóvel ou zona de manejo) ─────────────
async function _cpnProdesFeicoes(f, folga = 0.01) {
  const b = turf.bbox(f), bbox = [b[0] - folga, b[1] - folga, b[2] + folga, b[3] + folga]
  const r = await fetch('/api/prodes-proxy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bbox }), signal: AbortSignal.timeout(45000) })
  const j = await r.json().catch(() => null)
  // o proxy devolve 200 com a lista vazia e `_error` quando o INPE falha: isso não é "sem desmatamento"
  const falha = !r.ok || !j ? 'HTTP ' + r.status : j.error || j.anual?._error || j.historico?._error
  if (falha) throw new Error(falha)
  const anual = j.anual?.features || [], historico = j.historico?.features || []
  if (anual.length < CPN_PRODES_TETO && historico.length < CPN_PRODES_TETO) return { anual, historico, incompleto: false }
  // bateu no teto: busca em quadrantes, a mesma rotina do CAR na UC
  try {
    if (typeof carucBuscarProdes !== 'function') await _wanCarregarScript('../js/car-uc-relatorio.js', () => typeof carucBuscarProdes === 'function')
    const q = await carucBuscarProdes([b])
    return { anual: q.anual.map(x => x.f), historico: q.historico.map(x => x.f), incompleto: q.falhas > 0 }
  } catch (e) {
    console.warn('[car] PRODES em quadrantes', e)
    return { anual, historico, incompleto: true }
  }
}

function _cpnRecortar(f, feicoes, historico, asvs) {
  const bb = turf.bbox(f), porAno = {}, geojsonFeatures = []
  let totalHa = 0
  for (const x of feicoes) {
    if (!x.geometry || !_cpnToca(turf.bbox(x), bb)) continue
    const i = _cpnIntersecao(f, x); if (!i) continue
    const ha = turf.area(i) / 10000
    if (ha < 0.01) continue
    const ano = String(x.properties?.year || x.properties?.ano || String(x.properties?.data_detec || '').slice(0, 4) || (historico ? 'até 2007' : 'N/D'))
    porAno[ano] = (porAno[ano] || 0) + ha; totalHa += ha
    geojsonFeatures.push({ ...i, properties: { ...x.properties, ha_calc: ha, ano, clf: cpnClassificar(historico ? 2007 : parseInt(ano, 10), asvs) } })
  }
  return { porAno, totalHa, nIntersect: geojsonFeatures.length, geojsonFeatures }
}

function cpnErroRede(e) {
  return e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'O INPE demorou demais para responder.' : 'O INPE não respondeu.'
}

// Desmatamento, autorizações e focos de um imóvel, com a leitura pelo Código Florestal
async function cpnAnalisarImovel(f, local) {
  if (!f?.geometry) return { erro: 'O SICAR não trouxe o desenho deste imóvel.' }
  const [pr, as, fo] = await Promise.allSettled([_cpnProdesFeicoes(f), cpnAsvDoImovel(f), cpnFocosPorAno(f.geometry)])
  if (pr.status === 'rejected') { console.warn('[car] PRODES', pr.reason); return { erro: cpnErroRede(pr.reason) } }
  const asvOk = as.status === 'fulfilled', asvList = asvOk ? as.value.lista : []
  const anual = _cpnRecortar(f, pr.value.anual, false, asvList), historico = _cpnRecortar(f, pr.value.historico, true, asvList)
  const soma = tipo => anual.geojsonFeatures.filter(x => x.properties.clf.tipo === tipo).reduce((s, x) => s + x.properties.ha_calc, 0)
  const areaCAR = cpnArea(f, local), totalGeral = anual.totalHa + historico.totalHa
  const numModulo = cpnModulos(f.properties, local), exigenciaRL = areaCAR * 0.8, florestaRemanescente = Math.max(0, areaCAR - totalGeral)
  const focos = fo.status === 'fulfilled' ? fo.value : _cpnFocosFalha(fo.reason)
  const anosAnual = Object.keys(anual.porAno).sort()
  focos.correlacionados = focos.porAno.filter(x => anosAnual.includes(String(x.ano)))
  return {
    anual, historico, totalGeral, anosAnual, areaCAR, incompleto: pr.value.incompleto,
    nFeaturesAnual: pr.value.anual.length, nFeaturesHistorico: pr.value.historico.length,
    haConsolidado: historico.totalHa + soma('consolidado'), haAutorizado: soma('autorizado'), haAVerificar: soma('a_verificar'),
    asvList, asvBase: asvOk, asvCarga: asvOk ? as.value.carga : null,
    numModulo, pequenaPropriedade: cpnPequena(numModulo), exigenciaRL, florestaRemanescente, deficitRL: Math.max(0, exigenciaRL - florestaRemanescente),
    focos, parcial: !asvOk || !!focos.erro || pr.value.incompleto,
  }
}

// ── Guardados: uma consulta por imóvel; o que falhou é pedido de novo ───
const _cpnEmCurso = new Map()
function _cpnUmaVez(chave, fn) {
  if (!_cpnEmCurso.has(chave)) _cpnEmCurso.set(chave, fn().finally(() => _cpnEmCurso.delete(chave)))
  return _cpnEmCurso.get(chave)
}
const cpnAnalisePronta = cod => { const a = _carProdesCache.get(cod); return !!a && !a.erro && !a.parcial }
function cpnDiagnostico(f) {
  const cod = cpnCod(f), g = _carDiagCache.get(cod)
  if (g && !g.erro) return Promise.resolve(g)
  return _cpnUmaVez('d' + cod, async () => { const d = await cpnDiagnosticar(f); _carDiagCache.set(cod, d); return d })
}
function cpnAnalise(f) {
  const cod = cpnCod(f)
  if (cpnAnalisePronta(cod)) return Promise.resolve(_carProdesCache.get(cod))
  return _cpnUmaVez('a' + cod, async () => { const a = await cpnAnalisarImovel(f, _carDadosLocais.get(cod)); _carProdesCache.set(cod, a); return a })
}
// Tudo o que o relatório usa de um imóvel. O cadastro passa pela RPC que registra a consulta (LGPD).
async function cpnPreparar(f) {
  try { await _buscarDadosLocais(cpnCod(f)) } catch (e) { console.warn('[car] cadastro', e) }
  await Promise.all([cpnDiagnostico(f), cpnAnalise(f)])
}
async function cpnPrepararVarios(feats, aoAndar, parar) {
  let i = 0, n = 0
  await Promise.all(Array.from({ length: Math.min(3, feats.length) }, async () => {
    while (i < feats.length && !parar?.()) { const f = feats[i++]; try { await cpnPreparar(f) } catch (e) { console.warn('[car]', e) } aoAndar?.(++n, feats.length) }
  }))
}

// ── Frases (texto puro; quem mostra é que escapa) ───────────────────────
// A primeira linha do painel: o que mais importa saber deste imóvel
function cpnFrase(sit, diag, sobre) {
  const uc = diag && !diag.erro ? diag.ucs[0] : null
  const onde = !diag || diag.erro ? '' : !uc ? 'está fora das UCs' : uc.pct === 100 ? `fica todo dentro da UC ${uc.rotulo}` : `tem ${cpnN1(uc.pct)}% da área dentro da UC ${uc.rotulo}`
  const relevantes = (sobre || []).filter(o => o.pct >= 1 || o.ha >= 5)
  if (sit.cancelado) {
    const novo = relevantes.filter(o => !o.cancelado && !o.cobre && o.inscrito).sort((a, b) => String(b.inscrito).localeCompare(String(a.inscrito)))[0]
    if (novo) return `Um CAR que segue valendo, inscrito em ${cpnData(novo.inscrito)}, ocupa ${cpnN2(novo.ha)} ha deste imóvel cancelado.`
    return onde ? `Este CAR está cancelado e ${onde}.` : 'Este CAR está cancelado.'
  }
  const canc = relevantes.filter(o => o.cancelado).length
  const sob = canc ? `ocupa parte de ${canc === 1 ? 'um CAR cancelado' : `${canc === 2 ? 'dois' : canc} CARs cancelados`}` : ''
  const t = [onde, sob].filter(Boolean).join(' e ')
  return t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : ''
}

function cpnManchete(a) {
  const semFocos = a.focos.erro ? '' : a.focos.total ? '' : ' Também não há foco de calor.'
  if (a.totalGeral < 0.01) return a.incompleto ? 'Nenhum desmatamento encontrado, mas parte da consulta ao INPE falhou.' : 'O PRODES não registra desmatamento neste imóvel.' + semFocos
  const anos = a.anosAnual.filter(y => a.anual.geojsonFeatures.some(x => x.properties.ano === y && x.properties.clf.tipo === 'a_verificar'))
  const quando = anos.length === 1 ? ` em ${anos[0]}` : anos.length ? `, de ${anos[0]} a ${anos[anos.length - 1]}` : ''
  if (a.haAVerificar >= 0.01) return `${cpnN2(a.haAVerificar)} ha desmatados${quando}, ${a.asvBase ? 'sem autorização localizada' : 'com as autorizações ainda não consultadas'}.`
  if (a.haAutorizado >= 0.01) return `${cpnN2(a.haAutorizado)} ha desmatados depois de 2008, com autorização no prazo.`
  return `Todo o desmatamento (${cpnN2(a.totalGeral)} ha) é de até 2008, área consolidada.`
}

function cpnReservaLegal(a) {
  if (a.pequenaPropriedade) return { texto: 'Regra da pequena propriedade', sub: `Até 4 módulos: vale a mata que havia em 22/07/2008, sem exigência de recompor (Art. 67). Floresta estimada hoje: ${cpnN2(a.florestaRemanescente)} ha`, tom: '' }
  if (a.deficitRL > 0.01) return { texto: `Faltam ${cpnN2(a.deficitRL)} ha, pela estimativa`, sub: `${cpnN2(a.florestaRemanescente)} ha de floresta; o mínimo é ${cpnN2(a.exigenciaRL)} ha (80%)`, tom: 'al' }
  return { texto: 'Atende, pela estimativa', sub: `${cpnN2(a.florestaRemanescente)} ha de floresta; o mínimo é ${cpnN2(a.exigenciaRL)} ha (80%)`, tom: '' }
}

function cpnRecomendacao(a) {
  if (!a || a.erro) return 'Consultar o PRODES antes de concluir: o INPE não respondeu.'
  if (a.haAVerificar >= 0.01) {
    const juntos = a.focos.correlacionados.length ? ', com prioridade: houve foco de calor e desmatamento no mesmo ano' : ''
    return `Verificar no IBAMA e no IMAC se há autorização para os ${cpnN2(a.haAVerificar)} ha desmatados depois de 2008${juntos}.`
  }
  if (a.totalGeral < 0.01) return 'Sem desmatamento no PRODES: manter o acompanhamento periódico.'
  if (a.deficitRL > 0.01 && !a.pequenaPropriedade) return `Verificar a recomposição da Reserva Legal: faltam ${cpnN2(a.deficitRL)} ha, pela estimativa (Art. 66 da Lei 12.651/2012).`
  return 'Manter o acompanhamento periódico.'
}

// Parágrafos da análise, para ler ou copiar
function cpnTextoAnalise(a) {
  const depois = a.haAutorizado + a.haAVerificar, t = []
  t.push(a.totalGeral < 0.01 ? 'O PRODES não registra desmatamento no imóvel.'
    : `O PRODES registra ${cpnN2(a.totalGeral)} ha de desmatamento no imóvel. ${a.haConsolidado >= 0.01 ? cpnN2(a.haConsolidado) + ' ha são de até 2008 (área consolidada, Art. 61-A da Lei 12.651/2012).' : 'Nenhum é de até 2008.'}`
    + (depois < 0.01 ? '' : !a.asvBase ? ` ${cpnN2(depois)} ha são de depois de 2008; as autorizações não puderam ser consultadas.`
      : a.haAutorizado >= 0.01 ? ` Dos ${cpnN2(depois)} ha de depois de 2008, ${cpnN2(a.haAutorizado)} ha têm autorização no prazo e ${cpnN2(a.haAVerificar)} ha não têm autorização localizada no SINAFLOR.`
        : ` ${cpnN2(depois)} ha são de depois de 2008, sem autorização localizada no SINAFLOR.`))
  if (a.focos.erro) t.push('Os focos de calor não puderam ser consultados.')
  else if (!a.focos.total) t.push('Não há foco de calor registrado dentro do imóvel.')
  else {
    const y = a.focos.correlacionados.map(x => x.ano)
    t.push(`Há ${cpnPlural(a.focos.total, 'foco', 'focos')} de calor dentro do imóvel${a.focos.anoMin === a.focos.anoMax ? `, em ${a.focos.anoMin}` : `, entre ${a.focos.anoMin} e ${a.focos.anoMax}`}.`
      + (y.length ? ` Em ${y.length === 1 ? y[0] : y.slice(0, -1).join(', ') + ' e ' + y[y.length - 1]} houve foco e desmatamento no mesmo ano.` : ''))
  }
  return t
}
