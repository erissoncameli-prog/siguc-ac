// ── SIGUC Qualidade da Água · a ficha da coleta não troca nem perde dado ──
// Executar: npx playwright test tests/agua-mesa-lancamento.test.js
// Página real com banco falso que guarda o que recebeu (tests/fixtures/agua-mesa.js). Boa parte nasceu de falhas da revisão de
// 26/12/2026: gravar na coleta errada, perder o que foi digitado, "0,35" recusado, "<1" virando 1, valor lido errado aceito em bloco.
const { test, expect } = require('@playwright/test');
const { coleta, abrirMesa, confirmarSenha, navegador, sha } = require('./fixtures/agua-mesa.js');
test.use(navegador);

const A = coleta('A', 'Xapuri', '2026-03-10', { laboratorio_id: 'lab-velho', laudo_url: 'http://x/storage/v1/object/public/agua-laudos/A/1.pdf', turbidez: 0.35, coliformes_termotolerantes: 0.5, censurados: { coliformes_termotolerantes: 1 } });
const B = coleta('B', 'Brasiléia', '2026-03-10', { faltas_motivos: { gps: 'sem_sinal', foto: 'chuva', medicao: 'sonda_defeito' } });
const arquivos = [
  { coleta_id: 'A', caminho: 'A/1.pdf', nome_original: 'Laudo corrigido.pdf', sha256: sha('certo'), enviado_em: '2026-12-26T15:00:00Z', usuarios: { nome_completo: 'Técnica de Teste' } },
  { coleta_id: 'A', caminho: 'A/0.pdf', nome_original: 'Laudo <b>1</b>.pdf', sha256: sha('original'), enviado_em: '2026-12-20T15:00:00Z', usuarios: null },
];
const TELAS = { 'agua-laudos': ['aguardando_lab', 'abrirLaudo', '#lz-grupos .imt-linha'], 'agua-conferencia': ['quarentena', 'abrirAg', '#ag-grupos .imt-linha'] };
const nome = page => page.locator('.imt-det .imt-cab-tit');                // na faixa verde da ficha
async function abrir(page, pagina, o = {}) {
  const [status, , lista] = TELAS[pagina];
  await abrirMesa(page, pagina, { coletas: [A, B].map(c => ({ ...c, status, ...o.extra })), arquivos, ...o });
  await expect(page.locator(lista)).toHaveCount(2);
}
const ficha = async (page, pagina, id) => { await page.evaluate(([f, id]) => window[f](id), [TELAS[pagina][1], id]); await expect(page.locator('#fi-form')).toBeVisible(); };
const gravou = page => page.evaluate(() => window.__bd.gravou);
const pdf = { name: 'laudo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') };
// Leitura do papel sem o leitor de verdade (esse tem teste próprio): valores e identidade escolhidos aqui.
const fingirLeitura = (page, campos, nivel = 'confere') => page.evaluate(([campos, nivel]) => {
  aguaLaudoFolha = async () => { const img = new Image(); img.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="140"/>'; await img.decode(); return { img, paginas: 1 } };
  aguaLaudoSepararPagina = async a => a;
  aguaLaudoProcessarPdf = async () => ({ campos: Object.fromEntries(Object.entries(campos).map(([k, valor]) => [k, { valor, confianca: 99, recorteDataURL: 'data:,' }])), dataRecebimento: '2026-03-12',
    identidade: { nivel, problemas: nivel === 'divergente' ? [{ campo: 'procedencia', tela: 'Xapuri · Rio Acre' }] : [], avisos: nivel === 'nao_confirmado' ? [{ campo: 'data_coleta', tela: '2026-03-10', motivo: 'ilegivel' }] : [], recortes: {} } });
}, [campos, nivel]);

test('o laudo vai para a coleta em que se clicou em salvar, e a ficha não troca no meio', async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null } });
  await fingirLeitura(page, {});
  await page.evaluate(() => { window.__bd.segurarUpload = new Promise(r => { window.__soltar = r }) });
  await ficha(page, 'agua-laudos', 'A');
  await page.setInputFiles('#fi-arquivo', pdf);
  await page.fill('#fi-f-dbo', '0,35');
  await page.click('#fi-salvar');
  await confirmarSenha(page);
  await expect.poll(() => page.evaluate(() => window.__bd.subiu.length)).toBe(1);

  await page.keyboard.press('Escape');
  await page.evaluate(() => { abrirLaudo('B') });
  await expect(page.getByText('Salvando, aguarde.')).toBeVisible();
  await expect(nome(page)).toHaveText('Xapuri · Rio Acre');

  await page.evaluate(() => window.__soltar());
  await expect(nome(page)).toHaveText('Brasiléia · Rio Acre');              // salvou: passa para a próxima da fila
  const [g] = await gravou(page);
  expect(g).toMatchObject({ p_id: 'A', p_versao: A.atualizado_em });
  expect(g.p_campos).toMatchObject({ dbo: 0.35, status: 'completo', origem_dados: { dbo: 'digitado' } });
  // só o que mudou; e o nome do arquivo é a impressão digital dele, registrada junto
  expect(Object.keys(g.p_campos).sort()).toEqual(['censurados', 'dbo', 'laudo_arquivo', 'laudo_url', 'origem_dados', 'quarentena_motivo', 'status']);
  expect(g.p_campos.laudo_url).toMatch(new RegExp(`/agua-laudos/A/${sha('%PDF')}\\.pdf$`));
  expect(g.p_campos.laudo_arquivo).toEqual({ sha256: sha('%PDF'), nome: 'laudo.pdf' });
});

