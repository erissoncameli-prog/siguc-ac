// ── SIGUC · SICAR em manutenção: o aviso diz a causa e a previsão ──
// Executar: npx playwright test tests/sicar-manutencao.test.js
// A página da Dataprev (25/12/2026) traz SEMPRE os textos de bloqueio e de
// manutenção; só o <body> diz qual vale. Bloqueio nunca pode sair como manutenção.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const { lerPaginaSicar } = require('../api/_sicar-pagina.js');
const proxy = require('../api/geo-proxy/[fonte].js');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });

const pagina = (evento, url) => `<!DOCTYPE html><html lang="pt-BR"> <head> <title>Acesso Negado</title> <style>
body[data-event="20000021"][data-url*="/manutencao"] .pagina-bloqueio { display: none; }</style> </head>
<body data-event="${evento}" data-url="${url}"> <div class="pagina-bloqueio"><p>Acesso negado.</p></div>
<div class="pagina-manutencao"> <h1>Manuten&ccedil;&atilde;o Tempor&aacute;ria</h1> <p>A Dataprev informa que o sistema encontra-se
temporariamente indispon&iacute;vel para manuten&ccedil;&atilde;o, <br class="quebra">com previs&atilde;o de restabelecimento &agrave;s 7h do dia 26/12/2026.</p></div></body></html>`;
const MANUT = pagina('20000021', 'geoserver.car.gov.br/geoserver/sicar/manutencao');
const RECUSA = pagina('20000009', 'geoserver.car.gov.br/geoserver/sicar/wfs');

async function chamar(corpo, status) {
  const antes = global.fetch;
  global.fetch = async () => new Response(corpo, { status, headers: { 'content-type': 'text/html' } });
  const r = { h: {}, status(s) { this.s = s; return this; }, setHeader(k, v) { this.h[k] = v; return this; }, json(j) { this.j = j; }, end(b) { this.b = b; } };
  try {
    await proxy({ method: 'GET', headers: {}, query: { fonte: 'car', url: 'https://geoserver.car.gov.br/geoserver/sicar/wfs' } }, r);
  } finally { global.fetch = antes; }
  return r;
}

test('manutenção com e sem previsão; bloqueio não vira manutenção; dado normal passa', () => {
  expect(lerPaginaSicar(MANUT)).toMatchObject({ tipo: 'manutencao', previsao: '7h de 26/12/2026' });
  const sem = lerPaginaSicar(MANUT.replace(/com previs.*2026\./, ''));
  expect(sem).toMatchObject({ tipo: 'manutencao', previsao: null });
  expect(sem.error).toContain('sem previsão');
  expect(lerPaginaSicar(RECUSA).tipo).toBe('recusado');
  expect(lerPaginaSicar('{"type":"FeatureCollection","features":[]}')).toBeNull();
  expect(lerPaginaSicar('<?xml version="1.0"?><ows:ExceptionReport/>')).toBeNull();
});

test('proxy: manutenção sai como 503 com a causa; erro nunca fica guardado no navegador', async () => {
  const m = await chamar(MANUT, 500);
  expect(m.s).toBe(503);
  expect(m.j.error).toContain('7h de 26/12/2026');
  expect(m.h['Cache-Control']).toBe('no-store');
  const x = await chamar('<?xml version="1.0"?><erro/>', 200);
  expect(x.h['Cache-Control']).toBe('no-store');
  const ok = await chamar('{"features":[]}', 200);
  expect([ok.s, ok.b, ok.h['Cache-Control']]).toEqual([200, '{"features":[]}', 'public, max-age=3600']);
});

