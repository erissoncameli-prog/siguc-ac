// ── Mapa das UCs · Consultar imóvel, CAR no Catálogo e janela do relatório ──
// Executar: npx playwright test tests/mapa-car-consulta.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Defeitos das janelas antigas, cada um com o seu teste: situação da planilha (vazia em 8 de cada 10) no lugar da do
// SICAR; busca por pedaço do número registrando um acesso a titular por resultado; número do recibo (com pontos) que
// não era achado; município que trazia os vizinhos; painel que reabria com a caixa desmarcada; cor que se perdia.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const textosRuins = require('./fixtures/contraste.js');
const { EMOJI, A, B, F, abrir } = require('./fixtures/mapa-car.js');
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } });

const HASH = '4A39B6F4C47C482CA32889ADA37C8B58';
const linha = (cod, nome, extra) => ({ cod_imovel: cod, nom_imovel: nome, nome_compl: 'Titular de Exemplo', nom_munici: 'Tarauacá', num_area_i: 100, condicao_i: null, ...extra });
const PLANILHA = [linha('AC-TESTE-A', 'Colônia Esperança'), linha('AC-TESTE-B', 'Colônia Esperança II', { condicao_i: 'Em análise' }), linha('AC-TESTE-SUMIU', 'Colônia Esperança Velha')];

// O SICAR falso guarda cada pedido e responde pelos códigos da lista, pelo pedaço ou pelo município
async function sicar(page, o = {}) {
  await page.evaluate(({ feats, muitos }) => {
    window.__sicar = []; window.__sicarFora = false;
    window._carFetchJson = async url => {
      const q = decodeURIComponent(url); __sicar.push(q);
      if (window.__sicarFora) throw new Error('fora do ar');
      const l = [...q.matchAll(/'(AC-[A-Z0-9-]+)'/g)].map(m => m[1]), parte = q.match(/LIKE '%([^%]*)%'/)?.[1], mun = q.match(/municipio='([^']*)'/)?.[1];
      const base = muitos ? Array.from({ length: muitos }, (_, i) => ({ ...feats[0], properties: { ...feats[0].properties, cod_imovel: 'AC-1200609-' + i } })) : feats;
      const r = base.filter(f => { const p = f.properties; return l.length ? l.includes(p.cod_imovel) : parte ? p.cod_imovel.includes(parte) : mun ? p.municipio === mun : true });
      return { totalFeatures: r.length, features: r };
    };
  }, { feats: [A, B, F], muitos: o.muitos });
}
const janela = page => page.locator('#car-consulta-overlay');
async function consultar(page, termo) {
  await page.evaluate(() => { wgAbrirTema('car'); abrirConsultaCAR() });
  await page.fill('#car-consulta-input', termo);
  await page.keyboard.press('Enter');
}
const acessos = page => page.evaluate(() => __rpc.filter(r => r[0] === 'car_consultar_local').length);

test('nome: a situação vem do SICAR, não da planilha; quem saiu do SICAR não pode ser marcado; sem registrar acesso', async ({ page }) => {
  await abrir(page, { planilha: PLANILHA }); await sicar(page);
  await consultar(page, 'colonia esperanca');
  await expect(page.locator('.ccs-l')).toHaveCount(3);
  await expect(page.locator('.ccs-l').nth(0)).toContainText('Ativo, aguardando análise');
  await expect(page.locator('.ccs-l').nth(1)).toContainText('Cancelado por decisão administrativa');
  await expect(page.locator('.ccs-l').nth(1), 'a planilha dizia "Em análise"').not.toContainText('Em análise');
  await expect(page.locator('.ccs-l').nth(2)).toContainText('Não está mais no SICAR');
  await expect(page.locator('.ccs-l input').nth(2)).toBeDisabled();
  expect(await page.evaluate(() => __rpc.find(r => r[0] === 'car_buscar_local')[1])).toEqual({ p_tipo: 'nome', p_termo: 'colonia esperanca' });
  expect(await acessos(page), 'procurar não abre o cadastro de ninguém').toBe(0);
  await page.check('#ccs-todos');
  await expect(page.locator('#ccs-conta')).toHaveText('2 marcados');
});

