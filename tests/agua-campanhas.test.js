// ── SIGUC Qualidade da Água · campanha certa e número honesto (migration 416) ──
// Executar: npx playwright test tests/agua-campanhas.test.js
// Trava: quatro campanhas por ano, com o nome que vem do banco; "Conforme" só com os seis itens medidos; "< 1" e 0,025
// como no laudo; e o mapa abrindo na última campanha que tem coleta. A conta do banco é testada em supabase/tests/agua.
const { test, expect } = require('@playwright/test');
const { camp } = require('./fixtures/agua-campanha.js');
const { aCampanhaDaData } = require('../js/agua-campo.js');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } });

const coleta = (id, dia, extra) => ({
  id, codigo_amostra: 'COL-' + id, ponto_id: 'p1', ponto_nome: 'Xapuri', codigo_ana: '1', ponto_rio: 'Rio Acre', ponto_municipio: 'Xapuri', ponto_bacia: 'Purus',
  classe_enquadramento: 'classe_2', ...camp('k' + dia, dia), data_coleta: dia, status: 'completo', iqa: 61.25, iqa_faixa: 'Boa',
  conama_violacoes: [], conama_avaliados: 6, conama_limites: 6, censurados: {}, ...extra,
});
const PARCIAL = coleta('3', '2026-12-10', { status: 'aguardando_lab', conama_avaliados: 3, fosforo_total: 0.025, coliformes_termotolerantes: 0.5, censurados: { coliformes_termotolerantes: 1 }, ph: 6.5 });
const COLETAS = [PARCIAL, coleta('1', '2026-06-10'), coleta('2', '2026-08-15', { conama_violacoes: ['ph'] })];
const PONTO = { id: 'p1', nome: 'Xapuri', codigo_ana: '1', municipio: 'Xapuri', rio: 'Rio Acre', bacia: 'Purus', classe_enquadramento: 'classe_2', ativo: true, geom: { type: 'Point', coordinates: [-68.5, -10.65] } };

async function abrir(page, pagina) {
  await page.route('**/*', r => {
    const u = new URL(r.request().url()), m = /unpkg\.com\/leaflet@[^/]+\/dist\/leaflet\.(js|css)$/.exec(u.href);
    if (m) return r.fulfill({ path: path.join(__dirname, 'fixtures/vendor/leaflet.' + m[1]) });
    return u.hostname === 'localhost' ? r.continue() : r.abort();
  });
  await page.addInitScript({ path: path.join(__dirname, 'fixtures/supabase-falso.js') });
  await page.addInitScript(([coletas, ponto]) => {
    if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro');
    const criar = window.supabase.createClient;
    const lista = l => new Proxy({}, { get: (_, k) => k === 'then' ? r => Promise.resolve({ data: l, error: null }).then(r) : () => lista(l) });
    window.supabase.createClient = () => new Proxy(criar(), { get: (a, k) => k === 'from' ? t => /coletas/.test(t) ? lista(coletas) : /pontos/.test(t) ? lista([ponto]) : a.from(t) : a[k] });
  }, [COLETAS, PONTO]);
  await page.goto(`${BASE}/pages/${pagina}.html`);
}

test('a data diz a campanha: quatro por ano, duas por período', () => {
  const nome = d => { const c = aCampanhaDaData(d); return `${c.nome} · ${c.rotulo} · ${c.ordem}` };
  expect(nome('2026-03-10')).toBe('mar/2026 · 19º período, 1ª campanha · primeira');
  expect(nome('2026-06-10')).toBe('jun/2026 · 19º período, 2ª campanha · segunda');
  expect(nome('2026-09-10')).toBe('set/2026 · 20º período, 1ª campanha · terceira');
  expect(nome('2026-12-26')).toBe('dez/2026 · 20º período, 2ª campanha · quarta');
  expect(nome('2027-01-08')).toBe('dez/2026 · 20º período, 2ª campanha · quarta');   // coleta que atrasou para janeiro
});

test('mapa abre na última campanha com coleta e diz que a avaliação é parcial', async ({ page }) => {
  await abrir(page, 'agua-mapa');
  await expect(page.locator('#amapa-tl-label')).toHaveText('dez/2026');
  await expect(page.locator('#amapa-tl-periodo')).toHaveText('20º período, 2ª campanha');
  await expect(page.locator('#amapa-tl-slider')).toHaveAttribute('max', '2');
  await page.evaluate(() => abrirGaveta('p1'));
  const corpo = page.locator('#ag-corpo');
  await expect(corpo).toContainText('3 de 6 avaliados');
  await expect(corpo).toContainText('Sem violação no que foi medido');
  await expect(corpo).toContainText('Aguardando laudo');
  await expect(corpo).not.toContainText('Conforme');
  await expect(corpo).toContainText('0,025');     // saía 0,03
  await expect(corpo).toContainText('< 1');       // saía 0,5, que ninguém mediu
  await expect(corpo).toContainText('jun/2026');
});

test('painel: parcial fica fora do percentual de conformes', async ({ page }) => {
  await abrir(page, 'agua-relatorios');
  const card = page.locator('.adash-card', { hasText: 'coletas com resultado' });
  await expect(card).toContainText('1 conforme');
  await expect(card).toContainText('1 com violação');
  await expect(card).toContainText('1 com avaliação parcial');
  await expect(card.locator('svg').first()).toHaveAttribute('aria-label', 'de 2 coletas com resultado: 50%');
  await expect(page.locator('#adash-campanha option')).toHaveText([/período/i, /^dez\/2026/, /^set\/2026/, /^jun\/2026/]);
});

test('ficha em PDF leva o mesmo texto da tela', async ({ page }) => {
  test.setTimeout(60_000);
  await abrir(page, 'agua-relatorios');
  await page.waitForFunction(() => typeof aguaRelMontarPdfColeta === 'function');
  const b64 = await page.evaluate(async c => (await aguaRelMontarPdfColeta(c, { secretaria: 'Secretaria', siglaSecr: 'SEMA-AC', diretoria: 'Diretoria', departamento: 'Departamento', logoGoverno: null, logoSecr: null }, 'T-1')).output('datauristring').split(',')[1], PARCIAL);
  const parser = new (require('pdf-parse').PDFParse)({ data: Buffer.from(b64, 'base64') });
  const { text: texto } = await parser.getText();
  await parser.destroy();
  for (const t of ['dez/2026', '20º período, 2ª campanha', '3 de 6 avaliados', 'Aguardando laudo', '0,025', '< 1']) expect(texto).toContain(t);
  expect(texto).not.toContain('Completo');
});
