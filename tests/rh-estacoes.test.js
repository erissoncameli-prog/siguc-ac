// ── DERHQA · Plataformas de Coleta (Fase C) ──────────────────────
// Executar: npx playwright test tests/rh-estacoes.test.js
// (servidor estático na raiz do repo, por padrão http://localhost:5500)
//
// POR QUE ESTE TESTE EXISTE: a tela mostra dado de cheia, e as três
// regras que não podem quebrar numa edição futura são:
// (1) SITUAÇÃO DE COTA NÃO É CALCULADA NO CLIENTE — vem pronta de
//     `vw_rh_estacoes_detalhe` (migration 306), que compara a leitura
//     com as cotas cadastradas da estação. A página só rotula/colore.
// (2) Estação SEM cota cadastrada não é "normal" — é "sem cota
//     cadastrada" (mesma distinção de conama_violacoes nulo na Água).
//     Dizer "normal" para um rio que ninguém sabe classificar é o pior
//     erro possível numa tela de cheia.
// (3) A hora da planilha é hora do Acre, e cada leitura vai para a estação do código dela.
// (4) O parser de planilha aceita as grafias reais (HidroWeb e planilha
//     do estado não usam o mesmo cabeçalho) e nunca inventa data:
//     linha sem data válida é descartada e CONTADA, nunca silenciada.
const { test, expect } = require('@playwright/test');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const PAGINA = `${BASE}/pages/rh-estacoes.html`;

const AGORA = Date.now();
const hAtras = h => new Date(AGORA - h * 3600 * 1000).toISOString();

// Três estações de propósito: uma em alerta com leitura recente, uma
// normal, e uma SEM cota cadastrada (o caso que não pode virar
// "normal"). A quarta não tem leitura nenhuma — silêncio de estação é
// informação, não some da lista.
function fixtureEstacoes() {
  return [
    { id: 'e1', nome: 'Rio Branco — Ponte', codigo_ana: '13600002', tipo: 'fluviopluviometrica', situacao: 'operante',
      telemetrica: true, operadora: 'ANA', rio: 'Rio Acre', bacia: 'Purus', municipio: 'Rio Branco',
      lat: -9.97, lng: -67.81, cota_atencao_cm: 1200, cota_alerta_cm: 1370, cota_inundacao_cm: 1420,
      ultima_leitura: hAtras(2), nivel_atual_cm: 1395, variacao_24h_cm: 295, chuva_24h: 50.5, chuva_7d: 120.5,
      situacao_cota: 'alerta', ativo: true },
    { id: 'e2', nome: 'Sena Madureira', codigo_ana: '13470000', tipo: 'fluviometrica', situacao: 'operante',
      telemetrica: false, operadora: 'CPRM', rio: 'Rio Iaco', bacia: 'Purus', municipio: 'Sena Madureira',
      lat: -9.06, lng: -68.66, cota_atencao_cm: 900, cota_alerta_cm: 1000, cota_inundacao_cm: 1100,
      ultima_leitura: hAtras(6), nivel_atual_cm: 640, variacao_24h_cm: -25, chuva_24h: 0, chuva_7d: 18,
      situacao_cota: 'normal', ativo: true },
    { id: 'e3', nome: 'Cruzeiro do Sul', codigo_ana: '12500000', tipo: 'pluviometrica', situacao: 'operante',
      telemetrica: true, operadora: 'SEMA-AC', rio: 'Rio Juruá', bacia: 'Juruá', municipio: 'Cruzeiro do Sul',
      lat: -7.63, lng: -72.75, cota_atencao_cm: null, cota_alerta_cm: null, cota_inundacao_cm: null,
      ultima_leitura: hAtras(3), nivel_atual_cm: 810, variacao_24h_cm: 12, chuva_24h: 8, chuva_7d: 44,
      situacao_cota: null, ativo: true },
    { id: 'e4', nome: 'Xapuri — régua', codigo_ana: null, tipo: 'fluviometrica', situacao: 'intermitente',
      telemetrica: false, operadora: 'Defesa Civil', rio: 'Rio Acre', bacia: 'Purus', municipio: 'Xapuri',
      lat: -10.65, lng: -68.5, cota_atencao_cm: 800, cota_alerta_cm: 900, cota_inundacao_cm: 1000,
      ultima_leitura: null, nivel_atual_cm: null, variacao_24h_cm: null, chuva_24h: null, chuva_7d: null,
      situacao_cota: null, ativo: true },
  ];
}

