// ── Painel de Fogo e Desmatamento · agregações e gráficos ─────────
// Executar: npx playwright test tests/painel-fogo-desmatamento.test.js
// (não precisa de servidor — carrega js/painel-fogo-desmatamento.js direto)
//
// O que este teste trava:
//  - filtro de LOCAL (Acre todo / todas as UCs / uma UC) recorta fogo e
//    desmatamento do jeito certo, e o período também;
//  - "Acre todo" usa a área dos polígonos publicada pelo INPE, nunca a
//    soma das UCs;
//  - TAXA OFICIAL do INPE (migration 361) é série à parte: card próprio só
//    em "Acre todo", estimativa vazada, nunca somada aos polígonos nem
//    misturada no gráfico de área ou na tendência;
//  - ano sem registro vira null (buraco declarado), nunca zero;
//  - ano em curso sai marcado como parcial;
//  - rosca: "dentro × fora" soma o total do Acre; com uma UC escolhida,
//    vira "nesta UC × restante";
//  - ranking lista todas as UCs, em ordem, e a UC filtrada é destacada;
//  - cada gráfico desenha SVG com <title> por ponto (teclado/tabela) e
//    diz "sem dados" em vez de desenhar um gráfico vazio;
//  - filtro por ESFERA (federal/estadual/municipal) recorta tudo e a
//    rosca vira "UCs federais × restante do Acre";
//  - FONTE dos focos: BDQueimadas é série à parte (ano inteiro, 12 meses,
//    nunca parcial) — nunca somada com a do FIRMS;
//  - TENDÊNCIA (Mann-Kendall + Sen) contra séries de resposta conhecida:
//    sobe, desce, oscila sem direção, ano extremo não arrasta a reta, e
//    ano parcial/sem dado fica fora da conta;
//  - SALDO desmatado × floresta que resta: soma o acumulado até 2007 + a
//    série anual + o resíduo (no ano da detecção); "Acre todo" usa os
//    números do estado, UC/esfera a interseção; o ano segue o "Até" e
//    para no último PRODES publicado;
//  - MUNICÍPIO (migration 345): recorta focos/desmatamento/saldo pelas
//    tabelas *_mun_*, ranking dos municípios com o escolhido destacado;
//  - filtro EM ETAPAS: cada nível revela só o próximo campo, a trilha
//    volta um nível, e o recorte sobrevive no endereço (#…).

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) {
  test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
}
const ARQ = path.join(__dirname, '..', 'js', 'painel-fogo-desmatamento.js');

const DADOS = {
  ucs: [
    { id: 'A', nome: 'RESEX Chico Mendes', grupo: 'uso_sustentavel', esfera: 'federal' },
    { id: 'B', nome: 'Parque Estadual Chandless', grupo: 'protecao_integral', esfera: 'estadual' },
  ],
  bdqUcMes: [
    { ano: 2024, mes: 2, uc_id: null, focos: 7 },
    { ano: 2024, mes: 9, uc_id: 'A', focos: 40 },
    { ano: 2024, mes: 9, uc_id: null, focos: 353 },
    { ano: 2025, mes: 9, uc_id: 'B', focos: 4 },
  ],
  bdqResumo: [{ ano: 2024, focos: 400 }, { ano: 2025, focos: 4 }],
  cobertura: [
    { classe: 'area_total', ano: 0, uc_id: null, area_ha: 1000000 },
    { classe: 'd2007', ano: 2007, uc_id: null, area_ha: 100000 },
    { classe: 'residuo', ano: 2024, uc_id: null, area_ha: 1000 },
    { classe: 'nao_floresta', ano: 2007, uc_id: null, area_ha: 500 },
    { classe: 'hidrografia', ano: 2007, uc_id: null, area_ha: 1500 },
    { classe: 'area_total', ano: 0, uc_id: 'A', area_ha: 100000 },
    { classe: 'd2007', ano: 2007, uc_id: 'A', area_ha: 5000 },
    { classe: 'residuo', ano: 2025, uc_id: 'A', area_ha: 100 },
    { classe: 'area_total', ano: 0, uc_id: 'B', area_ha: 50000 },
    { classe: 'd2007', ano: 2007, uc_id: 'B', area_ha: 0 },
    { classe: 'area_total', ano: 0, uc_id: null, cd_ibge: 'M1', area_ha: 500000 },
    { classe: 'd2007', ano: 2007, uc_id: null, cd_ibge: 'M1', area_ha: 50000 },
  ],
  // Municípios (migration 345): somam o mesmo total do estado.
  municipios: [{ cd_ibge: 'M1', nome: 'Rio Branco' }, { cd_ibge: 'M2', nome: 'Feijó' }],
  focosMunMes: [
    { ano: 2024, mes: 8, cd_ibge: 'M1', focos: 600 },
    { ano: 2024, mes: 9, cd_ibge: 'M2', focos: 410 },
    { ano: 2026, mes: 8, cd_ibge: 'M1', focos: 55 },
  ],
  prodesMunAno: [
    { ano: 2024, cd_ibge: 'M1', poligonos: 3000, area_ha: 30000 },
    { ano: 2024, cd_ibge: 'M2', poligonos: 2699, area_ha: 11135 },
  ],
  focosUcMes: [
    { ano: 2024, mes: 8, uc_id: 'A', focos: 100 },
    { ano: 2024, mes: 9, uc_id: 'B', focos: 10 },
    { ano: 2024, mes: 9, uc_id: null, focos: 900 },
    { ano: 2026, mes: 8, uc_id: 'A', focos: 5 },
    { ano: 2026, mes: 8, uc_id: null, focos: 50 },
  ],
  focosResumo: [
    { ano: 2024, focos: 1010, origem: 'serie_historica' },
    { ano: 2026, focos: 55, origem: 'firms_diario' },
  ],
  prodesAno: [
    { ano: 2024, poligonos: 5699, area_ha: 41135 },
    { ano: 2025, poligonos: 5096, area_ha: 27546 },
  ],
  prodesUcAno: [
    { ano: 2024, uc_id: 'A', poligonos: 721, area_ha: 4305 },
    { ano: 2024, uc_id: 'B', poligonos: 3, area_ha: 12 },
    { ano: 2025, uc_id: 'A', poligonos: 500, area_ha: 3000 },
  ],
};
const F = (x) => Object.assign({ tipo: 'ambos', escopo: '', anoIni: 2024, anoFim: 2026, hoje: '2026-09-23T12:00:00' }, x);

async function carregar(page) {
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ path: ARQ });
}
async function rodar(page, fn, ...args) {
  return page.evaluate(({ fn, args, DADOS }) => {
    const conv = a => (a && a.hoje ? Object.assign({}, a, { hoje: new Date(a.hoje) }) : a);
    return window[fn](DADOS, ...args.map(conv));
  }, { fn, args, DADOS });
}

test('focos por ano: escopo, ano sem registro e ano parcial', async ({ page }) => {
  await carregar(page);
  expect(await rodar(page, 'pfdFocosPorAno', F({}))).toEqual([
    { ano: 2024, n: 1010, parcial: false },
    { ano: 2025, n: null, parcial: false },     // sem registro ≠ zero
    { ano: 2026, n: 55, parcial: true },
  ]);
  const ucs = await rodar(page, 'pfdFocosPorAno', F({ escopo: 'ucs' }));
  expect(ucs.map(p => p.n)).toEqual([110, null, 5]);
  const b = await rodar(page, 'pfdFocosPorAno', F({ escopo: 'B' }));
  expect(b.map(p => p.n)).toEqual([10, null, 0]);  // ano COM registro, zero na UC
});

test('focos por mês somam o período e respeitam o local', async ({ page }) => {
  await carregar(page);
  const m = await rodar(page, 'pfdFocosPorMes', F({ escopo: 'A' }));
  expect(m).toEqual([{ mes: 7, n: 0 }, { mes: 8, n: 105 }, { mes: 9, n: 0 }, { mes: 10, n: 0 }, { mes: 11, n: 0 }]);
});

test('desmatamento: Acre todo = área dos polígonos do INPE; UC = interseção; sem PRODES = null', async ({ page }) => {
  await carregar(page);
  const acre = await rodar(page, 'pfdDesmatPorAno', F({}));
  expect(acre.map(p => p.ha)).toEqual([41135, 27546, null]);
  const ucs = await rodar(page, 'pfdDesmatPorAno', F({ escopo: 'ucs' }));
  expect(ucs.map(p => p.ha)).toEqual([4317, 3000, null]);
  const b = await rodar(page, 'pfdDesmatPorAno', F({ escopo: 'B' }));
  expect(b.map(p => p.ha)).toEqual([12, 0, null]);
});

