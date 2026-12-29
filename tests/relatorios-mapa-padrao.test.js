// ── Relatórios do Mapa das UCs e do CAR na UC · padrão único ─────────
// Executar: npx playwright test tests/relatorios-mapa-padrao.test.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// O que este teste trava:
//  - moldura cartográfica única (js/mapa-moldura.js): barra de escala com
//    comprimento redondo e o meio na MESMA unidade do total; referência
//    SIRGAS 2000 + grade UTM; legenda com borda escura em linha branca;
//  - cabeçalho do relatório em HTML na mesma ordem do timbre em PDF
//    (Secretaria / Diretoria / Departamento · módulo), departamento do
//    módulo (nunca o campo genérico) e NUNCA emoji no lugar da logo;
//  - fundo dos mapas: satélite troca as cores que somem na floresta
//    (contorno do CAR vira amarelo), "sem fundo" volta ao verde-escuro;
//  - mapas dos laudos (etapa 6): quadro da folha cartográfica, legenda e fontes geradas do desenho;
//  - impressão do Mapa das UCs leva o MAPA DE VERDADE (o próprio #mapa
//    entra na folha) com barra de escala, e devolve o mapa ao fechar —
//    antes imprimia um aviso no lugar do mapa;
//  - "Nova aba" saiu (abria os mapas em branco).

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || 'http://localhost:5500';
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function abrir(page, opts = {}) {
  await page.route('**/*arcgisonline.com/**', r => r.fulfill({ body: PNG1, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.route('**/logo-*.png', r => r.fulfill({ body: PNG1, contentType: 'image/png' }));
  if (opts.semLogo) await page.addInitScript(() => { window._semLogo = true });
  await page.goto(`${BASE}/tests/fixtures/relatorio-mapa-harness.html`);
  await page.waitForFunction(() => typeof moldEscalaG === 'function' && typeof relAbrirPreview === 'function' && window.CART);
}

test('moldura: barra de escala redonda, meio na mesma unidade, referência e legenda', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => ({
    km: moldEscalaMedida(10, 80),          // 800 m pedidos → 1 km
    m: moldEscalaMedida(2.4, 80),          // 192 m → 200 m
    svg: moldEscalaSVG(10),
    ref: moldReferencia(19),
    refSem: moldReferencia(),
    legenda: moldLegendaHTML([{ rotulo: 'Limite da UC', cor: '#FFFFFF', tipo: 'linha', halo: '#374151' }]),
    zona: moldUtmZona(-68.5),
  }));
  expect(r.km).toEqual({ metros: 1000, px: 100, rotulo: '1 km' });
  expect(r.m.rotulo).toBe('200 m');
  expect(r.svg).toContain('>0,5<');                    // meio de 1 km sai "0,5", nunca "500"
  expect(r.svg).toContain('>1<');
  expect(r.svg).toContain('>km<');
  expect(r.ref).toBe('Datum SIRGAS 2000 · grade UTM 19S (EPSG:31979, km) · exibição Web Mercator');
  expect(r.refSem).toContain('EPSG:3857');
  expect(r.legenda).toContain('stroke="#374151"');      // linha branca ganha borda escura na legenda clara
  expect(r.zona).toBe(19);
});

test('cabeçalho: ordem do timbre em PDF, departamento do módulo, sem emoji', async ({ page }) => {
  await abrir(page, { semLogo: true });
  const html = await page.evaluate(async () => {
    const cab = await getCabecalhoRelatorio(REL_CAB_MODULO); cab.linhaModulo = 'Cadastro Ambiental Rural'
    return _htmlCabecalho(cab, 'SIGUC-2026-0042', '17/10/2026')
  });
  expect(await page.evaluate(() => window._cabModulo)).toBe('monitoramento');
  const linhas = await page.evaluate(h => {
    const d = document.createElement('div'); d.innerHTML = h
    return [...d.querySelectorAll('.rel-inst > div')].map(e => e.textContent.trim())
  }, html);
  expect(linhas).toEqual([
    'Secretaria de Estado do Meio Ambiente do Acre — SEMA-AC',
    'Diretoria de Meio Ambiente',
    'Departamento de Unidades de Conservação · Cadastro Ambiental Rural',
  ]);
  expect(html).not.toMatch(/🌿|🏛|🗺/u);
  expect(html).toContain('Prot. nº SIGUC-2026-0042');
});

test('fundo dos mapas: satélite troca as cores que somem na floresta', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => {
    const g = { type: 'Polygon', coordinates: [[[-69.6, -9.6], [-69.4, -9.6], [-69.4, -9.4], [-69.6, -9.6]]] }
    const sat = { car: _relGrupoCAR(g), uc: _relGrupoUC(g) }
    _relSetFundo('sem')
    const sem = { car: _relGrupoCAR(g), uc: _relGrupoUC(g) }
    _relSetFundo('satelite')
    return { satCar: sat.car.legenda[0].cor, semCar: sem.car.legenda[0].cor, satUC: sat.uc.legenda[0], semUC: sem.uc.legenda[0],
      satDesenhosUC: sat.uc.desenhos.length, semDesenhosUC: sem.uc.desenhos.length }
  });
  expect(r.satCar).toBe('#FACC15');
  expect(r.semCar).toBe('#1F4E2C');
  expect(r.satUC).toMatchObject({ cor: '#FFFFFF', halo: '#374151' });      // linha branca ganha borda escura na legenda
  expect(r.semUC.halo).toBeNull();
  expect(r.satDesenhosUC).toBe(2);                                         // traço escuro por baixo do branco
  expect(r.semDesenhosUC).toBe(1);
  expect(await page.evaluate(() => typeof _abrirNovaAba)).toBe('undefined');
});

