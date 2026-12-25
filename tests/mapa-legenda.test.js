// ── Mapa das UCs · legenda que mede (js/mapa-legenda.js) e paleta das UCs ─────────
// Executar: npx playwright test tests/mapa-legenda.test.js  (servidor estático na raiz — http://localhost:5500)
//
// Página REAL, banco falso, arquivos reais de data/. Trava:
//  - um painel só: o cartão "UCs do Acre" e a legenda solta não voltam;
//  - a 1ª linha é a soma das áreas oficiais do que está DESENHADO, em português;
//  - cada linha tem a cor que está no mapa; desmarcar tira do mapa, refaz o total, a linha continua
//    ali para religar, e o foco do teclado fica na caixa;
//  - ZEE com nome curto, área oficial e nome completo na dica; TI entra na conta;
//  - paleta: contrastes e distâncias medidas (visão normal, protanopia e deuteranopia), inclusive
//    contra as zonas do ZEE; a cor do arquivo é a mesma da tabela;
//  - recolher lembra; no celular abre pelo botão; nada rola de lado; folha impressa com título e medida.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
test.use({ viewport: { width: 1366, height: 768 } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const RAIZ = path.join(__dirname, '..');
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro');
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  for (const u of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'server.arcgisonline.com', 'unpkg.com']) await page.route(`**/${u}/**`, r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof lgmMontar === 'function');
  await page.evaluate(() => {
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    iniciarMapa();
  });
  await page.waitForFunction(() => _ucLayer && document.querySelector('#mapa-legenda .lgm-chk'));
}
const tit = p => p.locator('#mapa-legenda .lgm-tit');
const linha = (p, txt) => p.locator('#mapa-legenda .lgm-li', { hasText: txt });

test('um painel só, com a soma do que está no mapa em português', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#uc-stats-card, #cart-legenda-ctrl')).toHaveCount(0);
  await expect(page.locator('#mapa-legenda')).toBeVisible();
  await expect(tit(page)).toHaveText('8,8% do Acre em 9 UCs');
  await expect(page.locator('#mapa-legenda .lgm-sub')).toHaveText('1.444.770 ha, só estaduais');
  await expect(page.locator('#mapa-legenda .lgm-chk')).toHaveCount(4);
  await expect(linha(page, 'Floresta Estadual')).toContainText('689 mil ha');
  // cor da amostra = cor desenhada, categoria a categoria
  const r = await page.evaluate(() => {
    const mapa = {}; _ucLayer.eachLayer(l => { (mapa[l.feature.properties.categoria] ||= new Set()).add(l.options.fillColor) });
    return MapaCatalogo.obter('uc').legenda().map(i => [i.label.replace('UC — ', ''), i.cor, [...mapa[i.label.replace('UC — ', '')]]]);
  });
  expect(r).toHaveLength(4);
  r.forEach(([, cor, noMapa]) => expect(noMapa).toEqual([cor]));
  // o painel recebe o clique (já ficou por baixo do mapa)
  const topo = await page.evaluate(() => { const b = document.querySelector('#mapa-legenda .lgm-tit').getBoundingClientRect(); return !!document.elementFromPoint(b.left + 5, b.top + 5).closest('#mapa-legenda') });
  expect(topo).toBe(true);
});

test('desmarcar uma categoria tira do mapa e refaz o total; a linha fica para religar', async ({ page }) => {
  await abrir(page);
  const cx = linha(page, 'Parque Estadual').locator('input');
  await cx.focus(); await page.keyboard.press('Space');
  await expect(tit(page)).toHaveText('4,6% do Acre em 8 UCs');
  expect(await page.evaluate(() => _ucLayer.getLayers().some(l => l.feature.properties.categoria === 'Parque Estadual'))).toBe(false);
  await expect(linha(page, 'Parque Estadual')).toHaveClass(/off/);
  await expect(linha(page, 'Parque Estadual')).toContainText('695 mil ha');
  await expect(page.locator('#mapa-legenda .lgm-gt small')).toHaveText('1 oculta');
  expect(await page.evaluate(() => document.activeElement.dataset.lgmK)).toBe('categoria:Parque Estadual');
  // o que está oculto não vai para a folha impressa nem para Camadas ativas
  expect(await page.evaluate(() => MapaCatalogo.legenda().some(i => /Parque Estadual/.test(i.label)))).toBe(false);
  await page.keyboard.press('Space');
  await expect(tit(page)).toHaveText('8,8% do Acre em 9 UCs');
  // todas fora: diz isso, e as linhas continuam
  for (const c of ['Parque Estadual', 'Floresta Estadual', 'APA', 'ARIE']) await linha(page, c).locator('input').uncheck();
  await expect(tit(page)).toHaveText('Nenhuma UC no mapa');
  await expect(page.locator('#mapa-legenda .lgm-chk')).toHaveCount(4);
});

test('ZEE com nome curto e área oficial; Terras Indígenas entram na conta', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => zeeAlternar('fase3_gestao', true));
  const z1 = linha(page, 'Zona 1, produção sustentável');
  await expect(z1).toContainText('6,11 mi ha', { timeout: 20000 });
  await expect(z1).toHaveAttribute('title', /Sistemas de Produção Agropecuários e Florestais/);
  await z1.locator('input').uncheck();
  expect(await page.evaluate(() => _zee.pref.ocultos)).toEqual(['1']);
  await expect(z1.locator('input')).not.toBeChecked();
  await z1.locator('input').check();
  expect(await page.evaluate(() => _zee.pref.ocultos)).toEqual([]);
  await page.evaluate(async () => { await zeeAlternar('fase3_gestao', false); await toggleTI(true) });
  await expect(tit(page)).toHaveText('25,2% do Acre em 9 UCs e 32 TIs');
  await expect(linha(page, 'Terras Indígenas')).toContainText('2,70 mi ha');
  await expect(page.locator('.lgm-nota')).toHaveCount(0);           // estaduais não se sobrepõem a TI
  await page.evaluate(() => { _ucEsfFed = true; const e = document.getElementById('uc-esfera-federal'); if (e) e.checked = true; toggleUCEsfera() });
  await expect(page.locator('.lgm-nota')).toContainText('contada nas duas');
});

