// ── Mapa das UCs · comparação de imagens (js/mapa-comparar.js) ──
// Executar: npx playwright test tests/mapa-comparar.test.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html). As fontes são trocadas por stub que devolve
// tile de COR SÓLIDA (Planet vermelho, Sentinel azul, mosaico do INPE roxo), e a verificação é por PIXEL — mesma técnica de
// tests/mapa-telacheia.test.js: o recorte 1×1 é comparado, byte a byte,
// com o de um quadrado de referência pintado na própria página. Assim o
// teste prova o que foi PINTADO, não o que o layout diz.
// Trava: cada lado mostra a sua imagem; o recorte acompanha o divisor E o
// pan do mapa; teclado move o divisor; Esc sai sem mexer no painel; camada
// do painel só gera aviso (decisão do usuário), nunca é desligada; fonte fora do
// ar é dita com o motivo e a comparação começa por outra; fonte lenta não segura
// a abertura.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
test.use({ viewport: { width: 1366, height: 768 } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

// PNG 256×256 de uma cor só (RGB, sem alpha), montado à mão.
function pngSolido([r, g, b]) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 });
  const crc = buf => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
  const bloco = (tipo, dados) => {
    const t = Buffer.from(tipo, 'ascii'), len = Buffer.alloc(4), c = Buffer.alloc(4)
    len.writeUInt32BE(dados.length); c.writeUInt32BE(crc(Buffer.concat([t, dados])))
    return Buffer.concat([len, t, dados, c])
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(256, 0); ihdr.writeUInt32BE(256, 4); ihdr[8] = 8; ihdr[9] = 2
  const linha = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 256 }, () => [r, g, b]).flat())])
  const cru = Buffer.concat(Array.from({ length: 256 }, () => linha))
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', zlib.deflateSync(cru)), bloco('IEND', Buffer.alloc(0))])
}
const VERMELHO = [220, 20, 20], AZUL = [20, 40, 220], VERDE = [20, 160, 60], AMARELO = [230, 200, 40], ROXO = [130, 40, 160]
const PNG_PLANET = pngSolido(VERMELHO), PNG_S2 = pngSolido(AZUL), PNG_MB = pngSolido(VERDE), PNG_WB = pngSolido(AMARELO), PNG_INPE = pngSolido(ROXO)
const HOJE = new Date(), ULTIMA_SECA = HOJE >= new Date(HOJE.getFullYear(), 10, 1) ? HOJE.getFullYear() : HOJE.getFullYear() - 1
// Wayback falso: 6 versões; nesta área a foto só mudou em 3 delas
const WB_VERSOES = [
  { num: 600, data: '2026-09-24' }, { num: 500, data: '2025-06-10' }, { num: 400, data: '2024-03-01' },
  { num: 300, data: '2021-01-15' }, { num: 200, data: '2018-05-20' }, { num: 100, data: '2014-02-20' },
]
const WB_MUDANCAS = [
  { num: 500, data: '2025-06-10', captura: { data: '2024-08-02', fonte: 'Maxar' } },
  // a Esri republica a MESMA foto (mesma captura) — medido em Rio Branco
  { num: 400, data: '2024-03-01', captura: { data: '2020-07-11', fonte: 'Maxar' } },
  { num: 300, data: '2021-01-15', captura: { data: '2020-07-11', fonte: 'Maxar' } },
  { num: 100, data: '2014-02-20', captura: null },
]

