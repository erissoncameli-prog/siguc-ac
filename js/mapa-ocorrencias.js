// ── SIGUC — Ocorrências no Mapa das UCs ─────────────────────────────
// Registrar, editar e localizar ocorrências direto no mapa (menu da DEUC, etapa 2). Substitui a tela
// pages/ocorrencias.html. Fonte única (prefixo `moc`); a página desenha os marcadores
// (renderOcorrencias) e chama mocMontarPainel() a cada carga.
//
// Regras:
// - Ocorrência nasce de um PONTO: clica-se no mapa e a UC sai do ponto (encontrar_uc_por_ponto). Fora
//   das UCs a pessoa escolhe a unidade — o banco exige uma.
// - Quem grava é a RLS de `ocorrencias` (super_admin e gestor em todas; técnico na própria UC, se tiver
//   uma). A tela só esconde o botão. UPDATE recusado pela RLS volta com ZERO linhas e sem erro: por isso
//   o .select('id') e a conferência.
// - Ocorrência antiga sem ponto não some: fica na lista do painel com "Marcar no mapa".

const MOC_TIPOS = [
  ['incendio', 'Incêndio', 'flame'], ['desmatamento', 'Desmatamento', 'tree'], ['invasao', 'Invasão', 'users'],
  ['caca_pesca_ilegal', 'Caça ou pesca ilegal', 'target'], ['mineracao_ilegal', 'Mineração ilegal', 'mountain'],
  ['contaminacao', 'Contaminação', 'droplet'], ['especie_invasora', 'Espécie invasora', 'paw'], ['outro', 'Outro', 'alert-triangle'],
]
const MOC_SEVERIDADES = [['critica', 'Crítica'], ['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']]
const MOC_STATUS = [['aberta', 'Aberta'], ['em_atendimento', 'Em atendimento'], ['resolvida', 'Resolvida'], ['arquivada', 'Arquivada']]

const _moc = { ucs: null }
const _mocEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const _mocRot = (lista, v) => (lista.find(x => x[0] === v) || [])[1] || String(v || '—').replace(/_/g, ' ')
const mocTipo = v => _mocRot(MOC_TIPOS, v)
const mocSeveridade = v => _mocRot(MOC_SEVERIDADES, v)
const mocStatus = v => _mocRot(MOC_STATUS, v)
const mocIcone = v => bico((MOC_TIPOS.find(x => x[0] === v) || [])[2] || 'alert-triangle')
const mocPodeEditar = () => ['super_admin', 'gestor', 'tecnico'].includes(appState.perfil)
const _mocHoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' })
const _mocData = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—'
const _mocAchar = id => (_todasOcorrencias || []).find(o => o.id === id)

// Balão do marcador. Botões por data-moc (delegação no document: o balão é recriado a cada abertura).
function mocPopupHTML(o) {
  const cor = OC_CORES[o.severidade] || '#6b7280'
  const linha = (r, v) => `<div class="cp-row"><strong>${r}</strong><span>${v}</span></div>`
  return `<div class="camada-popup">
    <div class="cp-header moc-pop-cab" style="background:${cor}">${mocIcone(o.tipo)} Ocorrência · ${_mocEsc(mocTipo(o.tipo))}</div>
    <div class="cp-layer">
      <div class="cp-layer-nome">${_mocEsc(o.titulo)}</div>
      ${linha('UC', _mocEsc(o.unidades_conservacao?.nome || '—'))}
      ${linha('Severidade', _mocEsc(mocSeveridade(o.severidade)))}
      ${linha('Situação', _mocEsc(mocStatus(o.status)))}
      ${linha('Data', _mocData(o.data_ocorrencia))}
      ${o.area_afetada_ha ? linha('Área', Number(o.area_afetada_ha).toLocaleString('pt-BR') + ' ha') : ''}
      ${o.descricao ? `<p class="moc-pop-desc">${_mocEsc(o.descricao)}</p>` : ''}
      ${mocPodeEditar() ? `<div class="moc-pop-acoes">
        <button type="button" class="btn btn-primary btn-sm" data-moc="editar" data-id="${_mocEsc(o.id)}">${bico('edit')} Editar</button>
        <button type="button" class="btn btn-secondary btn-sm" data-moc="mover" data-id="${_mocEsc(o.id)}">${bico('pin')} Mudar o ponto</button></div>` : ''}
    </div></div>`
}