test('aviso na tela: título, previsão e, em outra falha, o texto de sempre', async ({ page }) => {
  let resp = { status: 503, contentType: 'application/json', body: JSON.stringify(lerPaginaSicar(MANUT)) };
  await page.route('**/api/car-proxy*', r => r.fulfill(resp));
  await page.goto(`${BASE}/tests/fixtures/sidebar-harness.html`);
  await page.addScriptTag({ path: 'js/api-monitor.js' });
  await page.evaluate(() => fetch('/api/car-proxy?url=x'));
  const card = page.locator('#apimon-stack');
  await expect(card).toContainText('SICAR em manutenção');
  await expect(card).toContainText('Previsão de volta: 7h de 26/12/2026');
  await expect(card).not.toContainText('alguns minutos');

  resp = { status: 500, contentType: 'text/plain', body: 'erro' };
  await page.reload();
  await page.addScriptTag({ path: 'js/api-monitor.js' });
  await page.evaluate(() => fetch('/api/car-proxy?url=x'));
  await expect(card).toContainText('Falha em CAR / SICAR');
  await expect(card).toContainText('HTTP 500');
  await expect(card.locator('a')).toHaveCount(0);   // sem conta lida, sem link

  // O caminho para a Saúde do Sistema é só do Super Admin
  for (const [perfil, links] of [['gestor', 0], ['super_admin', 1]]) {
    await page.reload();
    await page.evaluate(p => { window.appState = { perfil: p }; }, perfil);
    await page.addScriptTag({ path: 'js/api-monitor.js' });
    await page.evaluate(() => fetch('/api/car-proxy?url=x'));
    await expect(card).toContainText('HTTP 500');
    await expect(card.locator('a[href*="saude-sistema"]')).toHaveCount(links);
  }
});

test('Saúde do Sistema consulta o SICAR de verdade e não o repete a cada atualização', async ({ page }) => {
  const resposta = (status, corpo) => ({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
  const imovel = resposta(200, { type: 'FeatureCollection', features: [{ properties: { cod_imovel: 'AC-1' } }] });
  let sicar = resposta(503, lerPaginaSicar(MANUT));
  const pedidos = [];
  let soltar;
  let espera = new Promise(r => { soltar = r; });
  await page.addInitScript(() => localStorage.setItem('siguc_tema', 'claro'));
  await page.addInitScript({ path: 'tests/fixtures/supabase-falso.js' });
  await page.route(u => !u.href.startsWith(BASE), r => r.abort());
  await page.route('**/api/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/car-proxy') { pedidos.push(u.searchParams.get('url')); await espera; return r.fulfill(sicar); }
    return r.fulfill(resposta(200, { status: 'healthy', checks: { database: { status: 'healthy', latency: 5 }, auth: { status: 'healthy', latency: 5 } } }));
  });
  await page.goto(`${BASE}/pages/saude-sistema.html`);
  const linha = n => page.locator('#saude-externas .saude-linha', { hasText: n });
  const car = linha('CAR / SICAR');

  // SICAR lento não segura as outras linhas
  await expect(linha('PRODES')).toContainText('Operacional');
  await expect(car).toContainText('Verificando');
  soltar();
  await expect(car).toContainText('Em manutenção');
  await expect(car).toContainText('7h de 26/12/2026');
  await expect(car).not.toContainText('Operacional');
  expect(pedidos[0]).toContain('sicar_imoveis_ac');
  expect(pedidos[0]).toContain('maxFeatures=1');

  // atualização automática reaproveita; o botão consulta de novo
  await page.evaluate(() => rodarVerificacoes());
  expect(pedidos).toHaveLength(1);
  await expect(car).toContainText('Em manutenção');

  const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true });
  for (const [r, texto] of [
    [imovel, 'Operacional'],
    [resposta(200, { features: [] }), 'sem dados de imóveis'],
    [resposta(502, { error: 'Falha ao contatar SICAR: timeout' }), 'Falha ao contatar SICAR'],
  ]) {
    sicar = r;
    await atualizar.click();
    await expect(car).toContainText(texto);
  }
  await expect(car).toContainText('Fora do ar');
  expect(pedidos).toHaveLength(4);
  if (process.env.FOTO) { sicar = resposta(503, lerPaginaSicar(MANUT)); await atualizar.click(); await expect(car).toContainText('Em manutenção'); await page.screenshot({ path: process.env.FOTO, fullPage: true }); }
});