test('senha uma vez por sessão, e motivo só ao mudar o que já estava gravado', async ({ page }) => {
  await abrir(page, 'agua-conferencia');
  await ficha(page, 'agua-conferencia', 'B');
  await page.fill('#fi-f-dbo', '2');                                       // valor novo: pede só a senha
  await page.click('#fi-manter');
  await expect(page.locator('#reaut-bloco-senha')).toBeVisible();
  await expect(page.locator('#reaut-bloco-just')).toBeHidden();
  await confirmarSenha(page);
  await expect(nome(page)).toHaveText('Xapuri · Rio Acre');

  await ficha(page, 'agua-conferencia', 'B');
  await page.fill('#fi-f-cloreto', '3');                                   // outro valor novo: não pede nada
  await page.click('#fi-manter');
  await expect(nome(page)).toHaveText('Xapuri · Rio Acre');

  await page.reload();                                                     // a senha vale para a sessão, não só para a página
  await expect(page.locator('#ag-grupos .imt-linha')).toHaveCount(2);
  await ficha(page, 'agua-conferencia', 'B');
  await page.fill('#fi-f-ph', '6,8');                                      // já havia 6,5: diz o que muda e pede o motivo
  await page.click('#fi-manter');
  await expect(page.locator('#reaut-mudancas')).toHaveText('pH: de 6,5 para 6,8');
  await expect(page.locator('#reaut-bloco-senha')).toBeHidden();
  await page.fill('#reaut-justificativa', 'errei');
  await page.click('#reaut-btn-confirmar');
  await expect(page.locator('#reaut-erro')).toContainText('20 letras');
  await confirmarSenha(page);
  await expect(nome(page)).toHaveText('Xapuri · Rio Acre');
  const g = await gravou(page);
  expect(g.at(-1)).toMatchObject({ p_campos: { ph: 6.8 }, p_justificativa: 'conferido com o laudo do laboratório' });
});

test('o banco avisa que a senha venceu: a próxima gravação pergunta de novo', async ({ page }) => {
  await abrir(page, 'agua-conferencia');
  await ficha(page, 'agua-conferencia', 'B');
  await page.evaluate(() => { sessionStorage.setItem('siguc_reaut', JSON.stringify({ uid: 'u', ate: Date.now() + 1e6 })); window.__bd.erros.agua_atualizar_coleta = ['REAUTH_NECESSARIA'] });
  await page.fill('#fi-f-dbo', '2');
  await page.click('#fi-manter');
  await expect(page.getByText('A confirmação da senha venceu')).toBeVisible();
  await page.click('#fi-manter');
  await expect(page.locator('#reaut-bloco-senha')).toBeVisible();
});

