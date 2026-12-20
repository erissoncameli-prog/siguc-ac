// ── Mapa das UCs · relevo em 3D (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/mapa-3d.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html) com a MapLibre guardada em js/vendor (a internet fica bloqueada no
// teste: prova que nada vem do CDN). O relevo (Terrain Tiles) responde com um ladrilho de altitude
// constante de 200 m e a imagem da Esri com um ladrilho liso. Trava: o botão "3D" abre a visão por
// cima do mapa com o terreno, as camadas ligadas vão junto (UCs), a altitude lida no terreno é a
// real (terreno ÷ exagero), o exagero muda o terreno e Esc volta ao 2D no lugar do 3D.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

// PNG 256×256 de uma cor só (RGB), montado à mão
function png(r, g, b) {
  const crc = buf => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } let x = 0xffffffff; for (const v of buf) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0 }
  const chunk = (tipo, dados) => { const l = Buffer.alloc(4); l.writeUInt32BE(dados.length); const td = Buffer.concat([Buffer.from(tipo), dados]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(256, 0); ihdr.writeUInt32BE(256, 4); ihdr[8] = 8; ihdr[9] = 2
  const linha = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 256 }, () => [r, g, b]).flat())])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(256).fill(linha)))), chunk('IEND', Buffer.alloc(0))])
}
// terrarium: altitude = R·256 + G + B/256 − 32768 → 200 m = 32968 = (128, 200, 0)
const DEM_200 = png(128, 200, 0), SAT = png(40, 90, 50)

async function abrir(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  const pedidos = { dem: 0, sat: 0, cdn: 0 }
  for (const h of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => { if (/maplibre/.test(r.request().url())) pedidos.cdn++; r.abort() });
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.route('**/s3.amazonaws.com/elevation-tiles-prod/**', r => { pedidos.dem++; r.fulfill({ body: DEM_200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }) });
  await page.route('**/server.arcgisonline.com/**', r => { pedidos.sat++; r.fulfill({ body: SAT, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }) });
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof w3dAbrir === 'function');
  await page.evaluate(() => {
    appState.perfil = 'tecnico'; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    iniciarMapa();
  });
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
  return pedidos
}

test('3D: abre por cima do mapa com MapLibre local, terreno, camadas ligadas e altitude real; Esc volta', async ({ page }) => {
  const pedidos = await abrir(page);
  const webgl = await page.evaluate(() => w3dSuportaWebGL())
  test.skip(!webgl, 'navegador de teste sem WebGL')
  await page.evaluate(() => mapaL.setView([-9.2, -72.6], 11, { animate: false }))
  await page.click('#btn-3d')
  await expect(page.locator('#w3d')).toBeVisible()
  await page.waitForFunction(() => _w3d.mapa && _w3d.mapa.loaded && _w3d.mapa.loaded() && _w3d.mapa.getLayer('cam0-l'), null, { timeout: 30000 })
  expect(pedidos.cdn, 'nada vem do CDN').toBe(0)
  expect(await page.evaluate(() => !!window.maplibregl)).toBe(true)
  // a moldura do 2D some atrás do 3D
  await expect(page.locator('.wg-trilho')).toBeHidden()
  // UCs ligadas vão junto, com a cor da legenda
  const cam = await page.evaluate(() => w3dCamadas().map(c => c.id))
  expect(cam).toContain('uc')
  // altitude: espera o terreno chegar e lê no centro (200 m com exagero 2 → terreno 400)
  await page.waitForFunction(() => { const v = _w3d.mapa.queryTerrainElevation(_w3d.mapa.getCenter()); return v != null && v > 300 }, null, { timeout: 30000 })
  const alt = await page.evaluate(() => _w3d.mapa.queryTerrainElevation(_w3d.mapa.getCenter()) / _w3d.exagero)
  expect(Math.round(alt)).toBe(200)
  expect(pedidos.dem).toBeGreaterThan(0)
  if (process.env.FOTO) await page.screenshot({ path: path.join(process.env.FOTO, '3d.png') })
  // exagero muda o terreno
  await page.locator('#w3d-exagero').fill('4')
  await expect(page.locator('#w3d-exagero-v')).toHaveText('4×')
  expect(await page.evaluate(() => _w3d.mapa.getTerrain().exaggeration)).toBe(4)
  // desliga as camadas
  await page.uncheck('#w3d-camadas')
  expect(await page.evaluate(() => _w3d.mapa.getLayoutProperty('cam0-l', 'visibility'))).toBe('none')
  // Esc volta ao 2D, no centro do 3D
  await page.evaluate(() => _w3d.mapa.jumpTo({ center: [-72.5, -9.1] }))
  await page.keyboard.press('Escape')
  await expect(page.locator('#w3d')).toBeHidden()
  await expect(page.locator('.wg-trilho')).toBeVisible()
  const c = await page.evaluate(() => mapaL.getCenter())
  expect(c.lat).toBeCloseTo(-9.1, 2); expect(c.lng).toBeCloseTo(-72.5, 2)
  expect(await page.evaluate(() => _w3d.mapa)).toBeNull()
});

test('3D: sem WebGL avisa e não abre', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = () => null; window._avisos = []; window.toast = (m) => _avisos.push(m) })
  await page.click('#btn-3d')
  await expect(page.locator('#w3d')).toHaveCount(0)
  expect(await page.evaluate(() => _avisos.join(' '))).toContain('WebGL')
});
