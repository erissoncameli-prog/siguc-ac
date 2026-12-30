// Imagem do dia da NASA no Mapa das UCs (js/mapa-camadas.js). A Linha do Tempo é conferida em tests/mapa-tempo.test.js.
// Página real, banco e servidores de imagem falsos.
//
// O QUE ESTE TESTE TRAVA:
//  - o endereço leva o nível da grade (sem ele a NASA devolve erro 400 e nada aparecia);
//  - satélite aposentado ou sem imagem no dia passa a vez ao seguinte, e um quadro perdido não troca de satélite;
//  - sem imagem nenhuma, a tela diz; o painel reaberto mostra o que está no mapa.
const { test, expect } = require('@playwright/test')
const { abrirAlertas, dia } = require('./fixtures/mapa-alertas.js')
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

// `responde(url)` diz se aquele quadro existe; guarda o que foi pedido
async function abrir(page, responde = () => true, o = {}) {
  const pedidos = []
  await abrirAlertas(page, { ligar: false, ...o })
  await page.route('**/gibs.earthdata.nasa.gov/**', r => { const u = r.request().url(); pedidos.push(u); return responde(u, pedidos.length) ? r.fulfill({ body: PNG, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }) : r.fulfill({ status: 404, body: '' }) })
  await page.route('**/terrabrasilis.dpi.inpe.br/**', r => { pedidos.push(r.request().url()); return r.fulfill({ body: PNG, contentType: 'image/png' }) })
  return pedidos
}
const ligar = async page => { await page.evaluate(() => wgAbrirTema('veg')); await page.locator('#veg-gibs-chk').check() }
const irPara = async (page, d) => { await page.locator('#nasa-dia').fill(d); await page.locator('#nasa-dia').dispatchEvent('change') }
const situacao = page => page.locator('#nasa-status')