test('taxa oficial: série à parte, só no Acre todo, estimativa marcada, nunca somada aos polígonos', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const d = {
      prodesAno: [{ ano: 2024, poligonos: 5699, area_ha: 41135 }, { ano: 2025, poligonos: 5096, area_ha: 27546 }],
      prodesTaxa: [
        { uf: 'AC', ano: 2024, km2: 449, tipo: 'consolidada', km2_estimado: 448 },
        { uf: 'AC', ano: 2025, km2: 324, tipo: 'consolidada', km2_estimado: null, divulgado_em: '2026-10-16' },
        { uf: 'AC', ano: 2026, km2: 252, tipo: 'estimada', km2_estimado: null, divulgado_em: '2026-10-16' },
      ],
    };
    const f = { escopo: '', anoIni: 2024, anoFim: 2026 };
    const t = pfdTaxaOficial(d, f);
    const html = pfdTaxaCardHTML(t);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const barras = [...doc.querySelectorAll('svg path')];
    return {
      t, html: doc.body.textContent.replace(/\s+/g, ' '),
      vazadas: barras.filter(b => b.getAttribute('stroke-dasharray')).map(b => b.querySelector('title').textContent),
      solidas: barras.filter(b => !b.getAttribute('stroke-dasharray')).length,
      ate2025: pfdTaxaOficial(d, { escopo: '', anoIni: 2024, anoFim: 2025 }).ultimo,
      uc: pfdTaxaOficial(d, { escopo: 'A', anoIni: 2024, anoFim: 2026 }),
      mun: pfdTaxaOficial(d, { escopo: 'mun:1200401', anoIni: 2024, anoFim: 2026 }),
      semSerie: pfdTaxaOficial({ prodesAno: d.prodesAno }, f),
      areaAcre: pfdDesmatPorAno(d, f).map(p => p.ha),
    };
  });
  expect(r.t.ultimo).toEqual({ ano: 2026, km2: 252, tipo: 'estimada', km2_estimado: null });
  expect(r.t.variacao).toBeCloseTo(-22.22, 1);
  expect(r.t.semPoligonos).toEqual([2026]);
  expect(r.t.par).toEqual({ ano: 2025, taxa: 324, poligonos: 275.46 });
  expect(r.html).toContain('252 km²');
  expect(r.html).toContain('Estimativa');
  expect(r.html).toContain('queda de 22,2% em relação a 2025 (324 km²)');
  expect(r.html).toContain('1º semestre de 2027');
  expect(r.html).toMatch(/taxa oficial foi 324 km² e os polígonos mapeados somam 275 km²/);
  expect(r.vazadas).toEqual(['2026 (estimativa) — 252 km²']);   // estimativa nunca sólida
  expect(r.solidas).toBe(2);
  expect(r.ate2025).toEqual({ ano: 2025, km2: 324, tipo: 'consolidada', km2_estimado: null });
  expect(r.uc).toBeNull();      // INPE não publica taxa por UC
  expect(r.mun).toBeNull();     // nem por município
  expect(r.semSerie).toBeNull();
  expect(r.areaAcre).toEqual([41135, 27546, null]);   // a taxa nunca vira área de polígono
});

test('acumulado ignora ano sem dado sem zerar a soma', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => pfdAcumulado([{ ha: 10 }, { ha: null }, { ha: 5 }], 'ha').map(p => p.acumulado));
  expect(r).toEqual([10, null, 15]);
});

test('rosca dentro × fora e "nesta UC × restante"', async ({ page }) => {
  await carregar(page);
  const fogo = await rodar(page, 'pfdDentroFora', F({}), 'queimada');
  expect(fogo.map(i => [i.rotulo, i.n])).toEqual([['Dentro de UCs', 115], ['Fora de UCs', 950]]);
  const umaUC = await rodar(page, 'pfdDentroFora', F({ escopo: 'A' }), 'desmatamento');
  expect(umaUC.map(i => [i.rotulo, i.n])).toEqual([['Nesta UC', 7305], ['Restante do Acre', 41135 + 27546 - 7305]]);
});

test('ranking lista todas as UCs em ordem decrescente', async ({ page }) => {
  await carregar(page);
  const r = await rodar(page, 'pfdRankingUC', F({}), 'desmatamento');
  expect(r.map(i => [i.nome, i.valor])).toEqual([['RESEX Chico Mendes', 7305], ['Parque Estadual Chandless', 12]]);
});

test('KPIs: total, ano de pico e anos sem dado', async ({ page }) => {
  await carregar(page);
  const k = await rodar(page, 'pfdKpis', F({}));
  expect(k.focos).toBe(1065);
  expect(k.anoPicoFoco.ano).toBe(2024);
  expect(k.areaHa).toBe(68681);
  expect(k.anosSemFoco).toEqual([2025]);
  expect(k.anosSemDesm).toEqual([2026]);
  expect(k.anoParcial).toBe(2026);
});

test('gráficos desenham SVG com <title> por ponto e avisam quando vazios', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const div = document.createElement('div');
    const out = {};
    const conta = html => { div.innerHTML = html; return { svg: !!div.querySelector('svg'), titulos: div.querySelectorAll('svg title').length, vazio: !!div.querySelector('.pfd-vazio') }; };
    const serie = [{ rotulo: '2024', valor: 10 }, { rotulo: '2025', valor: null }, { rotulo: '2026', valor: 4, parcial: true }];
    out.linha = conta(pfdLinhaHTML(serie, { cor: '#EA580C', unidade: 'focos', rotulo: 'x' }));
    out.area = conta(pfdAreaHTML(serie, { cor: '#166534', unidade: 'ha', rotulo: 'x' }));
    out.barras = conta(pfdBarrasHTML(serie, { cor: '#166534', unidade: 'ha', rotulo: 'x' }));
    out.ranking = conta(pfdRankingHTML([{ uc_id: 'A', nome: 'A', valor: 3 }, { uc_id: 'B', nome: 'B', valor: 0 }], { cor: '#EA580C', unidade: 'focos', rotulo: 'x' }));
    out.rosca = conta(pfdRoscaHTML([{ rotulo: 'Dentro', n: 3, cor: '#2F9E5B' }, { rotulo: 'Fora', n: 1, cor: '#F59E0B' }], { unidade: 'focos', rotulo: 'x' }));
    out.linhaVazia = conta(pfdLinhaHTML([{ rotulo: '2024', valor: null }], { cor: '#EA580C', unidade: 'focos', rotulo: 'x' }));
    out.roscaVazia = conta(pfdRoscaHTML([{ rotulo: 'a', n: 0, cor: '#000' }], { unidade: 'focos', rotulo: 'x' }));
    // o ponto do ano parcial é vazado
    div.innerHTML = pfdLinhaHTML(serie, { cor: '#EA580C', unidade: 'focos', rotulo: 'x' });
    out.parcialVazado = [...div.querySelectorAll('circle')].some(c => c.getAttribute('fill') === '#fff' && /parcial/.test(c.textContent));
    return out;
  });
  expect(r.linha).toEqual({ svg: true, titulos: 2, vazio: false });   // ano null não vira ponto
  expect(r.area).toEqual({ svg: true, titulos: 2, vazio: false });
  expect(r.barras).toEqual({ svg: true, titulos: 2, vazio: false });
  expect(r.ranking).toEqual({ svg: true, titulos: 1, vazio: false });  // UC com zero fica fora
  expect(r.rosca).toEqual({ svg: true, titulos: 2, vazio: false });
  expect(r.linhaVazia.vazio).toBe(true);
  expect(r.roscaVazia.vazio).toBe(true);
  expect(r.parcialVazado).toBe(true);
});

test('saldo: acumulado 2007 + anual + resíduo, por estado e por UC', async ({ page }) => {
  await carregar(page);
  // Acre: 100.000 (até 2007) + 41.135 (2024) + 1.000 (resíduo detectado em 2024)
  const acre = await rodar(page, 'pfdCobertura', F({ anoFim: 2024 }));
  expect(acre.anoRef).toBe(2024);
  expect(acre.desmatado).toBe(142135);
  expect(acre.resta).toBe(1000000 - 142135 - 2000);   // − não floresta − rios
  expect(acre.pctDesmatado).toBeCloseTo(14.2135, 3);
  expect(acre.serie.map(s => s.ano)).toEqual([2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]);
  expect(acre.serie[0].desmatado).toBe(100000);     // 2007 = só o acumulado
  // "Até" depois do último PRODES publicado para no último (2025)
  const depois = await rodar(page, 'pfdCobertura', F({ anoFim: 2026 }));
  expect(depois.anoRef).toBe(2025);
  expect(depois.desmatado).toBe(100000 + 41135 + 27546 + 1000);
  // UC: interseção (5.000) + anual da UC (4.305 + 3.000) + resíduo (100)
  const a = await rodar(page, 'pfdCobertura', F({ escopo: 'A', anoFim: 2026 }));
  expect(a.area).toBe(100000);
  expect(a.desmatado).toBe(5000 + 4305 + 3000 + 100);
  // esfera: soma das UCs daquela esfera, nunca os números do estado
  const est = await rodar(page, 'pfdCobertura', F({ escopo: 'esf:estadual', anoFim: 2026 }));
  expect(est.area).toBe(50000);
  expect(est.desmatado).toBe(12);
  // "Até" antes de 2007: mostra 2007 e avisa
  const antes = await rodar(page, 'pfdCobertura', F({ anoIni: 2003, anoFim: 2005 }));
  expect(antes.anoRef).toBe(2007);
  expect(antes.antesDoPeriodo).toBe(true);
  // sem base de cobertura: null, nunca 100% floresta inventado
  const vazio = await page.evaluate(() => pfdCobertura({ cobertura: [], prodesAno: [] }, { escopo: '', anoFim: 2024 }));
  expect(vazio).toBeNull();
});

