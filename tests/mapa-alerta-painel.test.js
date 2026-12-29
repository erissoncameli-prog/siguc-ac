// ── Mapa das UCs · painel de análise do alerta ──────────────────────
// Executar: npx playwright test tests/mapa-alerta-painel.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// O painel antigo somava o retângulo em volta da UC inteira, dizia "nenhum desmatamento" com o INPE fora do ar,
// contava os focos no retângulo e afirmava crime e pena a partir de imagem de satélite.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const textosRuins = require('./fixtures/contraste.js');
const { EMOJI, quad, abrir } = require('./fixtures/mapa-car.js');
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } });

// alerta de ~48 ha em volta do ponto; PRODES: um pedaço dentro dele (2021), um a 2 km (2023, dentro do raio) e um a 30 km
const DESENHO = quad(-71.203, -7.953, 0.006, 0.006).geometry;
const PRODES = { anual: { features: [quad(-71.202, -7.952, 0.002, 0.002, { year: 2021 }), quad(-71.182, -7.952, 0.002, 0.002, { year: 2023 }), quad(-70.9, -7.95, 0.02, 0.02, { year: 2020 })] }, historico: { features: [] } };
const ALERTA = { id: 'x1', tipo: 'desmatamento', severidade: 'alta', fonte: 'DETER', uc_id: 'uc-1', uc_nome: 'Rio Gregório', area_ha: 48.2, data_referencia: '2026-12-14', _lat: -7.95, _lng: -71.2 };
const LUGAR = { focos_ano: [{ ano: 2023, focos: 4 }], asv: [], embargos: [{ fonte: 'ibama', situacao: 'vigente', num_termo: 'T-1', data_embargo: '2023-05-29', area_ha: 300 }, { fonte: 'imac', situacao: 'desembargado', num_termo: 'T-2' }], embargos_carga: '2026-12-28T17:58:22Z' };
const alerta = page => page.locator('#alerta-panel');
async function ver(page, o = {}, a = {}) {
  await abrir(page, { prodes: PRODES, alerta: { data: { municipio: 'Tarauacá', poligono: DESENHO }, error: null }, ...o });
  await page.evaluate(({ l, a, erros }) => { __resp.mapa_analisar_area = l; Object.assign(__erros, erros); window._alerta_x1 = a; abrirAnaliseAlertaMapa('_alerta_x1') }, { l: { ...LUGAR, ...o.lugar }, a: { ...ALERTA, ...a }, erros: o.erros || {} });
}

test('no alerta: o que há dentro do desenho, embargo vigente à vista, e nada de crime nem pena', async ({ page }) => {
  await ver(page);
  await expect(alerta(page)).toContainText('Alerta de 48,2 ha dentro da UC Rio Gregório, em Tarauacá.');
  await expect(alerta(page)).toContainText(/O PRODES já registrava 4,\d+ ha desmatados nesse lugar até 2021\./);       // só o pedaço de dentro
  await expect(alerta(page)).toContainText('Há embargo vigente nesse lugar.');
  await expect(alerta(page)).toContainText('De 29/05/2023, termo T-1, área embargada de 300 ha');
  await expect(alerta(page), 'embargo encerrado não é vigente').not.toContainText('T-2');
  await expect(alerta(page)).toContainText('Responder em até 24 horas: é o indicado para severidade alta.');
  await expect(alerta(page)).not.toContainText(/crime|reclus|multa|ilegal|infra[cç]|Art\. (38|41|44|50|55)/i);
  // a consulta do lugar vai com o polígono do alerta, não com um retângulo
  expect(await page.evaluate(() => __rpc.filter(r => r[0] === 'mapa_analisar_area').some(r => r[1].p_geojson.coordinates[0].length === 5))).toBe(true);
  expect(await page.evaluate(() => MapaCatalogo.legenda().map(i => i.label))).toContain('Desenho do alerta aberto');
  await page.click('[data-alp="fechar"]');
  await expect(alerta(page)).toBeHidden();
  expect(await page.evaluate(() => MapaCatalogo.legenda().map(i => i.label)), 'o desenho sai com o painel').not.toContain('Desenho do alerta aberto');
});