test('SICAR fora do ar: "não conferida", nunca a situação da planilha; tentar de novo confere', async ({ page }) => {
  await abrir(page, { planilha: PLANILHA }); await sicar(page);
  await page.evaluate(() => { __sicarFora = true });
  await consultar(page, 'colonia esperanca');
  await expect(janela(page)).toContainText('O SICAR não respondeu: a situação não foi conferida.');
  await expect(page.locator('.ccs-l').nth(1)).toContainText('Situação não conferida');
  await expect(page.locator('.ccs-l').nth(1)).not.toContainText('Em análise');
  await page.evaluate(() => { __sicarFora = false });
  await page.click('[data-ccs="sicar"]');
  await expect(page.locator('.ccs-l').nth(1)).toContainText('Cancelado');
  await expect(janela(page)).not.toContainText('não foi conferida');
  await page.evaluate(() => { __sicarFora = true });
  await page.fill('#car-consulta-input', 'AC-1200609-4A39'); await page.keyboard.press('Enter');
  await expect(janela(page)).toContainText('Não quer dizer que o imóvel não existe.');
});

test('o que se digita: CPF, CNPJ, número do recibo com pontos, pedaço do número, nome com hífen', async ({ page }) => {
  await abrir(page);
  const t = x => page.evaluate(v => { const r = ccsTipo(v); return [r.tipo, r.valor, !!r.inteiro] }, x);
  expect(await t('123.456.789-01')).toEqual(['cpf', '12345678901', false]);
  expect(await t('12.345.678/0001-90')).toEqual(['cnpj', '12345678000190', false]);
  expect(await t('123.456')).toEqual(['', undefined, false]);
  expect(await page.evaluate(() => ccsTipo('123.456').dica)).toBe('Um CPF tem 11 números e um CNPJ tem 14. Aqui há 6.');
  expect(await t('ac-1200609-4A39.B6F4.C47C.482C.A328.89AD.A37C.8B58')).toEqual(['car', 'AC-1200609-' + HASH, true]);
  expect(await t('4a39b6f4c47c')).toEqual(['car', '4A39B6F4C47C', false]);
  expect(await t('Seringal Santo-Antônio-II'), 'hífen no nome não é número do CAR').toEqual(['nome', 'Seringal Santo-Antônio-II', false]);
  expect(await t("Boca d'Água")).toEqual(['nome', "Boca d'Água", false]);
  expect((await t('ab'))[0]).toBe('');
});