test('área empilhada: faixas até o total, um alvo com <title> por ano', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const camadas = [{ chave: 'd', rotulo: 'Desmatado', cor: '#9A3412' }, { chave: 'f', rotulo: 'Floresta', cor: '#0D9488' }];
    const pontos = [2007, 2008, 2009].map((a, i) => ({ rotulo: String(a), valores: { d: 10 + i, f: 90 - i } }));
    const div = document.createElement('div');
    div.innerHTML = pfdEmpilhadaHTML(pontos, camadas, { total: 100, unidade: 'ha', rotulo: 'x' });
    const alvos = [...div.querySelectorAll('rect[data-gt-ponto]')].map(el => el.querySelector('title').textContent);
    const um = document.createElement('div');
    um.innerHTML = pfdEmpilhadaHTML(pontos.slice(0, 1), camadas, { total: 100, unidade: 'ha', rotulo: 'x' });
    return { alvos, faixas: div.querySelectorAll('svg path[fill="#9A3412"], svg path[fill="#0D9488"]').length,
      legenda: div.querySelector('.pfd-legenda').textContent.replace(/\s+/g, ' '), umAlvo: um.querySelectorAll('rect[data-gt-ponto]').length };
  });
  expect(r.faixas).toBe(2);
  expect(r.alvos).toEqual([
    '2007 — Desmatado 10 ha (10,0%) · Floresta 90 ha (90,0%)',
    '2008 — Desmatado 11 ha (11,0%) · Floresta 89 ha (89,0%)',
    '2009 — Desmatado 12 ha (12,0%) · Floresta 88 ha (88,0%)',
  ]);
  expect(r.legenda).toContain('Floresta 88 88,0%');   // legenda com o último ano
  expect(r.umAlvo).toBe(1);   // um ano só ainda desenha e navega
});

test('esfera: recorta focos e desmatamento só nas UCs daquela esfera', async ({ page }) => {
  await carregar(page);
  const fed = await rodar(page, 'pfdFocosPorAno', F({ escopo: 'esf:federal' }));
  expect(fed.map(p => p.n)).toEqual([100, null, 5]);
  const est = await rodar(page, 'pfdDesmatPorAno', F({ escopo: 'esf:estadual' }));
  expect(est.map(p => p.ha)).toEqual([12, 0, null]);
  const rosca = await rodar(page, 'pfdDentroFora', F({ escopo: 'esf:federal' }), 'queimada');
  expect(rosca.map(i => [i.rotulo, i.n])).toEqual([['UCs federais', 105], ['Restante do Acre', 960]]);
  const rank = await rodar(page, 'pfdRankingUC', F({ escopo: 'esf:estadual' }), 'desmatamento');
  expect(rank.map(i => i.nome)).toEqual(['Parque Estadual Chandless']);   // só a esfera escolhida
  const esf = await rodar(page, 'pfdPorEsfera', F({ escopo: 'ucs' }), 'desmatamento');
  expect(esf.map(i => [i.rotulo, i.n])).toEqual([['UCs federais', 7305], ['UCs estaduais', 12], ['UCs municipais', 0]]);
});

test('fonte BDQueimadas: série à parte, ano inteiro, sem ano parcial', async ({ page }) => {
  await carregar(page);
  const anos = await rodar(page, 'pfdFocosPorAno', F({ fonte: 'bdq' }));
  expect(anos).toEqual([
    { ano: 2024, n: 400, parcial: false },
    { ano: 2025, n: 4, parcial: false },
    { ano: 2026, n: null, parcial: false },    // ainda não publicado — nunca zero
  ]);
  const meses = await rodar(page, 'pfdFocosPorMes', F({ fonte: 'bdq' }));
  expect(meses.length).toBe(12);
  expect(meses.find(m => m.mes === 2).n).toBe(7);   // fora da temporada, mas conta no ano inteiro
  const uc = await rodar(page, 'pfdFocosPorAno', F({ fonte: 'bdq', escopo: 'A' }));
  expect(uc.map(p => p.n)).toEqual([40, 0, null]);
  // FIRMS continua intacto: as duas nunca se misturam
  const firms = await rodar(page, 'pfdFocosPorAno', F({}));
  expect(firms.map(p => p.n)).toEqual([1010, null, 55]);
});

test('tendência: Mann-Kendall + Sen contra séries de resposta conhecida', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const serie = vals => vals.map((v, i) => ({ ano: 2010 + i, valor: v }));
    const sobe = pfdTendencia(serie([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]));
    const desce = pfdTendencia(serie([100, 90, 80, 70, 60, 50, 40, 30, 20, 10]));
    const oscila = pfdTendencia(serie([5, 9, 4, 8, 5, 9, 4, 8]));
    const curta = pfdTendencia(serie([1, 2, 3, 4]));
    // ano extremo (seca) no meio de uma subida de 10/ano: Sen continua 10
    const comExtremo = serie([100, 110, 120, 130, 5000, 150, 160, 170, 180, 190]);
    const robusta = pfdTendencia(comExtremo);
    // parcial e sem dado ficam fora da conta
    const comParcial = pfdTendencia([...serie([10, 20, 30, 40, 50]), { ano: 2015, valor: 1, parcial: true }, { ano: 2016, valor: null }]);
    const duas = pfdTendencias([...serie([10, 20, 30, 40, 50, 60, 70, 80]), { ano: 2018, valor: 2, parcial: true }]);
    const frase = pfdTendenciaFrase(sobe, 'focos');
    return { sobe, desce, oscila, curta, robusta, comParcial, duas, frase };
  });
  expect(r.sobe.direcao).toBe('subindo');
  expect(r.sobe.inclinacao).toBe(10);
  expect(r.sobe.S).toBe(45);
  expect(r.sobe.p).toBeLessThan(0.001);   // z = 44/√125 ≈ 3,94
  expect(r.desce.direcao).toBe('caindo');
  expect(r.desce.inclinacao).toBe(-10);
  expect(r.oscila.direcao).toBe('estavel');
  expect(r.oscila.p).toBeGreaterThan(0.05);
  expect(r.curta.insuficiente).toBe(true);
  expect(r.robusta.inclinacao).toBe(10);   // regressão comum daria bem mais
  expect(r.robusta.direcao).toBe('subindo');
  expect(r.comParcial.n).toBe(5);
  expect(r.comParcial.anoFim).toBe(2014);
  expect(r.duas.total.anoIni).toBe(2010);
  expect(r.duas.recente.anoIni).toBe(2013);   // últimos 5 anos FECHADOS
  expect(r.duas.recente.anoFim).toBe(2017);
  expect(r.frase).toMatch(/^subindo · \+10 focos\/ano/);
});

test('gráfico de tendência: barras navegáveis + retas rotuladas, veredito com texto', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const pontos = [10, 20, 30, 40, 50, 60].map((v, i) => ({ ano: 2019 + i, rotulo: String(2019 + i), valor: v }));
    pontos.push({ ano: 2025, rotulo: '2025', valor: 5, parcial: true });
    const tt = pfdTendencias(pontos);
    const div = document.createElement('div');
    div.innerHTML = pfdTendenciaHTML(pontos, tt, { cor: '#EA580C', unidade: 'focos', rotulo: 'x' });
    const barras = div.querySelectorAll('rect[data-gt-ponto]');
    const retas = [...div.querySelectorAll('line[stroke-width="3"], line[stroke-width="2.5"]')];
    div.innerHTML = pfdTendenciaResumoHTML(tt, 'focos');
    const itens = [...div.querySelectorAll('.pfd-tend-item')].map(li => [li.dataset.direcao, li.querySelector('.pfd-tend-veredito').textContent.trim()]);
    const insuf = document.createElement('div');
    insuf.innerHTML = pfdTendenciaResumoHTML(pfdTendencias(pontos.slice(0, 3)), 'focos');
    return {
      barras: barras.length,
      parcialTitulo: [...barras].some(b => /fora da tendência/.test(b.textContent)),
      retas: retas.map(l => l.querySelector('title').textContent),
      itens,
      insuf: insuf.textContent.replace(/\s+/g, ' '),
    };
  });
  expect(r.barras).toBe(7);
  expect(r.parcialTitulo).toBe(true);
  expect(r.retas.length).toBe(2);
  expect(r.retas[0]).toMatch(/Tendência do período 2019–2024: subindo/);
  expect(r.itens).toEqual([['subindo', 'Subindo'], ['subindo', 'Subindo']]);
  expect(r.insuf).toContain('Dados insuficientes');
  expect(r.insuf).toContain('mínimo 5');
});

