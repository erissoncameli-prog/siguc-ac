// Lugar no mapa dentro de um formulário de js/cadastro.js. Prefixo cad.
// Clicar no mapa ou arrastar o alfinete preenche latitude e longitude; digitar os números move o alfinete.
// Precisa de Leaflet, js/mapa-camadas.js (satélite) e js/mapa-recorte.js (limite do Acre).

// Os dois campos. ler(d) → [lat, lng] ou null. A faixa pega número trocado ou sem o sinal de menos.
const cadLugar = (ler, { sec = 'Lugar', obr = true } = {}) => [
  { sec, k: 'lat', r: 'Latitude', t: 'numero', casas: 6, obr, ver: false, ph: '-9,97', valor: d => (ler(d) || [])[0], confere: v => v != null && (v < -14 || v > -4) ? 'Confira a latitude: no Acre ela fica entre -12 e -7.' : '' },
  { sec, k: 'lng', r: 'Longitude', t: 'numero', casas: 6, obr, ver: false, ph: '-67,81', valor: d => (ler(d) || [])[1], confere: (v, x) => v != null && (v < -78 || v > -60) ? 'Confira a longitude: no Acre ela fica entre -74 e -66.' : (v == null) !== (x.lat == null) ? 'Informe a latitude e a longitude, ou nenhuma das duas.' : '' },
]
// lat e lng do formulário → coluna geom. Mudou só um dos dois: o outro é o que já estava.
function cadLugarGeom(x, antes) {
  const { lat, lng, ...r } = x
  if (lat === undefined && lng === undefined) return r
  const a = lat === undefined ? antes && antes[0] : lat, b = lng === undefined ? antes && antes[1] : lng
  return { ...r, geom: a == null || b == null ? null : `SRID=4326;POINT(${b} ${a})` }
}
const cadLugarTexto = ll => ll ? ll.map(n => n.toLocaleString('pt-BR', { minimumFractionDigits: 5, maximumFractionDigits: 5 })).join(' · ') : ''
const cadLugarLink = ll => ll ? `<a class="btn btn-sm btn-secondary" href="https://www.google.com/maps?q=${ll[0]},${ll[1]}" target="_blank" rel="noopener noreferrer">${bico('pin')} Abrir no Google Maps</a>` : ''

function cadMapaLugar(raiz, nome) {
  const pega = k => raiz.querySelector(`[data-cad="${k}"]`), iLat = pega('lat'), iLng = pega('lng'), caixa = document.createElement('div')
  caixa.className = 'cad-largo'
  caixa.innerHTML = `<div class="cad-mapa mesa-claro" role="application" aria-label="Mapa: clique para marcar ${esc(nome)}"></div><p class="imt-nota" data-cad-lugar role="status">Clique no mapa para marcar, ou arraste o alfinete.</p>`
  iLat.closest('[data-cad-caixa]').before(caixa)
  const el = caixa.firstElementChild, frase = caixa.querySelector('[data-cad-lugar]')
  if (typeof L === 'undefined') { el.remove(); frase.textContent = 'O mapa não carregou. Escreva a latitude e a longitude.'; return null }
  const m = L.map(el, { zoomAnimation: false, fadeAnimation: false, attributionControl: false }).setView([-9.2, -70.3], 6), sat = mapaBasemapSatelite(L).addTo(m), ruas = mapaBasemapRuas(L)
  sat.once('tileerror', () => { if (m._container && m.hasLayer(sat)) { m.removeLayer(sat); mapaBasemapSateliteEsri(L).addTo(m) } })   // a fonte principal falhou
  L.control.layers({ 'Satélite': sat, 'Ruas': ruas }).addTo(m)
  let alfinete = null
  const ler = () => { const a = parseFloat(iLat.value), b = parseFloat(iLng.value); return isFinite(a) && isFinite(b) ? [a, b] : null }
  const avisar = () => { const l = ler(); if (l) frase.innerHTML = geoNoAcre(...l) ? 'Lugar marcado. Aproxime para conferir se está na margem certa.' : '<span class="imt-alerta">Este lugar está fora do limite do Acre. Confira antes de salvar.</span>' }
  const marcar = l => {
    if (!alfinete) {
      alfinete = L.marker(l, { draggable: true, title: nome, icon: L.divIcon({ className: 'cad-alfinete', html: bico('pin'), iconSize: [32, 32], iconAnchor: [16, 30] }) }).addTo(m)
      alfinete.on('dragend', () => { const x = alfinete.getLatLng(); escrever([x.lat, x.lng]) })
    } else alfinete.setLatLng(l)
    avisar()
  }
  const escrever = l => {
    iLat.value = l[0].toFixed(6); iLng.value = l[1].toFixed(6)
    marcar(l)
    iLat.dispatchEvent(new Event('input', { bubbles: true }))   // o formulário passa a perguntar antes de fechar
  }
  m.on('click', e => escrever([e.latlng.lat, e.latlng.lng]))
  for (const i of [iLat, iLng]) i.addEventListener('change', () => { const l = ler(); if (l) { marcar(l); m.setView(l, Math.max(m.getZoom(), 12)) } })
  const olho = new ResizeObserver(() => { if (el.isConnected) m.invalidateSize(); else { olho.disconnect(); m.remove() } })
  olho.observe(el)
  const l = ler()
  if (l) { marcar(l); m.setView(l, 14) }
  geoAcreCarregar().then(avisar)
  return m
}