test('imprimir o Mapa das UCs leva o mapa de verdade e devolve ao fechar', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    window._m = L.map('mapa').setView([-9.5, -69.5], 9)
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}').addTo(window._m)
    CART.init(window._m)
  });
  await page.evaluate(() => CART.imprimir('Mapa das Unidades de Conservação — Acre'));
  const folha = page.locator('#rel-preview-overlay .rel-a4.rel-a4-paisagem');
  await expect(folha).toHaveCount(1);
  await expect(folha.locator('#cart-print-slot > #mapa')).toHaveCount(1);              // o mapa está NA folha
  await expect(folha.locator('#cart-print-slot .leaflet-tile').first()).toBeAttached();
  await expect(folha).not.toContainText('Captura do mapa');                             // o aviso antigo
  await expect(folha.locator('.rel-inst .sec')).toHaveText('Secretaria de Estado do Meio Ambiente do Acre — SEMA-AC');
  await expect(folha.locator('#cart-print-escala svg')).toHaveCount(1);
  await expect(folha.locator('svg[aria-label="Norte"]')).toHaveCount(1);
  await expect(folha).toContainText('Datum SIRGAS 2000');
  await page.click('#rel-preview-overlay [data-rel-fechar]');
  await expect(page.locator('#rel-preview-overlay')).toHaveCount(0);
  await expect(page.locator('#wrap > #mapa')).toHaveCount(1);                          // voltou ao lugar
});

// Mapas dos laudos (etapa 6): quadro SVG da folha cartográfica (js/mapa-folha.js, folQuadro) com moldura,
// grade UTM, norte, escala gráfica e numérica dentro do quadro; legenda e fontes geradas do desenho.
async function quadros(page, html) {
  await page.evaluate(h => { document.body.insertAdjacentHTML('beforeend', `<div class="rel-a4" id="folha-teste">${h}</div>`) }, html);
}
const lerQuadro = (page, id) => page.evaluate(id => {
  const el = document.getElementById(id), svg = el.querySelector('svg')
  const txt = svg ? [...svg.querySelectorAll('text')] : []
  return { svg: !!svg, textos: txt.map(t => t.textContent).join(' '), menor: Math.min(...txt.map(t => +t.getAttribute('font-size'))),
    norte: !!svg?.querySelector('[aria-label="Norte"]'), fundo: !!svg?.querySelector('image[href^="data:image/jpeg"]'),
    leg: document.getElementById(id + '__leg').textContent, ref: document.getElementById(id + '__ref').textContent,
    cores: [...(svg?.querySelectorAll('path, circle') || [])].map(p => p.getAttribute('fill')) }
}, id);

