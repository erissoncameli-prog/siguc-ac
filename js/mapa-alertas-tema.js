// ── Alertas e focos de calor no Mapa das UCs · dados, filtros e painel do Catálogo ──
// Prefixo `alt`. Desmatamento (DETER, INPE) e focos de calor têm período, filtro e contagem PRÓPRIOS: um é área numa
// imagem, o outro é detecção de calor. Nunca somar os dois.
// O FIRMS (NASA) e o BDQueimadas (INPE) veem o mesmo fogo, em parte pelos mesmos satélites: também nunca somados.
// _filtrarAlertas() e _filtrarFocos() são a ÚNICA definição do que está no mapa: desenho, legenda e resumo
// (js/mapa-alertas-resumo.js) saem delas. O painel da gaveta é refeito a cada abertura: tudo o que ele mostra sai das
// variáveis, nunca do que estava marcado na tela. Carregar ANTES do script da página.

const COR_ALERTA = { critica: '#DC2626', alta: '#F97316', media: '#F59E0B', baixa: '#059669' }
const COR_ALERTA_TIPO = { queimada: '#DC2626', desmatamento: '#166534', degradacao: '#92400E' }
const _FOCO_FONTE_COR = { FIRMS: '#7c3aed', BDQUEIMADAS: '#ea580c' }
const ALT_FOCO = { FIRMS: 'FIRMS (NASA)', BDQUEIMADAS: 'BDQueimadas (INPE)' }
const ALT_SEV = [['critica', 'Crítica'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']]
const ALT_TIPOS = [['desmatamento', 'Desmatamento'], ['degradacao', 'Degradação da floresta']]
const ALT_ONDE = [['todos', 'No Acre todo'], ['em_uc', 'Dentro das UCs do mapa'], ['fora_uc', 'Fora de qualquer UC']]
const ALT_SATELITE = { N: 'Suomi NPP', N20: 'NOAA-20', N21: 'NOAA-21', 'NPP-375': 'Suomi NPP', 'NPP-375D': 'Suomi NPP', 'AQUA_M-T': 'Aqua (tarde)', 'AQUA_M-M': 'Aqua (madrugada)', 'TERRA_M-M': 'Terra (manhã)', 'TERRA_M-T': 'Terra (noite)' }

let _alertasLayer = null, _alertasMapa = [], _alertasAtivo = false, _alertasResumo = null, _alertasDias = 30
let _focosNrtLayer = null, _focosNrtMapa = [], _focosNrtAtivo = false, _focosResumo = null, _focosNrtDias = 3
const _alertaFiltro = _altFiltroPadrao()
// veio: período que está carregado (null = nunca veio) · erro: a última consulta falhou · vez: descarta resposta atrasada
const _alt = { veio: { alertas: null, focos: null }, erro: { alertas: false, FIRMS: false, BDQUEIMADAS: false }, vez: { alertas: 0, focos: 0 }, carregando: 0 }

function _altFiltroPadrao() { return { sev: new Set(['critica', 'alta', 'media', 'baixa']), tipos: new Set(['desmatamento', 'degradacao']), focos: new Set(['FIRMS', 'BDQUEIMADAS']), loc: 'todos' } }
function _alertaFiltroLer() { return _alertaFiltro }
function altFiltrado() { const f = _alertaFiltro; return f.loc !== 'todos' || f.sev.size < 4 || f.tipos.size < 2 || f.focos.size < 2 }
function altLimparFiltros() { Object.assign(_alertaFiltro, _altFiltroPadrao()); altMontar(); _altRedesenhar() }
const _altRedesenhar = () => { renderAlertasMapa(); renderFocosMapa() }

// ── Dentro ou fora de UC ────────────────────────────────────────────────
// Cada ponto já vem com a UC em que cai (_ucNome, de js/mapa-recorte.js). Três respostas, porque o mapa abre só com as
// estaduais: um foco numa UC federal escondida não está "fora de UC".
function altOnde(item, visiveis) { return !item._ucNome ? 'fora' : (visiveis ?? _ucNomesEmExibicao()).has(item._ucNome) ? 'dentro' : 'outra' }
function _passaFiltroLoc(item, loc, visiveis) {
  return loc === 'todos' || altOnde(item, visiveis) === (loc === 'em_uc' ? 'dentro' : 'fora')
}
// `menos`: o filtro que fica de fora, para contar quanto cada opção dele traria
function _filtrarAlertas(menos) {
  const f = _alertaFiltro, vis = _ucNomesEmExibicao()
  return _alertasMapa.filter(a => (menos === 'sev' || f.sev.has(a.severidade)) && (menos === 'tipos' || f.tipos.has(a.tipo)) && _passaFiltroLoc(a, f.loc, vis))
}
function _filtrarFocos(menos) {
  const f = _alertaFiltro, vis = _ucNomesEmExibicao()
  return _focosNrtMapa.filter(x => (menos === 'focos' || f.focos.has(x.fonte)) && _passaFiltroLoc(x, f.loc, vis))
}
function altUcsTexto() {
  const n = _ucsFeaturesVisiveis().length
  return n ? `UCs do mapa: ${n === 1 ? 'a que está' : `as ${n} que estão`} à vista em Áreas Territoriais.` : 'Nenhuma UC está à vista em Áreas Territoriais: valem todas.'
}

// ── Consultas ───────────────────────────────────────────────────────────
// Traz TODAS as linhas da consulta. A API devolve no máximo 1.000 por pedido, em silêncio: um .limit()
// maior não resolve. `montar` devolve a consulta nova a cada página, com ordem fixa.
async function _buscarTudo(montar) {
  const linhas = [], PAGINA = 1000
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await montar().range(de, de + PAGINA - 1)
    if (error) return { data: null, error }
    linhas.push(...(data || []))
    if (!data || data.length < PAGINA) return { data: linhas, error: null }
  }
}
// Garante o que o recorte precisa: limite do estado + UCs indexadas
async function _geoPrepararRecorte() {
  await geoAcreCarregar()
  if (!_ucGeojson) await _carregarUC()
  if (_ucGeojson && !geoUCsPreparadas()) geoUCsPreparar(_ucGeojson)
}
// Dia no Acre (UTC-5): sem isso, o foco da noite cai no dia seguinte
function altDia(v) { try { return new Date(v).toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' }) } catch (e) { return String(v || '').slice(0, 10) } }

async function _carregarAlertas() {
  const vez = ++_alt.vez.alertas, dias = _alertasDias
  await _geoPrepararRecorte()
  // Data do EVENTO (data_referencia), não a de chegada: uma recarga antiga traz de uma vez avisos de
  // meses atrás, e pela data de chegada eles apareciam como "últimos 7 dias".
  const { data, error } = await _buscarTudo(() => db.from('alertas_ambientais')
    .select('id,tipo,severidade,fonte,uc_id,uc_nome,area_ha,data_referencia,geom')
    .eq('ativo', true).neq('tipo', 'queimada').gte('data_referencia', altDia(Date.now() - dias * 86400000))
    .order('data_referencia', { ascending: false }).order('id'))
  if (vez !== _alt.vez.alertas) return
  _alt.erro.alertas = !!error
  if (error) {
    console.warn('[alertas]', error)
    if (_alt.veio.alertas !== dias) { _alertasMapa = []; _alertasResumo = null; _alt.veio.alertas = null }     // o que havia era de outro período
    return
  }
  _alertasResumo = geoClassificar(data, a => geoLatLngDeGeom(a.geom))
  _alertasMapa = data.filter(a => a._noAcre && a._lat && a._lng).map(a => ({ ...a, uc_nome: a.uc_nome || a._ucNome }))
  _alt.veio.alertas = dias
}

// FIRMS: focos_calor. BDQueimadas: alertas_ambientais, que guarda a série dele (em focos_calor ficam só os últimos dias).
async function _carregarFocos() {
  const vez = ++_alt.vez.focos, dias = _focosNrtDias
  await _geoPrepararRecorte()
  const corte = new Date(Date.now() - dias * 86400000).toISOString()
  const [nasa, inpe] = await Promise.all([
    _buscarTudo(() => db.from('focos_calor').select('id,lat,lon,data_hora,satelite,fonte,frp,confianca').eq('fonte', 'FIRMS').gte('data_hora', corte).order('data_hora', { ascending: false }).order('id')),
    _buscarTudo(() => db.from('alertas_ambientais').select('id,lat:raw_data->>lat,lon:raw_data->>lon,quando:raw_data->>data_hora_gmt,satelite:raw_data->>satelite,frp:raw_data->>frp')
      .eq('fonte', 'BDQUEIMADAS').eq('tipo', 'queimada').gte('data_referencia', corte.slice(0, 10)).order('data_referencia', { ascending: false }).order('id')),
  ])
  if (vez !== _alt.vez.focos) return
  const outro = _alt.veio.focos !== dias, tem = f => outro ? [] : _focosNrtMapa.filter(x => x.fonte === f)
  _alt.erro.FIRMS = !!nasa.error; _alt.erro.BDQUEIMADAS = !!inpe.error
  if (nasa.error || inpe.error) console.warn('[focos]', nasa.error, inpe.error)
  const doInpe = (inpe.data || []).map(f => ({ id: f.id, lat: parseFloat(f.lat), lon: parseFloat(f.lon), data_hora: String(f.quando || '').replace(' ', 'T') + 'Z', satelite: f.satelite, fonte: 'BDQUEIMADAS', frp: f.frp === '' || f.frp == null ? null : Number(f.frp), confianca: null }))
    .filter(f => Date.parse(f.data_hora) >= Date.parse(corte))
  const novos = [...(nasa.data || []), ...doInpe]
  // recorte pelo limite do Acre: a consulta à NASA é por retângulo, que pega pedaços do AM, de RO, do Peru e da Bolívia
  _focosResumo = geoClassificar(novos, f => [f.lat, f.lon])
  _focosNrtMapa = [...novos.filter(f => f._noAcre), ...(nasa.error ? tem('FIRMS') : []), ...(inpe.error ? tem('BDQUEIMADAS') : [])]
  _alt.veio.focos = dias
}
async function _altCarregar(o = {}) {
  _alt.carregando++; altPintar()
  try {
    await _geoPrepararRecorte()          // uma vez só: as duas consultas usam
    await Promise.all([o.alertas !== false && _carregarAlertas(), o.focos !== false && _carregarFocos()])
  } finally { _alt.carregando-- }
}

async function toggleAlertasMapa(ativo) {
  _alertasAtivo = _focosNrtAtivo = !!ativo
  altMontar()
  if (ativo) {
    // o resumo abre junto, a não ser que a pessoa o tenha dispensado; no celular ele cobriria o mapa
    if (_resumoAutoAbrir()) abrirResumoAlertas(false)
    await _altCarregar({ alertas: _alt.veio.alertas === null, focos: _alt.veio.focos === null })
    if (!_alertasAtivo) return           // desligou enquanto carregava
  } else fecharResumoAlertas(false)
  _altRedesenhar()
  _autoCtrl()
}
async function recarregarAlertasMapa() {
  _alertasDias = parseInt(document.getElementById('alertas-dias')?.value, 10) || 30
  if (_alertasAtivo) { await _altCarregar({ focos: false }); renderAlertasMapa() }
}
async function recarregarFocosMapa() {
  _focosNrtDias = parseInt(document.getElementById('focos-dias')?.value, 10) || 3
  if (_focosNrtAtivo) { await _altCarregar({ alertas: false }); renderFocosMapa() }
}
async function altRepetir() { await _altCarregar(); _altRedesenhar() }

// "Atualizar agora" (gestor e super_admin): pede às fontes o que há de novo e recarrega o mapa
async function atualizarAlertasAgora() {
  const pronto = btnEspera(document.getElementById('btn-atualizar-alertas'))
  toast('Buscando avisos novos nas fontes. Pode levar até 30 segundos.', 'info')
  try {
    const { data, error } = await db.functions.invoke('monitorar-alertas', { method: 'POST', body: {} })
    if (error) throw error
    if (!data?.ok) throw new Error(data?.erro || 'a coleta não respondeu como esperado')
    const n = data.novos_alertas || 0
    toast(n ? `${n} ${n === 1 ? 'aviso novo' : 'avisos novos'}.` : 'Nenhum aviso novo nas fontes.', 'success')
    ;(data.erros || []).forEach(e => toast(String(e), 'warning'))
    await _altCarregar()
    _autoLast = Date.now(); _autoBadgeUpdate()
    _altRedesenhar()
  } catch (e) { toast('Não foi possível atualizar: ' + e.message, 'error') }
  finally { pronto() }
}

// ── O painel ────────────────────────────────────────────────────────────
function altHTML() {
  const f = _alertaFiltro, gestor = ['super_admin', 'gestor'].includes(appState.perfil)
  const caixa = (tipo, atr, v, r, on) => `<div class="ctm-linha"><label class="ctm-chk"><input type="checkbox" data-${atr}="${v}"${on ? ' checked' : ''}><span>${r}</span></label><span class="cpn-n" data-alt-n="${tipo}:${v}"></span></div>`
  const periodo = (id, r, lista, atual, ao) => `<div><label class="ctm-rot" for="${id}">${r}</label><select id="${id}" class="form-control" onchange="${ao}()">${lista.map(([v, t]) => `<option value="${v}"${v === atual ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`
  const dias = l => l.map(n => [n, n === 1 ? 'Últimas 24 horas' : `Últimos ${n} dias`])
  return `<div class="ctm alt">
    <label class="ctm-chk ctm-liga"><input type="checkbox" id="alertas-toggle"${_alertasAtivo ? ' checked' : ''} onchange="toggleAlertasMapa(this.checked)"><span>Mostrar alertas e focos no mapa</span></label>
    <div id="alertas-filtros-wrap"${_alertasAtivo ? '' : ' hidden'}>
      <button type="button" class="btn btn-secondary ctm-larga" onclick="abrirResumoAlertas()">${bico('bar-chart')}Ver o resumo</button>
      <fieldset><legend>Desmatamento (DETER, INPE)</legend>
        <p id="alertas-mapa-stat" class="ctm-status" role="status"></p>
        <div>${ALT_TIPOS.map(([v, r]) => caixa('tipos', 'alerta-tipo', v, r, f.tipos.has(v))).join('')}</div>
        ${periodo('alertas-dias', 'Data da imagem', dias([7, 15, 30]), _alertasDias, 'recarregarAlertasMapa')}
        <div role="group" aria-label="Severidade"><p class="ctm-rot">Severidade</p>${ALT_SEV.map(([v, r]) => caixa('sev', 'alerta-sev', v, r, f.sev.has(v))).join('')}</div>
      </fieldset>
      <fieldset><legend>Focos de calor</legend>
        <p id="focos-mapa-stat" class="ctm-status" role="status"></p>
        <div>${Object.entries(ALT_FOCO).map(([v, r]) => caixa('focos', 'foco-fonte', v, r, f.focos.has(v))).join('')}</div>
        <p class="cpn-peq">As duas fontes veem o mesmo fogo. Não some uma com a outra.</p>
        ${periodo('focos-dias', 'Detectados em', dias([1, 3, 7, 15, 30]), _focosNrtDias, 'recarregarFocosMapa')}
      </fieldset>
      <fieldset><legend>Onde</legend>
        <div>${ALT_ONDE.map(([v, r]) => `<label class="ctm-chk"><input type="radio" name="alerta-loc" value="${v}"${f.loc === v ? ' checked' : ''}><span>${r}</span></label>`).join('')}</div>
        <p class="cpn-peq" id="alt-ucs"></p>
      </fieldset>
      ${gestor ? `<fieldset><legend>Fontes</legend>
        <button type="button" class="btn btn-secondary ctm-larga" id="btn-atualizar-alertas" onclick="atualizarAlertasAgora()">${bico('refresh-cw')}Atualizar agora</button>
        <button type="button" class="btn btn-secondary ctm-larga" id="btn-testar-mapa" onclick="testarFontesMapaAPI()">${bico('check')}Testar as fontes</button>
        <div id="diag-body-mapa" role="status" hidden></div></fieldset>` : ''}
    </div>
  </div>`
}
// Põe o painel aberto em dia com as variáveis (depois de ligar, limpar filtros ou reabrir a gaveta)
function altMontar() {
  const t = document.getElementById('alertas-toggle'); if (t) t.checked = _alertasAtivo
  const w = document.getElementById('alertas-filtros-wrap'); if (w) w.hidden = !_alertasAtivo
  const f = _alertaFiltro
  document.querySelectorAll('[data-alerta-sev]').forEach(e => { e.checked = f.sev.has(e.dataset.alertaSev) })
  document.querySelectorAll('[data-alerta-tipo]').forEach(e => { e.checked = f.tipos.has(e.dataset.alertaTipo) })
  document.querySelectorAll('[data-foco-fonte]').forEach(e => { e.checked = f.focos.has(e.dataset.focoFonte) })
  document.querySelectorAll('[name="alerta-loc"]').forEach(e => { e.checked = e.value === f.loc })
  altPintar()
}
const _altErro = texto => `<span class="cpn-er">${texto}</span> <button type="button" class="wg-link" data-alt="repetir">Tentar de novo</button>`
// Só os números e frases: refazer as caixas tiraria o foco de quem está usando o teclado
function altPintar() {
  const st = document.getElementById('alertas-mapa-stat'); if (!st) return
  const esperando = _alt.carregando > 0, vis = _filtrarAlertas().length, e = _alt.erro
  const ult = _alertasMapa.reduce((m, a) => a.data_referencia > m ? a.data_referencia : m, '')
  st.innerHTML = _alt.veio.alertas === null ? (esperando ? 'Buscando os alertas…' : e.alertas ? _altErro('Não foi possível consultar os alertas.') : '')
    : e.alertas ? _altErro('A atualização falhou: estes são os últimos que vieram.')
      : !_alertasMapa.length ? `Nenhum alerta com imagem dos últimos ${_alertasDias} dias. O INPE publica com dias de atraso.`
        : `<b>${cpnPlural(vis, 'alerta', 'alertas')} no mapa</b>, o mais recente de ${cpnData(ult)}.`
  const fs = document.getElementById('focos-mapa-stat'), falhou = ['FIRMS', 'BDQUEIMADAS'].filter(k => e[k])
  if (fs) fs.innerHTML = _alt.veio.focos === null ? (esperando ? 'Buscando os focos…' : '') : falhou.length ? _altErro(`Não foi possível consultar ${falhou.map(k => ALT_FOCO[k]).join(' nem ')}.`) : ''
  const por = (l, k) => l.reduce((o, x) => (o[x[k]] = (o[x[k]] || 0) + 1, o), {})
  const n = { tipos: por(_filtrarAlertas('tipos'), 'tipo'), sev: por(_filtrarAlertas('sev'), 'severidade'), focos: por(_filtrarFocos('focos'), 'fonte') }
  document.querySelectorAll('[data-alt-n]').forEach(el => {
    const [k, v] = el.dataset.altN.split(':'), veio = k === 'focos' ? _alt.veio.focos !== null && !e[v] : _alt.veio.alertas !== null
    el.textContent = veio ? (n[k][v] || 0).toLocaleString('pt-BR') : ''
  })
  const u = document.getElementById('alt-ucs'); if (u) u.textContent = altUcsTexto()
}
document.addEventListener('change', e => {
  const d = e.target.dataset || {}, f = _alertaFiltro, liga = (c, v) => e.target.checked ? c.add(v) : c.delete(v)
  if (d.alertaSev) liga(f.sev, d.alertaSev)
  else if (d.alertaTipo) liga(f.tipos, d.alertaTipo)
  else if (d.focoFonte) liga(f.focos, d.focoFonte)
  else if (e.target.name === 'alerta-loc') f.loc = e.target.value
  else return
  _altRedesenhar()
})
document.addEventListener('click', e => { if (e.target.closest?.('[data-alt="repetir"]')) altRepetir() })

// ── Testar as fontes (gestor e super_admin): só confere, não grava ──────
async function testarFontesMapaAPI() {
  const corpo = document.getElementById('diag-body-mapa'); if (!corpo) return
  const pronto = btnEspera(document.getElementById('btn-testar-mapa'))
  corpo.hidden = false; corpo.innerHTML = '<p>Testando as três fontes. Pode levar até 30 segundos.</p>'
  try {
    const [diag, ult] = await Promise.all([db.functions.invoke('monitorar-alertas', { method: 'POST', body: { check: true } }), _altMaisRecente()])
    if (diag.error || !diag.data?.fontes) throw new Error(diag.error?.message || 'resposta inesperada')
    const f = diag.data.fontes
    corpo.innerHTML = `<ul class="cpn-asv">${[['DETER (INPE)', f.deter, ult.DETER], [ALT_FOCO.FIRMS, f.firms, ult.FIRMS], [ALT_FOCO.BDQUEIMADAS, f.bdqueimadas, ult.BDQUEIMADAS]].map(([nome, r, u]) => `<li><b>${nome}:</b> <span class="cpn-${r?.ok ? 'ok">respondeu' : 'er">não respondeu'}</span>
      <small>${r?.ok ? `${cpnPlural(r.registros || 0, 'registro', 'registros')} na fonte agora. ` : r?.erro ? cpnEsc(String(r.erro).slice(0, 120)) + '. ' : ''}${u ? `No Sigabio, o mais recente é de ${cpnData(u)}.` : 'Não há nenhum no Sigabio.'}</small></li>`).join('')}</ul>
      <p class="cpn-peq">Este teste não grava nada nem manda e-mail.${diag.data.firms_key_configurada === false ? ' A chave do FIRMS não está configurada no servidor: foi usada a de reserva.' : ''}</p>`
  } catch (e) { corpo.innerHTML = `<p class="cpn-er">O teste não funcionou: ${cpnEsc(e.message)}</p>` }
  finally { pronto() }
}
async function _altMaisRecente() {
  const ultimo = (tab, col, fonte) => db.from(tab).select(col).eq('fonte', fonte).order(col, { ascending: false }).limit(1).then(r => r.data?.[0]?.[col] || null)
  const [DETER, FIRMS, BDQUEIMADAS] = await Promise.all([ultimo('alertas_ambientais', 'data_referencia', 'DETER'), ultimo('focos_calor', 'data_hora', 'FIRMS'), ultimo('alertas_ambientais', 'data_referencia', 'BDQUEIMADAS')])
  return { DETER, FIRMS, BDQUEIMADAS }
}

// ── Desenho no mapa ─────────────────────────────────────────────────────
// Verde com base na cor da severidade = desmatamento; círculo marrom = degradação da floresta
function _alertaMarkerIcon(tipo, severidade, animar = true) {
  const borda = COR_ALERTA[severidade] ?? '#6B7280', sz = severidade === 'critica' ? 30 : severidade === 'alta' ? 26 : 22
  if (tipo === 'desmatamento') {
    const w = Math.round(sz * 0.85), h = sz + 4
    return L.divIcon({ className: '', iconSize: [sz, h], iconAnchor: [sz / 2, h], popupAnchor: [0, -h + 4],
      html: `<div class="deter-arvore${animar ? '' : ' estatico'}" style="width:${sz}px;height:${h}px;cursor:pointer">
        <span class="deter-base" style="background:${borda}"></span>
        <svg width="${w}" height="${Math.round(sz * 0.95)}" viewBox="0 0 24 24">
          <rect x="10.5" y="14" width="3" height="9" rx="1" fill="#8B5A2B"/>
          <path d="M12 1.5 L19 12.5 H5 Z" fill="#166534"/>
          <path d="M12 6 L17 14 H7 Z" fill="#2F9E5B"/>
        </svg></div>` })
  }
  return L.divIcon({ className: '', iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2], popupAnchor: [0, -sz / 2 - 4],
    html: `<div style="width:${sz}px;height:${sz}px;border-radius:50%;background:${COR_ALERTA_TIPO[tipo] ?? '#6B7280'};border:3px solid ${borda};box-shadow:0 2px 6px rgba(0,0,0,.45);cursor:pointer"></div>` })
}
function renderAlertasMapa() {
  if (_alertasLayer) { mapaL.removeLayer(_alertasLayer); _alertasLayer = null }
  if (_tlAberta) return  // linha do tempo assume o controle da exibição
  if (_alertasAtivo && _alertasMapa.length) {
    const visiveis = _filtrarAlertas(), animar = visiveis.length <= 200  // desliga a animação em volume alto
    _alertasLayer = L.layerGroup()
    visiveis.forEach(a => {
      const chave = `_alerta_${a.id}`; window[chave] = a
      const mk = L.marker([a._lat, a._lng], { icon: _alertaMarkerIcon(a.tipo, a.severidade, animar), corFolha: COR_ALERTA_TIPO[a.tipo] })
      mk.feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [a._lng, a._lat] }, properties: { nome: `${a.tipo} · ${a.data_referencia || ''}`, uc: a.uc_nome || 'Fora de UC', tipo: a.tipo, severidade: a.severidade, fonte: a.fonte, data: a.data_referencia, area_ha: a.area_ha == null ? null : Number(a.area_ha) } }
      mk.bindPopup(alpBalaoHTML(a, chave), { maxWidth: 260 }).addTo(_alertasLayer)
    })
    _alertasLayer.addTo(mapaL)
  }
  _altDepois()
}

// Ícone de foco de calor: chama com fumaça subindo (animada por CSS). O ponto na base diz a fonte.
const _FOGO_SVG = `<svg width="20" height="22" viewBox="0 0 24 24">
  <path fill="#F97316" stroke="#C2410C" stroke-width="0.8" d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
  <path fill="#FDE047" transform="translate(12 13.5) scale(0.52) translate(-12 -13)" d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
</svg>`
function _focoFogoIcon(cor, animar = true) {
  return L.divIcon({ className: '', iconSize: [24, 30], iconAnchor: [12, 28], popupAnchor: [0, -26],
    html: `<div class="foco-fogo${animar ? '' : ' estatico'}" style="cursor:pointer">
      <span class="foco-halo" style="background:radial-gradient(circle, ${cor}66 0%, ${cor}00 70%)"></span>
      <span class="foco-fumaca"></span><span class="foco-fumaca f2"></span><span class="foco-fumaca f3"></span>
      ${_FOGO_SVG}
      <span class="foco-dot" style="background:${cor};box-shadow:0 0 6px 1px ${cor},0 0 0 1px rgba(0,0,0,.35)"></span>
    </div>` })
}
const altHora = v => new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às')
const altSatelite = s => ALT_SATELITE[s] || s || ''
// VIIRS informa baixa, nominal ou alta; MODIS, de 0 a 100
const _altConfianca = c => ({ l: 'baixa', low: 'baixa', n: 'normal', nominal: 'normal', h: 'alta', high: 'alta' }[String(c || '').toLowerCase()] || (/^\d+$/.test(c || '') ? c + '%' : ''))
function altFocoBalaoHTML(f) {
  const linha = (r, v) => v ? `<div class="cp-row"><strong>${r}</strong><span>${cpnEsc(v)}</span></div>` : ''
  return `<div class="camada-popup alp-balao"><div class="cp-layer"><h3>Foco de calor</h3><p>${altHora(f.data_hora)}</p>
    ${linha('UC', f._ucNome || 'Fora das UCs')}${linha('Fonte', ALT_FOCO[f.fonte] || f.fonte)}${linha('Satélite', altSatelite(f.satelite))}${linha('Força', f.frp == null ? '' : cpnN1(f.frp) + ' MW')}${linha('Confiança', _altConfianca(f.confianca))}
    ${linha('Ponto', `${Number(f.lat).toFixed(5)}, ${Number(f.lon).toFixed(5)}`)}</div></div>`
}
function renderFocosMapa() {
  if (_focosNrtLayer) { mapaL.removeLayer(_focosNrtLayer); _focosNrtLayer = null }
  if (_tlAberta) return
  if (_focosNrtAtivo && _focosNrtMapa.length) {
    const visiveis = _filtrarFocos(), animar = visiveis.length <= 200
    _focosNrtLayer = L.layerGroup()
    visiveis.forEach(f => {
      const mk = L.marker([f.lat, f.lon], { icon: _focoFogoIcon(_FOCO_FONTE_COR[f.fonte] ?? '#ea580c', animar), corFolha: _FOCO_FONTE_COR[f.fonte] }), quando = altHora(f.data_hora)
      mk.feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [Number(f.lon), Number(f.lat)] }, properties: { nome: `Foco · ${quando}`, uc: f._ucNome || 'Fora de UC', fonte: f.fonte, satelite: altSatelite(f.satelite), deteccao: quando, frp: f.frp == null ? null : Number(f.frp), confianca: _altConfianca(f.confianca) || null } }
      mk.bindPopup(altFocoBalaoHTML(f), { maxWidth: 260 }).addTo(_focosNrtLayer)
    })
    _focosNrtLayer.addTo(mapaL)
  }
  _altDepois()
}
function _altDepois() {
  altPintar()
  if (cpnAberto('resumo-panel')) renderResumoAlertas()
  _atualizarLegendaMapa()
}