// Atributos do ponto para a tabela e a exportação (js/mapa-dados.js lê `layer.feature`)
function mocFeicao(o) {
  return {
    type: 'Feature', geometry: { type: 'Point', coordinates: [o._latlng[1], o._latlng[0]] },
    properties: { nome: o.titulo, uc: o.unidades_conservacao?.nome || '', tipo: mocTipo(o.tipo), severidade: mocSeveridade(o.severidade),
      situacao: mocStatus(o.status), data: o.data_ocorrencia, area_ha: o.area_afetada_ha ?? null, descricao: o.descricao || '' },
  }
}

// Topo do bloco "Ocorrências" do Catálogo: registrar, abrir a tabela e as que não têm ponto
function mocMontarPainel() {
  const el = document.getElementById('moc-painel'); if (!el) return
  const sem = (_todasOcorrencias || []).filter(o => !o._latlng), pode = mocPodeEditar()
  el.innerHTML = `
    ${pode ? `<button type="button" class="btn btn-primary btn-sm moc-novo" data-moc="nova">${bico('plus')} Registrar ocorrência</button>` : ''}
    ${(_todasOcorrencias || []).length > sem.length ? `<button type="button" class="btn btn-secondary btn-sm moc-novo" data-moc="tabela">${bico('table')} Ver em tabela</button>` : ''}
    ${!(_todasOcorrencias || []).length ? '<p class="moc-nota">Nenhuma ocorrência registrada.</p>' : ''}
    ${sem.length ? `<p class="moc-nota">${sem.length === 1 ? '1 ocorrência sem localização' : sem.length + ' ocorrências sem localização'}, fora do mapa:</p>
      <ul class="moc-sem">${sem.map(o => `<li><span><b>${_mocEsc(o.titulo)}</b><small>${_mocEsc(o.unidades_conservacao?.nome || '—')} · ${_mocData(o.data_ocorrencia)}</small></span>
        ${pode ? `<button type="button" class="btn btn-secondary btn-xs" data-moc="mover" data-id="${_mocEsc(o.id)}">Marcar no mapa</button>
          <button type="button" class="btn btn-secondary btn-xs" data-moc="editar" data-id="${_mocEsc(o.id)}">Editar</button>` : ''}</li>`).join('')}</ul>` : ''}`
}

// Pede um ponto no mapa; devolve {lat, lng} ou null (cancelou, falhou ou caiu fora do Acre)
async function _mocPonto(texto) {
  let l
  try { l = await pjDesenharForma('Marker', texto) } catch (e) { toast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return null }
  if (!l) return null
  const { lat, lng } = l.getLatLng()
  mapaL.removeLayer(l)
  await geoAcreCarregar()
  if (!geoNoAcre(lat, lng)) { toast('O ponto está fora do Acre. Marque de novo.', 'warning'); return null }
  return { lat, lng }
}

async function _mocCarregarUCs() {
  if (_moc.ucs) return _moc.ucs
  const { data, error } = await db.from('unidades_conservacao').select('id,nome,codigo').eq('ativo', true).order('codigo')
  if (error) throw error
  return (_moc.ucs = data || [])
}
async function _mocUCdoPonto(p) {
  const { data, error } = await db.rpc('encontrar_uc_por_ponto', { p_lat: p.lat, p_lng: p.lng })
  return error ? undefined : ((data || [])[0]?.id || null)
}

async function mocNova() {
  mapaL.closePopup()
  const p = await _mocPonto('Clique no mapa onde aconteceu a ocorrência.')
  if (p) await mocForm(null, p)
}

async function mocMover(id) {
  const o = _mocAchar(id); if (!o) return
  mapaL.closePopup()
  const p = await _mocPonto(`Clique no lugar da ocorrência <b>${_mocEsc(o.titulo)}</b>.`)
  if (!p) return
  const uc = await _mocUCdoPonto(p)
  // ponto em outra UC: a pessoa confere a unidade no formulário antes de gravar
  if (uc !== o.uc_id) { await mocForm(o, p); return }
  try {
    await _mocGravar(o.id, { localizacao: `SRID=4326;POINT(${p.lng} ${p.lat})` })
    toast('Ponto da ocorrência atualizado.', 'success')
    await carregarOcorrencias()
  } catch (e) { toast(e.message, 'error') }
}

