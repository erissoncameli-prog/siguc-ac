// ── SIGUC Qualidade da Água · filtros da tela de conferência ────
// Executar: npx playwright test tests/agua-conferencia-filtros.test.js
//
// A conferência lista mais de 200 coletas. O QUE ESTE TESTE TRAVA, na página real com banco falso:
// 1. Os filtros COMBINAM entre si e com a busca: nunca um substitui o outro.
// 2. Cada filtro só oferece o que EXISTE na lista, e o número ao lado é o que aparece depois da escolha.
// 3. O tipo de problema é DERIVADO por palavra-chave. Motivo desconhecido vira "Outro motivo" e a linha continua à vista:
//    sumir com linha por falta de rótulo seria perder trabalho de conferência.
// 4. Lista vazia por FILTRO diz outra coisa que lista zerada.
// 5. Coleta excluída não aparece (a tela lê a tabela, não a view que já filtra: migration 355).
const { test, expect } = require('@playwright/test');
const { coleta, abrirMesa, navegador } = require('./fixtures/agua-mesa.js');
test.use(navegador);

// Os motivos são os da migration 253: a frase traz o valor medido, por isso o tipo é derivado.
const c = (id, linha, ponto, dia, motivo, extra = {}) => {
  const x = coleta(id, ponto, dia, { status: 'quarentena', linha_origem_planilha: linha, codigo_amostra: `COL-${dia.slice(0, 4)}-${id}`, quarentena_motivo: motivo, ...extra });
  x.agua_pontos_coleta.bacia = x.ponto_rio === 'Rio Juruá' ? 'Juruá' : 'Purus';
  return x;
};
const COLETAS = [
  c('0001', 11, 'Rio Branco', '2021-03-10', 'Sólidos em suspensão preenchidos (0.321 mg/L) — incoerente com a mediana da série; suspeita de mistura de unidade g/L×mg/L.'),
  c('0002', 12, 'Xapuri', '2021-09-10', 'OD 27.0 mg/L muito acima da saturação calculada. | Sólidos em suspensão preenchidos (0.1 mg/L).'),
  c('0003', 13, 'Santa Rosa do Purus', '2022-04-01', 'Ano da campanha (2022) diverge em mais de 1 ano da data da coleta.', { laudo_url: 'http://x/storage/v1/object/public/agua-laudos/A/1.pdf' }),
  c('0004', 14, 'Cruzeiro do Sul', '2022-10-01', 'Motivo que nenhuma palavra-chave conhece.'),
  c('0005', null, 'Feijó', '2022-10-02', 'Devolvida à conferência: o pH do laudo novo é outro'),
];
const EXCLUIDA = c('0016', 99, 'Brasiléia', '2026-08-15', 'Coleta de teste', { excluido_em: '2026-10-03T00:00:00Z' });

async function abrir(page, o = {}) {
  await abrirMesa(page, 'agua-conferencia', { coletas: [...COLETAS, EXCLUIDA], ...o });
  await expect(page.locator('#ag-grupos .imt-linha').first()).toBeVisible();
}
const filtros = page => page.locator('#ag [data-imt="filtros-abrir"]');
const pontos = page => page.locator('#ag-grupos .imt-tit');
const opcoes = (page, k) => page.locator(`#ag-sel-${k} option`).allInnerTexts();
const tipo = (page, nome) => page.locator('#ag-filtros .imt-op', { hasText: nome });

test('cada filtro só tem o que existe na lista, com a contagem; a excluída fica fora', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#ag-total')).toHaveText('5');
  await expect(page.locator('#ag-grupos')).not.toContainText('COL-2026-0016');
  await filtros(page).click();
  expect(await opcoes(page, 'ano')).toEqual(['Todos os anos', '2022 (3)', '2021 (2)']);          // mais recente primeiro
  expect(await opcoes(page, 'bacia')).toEqual(['Todas as bacias', 'Juruá (1)', 'Purus (4)']);
  expect(await opcoes(page, 'rio')).toEqual(['Todos os rios', 'Rio Acre (2)', 'Rio Envira (1)', 'Rio Juruá (1)', 'Rio Purus (1)']);
  expect(await opcoes(page, 'municipio')).toHaveLength(6);
  expect(await opcoes(page, 'ponto')).toHaveLength(6);
  expect((await opcoes(page, 'campanha'))[1]).toBe('set/2022 · 12º período, 1ª campanha (2)');
});

