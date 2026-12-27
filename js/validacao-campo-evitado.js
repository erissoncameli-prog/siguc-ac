// Validação de Campo — Incêndio evitado: áreas que o fogo atingiria sem a ação da brigada. Prefixo vce.
// A área nasce de uma sugestão (vento, relevo, rios, estradas e o que não queima) ou de um desenho; sempre passa pela revisão
// de quem valida. O formulário fica no lugar do próximo passo e o desenho, no mapa da ficha (js/validacao-campo-mapa.js).

const VCE = { r: null, camadas: {}, nova: null, lapis: null, id: null, metodo: 'manual', memoria: null, rios: null, naoQueima: null }
const VCE_ROXO = { color: '#7C3AED', weight: 2, fillColor: '#7C3AED', fillOpacity: .13, dashArray: '7 4' }
const VCE_METODO = { sugerido: 'sugerida', sugerido_ajustado: 'sugerida e ajustada' }
const VCE_GRUPO = { ave: 'Aves', mamifero: 'Mamíferos', reptil: 'Répteis', anfibio: 'Anfíbios', peixe: 'Peixes', invertebrado: 'Invertebrados', nao_sei: 'Outros' }

const vceTotal = r => r.areas.reduce((s, a) => s + Number(a.area_ha || 0), 0)
const vceBtn = (a, r, mais = '') => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}"${mais}>${r}</button>`
function vceHTML(r) {
  const total = vceTotal(r)
  return `<p class="imt-nota imt-nota-1">${r.areasErro ? '<span class="imt-erro">As áreas não carregaram.</span>' : total ? `<b class="vce-total">${formatNum(total, 2)} ha protegidos.</b> ` : ''}Áreas que o fogo atingiria sem a ação da brigada.</p>
    ${r.areas.length ? `<ul class="vce-areas">${r.areas.map(a => `<li><span><b>${formatNum(Number(a.area_ha || 0), 2)} ha</b>${VCE_METODO[a.metodo] ? ` ${VCE_METODO[a.metodo]}` : ''}<span class="imt-meta">${esc([a.descricao, a.criado_por_nome && `por ${a.criado_por_nome}`].filter(Boolean).join(' · ') || 'Sem descrição')}</span></span>
      <span class="imt-docs">${VCM.mapa || vcmTemLugar(r) ? vceBtn('area-editar', 'Editar', ` data-id="${esc(a.id)}"`) : ''}${vceBtn('area-excluir', 'Excluir', ` data-id="${esc(a.id)}"`)}</span></li>`).join('')}</ul>` : ''}
    ${vcmTemLugar(r) ? `<div class="imt-docs">${vceBtn('area-sugerir', `${bico('sparkles')} Sugerir a área`)}${vceBtn('area-desenhar', 'Desenhar')}</div>` : ''}<div id="vce-fauna"></div>`
}

function vceMontar(ficha, r) {
  VCE.r = r
  VCE.camadas = {}
  VCE.nova = VCE.lapis = VCE.rios = VCE.naoQueima = null
  vceDesenhar()
  vceFauna(r)
}
function vceDesenhar() {
  if (!VCM.mapa) return
  Object.values(VCE.camadas).forEach(l => VCM.mapa.removeLayer(l))
  VCE.camadas = {}
  for (const a of VCE.r.areas) if (a.geom) VCE.camadas[a.id] = L.geoJSON(a.geom, { style: VCE_ROXO }).bindTooltip(`Área evitada: ${formatNum(Number(a.area_ha || 0), 2)} ha${a.descricao ? ' · ' + esc(a.descricao) : ''}`, { sticky: true }).addTo(VCM.mapa)
}
// Lê as áreas de novo sem refazer a ficha: o mapa fica onde a pessoa deixou
async function vceRecarregar() {
  const r = VCE.r, { data, error } = await db.rpc('listar_areas_evitadas', { p_registro_id: r.id })
  if (VCE.r !== r) return
  if (error) { toast('As áreas não carregaram: ' + error.message, 'error'); return }
  r.areas = data || []
  const onde = document.getElementById('vce')
  if (onde) onde.innerHTML = vceHTML(r)
  vceDesenhar()
  vceFauna(r)
}