// Cenas do Sentinel: uma limpa, uma muito nublada no meio, uma que não cobre tudo
const S2_DATAS = [{ data: '2026-09-10', nuvem: 4 }, { data: '2026-08-31', nuvem: 88 }, { data: '2026-08-21', nuvem: 12, parte: true }, { data: '2018-07-06', nuvem: 0 }]
async function abrir(page, { semPlanet = false, s2Motivo = null, pedidos = null, inpeFora = false, mbFora = false, inpeEspera = 0, capturaEspera = 0 } = {}) {
  await page.addInitScript(() => {
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await page.route('**/*.tile.openstreetmap.org/**', r => r.abort());
  await page.route('**/mt*.google.com/**', r => r.abort());
  await page.route('**/storage.googleapis.com/**', r => r.abort());
  await page.route('**/terrabrasilis.dpi.inpe.br/**', async r => {
    const u = r.request().url();
    if (pedidos) pedidos.push(u);
    if (!u.includes('temporal_mosaic')) return r.fulfill({ body: PNG_S2, contentType: 'image/png' });
    if (inpeEspera) await new Promise(ok => setTimeout(ok, inpeEspera));
    // ano ainda não publicado: o GeoServer responde 200 com um XML de erro
    const ano = Number(/time=(\d{4})/i.exec(u)[1]);
    if (inpeFora || ano >= HOJE.getFullYear()) return r.fulfill({ body: '<ServiceExceptionReport/>', contentType: 'application/vnd.ogc.se_xml' });
    return r.fulfill({ body: PNG_INPE, contentType: 'image/png' });
  });
  await page.route('**/unpkg.com/**', r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.route('**/wayback.maptiles.arcgis.com/**', r => r.fulfill({ body: PNG_WB, contentType: 'image/png' }));
  await page.route('**/api/**', r => {
    const u = new URL(r.request().url());
    if (pedidos) pedidos.push(u.pathname + u.search);
    if (u.pathname === '/api/geo' && u.searchParams.get('op') === 'estado') return r.fulfill({ json: mbFora ? { disponivel: false, motivo: 'cog-http-403' } : { disponivel: true } });
    if (u.pathname === '/api/geo' && u.searchParams.get('svc') === 'tile') return r.fulfill({ body: PNG_MB, contentType: 'image/png' });
    if (u.pathname === '/api/geo' && u.searchParams.get('op') === 'captura') {
      const m = WB_MUDANCAS.find(x => String(x.num) === u.searchParams.get('num'));
      return new Promise(ok => setTimeout(ok, capturaEspera)).then(() => r.fulfill({ json: { disponivel: true, num: m.num, captura: m.captura } }));
    }
    if (u.pathname === '/api/geo' && u.searchParams.get('svc') === 'wayback') {
      return r.fulfill({ json: u.searchParams.get('op') === 'mudancas'
        ? { disponivel: true, z: 14, mudancas: WB_MUDANCAS.map(({ num, data }) => ({ num, data })) } : { disponivel: true, versoes: WB_VERSOES } });
    }
    if (u.pathname === '/api/planet' && u.searchParams.get('op') === 'mosaics' && semPlanet) {
      return r.fulfill({ json: { disponivel: false, recente: null, motivo: 'conta-sem-mosaicos', mosaicos: [] } });
    }
    if (u.pathname === '/api/sentinel' && u.searchParams.get('bbox') && s2Motivo) return r.fulfill({ json: { disponivel: false, motivo: s2Motivo, datas: [] } });
    if (u.pathname === '/api/planet' && u.searchParams.get('op') === 'mosaics') {
      return r.fulfill({ json: { disponivel: true, recente: { name: 'm2026-09', label: 'set/2026', data: '2026-09' }, mosaicos: [
        { name: 'm2026-09', label: 'set/2026', data: '2026-09' },
        { name: 'm2025-09', label: 'set/2025', data: '2025-09' },
        { name: 'm2024-09', label: 'set/2024', data: '2024-09' },
      ] } });
    }
    if (u.pathname === '/api/planet') return r.fulfill({ body: PNG_PLANET, contentType: 'image/png' });
    if (u.pathname === '/api/sentinel' && u.searchParams.get('bbox')) {
      const de = u.searchParams.get('desde') || '2026-08-01';
      return r.fulfill({ json: { disponivel: true, dias: 60, ano_min: 2017, datas: S2_DATAS.filter(d => d.data >= de) } });
    }
    if (u.pathname === '/api/sentinel') return r.fulfill({ body: PNG_S2, contentType: 'image/png' });
    return r.abort();
  });
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof cmpMontar === 'function');
  await page.evaluate(() => {
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' };
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    iniciarMapa();
  });
  await page.waitForFunction(() => _ucLayer && _ucLayer.getLayers().length > 0);
}

// Tira do mapa tudo o que pinta por cima das imagens, para o pixel ser só do tile.
async function limparVetores(page) {
  await page.evaluate(() => {
    toggleUC(false);
    mapaL.eachLayer(l => { if (l instanceof L.Path || l instanceof L.Tooltip) mapaL.removeLayer(l) });
    // quadrados de referência fora do mapa, com as cores exatas dos tiles
    for (const [id, c] of [['ref-vermelho', 'rgb(220,20,20)'], ['ref-azul', 'rgb(20,40,220)']]) {
      const d = document.createElement('div'); d.id = id
      d.style.cssText = `position:fixed;z-index:99999;width:6px;height:6px;top:2px;left:${id === 'ref-azul' ? 12 : 2}px;background:${c}`
      document.body.appendChild(d)
    }
  });
}

const px = (page, x, y) => page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } });

async function caixaMapa(page) { return page.evaluate(() => { const r = mapaL.getContainer().getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }) }

async function abrirComparacaoPlanetXSentinel(page) {
  await page.click('.cmp-abrir');
  await expect(page.locator('.cmp-painel')).toBeVisible();
  await expect(page.locator('[data-cmp-fonte="esq"] option[value="planet"]')).toHaveCount(1);
  await page.selectOption('[data-cmp-fonte="esq"]', 'planet');
  await page.selectOption('[data-cmp-fonte="dir"]', 'sentinel');
  await esperarTiles(page);
}

// 'load' da camada chega antes do fade dos tiles (Leaflet anima a opacidade):
// espera os tiles das duas panes estarem opacos de fato.
async function esperarTiles(page) {
  await page.waitForFunction(() => {
    if (_cmp.lados.esq.carregando || _cmp.lados.dir.carregando || !_cmp.lados.esq.ok || !_cmp.lados.dir.ok) return false
    const imgs = [...document.querySelectorAll('.leaflet-cmpEsquerda-pane img, .leaflet-cmpDireita-pane img')]
    return imgs.length > 0 && imgs.every(i => getComputedStyle(i).opacity === '1')
  });
}

test('cada lado pinta a sua imagem e o recorte acompanha o divisor e o pan', async ({ page }) => {
  await abrir(page);
  await limparVetores(page);
  await abrirComparacaoPlanetXSentinel(page);
  const R = await px(page, 3, 3), A = await px(page, 13, 3);
  const m = await caixaMapa(page);
  const y = m.y + m.h * 0.35;
  expect((await px(page, m.x + m.w * 0.25, y)).equals(R), 'esquerda = Planet').toBe(true);
  expect((await px(page, m.x + m.w * 0.75, y)).equals(A), 'direita = Sentinel').toBe(true);

  // arrastar o divisor para 85%: o ponto em 75% passa a ser da esquerda
  const d = await page.locator('.cmp-pega').boundingBox();
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
  await page.mouse.down();
  await page.mouse.move(m.x + m.w * 0.85, d.y + d.height / 2, { steps: 6 });
  await page.mouse.up();
  await esperarTiles(page);
  expect((await px(page, m.x + m.w * 0.75, y)).equals(R), 'depois de arrastar').toBe(true);
  expect(await page.evaluate(() => mapaL.dragging.enabled()), 'arrasto do mapa restaurado').toBe(true);

  // pan do mapa: a divisa continua no divisor (coordenada de camada)
  await page.evaluate(() => mapaL.panBy([-300, 120], { animate: false }));
  await esperarTiles(page);
  const xd = m.x + m.w * 0.85;
  expect((await px(page, xd - 20, y)).equals(R), 'pan: à esquerda do divisor').toBe(true);
  expect((await px(page, xd + 20, y)).equals(A), 'pan: à direita do divisor').toBe(true);
});

test('teclado move o divisor; Esc sai e devolve o mapa sem recorte', async ({ page }) => {
  await abrir(page);
  await abrirComparacaoPlanetXSentinel(page);
  const div = page.locator('.cmp-divisor');
  await expect(div).toHaveAttribute('role', 'slider');
  await div.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
  await expect(div).toHaveAttribute('aria-valuenow', '40');
  await page.keyboard.press('End');
  await expect(div).toHaveAttribute('aria-valuenow', '98');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cmp-painel')).toHaveCount(0);
  await expect(page.locator('.cmp-divisor')).toHaveCount(0);
  const r = await page.evaluate(() => ({ clip: mapaL.getPane('cmpEsquerda').style.clip + mapaL.getPane('cmpDireita').style.clip,
    camadas: Object.values(_cmp.lados).filter(Boolean).length, botao: document.querySelector('.cmp-abrir').getAttribute('aria-pressed') }));
  expect(r).toEqual({ clip: '', camadas: 0, botao: 'false' });
});