test('recolher lembra; tema recolhe sozinho; no celular abre pelo botão, sem rolar de lado', async ({ page }) => {
  await abrir(page);
  await page.click('#mapa-legenda [data-lgm-g="uc"]');
  await expect(page.locator('#mapa-legenda .lgm-chk')).toHaveCount(0);
  await expect(tit(page)).toBeVisible();
  await page.click('#mapa-legenda .lgm-bt');
  await expect(page.locator('#lgm-corpo')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('siguc_mapa_legenda')))).toEqual({ fechada: true, recolhidos: ['uc'] });
  await page.click('#mapa-legenda .lgm-bt'); await page.click('#mapa-legenda [data-lgm-g="uc"]');
  await page.evaluate(() => wgFechar());                             // com a gaveta aberta, a legenda dá a vez no celular
  await page.setViewportSize({ width: 390, height: 844 });
  const bt = page.locator('#mapa-legenda .lgm-bt');
  await expect(bt).toHaveText('Legenda');
  await expect(page.locator('#lgm-corpo')).toBeHidden();
  await bt.click();
  await expect(tit(page)).toBeVisible();
  await linha(page, 'ARIE').locator('input').uncheck();               // nada por cima da folha
  await expect(tit(page)).toHaveText('8,6% do Acre em 8 UCs');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const alvos = await page.$$eval('#mapa-legenda :is(button, .lgm-chk)', els => els.map(e => Math.round(e.getBoundingClientRect().height)));
  alvos.forEach(h => expect(h).toBeGreaterThanOrEqual(34));
});

test('folha impressa: título da camada uma vez, classe sem repetir o nome e a medida', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => zeeAlternar('fase3_gestao', true));
  await page.evaluate(() => { CART.imprimir('Teste') });
  const folha = page.locator('#fol-ov .fol-svg');
  await expect(folha).toHaveCount(1, { timeout: 20000 });
  const t = await folha.locator('text').allTextContents();
  expect(t.filter(x => x === 'Unidades de Conservação')).toHaveLength(1);
  expect(t).toContain('Parque Estadual');
  expect(t).toContain('695 mil ha');
  expect(t.some(x => /^UC —/.test(x))).toBe(false);
  // mesma pilha da tela: o ZEE por baixo das UCs (saía por cima e o parque ficava cinza)
  const ordem = await folha.locator('path').evaluateAll(els => els.map(e => e.getAttribute('fill')).filter(Boolean));
  expect(ordem.lastIndexOf('#009E73')).toBeGreaterThan(-1);
  expect(ordem.indexOf('#EF3E42')).toBeGreaterThan(ordem.lastIndexOf('#009E73'));
});

// ── Paleta ──
const M = { deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]], protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] };
const lin = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = h => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) };
const oklab = ([r, g, b]) => { const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s] };
const dE = (a, b, t) => { const f = h => oklab(t ? M[t].map(r => Math.max(0, Math.min(1, r.reduce((s, v, i) => s + v * lin(h)[i], 0)))) : lin(h)), x = f(a), y = f(b); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) };

test('paleta: visível na floresta, pares distinguíveis e longe das zonas do ZEE', async ({ page }) => {
  await abrir(page);
  const { cat, zee } = await page.evaluate(() => ({ cat: UCT_PADRAO.categoria, zee: ZEE_ZONA_COR }));
  const gj = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/uc_acre.geojson'), 'utf8'));
  gj.features.forEach(({ properties: p }) => expect(p.cor, p.nome).toBe(cat[p.categoria]));
  const nomes = Object.keys(cat);
  expect(nomes).toHaveLength(8);
  nomes.forEach((a, i) => {
    expect(contraste(cat[a], '#2d4632'), a + ' no satélite').toBeGreaterThan(2.5);
    nomes.slice(i + 1).forEach(b => {
      expect(dE(cat[a], cat[b]), `${a} × ${b}`).toBeGreaterThan(12);
      for (const t of ['deutan', 'protan']) expect(dE(cat[a], cat[b], t), `${a} × ${b} (${t})`).toBeGreaterThan(8);
    });
  });
  // as 4 estaduais são as que aparecem por padrão com o ZEE por baixo (zonas 1 a 3; a 4 são só as cidades)
  for (const a of ['Parque Estadual', 'Floresta Estadual', 'Área de Proteção Ambiental', 'Área de Relevante Interesse Ecológico'])
    for (const z of ['1', '2', '3']) {
      expect(dE(cat[a], zee[z]), `${a} × zona ${z}`).toBeGreaterThan(14);
      for (const t of ['deutan', 'protan']) expect(dE(cat[a], zee[z], t), `${a} × zona ${z} (${t})`).toBeGreaterThan(8);
    }
});

test('código: sem o cartão antigo e sem cor de UC fora da tabela', () => {
  const html = fs.readFileSync(path.join(RAIZ, 'pages/mapa.html'), 'utf8') + fs.readFileSync(path.join(RAIZ, 'css/mapa.css'), 'utf8');
  expect(html).not.toMatch(/uc-stats-card|usc-/);
  expect(html).toContain('lgmAtualizar()');
});
