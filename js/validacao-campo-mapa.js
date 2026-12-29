// Validação de Campo — o mapa da ficha: satélite, focos por perto, outras imagens e a correção do contorno. Prefixo vcm.
// O mapa é refeito a cada registro aberto. O contorno corrigido fica só na tela até a pessoa decidir (validar, pedir correção, rejeitar).

const VCM = { mapa: null, desenho: null, contorno: null, focos: null, nasa: null, planet: null, lapis: null, editado: false, geo: null, olho: null, cheia: null }
const VCM_VERDE = { color: '#12A66A', weight: 2, fillColor: '#12A66A', fillOpacity: .2 }

// A ferramenta de desenho fala inglês: aqui, só as frases que aparecem ao desenhar e ajustar
if (typeof L !== 'undefined' && L.drawLocal) {
  Object.assign(L.drawLocal.draw.handlers.polygon.tooltip, { start: 'Toque no primeiro ponto.', cont: 'Toque no próximo ponto.', end: 'Toque no primeiro ponto para fechar.' })
  L.drawLocal.draw.handlers.polyline.error = '<strong>Assim não:</strong> as linhas não podem se cruzar.'
}

const vcmTemLugar = r => !!(r.lat != null || (r.geo && (r.geo.ponto || r.geo.perimetro || r.geo.perimetro_validado)))
function vcmHTML(r) {
  if (!vcmTemLugar(r)) return imtSec('No mapa', '<p class="imt-nota imt-nota-1">O registro veio sem GPS: não há o que mostrar no mapa.</p>')
  const tem = r.geo && (r.geo.perimetro_validado || r.geo.perimetro)
  return `<section class="imt-sec vcm" id="vcm"><h4>No mapa</h4><div id="vcm-mapa" role="application" aria-label="Mapa do registro"></div>
    <p class="vcm-focos" id="vcm-focos" role="status">Procurando focos de calor por perto…</p><p class="imt-nota imt-nota-1" id="vcm-area">${vcmAreaTexto(r.geo)}</p>
    <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-vcm="cheia">${bico('maximize')} Tela cheia</button>${
      r.status_validacao === 'validado' ? '' : `<button type="button" class="btn btn-sm btn-secondary" data-vcm="editar">${tem ? 'Corrigir o contorno' : 'Desenhar o contorno'}</button><button type="button" class="btn btn-sm btn-secondary" data-vcm="desfazer" hidden>Desfazer o contorno</button>`}</div>
    <details class="vcm-mais"><summary>Outras imagens</summary>
      <label class="imt-check"><input type="checkbox" id="vcm-nasa"> O que o satélite viu no dia (NASA)</label>
      <div class="vcm-linha"><select class="form-control" id="vcm-nasa-produto" aria-label="O que ver">${Object.entries(MAPA_NASA).map(([k, x]) => `<option value="${k}"${k === 'focos' ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select><input class="form-control" type="date" id="vcm-nasa-dia" aria-label="Dia da imagem da NASA" min="${MAPA_NASA_PRIMEIRO_DIA}" max="${mapaNasaUltimoDia()}"></div>
      <p class="imt-nota imt-nota-1" id="vcm-nasa-aviso" role="status"></p>
      <label class="imt-check"><input type="checkbox" id="vcm-planet" disabled> Planet, imagem do mês (4,77 m)</label>
      <select class="form-control" id="vcm-planet-mes" aria-label="Mês da imagem Planet" disabled><option value="">Carregando…</option></select></details></section>`
}
function vcmAreaTexto(g) {
  const p = [g && g.area_estimada_ha != null && `estimada ${formatNum(g.area_estimada_ha, 2)} ha`, g && g.area_medida_ha != null && `medida no app ${formatNum(g.area_medida_ha, 2)} ha`, g && g.area_validada_ha != null && `validada ${formatNum(g.area_validada_ha, 2)} ha`].filter(Boolean)
  return p.length ? 'Área ' + p.join(' · ') : ''
}

// ── Montar e desmontar ──────────────────────────────────────────────
function vcmDestruir() {
  if (VCM.cheia) vcmCheia(false)
  if (VCM.olho) VCM.olho.disconnect()
  try { if (VCM.contorno && VCM.contorno.editing) VCM.contorno.editing.disable() } catch (_) { /* já saiu */ }
  if (VCM.mapa) VCM.mapa.remove()
  Object.assign(VCM, { mapa: null, desenho: null, contorno: null, focos: null, nasa: null, planet: null, lapis: null, editado: false, geo: null, olho: null })
}
function vcmMontar(ficha, r) {
  vcmDestruir()
  const sec = ficha.querySelector('#vcm')
  if (!sec) return
  if (typeof L === 'undefined') { sec.querySelector('#vcm-mapa').outerHTML = '<p class="imt-erro imt-nota-1">O mapa não carregou. Atualize a página.</p>'; sec.querySelector('#vcm-focos').textContent = ''; return }
  VCM.geo = r.geo
  const ponto = r.geo && r.geo.ponto ? [r.geo.ponto.coordinates[1], r.geo.ponto.coordinates[0]] : r.lat != null ? [r.lat, r.lng] : null
  const m = VCM.mapa = L.map(sec.querySelector('#vcm-mapa'), { zoomAnimation: false, fadeAnimation: false }).setView(ponto || [-9.5, -70], 15)
  const base = mapaBasemapSatelite(L).addTo(m)
  base.once('tileerror', () => { if (VCM.mapa === m) { m.removeLayer(base); mapaBasemapSateliteEsri(L).addTo(m) } })   // a fonte principal falhou
  VCM.desenho = new L.FeatureGroup().addTo(m)
  if (ponto) L.circleMarker(ponto, { radius: 6, color: '#0A1A0F', weight: 2, fillColor: '#C9A84C', fillOpacity: 1 }).bindTooltip('Onde o app registrou (GPS)').addTo(m)
  vcmContorno()
  // A ficha muda de lugar (coluna, gaveta, tela cheia) e o Leaflet precisa saber do tamanho novo
  VCM.olho = new ResizeObserver(() => { if (VCM.mapa === m) m.invalidateSize() })
  VCM.olho.observe(m.getContainer())

  const $ = s => sec.querySelector('#vcm-' + s)
  // a imagem abre no dia do registro (hora do Acre), que é o que interessa a quem confere
  const dia = r.data_hora_evento ? _mapaNasaDia(Date.parse(r.data_hora_evento)) : '', ultimo = mapaNasaUltimoDia()
  $('nasa-dia').value = dia && dia < ultimo ? dia : ultimo
  const trocar = (nome, camada) => { if (VCM[nome]) m.removeLayer(VCM[nome]); VCM[nome] = camada ? camada.addTo(m) : null }
  const nasa = () => {
    const c = $('nasa').checked && mapaNasaLayer(L, { produto: $('nasa-produto').value, dia: $('nasa-dia').value, opacidade: 75 }), diz = t => { $('nasa-aviso').textContent = t }
    diz(c ? 'Buscando a imagem…' : '')
    if (c) c.on('nasa', e => { if (VCM.nasa === c) diz(e.satelite ? `Satélite ${e.satelite}.` : 'A NASA não tem imagem deste dia ou não respondeu.') })
    trocar('nasa', c)
  }
  const planet = () => trocar('planet', $('planet').checked && $('planet-mes').value && mapaPlanetLayer(L, $('planet-mes').value, 85))
  sec.addEventListener('change', ev => { if (/^vcm-nasa/.test(ev.target.id)) nasa(); else if (/^vcm-planet/.test(ev.target.id)) planet() })
  sec.querySelector('.vcm-mais').addEventListener('toggle', async () => {   // só pergunta ao servidor quais meses existem quando a pessoa abre
    const info = await mapaPlanetMosaicos(), tem = info.disponivel && info.mosaicos.length
    $('planet').disabled = $('planet-mes').disabled = !tem
    $('planet-mes').innerHTML = tem ? info.mosaicos.map(x => `<option value="${esc(x.name)}">${esc(x.label)}</option>`).join('') : '<option value="">Fora do ar</option>'
  }, { once: true })
  sec.addEventListener('click', ev => {
    const b = ev.target.closest('[data-vcm]')
    if (b) ({ cheia: () => vcmCheia(!VCM.cheia), editar: vcmEditar, desfazer: vcmDesfazer })[b.dataset.vcm]()
  })
  vcmFocos(r.id, sec, m)
}

// Desenha o contorno gravado: o corrigido por quem validou ou, na falta, o do app
function vcmContorno() {
  const g = VCM.geo && (VCM.geo.perimetro_validado || VCM.geo.perimetro)
  VCM.desenho.clearLayers()
  VCM.contorno = null
  if (!g) return
  L.geoJSON(g).eachLayer(l => { if (!VCM.contorno) VCM.contorno = L.polygon(l.getLatLngs(), VCM_VERDE).addTo(VCM.desenho) })
  VCM.mapa.fitBounds(VCM.desenho.getBounds().pad(.4))
}
async function vcmFocos(id, sec, m) {
  const { data, error } = await db.rpc('focos_proximos_registro', { p_registro_id: id, p_raio_m: 1000, p_dias: 10 }), onde = sec.querySelector('#vcm-focos')
  if (VCM.mapa !== m) return   // a pessoa já abriu outro
  const n = (data && data.total) || 0
  onde.className = 'vcm-focos' + (error || n ? ' imt-erro' : '')
  onde.textContent = error ? 'Os focos de calor não carregaram.' : data && data.sem_geom ? 'Sem posição para procurar focos de calor.' : n ? `${imtQtd(n, 'foco de calor', 'focos de calor')} a até 1 km, 10 dias antes ou depois` : 'Nenhum foco de calor a até 1 km, 10 dias antes ou depois'
  VCM.focos = L.layerGroup(((data && data.focos) || []).map(f => L.circleMarker([f.lat, f.lon], { radius: 5, color: '#991b1b', weight: 1, fillColor: '#ef4444', fillOpacity: .85 })
    .bindTooltip(esc(`${f.fonte} · ${String(f.data || '').slice(0, 10)} · a ${f.dist_m} m${f.frp ? ` · FRP ${f.frp}` : ''}`)))).addTo(m)
}

// ── Corrigir o contorno ─────────────────────────────────────────────
const vcmHa = camada => { try { return turf.area(camada.toGeoJSON()) / 1e4 } catch (_) { return null } }
function vcmMudou() {
  const ha = VCM.contorno && vcmHa(VCM.contorno), onde = document.getElementById('vcm-area')
  if (onde && ha != null) onde.innerHTML = `<b>Contorno corrigido: ${formatNum(ha, 2)} ha.</b> Ele é gravado junto com a sua decisão.`
}
function vcmEditar() {
  const b = document.querySelector('[data-vcm="desfazer"]')
  if (!VCM.mapa) return
  if (VCE.lapis) { toast('Termine ou cancele a área evitada antes.', 'warning'); return }
  if (typeof L.Draw === 'undefined') { toast('A ferramenta de desenho não carregou. Atualize a página.', 'warning'); return }
  b.hidden = false
  if (VCM.contorno) {
    VCM.contorno.editing.enable()
    VCM.contorno.on('edit', () => { VCM.editado = true; vcmMudou() })
    toast('Arraste os pontos do contorno.', 'info')
    return
  }
  const m = VCM.mapa, d = VCM.lapis = new L.Draw.Polygon(m, { shapeOptions: VCM_VERDE })
  d.enable()
  m.once(L.Draw.Event.CREATED, ev => {
    VCM.lapis = null
    VCM.contorno = ev.layer.addTo(VCM.desenho)
    VCM.contorno.on('edit', vcmMudou)
    VCM.contorno.editing.enable()
    VCM.editado = true
    vcmMudou()
  })
  toast('Marque os pontos no mapa e feche no primeiro.', 'info')
}
function vcmDesfazer() {
  if (VCM.lapis) { VCM.lapis.disable(); VCM.lapis = null; VCM.mapa.off(L.Draw.Event.CREATED) }
  if (VCM.contorno && VCM.contorno.editing) VCM.contorno.editing.disable()
  VCM.editado = false
  vcmContorno()
  document.querySelector('[data-vcm="desfazer"]').hidden = true
  document.getElementById('vcm-area').textContent = vcmAreaTexto(VCM.geo)
}
const vcmGeom = () => VCM.editado && VCM.contorno ? VCM.contorno.toGeoJSON().geometry : null

// ── Tela cheia ──────────────────────────────────────────────────────
// A seção vai para o <body>: dentro da ficha, a animação de um elemento de cima prende o "fixed" ao tamanho dela.
function vcmCheia(sim) {
  const sec = document.getElementById('vcm'), b = sec.querySelector('[data-vcm="cheia"]')
  if (sim) {
    VCM.cheia = document.createComment('mapa em tela cheia')
    sec.replaceWith(VCM.cheia)
    document.body.appendChild(sec)
    sec.dataset.pilha = 'propria'
  } else { VCM.cheia.replaceWith(sec); VCM.cheia = null }
  sec.classList.toggle('mesa-ov', sim)
  sec.classList.toggle('cheia', sim)
  b.innerHTML = sim ? `${bico('minimize')} Voltar à ficha` : `${bico('maximize')} Tela cheia`
  b.focus({ preventScroll: true })
}
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && VCM.cheia) { ev.stopImmediatePropagation(); vcmCheia(false) } }, true)
