// ── SIGUC — Autorizações de desmate (ASV) no Mapa das UCs ───────────
// Fonte única (prefixo `asv`). Dados: RPC mapa_asv() (migration 395), carga diária do SINAFLOR/IBAMA.
//
// Regras:
// - O IBAMA publica só o PONTO CENTRAL de cada autorização, nunca o desenho da área: "dentro da UC" quer
//   dizer que o ponto cai na UC. Linha de transmissão ou rodovia pode atravessar uma UC com o ponto fora.
//   A tela diz isso; nunca desenhar um círculo do tamanho da área.
// - UC e situação vêm prontas do banco (prazo encerrado = vencida). Aqui só se filtra e desenha.
// - Nome, CPF/CNPJ e imóvel do detentor não chegam ao navegador.
// - asvVisiveis() é a definição única do que está no mapa (desenho, contagem, legenda, lista).

const ASV_SITUACOES = [['vigente', 'No prazo', '#2563EB'], ['vencida', 'Vencida', '#6B7280'], ['suspensa', 'Suspensa', '#D97706'], ['cancelada', 'Cancelada', '#111827']]
const ASV_ONDE = [['todas', 'Todas'], ['dentro', 'Dentro de UC'], ['fora', 'Fora de UC']]

const _asv = { mapa: null, layer: null, dados: null, carga: null, semPonto: 0, ativo: false, carregando: false, erro: null, aoMudar: null,
  onde: 'todas', situacoes: new Set(ASV_SITUACOES.map(s => s[0])) }
const _asvEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const _asvData = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—'
const _asvHa = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' ha'
const _asvSit = k => ASV_SITUACOES.find(s => s[0] === k) || [k, k || '—', '#6B7280']
const _asvNaUC = a => (a.ucs || []).length > 0

const asvLigada = () => _asv.ativo && !!_asv.layer
const _asvOndeOk = (a, onde) => onde === 'todas' || _asvNaUC(a) === (onde === 'dentro')
const asvVisiveis = () => (_asv.dados || []).filter(a => _asv.situacoes.has(a.situacao) && _asvOndeOk(a, _asv.onde))

function asvMontar(mapa, { aoMudar } = {}) {
  _asv.mapa = mapa; _asv.aoMudar = aoMudar
}

async function asvLigar(on) {
  _asv.ativo = !!on
  if (on && !_asv.dados) {
    _asv.carregando = true; _asv.erro = null; asvAtualizarPainel()
    const { data, error } = await db.rpc('mapa_asv')
    _asv.carregando = false
    if (error || !data) {
      _asv.ativo = false; _asv.erro = 'Não foi possível carregar as autorizações agora. Tente de novo.'
      toast(_asv.erro, 'error')
    } else { _asv.dados = data.asv || []; _asv.carga = data.carga; _asv.semPonto = data.sem_ponto || 0 }
  }
  _asvDesenhar()
}

function _asvDesenhar() {
  if (_asv.layer) { _asv.mapa.removeLayer(_asv.layer); _asv.layer = null }
  if (_asv.ativo && _asv.dados) {
    _asv.layer = L.layerGroup(asvVisiveis().map(a => {
      const dentro = _asvNaUC(a)
      const m = L.circleMarker([a.lat, a.lon], { radius: dentro ? 9 : 7, fillColor: _asvSit(a.situacao)[2], fillOpacity: .92, color: dentro ? '#FACC15' : '#fff', weight: dentro ? 3.5 : 2 })
      m.feature = { type: 'Feature', geometry: { type: 'Point', coordinates: [a.lon, a.lat] }, properties: {
        nome: 'ASV ' + a.numero, situacao: _asvSit(a.situacao)[1], uc: (a.ucs || []).join('; ') || 'Fora de UC', uc_mais_proxima: a.uc_perto || '', distancia_km: a.uc_perto_km ?? null,
        finalidade: a.finalidade || '', area_ha: a.area_ha ?? null, emissao: a.data_emissao, validade: a.data_validade, municipio: a.municipio || '', orgao: a.orgao || '', car: a.cod_imovel || '' } }
      m._asvId = a.id
      return m.bindPopup(() => asvPopupHTML(a), { maxWidth: 290, maxHeight: 250 })
    })).addTo(_asv.mapa)
  }
  asvAtualizarPainel()
  _asv.aoMudar?.()
}

