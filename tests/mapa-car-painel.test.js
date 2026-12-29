// ── Mapa das UCs · painel do imóvel do CAR e da zona de manejo ──────
// Executar: npx playwright test tests/mapa-car-painel.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html), banco e serviços falsos, imóveis inventados sobre o limite real da
// Floresta Estadual Rio Gregório. Cada erro que o painel antigo mostrava tem aqui o seu teste:
// busca do cadastro que não terminava, focos contados no retângulo (e zero no PDF), "Dentro da UC: Não" ao
// carregar por município, "Base SINAFLOR não carregada", situação trocada, pequena propriedade nunca
// reconhecida, falha do INPE virando "sem desmatamento", texto de crime. E as funções que tinham de continuar.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const textosRuins = require('./fixtures/contraste.js');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;

const quad = (x, y, dx, dy, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy], [x, y]]] } });
const imovel = (cod, x, y, dx, dy, extra) => quad(x, y, dx, dy, { cod_imovel: cod, status_imovel: 'AT', condicao: 'Aguardando análise', municipio: 'Tarauacá', uf: 'AC', tipo_imovel: 'IRU', area: 200, m_fiscal: 2, dat_criacao: '2026-08-11T06:32:13Z', data_atualizacao: '2026-12-10T16:57:28Z', ...extra });
// A = 0,012° × 0,015° dentro da floresta; B = cancelado que cobre um quarto dele; F = fora de qualquer UC
const A = imovel('AC-TESTE-A', -71.2, -7.95, 0.012, 0.015);
const B = imovel('AC-TESTE-B', -71.191, -7.95, 0.02, 0.015, { status_imovel: 'CA', condicao: 'Cancelado por decisão administrativa', area: 367, m_fiscal: 3.67, dat_criacao: '2019-05-02T10:00:00Z' });
const F = imovel('AC-TESTE-F', -70.2, -8.6, 0.05, 0.05, { condicao: 'Analisado, aguardando regularização ambiental (Lei nº 12.651/2012)', area: 3000, m_fiscal: 30, municipio: 'Feijó' });
const PRODES = { anual: { features: [quad(-71.199, -7.949, 0.002, 0.002, { year: 2022 }), quad(-71.195, -7.945, 0.001, 0.001, { year: 2008 }), quad(-71.3, -7.9, 0.01, 0.01, { year: 2020 })] }, historico: { features: [] } };