test('camada do painel só gera aviso e nunca é desligada; mesma imagem avisa', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => toggleCamadaVeg('mapbiomas', true));
  await page.click('.cmp-abrir');
  await expect(page.locator('.cmp-avisos')).toContainText('MapBiomas');
  expect(await page.evaluate(() => mapaL.hasLayer(VEG_LAYERS.mapbiomas.layer))).toBe(true);
  // usuário desliga no painel → o aviso some sozinho
  await page.evaluate(() => toggleCamadaVeg('mapbiomas', false));
  await expect(page.locator('.cmp-avisos')).not.toContainText('MapBiomas');
  // mesma imagem dos dois lados
  const esq = await page.locator('[data-cmp-valor="esq"]').inputValue();
  await page.selectOption('[data-cmp-valor="dir"]', esq);
  await expect(page.locator('.cmp-avisos')).toContainText('Mesma imagem');
  // sair não religa nem desliga nada do painel
  await page.evaluate(() => toggleCamadaVeg('mapbiomas', true));
  await page.click('[data-cmp-acao="sair"]');
  expect(await page.evaluate(() => mapaL.hasLayer(VEG_LAYERS.mapbiomas.layer))).toBe(true);
});

test('abre no Sentinel, no MAIOR intervalo; PRODES por ano; a imagem fica entre a base e os vetores', async ({ page }) => {
  await abrir(page);
  await page.click('.cmp-abrir');
  await expect(page.locator('[data-cmp-fonte="esq"]')).toHaveValue('sentinel');
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue('ano:2017');
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue(`ano:${ULTIMA_SECA}`);
  await expect(page.locator('.cmp-tag-dir')).toHaveText(`Sentinel-2 · seca ${ULTIMA_SECA}`);
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('a cena menos nublada');
  await page.selectOption('[data-cmp-fonte="esq"]', 'prodes');
  // PRODES abre no ACUMULADO (é o que mostra mudança entre dois anos)
  await expect(page.locator('[data-cmp-status="esq"]')).toContainText('desmatado até o ano');
  const wms = await page.evaluate(() => _cmp.lados.esq.layer.wmsParams);
  expect(wms.CQL_FILTER).toMatch(/^INCLUDE;year<=\d{4}$/);
  expect(wms.layers.split(',')).toHaveLength(2);
  const anoSo = await page.evaluate(() => _cmp.prodesAnos[0]);
  await page.selectOption('[data-cmp-valor="esq"]', `ano:${anoSo}`);
  expect(await page.evaluate(() => _cmp.lados.esq.layer.wmsParams.CQL_FILTER)).toBe(`year=${anoSo}`);
  await expect(page.locator('[data-cmp-status="esq"]')).toContainText('aproxime o zoom');
  // painel por cima dos controles do Leaflet (legenda, informações) — senão fica coberto
  const zp = await page.evaluate(() => [getComputedStyle(document.querySelector('.cmp-painel')).zIndex, getComputedStyle(document.querySelector('.leaflet-bottom')).zIndex].map(Number));
  expect(zp[0]).toBeGreaterThan(zp[1]);
  // a imagem fica acima do tilePane e abaixo das camadas vetoriais
  const z = await page.evaluate(() => [mapaL.getPane('tilePane'), mapaL.getPane('cmpEsquerda'), mapaL.getPane('overlayPane')].map(p => Number(getComputedStyle(p).zIndex)));
  expect(z[0]).toBeLessThan(z[1]);
  expect(z[1]).toBeLessThan(z[2]);
});