test('outra pessoa salvou no meio: mostra o que mudou, não grava por cima e guarda o que foi digitado', async ({ page }) => {
  await abrir(page, 'agua-conferencia');
  await ficha(page, 'agua-conferencia', 'B');
  await page.fill('#fi-f-dbo', '2');
  await page.fill('#fi-f-ph', '7,2');
  await page.evaluate(() => {
    window.__bd.erros.agua_atualizar_coleta = ['VERSAO_ANTIGA'];
    Object.assign(window.__bd.coletas.find(c => c.id === 'B'), { ph: 7, cloreto: 5, atualizado_em: 'versao-nova' });
  });
  await page.click('#fi-manter');
  await confirmarSenha(page);
  await expect(page.locator('#fi-nota')).toContainText('Outra pessoa salvou esta coleta');
  await expect(page.locator('#fi-nota')).toContainText('pH: de 6,5 para 7');
  await expect(page.locator('#fi-nota')).toContainText('Vocês dois mudaram pH: ficou o seu.');
  await expect(page.locator('#fi-f-dbo')).toHaveValue('2');
  await expect(page.locator('#fi-f-ph')).toHaveValue('7,2');
  await expect(page.locator('#fi-f-cloreto')).toHaveValue('5');
  expect(await gravou(page)).toHaveLength(0);
  await page.click('#fi-manter');
  await confirmarSenha(page);
  await expect.poll(() => gravou(page).then(g => g.length)).toBe(1);
  expect((await gravou(page))[0]).toMatchObject({ p_versao: 'versao-nova', p_campos: { dbo: 2, ph: 7.2 } });
});

test('valor lido do papel só é salvo depois de conferido, um por um', async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null, turbidez: 0.35 } });
  await fingirLeitura(page, { dbo: 6, fosforo_total: 0.257, nitratos: null, turbidez: 9 });
  await ficha(page, 'agua-laudos', 'B');
  await page.setInputFiles('#fi-arquivo', pdf);
  await expect(page.locator('#fi-identidade')).toContainText('É desta coleta');
  await expect(page.locator('#fi-recebimento')).toHaveValue('2026-03-12');
  await expect(page.locator('#fi-f-dbo')).toHaveValue('6,00');              // com as casas do papel
  await expect(page.locator('#fi-f-turbidez')).toHaveValue('0,35');         // o que já estava gravado nunca é trocado
  await expect(page.locator('#fi-l-turbidez')).toContainText('no papel parece 9,00');
  await expect(page.locator('#fi-l-nitratos')).toContainText('não consegui ler');
  await expect(page.getByRole('button', { name: /leitura segura|todos/i })).toHaveCount(0);

  await page.click('#fi-salvar');
  await expect(page.getByText('Faltam conferir 2 valores no papel.')).toBeVisible();
  expect(await gravou(page)).toHaveLength(0);

  await page.locator('#fi-f-dbo').press('Enter');                           // Enter confere e vai ao próximo
  await expect(page.locator('#fi-l-dbo')).toHaveText('lido, confirmado');
  await expect(page.locator('#fi-f-fosforo_total')).toBeFocused();
  await page.fill('#fi-f-fosforo_total', '0,297');
  await expect(page.locator('#fi-l-fosforo_total')).toHaveText('corrigido por você');
  await expect(page.locator('#fi-leitura')).toContainText('Todos os valores lidos foram conferidos');
  await page.click('#fi-salvar');
  await confirmarSenha(page);
  await expect.poll(() => gravou(page).then(g => g.length)).toBe(1);
  expect((await gravou(page))[0].p_campos).toMatchObject({ dbo: 6, fosforo_total: 0.297, origem_dados: { dbo: 'parser', fosforo_total: 'corrigido_apos_parser' } });
});

test('laudo de outra coleta não preenche nada; ilegível espera a pessoa olhar o papel', async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null, turbidez: 0.35 } });
  await fingirLeitura(page, { dbo: 6 }, 'divergente');
  await ficha(page, 'agua-laudos', 'B');
  await page.setInputFiles('#fi-arquivo', pdf);
  await expect(page.locator('#fi-identidade')).toContainText('parece ser de outra coleta. Nada foi preenchido');
  await expect(page.locator('#fi-identidade button')).toHaveCount(0);       // contradição não tem saída
  await expect(page.locator('#fi-f-dbo')).toHaveValue('');
  await fingirLeitura(page, { dbo: 6 }, 'nao_confirmado');
  await page.click('#fi-ler');
  await expect(page.locator('#fi-identidade')).toContainText('Confirme que este laudo é desta coleta');
  await expect(page.locator('#fi-f-dbo')).toHaveValue('');
  await page.getByRole('button', { name: 'Olhei o papel: é desta coleta' }).click();
  await expect(page.locator('#fi-f-dbo')).toHaveValue('6,00');
});

