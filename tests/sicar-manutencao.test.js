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
});