test('no imersivo funciona e Esc sai da comparação sem sair da tela cheia; imprimir encerra', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => toggleTelaCheia());
  await page.waitForFunction(() => _mapaImersivo === true);
  await page.click('.cmp-abrir');
  await expect(page.locator('.cmp-painel')).toBeVisible();
  await expect(page.locator('.cmp-pega')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cmp-painel')).toHaveCount(0);
  expect(await page.evaluate(() => _mapaImersivo)).toBe(true);
  await page.click('.cmp-abrir');
  await expect(page.locator('.cmp-painel')).toBeVisible();
  await page.evaluate(() => { try { CART.imprimir('t') } catch (_) {} });
  await expect(page.locator('.cmp-painel')).toHaveCount(0);
});

test('Sentinel sem resposta: diz o motivo e abre no mosaico do INPE; PRODES compara o acumulado', async ({ page }) => {
  await abrir(page, { semPlanet: true, s2Motivo: 'acervo-http-503' });
  await limparVetores(page);
  await page.click('.cmp-abrir');
  await expect(page.locator('[data-cmp-fonte="dir"] option[value="sentinel"]')).toContainText('fora do ar');
  await expect(page.locator('[data-cmp-fonte="dir"] option[value="planet"]')).toHaveCount(0);
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue('2000');
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue(String(HOJE.getFullYear() - 1));   // o deste ano ainda não saiu
  await expect(page.locator('.cmp-tag-esq')).toHaveText('INPE · mosaico 2000');
  await expect(page.locator('.cmp-avisos')).toContainText('cores do mosaico do INPE mudam');
  await esperarTiles(page);
  // a mesma fonte escolhida nos dois lados vai para as pontas da série, nunca a mesma imagem
  await page.selectOption('[data-cmp-fonte="esq"]', 'prodes');
  await page.selectOption('[data-cmp-fonte="esq"]', 'inpe');
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue('2000');
  const wmsI = await page.evaluate(() => _cmp.lados.esq.layer.wmsParams);
  expect(wmsI.time).toBe('2000-01-01T00:00:00.000Z');
  await page.click('[data-cmp-passo="esq"][data-dir="-1"]');
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue('2001');
  await page.selectOption('[data-cmp-fonte="dir"]', 'sentinel');
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('fora do ar');
  await expect(page.locator('.cmp-avisos')).toContainText('acervo-http-503');
  const anos = await page.evaluate(() => _cmp.prodesAnos);
  // dois lados "só o ano": o aviso explica por que não parece mudar
  for (const [lado, a] of [['dir', anos[0]], ['esq', anos[3]]]) {
    await page.selectOption(`[data-cmp-fonte="${lado}"]`, 'prodes');
    await expect(page.locator(`[data-cmp-valor="${lado}"]`)).toHaveValue(`ate:${anos[0]}`);
    await page.selectOption(`[data-cmp-valor="${lado}"]`, `ano:${a}`);
  }
  await expect(page.locator('.cmp-avisos')).toContainText('Desmatado até');
});

test('sem Sentinel nem INPE: abre no MapBiomas no MAIOR intervalo (1º ano × último), todos os anos e passo ‹ ›', async ({ page }) => {
  const pedidos = [];
  await abrir(page, { semPlanet: true, s2Motivo: 'rede', inpeFora: true, pedidos });
  await page.click('.cmp-abrir');
  const leg = await page.evaluate(async () => (await fetch('/data/mapbiomas-col11-legenda.json')).json());
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue(String(leg.ano_min));
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue(String(leg.ano_max));
  expect(await page.locator('[data-cmp-valor="esq"] option').count()).toBe(leg.ano_max - leg.ano_min + 1);
  await expect(page.locator('.cmp-tag-esq')).toHaveText(`MapBiomas · ${leg.ano_min}`);
  await esperarTiles(page);
  // cada lado pede o ANO dele ao servidor
  expect(pedidos.some(p => p.includes('svc=tile') && p.includes(`ano=${leg.ano_min}`))).toBe(true);
  expect(pedidos.some(p => p.includes('svc=tile') && p.includes(`ano=${leg.ano_max}`))).toBe(true);
  // passo: › desabilitado no último ano; ‹ volta um ano; ‹ no 1º ano desabilitado
  await expect(page.locator('[data-cmp-passo="dir"][data-dir="-1"]')).toBeDisabled();
  await page.click('[data-cmp-passo="dir"][data-dir="1"]');
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue(String(leg.ano_max - 1));
  await expect(page.locator('[data-cmp-passo="esq"][data-dir="1"]')).toBeDisabled();
  // legenda com as classes oficiais, nas cores do arquivo único
  await page.click('.cmp-legenda summary');
  await expect(page.locator('.cmp-legenda')).toContainText('Formação Florestal');
  await expect(page.locator('.cmp-legenda')).toContainText('Pastagem');
  const cor = await page.locator('.cmp-leg-i', { hasText: 'Pastagem' }).locator('.cmp-leg-c').evaluate(e => getComputedStyle(e).backgroundColor);
  expect(cor).toBe('rgb(237, 222, 142)');
  await expect(page.locator('[data-cmp-status="esq"]')).toContainText('classificação, não foto');
});

