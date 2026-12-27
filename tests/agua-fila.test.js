// ── SIGUC Qualidade da Água · Conferência e Lançar Laudos em colunas ──
// Executar: npx playwright test tests/agua-fila.test.js
// O que é da lista e do lugar da ficha (js/agua-fila.js, js/lista-detalhe.js). As regras de lançar e conferir estão em
// agua-mesa-lancamento.test.js; os filtros, em agua-conferencia-filtros.test.js. Página real com banco falso.
const { test, expect } = require('@playwright/test');
const { coleta, abrirMesa, confirmarSenha, navegador } = require('./fixtures/agua-mesa.js');
const textosRuins = require('./fixtures/contraste.js');
test.use(navegador);

const HOJE = '2026-12-27T12:00:00-05:00';
const PONTOS = [['A', 'Xapuri', '2026-11-10'], ['B', 'Brasiléia', '2026-12-02'], ['C', 'Rio Branco', '2026-12-20'], ['D', 'Jordão', '2026-12-21']];
const TELAS = {
  'agua-laudos': { id: 'lz', status: 'aguardando_lab', salvar: '#fi-salvar', extra: {} },
  'agua-conferencia': { id: 'ag', status: 'quarentena', salvar: '#fi-manter', extra: { quarentena_motivo: 'pH fora da escala' } },
};
const doStatus = (pagina, mais = {}) => PONTOS.map(([id, p, d]) => coleta(id, p, d, { status: TELAS[pagina].status, ...TELAS[pagina].extra, ...mais }));
const abrir = (page, pagina, o = {}) => abrirMesa(page, pagina, { hoje: HOJE, coletas: doStatus(pagina), ...o });
const nome = page => page.locator('.imt-det .imt-cab-tit');
const linhas = (page, t) => page.locator(`#${t.id}-grupos .imt-linha`);

