// ── SIGUC Qualidade da Água · Laudos e Conferência não trocam nem perdem dado ──
// Executar: npx playwright test tests/agua-mesa-lancamento.test.js
// Página real com banco falso que guarda o que recebeu. Cada teste nasceu de uma falha da revisão de
// 26/12/2026: gravar na coleta errada, perder o que foi digitado, "0,35" recusado, "<1" virando 1.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } });

const coleta = (id, ponto, extra) => ({
  id, ponto_id: 'p-' + id, ponto_nome: ponto, codigo_ana: '1', codigo_amostra: 'COL-2026-' + id, campanha_id: 'k', campanha_ano: 2026, campanha_ordem: 'primeira',
  data_coleta: '2026-03-10', status: 'aguardando_lab', ph: 6.5, censurados: {}, laboratorio_id: null, laudo_url: null,
  agua_pontos_coleta: { nome: ponto, codigo_ana: '1', rio: 'Rio Acre', bacia: 'Purus', municipio: ponto }, agua_campanhas: { ano: 2026, ordem: 'primeira' }, ...extra,
});
const A = coleta('A', 'Xapuri', { laboratorio_id: 'lab-velho', laudo_url: 'http://x/storage/v1/object/public/agua-laudos/A/1.pdf', turbidez: 0.35, coliformes_termotolerantes: 0.5, censurados: { coliformes_termotolerantes: 1 } });
const B = coleta('B', 'Brasiléia');

async function abrir(page, pagina) {
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await page.addInitScript(([coletas]) => {
    localStorage.setItem('siguc_tema', 'claro');
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://fake.test', supabaseKey: 'k' });
    const bd = window.__bd = { gravou: [], subiu: [], alertas: [], segurarUpload: null };
    const usuario = { id: 'u', nome_completo: 'Técnica de Teste', email: 't@x.invalid', perfil: 'gestor', ativo: true };
    const dados = { agua_coletas: coletas, vw_agua_coletas_detalhe: coletas, agua_laboratorios: [{ id: 'lab', nome: 'Laboratório Novo', ativo: true }, { id: 'lab-velho', nome: 'Laboratório Antigo', ativo: false }] };
    const consulta = tabela => {
      const q = new Proxy({}, { get: (_, k) => k === 'then' ? r => Promise.resolve({ data: dados[tabela] || [], error: null }).then(r)
        : k === 'single' || k === 'maybeSingle' ? async () => ({ data: tabela === 'usuarios' ? usuario : tabela === 'agua_laudo_templates' ? { id: 't', campos: {}, campos_identidade: {} } : null, error: null })
        : () => q });
      return q;
    };
    window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }), getUser: async () => ({ data: { user: { id: 'u' } } }), signOut: async () => ({}), signInWithPassword: async () => ({ error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      from: consulta,
      rpc: async (nome, args) => {
        if (nome === 'nivel_efetivo') return { data: 'editar', error: null };
        if (nome === 'agua_avaliar_coleta') return bd.alertas === null ? { data: null, error: { message: 'fora do ar' } } : { data: bd.alertas, error: null };
        if (nome === 'agua_atualizar_coleta') { bd.gravou.push(args); return { data: null, error: null }; }
        return { data: null, error: null };
      },
      storage: { from: () => ({
        upload: async caminho => { bd.subiu.push(caminho); if (bd.segurarUpload) await bd.segurarUpload; return { error: null }; },
        getPublicUrl: c => ({ data: { publicUrl: 'http://x/storage/v1/object/public/agua-laudos/' + c } }),
        createSignedUrl: async c => ({ data: { signedUrl: 'http://x/assinado/' + c }, error: null }), createSignedUrls: async l => ({ data: l.map(path => ({ path, signedUrl: 'http://x/assinado/' + path })), error: null }),
      }) },
    }) };
  }, [[A, B].map(c => ({ ...c, status: pagina === 'agua-laudos' ? 'aguardando_lab' : 'quarentena' }))]);
  await page.goto(`${BASE}/pages/${pagina}.html`);
  await expect(page.locator(pagina === 'agua-laudos' ? '#tbody-fila tr' : '#tbody-ag tr')).toHaveCount(2);
}
const confirmarSenha = async page => {
  await page.fill('#reaut-senha', 'x');
  await page.fill('#reaut-justificativa', 'conferido com o laudo do laboratório');
  await page.click('#reaut-btn-confirmar');
};
const gravou = page => page.evaluate(() => window.__bd.gravou);

