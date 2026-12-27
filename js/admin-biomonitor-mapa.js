// Administrar Biomonitor — o mapa: todas as praias (aba Mapa) e o desenho de uma praia (janela). Prefixo bam.

const BAM_MAPA = { m: null, praias: null, fluxos: null, de: {} }
const BAM_MAPA_HTML = `<div class="card bam-mapa-cartao"><div class="bam-mapa-topo"><label class="imt-check"><input type="checkbox" id="bam-fluxos" checked> <span>Mostrar para onde os ninhos foram levados</span></label><span class="imt-meta" id="bam-mapa-frase" role="status"></span></div><div id="bam-mapa-geral" class="mesa-claro" role="application" aria-label="Mapa das praias"></div></div>`
const BAM_SEM_MAPA = '<p class="imt-erro imt-nota-1">O mapa não carregou. Atualize a página.</p>'

function bamMapaCriar(el) {
  const m = L.map(el, { zoomAnimation: false, fadeAnimation: false }).setView([-9, -70.5], 6), base = mapaBasemapSatelite(L).addTo(m)
  base.once('tileerror', () => { if (m._container) { m.removeLayer(base); mapaBasemapSateliteEsri(L).addTo(m) } })   // a fonte principal falhou
  return m
}
const bamCor = p => p.experimental ? { color: '#C9A84C', fillColor: '#F0CB6A' } : { color: '#2E7D5B', fillColor: '#52B788' }
const bamGeo = p => { try { return p.area_geojson ? JSON.parse(p.area_geojson) : null } catch (_) { return null } }

// ── Todas as praias ─────────────────────────────────────────────────
function bamMapaGeral(foco) {
  const el = document.getElementById('bam-mapa-geral')
  if (typeof L === 'undefined') { el.outerHTML = `<div id="bam-mapa-geral">${BAM_SEM_MAPA}</div>`; return }
  const M = BAM_MAPA, primeira = !M.m
  if (primeira) {
    M.m = bamMapaCriar(el)
    M.fluxos = L.layerGroup().addTo(M.m)
    document.getElementById('bam-fluxos').addEventListener('change', ev => { if (ev.target.checked) M.fluxos.addTo(M.m); else M.fluxos.remove() })
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-bam-praia]'); if (b) bamIr('praias', b.dataset.bamPraia) })
  }
  M.m.invalidateSize()
  if (M.praias) M.praias.remove()
  M.praias = L.featureGroup().addTo(M.m)
  M.fluxos.clearLayers()
  M.de = {}
  const centro = {}
  for (const p of BAM.praias) {
    const g = bamGeo(p), balao = `<b>${esc(p.nome)}</b><br>${esc(bamOnde(p))}<br>${esc(imtQtd(p.ninhos_total || 0, 'ninho', 'ninhos'))}${p.area_ha ? ` · ${esc(formatNum(p.area_ha, 1))} ha` : ''}${p.experimental ? '<br>Recebe ninhos de outras praias' : ''}<br><button type="button" class="btn btn-sm btn-secondary imt-mt" data-bam-praia="${esc(p.id)}">Abrir a praia</button>`
    const area = g && L.geoJSON(g, { style: { ...bamCor(p), weight: 2, fillOpacity: .35 } }).addTo(M.praias).bindPopup(balao)
    centro[p.id] = p.lat != null && p.lng != null ? L.latLng(p.lat, p.lng) : area ? area.getBounds().getCenter() : null
    if (centro[p.id]) M.de[p.id] = L.circleMarker(centro[p.id], { ...bamCor(p), radius: 7, weight: 2, fillOpacity: .9 }).addTo(M.praias).bindPopup(balao)
  }
  const pares = {}
  for (const t of BAM.transf || []) if (t.praia_origem_id && t.praia_destino_id && t.praia_origem_id !== t.praia_destino_id) { const k = `${t.praia_origem_id}>${t.praia_destino_id}`; pares[k] = (pares[k] || 0) + 1 }
  for (const [k, n] of Object.entries(pares)) {
    const [o, d] = k.split('>')
    if (centro[o] && centro[d]) L.polyline([centro[o], centro[d]], { color: '#C9A84C', weight: Math.min(1.5 + n / 10, 6), opacity: .85, dashArray: '6 6' }).bindTooltip(`${bamDe('praias', o).nome} → ${bamDe('praias', d).nome}: ${imtQtd(n, 'ninho', 'ninhos')}`).addTo(M.fluxos)
  }
  const fora = BAM.praias.filter(p => !centro[p.id]).length
  document.getElementById('bam-mapa-frase').textContent = `${imtQtd(BAM.praias.length - fora, 'praia no mapa', 'praias no mapa')}${fora ? `, ${fora} sem lugar marcado` : ''}`
  if (foco && M.de[foco]) { M.m.setView(M.de[foco].getLatLng(), 16); M.de[foco].openPopup() } else if (primeira && M.praias.getLayers().length) M.m.fitBounds(M.praias.getBounds(), { padding: [30, 30], maxZoom: 14 })
}