for (const [pagina, t] of Object.entries(TELAS)) {
  test(`${pagina}: abre na primeira da lista, um botão amarelo só, e nenhum na lista`, async ({ page }) => {
    await abrir(page, pagina);
    await expect(linhas(page, t)).toHaveCount(4);
    const primeira = await linhas(page, t).first().locator('.imt-tit').innerText();
    await expect(nome(page)).toContainText(primeira);
    await expect(linhas(page, t).first()).toHaveClass(/sel/);
    await expect(page.locator('.imt-vaga #fi-form')).toBeVisible();
    await expect(page.locator('.imt-btn-ouro:visible')).toHaveCount(1);
    await expect(page.locator(`#${t.id}-grupos .imt-btn-ouro`)).toHaveCount(0);
    expect(await page.evaluate(() => location.search)).toBe('');                    // abriu sozinha: o endereço não muda
    // os botões do pé ficam à vista sem rolar, no alto da página e no meio da lista
    for (const y of [0, 200]) {
      await page.evaluate(y => scrollTo(0, y), y);
      const b = await page.locator(t.salvar).boundingBox();
      expect(b.y + b.height).toBeLessThanOrEqual(720);
    }
  });

  test(`${pagina}: salvar passa para a seguinte, tira da fila e mantém o filtro`, async ({ page }) => {
    await abrir(page, pagina);
    await page.locator(`#${t.id} [data-imt="filtros-abrir"]`).click();
    await page.selectOption(`#${t.id}-sel-rio`, 'Rio Acre');
    await expect(linhas(page, t)).toHaveCount(3);
    const nomes = await page.locator(`#${t.id}-grupos .imt-tit`).allInnerTexts();
    await linhas(page, t).nth(1).locator('.imt-abre').click();
    await expect(nome(page)).toContainText(nomes[1]);
    await expect(page).toHaveURL(new RegExp('rio=Rio\\+Acre&coleta='));             // a escolhida pela pessoa vai no endereço
    await page.fill('#fi-f-dbo', '2');
    await page.click('#fi-salvar');
    await confirmarSenha(page);
    await expect(nome(page)).toContainText(nomes[2]);
    await expect(linhas(page, t)).toHaveCount(2);
    await expect(page.locator(`#${t.id}-total`)).toHaveText('3');
    await expect(page.locator(`#${t.id}-sel-rio`)).toHaveValue('Rio Acre');
    await expect(linhas(page, t).nth(1).locator('.imt-abre')).toBeFocused();        // o teclado segue na lista
    await expect(page).not.toHaveURL(/coleta=/);
  });

  test(`${pagina}: salvar em Tela cheia volta à lista, já na seguinte`, async ({ page }) => {
    await abrir(page, pagina);
    const segunda = await page.locator(`#${t.id}-grupos .imt-tit`).nth(1).innerText();
    await page.getByRole('button', { name: 'Tela cheia' }).click();
    await page.fill('#fi-f-dbo', '2');
    await page.click('#fi-salvar');
    await confirmarSenha(page);
    await expect(page.locator('.imt-vaga #fi-form')).toBeVisible();
    await expect(nome(page)).toContainText(segunda);
    await expect(page.getByRole('button', { name: 'Tela cheia' })).toBeVisible();
  });

  test(`${pagina}: salvar a última esvazia a fila, sem reabrir a que acabou de sair`, async ({ page }) => {
    await abrir(page, pagina, { coletas: doStatus(pagina).slice(0, 1) });
    await page.evaluate(() => { const f = _fichaBuscar; window.__abriu = 0; _fichaBuscar = id => { window.__abriu++; return f(id) } });
    await page.fill('#fi-f-dbo', '2');
    await page.click('#fi-salvar');
    await confirmarSenha(page);
    await expect(page.locator(`#${t.id}-grupos`)).toContainText('Nenhuma coleta esperando');
    await expect(page.locator('.imt-det')).toBeHidden();
    expect(await page.evaluate(() => window.__abriu)).toBe(0);
  });

  test(`${pagina}: excluir não troca a ficha enquanto dá para desfazer`, async ({ page }) => {
    await abrir(page, pagina);
    await expect(page.locator('#fi-form')).toBeVisible();
    const antes = await nome(page).innerText();
    await page.click('#fi-excluir');
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
    await page.evaluate(() => { const x = window.__bd.coletas.find(c => c.id === _ficha.id); window.__tirada = window.__bd.coletas.splice(window.__bd.coletas.indexOf(x), 1)[0] });
    await confirmarSenha(page, 'coleta repetida, a certa é a outra');
    await expect(linhas(page, t)).toHaveCount(3);                                    // a lista já atualizou
    await expect(page.locator('#fi-desfazer')).toBeVisible();
    await expect(nome(page)).toHaveText(antes);
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(page.locator('#fi-form')).toBeVisible();
    await expect(nome(page)).not.toHaveText(antes);
  });

  test(`${pagina}: link com a coleta abre nela, mesmo fora da lista; clicar na que já está aberta não recarrega`, async ({ page }) => {
    await abrir(page, pagina, { busca: '?coleta=X', coletas: [...doStatus(pagina), coleta('X', 'Feijó', '2026-10-01', { status: 'completo', dbo: 2 })] });
    await expect(nome(page)).toHaveText('Feijó · Rio Envira');
    await expect(page.locator('#fi-corrigir')).toHaveClass(/imt-btn-ouro/);
    await expect(page.locator(`#${t.id}-grupos .imt-linha.sel`)).toHaveCount(0);
    await linhas(page, t).first().locator('.imt-abre').click();
    await expect(page.locator(t.salvar)).toBeVisible();
    await page.fill('#fi-f-dbo', '7');
    await linhas(page, t).first().locator('.imt-abre').click();
    await expect(page.locator('#fi-f-dbo')).toHaveValue('7');
    await expect(page.locator('.jan-dialogo')).toHaveCount(0);
  });

  test(`${pagina}: a lista que não carrega diz isso; e, se só a atualização falha, a ficha fica`, async ({ page }) => {
    const tabela = pagina === 'agua-laudos' ? 'vw_agua_coletas_detalhe' : 'agua_coletas';
    await abrir(page, pagina, { semRede: [tabela] });
    await expect(page.getByText('As coletas não carregaram.')).toBeVisible();
    await page.evaluate(() => { window.__bd.semRede = [] });
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(linhas(page, t)).toHaveCount(4);
    await page.fill('#fi-f-dbo', '7');
    await page.evaluate(tabela => { window.__bd.semRede = [tabela]; return aguaFilaCarregar() }, tabela);
    await expect(page.getByText('A lista não atualizou')).toBeVisible();
    await expect(page.locator('#fi-f-dbo')).toHaveValue('7');
  });

  test(`${pagina}: com a gaveta da Ajuda aberta, clicar na coleta mostra a ficha`, async ({ page }) => {
    await abrir(page, pagina);
    await expect(page.locator('.imt-vaga #fi-form')).toBeVisible();
    await page.locator('#topbar-guia').click();                                      // a área encolhe e a coluna some
    await expect(page.locator('#fi-form')).toBeHidden();
    await linhas(page, t).first().locator('.imt-abre').click();
    await expect(page.locator('.imt-gaveta.aberta #fi-form')).toBeVisible();
  });

  for (const tema of ['claro', 'escuro']) for (const [largura, altura] of [[1366, 768], [360, 760]]) test(`${pagina}: contraste, letra, toque e largura a ${largura} px no tema ${tema}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, pagina, { tema, coletas: doStatus(pagina, { faltas_motivos: { gps: 'sem_sinal' }, od: 6, turbidez: 40, iqa: 60, iqa_faixa: 'Boa', quarentena_motivo: 'pH 12 fora da escala | OD acima da saturação' }) });
    await expect(linhas(page, t)).toHaveCount(4);
    await page.locator(`#${t.id} [data-imt="filtros-abrir"]`).click();
    await page.waitForTimeout(300);
    const semRolar = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const pequenos = (sel, min) => page.locator(sel).evaluateAll((l, min) => l.filter(b => b.offsetParent && Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height) < min).map(b => (b.textContent.trim() || b.getAttribute('aria-label')) + ' ' + Math.round(b.getBoundingClientRect().height)), min);
    expect(await textosRuins(page, `#${t.id}-fila *, .imt-alto *`)).toEqual([]);
    expect(await semRolar()).toBeLessThanOrEqual(0);
    if (largura > 500) return;
    expect(await pequenos(`#${t.id}-fila button, .imt-modo`, 44)).toEqual([]);
    await page.locator(`#${t.id} [data-imt="filtros-abrir"]`).click();
    await linhas(page, t).first().locator('.imt-abre').click();
    await expect(page.locator('#fi-form')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await textosRuins(page, '.imt-det *')).toEqual([]);
    expect(await pequenos('.imt-det .modal-footer button, .imt-fechar', 44)).toEqual([]);
    expect(await semRolar()).toBeLessThanOrEqual(0);
  });
}

