// ── Mapa das UCs · autorizações de desmate (ASV) ──
// Executar: npx playwright test tests/mapa-asv.test.js --config scripts/visual/pw.config.js
// Página REAL com banco falso e dados inventados. Regras do banco: supabase/tests/mapa/50_asv.sql.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page, { falha = false, largura = 1366, altura = 768 } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro');
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  for (const h of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'server.arcgisonline.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof asvLigar === 'function');
  await page.evaluate(() => _dbReady);   // a conexão da página chega depois e tomaria o lugar do banco falso
  await page.evaluate(falha => {
    appState.perfil = 'gestor'; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    const a = (id, situacao, ucs, lat, lon, x = {}) => ({ id, numero: 'N' + id, situacao, ucs, lat, lon, area_ha: 2.5, finalidade: 'Linha de transmissão', data_emissao: '2024-01-02', data_validade: '2028-01-02', municipio: 'Bujari', orgao: 'IMAC', uc_perto: 'APA Teste', uc_perto_km: 3.4, ...x })
    window._pedidos = 0
    const asv = [a(1, 'vigente', ['ARIE <b>Teste</b>'], -9.5, -68.4), a(2, 'vencida', ['APA Teste'], -9.6, -68.5), a(3, 'vigente', [], -9.7, -68.6), a(4, 'vencida', [], -9.7, -68.6), a(5, 'suspensa', [], -9.9, -68.2)]
    const vazio = new Proxy(function () {}, { get: (t, k) => k === 'then' ? ok => ok({ data: [], error: null }) : vazio, apply: () => vazio })
    db = { from: () => vazio, auth: new Proxy({}, { get: () => () => new Promise(() => {}) }),
      rpc: async fn => { if (fn !== 'mapa_asv') return { data: [], error: null }; window._pedidos++; return window._falha ? { data: null, error: { message: 'x' } } : { data: { asv, carga: '2026-12-25T18:00:00Z', sem_ponto: 0 }, error: null } } }
    window._falha = falha
    iniciarMapa();
  }, falha);
  await page.waitForFunction(() => _ucLayer && _ucGeojson);
  await page.evaluate(() => { if (_layerBarAtiva !== 'asv') wgAbrirTema('asv') });
}
const noMapa = page => page.evaluate(() => _asv.layer ? _asv.layer.getLayers().map(m => m._asvId) : []);

test('liga a camada, conta dentro de UC e filtra por localização e situação', async ({ page }) => {
  await abrir(page);
  expect(await noMapa(page)).toEqual([]);
  await page.check('#asv-toggle');
  await expect(page.locator('#asv-total')).toHaveText('5 de 5 autorizações · 2 dentro de UC');
  await expect(page.locator('[data-asv="onde"][data-v="fora"]')).toHaveText('Fora de UC (3)');
  await page.click('[data-asv="onde"][data-v="dentro"]');
  expect(await noMapa(page)).toEqual([1, 2]);
  await expect(page.locator('[data-asv="onde"][data-v="dentro"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-asv="onde"][data-v="dentro"]')).toBeFocused();
  await page.uncheck('[data-asv="sit"][data-v="vencida"]');
  expect(await noMapa(page)).toEqual([1]);
  await page.click('[data-asv="onde"][data-v="todas"]');
  expect(await noMapa(page)).toEqual([1, 3, 5]);
  await page.uncheck('#asv-toggle');
  expect(await noMapa(page)).toEqual([]);
  await page.check('#asv-toggle');
  expect(await noMapa(page)).toEqual([1, 3, 5]);
  expect(await page.evaluate(() => _pedidos)).toBe(1);
});

test('legenda e tabela saem do catálogo e só com o que está no mapa', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => MapaCatalogo.ligar('asv', true));
  const rotulos = () => page.evaluate(() => MapaCatalogo.legenda().map(i => i.label).filter(l => l.startsWith('ASV')));
  expect(await rotulos()).toEqual(['ASV — No prazo', 'ASV — Vencida', 'ASV — Suspensa', 'ASV com contorno amarelo: dentro de UC']);
  await page.click('[data-asv="onde"][data-v="fora"]');
  expect(await rotulos()).toEqual(['ASV — No prazo', 'ASV — Vencida', 'ASV — Suspensa']);
  expect(await page.evaluate(() => wdPodeTabela('asv') && wdFolhas('asv').length)).toBe(3);
});

test('balão: item da lista abre no mapa, texto escapado, e o mesmo ponto mostra todas', async ({ page }) => {
  await abrir(page);
  await page.check('#asv-toggle');
  await page.click('[data-asv="ver"][data-v="1"]');
  const balao = page.locator('.leaflet-popup').last();   // o anterior ainda está saindo
  await expect(balao).toContainText('ARIE <b>Teste</b>');
  await expect(balao).toContainText('02/01/2028');
  await page.evaluate(() => asvVer(3));
  await expect(balao).toContainText('2 autorizações neste ponto');
  await expect(balao).toContainText('Nº N3'); await expect(balao).toContainText('Nº N4');
  await expect(balao).toContainText('Fora de UC · APA Teste a 3,4 km');
});

test('falha na carga avisa e deixa tentar de novo', async ({ page }) => {
  await abrir(page, { falha: true });
  await page.locator('#asv-toggle').click();
  await expect(page.locator('#asv-painel [role="alert"]')).toContainText('Não foi possível carregar');
  await expect(page.locator('#asv-toggle')).not.toBeChecked();
  await page.evaluate(() => { _falha = false });
  await page.check('#asv-toggle');
  await expect(page.locator('#asv-total')).toContainText('5 de 5');
});

test('celular: o painel cabe na tela', async ({ page }) => {
  await abrir(page, { largura: 390, altura: 780 });
  await page.check('#asv-toggle');
  await expect(page.locator('#asv-total')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + '390.png' });
});

test('foto', async ({ page }) => {
  test.skip(!process.env.FOTO);
  await abrir(page);
  await page.check('#asv-toggle'); await page.evaluate(() => asvVer(3)); await page.waitForTimeout(500);
  await page.screenshot({ path: process.env.FOTO + '.png' });
});