test('por campanha, da mais nova para a mais antiga; dentro dela, na ordem da planilha', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#ag-grupos .imt-grupo-h')).toHaveText([/^set\/2022\s*2$/, /^mar\/2022\s*1$/, /^set\/2021\s*1$/, /^mar\/2021\s*1$/]);
  await expect(pontos(page)).toHaveText(['Cruzeiro do Sul', 'Feijó', 'Santa Rosa do Purus', 'Xapuri', 'Rio Branco']);   // sem linha na planilha vem depois
});

test('filtros combinam entre si e com a busca; número = linhas depois da escolha', async ({ page }) => {
  await abrir(page);
  await filtros(page).click();
  await page.selectOption('#ag-sel-rio', 'Rio Acre');
  await expect(pontos(page)).toHaveText(['Xapuri', 'Rio Branco']);
  await expect(filtros(page)).toHaveText('Filtros (1)');
  await expect(page.locator('#ag-recorte')).toContainText('2 de 5');
  expect(await opcoes(page, 'ano')).toEqual(['Todos os anos', '2021 (2)']);                       // conta dentro do rio escolhido
  await page.selectOption('#ag-sel-campanha', '2021-09-01');
  await expect(pontos(page)).toHaveText(['Xapuri']);
  await page.fill('#ag-busca', 'rio branco');                                                     // se contradizem: vazio, não "um vence"
  await expect(page.locator('#ag-grupos')).toContainText('Nenhuma coleta com esses filtros.');
  await expect(page.locator('#ag-grupos')).not.toContainText('Nenhuma coleta esperando');
  await page.locator('#ag-grupos').getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(pontos(page)).toHaveCount(5);
  await expect(page.locator('#ag-busca')).toHaveValue('');
  await expect(page.locator('#ag-recorte')).toBeEmpty();
});

test('busca acha por ponto, código e linha da planilha, sem acento', async ({ page }) => {
  await abrir(page);
  for (const [q, achou] of [['feijo', 'Feijó'], ['col-2022-0004', 'Cruzeiro do Sul'], ['13', 'Santa Rosa do Purus']]) {
    await page.fill('#ag-busca', q);
    await expect(pontos(page).first(), q).toHaveText(achou);
  }
});

test('tipo de problema: coleta com dois responde aos dois; desconhecido vira "Outro motivo"; devolvida não se confunde com o que a pessoa escreveu', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('#ag-grupos .imt-linha', { hasText: 'Xapuri' })).toContainText('2 problemas');
  await filtros(page).click();
  for (const [nome, quais] of [['Sólidos em suspensão', ['Xapuri', 'Rio Branco']], ['OD acima', ['Xapuri']], ['Ano da campanha', ['Santa Rosa do Purus']], ['Outro motivo', ['Cruzeiro do Sul']], ['Devolvida à conferência', ['Feijó']]]) {
    await expect(tipo(page, nome).locator('.imt-n')).toHaveText(String(quais.length));
    await tipo(page, nome).click();
    await expect(pontos(page)).toHaveText(quais);
    await tipo(page, nome).click();
  }
  await expect(tipo(page, 'pH')).toHaveCount(0);                                                   // "pH" está no texto da devolução
  await expect(tipo(page, 'Com o laudo guardado').locator('.imt-n')).toHaveText('1');
});

test('o endereço guarda os filtros; valor que não existe mais é ignorado', async ({ page }) => {
  await abrir(page, { busca: '?ano=2021&rio=Rio+que+n%C3%A3o+existe&motivo=solidos' });
  await expect(pontos(page)).toHaveText(['Xapuri', 'Rio Branco']);
  await expect(page).toHaveURL(/\?motivo=solidos&ano=2021$/);
  await page.fill('#ag-busca', 'xap');
  await expect(page).toHaveURL(/q=xap/);
});

test('conferência zerada: só a frase, e os Números continuam', async ({ page }) => {
  await abrirMesa(page, 'agua-conferencia', { coletas: [] });
  await expect(page.locator('#ag-grupos')).toHaveText('Nenhuma coleta esperando conferência.');
  await expect(page.locator('#ag-busca')).toBeHidden();
  await page.click('[data-modo="numeros"]');
  await expect(page.locator('#ag-kpis')).toContainText('Em quarentena');
});