// Quanto da fauna a área protegida representa: o que foi registrado e a faixa estimada pelo banco
async function vceFauna(r) {
  const total = vceTotal(r), { data } = await db.rpc('impacto_fauna_evitado', { p_registro_id: r.id, p_area_ha: Number(total.toFixed(2)) }), onde = document.getElementById('vce-fauna')
  if (VCE.r !== r || !onde || !data) return
  const o = data.observado || {}, e = data.estimado || {}, visto = o.total_individuos > 0, estimado = total > 0 && e.total_max > 0
  if (!visto && !estimado) return
  onde.innerHTML = (visto ? `<p class="imt-nota">Fauna registrada: ${[imtQtd(o.total_individuos, 'indivíduo', 'indivíduos'), imtQtd(o.n_especies || 0, 'espécie', 'espécies'), o.n_ameacadas && imtQtd(o.n_ameacadas, 'ameaçada', 'ameaçadas'), o.n_resgatados && imtQtd(o.n_resgatados, 'resgatado', 'resgatados')].filter(Boolean).join(' · ')}.</p>` : '')
    + (estimado ? `<p class="imt-nota">Estimativa para ${formatNum(total, 2)} ha: de ${formatNum(e.total_min, 0)} a ${formatNum(e.total_max, 0)} indivíduos protegidos. ${(e.por_grupo || []).filter(g => Number(g.ind_max) > 0).map(g => `${esc(VCE_GRUPO[g.grupo] || g.grupo)}: ${formatNum(g.ind_min, 0)} a ${formatNum(g.ind_max, 0)}`).join(' · ')}${e.fonte ? `<br>${esc(e.fonte)}` : ''}</p>` : '')
}

// ── Área nova ou editada ────────────────────────────────────────────
function vceLimpar() {
  const m = VCM.mapa
  if (VCE.lapis) VCE.lapis.disable()
  if (m) {
    if (typeof L.Draw !== 'undefined') m.off(L.Draw.Event.CREATED)
    for (const c of ['nova', 'rios', 'naoQueima']) if (VCE[c]) m.removeLayer(VCE[c])
    vceDesenhar()
  }
  Object.assign(VCE, { nova: null, lapis: null, id: null, metodo: 'manual', memoria: null, rios: null, naoQueima: null })
}
function vcePoligono(latlngs) {
  VCE.nova = L.polygon(latlngs, VCE_ROXO).addTo(VCM.mapa)
  VCE.nova.editing.enable()
  VCE.nova.on('edit', () => { if (VCE.metodo === 'sugerido') VCE.metodo = 'sugerido_ajustado'; vceArea() })   // guarda que houve ajuste da pessoa
  VCM.mapa.fitBounds(VCE.nova.getBounds().pad(.3))
  vceArea()
}
function vceArea() {
  const ha = vcmHa(VCE.nova), onde = document.getElementById('vce-area'), T = VCA.tela
  if (onde && ha != null) onde.innerHTML = `Área: <b>${formatNum(ha, 2)} ha</b>. Arraste os pontos para ajustar.`
  if (T.form) T.form.sujo = true
}
function vceForm(titulo, { explica = '', desc = '' } = {}) {
  const j = VCA.tela.formulario(titulo, `${explica}<p id="vce-area">Marque os pontos no mapa e feche no primeiro.</p>${imtRot('vce-desc', 'Descrição', true)}<textarea class="form-control" id="vce-desc" rows="2" placeholder="Ex.: margem leste do igarapé">${esc(desc)}</textarea>`, 'Salvar a área')
  j.aoFechar = vceLimpar
  document.getElementById('vcm').scrollIntoView({ block: 'nearest' })
  j.ok.addEventListener('click', async () => {
    if (!VCE.nova) { toast('Desenhe a área no mapa antes de salvar.', 'warning'); return }
    if (await imtGravar(j.ok, () => db.rpc('salvar_area_evitada', { p_registro_id: VCE.r.id, p_geom: VCE.nova.toGeoJSON().geometry, p_descricao: j.el.querySelector('#vce-desc').value.trim() || null, p_id: VCE.id, p_metodo: VCE.metodo, p_memoria: VCE.memoria }), 'Área salva.')) { j.fechar(); vceRecarregar() }
  })
  return j
}
async function vceAcao(acao, r, botao) {
  if (acao === 'area-excluir') {
    if (!await sigucConfirmar({ titulo: 'Excluir a área evitada?', texto: 'Ela sai deste registro e do total de incêndio evitado.', ok: 'Excluir', perigo: true })) return
    if (await imtGravar(botao, () => db.rpc('excluir_area_evitada', { p_id: botao.dataset.id }), 'Área excluída.')) vceRecarregar()
    return
  }
  if (!VCM.mapa || typeof L.Draw === 'undefined') { toast('O mapa não carregou. Atualize a página.', 'warning'); return }
  if (VCM.lapis) vcmDesfazer()   // um lápis de cada vez no mapa
  if (acao === 'area-desenhar') {
    vceForm('Desenhar área evitada')
    const d = VCE.lapis = new L.Draw.Polygon(VCM.mapa, { shapeOptions: VCE_ROXO })
    d.enable()
    VCM.mapa.once(L.Draw.Event.CREATED, ev => { VCE.lapis = null; vcePoligono(ev.layer.getLatLngs()) })
    return
  }
  if (acao === 'area-editar') {
    const a = r.areas.find(x => x.id === botao.dataset.id), camada = VCE.camadas[a.id]
    if (!camada) { toast('Esta área não tem desenho guardado.', 'warning'); return }
    vceForm('Editar área evitada', { desc: a.descricao || '' })
    Object.assign(VCE, { id: a.id, metodo: a.metodo || 'manual' })   // a memória do cálculo original não é regravada
    VCM.mapa.removeLayer(camada)
    delete VCE.camadas[a.id]
    vcePoligono(camada.getLayers()[0].getLatLngs())
    VCA.tela.form.sujo = false
    return
  }
  // sugerir
  const volta = btnEspera(botao)
  try { await vceSugerir(r) } finally { volta() }
}

