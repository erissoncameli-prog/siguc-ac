// ── Mapa das UCs · dados (WebGIS, etapa 2, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/mapa-dados.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html) com o mesmo stub de tests/mapa-webgis.test.js. Trava:
// "Neste ponto" junta a janela da UC e as outras áreas do lugar (no computador; no celular fica o
// balão; balão de ponto continua balão); a zona de manejo da UC é preenchida no painel; tabela de
// atributos ligada ao mapa (procura sem acento, seleção, "dentro de uma área"); exportar CSV/GeoJSON/KML
// do que a tabela mostra; link da vista; vistas salvas; "como deixei" e o espelho das chaves na conta.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page, largura = 1366, altura = 768, antes) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(antes || (() => {}));
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await page.route('**/*.tile.openstreetmap.org/**', r => r.abort());
  await page.route('**/mt*.google.com/**', r => r.abort());
  await page.route('**/server.arcgisonline.com/**', r => r.abort());
  await page.route('**/geoservicos.ibge.gov.br/**', r => r.abort());
  await page.route('**/terrabrasilis.dpi.inpe.br/**', r => r.abort());
  await page.route('**/unpkg.com/**', r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof wdMontar === 'function');
  await page.evaluate(() => _dbReady);   // a conexão da página chega depois e tomaria o lugar do banco falso
  await page.evaluate(() => {
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    window.sigucConfirmar = async () => true;
    iniciarMapa();
  });
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
}

// Clica no mapa num ponto (lat, lng) depois de fechar a gaveta e centrar o mapa nele
async function clicarEm(page, lat, lng, zoom = 11) {
  await page.evaluate(([la, ln, z]) => { if (typeof wgFechar === 'function') wgFechar(); mapaL.setView([la, ln], z, { animate: false }) }, [lat, lng, zoom]);
  await page.waitForTimeout(250);
  const p = await page.evaluate(([la, ln]) => { const r = mapaL.getContainer().getBoundingClientRect(), q = mapaL.latLngToContainerPoint([la, ln]); return { x: r.left + q.x, y: r.top + q.y } }, [lat, lng]);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(300);
}

// Um ponto que está dentro de uma UC e de um assentamento ao mesmo tempo (procurado nos arquivos reais)
async function pontoUcComPa(page) {
  return page.evaluate(async () => {
    if (!MapaCatalogo.ligada('pa')) await MapaCatalogo.ligar('pa', true)
    await new Promise(r => setTimeout(r, 200))
    const pas = wdFolhas('pa').map(l => l.feature)
    for (const uc of _ucLayer.getLayers()) {
      const f = uc.feature
      for (const pa of pas) {
        let i = null; try { i = turf.intersect(f, pa) } catch (e) { }
        if (!i) continue
        const c = turf.pointOnFeature(i).geometry.coordinates
        return { lat: c[1], lng: c[0], uc: f.properties.nome, pa: pa.properties.nome }
      }
    }
    return null
  })
}

test('Neste ponto: a janela da UC vira item do painel, sem balão; as outras áreas do lugar entram junto', async ({ page }) => {
  await abrir(page);
  const alvo = await pontoUcComPa(page);
  expect(alvo, 'achou um ponto dentro de UC e de assentamento').not.toBeNull();
  await clicarEm(page, alvo.lat, alvo.lng);
  await expect(page.locator('#wg-detalhes')).toBeVisible();
  expect(await page.locator('.leaflet-popup').count(), 'nenhum balão aberto no mapa').toBe(0);
  const itens = await page.locator('#wd-corpo .wd-item .wd-camada').allTextContents();
  expect(itens.join('|')).toMatch(/Unidades de Conserva/i);
  expect(itens.join('|')).toMatch(/Assentamento/i);
  await expect(page.locator('#wd-coord')).toContainText('UTM');
  // a seção de zonas de manejo da janela da UC é preenchida no painel (não fica no "…")
  const zona = page.locator('#wd-corpo .uc-zona-popup-conteudo').first();
  await expect(zona).not.toHaveText('…');
  // o painel empurra os controles da direita e fecha no X
  expect(await page.evaluate(() => document.getElementById('wg').classList.contains('wg-det-aberto'))).toBe(true);
  await page.click('#wg-detalhes [data-wd-fechar]');
  await expect(page.locator('#wg-detalhes')).toBeHidden();
});

test('celular: o clique na UC abre o balão de sempre, sem o painel', async ({ page }) => {
  await abrir(page, 390, 844);
  const alvo = await pontoUcComPa(page);
  await clicarEm(page, alvo.lat, alvo.lng);
  await expect(page.locator('.leaflet-popup')).toBeVisible();
  await expect(page.locator('#wg-detalhes')).toBeHidden();
});

test('balão de ponto continua balão no computador', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { wgFechar(); window._mk = L.marker([-9.97, -67.81]).addTo(mapaL).bindPopup('<div class="camada-popup">ponto</div>'); mapaL.setView([-9.97, -67.81], 12, { animate: false }); _mk.openPopup() });
  await expect(page.locator('.leaflet-popup')).toBeVisible();
  await expect(page.locator('#wg-detalhes')).toBeHidden();
});