test('laudos: separados pelo tempo de espera, a mais antiga primeiro', async ({ page }) => {
  await abrir(page, 'agua-laudos');
  await expect(page.locator('#lz-grupos .imt-grupo-h')).toHaveText([/Mais de 30 dias\s*1/, /De 16 a 30 dias\s*1/, /Até 15 dias\s*2/]);
  await expect(page.locator('#lz-grupos .imt-linha').first()).toContainText('47 dias esperando');
});

test('laudos sem fila: os botões continuam, e o QR abre uma coleta já lançada', async ({ page }) => {
  await abrir(page, 'agua-laudos', { coletas: [coleta('X', 'Feijó', '2026-10-01', { status: 'completo', dbo: 2 })] });
  await expect(page.locator('#lz-grupos')).toContainText('Nenhuma coleta esperando laudo.');
  await expect(page.locator('#lz-btn-lote')).toBeVisible();
  await page.evaluate(() => { qrScannerAbrir = async () => 'COL-2026-X'; return lzEscanearQR() });
  await expect(page.getByText('Esta coleta já saiu da fila: completa.')).toBeVisible();
  await expect(page.locator('.imt-gaveta.aberta .imt-cab-tit')).toHaveText('Feijó · Rio Envira');
  await page.locator('.imt-fechar').click();
  await expect(page.locator('.imt-det')).toBeHidden();
});

test('laudos: quem só visualiza vê a fila e a ficha, sem nenhum botão de gravar', async ({ page }) => {
  await abrir(page, 'agua-laudos', { nivel: 'visualizar' });
  await expect(page.locator('#fi-laboratorio')).toBeDisabled();
  await expect(page.locator('#lz-btn-lote, #fi-salvar, #fi-excluir')).toHaveCount(0);
  await expect(page.locator('#fi-pe')).toBeHidden();
});