test('Wayback: lista TODAS as versões, as fotos novas da área com data de captura; passo anda entre fotos novas', async ({ page }) => {
  const pedidos = [];
  await abrir(page, { semPlanet: true, s2Motivo: 'rede', pedidos });
  await page.click('.cmp-abrir');
  await page.selectOption('[data-cmp-fonte="dir"]', 'wayback');
  await expect(page.locator('[data-cmp-valor="dir"] optgroup[label="Foto nova nesta área (centro do mapa)"] option')).toHaveCount(3);
  await expect(page.locator('[data-cmp-valor="dir"] optgroup[label="Todas as versões publicadas"] option')).toHaveCount(WB_VERSOES.length);
  // mudanças pedidas para o CENTRO do mapa
  const c = await page.evaluate(() => mapaL.getCenter());
  const ped = pedidos.find(p => p.includes('op=mudancas'));
  expect(ped).toContain(`lat=${c.lat.toFixed(5)}`);
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue('500');
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('Foto capturada em 02/08/2024');
  await expect(page.locator('.cmp-tag-dir')).toHaveText('Esri · foto 02/08/2024');
  // ‹ pula para a próxima foto DIFERENTE (400 — a 300 republica a mesma foto e não aparece de novo)
  await page.click('[data-cmp-passo="dir"][data-dir="1"]');
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue('400');
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('Foto capturada em 11/07/2020');
  await page.click('[data-cmp-passo="dir"][data-dir="1"]');
  await expect(page.locator('[data-cmp-valor="dir"]')).toHaveValue('100');
  await page.click('[data-cmp-passo="dir"][data-dir="-1"]');
  // tile direto da Esri, na versão escolhida
  await page.waitForFunction(() => [...document.querySelectorAll('.leaflet-cmpDireita-pane img')].some(i => i.src.includes('/tile/400/')));
  // duas versões com a MESMA foto nesta área → aviso
  await page.selectOption('[data-cmp-fonte="esq"]', 'wayback');
  await page.selectOption('[data-cmp-valor="esq"]', '300');   // a 300 tem a mesma captura da 400
  await expect(page.locator('.cmp-avisos')).toContainText('MESMA foto');
});

test('Google: só a foto atual, e a tela diz que não há data antiga', async ({ page }) => {
  await abrir(page, { semPlanet: true, s2Motivo: 'rede' });
  await page.route('**/mt*.google.com/**', r => r.fulfill({ body: PNG_S2, contentType: 'image/png' }));
  await page.click('.cmp-abrir');
  await page.selectOption('[data-cmp-fonte="dir"]', 'google');
  await expect(page.locator('[data-cmp-valor="dir"] option')).toHaveCount(1);
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('Esri Wayback');
  await expect(page.locator('[data-cmp-passo="dir"][data-dir="1"]')).toBeDisabled();
  await page.waitForFunction(() => _cmp.lados.dir.layer && _cmp.lados.dir.layer._url.includes('lyrs=s'));
});

