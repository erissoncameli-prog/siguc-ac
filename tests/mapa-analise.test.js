// ── Mapa das UCs · Analisar área (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/mapa-analise.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html), Leaflet e Geoman locais, banco falso para mapa_analisar_area e os
// proxies do PRODES e do SICAR respondidos pelo teste. Os arquivos de UC, TI, assentamentos,
// municípios e ZEE são os do próprio site. Trava: desenhar a área com o Geoman e analisar (o
// cruzamento com a UC sai do arquivo, o PRODES soma o polígono de dentro da área, o banco é
// chamado com a geometria); nada além da análise vai ao banco (nada é gravado); "Analisar esta
// área" pelo "Neste ponto"; arquivo GeoJSON e faixa em volta; CAR só quando marcado e só até
// 300 mil ha; relatório na folha cartográfica com a legenda do que foi desenhado.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

const quadrado = (lng, lat, r) => ({ type: 'Polygon', coordinates: [[[lng - r, lat - r], [lng + r, lat - r], [lng + r, lat + r], [lng - r, lat + r], [lng - r, lat - r]]] })

async function abrir(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  // siguc-ac.vercel.app: em localhost a página busca lá a configuração verdadeira e trocava o banco falso no meio do teste
  for (const h of ['siguc-ac.vercel.app', 'cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'server.arcgisonline.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof wanMontar === 'function');
  await page.evaluate(() => _dbReady);   // a conexão da página chega depois e tomaria o lugar do banco falso
  await page.evaluate(() => {
    appState.perfil = 'tecnico'; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    const B = window._B = { chamadas: [] }
    const rpc = async (fn, a) => {
      B.chamadas.push({ fn, a: JSON.parse(JSON.stringify(a || {})) })
      if (fn === 'mapa_analisar_area') {
        const g = a.p_geojson, c = turf.centroid({ type: 'Feature', properties: {}, geometry: g }).geometry.coordinates
        return { data: {
          alertas: [{ id: 'a1', tipo: 'desmatamento', fonte: 'deter', area_ha: 12, area_na_analise_ha: 8.5, data_referencia: '2026-12-10', lat: c[1], lng: c[0],
            poligono: { type: 'Polygon', coordinates: [[[c[0] - 0.002, c[1] - 0.002], [c[0] + 0.002, c[1] - 0.002], [c[0] + 0.002, c[1] + 0.002], [c[0] - 0.002, c[1] - 0.002]]] } }],
          focos: [{ lat: c[1] + 0.001, lon: c[0] + 0.001, data_hora: '2026-12-19T15:00:00Z', fonte: 'FIRMS' }],
          focos_ano: [{ ano: 2024, focos: 7 }, { ano: 2025, focos: 3 }],
          embargos: [{ fonte: 'ibama', num_termo: '123', situacao: 'vigente', data_embargo: '2020-05-01', area_ha: 4 }],
          asv: [], ocorrencias: null, area_ha: 1, em: new Date().toISOString() }, error: null }
      }
      return { data: null, error: null }
    }
    db = { rpc, from: () => { const q = new Proxy({}, { get: (t, k) => k === 'then' ? r => r({ data: [], error: null }) : () => q }); return q } }
    iniciarMapa();
  });
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
}

// Centro de uma UC do arquivo (o PRODES e o CAR falsos são montados em volta dele)
const centroUC = page => page.evaluate(() => { const f = _ucLayer.getLayers()[0].feature; const c = turf.pointOnFeature(f).geometry.coordinates; return { lng: c[0], lat: c[1], nome: f.properties.nome_full || f.properties.nome } })

async function rotasProxies(page, c) {
  const prodes = []
  await page.route('**/api/prodes-proxy', r => { prodes.push(1); r.fulfill({ json: {
    anual: { features: [{ type: 'Feature', id: 'p1', properties: { year: 2021 }, geometry: quadrado(c.lng, c.lat, 0.003) }] },
    historico: { features: [] } } }) })
  const car = []
  await page.route('**/api/car-proxy**', r => { car.push(r.request().url()); r.fulfill({ json: { type: 'FeatureCollection', numberMatched: 1, features: [
    { type: 'Feature', properties: { cod_imovel: 'AC-1200000-ABC', ind_status: 'AT', ind_tipo: 'IRU', area: 40 }, geometry: quadrado(c.lng + 0.004, c.lat, 0.003) }] } }) })
  return { prodes, car }
}

const chamadas = page => page.evaluate(() => _B.chamadas.map(c => c.fn))

test('desenhar a área e analisar: UC do arquivo, PRODES na área, banco com a geometria e nada gravado', async ({ page }) => {
  await abrir(page);
  const c = await centroUC(page)
  const px = await rotasProxies(page, c)
  await page.evaluate(([la, ln]) => mapaL.setView([la, ln], 14, { animate: false }), [c.lat, c.lng]);
  await page.click('.wg-trilho [data-wg="analise"]');
  await expect(page.locator('.wg-vista[data-vista="analise"]')).toBeVisible();
  await expect(page.locator('[data-wan="analisar"]')).toBeDisabled();
  await page.click('[data-wan="desenhar"]');
  await expect(page.locator('#pj-barra-desenho')).toBeVisible();
  const box = await page.evaluate(() => { const r = mapaL.getContainer().getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  const pts = [[-90, -70], [90, -70], [90, 70], [-90, 70]].map(([dx, dy]) => ({ x: box.x + dx, y: box.y + dy }));
  for (const p of pts) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(80); }
  await page.mouse.click(pts[0].x, pts[0].y);
  await expect(page.locator('#pj-barra-desenho')).toHaveCount(0);
  // a área volta para a gaveta e o clique do desenho não abriu o "Neste ponto"
  await expect(page.locator('#wan-area')).toContainText('Área desenhada');
  await expect(page.locator('#wg-detalhes')).toBeHidden();
  await page.click('[data-wan="analisar"]');
  await expect(page.locator('#wan-res .wan-resumo')).toBeVisible({ timeout: 30000 });
  const res = page.locator('#wan-res');
  await expect(res.locator('.wan-sec').filter({ hasText: 'Unidades de Conservação' })).toContainText(c.nome);
  await expect(res).toContainText('1 alerta(s) nos últimos 90 dias');
  await expect(res).toContainText('2024: 7');
  await expect(res).toContainText('1 embargo(s) vigente(s)');
  // PRODES: o quadrado de ~0,6 km × 0,6 km inteiro dentro da área
  const prodesHa = await page.evaluate(() => _wan.res.prodes.anualHa)
  expect(prodesHa).toBeGreaterThan(30)
  expect(px.prodes.length).toBeGreaterThan(0)
  // CAR não foi pedido
  expect(px.car).toHaveLength(0)
  expect(await page.evaluate(() => _wan.res.car)).toBeNull()
  // o banco só foi consultado pela análise, com a geometria da área
  const fns = await chamadas(page)
  expect(fns.filter(f => f === 'mapa_analisar_area')).toHaveLength(1)
  expect(fns.filter(f => /salvar|gravar|criar|anotar/.test(f))).toHaveLength(0)
  const g = await page.evaluate(() => _B.chamadas.find(c => c.fn === 'mapa_analisar_area').a.p_geojson)
  expect(g.type).toBe('Polygon')
  if (process.env.FOTO) await page.screenshot({ path: path.join(process.env.FOTO, 'analise.png') })
  // resultado desenhado no mapa
  expect(await page.evaluate(() => !!_wan.resCamada && _wan.resCamada.getLayers().length >= 3)).toBe(true)
  await page.uncheck('#wan-mostrar')
  expect(await page.evaluate(() => _wan.resCamada)).toBeNull()
});

test('"Analisar esta área" pelo "Neste ponto" usa a UC clicada', async ({ page }) => {
  await abrir(page);
  const c = await centroUC(page)
  await page.evaluate(([la, ln]) => { wgFechar(); mapaL.setView([la, ln], 11, { animate: false }) }, [c.lat, c.lng]);
  await page.waitForTimeout(250);
  const p = await page.evaluate(([la, ln]) => { const r = mapaL.getContainer().getBoundingClientRect(), q = mapaL.latLngToContainerPoint([la, ln]); return { x: r.left + q.x, y: r.top + q.y } }, [c.lat, c.lng]);
  await page.mouse.click(p.x, p.y);
  const item = page.locator('#wd-corpo .wd-item').filter({ has: page.locator('.wd-camada', { hasText: 'Unidades de Conserva' }) });
  if (!(await item.evaluate(d => d.open))) await item.locator('summary').click();
  await item.locator('[data-wd="analisar"]').click();
  await expect(page.locator('.wg-vista[data-vista="analise"]')).toBeVisible();
  await expect(page.locator('#wan-area')).toBeVisible();
  await expect(page.locator('[data-wan="analisar"]')).toBeEnabled();
  expect(await page.evaluate(() => _wan.origem)).toBe('mapa')
});

test('arquivo GeoJSON, faixa em volta e CAR só quando marcado (e só até 300 mil ha)', async ({ page }) => {
  await abrir(page);
  const c = await centroUC(page)
  const px = await rotasProxies(page, c)
  await page.click('.wg-trilho [data-wg="analise"]');
  const gj = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: quadrado(c.lng, c.lat, 0.02) }] })
  await page.setInputFiles('#wan-arquivo', { name: 'minha-area.geojson', mimeType: 'application/json', buffer: Buffer.from(gj) })
  await expect(page.locator('#wan-area')).toContainText('minha-area')
  const semFaixa = await page.evaluate(() => turf.area(_wanAreaFinal()))
  await page.selectOption('#wan-faixa', '1')
  await expect(page.locator('#wan-area')).toContainText('com a faixa de 1 km')
  expect(await page.evaluate(() => turf.area(_wanAreaFinal()))).toBeGreaterThan(semFaixa * 1.1)
  await page.check('#wan-car')
  await page.click('[data-wan="analisar"]')
  await expect(page.locator('#wan-res .wan-resumo')).toBeVisible({ timeout: 30000 })
  await expect(page.locator('#wan-res')).toContainText('1 imóvel(is) do CAR tocam a área')
  expect(px.car.length).toBeGreaterThan(0)
  // área grande: o CAR não é buscado e a tela diz por quê
  px.car.length = 0
  await page.evaluate(([ln, la]) => wanUsarArea({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[ln - 1, la - 1], [ln + 1, la - 1], [ln + 1, la + 1], [ln - 1, la + 1], [ln - 1, la - 1]]] } }, 'Grande', 'arquivo'), [c.lng, c.lat])
  await page.selectOption('#wan-faixa', '0')
  await page.click('[data-wan="analisar"]')
  await expect(page.locator('#wan-res .wan-resumo')).toBeVisible({ timeout: 30000 })
  await expect(page.locator('#wan-res')).toContainText('área grande demais para buscar no SICAR')
  await expect(page.locator('#wan-res')).toContainText('Painel de Fogo e Desmatamento')
  expect(px.car).toHaveLength(0)
});