// `o`: prodes, prodesHttp, focos (por ano), asv, local, erros {rpc: mensagem}, recentes, celular, tema
async function abrir(page, o = {}) {
  await page.setViewportSize(o.celular ? { width: 390, height: 844 } : { width: o.largura || 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro') } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.__mk = mk; window.supabase = { createClient: () => mk(false) };
  });
  await page.route('**/*', r => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.route('**/api/prodes-proxy', r => r.fulfill({ status: o.prodesHttp || 200, json: o.prodes || PRODES }));
  // o serviço conta o RETÂNGULO: 9 focos que não podem aparecer em lugar nenhum
  await page.route('**/api/focos-proxy**', r => r.fulfill({ json: { historico: [{ ano: 2022, total: 9 }], recentes: { total: (o.recentes || []).length, focos: o.recentes || [] } } }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof cpnMontar === 'function');
  await page.evaluate(() => _dbReady);
  await page.evaluate(({ o, feats }) => {
    const chamadas = window.__rpc = [], gravados = window.__grav = [], nada = __mk(false);
    window.__resp = { mapa_asv: { asv: o.asv || [], carga: '2026-12-29T08:00:08Z' }, mapa_analisar_area: { focos_ano: o.focos || [{ ano: 2022, focos: 1 }, { ano: 2024, focos: 1 }] }, car_consultar_local: o.local ? [o.local] : [],
      car_embargos_busca: o.embargos || [], car_embargos_atualizacao: [{ fonte: 'ibama', executado_em: '2026-12-28T17:58:22Z', ok: true }, { fonte: 'imac', executado_em: '2026-12-28T17:58:37Z', ok: true }] };
    window.__erros = o.erros || {};
    const rpc = async (n, a) => { chamadas.push([n, a]); return __erros[n] ? { data: null, error: { message: __erros[n] } } : { data: __resp[n] ?? null, error: null } };
    const tabela = nome => {
      if (nome === 'car_marcados') return { select: async () => ({ data: [], error: null }), upsert: async l => { gravados.push(['upsert', l]); return { error: null } }, delete: () => ({ in: async (c, l) => { gravados.push(['delete', l]); return { error: null } } }) };
      const linhas = nome === 'focos_calor_ac' ? [{ id: 1, ano: 2022, lat: -7.948, lon: -71.198, source: 'VIIRS_SNPP_SP', acq_date: '2022-09-27' }, { id: 2, ano: 2024, lat: -7.94, lon: -71.195, source: 'MODIS_SP', acq_date: '2024-10-15' }, { id: 3, ano: 2022, lat: -7.9, lon: -71.3, source: 'MODIS_SP', acq_date: '2022-09-01' }] : null;
      if (!linhas) return nada;
      const q = new Proxy({}, { get: (t, k) => k === 'then' ? undefined : k === 'range' ? async () => ({ data: linhas, error: null }) : () => q });
      return q;
    };
    db = new Proxy(nada, { get: (t, k) => k === 'rpc' ? rpc : k === 'from' ? tabela : t[k] });
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    window.confirm = () => { throw new Error('confirm() do navegador') };
    iniciarMapa();
    _carFeatures = feats; _carUCAtual = 'Rio Gregório';
  }, { o: { embargos: o.embargos, asv: o.asv, focos: o.focos, local: o.local, erros: o.erros }, feats: [A, B, F] });
  await page.waitForFunction(() => mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
  await page.evaluate(() => { _aplicarCamadaCAR(); wgFechar() });
}
const painel = page => page.locator('#car-det-panel');
const ver = async (page, cod = 'AC-TESTE-A', aba) => {
  await page.evaluate(c => irParaCAR(c), cod);
  await expect(painel(page)).toBeVisible();
  if (aba) await page.click('#cpn-t-' + aba);
};
const analise = async (page, cod) => { await ver(page, cod, 'an'); await expect(page.locator('#car-det-panel .cpn-carrega')).toHaveCount(0) };

test('fica dentro do mapa, abaixo da barra de cima, com três abas, um botão principal e sem emoji', async ({ page }) => {
  await abrir(page);
  await ver(page);
  const r = await page.evaluate(() => { const b = e => document.querySelector(e).getBoundingClientRect(); return { p: b('#car-det-panel').toJSON(), wg: b('#wg').toJSON(), topo: b('.topbar').toJSON() } });
  expect(r.p.top, 'a barra de cima (sino, Ajuda, conta) continua à vista').toBeGreaterThanOrEqual(r.topo.bottom);
  expect(r.p.right).toBeLessThanOrEqual(r.wg.right);
  expect(r.p.bottom).toBeLessThanOrEqual(r.wg.bottom);
  for (const aba of ['im', 'an', 'ma']) {
    await page.click('#cpn-t-' + aba);
    await expect(page.locator('#car-det-panel .cpn-espera')).toHaveCount(0);
    await expect(page.locator('#car-det-panel .cpn-ouro')).toHaveCount(1);
    expect(await painel(page).innerText()).not.toMatch(EMOJI);
    await page.locator('#car-det-panel details').evaluateAll(l => l.forEach(d => { d.open = true }));
    expect(await textosRuins(page, '#car-det-panel *:not(:disabled)'), aba).toEqual([]);
  }
  expect(await page.getByRole('tab').allInnerTexts()).toEqual(['Imóvel', 'Análise', 'Marcados 0']);
});

test('cadastro: CAR fora da planilha diz isso (e não pergunta de novo); falha na consulta é outra coisa', async ({ page }) => {
  await abrir(page);
  await ver(page);
  await expect(page.locator('#cpn-tit')).toContainText('não está na planilha');       // antes: "Buscando dados cadastrais…" para sempre
  await page.click('#cpn-t-an'); await page.click('#cpn-t-im');
  await expect(page.locator('#cpn-tit')).toContainText('não está na planilha');
  expect(await page.evaluate(() => __rpc.filter(x => x[0] === 'car_consultar_local').length)).toBe(1);

  await page.evaluate(() => { __erros.car_consultar_local = 'sem rede' });
  await ver(page, 'AC-TESTE-F');
  await expect(page.locator('#cpn-tit')).toContainText('Não foi possível consultar');
  await expect(page.locator('#cpn-tit')).not.toContainText('não está na planilha');
  await page.evaluate(() => { delete __erros.car_consultar_local });
  await page.click('[data-cpn="titular"]');
  await expect(page.locator('#cpn-tit')).toContainText('não está na planilha');
});

test('cadastro na planilha: nome, documento escondido, classificação; e o nome só é pedido na aba Imóvel', async ({ page }) => {
  await abrir(page, { local: { cod_imovel: 'AC-TESTE-A', nom_imovel: 'Sítio Inventado', nome_compl: 'Pessoa <b>Inventada</b>', cpf_cnpj: '12345678945', num_area_i: 199.5, num_modulo: 1.99, nome_class: 'Amarelo', tipo_docum: 'Posse', nome_docum: 'Declaração' } });
  await page.evaluate(() => { _cpn.aba = 'an' });
  await ver(page);
  await expect(page.locator('.cpn-anos')).toBeVisible();
  expect(await page.evaluate(() => __rpc.some(x => x[0] === 'car_consultar_local')), 'a consulta ao titular fica registrada: só quando o nome é mostrado').toBe(false);
  await page.click('#cpn-t-im');
  await expect(page.locator('#car-det-panel h2')).toHaveText('Sítio Inventado');
  await expect(page.locator('#cpn-tit')).toContainText('Pessoa <b>Inventada</b>');     // texto, não HTML
  await expect(page.locator('#cpn-tit')).toContainText('***.456.789-**');               // o mesmo recorte do CAR na UC
  await expect(page.locator('#cpn-tit')).not.toContainText(/123|45$/);
  await expect(page.locator('#cpn-tit')).toContainText('Amarelo: pendências a resolver');
  await expect(page.locator('#cpn-tit')).toContainText('fica registrada com o seu nome');
  const pdf = await page.evaluate(async () => { const f = _carAbertoFeat; await cpnPreparar(f); const d = await _montarDadosRelatorio(f); return _htmlFolhasDetalhadas(d, {}, 'P', 1, 1, false).join('') + JSON.stringify({ ...d, geometry: 0 }) });
  expect(pdf).toContain('***.456.789-**');
  expect(pdf, 'o laudo nunca leva o CPF inteiro').not.toMatch(/12345678945|123\.456\.789-45/);
});

test('UC sai do desenho do imóvel, também quando o CAR foi carregado por município', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { _carUCAtual = 'mun_Tarauacá' });
  await ver(page);
  await expect(page.locator('#cpn-uc')).toContainText('Todo dentro da UC Floresta Estadual Rio Gregório');
  await expect(page.locator('#cpn-uc')).toContainText('200 ha, uso sustentável');            // 100% = a área declarada, nunca 100,6%
  await expect(page.locator('#cpn-frase')).toHaveText('Fica todo dentro da UC Floresta Estadual Rio Gregório e ocupa parte de um CAR cancelado.');
  expect(await painel(page).innerText()).not.toContain('mun_');
  await ver(page, 'AC-TESTE-F');
  await expect(page.locator('#cpn-uc')).toContainText('não toca nenhuma unidade de conservação');
});

test('situação e condição como o SICAR informa; cancelado em vermelho e sem data inventada', async ({ page }) => {
  await abrir(page);
  await ver(page, 'AC-TESTE-F');
  await expect(page.locator('.cpn-sit')).toHaveText('Ativo, analisado, aguardando regularização ambiental (Lei nº 12.651/2012)');   // antes: "Aguardando análise"
  await ver(page, 'AC-TESTE-B');
  await expect(page.locator('.cpn-sit')).toHaveText('Cancelado por decisão administrativa');
  await expect(page.locator('.cpn-sit')).toHaveClass(/cpn-er/);
  await expect(page.locator('#car-det-panel .cpn-cab')).toContainText('O SICAR não informa a data do cancelamento. Última atualização no SICAR em 10/12/2026');
  await expect(page.locator('#cpn-frase')).toContainText('Um CAR que segue valendo, inscrito em 11/08/2026, ocupa');
});

test('outros CARs no mesmo lugar: área em comum, e o clique abre o outro', async ({ page }) => {
  await abrir(page);
  await ver(page);
  const l = page.locator('#cpn-ov [data-cpn="ir"]');
  await expect(l).toHaveCount(1);
  await expect(l).toContainText('Cancelado');
  await expect(l).toContainText(/5\d,\d+ ha/);                                      // um quarto de ~220 ha
  await l.click();
  await expect(page.locator('#car-det-panel code')).toHaveText('AC-TESTE-B');
});

test('focos: só os de dentro do imóvel, iguais no painel, no texto, no mapa e no PDF', async ({ page }) => {
  await abrir(page);
  await analise(page);
  await expect(page.locator('.cpn-nums')).toContainText('2focos de calor dentro');
  await expect(page.locator('.cpn-anos tr', { hasText: '2022' })).toContainText('1');
  expect(await painel(page).innerText()).not.toMatch(/\b9\b/);                         // 9 = contagem do retângulo
  await page.locator('summary', { hasText: 'Texto da análise' }).click();
  await expect(painel(page)).toContainText('Há 2 focos de calor dentro do imóvel, entre 2022 e 2024. Em 2022 houve foco e desmatamento no mesmo ano.');
  await page.click('[data-cpn="camada"][data-v="focos"]');
  await expect(page.locator('[data-v="focos"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => _cpn.camadas.focos.getLayers().length), 'o ponto de fora do polígono não é desenhado').toBe(2);
  await expect(page.locator('#mapa-legenda')).toContainText('Focos de calor');
  const d = await page.evaluate(async () => { const f = _carAbertoFeat; await cpnPreparar(f); const d = await _montarDadosRelatorio(f); return { t: d.focosTotal, c: d.focosCorrelAnos, h: _htmlFolhasDetalhadas(d, { siglaSecr: '', secretaria: '' }, 'P', 1, 1, false).join('') } });
  expect(d.t).toBe(2);                                                               // antes: sempre 0
  expect(d.c).toEqual([2022]);
  expect(d.h).toContain('Há 2 focos de calor dentro do imóvel');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => Object.keys(_cpn.camadas).length), 'fechar limpa o mapa').toBe(0);
});

test('foco das últimas horas: avisa só o que está dentro do polígono', async ({ page }) => {
  await abrir(page, { recentes: [{ lat: -7.945, lon: -71.195, acq_date: '2026-12-28' }, { lat: -7.9, lon: -71.3, acq_date: '2026-12-28' }] });
  await analise(page);
  await expect(page.locator('#cpn-recentes')).toHaveText('1 foco de calor dentro do imóvel nos últimos 3 dias.');
});

test('desmatamento: 2008 é área consolidada, o resto é "a verificar"; pequena propriedade pelo SICAR', async ({ page }) => {
  await abrir(page);
  await analise(page);
  const a = await page.evaluate(() => { const a = _carProdesCache.get('AC-TESTE-A'); return { c: a.haConsolidado, v: a.haAVerificar, t: a.totalGeral, peq: a.pequenaPropriedade } });
  expect(a.c).toBeCloseTo(1.22, 1); expect(a.v).toBeCloseTo(4.88, 1); expect(a.t).toBeCloseTo(a.c + a.v, 6);
  expect(a.peq).toBe(true);                                                          // 2 módulos, do campo m_fiscal
  await expect(page.locator('#car-det-panel .cpn-passo')).toContainText(/ha desmatados em 2022, sem autorização localizada/);
  await expect(painel(page)).toContainText('Regra da pequena propriedade');
  await page.locator('#car-det-panel details').evaluateAll(l => l.forEach(d => { d.open = true }));
  const txt = await painel(page).innerText();
  const pdf = await page.evaluate(async () => _htmlFolhasDetalhadas(await _montarDadosRelatorio(_carAbertoFeat), {}, 'P', 1, 1, false).join('') + _htmlFolhaSintetica(await _montarDadosRelatorio(_carAbertoFeat), {}, 'P', 1, 1, false));
  for (const t of [txt, pdf]) {
    expect(t).not.toMatch(/ilegal|infração|Art\. 38|Arts\. 38|78-A CF: restrição/i);   // o texto de crime saiu até o Jurídico rever
    expect(t).not.toMatch(EMOJI);
  }
  expect(txt + pdf).not.toMatch(/crime/i);
  expect(pdf).toContain('Pequena propriedade rural (2 módulos fiscais');
  await ver(page, 'AC-TESTE-F', 'an');
  await expect(painel(page)).toContainText('o mínimo é 2.400 ha (80%)');
});

test('autorização: no prazo do ano muda a conta; sem resposta da base não vira "nenhuma"', async ({ page }) => {
  await abrir(page, { asv: [{ numero: '123', cod_imovel: 'AC-TESTE-A', lat: -7.9, lon: -71, area_ha: 15, data_emissao: '2021-03-10', data_validade: '2023-03-10', situacao: 'vencida', finalidade: 'Uso alternativo do solo' }, { numero: '999', cod_imovel: 'AC-OUTRO', lat: -9, lon: -68, situacao: 'vigente' }] });
  await analise(page);
  await expect(page.locator('.cpn-asv')).toContainText('Nº 123, vencida');
  await expect(page.locator('.cpn-asv')).toContainText('15 ha, de 10/03/2021 a 10/03/2023');
  await expect(page.locator('.cpn-asv li')).toHaveCount(1);
  await expect(page.locator('#car-det-panel .cpn-passo')).toContainText('com autorização no prazo');

  await page.evaluate(() => { __erros.mapa_asv = 'fora do ar'; _cpnAsv = null; _carProdesCache.clear() });
  await analise(page);
  await expect(painel(page)).toContainText('A base de autorizações não respondeu.');
  await expect(painel(page)).not.toContainText('Nenhuma autorização');
  await expect(painel(page)).not.toContainText('sem autorização localizada');
  await page.evaluate(() => { delete __erros.mapa_asv; __resp.mapa_asv.asv = [] });
  await page.locator('[data-cpn="analisar"]').first().click();                      // tentar de novo refaz a consulta
  await expect(painel(page)).toContainText('Nenhuma autorização ligada a este CAR na base do IBAMA, lida em 29/12/2026.');
});

test('embargo vigente aparece na primeira linha e na Análise; falha não vira "nenhum"', async ({ page }) => {
  const emb = (props, g) => ({ id: 1, fonte: 'ibama', num_termo: 'T-1', situacao: 'vigente', data_embargo: '2023-05-29', area_ha: 30177.71, descricao: 'texto livre com nome de alguém', cod_car: null, geojson: JSON.stringify(g || quad(-71.21, -7.96, 0.016, 0.05).geometry), ...props });
  await abrir(page, { embargos: [emb(), emb({ id: 2, fonte: 'imac', situacao: 'desembargado', num_termo: 'T-2' }), emb({ id: 3, num_termo: 'T-LONGE' }, quad(-71.5, -7.5, 0.01, 0.01).geometry)] });
  await ver(page);
  await expect(page.locator('#cpn-frase')).toContainText(/Há embargo vigente do IBAMA sobre 1\d\d,\d+ ha\./);      // metade do imóvel
  await analise(page);
  const s = page.locator('#cpn-emb');
  await expect(s.locator('li')).toHaveCount(2);
  await expect(s.locator('li').first()).toContainText('IBAMA, vigente');
  await expect(s.locator('li').first()).toContainText('Embargo de 29/05/2023, termo T-1, área embargada de 30.177,71 ha');
  await expect(s).toContainText('IBAMA, lida em 28/12/2026');
  await expect(s, 'a descrição é texto livre do órgão: fica só no laudo').not.toContainText('alguém');

  await ver(page, 'AC-TESTE-F', 'an');
  await expect(s).toContainText('Nenhum embargo do IBAMA nem do IMAC sobre este imóvel.');
  await page.evaluate(() => { __erros.car_embargos_busca = 'fora do ar' });
  await ver(page, 'AC-TESTE-B', 'an');
  await expect(s).toContainText('Não foi possível consultar os embargos.');
  await expect(s).not.toContainText('Nenhum embargo');
  await page.evaluate(() => { delete __erros.car_embargos_busca; __resp.car_embargos_atualizacao = [] ; __resp.car_embargos_busca = [] });
  await s.locator('[data-cpn="embargos"]').click();
  await expect(s).toContainText('não dá para dizer se há embargo');
});

test('INPE fora do ar não vira "sem desmatamento", nem no painel nem no PDF', async ({ page }) => {
  await abrir(page, { prodes: { anual: { features: [], _error: 'timeout' }, historico: { features: [] } } });
  await analise(page);
  await expect(painel(page)).toContainText('O INPE não respondeu. A falta do dado não quer dizer que não houve desmatamento.');
  await expect(page.locator('#cpn-emb'), 'os embargos não dependem do INPE').toContainText('Nenhum embargo');
  const h = await page.evaluate(async () => { const f = _carAbertoFeat; await cpnPreparar(f); return _htmlFolhasDetalhadas(await _montarDadosRelatorio(f), {}, 'P', 1, 1, false).join('') });
  expect(h).toContain('PRODES não consultado');
  expect(h).toContain('Análise incompleta');
  expect(h).not.toMatch(/Sem pendência|não registra desmatamento|Nenhum foco/);
});

test('marcados: marcar, lista de todos, tirar todos só depois de perguntar', async ({ page }) => {
  await abrir(page);
  await ver(page);
  await page.click('[data-cpn="marcar"]');
  await expect(page.locator('[data-cpn="marcar"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#car-pin-count-tab')).toHaveText('1');
  await page.click('#cpn-t-ma');
  await expect(painel(page)).toContainText('1 imóvel marcado, 200 ha');
  await expect(painel(page)).toContainText('todos os usuários veem');
  await page.click('[data-cpn="relatorio"]');
  await expect(page.locator('#rel-esc-marc')).toHaveClass(/ativo/);                    // já em "Todos os marcados"
  expect(await page.evaluate(() => _relEscopo)).toBe('marcados');
  await page.evaluate(() => _fecharModalRelatorio());
  await page.click('[data-cpn="limpar"]');
  await expect(painel(page)).toContainText('Tirar todos da lista?');
  expect(await page.evaluate(() => __grav.filter(g => g[0] === 'delete').length)).toBe(0);
  await page.click('[data-cpn="limpar-sim"]');
  await expect(painel(page)).toContainText('Nenhum imóvel marcado');
  expect(await page.evaluate(() => __grav.at(-1))).toEqual(['delete', ['AC-TESTE-A']]);
  await page.click('#cpn-t-im');
  await page.click('[data-cpn="relatorio"]');
  expect(await page.evaluate(() => _relEscopo), 'a escolha anterior não fica valendo escondida').toBe('atual');
});

test('aparência: é prévia até salvar; voltar ao padrão não desmarca', async ({ page }) => {
  await abrir(page);
  await ver(page);
  await page.click('#cpn-ap summary');
  await page.click('#cpn-ap [data-ap-alvo="cs-fill"][data-ap-cor="#009E73"]');
  const cor = () => page.evaluate(() => { let c; _carLayer.eachLayer(l => { if (l.feature.properties.cod_imovel === 'AC-TESTE-A') c = l.options.fillColor }); return c.toLowerCase() });
  expect(await cor()).toBe('#009e73');
  await expect(page.locator('#car-pin-count-tab'), 'mexer na cor não marca').toHaveText('0');
  await page.click('#cpn-t-an'); expect(await cor(), 'sair sem salvar desfaz').not.toBe('#009e73');
  await page.click('#cpn-t-im'); await page.click('#cpn-ap summary');
  await page.click('#cpn-ap [data-ap-alvo="cs-fill"][data-ap-cor="#009E73"]');
  await page.click('[data-cpn="ap-salvar"]');
  await expect(page.locator('#car-pin-count-tab')).toHaveText('1');
  expect(await page.evaluate(() => __grav.at(-1)[1].fill_color)).toBe('#009e73');
  await page.click('[data-cpn="ap-padrao"]');
  await expect.poll(() => page.evaluate(() => __grav.at(-1)[1].fill_color)).toBeNull();
  await expect(page.locator('#car-pin-count-tab')).toHaveText('1');
  await ver(page, 'AC-TESTE-F');
  await page.click('#cpn-ap summary');
  await page.click('[data-cpn="repetir"]');
  await expect(page.locator('#cs-fill')).toHaveValue('#009e73');
});

test('analisar e marcar todos: um por um, com andamento, sem pedir o nome de ninguém', async ({ page }) => {
  await abrir(page);
  await ver(page, 'AC-TESTE-A', 'ma');
  const nomes = await page.evaluate(() => __rpc.filter(x => x[0] === 'car_consultar_local').length);
  await page.click('[data-cpn="lote"]');
  await expect(page.locator('#car-pin-count-tab')).toHaveText('3');
  await expect(page.locator('#analise-prog-overlay')).toHaveCount(0);
  expect(await page.evaluate(() => _carProdesCache.size)).toBe(3);
  expect(await page.evaluate(() => __rpc.filter(x => x[0] === 'car_consultar_local').length)).toBe(nomes);
});

test('teclado: setas nas abas, largura pela alça (lembrada), Esc fecha o painel antes da tela cheia', async ({ page }) => {
  await abrir(page);
  await ver(page);
  await page.focus('#cpn-t-im');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#cpn-t-an')).toBeFocused();
  await expect(page.locator('#cpn-t-an')).toHaveAttribute('aria-selected', 'true');
  const larg = () => page.evaluate(() => document.getElementById('car-det-panel').offsetWidth);
  const antes = await larg();
  await page.focus('#car-det-panel .cpn-alca');
  await page.keyboard.press('ArrowLeft');
  expect(await larg()).toBe(antes + 20);
  expect(await page.evaluate(() => localStorage.getItem('siguc_car_panel_width'))).toBe(String(antes + 20));
  await page.evaluate(() => { document.documentElement.requestFullscreen = null; entrarTelaCheia() });
  await expect(painel(page)).toBeVisible();
  const { x, y, width } = await painel(page).boundingBox();
  const pixel = (px, py) => page.screenshot({ clip: { x: px, y: py, width: 1, height: 1 } });
  expect((await pixel(x + width - 60, y + 6)).equals(await pixel(x - 30, y + 300)), 'pintado por cima do mapa na tela cheia').toBe(false);
  await page.keyboard.press('Escape');
  await expect(painel(page)).toBeHidden();
  expect(await page.evaluate(() => _mapaImersivo)).toBe(true);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => _mapaImersivo)).toBe(false);
});