test('município: focos, desmatamento, ranking, rosca e saldo pelo cd_ibge', async ({ page }) => {
  await carregar(page);
  const m = F({ escopo: 'mun:M2' });
  expect(await rodar(page, 'pfdFocosPorAno', m)).toEqual([
    { ano: 2024, n: 410, parcial: false },
    { ano: 2025, n: null, parcial: false },
    { ano: 2026, n: 0, parcial: true },
  ]);
  const desm = await rodar(page, 'pfdDesmatPorAno', m);
  expect(desm.find(p => p.ano === 2024).ha).toBe(11135);
  expect(desm.find(p => p.ano === 2025).ha).toBeNull();          // sem linha municipal = sem dado, nunca zero
  const rank = await rodar(page, 'pfdRankingMun', F({}), 'queimada');
  expect(rank.map(r => [r.nome, r.valor])).toEqual([['Rio Branco', 655], ['Feijó', 410]]);
  expect(rank[0].uc_id).toBe('mun:M1');                           // mesma chave que o destaque usa
  const rosca = await rodar(page, 'pfdDentroFora', m, 'desmatamento');
  expect(rosca.map(r => r.rotulo)).toEqual(['Neste município', 'Restante do Acre']);
  expect(rosca[0].n).toBe(11135);
  expect(rosca[1].n).toBe(41135 + 27546 - 11135);
  const cob = await rodar(page, 'pfdCobertura', F({ escopo: 'mun:M1', anoFim: 2024 }));
  expect(cob.area).toBe(500000);
  expect(cob.d2007).toBe(50000);
  expect(cob.recente).toBe(30000);
  // a linha municipal da cobertura nunca entra no total do estado
  expect((await rodar(page, 'pfdCobertura', F({ anoFim: 2024 }))).area).toBe(1000000);
});

// ── Território e uso do solo (TerraClass, migration 347) ──────────
const TC = {
  tcClasses: [
    { codigo: 1, grupo: 'floresta' }, { codigo: 2, grupo: 'secundaria' }, { codigo: 11, grupo: 'pastagem' },
    { codigo: 15, grupo: 'agricultura' }, { codigo: 17, grupo: 'urbano' }, { codigo: 22, grupo: 'desmat_ano' },
    { codigo: 23, grupo: 'agua' },
  ],
  terraclass: [
    { ano: 2008, cd_ibge: 'M1', classe: 11, area_ha: 500 },
    { ano: 2008, cd_ibge: 'M1', classe: 2, area_ha: 300 },
    { ano: 2024, cd_ibge: 'M1', classe: 1, area_ha: 9000 },
    { ano: 2024, cd_ibge: 'M1', classe: 11, area_ha: 600 },
    { ano: 2024, cd_ibge: 'M1', classe: 2, area_ha: 200 },
    { ano: 2024, cd_ibge: 'M1', classe: 15, area_ha: 100 },
    { ano: 2024, cd_ibge: 'M1', classe: 22, area_ha: 50 },
    { ano: 2024, cd_ibge: 'M1', classe: 23, area_ha: 40 },
    { ano: 2024, cd_ibge: 'M2', classe: 11, area_ha: 1000 },
    { ano: 2024, cd_ibge: 'M2', classe: 17, area_ha: 50 },
  ],
};
test('uso do solo: agrupa o TerraClass, ano mais próximo do "Até", Acre = soma dos municípios', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate((TC) => ({
    m1: pfdUsoSolo(TC, { escopo: 'mun:M1', anoFim: 2026 }),
    m1_2010: pfdUsoSolo(TC, { escopo: 'mun:M1', anoFim: 2010 }),
    antes: pfdUsoSolo(TC, { escopo: 'mun:M1', anoFim: 2005 }),
    acre: pfdUsoSolo(TC, { escopo: '', anoFim: 2024 }),
    uc: pfdUsoSolo(TC, { escopo: 'A', anoFim: 2024 }),
    ucCom: pfdUsoSolo(Object.assign({}, TC, { ucs: [{ id: 'A', esfera: 'federal' }, { id: 'B', esfera: 'estadual' }],
      terraclassUc: [{ ano: 2024, uc_id: 'A', classe: 11, area_ha: 70 }, { ano: 2024, uc_id: 'B', classe: 11, area_ha: 5 }] }),
      { escopo: 'A', anoFim: 2024 }),
  }), TC);
  expect(r.m1.ano).toBe(2024);
  expect(r.m1.primeiro).toBe(2008);
  expect(r.m1.floresta).toBe(9000);
  expect(r.m1.naturalOutros).toBe(40);                    // água nunca vira uso antrópico
  const u = Object.fromEntries(r.m1.usos.map(x => [x.chave, x.ha]));
  expect(u).toEqual({ pastagem: 600, secundaria: 200, agricultura: 100, urbano: 0, outros: 50 });
  expect(r.m1.antropizado).toBe(950);
  expect(r.m1.usos.find(x => x.chave === 'pastagem').ha0).toBe(500);
  expect(r.m1.usos.reduce((a, x) => a + x.pct, 0)).toBeCloseTo(100, 6);
  expect(r.m1_2010.ano).toBe(2008);                        // série bienal: o mais próximo ANTES do "Até"
  expect(r.antes).toEqual({ ano: null, primeiro: 2008 });  // antes do TerraClass diz isso, nunca zero
  expect(r.acre.antropizado).toBe(950 + 1050);
  expect(r.uc).toBeNull();                                 // UC sem recorte calculado — nunca o número do estado
  expect(r.ucCom.antropizado).toBe(70);                    // com terraclass_uc: só a UC escolhida
});

test('uso do solo e minimapa: SVG com <title>, legenda com valor e variação', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate((TC) => {
    const html = pfdUsoBarraHTML(pfdUsoSolo(TC, { escopo: 'mun:M1', anoFim: 2024 }), { rotulo: 'Uso' });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const q = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] });
    const mapa = pfdMiniMapaSVG({ acre: q(-73, -11), municipios: [{ nome: 'Feijó', g: q(-73, -11) }], alvo: [q(-73, -11)] }, { rotulo: 'Mapa' });
    const dm = new DOMParser().parseFromString(mapa, 'text/html');
    return {
      segmentos: [...doc.querySelectorAll('svg rect')].map(e => e.querySelector('title').textContent),
      legenda: [...doc.querySelectorAll('.pfd-uso-legenda li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
      vazio: pfdUsoBarraHTML(null, { rotulo: 'x' }),
      paths: dm.querySelectorAll('svg path').length,
      titulo: dm.querySelector('svg path title')?.textContent,
      semGeo: pfdMiniMapaSVG(null),
    };
  }, TC);
  expect(r.segmentos).toHaveLength(4);                     // uso com zero ha não vira segmento
  expect(r.segmentos[0]).toMatch(/^Pastagem — 600 ha/);
  expect(r.legenda[0]).toContain('+100 ha desde 2008');
  expect(r.vazio).toContain('Sem dado de uso do solo');
  expect(r.paths).toBe(3);
  expect(r.titulo).toBe('Feijó');
  expect(r.semGeo).toContain('Contorno indisponível');
});

// ── Parecer (texto por regras, migration 346) ─────────────────────
test('Spearman: resposta conhecida, empates e mínimo de 8 anos', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => ({
    perfeito: pfdSpearman([1, 2, 3, 4, 5, 6, 7, 8], [10, 20, 30, 40, 50, 60, 70, 80]),
    inverso: pfdSpearman([1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1]),
    curto: pfdSpearman([1, 2, 3], [1, 2, 3]),
    // x monótono, y = x² → ρ = 1 (Spearman é de posto, não linear)
    monotono: pfdSpearman([1, 2, 3, 4, 5, 6, 7, 8], [1, 4, 9, 16, 25, 36, 49, 64]),
    empate: pfdSpearman([1, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7, 8]),
  }));
  expect(r.perfeito.rho).toBeCloseTo(1, 6);
  expect(r.perfeito.p).toBeLessThan(0.01);
  expect(r.inverso.rho).toBeCloseTo(-1, 6);
  expect(r.curto).toBeNull();
  expect(r.monotono.rho).toBeCloseTo(1, 6);
  expect(r.empate.rho).toBeGreaterThan(0.95);
});

// Série sintética: 10 anos; focos acompanham os dias secos.
const SERIE = (focosUlt, chuvaUlt) => {
  const anos = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
  const dias = [80, 85, 90, 95, 100, 70, 75, 105, 88, 110];
  const focos = [800, 850, 900, 950, 1000, 700, 750, 1050, 880, focosUlt];
  return {
    focosUcMes: anos.map((a, i) => ({ ano: a, mes: 8, uc_id: null, focos: focos[i] })),
    focosResumo: anos.map((a, i) => ({ ano: a, focos: focos[i], origem: 'serie_historica' })),
    prodesAno: anos.map(a => ({ ano: a, poligonos: 1, area_ha: 1000 })),
    clima: anos.map((a, i) => ({ ano: a, cd_ibge: 'AC', chuva_seca_mm: i === 9 ? chuvaUlt : 300 - dias[i], dias_secos: i === 9 ? (chuvaUlt < 150 ? 110 : 60) : dias[i],
      maior_seq_seca: 20, tmax_seca_c: 32, umid_min_seca: 48, dias_na_seca: 122 })),
    enso: [6, 7, 8, 9].map(mes => ({ ano: 2024, mes, oni: 1.6 })),
    ucs: [], municipios: [],
  };
};
async function parecer(page, dados, f) {
  return page.evaluate(({ dados, f }) => {
    const p = pfdParecer(dados, Object.assign({ tipo: 'queimada', escopo: '', fonte: 'firms', anoIni: 2015, anoFim: 2024, hoje: new Date('2025-01-10T12:00:00') }, f || {}));
    return { texto: p.blocos.map(b => b.frases.join(' ')).join(' | '), avisos: p.avisos, tabela: p.tabela.length };
  }, { dados, f });
}

