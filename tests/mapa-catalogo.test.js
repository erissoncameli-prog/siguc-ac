// ── Mapa das UCs · catálogo único de camadas (WebGIS, etapa 0) ──
// Executar: npx playwright test tests/mapa-catalogo.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html), sem login: o supabase-js é trocado por um stub
// e o layout + mapa são montados como o init faz (mesmo arranjo de
// tests/mapa-areas-aparencia.test.js).
//
// Trava: (1) todo tema do mapa está no catálogo, uma vez só, num grupo válido;
// (2) a legenda da tela É a do catálogo — ligar/desligar pelo catálogo muda a
// legenda, na ordem de registro; (3) ocorrência sem localização NÃO é desenhada
// (antes ia para um ponto sorteado perto do centro do Acre) e não entra na legenda.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
test.use({ viewport: { width: 1366, height: 768 } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');
const RAIZ = path.join(__dirname, '..');

async function abrir(page) {
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro');
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await page.route('**/*.tile.openstreetmap.org/**', r => r.abort());
  await page.route('**/mt*.google.com/**', r => r.abort());
  await page.route('**/unpkg.com/**', r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof MapaCatalogo !== 'undefined');
  await page.evaluate(() => {
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' };
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    iniciarMapa();
  });
  await page.waitForFunction(() => _ucLayer && _ucGeojson);
}

const legendaTela = page => page.evaluate(() => { lgmAtualizar(); return MapaCatalogo.legenda().map(i => i.label) });

test('todo tema do mapa está no catálogo, uma vez, num grupo válido', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => {
    const ids = MapaCatalogo.lista().map(d => d.id)
    const grupos = MapaCatalogo.lista().map(d => d.grupo)
    return { ids, grupos, validos: Object.keys(MapaCatalogo.GRUPOS) }
  });
  expect(new Set(r.ids).size).toBe(r.ids.length);
  r.grupos.forEach(g => expect(r.validos).toContain(g));
  for (const id of ['uc', 'ti', 'pa', 'municipios', 'acre', 'ocorrencias', 'zonas', 'alertas', 'focos', 'brigadas',
    'area-evitada', 'projetos', 'car', 'hidro', 'veg:mapbiomas', 'veg:prodes', 'veg:prodes_hist', 'veg:hidrografia',
    'veg:gibs', 'veg:planet', 'veg:sentinel', 'mf:geologia', 'zee:fase2_gestao', 'zee:fase3_gestao']) {
    expect(r.ids, id).toContain(id);
  }
  // a ordem de registro é a da legenda: território antes de monitoramento, imagens antes do ZEE
  expect(r.ids.indexOf('uc')).toBeLessThan(r.ids.indexOf('alertas'));
  expect(r.ids.indexOf('veg:prodes')).toBeLessThan(r.ids.indexOf('zee:fase2_gestao'));
});

test('a legenda da tela é a do catálogo e acompanha ligar/desligar', async ({ page }) => {
  await abrir(page);
  await page.waitForFunction(() => document.querySelectorAll('#mapa-legenda .lgm-li').length > 0);
  let leg = await legendaTela(page);
  // a tela mostra uma linha por item do catálogo
  expect(await page.locator('#mapa-legenda .lgm-li').count()).toBe(leg.length);
  expect(leg.some(l => l.startsWith('UC —'))).toBe(true);
  expect(leg).toContain('Limite Estadual — Acre');

  await page.evaluate(() => MapaCatalogo.ligar('pa', true));
  await page.waitForFunction(() => _paLayer && _paLayer.getLayers().length === 110);
  await page.evaluate(() => _atualizarLegendaMapa());
  leg = await legendaTela(page);
  const iPa = leg.findIndex(l => /Assentamento/i.test(l));
  expect(iPa, 'PA na legenda').toBeGreaterThan(-1);
  expect(leg.findIndex(l => l.startsWith('UC —'))).toBeLessThan(iPa); // ordem do catálogo

  await page.evaluate(() => MapaCatalogo.ligar('uc', false));
  await page.evaluate(() => _atualizarLegendaMapa());
  leg = await legendaTela(page);
  expect(leg.some(l => l.startsWith('UC —'))).toBe(false);
  expect(await page.evaluate(() => MapaCatalogo.ligada('uc'))).toBe(false);
});

test('ocorrência sem localização não é desenhada nem entra na legenda', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => {
    _todasOcorrencias = [
      { id: 'a', titulo: 'Com ponto', tipo: 'incendio', severidade: 'alta', localizacao: { type: 'Point', coordinates: [-68.5, -10.7] }, unidades_conservacao: { nome: 'X' } },
      { id: 'b', titulo: 'Sem ponto', tipo: 'incendio', severidade: 'critica', localizacao: null, unidades_conservacao: { nome: 'Y' } },
    ].map(o => ({ ...o, _latlng: geoLatLngDeGeom(o.localizacao) }))
    renderOcorrencias()
    const marcas = clusters.getLayers().map(m => [m.getLatLng().lat, m.getLatLng().lng])
    return { marcas, leg: MapaCatalogo.legenda().map(i => i.label) }
  });
  expect(r.marcas).toEqual([[-10.7, -68.5]]);
  expect(r.leg).toContain('Ocorrência — Alta');
  expect(r.leg).not.toContain('Ocorrência — Critica');
});

test('código: legenda sem lista à mão e ocorrência sem posição sorteada', () => {
  const html = fs.readFileSync(path.join(RAIZ, 'pages/mapa.html'), 'utf8');
  const leg = html.slice(html.indexOf('function _atualizarLegendaMapa'), html.indexOf('CART.legendaAtualizar(itens)'));
  expect(leg).toContain('MapaCatalogo.legenda()');
  expect(leg).not.toContain('itens.push');
  const oc = html.slice(html.indexOf('function renderOcorrencias'), html.indexOf('function renderOcorrencias') + 2000);
  expect(oc).not.toContain('Math.random');
});