test('foto do dia: endereço com o nível da grade, dia de ontem, e o satélite escrito no painel, na legenda e na barra', async ({ page }) => {
  const pedidos = await abrir(page)
  await ligar(page)
  await expect(situacao(page)).toHaveText('Satélite NOAA-20.')
  expect(pedidos[0]).toMatch(new RegExp(`/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${dia(1)}/GoogleMapsCompatible_Level9/\\d+/\\d+/\\d+\\.jpg$`))
  const br = dia(1).split('-').reverse().join('/')
  await expect(page.locator('#mapa-legenda')).toContainText(`Foto do dia, ${br} (NOAA-20)`)
  await expect(page.locator('#wg-status')).toContainText(`NASA NOAA-20 · ${br}`)
  // perto do chão a imagem continua, ampliada (antes ela sumia ao aproximar)
  await page.evaluate(() => { mapaL.setView([-9.97, -67.8], 13, { animate: false }) })
  await expect.poll(() => page.evaluate(() => VEG_LAYERS.gibs.layer.getContainer().querySelectorAll('img').length)).toBeGreaterThan(0)
  expect(pedidos.every(u => Number(u.match(/Level9\/(\d+)\//)[1]) <= 9)).toBe(true)
})

test('satélite sem imagem no dia passa a vez ao seguinte; nenhum tem: a tela diz', async ({ page }) => {
  await abrir(page, u => /VIIRS_SNPP/.test(u) && /2022-01-13/.test(u))
  await ligar(page)
  await expect(situacao(page)).toContainText('A NASA não tem imagem deste dia ou não respondeu')
  await irPara(page, '2022-01-13')
  await expect(situacao(page)).toHaveText('Satélite Suomi NPP.')      // NOAA-20 falhou; o NOAA-21 ainda não voava
  await expect(page.locator('#mapa-legenda')).toContainText('Foto do dia, 13/01/2022 (Suomi NPP)')
})

test('um quadro perdido no meio não troca de satélite', async ({ page }) => {
  const pedidos = await abrir(page, (u, n) => n % 3 !== 0)
  await ligar(page)
  await expect(situacao(page)).toHaveText('Satélite NOAA-20.')
  await page.evaluate(() => { mapaL.setView([-9.97, -67.8], 9, { animate: false }) })
  await expect.poll(() => pedidos.length).toBeGreaterThan(12)
  expect(pedidos.filter(u => !/VIIRS_NOAA20/.test(u))).toEqual([])
})

test('focos vêm do servidor de desenho, no retângulo do quadro; temperatura tem escala em graus', async ({ page }) => {
  const pedidos = await abrir(page)
  await ligar(page)
  await page.locator('#nasa-produto').selectOption('focos')
  await expect.poll(() => pedidos.some(u => /LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All/.test(u))).toBe(true)
  // o retângulo pedido é o do quadro: confere contra a conta do próprio Leaflet
  const r = await page.evaluate(() => {
    const l = VEG_LAYERS.gibs.layer, c = L.point(20, 33); c.z = 6; const antes = l._tileZoom; l._tileZoom = 6
    const u = new URL(l.getTileUrl(c)); l._tileZoom = antes
    const p = q => L.CRS.EPSG3857.project(L.CRS.EPSG3857.pointToLatLng(q, 6)), a = p(L.point(20 * 256, 34 * 256)), b = p(L.point(21 * 256, 33 * 256))
    return { pedido: u.searchParams.get('BBOX').split(',').map(Number), certo: [a.x, a.y, b.x, b.y] }
  })
  r.pedido.forEach((v, i) => expect(Math.abs(v - r.certo[i])).toBeLessThan(1))
  await page.locator('#nasa-produto').selectOption('temperatura')
  await expect.poll(() => pedidos.some(u => /VIIRS_NOAA20_Land_Surface_Temp_Day\/default\/[\d-]+\/GoogleMapsCompatible_Level7\//.test(u))).toBe(true)
  await expect(page.locator('#mapa-legenda')).toContainText('15 °C')
  await expect(page.locator('#mapa-legenda')).toContainText('55 °C')
})

test('dia anterior e seguinte, limites, e o painel reaberto mostra o que está no mapa', async ({ page }) => {
  await abrir(page)
  await ligar(page)
  const ultimo = await page.evaluate(() => mapaNasaUltimoDia())
  if (await page.locator('#nasa-seg').isEnabled()) await page.locator('#nasa-seg').click()
  await expect(page.locator('#nasa-dia')).toHaveValue(ultimo)
  await expect(page.locator('#nasa-seg')).toBeDisabled()                // o dia seguinte ainda não tem imagem
  await page.locator('#nasa-ant').click(); await page.locator('#nasa-ant').click()
  const antes = await page.locator('#nasa-dia').inputValue()
  expect((Date.parse(ultimo) - Date.parse(antes)) / 864e5).toBe(2)
  await page.locator('#nasa-produto').selectOption('temperatura')
  await page.locator('#veg-gibs-opacity').fill('45')
  await page.evaluate(() => { wgAbrirTema('alertas'); wgAbrirTema('veg') })
  await expect(page.locator('#veg-gibs-chk')).toBeChecked()
  await expect(page.locator('#nasa-dia')).toHaveValue(antes)
  await expect(page.locator('#nasa-produto')).toHaveValue('temperatura')
  await expect(page.locator('#veg-gibs-opacity')).toHaveValue('45')
  await expect(situacao(page)).toHaveText('Satélite NOAA-20.')
  await page.locator('#nasa-ant').click()                               // trocar o dia não mexe na opacidade
  expect(await page.evaluate(() => VEG_LAYERS.gibs.layer.options.opacity)).toBe(0.45)
  await irPara(page, '1999-05-01'); await expect(page.locator('#nasa-dia')).toHaveValue('2000-02-24')
  await page.locator('#nasa-produto').selectOption('cor')
  await expect(page.locator('#nasa-nota')).toContainText('faixas pretas')
})

test('folha impressa: a imagem da NASA entra, com a data na legenda', async ({ page }) => {
  await abrir(page)
  await ligar(page)
  await expect(situacao(page)).toHaveText('Satélite NOAA-20.')
  const f = await page.evaluate(async () => { const r = folLerMapa([-68.5, -10.5, -67.5, -9.5], { mapa: mapaL }); const l = r.imagens.find(i => i.def.id === 'veg:gibs').camada
    return { leg: folLegendaDoDesenho({ grupos: [] }, [MapaCatalogo.obter('veg:gibs')]).map(i => i.label), url: folFonteLeaflet(l)(158, 268, 9) } })
  expect(f.leg[0]).toMatch(/^Foto do dia, \d{2}\/\d{2}\/\d{4} \(NOAA-20\)$/)
  expect(f.url).toMatch(/GoogleMapsCompatible_Level9\/9\/268\/158\.jpg$/)
})