test('número do CAR: um resultado já vem marcado e com o titular; pedaço com muitos não registra acesso a cada um', async ({ page }) => {
  await abrir(page, { local: { cod_imovel: 'x', nom_imovel: 'Fazenda Um', nome_compl: 'Titular de Exemplo', cpf_cnpj: '12345678945' } }); await sicar(page);
  await consultar(page, 'AC-1200609-' + HASH);
  await expect(janela(page)).toContainText('Nenhum imóvel encontrado');
  await sicar(page, { muitos: 1 });
  await page.fill('#car-consulta-input', 'AC-1200609'); await page.keyboard.press('Enter');
  await expect(page.locator('.ccs-l')).toHaveCount(1);
  await expect(page.locator('.ccs-l')).toContainText('Fazenda Um');
  await expect(page.locator('.ccs-l input')).toBeChecked();
  await expect(janela(page), 'o documento só no painel do imóvel').not.toContainText(/456|789/);
  expect(await acessos(page)).toBe(1);
  await sicar(page, { muitos: 40 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.ccs-l')).toHaveCount(40);
  await expect(janela(page)).toContainText('O nome do titular aparece ao abrir cada imóvel.');
  expect(await acessos(page), '40 resultados não são 40 consultas a titulares').toBe(1);
  expect(await page.evaluate(() => __sicar.every(q => /propertyName=/.test(q))), 'a lista não baixa os desenhos').toBe(true);
});

test('mostrar no mapa: aparece mesmo com a situação desmarcada, abre o painel e a consulta não vira link da UC', async ({ page }) => {
  await abrir(page, { planilha: PLANILHA }); await sicar(page);
  await page.evaluate(async () => { await toggleCamadaCAR({ checked: true }); _carStatusAtivos.delete('cancelado'); _aplicarCamadaCAR() });
  expect(await page.evaluate(() => carAreaAtual())).toEqual({ modo: 'uc', chave: 'Rio Gregório' });
  await consultar(page, 'colonia esperanca');
  await page.locator('.ccs-l input').nth(1).check();
  await expect(page.locator('#ccs-mostrar')).toHaveClass(/car-ouro/);
  await expect(page.locator('#ccs-buscar'), 'um botão amarelo por vez').not.toHaveClass(/car-ouro/);
  await page.click('#ccs-mostrar');
  await expect(janela(page)).toBeHidden();
  await expect(page.locator('#car-det-panel')).toContainText('AC-TESTE-B');
  expect(await page.evaluate(() => _carLayer.getLayers().length)).toBe(1);
  await expect(page.locator('#car-status-txt')).toContainText('1 imóvel da consulta');
  expect(await page.evaluate(() => carAreaAtual()), 'o link da vista não leva a UC de antes').toBeNull();
  await expect(page.locator('#car-sel-uc')).toHaveValue('');
});

test('painel do CAR: reabre como está no mapa; situação e cor valem na hora e ficam guardadas', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { _ctm.onde = 'na UC Rio Gregório'; await toggleCamadaCAR({ checked: true }); wgAbrirTema('car') });
  await expect(page.locator('#car-toggle')).toBeChecked();
  await expect(page.locator('#car-sel-uc')).toHaveValue('Rio Gregório');
  await expect(page.locator('#car-status-txt')).toContainText('3 imóveis na UC Rio Gregório');
  await expect(page.locator('.ctm-linha')).toHaveText([/Aguardando análise\s*1/, /Já analisado\s*1/, /Cancelado\s*1/]);      // "Analisado, aguardando…" não é aguardando análise
  await page.uncheck('[data-ctm-st="cancelado"]');
  await expect(page.locator('#car-status-txt')).toContainText('Só 2 estão à vista.');
  expect(await page.evaluate(() => _carLayer.getLayers().length)).toBe(2);
  await page.click('[data-ctm="todas"]');
  expect(await page.evaluate(() => _carLayer.getLayers().length)).toBe(3);

  await page.click('.ctm-cor[data-v="aguardando"]');
  await page.click('.ctm-paleta [data-cor="#0072B2"]');
  const cor = () => page.evaluate(() => { let c; _carLayer.eachLayer(l => { if (l.feature.properties.cod_imovel === 'AC-TESTE-A') c = l.options.color }); return c.toLowerCase() });
  expect(await cor()).toBe('#0072b2');
  await expect(page.locator('.ctm-paleta'), 'a paleta continua aberta').toBeVisible();
  await page.click('.ctm-ap summary');
  await page.locator('[data-ctm-ap="strokeWidth"]').fill('4');
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('siguc_car_aparencia')))).toMatchObject({ strokeWidth: 4, cores: { aguardando: '#0072B2' } });
  expect(await page.evaluate(() => WV_CHAVES_CONTA.includes('siguc_car_aparencia')), 'vai para a conta').toBe(true);

  // fechar e abrir de novo o tema: nada do que está no mapa muda na tela
  await page.evaluate(() => { wgFechar(); toggleLayerBar('car'); toggleLayerBar('car') });
  await page.evaluate(() => wgAbrir('catalogo'));
  await expect(page.locator('#car-toggle')).toBeChecked();
  await expect(page.locator('.ctm-linha')).toHaveCount(3);
  await page.click('.ctm-ap summary'); await page.click('[data-ctm="padrao"]');
  expect(await cor()).toBe('#d97706');
  // desligar por Camadas ativas, com o painel do CAR fechado, desliga de verdade; religar devolve os imóveis
  await page.evaluate(() => { toggleLayerBar('car'); return null });
  await page.evaluate(async () => { await MapaCatalogo.ligar('car', false) });
  expect(await page.evaluate(() => _carLayer === null)).toBe(true);
  await page.evaluate(async () => { await MapaCatalogo.ligar('car', true) });
  expect(await page.evaluate(() => _carLayer.getLayers().length)).toBe(3);
});