test('Sentinel: lista todas as cenas por ano, com nuvem; ‹ › pula a muito nublada; mapa mudou de lugar busca de novo', async ({ page }) => {
  const pedidos = [];
  await abrir(page, { pedidos });
  await page.click('.cmp-abrir');
  const val = page.locator('[data-cmp-valor="dir"]');
  await expect(val.locator('option[value^="data:"]')).toHaveCount(S2_DATAS.length);
  await expect(val.locator('optgroup[label="Cenas de 2018 no centro do mapa"] option')).toHaveCount(1);
  await expect(val.locator('option[value="data:2026-08-31"]')).toContainText('nuvens 88%');
  await expect(val.locator('option[value="data:2026-08-21"]')).toContainText('parte da área');
  await val.selectOption('data:2026-09-10');
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('nuvens 4%');
  await page.click('[data-cmp-passo="dir"][data-dir="1"]');
  await expect(val).toHaveValue('data:2026-08-21');                 // a de 31/08, com 88%, fica na lista mas o passo pula
  await page.waitForFunction(() => _cmp.lados.dir.layer._url.includes('data=2026-08-21'));
  // a consulta pede a série inteira, numa caixa pequena em volta do centro
  const cx = pedidos.filter(p => p.startsWith('/api/sentinel?bbox'));
  expect(cx).toHaveLength(1);
  expect(cx[0]).toContain('desde=2017-01-01');
  const b = decodeURIComponent(/bbox=([^&]+)/.exec(cx[0])[1]).split(',').map(Number);
  expect(b[2] - b[0]).toBeLessThanOrEqual(0.801);
  // perto dali não pergunta de novo; longe, sim, e a cena escolhida não se perde
  await page.evaluate(() => { mapaL.setView([-7.6, -72.7], 11, { animate: false }) });
  await expect.poll(() => pedidos.filter(p => p.startsWith('/api/sentinel?bbox')).length).toBe(2);
  await expect(val).toHaveValue('data:2026-08-21');
});

test('MapBiomas fechado pela fonte: marcado, com o motivo, e o painel do mapa também avisa', async ({ page }) => {
  await abrir(page, { mbFora: true });
  await page.click('.cmp-abrir');
  await expect(page.locator('[data-cmp-fonte="dir"] option[value="mapbiomas"]')).toContainText('fora do ar');
  await page.selectOption('[data-cmp-fonte="dir"]', 'mapbiomas');
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('fora do ar');
  await expect(page.locator('.cmp-avisos')).toContainText('fechou o acesso público');
  await expect(page.locator('.cmp-tag-dir')).toHaveText('MapBiomas · sem imagem');   // nunca o nome dela sobre a foto do mapa base
  await page.click('[data-cmp-acao="sair"]');
  await page.evaluate(() => { wgAbrirTema('veg') });
  await expect(page.locator('#veg-mapbiomas-aviso')).toContainText('fechou o acesso público');
});

test('fonte lenta não segura a abertura; painel sem Planet não mostra o bloco vazio', async ({ page }) => {
  await abrir(page, { semPlanet: true, inpeEspera: 4000 });
  await page.click('.cmp-abrir');
  await expect(page.locator('.cmp-painel')).toBeVisible({ timeout: 2500 });
  await page.selectOption('[data-cmp-fonte="esq"]', 'inpe');
  await expect(page.locator('[data-cmp-status="esq"]')).toContainText('Buscando as datas');
  await expect(page.locator('[data-cmp-valor="esq"]')).toHaveValue(String(HOJE.getFullYear() - 1), { timeout: 9000 });
  await page.click('[data-cmp-acao="sair"]');
  await page.evaluate(() => { wgAbrirTema('veg') });
  await expect(page.locator('#sentinel-data')).toHaveValue('2026-09-10');
  await expect(page.locator('#veg-planet-bloco')).toBeHidden();
});

test('Wayback: a lista aparece antes das datas das fotos, que chegam depois', async ({ page }) => {
  await abrir(page, { capturaEspera: 1500 });
  await page.click('.cmp-abrir');
  await page.selectOption('[data-cmp-fonte="dir"]', 'wayback');
  const novas = page.locator('[data-cmp-valor="dir"] optgroup[label="Foto nova nesta área (centro do mapa)"] option');
  await expect(novas).toHaveCount(4);                               // ainda sem saber que duas são a mesma foto
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('Buscando quando cada foto foi tirada');
  await expect(novas).toHaveCount(3, { timeout: 9000 });
  await expect(page.locator('[data-cmp-status="dir"]')).toContainText('Foto capturada em 02/08/2024');
});