test('em volta: raio de 5 km recortado, sem a UC inteira; focos do polígono; setas trocam de aba', async ({ page }) => {
  await ver(page);
  await page.focus('#alp-t-al'); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#alp-t-vo')).toBeFocused();
  await expect(alerta(page)).toContainText(/9,\d+ ha desmatados até 5 km do alerta, o mais recente em 2023\./);         // o de 30 km (490 ha) fica fora
  await expect(alerta(page).locator('.cpn-anos')).toContainText('2021');
  await expect(alerta(page).locator('.cpn-anos')).not.toContainText('2020');
  await expect(alerta(page).locator('.cpn-nums')).toContainText('4focos de calor');                                       // o serviço do retângulo dizia 9
  await expect(alerta(page).locator('a[href*="painel-fogo"]')).toHaveAttribute('href', 'painel-fogo-desmatamento.html#onde=uc&uc=uc-1');
  await page.click('[data-alp="camada"][data-v="anual"]');
  await expect(page.locator('[data-alp="camada"][data-v="anual"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => MapaCatalogo.legenda().map(i => i.label))).toContain('Desmatamento em volta do alerta, de 2008 em diante');
});

test('INPE fora do ar não vira "nenhum desmatamento"; embargo não consultado não vira "nenhum"', async ({ page }) => {
  await ver(page, { prodes: { anual: { features: [], _error: 'HTTP 503' }, historico: { features: [] } }, erros: { mapa_analisar_area: 'fora' } });
  await expect(alerta(page)).toContainText('Isso não quer dizer que não há embargo nem autorização.');
  await expect(alerta(page)).not.toContainText('Nenhum embargo');
  await page.click('#alp-t-vo');
  await expect(alerta(page)).toContainText('A falta do dado não quer dizer que não houve desmatamento.');
  await expect(alerta(page)).not.toContainText('não registra desmatamento');
  await page.unroute('**/api/prodes-proxy'); await page.route('**/api/prodes-proxy', r => r.fulfill({ json: PRODES }));
  await page.evaluate(() => { delete __erros.mapa_analisar_area });
  await page.click('[data-alp="repetir"]');
  await expect(alerta(page)).toContainText('ha desmatados até 5 km do alerta');
  await page.click('#alp-t-al');
  await expect(alerta(page)).toContainText('Há embargo vigente');
});

test('sem desenho: usa o ponto e avisa; fora de UC não fala de Plano de Manejo; autorização aparece no prazo', async ({ page }) => {
  await ver(page, { alerta: { data: null, error: { message: 'x' } }, lugar: { embargos: [], asv: [{ numero: 'A-9', situacao: 'vigente', data_validade: '2027-03-01', area_ha: 30 }] } }, { uc_nome: null, uc_id: null });
  await expect(alerta(page)).toContainText('100 m em volta do ponto');
  await expect(alerta(page)).toContainText('fora das UCs');
  await expect(alerta(page)).not.toContainText('Plano de Manejo');
  await expect(alerta(page)).toContainText('Autorização nº A-9');
  await expect(alerta(page)).toContainText('no prazo, até 01/03/2027, 30 ha');
  await expect(alerta(page)).toContainText('Se a área aberta cabe na autorização que aparece acima.');
  await expect(page.locator('[data-alp="area"]')).toBeDisabled();
});

test('um painel por vez: imóvel, alerta, zona, resumo; Esc fecha; botões levam ao projeto e à análise da área', async ({ page }) => {
  await ver(page);
  await page.evaluate(() => irParaCAR('AC-TESTE-A'));
  await expect(alerta(page)).toBeHidden(); await expect(page.locator('#car-det-panel')).toBeVisible();
  await page.evaluate(() => abrirAnaliseAlertaMapa('_alerta_x1'));
  await expect(page.locator('#car-det-panel')).toBeHidden(); await expect(alerta(page)).toBeVisible();
  await page.evaluate(() => abrirResumoAlertas(true));
  await expect(alerta(page)).toBeHidden();
  await page.evaluate(() => abrirAnaliseAlertaMapa('_alerta_x1'));
  expect(await page.evaluate(() => document.getElementById('resumo-panel').classList.contains('aberto'))).toBe(false);
  await page.evaluate(() => { window.__proj = null; abrirModalProjeto = a => { __proj = a.id }; window.__area = null; wanUsarArea = (f, n) => { __area = [f.geometry.type, n] } });
  await page.click('[data-alp="projeto"]'); expect(await page.evaluate(() => __proj)).toBe('x1');
  await page.click('[data-alp="area"]'); expect(await page.evaluate(() => __area)).toEqual(['Polygon', 'Alerta de 14/12/2026']);
  await expect(alerta(page)).toBeHidden();
  await page.evaluate(() => abrirAnaliseAlertaMapa('_alerta_x1'));
  await page.keyboard.press('Escape');
  await expect(alerta(page)).toBeHidden();
  // o balão escapa o que vem do banco
  expect(await page.evaluate(() => alpBalaoHTML({ tipo: 'degradacao', uc_nome: '<img src=x>', data_referencia: '2026-12-14', severidade: 'baixa' }, 'k'))).toContain('&lt;img');
});

for (const [nome, celular] of [['computador', false], ['celular', true]]) test(`aparência (${nome}): contraste, letra, sem emoji, dentro da tela`, async ({ page }) => {
  await ver(page, { celular });
  await expect(alerta(page)).toContainText('Há embargo vigente');
  for (const aba of ['al', 'vo']) {
    await page.click('#alp-t-' + aba); if (aba === 'vo') await expect(page.locator('#alerta-panel .cpn-anos')).toBeVisible();
    expect(await textosRuins(page, '#alerta-panel *')).toEqual([]);
    expect(await alerta(page).innerText()).not.toMatch(EMOJI);
    expect(await page.evaluate(() => { const c = document.querySelector('#alerta-panel .cpn-corpo'); return c.scrollWidth - c.clientWidth })).toBeLessThanOrEqual(1);
    if (celular) expect(await page.evaluate(() => [...document.querySelectorAll('#alerta-panel :is(.btn, .cpn-abas button, .mesa-chip)')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).length)).toBe(0);
  }
});