test('celular: folha embaixo, sem rolar de lado, alvos de 44 px e a gaveta sai da frente', async ({ page }) => {
  await abrir(page, { celular: true });
  await page.evaluate(() => wgAbrir('catalogo'));
  await ver(page);
  await expect(page.locator('#wg-gaveta')).toBeHidden();
  await expect(page.locator('#car-det-panel .cpn-espera')).toHaveCount(0);
  const r = await painel(page).evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.left, w: b.width, base: b.bottom } });
  expect(r.x).toBe(0); expect(r.w).toBe(390); expect(r.base).toBeLessThanOrEqual(844 - 60);
  for (const aba of ['im', 'an', 'ma']) {
    await page.click('#cpn-t-' + aba);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.locator('#car-det-panel .cpn-corpo').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    const baixos = await page.locator('#car-det-panel :is(button, summary, a.btn):not(.ap-cor)').evaluateAll(l => l.filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent.trim().slice(0, 30)));
    expect(baixos, aba).toEqual([]);
  }
});

test('zona de manejo: a mesma moldura, focos de dentro da zona, e um painel de cada vez', async ({ page }) => {
  await abrir(page);
  await ver(page);
  const zona = quad(-71.2, -7.95, 0.012, 0.015, { zona_codigo: 'ZP', zona_nome: 'Zona Primitiva', uc_nome: 'Rio Gregório', hectares: '220' });
  await page.evaluate(z => abrirProdesZona(z), zona);
  const z = page.locator('#zona-prodes-panel');
  await expect(z.locator('.cpn-anos')).toBeVisible();
  await expect(painel(page)).toBeHidden();
  await expect(z).toContainText('Zona de proteção: apurar');
  await expect(z.locator('.cpn-nums')).toContainText('2focos de calor dentro');
  expect(await z.innerText()).not.toMatch(EMOJI);
  expect(await textosRuins(page, '#zona-prodes-panel *')).toEqual([]);
  await z.locator('[data-v="anual"]').click();
  await expect(page.locator('#mapa-legenda')).toContainText('De 2008 em diante');
  await ver(page);
  await expect(z).toBeHidden();
  expect(await page.evaluate(() => Object.values(_prodesZonaLayers).some(Boolean))).toBe(false);
});

test('o "Neste ponto" sai da frente quando o imóvel abre', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { document.getElementById('wg-detalhes').hidden = false; document.getElementById('wg').classList.add('wg-det-aberto') });
  await ver(page);
  await expect(page.locator('#wg-detalhes')).toBeHidden();
  expect(await page.evaluate(() => document.getElementById('wg').className)).toMatch(/cpn-aberto/);
});