async function _mocGravar(id, dados) {
  const q = id ? db.from('ocorrencias').update(dados).eq('id', id) : db.from('ocorrencias').insert(dados)
  const { data, error } = await q.select('id')
  if (error) throw new Error(error.code === '42501' ? 'Sua conta não pode registrar ocorrências nesta UC.' : 'Não foi possível salvar: ' + error.message)
  if (!data?.length) throw new Error('Sua conta não pode alterar esta ocorrência.')
  return data[0].id
}

async function mocForm(oc, ponto) {
  let ucs, ucPonto
  try { [ucs, ucPonto] = await Promise.all([_mocCarregarUCs(), ponto ? _mocUCdoPonto(ponto) : undefined]) }
  catch (e) { toast('Não foi possível carregar as Unidades de Conservação. Tente de novo.', 'error'); return }
  const uc = ucPonto || oc?.uc_id || ''
  const op = (lista, v) => lista.map(([k, r]) => `<option value="${k}"${k === v ? ' selected' : ''}>${r}</option>`).join('')
  const nota = !ponto ? '' : ucPonto === undefined ? 'Não foi possível conferir em qual UC o ponto está. Confira a unidade.'
    : ucPonto ? (oc && ucPonto !== oc.uc_id ? 'O novo ponto está em outra UC. Confira a unidade antes de salvar.' : 'Unidade encontrada pelo ponto marcado.')
      : 'O ponto está fora das UCs cadastradas. Escolha a unidade relacionada.'
  const ov = document.createElement('div')
  ov.className = 'modal-overlay mesa-ov pj-ov aberto'; ov.id = 'moc-form'
  ov.innerHTML = `<div class="modal moc-jan" role="dialog" aria-modal="true" aria-labelledby="moc-t">
    <div class="modal-header"><span class="modal-title" id="moc-t">${oc ? 'Editar ocorrência' : 'Registrar ocorrência'}</span>
      <button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">
      <div class="form-group"><label class="form-label" for="moc-titulo">Título *</label><input class="form-control" id="moc-titulo" maxlength="200" value="${_mocEsc(oc?.titulo || '')}"></div>
      <div class="form-group"><label class="form-label" for="moc-uc">Unidade de Conservação *</label>
        <select class="form-control" id="moc-uc"><option value="">Escolha…</option>${ucs.map(u => `<option value="${_mocEsc(u.id)}"${u.id === uc ? ' selected' : ''}>${_mocEsc(u.codigo)} — ${_mocEsc(u.nome)}</option>`).join('')}</select>
        ${nota ? `<p class="moc-nota" id="moc-uc-nota">${nota}</p>` : ''}</div>
      <div class="moc-grade">
        <div class="form-group"><label class="form-label" for="moc-tipo">Tipo *</label><select class="form-control" id="moc-tipo"><option value="">Escolha…</option>${op(MOC_TIPOS, oc?.tipo)}</select></div>
        <div class="form-group"><label class="form-label" for="moc-sev">Severidade</label><select class="form-control" id="moc-sev">${op(MOC_SEVERIDADES, oc?.severidade || 'media')}</select></div>
        <div class="form-group"><label class="form-label" for="moc-data">Data *</label><input type="date" class="form-control" id="moc-data" max="${_mocHoje()}" value="${_mocEsc(oc?.data_ocorrencia || _mocHoje())}"></div>
        <div class="form-group"><label class="form-label" for="moc-area">Área afetada (ha)</label><input type="number" class="form-control" id="moc-area" min="0" step="any" value="${_mocEsc(oc?.area_afetada_ha ?? '')}"></div>
        ${oc ? `<div class="form-group"><label class="form-label" for="moc-status">Situação</label><select class="form-control" id="moc-status">${op(MOC_STATUS, oc.status)}</select></div>` : ''}
      </div>
      <div class="form-group"><label class="form-label" for="moc-desc">Descrição</label><textarea class="form-control" id="moc-desc" rows="3">${_mocEsc(oc?.descricao || '')}</textarea></div>
      ${ponto ? `<p class="moc-nota">${bico('pin')} Ponto marcado: ${ponto.lat.toFixed(5)}, ${ponto.lng.toFixed(5)}</p>` : ''}
    </div>
    <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar>Cancelar</button>
      <button type="button" class="btn btn-primary" id="moc-salvar">Salvar</button></div></div>`
  const v = id => ov.querySelector('#' + id)?.value.trim() || ''
  ov.addEventListener('click', async e => {
    if (e.target === ov || e.target.closest('[data-fechar]')) { ov.remove(); return }
    const bt = e.target.closest('#moc-salvar'); if (!bt || bt.disabled) return
    const falta = [['moc-titulo', 'o título'], ['moc-uc', 'a Unidade de Conservação'], ['moc-tipo', 'o tipo'], ['moc-data', 'a data']].find(([id]) => !v(id))
    if (falta) { toast('Informe ' + falta[1] + '.', 'warning'); ov.querySelector('#' + falta[0]).focus(); return }
    if (v('moc-data') > _mocHoje()) { toast('A data não pode ser futura.', 'warning'); return }
    const area = v('moc-area') === '' ? null : Number(v('moc-area'))
    if (area !== null && !(area >= 0)) { toast('A área precisa ser um número positivo.', 'warning'); return }
    const dados = { titulo: v('moc-titulo'), uc_id: v('moc-uc'), tipo: v('moc-tipo'), severidade: v('moc-sev'), data_ocorrencia: v('moc-data'),
      area_afetada_ha: area, descricao: v('moc-desc') || null }
    if (oc) {
      dados.status = v('moc-status')
      // a data em que foi resolvida é a da troca de situação; reabrir limpa
      if (dados.status === 'resolvida') { if (oc.status !== 'resolvida') dados.data_resolucao = _mocHoje() }
      else if (dados.status !== 'arquivada') dados.data_resolucao = null
    }
    if (ponto) dados.localizacao = `SRID=4326;POINT(${ponto.lng} ${ponto.lat})`
    const pronto = btnEspera(bt)
    try {
      await _mocGravar(oc?.id, dados)
      ov.remove()
      toast(oc ? 'Ocorrência atualizada.' : 'Ocorrência registrada.', 'success')
      await carregarOcorrencias()
    } catch (err) { toast(err.message, 'error'); pronto() }
  })
  document.body.appendChild(ov)
  setTimeout(() => ov.querySelector('#moc-titulo')?.focus(), 30)
}