test('laudo do imóvel: localização mostra o Acre e o imóvel; detalhe com legenda só das classes desenhadas e a UC', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    window._ucGeojson = { features: [{ type: 'Feature', properties: { nome: 'Antimary' }, geometry: { type: 'Polygon', coordinates: [[[-68.9, -9.7], [-68.2, -9.7], [-68.2, -9.2], [-68.9, -9.2], [-68.9, -9.7]]] } }] }
  });
  const d = { cod_imovel: 'AC-1200013-ABC', nom_imovel: 'Sítio Teste', centroide: [-68.45, -9.45], bbox: [-68.5, -9.5, -68.4, -9.4], emUC: true, ucNome: 'Antimary',
    geometry: { type: 'Polygon', coordinates: [[[-68.5, -9.5], [-68.4, -9.5], [-68.4, -9.4], [-68.5, -9.4], [-68.5, -9.5]]] },
    geojsonFeatHist: [],
    geojsonFeatAnual: [{ type: 'Feature', properties: { ano: 2020, clf: { tipo: 'autorizado', cor: '#16a34a' } }, geometry: { type: 'Polygon', coordinates: [[[-68.48, -9.48], [-68.45, -9.48], [-68.45, -9.45], [-68.48, -9.48]]] } }] };
  await quadros(page, await page.evaluate(() => _htmlMapaABNT({ id: 'rel-mapa-loc-AC_1200013_ABC', titulo: 'Localização', altura: 200, meia: true })
    + _htmlMapaABNT({ id: 'rel-mapa-det-AC_1200013_ABC', titulo: 'Detalhe', altura: 280 })));
  await page.evaluate(d => _inicializarMapasRelatorio([d], false, null), d);
  const loc = await lerQuadro(page, 'rel-mapa-loc-AC_1200013_ABC');
  expect(loc.svg && loc.norte).toBe(true);
  expect(loc.fundo, 'localização do Acre inteiro sem satélite (escurecia os limites)').toBe(false);
  expect(loc.leg).toContain('Limite do Acre');                 // antes: zoom 6 fixo, sem Acre nem municípios
  expect(loc.leg).toContain('Limite municipal');
  expect(loc.leg).toContain('Imóvel (CAR) — posição');
  expect(loc.textos).toMatch(/1:\d{1,2}\.\d{3}\.000/);         // escala numérica do Acre inteiro (milhões)
  expect(loc.textos).not.toMatch(/-\d* E/);                    // o Acre atravessa fusos: grade em graus, nunca leste negativo
  expect(loc.ref).toContain('grade em graus');
  const det = await lerQuadro(page, 'rel-mapa-det-AC_1200013_ABC');
  expect(det.svg && det.norte).toBe(true);
  expect(det.textos).toMatch(/\d{3}\.\d{3} E/);                // grade UTM rotulada
  expect(det.textos).toMatch(/1:[\d.]+/);
  expect(det.leg).toContain('Desmatamento com autorização');
  expect(det.leg).not.toContain('ilegal');                     // antes: classes fixas, "Ilegal" sem haver nada ilegal
  expect(det.leg).not.toContain('2007');                       // pré-2008 não desenhado = fora da legenda
  expect(det.leg).toContain('Limite da UC Antimary');          // antes: a sobreposição não aparecia no mapa
  expect(det.leg).toContain('Limite do imóvel (CAR)');
  expect(det.ref).toContain('SIRGAS 2000');
  expect(det.ref).toContain('Esri World Imagery');
  expect(det.ref).toContain('PRODES/INPE');
  expect(det.ref).toContain('impressa a 100%');
  for (const q of [loc, det]) expect(q.menor, 'letra mínima 6 pt').toBeGreaterThanOrEqual(6 * 25.4 / 72 - 0.001);
  if (process.env.FOLHA_SAIDA) await page.locator('#folha-teste').screenshot({ path: path.join(process.env.FOLHA_SAIDA, 'laudo-mapas.png') });
});