test('parecer: alta com estação mais seca é "coerente"; cita chuva, sequência seca e ENSO', async ({ page }) => {
  await carregar(page);
  const r = await parecer(page, SERIE(1400, 100));
  expect(r.texto).toContain('Em 2024, 1.400 focos: alta de 59% em relação a 2023');
  expect(r.texto).toContain('coerente com uma estação seca mais seca');
  expect(r.texto).toContain('El Niño forte');
  expect(r.texto).toContain('a 1ª mais seca de 10 anos');
  expect(r.texto).toMatch(/anos mais secos tiveram mais focos: correlação forte/);
  expect(r.texto).toContain('não prova de causa');
  expect(r.tabela).toBe(10);
});

test('parecer: alta com estação chuvosa diz que o clima NÃO explica, sem inventar causa', async ({ page }) => {
  await carregar(page);
  const r = await parecer(page, SERIE(1400, 400));
  expect(r.texto).toContain('o clima não a explica');
  expect(r.texto).toContain('hipóteses a verificar');
  expect(r.texto).not.toContain('coerente com uma estação seca mais seca');
});

test('parecer: sem clima carregado, não fala de clima e avisa a carga', async ({ page }) => {
  await carregar(page);
  const d = SERIE(1400, 100); d.clima = []; d.enso = [];
  const r = await parecer(page, d);
  expect(r.texto).not.toMatch(/mm de chuva|El Niño|Spearman ρ = .*seca/);
  expect(r.avisos.join(' ')).toContain('ainda em carga');
  // desmatamento: nunca atribui causa
  const r2 = await parecer(page, d, { tipo: 'desmatamento' });
  expect(r2.texto).toContain('o texto não atribui causa');
});

test('parecer FIRMS: a entrada do VIIRS (2012) nunca vira alta — comparações começam em 2012', async ({ page }) => {
  await carregar(page);
  // 2008–2011 só MODIS (baixo), 2012+ com VIIRS (6× mais), depois estável
  const anos = [2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019];
  const v = [3000, 3200, 3100, 3300, 20000, 19500, 20500, 20000, 19800, 20200, 20100, 19900];
  const d = { ucs: [], municipios: [], clima: [], enso: [], prodesAno: [],
    focosUcMes: anos.map((a, i) => ({ ano: a, mes: 8, uc_id: null, focos: v[i] })),
    focosResumo: anos.map((a, i) => ({ ano: a, focos: v[i], origem: 'serie_historica' })) };
  const r = await parecer(page, d, { anoIni: 2008, anoFim: 2019 });
  expect(r.texto).toContain('Comparações a partir de 2012');
  expect(r.texto).toContain('Tendência desde 2012: sem tendência clara');
  expect(r.texto).toContain('média de 2012 a 2019');
  // BDQueimadas (um satélite) não sofre o corte
  const d2 = Object.assign({}, d, { bdqUcMes: d.focosUcMes, bdqResumo: d.focosResumo });
  const r2 = await parecer(page, d2, { anoIni: 2008, anoFim: 2019, fonte: 'bdq' });
  expect(r2.texto).not.toContain('Comparações a partir de 2012');
  expect(r2.texto).toContain('média de 2008 a 2019');
});

// Só VIIRS (migration 477). O total segue sendo VIIRS + MODIS; a parte do VIIRS vem na mesma linha, em `viirs`.
test('fonte só VIIRS: troca o número em toda conta, não existe antes de 2012 e não mexe no total', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const l = (ano, uc_id, cd_ibge, focos, viirs) => ({ ano, mes: 8, uc_id, cd_ibge, focos, viirs });
    const linhas = [l(2011, 'A', '1', 50, 0), l(2012, 'A', '1', 100, 80), l(2012, null, '2', 300, 240), l(2013, 'A', '1', 200, 150)];
    const d = { ucs: [{ id: 'A', nome: 'UC A', esfera: 'federal' }], municipios: [{ cd_ibge: '1', nome: 'Um' }, { cd_ibge: '2', nome: 'Dois' }],
      focosUcMes: linhas, focosMunMes: linhas, focosResumo: [2011, 2012, 2013].map(ano => ({ ano, origem: 'serie_historica' })) };
    const f = (fonte, mais) => ({ tipo: 'queimada', escopo: '', anoIni: 2011, anoFim: 2013, hoje: new Date('2020-01-10T12:00:00'), fonte, ...mais });
    const tudo = fonte => ({ ano: pfdFocosPorAno(d, f(fonte)).map(p => p.n), mes: pfdFocosPorMes(d, f(fonte))[1].n, mun: pfdFocosPorAno(d, f(fonte, { escopo: 'mun:1' })).map(p => p.n),
      uc: pfdRankingUC(d, f(fonte), 'queimada')[0].valor, rankMun: pfdRankingMun(d, f(fonte), 'queimada').map(x => x.valor), rosca: pfdDentroFora(d, f(fonte), 'queimada').map(x => x.n), esfera: pfdPorEsfera(d, f(fonte), 'queimada')[0].n });
    const antes = JSON.stringify(linhas), viirs = tudo('viirs');
    return { viirs, firms: tudo('firms'), intacto: JSON.stringify(linhas) === antes };
  });
  expect(r.viirs).toEqual({ ano: [null, 320, 150], mes: 470, mun: [null, 80, 150], uc: 230, rankMun: [240, 230], rosca: [230, 240], esfera: 230 });
  expect(r.firms).toEqual({ ano: [50, 400, 200], mes: 650, mun: [50, 100, 200], uc: 350, rankMun: [350, 300], rosca: [350, 300], esfera: 350 });
  expect(r.intacto).toBe(true);
});

test('quando o MODIS acabar: o total para de ser comparado, e a fonte só VIIRS segue inteira', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const ate = (modisFim, fonte) => { const c = pfdAnosComparaveis({ modisFim }, { fonte }); return [c.de, c.ate] };
    // Mesmo fogo todo ano: o VIIRS vê 800; o MODIS via mais 200, até acabar em setembro de 2027
    const anos = Array.from({ length: 19 }, (_, i) => 2012 + i);
    const linhas = anos.map((ano, i) => ({ ano, mes: 8, uc_id: null, viirs: 800 + (i % 3), focos: 800 + (i % 3) + (ano < 2027 ? 200 : ano === 2027 ? 90 : 0) }));
    const d = { ucs: [], municipios: [], clima: [], enso: [], prodesAno: [], focosUcMes: linhas, focosResumo: anos.map(ano => ({ ano, origem: 'serie_historica' })), modisFim: '2027-09-15' };
    const le = (dados, fonte) => pfdParecer(dados, { tipo: 'queimada', escopo: '', fonte, anoIni: 2012, anoFim: 2030, hoje: new Date('2031-01-10T12:00:00') }).blocos.map(b => b.frases.join(' ')).join(' ');
    return { hoje: ate(null, 'firms'), set: ate('2027-09-15', 'firms'), dez: ate('2027-12-01', 'firms'), viirs: ate('2027-09-15', 'viirs'), bdq: ate('2027-09-15', 'bdq')[0],
      total: le(d, 'firms'), soViirs: le(d, 'viirs'), semRegistro: le({ ...d, modisFim: null }, 'firms') };
  });
  expect([r.hoje, r.set, r.dez, r.viirs, r.bdq]).toEqual([[2012, Infinity], [2012, 2026], [2012, 2027], [2012, Infinity], 0]);
  expect(r.semRegistro).toContain('17% abaixo da média');       // o defeito: queda que é do satélite, não do fogo
  expect(r.total).toContain('Comparações até 2026');
  expect(r.total).toContain('Em 2026, ');
  expect(r.total).not.toContain('abaixo da média');
  expect(r.soViirs).toContain('Em 2030, ');
  expect(r.soViirs).not.toContain('Comparações');
  expect(r.soViirs).not.toContain('abaixo da média');
});