// ── Funções puras ────────────────────────────────────────────────
test.describe('js/rh-hidro.js — rótulos, resumo e planilha', () => {
  test('estação SEM cota cadastrada nunca vira "normal"', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhCotaLabel === 'function');

    const r = await page.evaluate(() => ({
      semCota: window.rhCotaLabel(null),
      normal: window.rhCotaLabel('normal'),
      alerta: window.rhCotaLabel('alerta'),
      corSemCota: window.rhCotaCor(null),
      corAlerta: window.rhCotaCor('alerta'),
    }));
    expect(r.semCota).toBe('Sem cota cadastrada');
    expect(r.normal).toBe('Normal');
    expect(r.alerta).toBe('Alerta');
    expect(r.corSemCota).not.toBe(r.corAlerta);
  });

  // Etapa 6 do WebGIS: mapa das estações no relatório diário (antes o PDF não tinha mapa)
  test('mapa das estações: cor pela situação de cota, sem cota nunca vira "Normal"', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') });
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof rhRelMapaQuadro === 'function');
    const q = await page.evaluate(async () => {
      const q = await rhRelMapaQuadro([
        { nome: 'A', lat: -9.97, lng: -67.81, situacao_cota: 'alerta' },
        { nome: 'B', lat: -8.2, lng: -70.7, situacao_cota: null },
        { nome: 'C', lat: -10.6, lng: -68.5, situacao_cota: 'normal' },
        { nome: 'sem posição', lat: null, lng: null, situacao_cota: 'inundacao' }])
      return { leg: q.legenda.map(i => i.label), nota: q.notaPontos, escala: q.escala, svg: q.svg.length }
    });
    expect(q.leg).toEqual(expect.arrayContaining(['Alerta (1)', 'Normal (1)', 'Sem cota cadastrada (1)', 'Limite do Acre']));
    expect(q.leg.join(' ')).not.toContain('Inundação');          // estação sem posição não entra no mapa nem na legenda
    expect(q.nota).toContain('não significa nível normal');
    expect(q.escala).toBeGreaterThan(1000000);                    // o Acre inteiro
  });

  test('resumo conta telemétricas, leitura recente e pior situação do conjunto', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhResumoEstacoes === 'function');

    const r = await page.evaluate((est) => window.rhResumoEstacoes(est), fixtureEstacoes());
    expect(r.total).toBe(4);
    expect(r.telemetricas).toBe(2);
    expect(r.comLeituraRecente).toBe(3);   // e4 nunca teve leitura
    expect(r.semLeitura).toBe(1);
    expect(r.emCota).toBe(1);              // só e1
    expect(r.pior).toBe('alerta');
    expect(r.bacias).toEqual(['Juruá', 'Purus']);
  });

  test('parser de planilha aceita as grafias reais e descarta linha sem data — contando', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhParseCsvMedicoes === 'function');

    // Cabeçalho no estilo da planilha brasileira: ';' como separador,
    // vírgula decimal, data dd/mm/aaaa, coluna "cota" em vez de nível.
    const csv = [
      'Data;Cota;Chuva',
      '10/03/2026 08:00;1.180,5;12,5',
      '10/03/2026 14:00;1.305,0;30,0',
      'sem data;900;1',
    ].join('\n');
    const r = await page.evaluate((txt) => window.rhParseCsvMedicoes(txt), csv);
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas[0].nivel_cm).toBe(1180.5);
    expect(r.linhas[0].chuva_mm).toBe(12.5);
    expect(r.linhas[0].data_hora).toBe('2026-03-10T08:00:00-05:00');   // hora do Acre: sem o fuso, o banco gravaria 5 horas antes
    expect(r.erros.join(' ')).toContain('1 linha(s) sem data válida');
  });

  test('CSV sai com BOM e ponto-e-vírgula (o que o Excel pt-BR abre direto)', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhCsvEstacoes === 'function');

    const csv = await page.evaluate((est) => window.rhCsvEstacoes(est), fixtureEstacoes());
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    expect(csv.split('\r\n')[0]).toContain('Código ANA;Nome');
    expect(csv).toContain('Sem cota cadastrada');   // e3/e4 nunca aparecem como "Normal"
  });

  test('hidrograma desenha nível, chuva e as linhas de cota rotuladas', async ({ page }) => {
    await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhHidrogramaHTML === 'function');

    const html = await page.evaluate(() => window.rhHidrogramaHTML([
      { data_hora: '2026-03-10T03:00:00Z', nivel_cm: 1180, chuva_mm: 12.5 },
      { data_hora: '2026-03-10T09:00:00Z', nivel_cm: 1305, chuva_mm: 30 },
      { data_hora: '2026-03-10T15:00:00Z', nivel_cm: 1395, chuva_mm: 8 },
    ], { cotas: { atencao: 1200, alerta: 1370, inundacao: 1420 } }));

    expect(html).toContain('<polyline');        // linha do nível
    expect(html).toContain('<rect');            // barras de chuva
    expect(html).toContain('Cota de alerta');   // rótulo, não só a cor
    expect(html).toContain('Nível do rio (cm)');
    // Sem leitura nenhuma: mensagem, nunca gráfico vazio quebrado.
    const vazio = await page.evaluate(() => window.rhHidrogramaHTML([], {}));
    expect(vazio).toContain('Sem leituras no período');
  });

  test('número com ponto ou vírgula, data sem fuso e data que não existe', async ({ page }) => {
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhParseCsvMedicoes === 'function');
    const ler = txt => page.evaluate(t => rhParseCsvMedicoes(t), txt);
    let r = await ler('data;nivel;chuva\n2026-03-10 08:00;1180.5;1.180\n31/02/2026;900;1\n2026-03-10T08:00:00Z;1.180,5;0,4');
    expect(r.linhas.map(l => [l.data_hora, l.nivel_cm, l.chuva_mm])).toEqual([['2026-03-10T08:00:00-05:00', 1180.5, 1180], ['2026-03-10T08:00:00.000Z', 1180.5, .4]]);
    expect(r.erros.join(' ')).toContain('1 linha(s) sem data válida');
    r = await ler('data_hora,nivel_cm\n2026-03-10 08:00,1.180');         // separado por vírgula: o ponto é a casa decimal
    expect(r.linhas[0].nivel_cm).toBe(1.18);
  });

  test('leitura de outra estação nunca entra na escolhida; hora repetida vale a última', async ({ page }) => {
    await page.goto(PAGINA);
    await page.waitForFunction(() => typeof window.rhDistribuirLeituras === 'function');
    const r = await page.evaluate(() => {
      const est = [{ id: 'a', codigo_ana: '111111' }, { id: 'b', codigo_ana: '222222' }, { id: 'c', codigo_ana: null }];
      const l = (codigo, h, nivel_cm) => ({ codigo, data_hora: `2026-03-10T${h}:00:00-05:00`, nivel_cm, chuva_mm: null, vazao_m3s: null });
      const linhas = [l('111111', '08', 1), l('111111', '08', 2), l('222222', '08', 3), l('999999', '08', 4), l('111111', '09', null)];
      const so = d => [d.leituras.map(x => x.estacao_id + x.nivel_cm), d.fora, d.semCodigo, d.vazias];
      return { porCodigo: so(rhDistribuirLeituras(linhas, est, '')), escolhida: so(rhDistribuirLeituras(linhas, est, 'a')), semCodigoNaEstacao: so(rhDistribuirLeituras(linhas, est, 'c')), semColuna: so(rhDistribuirLeituras([l(null, '08', 5)], est, 'c')), nemUm: so(rhDistribuirLeituras([l(null, '08', 5)], est, '')) };
    });
    expect(r.porCodigo).toEqual([['a2', 'b3'], { 999999: 1 }, 0, 1]);
    expect(r.escolhida).toEqual([['a2'], { 222222: 1, 999999: 1 }, 0, 1]);
    expect(r.semCodigoNaEstacao[0]).toEqual([]);                         // três códigos no arquivo e a estação sem código: não adivinha
    expect(r.semColuna[0]).toEqual(['c5']);
    expect(r.nemUm).toEqual([[], {}, 1, 0]);
  });
});