test('por município: pede pelo município do SICAR, não pelo retângulo que traz os vizinhos', async ({ page }) => {
  await abrir(page); await sicar(page);
  await page.evaluate(async () => { await toggleCamadaCAR({ checked: true }); wgAbrirTema('car') });
  await page.check('input[name="car-modo"][value="municipio"]');
  await page.waitForFunction(() => document.querySelectorAll('#car-sel-municipio option').length === 23);
  await page.selectOption('#car-sel-municipio', 'Tarauacá');
  await expect(page.locator('#car-status-txt')).toContainText('2 imóveis em Tarauacá');
  const q = await page.evaluate(() => __sicar.at(-1));
  expect(q).toContain("municipio='Tarauacá'"); expect(q).not.toContain('BBOX');
  await page.evaluate(() => { __sicarFora = true });
  await page.selectOption('#car-sel-municipio', 'Feijó');
  await expect(page.locator('#car-status-txt')).toContainText('O SICAR não respondeu.');
  await expect(page.locator('#car-status-txt')).toHaveClass(/cpn-er/);
});

test('relatório: opção que não dá para escolher diz por quê; o que se marca é o que vale; Esc fecha só a janela', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { _carUCAtual = 'mun_Tarauacá'; irParaCAR('AC-TESTE-A') });
  await page.click('[data-cpn="relatorio"]');
  const m = page.locator('#rel-modal');
  await expect(page.locator('#rel-esc-atual')).toBeChecked();
  await expect(page.locator('#rel-esc-marc')).toBeDisabled(); await expect(m).toContainText('Nenhum imóvel está marcado.');
  await expect(page.locator('#rel-esc-uc')).toBeDisabled(); await expect(m).toContainText('Para esta opção, carregue o CAR por UC.');
  await page.check('#rel-modo-sint'); await page.check('#rel-fundo-sem');
  expect(await page.evaluate(() => [_relEscopo, _relModo, _relFundo])).toEqual(['atual', 'sintetico', 'sem']);
  await page.keyboard.press('Escape');
  await expect(page.locator('#rel-modal-overlay')).toHaveCount(0);
  await expect(page.locator('#car-det-panel')).toBeVisible();
});

for (const [nome, tema, celular] of [['claro', 'claro'], ['escuro', 'escuro'], ['celular', 'claro', true]]) test(`aparência das janelas (${nome}): contraste, letra, sem emoji, nada para o lado, dedo`, async ({ page }) => {
  await abrir(page, { planilha: PLANILHA, celular }); await sicar(page);
  await page.evaluate(t => SigucTema.definir ? SigucTema.definir(t) : document.documentElement.setAttribute('data-tema', t), tema);
  await consultar(page, 'colonia esperanca');
  await expect(page.locator('.ccs-l').nth(2)).toContainText('Não está mais');
  await page.locator('.ccs-l input').first().check();
  const confere = async sel => {
    expect(await textosRuins(page, sel + ' *')).toEqual([]);
    expect(await page.locator(sel).innerText()).not.toMatch(EMOJI);
    expect(await page.evaluate(s => { const e = document.querySelector(s); return [...e.querySelectorAll('*'), e].filter(x => x.offsetParent && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible' && !x.closest('.table-wrap') && !/INPUT|SELECT/.test(x.tagName)).map(x => x.className) }, sel)).toEqual([]);
    if (celular) expect(await page.evaluate(s => [...document.querySelectorAll(`${s} :is(.btn, summary, .ctm-chk)`)].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => b.textContent.trim()), sel)).toEqual([]);
  };
  await confere('#car-consulta-overlay .modal');
  await page.evaluate(() => { fecharConsultaCAR(); wgFechar(); irParaCAR('AC-TESTE-A'); abrirModalRelatorio() });
  await page.click('.rlm-cam summary');
  await confere('#rel-modal');
  await page.evaluate(async () => { _fecharModalRelatorio(); fecharDetalhesCAR(); await toggleCamadaCAR({ checked: true }); wgAbrirTema('car') });
  await page.click('.ctm-ap summary');
  await confere('.ctm');
  await page.evaluate(() => _abrirRelatorioZonasLote([{ f: { properties: { uc_nome: 'Antimary', zona_codigo: 'ZP' } }, d: { totalGeral: 12.5, areaZona: 1000 } }]));
  await confere('#zonas-relatorio-overlay .modal');
  await page.keyboard.press('Escape');
  await expect(page.locator('#zonas-relatorio-overlay.aberto')).toHaveCount(0);
});
