// ── SIGUC Qualidade da Água · Campanha rio por rio e laudos em lote ──
// Executar: npx playwright test tests/agua-campanha-mesa.test.js
const { test, expect } = require('@playwright/test');
const fs = require('node:fs'), path = require('node:path');
const { PONTOS, coleta, abrirMesa, confirmarSenha, navegador } = require('./fixtures/agua-mesa.js');
test.use(navegador);

const HOJE = '2026-12-26T12:00:00-05:00', completa = { status: 'completo', iqa: 67.4, iqa_faixa: 'Boa' };
const COLETAS = [
  coleta('1', 'Assis Brasil', '2026-12-08', completa), coleta('2', 'Xapuri', '2026-12-09', { status: 'quarentena' }), coleta('3', 'Rio Branco', '2026-12-23'), coleta('4', 'Manoel Urbano', '2026-11-20'),
  coleta('5', 'Assis Brasil', '2025-12-05', { ...completa, iqa: 60 }), coleta('6', 'Assis Brasil', '2026-03-05', { ...completa, iqa: 30, iqa_faixa: 'Ruim' }), coleta('7', 'Brasiléia', '2027-01-10', completa),
];
const DEZ = { id: 'k', ano: 2026, ordem: 'quarta', mes: '2026-12-01', nome: 'dez/2026', rotulo: '20º período, 2ª campanha', data_inicio: '2026-12-07', data_fim: '2026-12-20', pontos_previstos: PONTOS.filter(p => p.nome !== 'Feijó').map(p => p.id) };
const abrir = (page, o = {}) => abrirMesa(page, 'agua-campanha', { hoje: HOJE, coletas: COLETAS, campanhas: [DEZ], ...o });
const ponto = (page, nome) => page.locator('.cpn-ponto', { has: page.getByText(nome, { exact: true }) });

test('abre na campanha de hoje, com cada ponto na sua situação e na ordem do rio', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#cp-nome')).toHaveText('Dezembro de 2026');
  await expect(page.locator('#cp-prazo')).toHaveText('Campo de 07/12/2026 até 20/12/2026. Terminou há 6 dias, com 11 pontos por coletar.');
  await expect(page.locator('.cpn-conta')).toHaveText(['2 completos', '1 em conferência', '2 no laboratório', '11 a coletar']);
  const acre = page.locator('.cpn-rio').first();
  await expect(acre.locator('h2')).toHaveText('Rio Acre');
  await expect(acre.locator('strong')).toHaveText(['Assis Brasil', 'Brasiléia', 'Xapuri', 'Rio Branco', 'Porto Acre']);     // cabeceira → foz
  await expect(page.locator('.cpn-rio').nth(2).locator('strong')).toHaveText(['Santa Rosa do Purus', 'Manoel Urbano']);   // sem altitude cadastrada: vale o código da ANA
  for (const [nome, txt, atraso] of [['Assis Brasil', 'IQA 67,4 · Boa', 0], ['Xapuri', 'em conferência', 0], ['Rio Branco', 'no laboratório há 3 dias', 0], ['Porto Acre', 'atrasado 6 dias', 1],
    ['Manoel Urbano', 'no laboratório há 36 dias', 1], ['Feijó', 'não previsto', 0], ['Brasiléia', 'IQA 67,4 · Boa', 0]]) {   // coleta de janeiro ainda é de dezembro
    await expect(ponto(page, nome), nome).toContainText(txt);
    await expect(ponto(page, nome).locator('.atraso'), nome).toHaveCount(atraso);
  }
  await expect(page.locator('a.cpn-conta').nth(1)).toHaveAttribute('href', 'agua-laudos.html?campanha=2026-12-01');
});