// ── Desenhar uma praia ──────────────────────────────────────────────
// Só o que mudou vai para o banco: abrir e salvar não refaz o contorno que já estava lá.
const bamWKT = g => { const partes = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates], anel = r => `(${r.map(c => `${c[0]} ${c[1]}`).join(', ')})`; return `SRID=4326;MULTIPOLYGON(${partes.map(p => `(${p.map(anel).join(', ')})`).join(', ')})` }
function bamDesenhar(p) {
  const j = imtJanela(`${p.nome} no mapa`, `<p class="imt-nota imt-nota-1">Contorne a faixa de areia. Para corrigir, arraste os pontos brancos. O alfinete é a entrada da praia.</p>
    <div class="imt-docs bam-desenho-botoes"><button type="button" class="btn btn-sm btn-secondary" data-bam="desenhar"></button><button type="button" class="btn btn-sm btn-secondary" data-bam="apagar">Apagar o desenho</button><button type="button" class="btn btn-sm btn-secondary" data-bam="entrada">Pôr a entrada no meio do mapa</button></div>
    <div id="bam-desenho" class="mesa-claro" role="application" aria-label="Mapa para desenhar a praia"></div><p class="imt-nota imt-nota-1" id="bam-medida" role="status"></p>
    <div class="cad-grade"><div>${imtRot('bam-lat', 'Latitude da entrada', true)}<input class="form-control" id="bam-lat" type="number" step="any" min="-90" max="90" value="${esc(p.lat ?? '')}"></div><div>${imtRot('bam-lng', 'Longitude da entrada', true)}<input class="form-control" id="bam-lng" type="number" step="any" min="-180" max="180" value="${esc(p.lng ?? '')}"></div></div>`, 'Salvar', 860)
  const $ = s => j.el.querySelector(s), el = $('#bam-desenho')
  if (typeof L === 'undefined' || !L.Draw) { el.outerHTML = BAM_SEM_MAPA; $('.bam-desenho-botoes').hidden = true; j.ok.disabled = true; return }
  Object.assign(L.drawLocal.draw.handlers.polygon.tooltip, { start: 'Clique no primeiro ponto.', cont: 'Clique no próximo ponto.', end: 'Clique no primeiro ponto para fechar.' })
  L.drawLocal.draw.handlers.polyline.error = '<strong>Assim não:</strong> as linhas não podem se cruzar.'
  const m = bamMapaCriar(el), estilo = { ...bamCor(p), weight: 2, fillOpacity: .3 }
  let area = null, lapis = null, mudouArea = false, mudouPonto = false, alfinete = null
  const mexeu = () => el.dispatchEvent(new Event('input', { bubbles: true }))   // a janela passa a perguntar antes de fechar
  const lat = () => parseFloat($('#bam-lat').value), lng = () => parseFloat($('#bam-lng').value)
  const pintar = () => {
    $('[data-bam="desenhar"]').textContent = lapis ? 'Cancelar o desenho' : area ? 'Desenhar de novo' : 'Desenhar a praia'
    $('[data-bam="apagar"]').hidden = !area || !!lapis
    const anel = area && area.getLatLngs().flat(2)
    $('#bam-medida').textContent = area ? `Área desenhada: cerca de ${formatNum(L.GeometryUtil.geodesicArea(anel) / 10000, 2)} ha, com ${anel.length} pontos.` : 'Nenhum desenho ainda.'
  }
  const editar = () => { if (area.editing && !Array.isArray(area.getLatLngs()[0][0])) area.editing.enable(); area.on('edit', () => { mudouArea = true; mexeu(); pintar() }) }
  const marcar = (a, b) => {
    if (!alfinete) {
      alfinete = L.marker([a, b], { draggable: true, title: 'Entrada da praia', icon: L.divIcon({ className: 'bam-alfinete', html: bico('pin'), iconSize: [32, 32], iconAnchor: [16, 30] }) }).addTo(m)
      alfinete.on('dragend', () => { const x = alfinete.getLatLng(); $('#bam-lat').value = x.lat.toFixed(6); $('#bam-lng').value = x.lng.toFixed(6); mudouPonto = true; mexeu() })
    } else alfinete.setLatLng([a, b])
  }
  const g = bamGeo(p)
  if (g) {
    const um = g.type === 'MultiPolygon' && g.coordinates.length === 1 ? { type: 'Polygon', coordinates: g.coordinates[0] } : g   // com uma parte só, dá para arrastar os pontos
    area = L.geoJSON(um, { style: estilo }).getLayers()[0]
    area.addTo(m)
  }
  if (p.lat != null && p.lng != null) marcar(p.lat, p.lng)
  const olho = new ResizeObserver(() => m.invalidateSize())
  olho.observe(el)
  setTimeout(() => { m.invalidateSize(); if (area) { m.fitBounds(area.getBounds(), { padding: [30, 30] }); editar() } else if (alfinete) m.setView(alfinete.getLatLng(), 15) }, 60)
  m.on(L.Draw.Event.CREATED, e => { if (area) area.remove(); area = e.layer.setStyle(estilo).addTo(m); editar(); mudouArea = true; mexeu() })
  m.on(L.Draw.Event.DRAWSTOP, () => { lapis = null; pintar() })
  pintar()
  for (const s of ['#bam-lat', '#bam-lng']) $(s).addEventListener('input', () => { mudouPonto = true; if (!isNaN(lat()) && !isNaN(lng())) marcar(lat(), lng()) })
  j.el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-bam]')
    if (!b) return
    if (b.dataset.bam === 'desenhar') { if (lapis) lapis.disable(); else { lapis = new L.Draw.Polygon(m, { allowIntersection: false, shapeOptions: estilo }); lapis.enable(); pintar() } }
    else if (b.dataset.bam === 'apagar') { area.remove(); area = null; mudouArea = true; mexeu(); pintar() }
    else { const c = m.getCenter(); $('#bam-lat').value = c.lat.toFixed(6); $('#bam-lng').value = c.lng.toFixed(6); marcar(c.lat, c.lng); mudouPonto = true; mexeu() }
  })
  j.ok.addEventListener('click', async () => {
    const dados = {}, a = lat(), b = lng()
    if (isNaN(a) !== isNaN(b)) { toast('Preencha a latitude e a longitude, ou deixe as duas em branco.', 'warning'); return }
    if (mudouArea) dados.area_geom = area ? bamWKT(area.toGeoJSON(false).geometry) : null
    if (mudouPonto) dados.ponto_acesso = isNaN(a) ? null : `SRID=4326;POINT(${b} ${a})`
    if (!Object.keys(dados).length) { toast('Nada foi mudado.', 'info'); j.fechar(); return }
    if (dados.area_geom === null && !(await sigucConfirmar({ titulo: 'Salvar sem o desenho?', texto: 'Sem o desenho, o app não avisa quando o monitor está nesta praia.', ok: 'Salvar assim', perigo: true }))) return
    const volta = btnEspera(j.ok), r = await cadTabela('praias_monitoramento', p, dados)
    volta()
    if (!r.error) { olho.disconnect(); m.remove(); j.fechar() }
    bamFeito(r, 'Desenho da praia salvo.', p.id)
  })
}