test('tabela de atributos: abre pelo painel, procura sem acento, seleciona e filtra "dentro" de uma UC', async ({ page }) => {
  await abrir(page);
  const alvo = await pontoUcComPa(page);
  await clicarEm(page, alvo.lat, alvo.lng);
  // "Ver na tabela" da UC
  const itemUc = page.locator('#wd-corpo .wd-item').filter({ has: page.locator('.wd-camada', { hasText: 'Unidades de Conserva' }) });
  if (!(await itemUc.evaluate(d => d.open))) await itemUc.locator('summary').click();
  await itemUc.locator('[data-wd="tabela"]').click();
  await expect(page.locator('#wg-tabela')).toBeVisible();
  await page.waitForFunction(() => document.querySelectorAll('#wt-corpo .tabulator-row').length > 0);
  const total = await page.evaluate(() => _wd.linhas.length);
  expect(total, 'todas as UCs na tabela').toBe(await page.evaluate(() => _ucLayer.getLayers().length));
  // a linha da UC clicada vem marcada
  expect(await page.evaluate(() => _wd.tab.getSelectedData().length)).toBe(1);
  // procura sem acento
  await page.fill('#wt-procura', 'igarape sao');
  await page.waitForTimeout(150);
  const ativos = await page.evaluate(() => _wd.tab.getDataCount('active'));
  expect(ativos).toBeGreaterThan(0);
  expect(ativos).toBeLessThan(total);
  await expect(page.locator('#wt-conta')).toContainText(`de ${total}`);
  // a seleção desenha o destaque no mapa
  expect(await page.evaluate(() => !!_wd.selecao && mapaL.hasLayer(_wd.selecao))).toBe(true);
  await page.fill('#wt-procura', '');
  // "O que está dentro" da UC → assentamentos da UC
  await itemUc.locator('[data-wd="dentro"]').click();
  await itemUc.locator('.wd-alvos [data-alvo="pa"]').click();
  await page.waitForFunction(() => _wd.tabId === 'pa' && _wd.tab && _wd.area);
  await page.waitForTimeout(200);
  const dentro = await page.evaluate(() => ({ n: _wd.tab.getDataCount('active'), tot: _wd.linhas.length, nomes: _wd.tab.getData('active').map(d => d.nome) }));
  expect(dentro.n, 'algum assentamento dentro').toBeGreaterThan(0);
  expect(dentro.n, 'só os de dentro').toBeLessThan(dentro.tot);
  expect(dentro.nomes).toContain(alvo.pa);
  await expect(page.locator('#wt-area')).toContainText(alvo.uc);
  // tirar o filtro da área volta tudo
  await page.click('#wt-area [data-wt-area-tirar]');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => _wd.tab.getDataCount('active'))).toBe(dentro.tot);
  // fechar a tabela
  await page.click('#wt-fechar');
  await expect(page.locator('#wg-tabela')).toBeHidden();
});

test('exportar: CSV (; e BOM, centro em graus), GeoJSON e KML do que a tabela mostra', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => wdTabelaAbrir('uc'));
  await page.waitForFunction(() => _wd.tab && document.querySelectorAll('#wt-corpo .tabulator-row').length > 0);
  await page.fill('#wt-procura', 'chandles');
  await page.waitForTimeout(150);
  const n = await page.evaluate(() => _wd.tab.getDataCount('active'));
  expect(n).toBe(1);
  const baixar = async fmt => {
    await page.click('#wt-exportar');
    const [d] = await Promise.all([page.waitForEvent('download'), page.click(`#wt-menu [data-exp="${fmt}"]`)]);
    return { nome: d.suggestedFilename(), txt: fs.readFileSync(await d.path(), 'utf8') };
  };
  const csv = await baixar('csv');
  expect(csv.nome).toMatch(/^mapa-ucs-unidades-de-conservacao-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(csv.txt.charCodeAt(0), 'BOM para o Excel').toBe(0xFEFF);
  const linhas = csv.txt.slice(1).split('\r\n');
  expect(linhas.length, 'cabeçalho + 1 feição').toBe(2);
  expect(linhas[0]).toContain('latitude_centro;longitude_centro');
  expect(linhas[1]).toMatch(/Chandless/);
  expect(linhas[1]).toMatch(/;-\d+,\d{6};-\d+,\d{6}$/);
  const gj = JSON.parse((await baixar('geojson')).txt);
  expect(gj.type).toBe('FeatureCollection');
  expect(gj.features.length).toBe(1);
  expect(gj.features[0].geometry.type).toMatch(/Polygon/);
  expect(gj.features[0].properties.area_calc_ha).toBeGreaterThan(0);
  const kml = (await baixar('kml')).txt;
  expect(kml).toMatch(/^<\?xml/);
  expect((kml.match(/<Placemark>/g) || []).length).toBe(1);
  expect(kml).toMatch(/<coordinates>-\d/);
  // CSV não deixa fórmula passar para a planilha
  const cel = await page.evaluate(() => wdCsv([{ type: 'Feature', properties: { a: '=HYPERLINK("x")' }, geometry: { type: 'Point', coordinates: [-68, -10] } }]));
  expect(cel.split('\r\n')[1].startsWith(`"'=HYPERLINK`)).toBe(true);
});