test('compara com a mesma época, nunca com a campanha anterior', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#cp-ep-titulo')).toHaveText('Dezembro em outros anos');
  await expect(page.locator('#cp-epoca th')).toHaveText(['Ponto', 'dez/2026', 'dez/2025', 'Desde 2025']);
  const linha = page.locator('#cp-epoca tr', { hasText: 'Assis Brasil' });
  await expect(linha.locator('td')).toHaveText(['Assis Brasil', '67,4Boa', '60,0Boa', 'subiu 7,4']);                        // os 30,0 de março não entram
});

test('troca de campanha pelo endereço, pelo seletor e pelas setas; o link guarda a escolha', async ({ page }) => {
  await abrir(page, { busca: '?campanha=2027-03-01' });
  await expect(page.locator('#cp-nome')).toHaveText('Março de 2027');
  await expect(page.locator('#cp-prazo')).toContainText('Sem datas de campo definidas. Coletas até 20/05/2027 entram nesta campanha.');
  await expect(page.locator('.cpn-conta').last()).toHaveText('17 a coletar');
  await page.click('#cp-antes');
  await expect(page.locator('#cp-nome')).toHaveText('Dezembro de 2026');
  await expect(page).toHaveURL(/campanha=2026-12-01/);
});

test('clicar no ponto abre a ficha; ponto sem coleta não é botão', async ({ page }) => {
  await abrir(page);
  await expect(ponto(page, 'Porto Acre').locator('button')).toHaveCount(0);
  await ponto(page, 'Rio Branco').locator('button').click();
  await expect(page.locator('#fi-titulo')).toHaveText('Rio Branco · Rio Acre');
  await expect(page.locator('#fi-salvar')).toHaveText('Salvar laudo');
});

test('abre a coleta pelo código, de qualquer campanha', async ({ page }) => {
  await abrir(page);
  await page.fill('#cp-codigo', 'col-2026-99');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Nenhuma coleta com o código col-2026-99.')).toBeVisible();
  await page.fill('#cp-codigo', 'col-2026-6');
  await page.keyboard.press('Enter');
  await expect(page.locator('#fi-sub')).toContainText('mar/2026');
});

test('datas e pontos previstos: só o que mudou de ideia, e o recado do banco aparece', async ({ page }) => {
  await abrir(page);
  await page.click('#cp-editar');
  await expect(page.locator('#cp-inicio')).toHaveAttribute('min', '2026-11-16');
  await expect(page.locator('#cp-fim')).toHaveAttribute('max', '2027-01-31');
  await expect(page.getByLabel('Feijó')).not.toBeChecked();
  await page.evaluate(() => { window.__bd.erros.agua_campanha_salvar = ['agua: O fim vem antes do começo.'] });
  await page.fill('#cp-fim', '2026-12-28');
  await page.click('#cp-salvar');
  await expect(page.getByText('O fim vem antes do começo.')).toBeVisible();
  await expect(page.getByText('agua: O fim')).toHaveCount(0);
  await page.getByLabel('Feijó').check();
  await page.click('#cp-salvar');
  await expect(page.locator('#modal-camp')).not.toHaveClass(/aberto/);
  const [, args] = await page.evaluate(() => window.__bd.rpc.at(-1));
  expect(args).toEqual({ p_ano: 2026, p_ordem: 'quarta', p_inicio: '2026-12-07', p_fim: '2026-12-28', p_pontos: null, p_observacoes: null });   // todos marcados = todos os ativos
  await expect(page.locator('#cp-prazo')).toContainText('Faltam 2 dias.');
  await expect(ponto(page, 'Porto Acre')).toContainText('a coletar');
  await expect(ponto(page, 'Feijó')).toContainText('a coletar');
});

test('quem só vê não tem o botão de datas', async ({ page }) => {
  await abrir(page, { nivel: 'visualizar' });
  await expect(page.locator('.cpn-conta').first()).toBeVisible();
  await expect(page.locator('#cp-editar')).toHaveCount(0);
});