for (const [botao, enviado] of [['O arquivo inteiro', '%PDF'], ['Só a página 1', 'página']]) test(`PDF de duas páginas numa coleta só: pergunta e guarda "${botao}"`, async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null } });
  await fingirLeitura(page, {});
  await page.evaluate(() => { const um = aguaLaudoFolha; aguaLaudoFolha = async (...a) => ({ ...await um(...a), paginas: 2 }); aguaLaudoSepararPagina = async () => new File(['página'], 'p.pdf', { type: 'application/pdf' }) });
  await ficha(page, 'agua-laudos', 'B');
  await page.setInputFiles('#fi-arquivo', pdf);
  await expect(page.locator('.aq-papel-barra')).toContainText('página 1 de 2');
  await page.fill('#fi-f-dbo', '2');
  await page.click('#fi-salvar');
  await page.getByRole('button', { name: botao }).click();
  await confirmarSenha(page);
  await expect.poll(() => gravou(page).then(g => g.length)).toBe(1);
  expect((await gravou(page))[0].p_campos.laudo_arquivo.sha256).toBe(sha(enviado));
});

test('rede caiu ao abrir a primeira ficha: diz isso, e clicar de novo na mesma coleta funciona', async ({ page }) => {
  await abrir(page, 'agua-laudos', { semRede: ['agua_laboratorios'] });
  await expect(page.locator('#fi-dados')).toContainText('não carregou');
  await page.evaluate(() => { window.__bd.semRede = [] });
  await page.locator('#lz-grupos .imt-abre').first().click();
  await expect(page.locator('#fi-salvar')).toBeVisible();
});

test('leitura do PDF de uma coleta não aparece na outra', async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null } });
  await fingirLeitura(page, {});
  await page.evaluate(() => { aguaLaudoProcessarPdf = () => new Promise(r => { window.__lido = () => r({ identidade: { nivel: 'confere', problemas: [], avisos: [] }, campos: { dbo: { valor: 9, confianca: 99 } } }) }) });
  await ficha(page, 'agua-laudos', 'B');
  await page.setInputFiles('#fi-arquivo', pdf);
  await expect.poll(() => page.evaluate(() => typeof window.__lido)).toBe('function');
  await page.locator('#lz-grupos .imt-abre').first().click();
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(nome(page)).toHaveText('Xapuri · Rio Acre');
  await page.evaluate(() => window.__lido());
  await page.waitForTimeout(200);
  await expect(page.locator('#fi-f-dbo')).toHaveValue('');
  await expect(page.locator('#fi-identidade')).toBeEmpty();
});

test('versões do laudo: a atual, a anterior e a conferência do arquivo guardado', async ({ page }) => {
  await abrir(page, 'agua-conferencia', { extra: undefined });
  await ficha(page, 'agua-conferencia', 'A');
  const linhas = page.locator('#fi-arquivos .aq-arq');
  await expect(linhas).toHaveCount(2);
  await expect(linhas.nth(0)).toContainText(/Laudo corrigido\.pdf\s*Atual\s*Enviado por Técnica de Teste em 26\/12\/2026/);
  await expect(linhas.nth(1)).toContainText(/Laudo <b>1<\/b>\.pdf\s*Anterior\s*Enviado em/);
  await expect(linhas.nth(1).locator('a')).toHaveAttribute('href', /A\/0\.pdf/);
  for (const [i, txt] of [[0, 'É o mesmo arquivo que foi enviado.'], [1, 'O arquivo não é igual ao que foi enviado']]) {
    await linhas.nth(i).getByRole('button', { name: 'Conferir arquivo' }).click();
    await expect(linhas.nth(i).locator('.aq-arq-res')).toContainText(txt);
  }
  await ficha(page, 'agua-conferencia', 'B');                               // sem laudo: nada da coleta anterior
  await expect(linhas).toHaveCount(0);
});