// Há autorizações diferentes no MESMO ponto (o marcador de cima esconderia as outras): o balão traz todas
function asvPopupHTML(a) {
  const juntas = asvVisiveis().filter(x => x.lat === a.lat && x.lon === a.lon)
  const linha = (r, v) => `<div class="cp-row"><strong>${r}</strong><span>${v}</span></div>`
  return `<div class="camada-popup">
    <div class="cp-header moc-pop-cab" style="background:#1F2937">${bico('tree')} ${juntas.length > 1 ? `${juntas.length} autorizações neste ponto` : 'Autorização de desmate (ASV)'}</div>
    ${juntas.map(x => `<div class="cp-layer">
      <div class="cp-layer-nome">Nº ${_asvEsc(x.numero)}</div>
      ${linha('Situação', _asvEsc(_asvSit(x.situacao)[1]))}
      ${linha('UC', _asvNaUC(x) ? _asvEsc(x.ucs.join('; ')) : 'Fora de UC' + (x.uc_perto ? ` · ${_asvEsc(x.uc_perto)} a ${Number(x.uc_perto_km).toLocaleString('pt-BR')} km` : ''))}
      ${linha('Área', _asvHa(x.area_ha))}
      ${linha('Finalidade', _asvEsc(x.finalidade || '—'))}
      ${linha('Emissão', _asvData(x.data_emissao))}
      ${linha('Validade', _asvData(x.data_validade))}
      ${linha('Município', _asvEsc(x.municipio || '—'))}
      ${linha('Órgão', _asvEsc(x.orgao || '—'))}
      ${x.cod_imovel ? linha('CAR', _asvEsc(x.cod_imovel)) : ''}</div>`).join('')}
    <p class="moc-pop-desc">Ponto central informado ao IBAMA. A área autorizada não tem desenho publicado.</p></div>`
}

function asvPainelHTML() {
  const d = _asv.dados || [], vis = asvVisiveis(), carregou = !!_asv.dados
  const dentro = vis.filter(_asvNaUC)
  const naOnde = d.filter(a => _asvOndeOk(a, _asv.onde)), naSit = d.filter(a => _asv.situacoes.has(a.situacao))
  return `<label class="asv-liga"><input type="checkbox" id="asv-toggle" data-asv="ligar"${_asv.ativo ? ' checked' : ''}${_asv.carregando ? ' disabled' : ''}> Mostrar no mapa</label>
    ${_asv.carregando ? skeletonBlocoHTML(4) : ''}
    ${_asv.erro ? `<p class="moc-nota" role="alert">${_asvEsc(_asv.erro)}</p>` : ''}
    ${!carregou ? '' : `<p class="asv-total" id="asv-total" aria-live="polite"><b>${vis.length}</b> de ${d.length} autorizações · <b>${dentro.length}</b> dentro de UC</p>
      <div class="asv-filtro" role="group" aria-label="Localização">${ASV_ONDE.map(([k, r]) =>
        `<button type="button" class="mesa-chip${_asv.onde === k ? ' on' : ''}" aria-pressed="${_asv.onde === k}" data-asv="onde" data-v="${k}">${r} (${naSit.filter(a => _asvOndeOk(a, k)).length})</button>`).join('')}</div>
      <fieldset class="asv-sit"><legend>Situação</legend>${ASV_SITUACOES.filter(([k]) => d.some(a => a.situacao === k)).map(([k, r, cor]) =>
        `<label><input type="checkbox" data-asv="sit" data-v="${k}"${_asv.situacoes.has(k) ? ' checked' : ''}><i style="background:${cor}"></i>${r} <small>${naOnde.filter(a => a.situacao === k).length}</small></label>`).join('')}</fieldset>
      ${dentro.length ? `<div class="asv-lista-t">Dentro de UC</div><ul class="moc-sem asv-lista">${dentro.map(a => `<li><button type="button" data-asv="ver" data-v="${_asvEsc(a.id)}">
        <b>${_asvEsc(a.ucs.join('; '))}</b><small>${_asvEsc(_asvSit(a.situacao)[1])} · ${_asvEsc(a.finalidade || 'Finalidade não informada')} · ${_asvHa(a.area_ha)} · até ${_asvData(a.data_validade)}</small></button></li>`).join('')}</ul>` : ''}
      ${_asv.semPonto ? `<p class="moc-nota">${_asv.semPonto} autorização(ões) sem coordenada, fora do mapa.</p>` : ''}`}
    <p class="moc-nota">O IBAMA publica só o ponto central de cada autorização. "Dentro de UC" quer dizer que o ponto cai na UC: linhas de transmissão e rodovias podem atravessar uma UC com o ponto fora dela.</p>
    <p class="moc-nota">Fonte: SINAFLOR/IBAMA${_asv.carga ? `, atualizado em ${new Date(_asv.carga).toLocaleDateString('pt-BR', { timeZone: 'America/Rio_Branco' })}` : ''}. Autorização com prazo encerrado aparece como vencida, mesmo que o IBAMA ainda diga "Emitida".</p>`
}