test('o laudo vai para a coleta em que se clicou em salvar, e a janela não fecha no meio', async ({ page }) => {
  await abrir(page, 'agua-laudos');
  await page.evaluate(() => { window.__bd.segurarUpload = new Promise(r => { window.__soltar = r }); abrirLaudo('A') });
  await page.fill('#lz-f-dbo', '0,35');
  await page.setInputFiles('#lz-arquivo', { name: 'laudo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await page.click('#btn-salvar-laudo');
  await confirmarSenha(page);
  await expect.poll(() => page.evaluate(() => window.__bd.subiu.length)).toBe(1);

  await page.keyboard.press('Escape');
  await page.evaluate(() => abrirLaudo('B'));
  await expect(page.locator('#modal-laudo')).toHaveClass(/aberto/);
  await expect(page.locator('#lz-contexto')).toContainText('Xapuri');

  await page.evaluate(() => window.__soltar());
  await expect(page.locator('#modal-laudo')).not.toHaveClass(/aberto/);
  const [g] = await gravou(page);
  expect(g.p_id).toBe('A');
  expect(g.p_campos).toMatchObject({ dbo: 0.35, status: 'completo', laboratorio_id: 'lab-velho', origem_dados: { dbo: 'digitado' } });
  expect(g.p_campos.laudo_url).toContain('/A/');
});

test('leitura do PDF de uma coleta não aparece na outra', async ({ page }) => {
  await abrir(page, 'agua-laudos');
  await page.evaluate(() => {
    aguaLaudoProcessarPdf = () => new Promise(r => { window.__lido = () => r({ identidade: { ok: true, nivel: 'confere', problemas: [], avisos: [], confirmacoes: [] }, recortes: {}, campos: { dbo: { valor: 9, confianca: 99, bruto: '9' } } }) });
    abrirLaudo('B');
  });
  await page.selectOption('#lz-laboratorio', 'lab');
  await page.setInputFiles('#lz-arquivo', { name: 'laudo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await page.click('#btn-ler-laudo');
  await expect.poll(() => page.evaluate(() => typeof window.__lido)).toBe('function');
  await page.click('#modal-laudo .modal-footer .btn-secondary');
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();
  await page.evaluate(() => { abrirLaudo('A'); window.__lido() });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => _resultadoParser)).toBeNull();
  await expect(page.locator('#lz-conferencia-parser')).toBeEmpty();
});

for (const [pagina, abrirFn, pfx, janela] of [['agua-laudos', 'abrirLaudo', 'lz', '#modal-laudo'], ['agua-conferencia', 'abrirAg', 'ag', '#modal-ag']]) {
  test(`${pagina}: só pergunta antes de fechar quando há algo digitado, e Esc não perde nada`, async ({ page }) => {
    await abrir(page, pagina);
    await page.evaluate(f => window[f]('A'), abrirFn);
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await expect(page.locator(janela)).not.toHaveClass(/aberto/);

    await page.evaluate(f => window[f]('A'), abrirFn);
    await page.fill(`#${pfx}-f-dbo`, '3');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Continuar aqui' }).click();
    await expect(page.locator(janela)).toHaveClass(/aberto/);
    await expect(page.locator(`#${pfx}-f-dbo`)).toHaveValue('3');
  });

  test(`${pagina}: vírgula, "<1", laboratório inativo e link do laudo de cada coleta`, async ({ page }) => {
    await abrir(page, pagina);
    await page.evaluate(f => window[f]('A'), abrirFn);
    await expect(page.locator(`#${pfx}-f-turbidez`)).toHaveValue('0,35');
    await expect(page.locator(`#${pfx}-f-coliformes_termotolerantes`)).toHaveValue('<1');
    await expect(page.locator(`#${pfx}-laboratorio`)).toHaveValue('lab-velho');
    await expect(page.locator(`#${pfx}-arquivo-atual`)).toHaveAttribute('href', /A\/1\.pdf/);
    await page.keyboard.press('Escape');

    await page.evaluate(f => window[f]('B'), abrirFn);
    await expect(page.locator(`#${pfx}-arquivo-atual`)).toBeHidden();
    expect(await page.locator(`#${pfx}-arquivo-atual`).getAttribute('href')).toBeNull();
    await expect(page.locator(`#${pfx}-laboratorio option`)).toHaveText(['Selecione...', 'Laboratório Novo']);

    await page.selectOption(`#${pfx}-laboratorio`, 'lab');
    await page.fill(`#${pfx}-f-dbo`, '1,2,3');
    const salvar = pagina === 'agua-laudos' ? '#btn-salvar-laudo' : '#btn-promover';
    await page.click(salvar);
    await expect(page.locator(`#${pfx}-f-dbo`)).toBeFocused();
    await page.fill(`#${pfx}-f-dbo`, '<0,5');
    await page.fill(`#${pfx}-f-escherichia_coli`, '1200');
    await page.click(salvar);
    await confirmarSenha(page);
    await expect.poll(async () => (await gravou(page)).length).toBe(1);
    const [g] = await gravou(page);
    expect(g.p_id).toBe('B');
    expect(g.p_campos).toMatchObject({ dbo: 0.25, censurados: { dbo: 0.5 }, escherichia_coli: 1200, ph: 6.5, status: 'completo' });
  });

  test(`${pagina}: alertas fora do ar viram aviso e pergunta, nunca silêncio`, async ({ page }) => {
    await abrir(page, pagina);
    await page.evaluate(f => { window.__bd.alertas = null; window[f]('A') }, abrirFn);
    await expect(page.locator(`#${pfx}-alertas`)).toContainText('não respondeu');
    await page.fill(`#${pfx}-f-dbo`, '3');
    await page.click(pagina === 'agua-laudos' ? '#btn-salvar-laudo' : '#btn-promover');
    await expect(page.getByText('Valores não conferidos')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await gravou(page)).toEqual([]);
    await expect(page.locator(janela)).toHaveClass(/aberto/);
  });

  test(`${pagina}: no celular o botão de abrir a coleta está à vista`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, pagina);
    const caixa = await page.locator('td.aq-acao button').first().boundingBox();
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
    await page.locator('td.aq-acao button').first().click();
    await expect(page.locator(janela)).toHaveClass(/aberto/);
  });
}