test('coleta completa abre para leitura; corrigir, devolver, excluir e desfazer', async ({ page }) => {
  await abrirMesa(page, 'agua-campanha', { busca: '?coleta=A', coletas: [{ ...A, laudo_url: null, status: 'completo', iqa: 67.4, iqa_faixa: 'Boa', dbo: 2, od_saturacao: 80 }, B] });
  await expect(page.locator('#fi-laboratorio')).toBeDisabled();
  await expect(page.locator('.aq-fi-resumo')).toContainText('67,4 BoaIQA com 5 de 9 parâmetros');
  await expect(page.locator('#fi-f-nitratos')).toBeHidden();                // na leitura, campo vazio não aparece

  await page.click('#fi-corrigir');
  await expect(page.locator('#fi-laboratorio')).toBeEnabled();
  await page.fill('#fi-f-dbo', '2,5');
  await page.click('#fi-salvar');
  await confirmarSenha(page);
  await expect(page.locator('#fi-laboratorio')).toBeDisabled();                    // volta a ficar só leitura
  expect((await gravou(page))[0].p_campos).toEqual({ dbo: 2.5, censurados: { coliformes_termotolerantes: 1 }, origem_dados: { dbo: 'digitado' } });

  await page.click('#fi-devolver');
  await confirmarSenha(page, 'o laudo novo traz outro valor de DBO');
  await expect(page.locator('#fi-situacao')).toHaveText('Em conferência');
  await expect(page.locator('#fi-dados')).toContainText('Devolvida à conferência: o laudo novo traz outro valor de DBO');

  await page.click('#fi-excluir');
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await confirmarSenha(page, 'coleta repetida, a certa é a outra');
  await expect(page.locator('#fi-situacao')).toHaveText('Excluída');
  await page.click('#fi-desfazer');
  await expect(page.locator('#fi-form')).toBeVisible();
  expect((await page.evaluate(() => window.__bd.rpc.map(r => r[0]))).slice(-2)).toEqual(['agua_excluir_coleta', 'agua_restaurar_coleta']);
});

test('histórico em português, e quem só vê não edita', async ({ page }) => {
  await abrirMesa(page, 'agua-campanha', { busca: '?coleta=B', nivel: 'visualizar', coletas: [A, { ...B, status: 'quarentena' }], historico: [
    { quando: '2026-12-22T14:32:00Z', quem: 'Pessoa <b>X</b>', operacao: 'UPDATE', justificativa: 'Vírgula no lugar errado', mudancas: [{ campo: 'fosforo_total', de: '0.25', para: '0.025' }, { campo: 'dbo', de: null, para: '0.5', para_limite: 1 }, { campo: 'status', de: 'quarentena', para: 'completo' }] },
    { quando: '2026-12-10T12:00:00Z', quem: null, operacao: 'INSERT', mudancas: null }] });
  await expect(page.locator('#fi-laboratorio')).toBeDisabled();
  await expect(page.locator('#ficha .modal-footer .btn')).toHaveText(['Fechar']);
  await expect(page.locator('#fi-excluir')).toHaveCount(0);
  await page.click('.aq-fi-hist summary');
  const itens = page.locator('.aq-hist > li');
  await expect(itens.nth(0)).toContainText('Pessoa <b>X</b>');
  for (const t of ['Vírgula no lugar errado', 'Fósforo total: de 0,25 para 0,025', 'DBO: < 1', 'Situação: de Em conferência para Completa']) await expect(itens.nth(0)).toContainText(t);
  await expect(itens.nth(1)).toContainText(/Rotina do sistema.*Registro criado/s);
});

test('sem resultado de laboratório: o laudo vai para a Conferência e não dá para marcar completa', async ({ page }) => {
  await abrir(page, 'agua-laudos', { extra: { laudo_url: null, coliformes_termotolerantes: null, censurados: {} } });
  await ficha(page, 'agua-laudos', 'B');
  await page.click('#fi-salvar');
  await confirmarSenha(page);
  await expect(page.getByText('A coleta foi para a Conferência')).toBeVisible();
  expect((await gravou(page))[0].p_campos).toMatchObject({ status: 'quarentena', laboratorio_id: 'lab' });
});