test('link da vista: leva centro, fundo e camadas; abrir com #v= aplica e limpa o endereço', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { await MapaCatalogo.ligar('municipios', true); mapaL.setView([-9.5, -70.2], 9, { animate: false }) });
  const link = await page.evaluate(() => wvLink());
  expect(link).toMatch(/#v=-9\.5\d*%2C-70\.2\d*%2C9/);
  expect(link).toMatch(/l=[^&]*municipios/);
  expect(link).toMatch(/b=satelite/);
  // outra visita com o link
  await page.evaluate(async t => {
    await MapaCatalogo.ligar('municipios', false); mapaL.setView([-8, -72], 6, { animate: false })
    history.replaceState(null, '', location.pathname + t.slice(t.indexOf('#')))
    await wvAplicarAoAbrir()
  }, link);
  const r = await page.evaluate(() => ({ mun: MapaCatalogo.ligada('municipios'), z: mapaL.getZoom(), c: mapaL.getCenter(), hash: location.hash }));
  expect(r.mun).toBe(true);
  expect(r.z).toBe(9);
  expect(r.c.lat).toBeCloseTo(-9.5, 3);
  expect(r.hash, 'o endereço fica limpo').toBe('');
});

test('vistas salvas: salvar, abrir e apagar; o "como deixei" e as chaves vão para a conta', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => wgAbrir('ferramentas'));
  await page.evaluate(async () => { await MapaCatalogo.ligar('ti', true); mapaL.setView([-10.2, -69.1], 10, { animate: false }) });
  await page.fill('#wv-nome', 'Terras indígenas do Purus');
  await page.click('#wv-box [data-wv="salvar"]');
  await expect(page.locator('#wv-lista .wv-abrir')).toHaveCount(1);
  await expect(page.locator('#wv-lista .wv-abrir')).toContainText('Terras indígenas do Purus');
  // muda tudo e abre a vista
  await page.evaluate(async () => { await MapaCatalogo.ligar('ti', false); mapaL.setView([-8, -72], 6, { animate: false }) });
  await page.click('#wv-lista .wv-abrir');
  await page.waitForFunction(() => MapaCatalogo.ligada('ti'));
  expect(await page.evaluate(() => mapaL.getZoom())).toBe(10);
  // "como deixei" gravado e no espelho da conta
  await page.waitForTimeout(800);
  const conta = await page.evaluate(() => _prefsCapturar().chaves);
  expect(conta.siguc_mapa_ultima).toMatch(/l=[^&]*ti/);
  expect(JSON.parse(conta.siguc_mapa_vistas)[0].nome).toBe('Terras indígenas do Purus');
  // a conta escreve as chaves no aparelho (outro aparelho)
  await page.evaluate(() => _prefsAplicar({ chaves: { siguc_mapa_vistas: JSON.stringify([{ nome: 'Da conta', v: 'v=-9%2C-70%2C8' }]), chave_estranha: 'x' } }));
  expect(await page.evaluate(() => [localStorage.getItem('siguc_mapa_vistas'), localStorage.getItem('chave_estranha')])).toEqual([JSON.stringify([{ nome: 'Da conta', v: 'v=-9%2C-70%2C8' }]), null]);
  // apagar
  await page.evaluate(() => wvRender());
  await page.click('#wv-lista [data-wv="remover"]');
  await expect(page.locator('#wv-lista .wv-vazio')).toBeVisible();
});

test('como deixei: ao abrir sem link, as camadas e o fundo voltam (o enquadramento não)', async ({ page }) => {
  await abrir(page, 1366, 768, () => {
    try { localStorage.setItem('siguc_mapa_ultima', 'v=-9%2C-70%2C12&b=ruas&l=uc%2Cmunicipios&car=uc~Qualquer') } catch (e) {}
  });
  const antes = await page.evaluate(() => mapaL.getZoom());
  await page.evaluate(() => wvAplicarAoAbrir());
  const r = await page.evaluate(() => ({ mun: MapaCatalogo.ligada('municipios'), uc: MapaCatalogo.ligada('uc'), b: modoMapaAtual, z: mapaL.getZoom(), car: MapaCatalogo.ligada('car') }));
  expect(r.mun).toBe(true);
  expect(r.uc).toBe(true);
  expect(r.b).toBe('ruas');
  expect(r.z, 'não move o mapa').toBe(antes);
  expect(r.car, 'a área do CAR não é recarregada sozinha').toBe(false);
});

test('preferências: sem ler a conta, não grava na conta', async ({ page }) => {
  await abrir(page);
  const chamadas = await page.evaluate(async () => {
    let n = 0
    db = { from: () => { n++; return { upsert: async () => ({ data: null, error: null }) } } }
    _prefsLido = false; await _prefsFlush()
    const semLer = n
    _prefsLido = true; await _prefsFlush()
    return [semLer, n]
  });
  expect(chamadas[0]).toBe(0);
  expect(chamadas[1]).toBe(1);
});