test('laudo consolidado: uma cor e um nome por imóvel na legenda; laudo da UC desenha os CARs', async ({ page }) => {
  await abrir(page);
  const im = (k, x) => ({ cod_imovel: 'AC-' + k, nom_imovel: 'Imóvel ' + k, centroide: [x + 0.05, -9.45], bbox: [x, -9.5, x + 0.1, -9.4],
    geometry: { type: 'Polygon', coordinates: [[[x, -9.5], [x + 0.1, -9.5], [x + 0.1, -9.4], [x, -9.4], [x, -9.5]]] }, geojsonFeatHist: [], geojsonFeatAnual: [] });
  await quadros(page, await page.evaluate(() => _htmlMapaABNT({ id: 'rel-mapa-consolidado', titulo: 'Geral', altura: 320 })));
  await page.evaluate(ims => _inicializarMapasRelatorio(ims, true, null), [im('A', -68.6), im('B', -68.3)]);
  const c = await lerQuadro(page, 'rel-mapa-consolidado');
  expect(c.leg).toContain('1. Imóvel A');                      // antes: "linha vermelha" para 6 cores
  expect(c.leg).toContain('2. Imóvel B');
  expect(c.cores).toEqual(expect.arrayContaining(['#dc2626', '#2563eb']));
  // laudo de UC
  const uc = { type: 'Feature', properties: { nome: 'Antimary' }, geometry: { type: 'Polygon', coordinates: [[[-68.9, -9.7], [-68.2, -9.7], [-68.2, -9.2], [-68.9, -9.2], [-68.9, -9.7]]] } };
  await quadros(page, await page.evaluate(() => _htmlMapaABNT({ id: 'rel-mapa-uc-Antimary', titulo: 'UC', altura: 300 })));
  await page.evaluate(uc => _inicializarMapasRelatorio([], false, { ucNome: 'Antimary', ucFeat: uc, bbox: [-68.9, -9.7, -68.2, -9.2], centroide: [-68.55, -9.45],
    carsSobrep: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-68.5, -9.5], [-68.4, -9.5], [-68.4, -9.4], [-68.5, -9.5]]] } }] }), uc);
  const u = await lerQuadro(page, 'rel-mapa-uc-Antimary');
  expect(u.leg).toContain('Limite da UC');
  expect(u.leg).toContain('Imóveis do CAR sobrepostos (1)');   // antes: o laudo citava e não desenhava
  expect(u.ref).toContain('SICAR/SFB');
});

test('relatório do imóvel: ZEE Fase III do arquivo real, e falha dita como "não conferido"', async ({ page }) => {
  await abrir(page);
  // imóvel de ~1 km² perto de Rio Branco
  const r = await page.evaluate(async () => {
    const poli = turf.polygon([[[-67.9, -9.95], [-67.89, -9.95], [-67.89, -9.94], [-67.9, -9.94], [-67.9, -9.95]]])
    const zee = await _relZee(poli)
    return { zee, html: _relZeeHTML(zee), curto: _relZeeHTML(zee, true), soma: zee.lista.reduce((s, c) => s + c.pct, 0) }
  });
  expect(r.zee.falhou).toBe(null);
  expect(r.zee.lista.length).toBeGreaterThan(0);
  expect(r.soma).toBeGreaterThan(95);          // o imóvel inteiro está no Acre
  expect(r.soma).toBeLessThan(101);
  expect(r.html).toContain('ZEE Fase III');
  expect(r.html).toContain('sem lei estadual');
  expect(r.html).toContain('<table');
  expect(r.curto).not.toContain('<table');
  const falha = await page.evaluate(async () => {
    _zimPromessa = Promise.resolve(null)
    return _relZeeHTML(await _relZee(turf.polygon([[[-67.9, -9.95], [-67.89, -9.95], [-67.89, -9.94], [-67.9, -9.95]]])))
  });
  expect(falha).toContain('ZEE não conferido');
  expect(falha).not.toContain('<table');
});