for (const [pagina, [, , lista]] of Object.entries(TELAS)) {
  test(`${pagina}: só pergunta antes de trocar quando há algo digitado, e nada se perde`, async ({ page }) => {
    await abrir(page, pagina);
    const linha = i => page.locator(lista + ' .imt-abre').nth(i);
    await linha(1).click();
    await expect(nome(page)).toHaveText('Brasiléia · Rio Acre');           // sem nada digitado: troca direto
    await linha(0).click();
    await expect(nome(page)).toHaveText('Xapuri · Rio Acre');
    await page.fill('#fi-f-dbo', '3');
    await page.keyboard.press('Escape');                                   // na coluna, Esc não fecha nada
    await linha(1).click();
    await page.getByRole('button', { name: 'Continuar aqui' }).click();
    await expect(nome(page)).toHaveText('Xapuri · Rio Acre');
    await expect(page.locator(lista + '.sel')).toContainText('Xapuri');
    // tela cheia, volta, Números, busca e janela estreita: o que foi digitado continua
    const continua = () => expect(page.locator('#fi-f-dbo')).toHaveValue('3');
    await page.getByRole('button', { name: 'Tela cheia' }).click();
    expect((await page.locator('.imt-det').boundingBox()).width).toBe(1280);
    await continua();
    await page.keyboard.press('Escape');
    await expect(page.locator('.imt-vaga #fi-form')).toBeVisible();
    await page.click('[data-modo="numeros"]');
    await page.click('[data-modo="fila"]');
    await page.fill('.imt-busca input', 'brasil');
    await expect(page.locator(lista)).toHaveCount(1);
    await continua();
    await page.setViewportSize({ width: 700, height: 800 });
    await expect(page.locator('.imt-gaveta.aberta #fi-form')).toBeVisible();
    await continua();
    await page.keyboard.press('Escape');                                   // na gaveta, Esc pergunta
    await page.getByRole('button', { name: 'Continuar aqui' }).click();
    await continua();
    await page.locator('.imt-fechar').click();
    await page.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(page.locator('.imt-det')).toBeHidden();
  });

  test(`${pagina}: vírgula, "<1", laboratório inativo e número ilegível`, async ({ page }) => {
    await abrir(page, pagina);
    await ficha(page, pagina, 'A');
    await expect(page.locator('#fi-f-turbidez')).toHaveValue('0,35');
    await expect(page.locator('#fi-f-coliformes_termotolerantes')).toHaveValue('<1');
    await expect(page.locator('#fi-laboratorio')).toHaveValue('lab-velho');
    await expect(page.locator('#fi-laboratorio option:checked')).toHaveText('Laboratório Antigo (inativo)');
    await page.fill('#fi-f-dbo', '1,2,3');
    await page.click('#fi-salvar');
    await expect(page.locator('#fi-f-dbo')).toBeFocused();
    await page.fill('#fi-f-dbo', '< 2,5');
    await expect(page.locator('#fi-h-dbo')).toContainText('entra na conta como 1,25');
    await page.click('#fi-salvar');
    await confirmarSenha(page);
    await expect.poll(() => gravou(page).then(g => g.length)).toBe(1);
    const c = (await gravou(page))[0].p_campos;
    expect(c).toMatchObject({ dbo: 1.25, censurados: { dbo: 2.5, coliformes_termotolerantes: 1 }, status: 'completo' });
    expect(c.laboratorio_id).toBeUndefined();                               // não mudou, não vai
  });

  test(`${pagina}: alertas fora do ar viram aviso e pergunta, nunca silêncio`, async ({ page }) => {
    await abrir(page, pagina);
    await page.evaluate(() => { window.__bd.alertas = null });
    await ficha(page, pagina, 'B');
    await expect(page.locator('#fi-alertas')).toContainText('não respondeu');
    await page.fill('#fi-f-dbo', '3');
    await page.click('#fi-salvar');
    await expect(page.getByText('Valores não conferidos')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).last().click();
    expect(await gravou(page)).toHaveLength(0);
  });

  test(`${pagina}: valor impossível não vira completa`, async ({ page }) => {
    await abrir(page, pagina);
    await page.evaluate(() => { window.__bd.alertas = [{ parametro: 'ph', nivel: 'bloqueio', tipo: 'fisico', mensagem: 'pH fora da escala' }] });
    await ficha(page, pagina, 'A');
    await page.fill('#fi-f-dbo', '3');
    await page.click('#fi-salvar');
    await expect(page.getByText(/Valor impossível: pH/)).toBeVisible();
    expect(await gravou(page)).toHaveLength(0);
  });

  test(`${pagina}: no celular a lista, a ficha e os botões cabem`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.emulateMedia({ reducedMotion: 'reduce' });                  // a gaveta entra sem deslizar
    await abrir(page, pagina);
    const caixa = await page.locator(`${lista} .imt-abre`).first().boundingBox();
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(360);
    await ficha(page, pagina, 'A');
    for (const sel of ['.imt-det .imt-cab-tit', '#fi-situacao', '.imt-fechar', '#fi-salvar', '#fi-f-dbo']) {
      const b = await page.locator(sel).boundingBox();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(361);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  });
}

test('o motivo que a pessoa informou em campo aparece na fila e na ficha', async ({ page }) => {
  await abrir(page, 'agua-laudos');
  await expect(page.locator('#lz-grupos .imt-linha').nth(1)).toContainText('Sem localização');
  await ficha(page, 'agua-laudos', 'B');
  await expect(page.locator('#fi-faltas')).toContainText('Informado em campo.');
  await ficha(page, 'agua-laudos', 'A');
  await expect(page.locator('#fi-faltas')).toBeHidden();
});