test('relatório na folha cartográfica: legenda do que foi desenhado e PDF', async ({ page }) => {
  await abrir(page);
  const c = await centroUC(page)
  await rotasProxies(page, c)
  await page.evaluate(([ln, la]) => wanUsarArea({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[ln - 0.01, la - 0.01], [ln + 0.01, la - 0.01], [ln + 0.01, la + 0.01], [ln - 0.01, la + 0.01], [ln - 0.01, la - 0.01]]] } }, 'Área de teste', 'desenho'), [c.lng, c.lat])
  await page.click('[data-wan="analisar"]')
  await expect(page.locator('#wan-res [data-wan="relatorio"]')).toBeVisible({ timeout: 30000 })
  await page.click('#wan-res [data-wan="relatorio"]')
  await expect(page.locator('#fol-ov .fol-papel svg.fol-svg')).toHaveCount(1, { timeout: 30000 })
  const txt = await page.evaluate(() => [...document.querySelectorAll('#fol-ov .fol-svg text')].map(t => t.textContent).join(' '))
  expect(txt).toContain('Área analisada')
  expect(txt).toContain('Desmatamento PRODES de 2008 em diante')
  expect(txt).toContain('Focos de calor dos últimos 7 dias')
  expect(txt).toContain('Análise de área: Área de teste')
  await expect(page.locator('#fol-ov [data-fol="pdf"]')).toBeEnabled({ timeout: 30000 })
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#fol-ov [data-fol="pdf"]')])
  const buf = fs.readFileSync(await dl.path())
  expect(buf.slice(0, 4).toString()).toBe('%PDF')
  expect((buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThanOrEqual(2)
});