// ── Página real (cliente Supabase simulado) ───────────────────────
// Mesmo contorno de tests/agua-conferencia-filtros.test.js: sem bloquear
// o CDN, o supabase-js real sobrescreve o stub e a página cai no login.
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const USUARIO_STUB = { id: 'u-pfd', nome_completo: 'Gestora de Teste', email: 'g@x.invalid', perfil: 'gestor', ativo: true };
const TABELAS = {
  unidades_conservacao: [
    { id: 'A', nome: 'RESEX Chico Mendes', sigla: 'RCM', categoria: 'RESEX', grupo: 'uso_sustentavel', esfera: 'federal' },
    { id: 'B', nome: 'Parque Estadual Chandless', sigla: 'PEC', categoria: 'PI', grupo: 'protecao_integral', esfera: 'estadual' },
  ],
  focos_uc_mes: [
    { ano: 2023, mes: 8, uc_id: 'A', focos: 300, viirs: 240, origem: 'serie_historica' },
    { ano: 2023, mes: 9, uc_id: null, focos: 3000, viirs: 2400, origem: 'serie_historica' },
    { ano: 2024, mes: 8, uc_id: 'A', focos: 100, viirs: 80, origem: 'serie_historica' },
    { ano: 2024, mes: 9, uc_id: 'B', focos: 10, viirs: 8, origem: 'serie_historica' },
    { ano: 2024, mes: 9, uc_id: null, focos: 900, viirs: 700, origem: 'serie_historica' },
  ],
  focos_resumo_ano: [
    { ano: 2023, focos: 3300, origem: 'serie_historica', periodo_ini: '2023-07-01', periodo_fim: '2023-11-04' },
    { ano: 2024, focos: 1010, origem: 'serie_historica', periodo_ini: '2024-07-01', periodo_fim: '2024-11-04' },
  ],
  prodes_resumo_ano: [{ ano: 2023, poligonos: 5877, area_ha: 46295 }, { ano: 2024, poligonos: 5699, area_ha: 41135 }],
  prodes_taxa_ano: [
    { uf: 'AC', ano: 2023, km2: 601, tipo: 'consolidada', km2_estimado: null, divulgado_em: '2026-10-16' },
    { uf: 'AC', ano: 2024, km2: 449, tipo: 'consolidada', km2_estimado: 448, divulgado_em: '2026-10-16' },
    { uf: 'AC', ano: 2025, km2: 324, tipo: 'consolidada', km2_estimado: null, divulgado_em: '2026-10-16' },
    { uf: 'AC', ano: 2026, km2: 252, tipo: 'estimada', km2_estimado: null, divulgado_em: '2026-10-16' },
  ],
  focos_bdq_uc_mes: [
    { ano: 2023, mes: 3, uc_id: null, focos: 12 },
    { ano: 2023, mes: 9, uc_id: 'A', focos: 250 },
    { ano: 2024, mes: 9, uc_id: 'B', focos: 8 },
    { ano: 2024, mes: 9, uc_id: null, focos: 8400 },
  ],
  focos_bdq_resumo_ano: [{ ano: 2023, focos: 262, arquivo: 'x' }, { ano: 2024, focos: 8408, arquivo: 'y' }],
  prodes_cobertura: [
    { classe: 'area_total', ano: 0, uc_id: null, area_ha: 16416639 },
    { classe: 'd2007', ano: 2007, uc_id: null, area_ha: 1941849 },
    { classe: 'residuo', ano: 2023, uc_id: null, area_ha: 5000 },
    { classe: 'nao_floresta', ano: 2007, uc_id: null, area_ha: 7005 },
    { classe: 'hidrografia', ano: 2007, uc_id: null, area_ha: 11334 },
    { classe: 'area_total', ano: 0, uc_id: 'A', area_ha: 926748 },
    { classe: 'd2007', ano: 2007, uc_id: 'A', area_ha: 39590 },
    { classe: 'area_total', ano: 0, uc_id: 'B', area_ha: 693464 },
    { classe: 'd2007', ano: 2007, uc_id: 'B', area_ha: 283 },
    { classe: 'area_total', ano: 0, uc_id: null, cd_ibge: '1200302', area_ha: 2797000 },
    { classe: 'd2007', ano: 2007, uc_id: null, cd_ibge: '1200302', area_ha: 100000 },
  ],
  municipios_acre: [{ cd_ibge: '1200302', nome: 'Feijó' }, { cd_ibge: '1200401', nome: 'Rio Branco' }],
  focos_mun_mes: [
    { ano: 2023, mes: 8, cd_ibge: '1200401', focos: 1000, viirs: 800, origem: 'serie_historica' },
    { ano: 2023, mes: 9, cd_ibge: '1200302', focos: 2300, viirs: 1840, origem: 'serie_historica' },
    { ano: 2024, mes: 8, cd_ibge: '1200401', focos: 300, viirs: 240, origem: 'serie_historica' },
    { ano: 2024, mes: 9, cd_ibge: '1200302', focos: 710, viirs: 548, origem: 'serie_historica' },
  ],
  focos_bdq_mun_mes: [
    { ano: 2023, mes: 9, cd_ibge: '1200401', focos: 262 },
    { ano: 2024, mes: 9, cd_ibge: '1200302', focos: 8408 },
  ],
  clima_mun_ano: [
    { ano: 2023, cd_ibge: 'AC', chuva_seca_mm: 200, dias_secos: 90, maior_seq_seca: 20, tmax_seca_c: 32, umid_min_seca: 48, dias_na_seca: 122 },
    { ano: 2024, cd_ibge: 'AC', chuva_seca_mm: 100, dias_secos: 110, maior_seq_seca: 34, tmax_seca_c: 33.3, umid_min_seca: 41, dias_na_seca: 122 },
  ],
  clima_enso: [6, 7, 8, 9].map(mes => ({ ano: 2024, mes, oni: 0.2 })),
  prodes_mun_ano: [
    { ano: 2023, cd_ibge: '1200401', poligonos: 3000, area_ha: 20000 },
    { ano: 2023, cd_ibge: '1200302', poligonos: 2877, area_ha: 26295 },
    { ano: 2024, cd_ibge: '1200401', poligonos: 2000, area_ha: 11135 },
    { ano: 2024, cd_ibge: '1200302', poligonos: 3699, area_ha: 30000 },
  ],
  prodes_uc_ano: [
    { ano: 2023, uc_id: 'A', poligonos: 600, area_ha: 3800 },
    { ano: 2024, uc_id: 'A', poligonos: 721, area_ha: 4305 },
    { ano: 2024, uc_id: 'B', poligonos: 3, area_ha: 12 },
  ],
  terraclass_classes: [
    { codigo: 1, nome: 'Vegetação natural florestal primária', grupo: 'floresta' },
    { codigo: 2, nome: 'Vegetação natural florestal secundária', grupo: 'secundaria' },
    { codigo: 11, nome: 'Pastagem herbácea', grupo: 'pastagem' },
    { codigo: 17, nome: 'Urbanizada', grupo: 'urbano' },
  ],
  terraclass_uc: [
    { ano: 2024, uc_id: 'A', classe: 11, area_ha: 31000 },
    { ano: 2024, uc_id: 'A', classe: 2, area_ha: 4000 },
  ],
  terraclass_mun: [
    { ano: 2022, cd_ibge: '1200302', classe: 11, area_ha: 80000 },
    { ano: 2024, cd_ibge: '1200302', classe: 1, area_ha: 2600000 },
    { ano: 2024, cd_ibge: '1200302', classe: 11, area_ha: 90000 },
    { ano: 2024, cd_ibge: '1200302', classe: 2, area_ha: 10000 },
    { ano: 2024, cd_ibge: '1200401', classe: 11, area_ha: 300000 },
    { ano: 2024, cd_ibge: '1200401', classe: 17, area_ha: 5000 },
  ],
};
// Contorno simplificado que painel_recorte_geo devolve (migration 347).
const QUAD = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] });
const GEO = {
  acre: { type: 'MultiPolygon', coordinates: [QUAD(-73, -11).coordinates, QUAD(-72, -11).coordinates] },
  municipios: [{ cd: '1200302', nome: 'Feijó', g: QUAD(-73, -11) }, { cd: '1200401', nome: 'Rio Branco', g: QUAD(-72, -11) }],
};

async function abrirPainel(page, hash = '') {
  await page.route('**/cdn.jsdelivr.net/**', route => route.abort());
  await page.addInitScript(([usuario, tabelas, geo]) => {
    window._pfdRpcs = [];
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://fake.test', supabaseKey: 'fake-key' });
    const consulta = (tabela) => {
      let de = 0, ate = 999;
      const q = {
        select: () => q, in: () => q, is: () => q, order: () => q, limit: () => q, eq: () => q, gte: () => q,
        range: (a, b) => { de = a; ate = b; return q },
        single: async () => ({ data: usuario, error: null }),
        maybeSingle: async () => ({ data: usuario, error: null }),
        then: (r) => Promise.resolve({ data: (tabelas[tabela] || []).slice(de, ate + 1), error: null }).then(r),
      };
      return q;
    };
    window.supabase = {
      createClient: () => ({
        auth: {
          getSession: async () => ({ data: { session: { user: { id: usuario.id } } } }),
          getUser: async () => ({ data: { user: { id: usuario.id } } }),
          signOut: async () => ({}),
        },
        rpc: async (nome, args) => {
          if (nome === 'nivel_efetivo') return { data: 'editar', error: null };
          if (nome === 'painel_recorte_geo') {
            window._pfdRpcs.push(args.p_escopo);
            const cd = (args.p_escopo || '').startsWith('mun:') ? args.p_escopo.slice(4) : null;
            return { data: { ...geo, alvo: cd ? geo.municipios.filter(m => m.cd === cd).map(m => m.g) : [] }, error: null };
          }
          if (nome === 'focos_modis_fim') return { data: window.__modisFim || null, error: null };
          return { data: null, error: null };
        },
        from: (tabela) => consulta(tabela),
        storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: null }) }) },
      }),
    };
  }, [USUARIO_STUB, TABELAS, GEO]);
  await page.addInitScript(() => { if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', 'claro') }); // tela da mesa: sem a pergunta de tema da 1ª visita
  await page.goto(`${BASE}/pages/painel-fogo-desmatamento.html${hash}`);
  await page.locator('.pfd-kpis').waitFor({ state: 'visible', timeout: 20_000 });
}

test('anos sem dado viram faixas legíveis, e o eixo de barras não atropela os anos', async ({ page }) => {
  await carregar(page);
  const r = await page.evaluate(() => {
    const anos = []; for (let a = 2008; a <= 2026; a++) anos.push(a);
    const svg = pfdBarrasHTML(anos.map(a => ({ rotulo: String(a), valor: a - 2000 })),
      { cor: '#166534', unidade: 'ha', rotulo: 't' });
    const rotulos = [...new DOMParser().parseFromString(svg, 'text/html').querySelectorAll('svg > text')]
      .map(t => t.textContent).filter(t => /^\d{4}$/.test(t));
    return {
      faixas: pfdFaixasAnos([2025, 2008, 2009, 2010, 2011, 2026, 2013]),
      um: pfdFaixasAnos([2026]), vazio: pfdFaixasAnos([]), rotulos,
    };
  });
  expect(r.faixas).toBe('2008–2011, 2013 e 2025, 2026');
  expect(r.um).toBe('2026');
  expect(r.vazio).toBe('');
  expect(r.rotulos.length).toBeLessThanOrEqual(10);
  expect(r.rotulos).toContain('2026'); // o ano mais recente sempre rotulado
});

test('página: no celular (390px) nada rola de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await abrirPainel(page);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
});