for (const [w, tema] of [[1366, 'claro'], [1366, 'escuro'], [360, 'claro'], [360, 'escuro']]) test(`contraste, toque e largura — ${w}px ${tema}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, { tema });
  await page.waitForSelector('.cpn-cel');
  const ruim = () => page.evaluate(() => {
    const rgb = c => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data] };
    const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    const saida = [], alvo = document.querySelector('.modal-overlay.aberto') || document.querySelector('.main-content .fade-in');
    for (const el of alvo.querySelectorAll('*')) {
      if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !el.getClientRects().length || el.closest('[disabled], option')) continue;
      let f = el, fundo = [0, 0, 0, 0];
      while (f && fundo[3] < 255) { const c = rgb(getComputedStyle(f).backgroundColor); if (c[3] > 200) fundo = c; f = f.parentElement }
      const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(fundo)].sort((x, y) => y - x), r = (a + .05) / (b + .05), px = parseFloat(getComputedStyle(el).fontSize);
      if (r < 4.4) saida.push(`${el.className || el.tagName} "${el.textContent.trim().slice(0, 25)}" ${r.toFixed(1)}`);
      if (px < 11) saida.push(`letra ${px}px "${el.textContent.trim().slice(0, 25)}"`);
    }
    for (const b of alvo.querySelectorAll('button, a, select')) { const r = b.getBoundingClientRect(); if (r.width && Math.min(r.width, r.height) < 24) saida.push(`toque ${b.id || b.className} ${Math.round(r.width)}x${Math.round(r.height)}`) }
    if (document.documentElement.scrollWidth > innerWidth) saida.push('rola de lado');
    return [...new Set(saida)];
  });
  expect(await ruim()).toEqual([]);
  await ponto(page, 'Xapuri').locator('button').click();
  await page.waitForSelector('#fi-salvar');
  expect(await ruim()).toEqual([]);
});

// ── Lote ──
const lote = (page, o) => abrirMesa(page, 'agua-laudos', { hoje: HOJE, coletas: [coleta('A', 'Senador Guiomard', '2025-09-15'), coleta('B', 'Santa Rosa do Purus', '2025-09-24'), coleta('C', 'Xapuri', '2025-09-15')], ...o });

test('sugestão da coleta de cada página: a que confere escolhe primeiro, e nenhuma coleta serve a duas páginas', async ({ page }) => {
  await lote(page);
  await expect(page.locator('#lz-grupos .imt-linha')).toHaveCount(3);
  const r = await page.evaluate(() => aguaLaudoSugerir([
    { pagina: 1, lido: { data_coleta: 'xx', procedencia: 'Rio Iquiri / Senador Guiomard' } },            // data ilegível
    { pagina: 2, lido: { data_coleta: '15/09/2025', procedencia: 'Rio Iquiri / Senador Guiomard' } },    // confere
    { pagina: 3, lido: { data_coleta: '15/09/2025', procedencia: 'Rio Acre / Brasiléia' } },             // ninguém espera
    { pagina: 4, lido: { data_coleta: '', procedencia: 'Rio Acre / Xapuri' } },                          // única possível
  ], AQF.lista, window.__bd.tabelas.agua_pontos_coleta).map(f => [f.sugerida, f.nivel]));
  expect(r).toEqual([[null, null], ['A', 'confere'], [null, null], ['C', 'nao_confirmado']]);
});

test('PDF de verdade com dois laudos: acha as coletas, abre um depois do outro e grava só a página de cada uma', async ({ page }) => {
  test.setTimeout(180000);
  const { PDFDocument } = require('../js/vendor/pdf-lib-1.17.1.min.js');
  const doc = await PDFDocument.create();
  for (const n of [2, 1]) doc.addPage((await doc.copyPages(await PDFDocument.load(fs.readFileSync(path.join(__dirname, `fixtures/laudos/laudo-ficticio-${n}.pdf`))), [0]))[0]);
  const { gabarito } = require('./fixtures/agua-gabarito-quilab.js');
  await lote(page, { gabarito });
  await page.click('#lz-btn-lote');
  await expect(page.locator('#lt-lab')).toHaveValue('lab');
  await page.setInputFiles('#lt-arquivos', { name: 'laudos.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) });
  await expect(page.locator('.aq-lote-lin select')).toHaveCount(2, { timeout: 90000 });
  await expect(page.locator('.aq-lote-lin select').nth(0)).toHaveValue('B');
  await expect(page.locator('.aq-lote-lin select').nth(1)).toHaveValue('A');
  await page.click('#lt-comecar');

  await expect(page.locator('#fi-titulo')).toHaveText('Santa Rosa do Purus · Rio Purus');
  await expect(page.locator('#fi-andar')).toContainText('Laudo 1 de 2');
  await expect(page.locator('#fi-leitura')).toContainText('conferir', { timeout: 90000 });
  while (await page.locator('.aq-campo.conferir').count()) await page.locator('.aq-campo.conferir input').first().press('Enter');
  await expect(page.locator('#fi-salvar')).toHaveText('Salvar e abrir o próximo');
  await page.click('#fi-salvar');
  await confirmarSenha(page);

  await expect(page.locator('#fi-titulo')).toHaveText('Senador Guiomard · Rio Iquiri', { timeout: 20000 });
  await expect(page.locator('#fi-salvar')).toHaveText('Salvar laudo');
  await page.click('#fi-depois');
  await page.getByRole('button', { name: 'Deixar para depois' }).last().click();
  await expect(page.locator('#fi-andar')).not.toContainText('Laudo');       // acabou o lote: volta à fila, na coleta seguinte
  await expect(page.locator('#lz-grupos .imt-linha.sel')).toContainText('Xapuri');
  const bd = await page.evaluate(() => ({ gravou: window.__bd.gravou, subiu: window.__bd.subiu }));
  expect(bd.gravou).toHaveLength(1);
  expect(bd.gravou[0]).toMatchObject({ p_id: 'B', p_campos: { status: 'completo', laudo_arquivo: { nome: 'laudos (página 1).pdf' } } });
  expect(bd.subiu[0]).toMatch(/^B\/[0-9a-f]{64}\.pdf$/);
});

test('fila vazia e laboratório sem modelo dizem o que fazer', async ({ page }) => {
  await lote(page, { gabarito: null });
  await page.click('#lz-btn-lote');
  await expect(page.locator('#lt-lab')).toHaveValue('lab');
  await page.setInputFiles('#lt-arquivos', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(page.locator('#lt-status')).toContainText('não tem modelo de leitura');
  await expect(page.locator('#lt-comecar')).toBeDisabled();
});

test('filtros da fila e da conferência ficam no endereço', async ({ page }) => {
  await lote(page, { busca: '?q=xapuri' });
  await expect(page.locator('#lz-grupos .imt-linha')).toHaveCount(1);
  await page.fill('#lz-busca', 'guiomard');
  await expect(page).toHaveURL(/q=guiomard/);
  await abrirMesa(page, 'agua-conferencia', { busca: '?rio=Rio+Acre', coletas: COLETAS.map(c => ({ ...c, status: 'quarentena' })) });
  await expect(page.locator('#ag-sel-rio')).toHaveValue('Rio Acre');
  await expect(page.locator('#ag [data-imt="filtros-abrir"]')).toHaveText('Filtros (1)');
  const n = await page.locator('#ag-grupos .imt-linha').count();
  await expect(page.locator('#ag-recorte')).toContainText(`${n} de ${COLETAS.length}`);
});

test('aba do cadastro de pontos também vai no endereço', async ({ page }) => {
  await abrirMesa(page, 'agua-pontos', { coletas: [], busca: '#labs' });
  await expect(page.locator('#tab-labs')).toHaveAttribute('aria-selected', 'true');
  await page.click('#tab-equip');
  await expect(page).toHaveURL(/#equip$/);
});