// ── Tela ─────────────────────────────────────────────────────────
const F = require('./fixtures/agua-cadastros.js');
const aparencia = require('./fixtures/aparencia.js');
const { pedidos } = F;
const det = page => page.locator('.imt-det').filter({ visible: true });
const linha = (page, nome) => page.locator('#rhee-grupos .imt-linha', { hasText: nome });
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click();

test.describe('tela das plataformas', () => {
  test.use({ timezoneId: 'America/Rio_Branco' });
  test.afterEach(async ({ page }) => { expect(page.__erros || []).toEqual([]) });

  test('grupos: acima da cota primeiro, parada não conta como alerta, sem cota nunca vira "Normal"', async ({ page }) => {
    await F.estacoes(page);
    await expect(linha(page, 'Ponte Metálica')).toContainText('Alerta');
    await expect(linha(page, 'Ponte Metálica')).toContainText('1.395 cm (+295 cm em 24 h)');
    await expect(linha(page, 'Parada há dias')).toContainText('Parou de mandar');     // o banco diz "alerta" pela última leitura, de 5 dias atrás
    await expect(linha(page, 'Cidade C')).toContainText('Sem cota de cheia');
    await expect(linha(page, 'Cidade C')).not.toContainText('Normal');
    await expect(linha(page, 'Xapuri')).toContainText('Nunca mandou leitura');
    await expect(page.locator('#rhe-n-estacoes')).toHaveText('1');
    await expect(page.locator('#rhe-frase')).toHaveText('5 estações · 3 mandando leitura · 1 acima da cota');
  });

  test('ficha: gráfico com as cotas da estação, cotas de estiagem à vista e leituras em planilha', async ({ page }) => {
    await F.estacoes(page, { busca: '?item=e1' });
    await expect(det(page)).toContainText('Acima da cota de alerta');
    await expect(det(page).locator('svg[aria-label^="Hidrograma"]')).toBeVisible();
    await expect(det(page)).toContainText('60 leituras');
    await expect(det(page)).toContainText('abaixo de 250 cm');
    const baixa = page.waitForEvent('download');
    await det(page).locator('[data-imt-acao="planilha"]').click();
    expect((await baixa).suggestedFilename()).toBe('leituras-13600001.csv');
  });

  test('mudar uma cota manda só ela; ordem trocada e número quebrado não passam', async ({ page }) => {
    await F.estacoes(page, { busca: '?item=e1' });
    await det(page).locator('[data-imt-acao="cotas"]').click();
    await page.fill('#es-cota_alerta_cm', '1100'); await salvar(page);
    await expect(page.locator('body')).toContainText('A cota de alerta precisa ser maior que a de atenção.');
    await page.fill('#es-cota_alerta_cm', '1380.5'); await salvar(page);
    await expect(page.locator('body')).toContainText('número inteiro');
    await page.fill('#es-cota_alerta_cm', '1380');
    await page.fill('#es-cota_estiagem_alerta_maximo_cm', '300'); await salvar(page);
    await expect(page.locator('body')).toContainText('não pode ser maior que o alerta');
    await page.fill('#es-cota_estiagem_alerta_maximo_cm', '200'); await salvar(page);
    await expect(det(page)).toContainText('1.380 cm');
    expect((await pedidos(page, 'rh_estacoes.update')).map(p => p.args)).toEqual([{ cota_alerta_cm: 1380 }]);
  });

  test('estação nova sem lugar entra; metade da coordenada não; recusa do banco é dita', async ({ page }) => {
    await F.estacoes(page);
    await page.click('[data-cad-novo="rhee"]');
    await page.fill('#es-nome', 'Estação nova'); await page.fill('#es-codigo_ana', '13600001'); await salvar(page);
    await expect(page.locator('body')).toContainText('Este código já é de Ponte Metálica.');
    await page.fill('#es-codigo_ana', '13600099'); await page.fill('#es-lat', '-9.9'); await salvar(page);
    await expect(page.locator('body')).toContainText('Informe a latitude e a longitude, ou nenhuma das duas.');
    await page.fill('#es-lat', ''); await salvar(page);
    await expect(linha(page, 'Estação nova').or(page.locator('#rhee-grupos'))).toBeVisible();
    expect((await pedidos(page, 'rh_estacoes.insert'))[0].args).toMatchObject({ nome: 'Estação nova', geom: null, tipo: 'fluviopluviometrica', cota_alerta_cm: null, criado_por: F.EU });

    await F.estacoes(page, { busca: '?item=e4', recusa: ['rh_estacoes'] });
    await det(page).locator('[data-imt-acao="editar"]').click();
    await page.fill('#es-rio', 'Rio Acre'); await salvar(page);
    await expect(page.locator('body')).toContainText('você não pode mudar este registro');
    await expect(page.locator('#es-rio')).toHaveValue('Rio Acre');
  });

  const CSV = 'Codigo;Data;Cota;Chuva\n13600001;10/03/2026 08:00;1.180,5;12,5\n13600001;10/03/2026 14:00;1305;30\n13600002;10/03/2026 08:00;640;0\n77777777;10/03/2026 08:00;10;0\n13600001;10/03/2099 08:00;1;0';
  const arquivo = txt => ({ name: 'leituras.csv', mimeType: 'text/csv', buffer: Buffer.from(txt) });

  test('importar: mostra o resumo antes, manda cada leitura para a estação do código e diz o que ficou de fora', async ({ page }) => {
    await F.estacoes(page);
    await page.click('[data-rhe="importar"]');
    await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled();
    await page.setInputFiles('#imp-arquivo', arquivo(CSV));
    const r = page.locator('#imp-resumo');
    await expect(r).toContainText('de 640 cm a 1.305 cm');
    await expect(r).toContainText('Ponte Metálica (2)');
    await expect(r).toContainText('nenhuma estação cadastrada: 77777777');
    await expect(r).toContainText('1 linha tem data no futuro.');
    expect(await pedidos(page, 'rh_registrar_medicoes')).toEqual([]);
    await page.selectOption('#imp-estacao', 'e2');
    await expect(r).toContainText('Régua do Iaco (1)');
    await expect(r).not.toContainText('Ponte Metálica');
    await page.selectOption('#imp-estacao', '');
    await salvar(page);
    await expect(page.locator('body')).toContainText('3 leituras importadas');
    const [p] = await pedidos(page, 'rh_registrar_medicoes');
    expect(p.args.p_medicoes.find(m => m.nivel_cm === 1180.5)).toEqual({ estacao_id: 'e1', data_hora: '2026-03-10T08:00:00-05:00', nivel_cm: 1180.5, chuva_mm: 12.5, vazao_m3s: null, origem: 'importacao' });
  });

  test('arquivo grande vai em partes de mil', async ({ page }) => {
    await F.estacoes(page, { busca: '?item=e4' });
    await det(page).locator('[data-imt-acao="importar"]').first().click();
    const linhas = Array.from({ length: 2300 }, (_, i) => { const d = new Date(Date.UTC(2026, 0, 1, i)); return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)};${600 + i % 90}` });
    await page.setInputFiles('#imp-arquivo', arquivo('data;nivel\n' + linhas.join('\n')));
    await expect(page.locator('#imp-resumo')).toContainText('2.300');
    await salvar(page);
    await expect(page.locator('body')).toContainText('2300 leituras importadas');
    expect((await pedidos(page, 'rh_registrar_medicoes')).map(p => p.args.p_medicoes.length)).toEqual([1000, 1000, 300]);
  });

  test('rios no dia: a conta é do banco, o dia é o do Acre e o rio leva à estação', async ({ page }) => {
    await F.estacoes(page, { busca: '?ver=dia' });
    const t = page.locator('#rhe-diario tbody tr');
    await expect(t).toHaveCount(2);
    await expect(t.first()).toContainText('+215 cm');
    await expect(t.nth(1)).toContainText('Sem cota cadastrada');
    expect((await pedidos(page, 'rh_relatorio_diario')).map(p => p.args)).toEqual([{ p_data: '2026-12-16' }]);
    const baixa = page.waitForEvent('download');
    await page.click('#rhe-dia-csv');
    expect((await baixa).suggestedFilename()).toBe('rios-2026-12-16.csv');
    await t.first().getByRole('button', { name: 'Ponte Metálica' }).click();
    await expect(det(page)).toContainText('Acima da cota de alerta');
  });

  test('às 22h no Acre o dia do relatório ainda é o de hoje, e dia sem leitura não vira tabela vazia', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-16T22:00:00-05:00') });
    await F.estacoes(page, { busca: '?ver=dia', mudar: t => { t.dia = [] } });
    await page.clock.setFixedTime(new Date('2026-12-16T22:00:00-05:00'));
    await page.reload();
    await expect(page.locator('#rhe-data')).toHaveValue('2026-12-16');
    await expect(page.locator('#rhe-diario')).toContainText('Nenhuma leitura neste dia.');
    await expect(page.locator('#rhe-dia-pdf')).toBeDisabled();
  });

  test('mapa: um ponto por estação com lugar, e o ponto abre a ficha', async ({ page }) => {
    await F.estacoes(page, { busca: '?ver=mapa', mudar: t => { t.estacoes.forEach((e, i) => { if (e.lat) e.lat -= i / 4 }) } });
    await expect(page.locator('#rhe-mapa-frase')).toContainText('4 estações no mapa. 1 ainda não tem');
    const pontos = page.locator('#rhe-mapa-caixa path.leaflet-interactive[fill-opacity="0.9"]');
    await expect(pontos).toHaveCount(4);
    await page.waitForTimeout(400);
    await pontos.first().click({ force: true });
    await expect(det(page)).toContainText('Ponte Metálica');
  });

  test('quem só vê não muda nada; lista vazia orienta', async ({ page }) => {
    await F.estacoes(page, { nivel: 'visualizar', busca: '?item=e4' });
    await expect(det(page)).toContainText('Nunca mandou leitura');
    await expect(page.locator('[data-cad-novo], [data-rhe="importar"]')).toHaveCount(0);
    await expect(det(page).locator('[data-imt-acao]')).toHaveCount(0);
    await F.estacoes(page, { mudar: t => { t.estacoes = [] } });
    await expect(page.locator('#rhe-estacoes')).toContainText('Nenhuma estação cadastrada.');
  });

  const CASOS = [['estacoes', '?item=e1', ''], ['estacoes', '?item=e4', ''], ['estacoes', '?item=e1', 'editar'], ['estacoes', '?item=e3', 'cotas'], ['estacoes', '?item=e4', 'importar'], ['estacoes', '', 'novo'], ['estacoes', '?ver=dia', ''], ['estacoes', '?ver=mapa', '']];
  for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro'], [320, 'escuro']]) {
    test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => {
      test.setTimeout(120000);
      await aparencia(page, F, CASOS, { tema, largura, semLista: /ver=/ });
    });
  }
});