async function vceSugerir(r) {
  const tem = r.lat != null && r.lng != null
  const [vento, relevo, rios, naoQueima] = tem ? await Promise.all([r.data_hora_evento ? vcfVento(r.lat, r.lng, r.data_hora_evento) : null, vcfRelevo(r.lat, r.lng), vcfBarreiras(r.lat, r.lng, 6000), vcfCombustivel(r.lat, r.lng)]) : []
  const base = { p_registro_id: r.id, p_vento_dir_graus: vento ? vento.dir : null, p_vento_kmh: vento ? vento.kmh : null, p_slope_pct: relevo ? relevo.slopePct : null, p_aspect_graus: relevo ? relevo.aspect : null }
  let sem = false, { data, error } = await db.rpc('sugerir_area_evitada', { ...base, p_hidro: rios ? rios.geojson : null, p_combustivel: naoQueima ? naoQueima.geojson : null })
  if (error) { sem = true; ({ data, error } = await db.rpc('sugerir_area_evitada', base)) }   // rios e uso do solo podem ser grandes demais: tenta sem eles
  if (VCE.r !== r || !VCM.mapa) return   // abriu outro registro enquanto esperava
  if (error) { toast('Não foi possível sugerir: ' + error.message, 'error'); return }
  if (!data || data.erro || !data.geom) { toast((data && data.msg) || 'Sem posição suficiente para sugerir a área.', 'warning'); return }
  if (!await VCA.tela.podeDescartar(true)) return

  const m = data.memoria || {}, antes = Number(m.area_pre_hidro || 0), ha = Number(data.area_ha || 0), cortou = m.usou_hidro || m.usou_combustivel
  const fontes = [
    ['Vento', m.usou_vento ? 'usado' : vento ? 'calmo' : 'sem dado', m.usou_vento || vento],
    ['Relevo', m.usou_relevo ? 'usado' : relevo ? 'terreno plano' : 'não carregou', m.usou_relevo || relevo],
    ['Rios e estradas', sem ? 'não entraram' : m.usou_hidro ? `${rios.nAgua || 0} de água e ${rios.nEstradas || 0} de estrada` : rios ? 'nenhum por perto' : 'não carregaram', !sem && rios],
    ['O que não queima', sem ? 'não entrou' : m.usou_combustivel ? 'usado' : naoQueima && naoQueima.ok ? 'nada a tirar' : 'não carregou', !sem && naoQueima],
  ]
  vceForm('Área sugerida', { desc: 'Sugestão automática (motor empírico)', explica: `<p>Raio de ${formatNum(Number(data.raio_m || 0), 0)} m${m.raio_fallback ? '. <span class="imt-alerta">Não há histórico de focos ali: é uma estimativa grosseira.</span>' : ', do histórico de focos da região.'}</p>
    ${imtDl(fontes.map(([n, t, ok]) => [n, `<span class="${ok ? '' : 'imt-alerta'}">${esc(t)}</span>`]))}
    <p>${cortou ? (antes > ha + .01 ? `Os cortes reduziram de ${formatNum(antes, 0)} para ${formatNum(ha, 0)} ha. ` : '') + 'Revise os pontos antes de salvar.' : '<span class="imt-alerta">Nenhum rio, estrada ou área que não queima entrou na conta: o contorno é aproximado. Ajuste os pontos.</span>'}</p>` })
  Object.assign(VCE, { metodo: 'sugerido', memoria: data.memoria || null })
  const camada = (f, estilo) => !sem && f && f.geojson ? L.geoJSON(f.geojson, { style: estilo }).addTo(VCM.mapa) : null
  VCE.naoQueima = camada(naoQueima, { color: '#6B7280', weight: 1, opacity: .5, fillColor: '#9CA3AF', fillOpacity: .28 })
  VCE.rios = camada(rios, { color: '#2563EB', weight: 2, opacity: .75, fillColor: '#3B82F6', fillOpacity: .18 })
  vcePoligono(L.geoJSON(data.geom).getLayers()[0].getLatLngs())
}