document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-moc]'); if (!b) return
  const id = b.dataset.id
  if (b.dataset.moc === 'nova') mocNova()
  else if (b.dataset.moc === 'tabela') wdTabelaAbrir('ocorrencias')
  else if (b.dataset.moc === 'mover') mocMover(id)
  else if (b.dataset.moc === 'editar') { mapaL.closePopup(); const o = _mocAchar(id); if (o) mocForm(o) }
})

// ?tema=alertas | ?tema=ocorrencias (endereços das telas antigas, sino) e ?ocorrencia=<id>
async function mocAbrirDoEndereco() {
  const q = new URLSearchParams(location.search), tema = q.get('tema'), id = q.get('ocorrencia')
  if (!tema && !id) return
  try { q.delete('tema'); q.delete('ocorrencia'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash) } catch (e) { }
  if (tema === 'alertas') {
    wgAbrirTema('alertas')
    const c = document.getElementById('alertas-toggle')
    if (c && !_alertasAtivo) { c.checked = true; await toggleAlertasMapa(true) }
    return
  }
  _wgConfigurar('ocorrencias')
  if (!id) return
  const o = _mocAchar(id)
  if (!o) { toast('Ocorrência não encontrada ou arquivada.', 'warning'); return }
  if (!o._latlng) { toast('Esta ocorrência ainda não tem ponto no mapa. Ela está na lista ao lado.', 'info'); return }
  // balão do próprio marcador: um balão solto cairia no painel "Neste ponto" (js/mapa-dados.js)
  mapaL.setView(o._latlng, 14, { animate: false })
  const mk = clusters.getLayers().find(m => m._mocId === id)
  if (mk) mk.openPopup()
}