function asvAtualizarPainel() {
  const b = document.getElementById('asv-count-badge'), n = asvLigada() ? asvVisiveis().length : 0
  if (b) { b.textContent = n; b.style.display = n ? '' : 'none' }
  const el = document.getElementById('asv-painel'); if (!el) return
  const f = el.contains(document.activeElement) ? document.activeElement.dataset : null
  el.innerHTML = asvPainelHTML()
  if (f?.asv) el.querySelector(`[data-asv="${f.asv}"]${f.v ? `[data-v="${CSS.escape(f.v)}"]` : ''}`)?.focus()
}

const asvItensLegenda = () => {
  const vis = asvVisiveis()
  return ASV_SITUACOES.filter(([k]) => vis.some(a => a.situacao === k)).map(([k, r, cor]) => ({ simbolo: 'circle', cor, label: 'ASV — ' + r, valor: vis.filter(a => a.situacao === k).length, unidade: 'n' }))
    .concat(vis.some(_asvNaUC) ? [{ simbolo: 'circle', cor: '#FACC15', label: 'ASV com contorno amarelo: dentro de UC', curto: 'Contorno amarelo: dentro de UC', valor: vis.filter(_asvNaUC).length, unidade: 'n' }] : [])
}

function asvVer(id) {
  const a = (_asv.dados || []).find(x => String(x.id) === String(id)); if (!a || !_asv.layer) return
  _asv.mapa.setView([a.lat, a.lon], Math.max(_asv.mapa.getZoom(), 13), { animate: false })
  _asv.layer.getLayers().find(m => m._asvId === a.id)?.openPopup()
}

document.addEventListener('change', e => {
  const t = e.target.closest?.('[data-asv]'); if (!t) return
  if (t.dataset.asv === 'ligar') asvLigar(t.checked)
  if (t.dataset.asv === 'sit') { _asv.situacoes[t.checked ? 'add' : 'delete'](t.dataset.v); _asvDesenhar() }
})
document.addEventListener('click', e => {
  const t = e.target.closest?.('button[data-asv]'); if (!t) return
  if (t.dataset.asv === 'onde') { _asv.onde = t.dataset.v; _asvDesenhar() }
  if (t.dataset.asv === 'ver') { if (!_asv.ativo) asvLigar(true).then(() => asvVer(t.dataset.v)); else asvVer(t.dataset.v) }
})