test('página: abre com linha, barras, tendência, rosca, ranking e área nas duas seções', async ({ page }) => {
  await abrirPainel(page);
  await page.selectOption('#pfd-ini', '2023');
  const titulos = await page.locator('.pfd-card h3').allInnerTexts();
  expect(titulos).toEqual([
    'Território — Acre todo',
    `Leitura do período — Acre todo, 2023 a ${new Date().getFullYear()}`,
    'Focos de calor por ano', 'Focos por mês da temporada', 'Tendência dos focos de calor', 'Focos dentro × fora de UCs', 'UCs com mais focos',
    'Focos por município',
    'Taxa oficial de desmatamento do INPE — Acre',
    'Área desmatada × floresta que resta — Acre todo', 'Como chegou até aqui — Acre todo',
    'Área desmatada por ano', 'Desmatamento acumulado', 'Tendência do desmatamento', 'Área dentro × fora de UCs', 'UCs com mais área desmatada',
    'Área desmatada por município',
  ]);
  // linha, barras, rosca e área desenhados de verdade (SVG com <title>)
  expect(await page.locator('.pfd-card svg title').count()).toBeGreaterThan(10);
  await expect(page.locator('.pfd-kpi').first()).toContainText('4.310');   // 3.300 + 1.010 focos
  await expect(page.locator('.pfd-kpis')).toContainText('87.430');          // 46.295 + 41.135 ha oficiais
});

test('página: card da taxa oficial no Acre todo, avisa o ano sem polígonos e some no recorte', async ({ page }) => {
  await abrirPainel(page);
  const card = page.locator('.pfd-taxa');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('252 km²');
  await expect(card).toContainText('Estimativa');
  await expect(page.locator('.pfd-aviso')).toContainText('o INPE divulgou a taxa');
  const tend = page.locator('.pfd-card', { has: page.locator('h3', { hasText: 'Tendência do desmatamento' }) });
  await expect(tend).toContainText('não entra nesta tendência');
  // o KPI de área continua sendo a soma dos POLÍGONOS (2023 + 2024), sem a taxa
  await expect(page.locator('.pfd-kpis')).toContainText('87.430');
  const pg2 = await page.context().newPage();
  await abrirPainel(pg2, '#onde=mun&mun=1200302');
  await expect(pg2.locator('.pfd-secao-titulo').first()).toContainText('Feijó');
  await expect(pg2.locator('.pfd-taxa')).toHaveCount(0);   // INPE não publica taxa por município
});

test('página: "Só queimadas" esconde o desmatamento e vice-versa', async ({ page }) => {
  await abrirPainel(page);
  await page.getByRole('button', { name: 'Só queimadas' }).click();
  await expect(page.getByRole('button', { name: 'Só queimadas' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pfd-secao-titulo')).toHaveCount(1);
  await expect(page.locator('.pfd-secao-titulo')).toContainText('Queimadas');
  await page.getByRole('button', { name: 'Só desmatamento' }).click();
  await expect(page.locator('.pfd-secao-titulo')).toHaveCount(1);
  await expect(page.locator('.pfd-secao-titulo')).toContainText('Desmatamento');
});

test('página: escolher uma UC recorta os números e muda a rosca para "nesta UC"', async ({ page }) => {
  await abrirPainel(page);
  await page.selectOption('#pfd-ini', '2023');
  await page.getByRole('button', { name: 'Unidades de Conservação', exact: true }).click();
  await page.selectOption('#pfd-uc', 'A');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('RESEX Chico Mendes');
  await expect(page.locator('.pfd-kpi').first()).toContainText('400');       // 300 + 100 focos na UC
  await expect(page.locator('.pfd-card h3', { hasText: 'nesta UC' }).first()).toBeVisible();
  await expect(page.locator('.pfd-legenda:not(.pfd-uso-legenda)').first()).toContainText('Restante do Acre');
});

test('página: período invertido é corrigido, nunca vira tela vazia', async ({ page }) => {
  await abrirPainel(page);
  // padrão 2008..ano corrente: "Até" antes do "De" puxa o "De" junto
  await page.selectOption('#pfd-fim', '2005');
  await expect(page.locator('#pfd-ini')).toHaveValue('2005');
  // e "De" depois do "Até" empurra o "Até"
  await page.selectOption('#pfd-ini', '2024');
  await expect(page.locator('#pfd-fim')).toHaveValue('2024');
});

test('página: filtro por esfera e "Todas as UCs" com a rosca por esfera', async ({ page }) => {
  await abrirPainel(page);
  await page.getByRole('button', { name: 'Unidades de Conservação', exact: true }).click();
  // "Todas as UCs" é o primeiro passo do nível UC
  await expect(page.locator('.pfd-card h3', { hasText: 'Focos em UCs por esfera' })).toBeVisible();
  const opcoes = await page.locator('#pfd-esfera option').allInnerTexts();
  expect(opcoes).toEqual(['Todas as esferas', 'UCs federais (1)', 'UCs estaduais (1)']);   // esfera sem UC não vira opção
  await page.selectOption('#pfd-esfera', 'federal');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('UCs federais');
  await expect(page.locator('#pfd-conteudo')).toContainText('Restante do Acre');
  // a lista de UCs passa a ter só as da esfera
  expect(await page.locator('#pfd-uc option').allInnerTexts()).toEqual(['Todas desta esfera', 'RESEX Chico Mendes']);
  await page.selectOption('#pfd-esfera', '');
  await expect(page.locator('.pfd-card h3', { hasText: 'Focos em UCs por esfera' })).toBeVisible();
  await expect(page.locator('.pfd-card h3', { hasText: 'Área desmatada em UCs por esfera' })).toBeVisible();
});

test('página: fonte BDQueimadas troca a série de focos, e some em "Só desmatamento"', async ({ page }) => {
  await abrirPainel(page);
  await page.selectOption('#pfd-ini', '2023');
  await page.selectOption('#pfd-fonte', 'bdq');
  await expect(page.locator('.pfd-kpi').first()).toContainText('8.670');     // 262 + 8.408, nunca somado ao FIRMS
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('BDQueimadas/INPE');
  await expect(page.locator('.pfd-card h3', { hasText: 'Focos por mês' })).toHaveText('Focos por mês');
  await expect(page.locator('.pfd-aviso')).toContainText('o INPE só publica o ano');
  await page.click('.pfd-seg button:has-text("Só desmatamento")');
  await expect(page.locator('#pfd-campo-fonte')).toBeHidden();
});

test('página: fonte só VIIRS troca os números, diz de quando é e vai no endereço', async ({ page }) => {
  await abrirPainel(page);
  await expect(page.locator('.pfd-kpi').first()).toContainText('4.310');      // o total publicado, igual a antes
  await page.selectOption('#pfd-fonte', 'viirs');
  await expect(page.locator('.pfd-kpi').first()).toContainText('3.428');
  await expect(page.locator('.pfd-kpi').first()).toContainText('FIRMS/NASA, só VIIRS');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('só VIIRS');
  await expect(page.locator('.pfd-aviso')).toContainText('O VIIRS começou em 2012');
  await expect(page.locator('.pfd-aviso')).not.toContainText('Aqua');         // o fim dele ainda não foi registrado
  expect(await page.evaluate(() => location.hash)).toContain('fonte=viirs');
  await page.selectOption('#pfd-ini', '2023');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('2023 a');
  await expect(page.locator('body')).not.toContainText('O VIIRS começou em 2012');
  await page.reload();
  await expect(page.locator('#pfd-fonte')).toHaveValue('viirs');
});

test('página: com o fim do Aqua registrado, o total avisa e a tendência para antes', async ({ page }) => {
  await page.addInitScript(() => { window.__modisFim = '2024-09-15' });
  await abrirPainel(page, '#de=2023&ate=2024');
  await expect(page.locator('.pfd-aviso')).toContainText('O satélite Aqua acabou em 15/09/2024');
  await expect(page.locator('.pfd-aviso')).toContainText('de 2024 em diante o total cai sem ter havido menos fogo');
  await expect(page.locator('.pfd-card h3', { hasText: 'Tendência dos focos de calor (2023 a 2023)' })).toBeVisible();
  await page.selectOption('#pfd-fonte', 'viirs');
  await expect(page.locator('body')).not.toContainText('O satélite Aqua acabou');
});

test('página: saldo desmatado × floresta que resta segue o local e o "Até"', async ({ page }) => {
  await abrirPainel(page);
  const resumo = page.locator('.pfd-cob-resumo');
  // Acre até 2024: 1.941.849 + 46.295 + 41.135 + 5.000 = 2.034.279 ha
  await expect(resumo).toContainText('2.034.279 ha');
  await expect(resumo).toContainText('Até 2024');
  await expect(page.locator('.pfd-card h3', { hasText: 'Área desmatada × floresta que resta' }).locator('xpath=..').locator('svg text').first()).toContainText('%');
  await page.getByRole('button', { name: 'Unidades de Conservação', exact: true }).click();
  await page.selectOption('#pfd-uc', 'A');
  await expect(resumo).toContainText('926.748 ha no total');   // a área da UC vira o total
  await expect(page.locator('.pfd-card h3', { hasText: 'Como chegou até aqui — RESEX Chico Mendes' })).toBeVisible();
  await page.selectOption('#pfd-fim', '2023');
  await expect(resumo).toContainText('Até 2023');
});

test('página: filtro em etapas — cada nível revela só o próximo campo', async ({ page }) => {
  await abrirPainel(page);
  await expect(page.locator('#pfd-mun')).toHaveCount(0);
  await expect(page.locator('#pfd-uc')).toHaveCount(0);
  await expect(page.locator('#pfd-trilha')).toHaveText('Acre');
  await page.getByRole('button', { name: 'Municípios' }).click();
  await expect(page.locator('#pfd-mun')).toBeVisible();
  await expect(page.locator('#pfd-uc')).toHaveCount(0);
  await page.getByRole('button', { name: 'Unidades de Conservação', exact: true }).click();
  await expect(page.locator('#pfd-mun')).toHaveCount(0);
  await expect(page.locator('#pfd-esfera')).toBeVisible();
  await expect(page.locator('#pfd-uc')).toBeVisible();
  await page.selectOption('#pfd-esfera', 'estadual');
  await page.selectOption('#pfd-uc', 'B');
  await expect(page.locator('#pfd-trilha')).toHaveText(/Acre\s*›\s*Unidades de Conservação\s*›\s*UCs estaduais\s*›\s*Parque Estadual Chandless/);
  // a trilha volta um nível: esfera sem a UC
  await page.locator('#pfd-trilha button', { hasText: 'UCs estaduais' }).click();
  await expect(page.locator('#pfd-uc')).toHaveValue('');
  await expect(page.locator('#pfd-esfera')).toHaveValue('estadual');
  await page.locator('#pfd-trilha button', { hasText: 'Acre' }).click();
  await expect(page.locator('#pfd-esfera')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Acre todo' })).toHaveAttribute('aria-pressed', 'true');
});

test('página: município recorta tudo, destaca no ranking e esconde o ranking de UCs', async ({ page }) => {
  await abrirPainel(page);
  await page.getByRole('button', { name: 'Municípios' }).click();
  // sem município escolhido: Acre inteiro, ranking comparando os municípios
  await expect(page.locator('.pfd-card h3', { hasText: 'Focos por município' })).toBeVisible();
  await page.selectOption('#pfd-mun', '1200302');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('Feijó');
  await expect(page.locator('.pfd-kpi').first()).toContainText('3.010');           // 2.300 + 710
  await expect(page.locator('.pfd-kpis')).toContainText('56.295');                 // 26.295 + 30.000 ha
  await expect(page.locator('.pfd-card h3', { hasText: 'neste município' }).first()).toBeVisible();
  await expect(page.locator('.pfd-card h3', { hasText: 'UCs com mais' })).toHaveCount(0);
  await expect(page.locator('.pfd-cob-resumo')).toContainText('2.797.000 ha no total');
  // destaque: o escolhido em negrito no ranking
  const negrito = await page.locator('.pfd-card', { hasText: 'Focos por município' })
    .locator('svg text[font-weight="700"]').allTextContents();
  expect(negrito).toEqual(['Feijó']);
  await expect(page.locator('#pfd-trilha')).toHaveText(/Acre\s*›\s*Municípios\s*›\s*Feijó/);
  await page.locator('#pfd-trilha button', { hasText: 'Municípios' }).click();
  await expect(page.locator('#pfd-mun')).toHaveValue('');
  await expect(page.locator('.pfd-secao-titulo').first()).toContainText('Acre todo');
});

test('página: o recorte vai para o endereço e volta ao abrir o link', async ({ page }) => {
  await abrirPainel(page);
  await page.getByRole('button', { name: 'Municípios' }).click();
  await page.selectOption('#pfd-mun', '1200302');
  await page.selectOption('#pfd-ini', '2023');
  const hash = await page.evaluate(() => location.hash);
  expect(hash).toContain('onde=mun');
  expect(hash).toContain('mun=1200302');
  const pg2 = await page.context().newPage();
  await abrirPainel(pg2, hash);
  await expect(pg2.locator('#pfd-mun')).toHaveValue('1200302');
  await expect(pg2.locator('#pfd-ini')).toHaveValue('2023');
  await expect(pg2.locator('.pfd-secao-titulo').first()).toContainText('Feijó');
  // link com valor que não existe cai no padrão, nunca em tela vazia
  const pg3 = await page.context().newPage();
  await abrirPainel(pg3, '#onde=mun&mun=9999999&de=1800');
  await expect(pg3.locator('#pfd-mun')).toHaveValue('');
  await expect(pg3.locator('#pfd-ini')).toHaveValue('2008');
});

test('página: leitura do período aparece com texto e tabela de fatores', async ({ page }) => {
  await abrirPainel(page);
  await page.selectOption('#pfd-ini', '2023');
  const card = page.locator('.pfd-parecer');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Em 2024, 1.010 focos');
  await expect(card).toContainText('estação seca de 2024');
  await card.locator('summary').click();
  await expect(card.locator('.pfd-tabela tbody tr')).toHaveCount(4);   // 2023..2026
  await expect(card.locator('.table-wrap')).toHaveCount(1);
});

test('página: território mostra área total, desmatado, minimapa e o que a área virou', async ({ page }) => {
  await abrirPainel(page);
  const card = page.locator('.pfd-territorio');
  await expect(card.locator('h3')).toHaveText('Território — Acre todo');
  await expect(card.locator('.pfd-terr-resumo')).toContainText('16.416.639 ha');
  await expect(card.locator('.pfd-terr-resumo')).toContainText('2.034.279 ha');
  await expect(card.locator('#pfd-minimapa svg path')).toHaveCount(4);         // Acre + 2 municípios + destaque
  await expect(card).toContainText('TerraClass 2024');
  // município: área dele, minimapa com ele em destaque, uso só dele
  await page.getByRole('button', { name: 'Municípios' }).click();
  await page.selectOption('#pfd-mun', '1200302');
  await expect(card.locator('h3')).toHaveText('Território — Feijó');
  await expect(card.locator('.pfd-terr-resumo')).toContainText('2.797.000 ha');
  await expect(card.locator('#pfd-minimapa')).toHaveAttribute('data-escopo', 'mun:1200302');
  await expect(card.locator('#pfd-minimapa svg path[fill-opacity]')).toHaveCount(1);
  await expect(card.locator('.pfd-uso-legenda')).toContainText('Pastagem');
  await expect(card.locator('.pfd-uso-legenda')).toContainText('+10.000 ha desde 2022');
  // UC: área e desmatado sim; uso do solo declara que ainda não tem
  await page.getByRole('button', { name: 'Unidades de Conservação', exact: true }).click();
  await page.selectOption('#pfd-uc', 'A');
  await expect(card.locator('.pfd-terr-resumo')).toContainText('926.748 ha');
  await expect(card.locator('.pfd-uso-legenda')).toContainText('31.000 ha');     // recorte da própria UC (terraclass_uc)
  await expect(card).toContainText('pelo limite da UC');
  // UC sem recorte calculado ainda: diz isso, nunca mostra o número do estado
  await page.selectOption('#pfd-uc', 'B');
  await expect(card).toContainText('ainda não foi calculado');
  await expect(card.locator('.pfd-uso-legenda')).toHaveCount(0);
  await page.selectOption('#pfd-uc', 'A');
  // o contorno é pedido uma vez por recorte, não a cada redesenho
  await page.selectOption('#pfd-fim', '2023');
  const pedidos = await page.evaluate(() => window._pfdRpcs);
  expect(pedidos.filter(e => e === 'A')).toHaveLength(1);   // A pedido uma vez, mesmo voltando a ele
});
