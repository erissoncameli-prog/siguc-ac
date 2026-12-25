// ── Mapa das UCs · moldura WebGIS (etapa 1, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/mapa-webgis.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html), mesmo stub de tests/mapa-areas-aparencia.test.js.
// Substitui tests/mapa-barra-camadas.test.js (a faixa de abas no topo do mapa virou o
// Catálogo da gaveta). Trava: o mapa ocupa a área toda; trilho e gaveta por cima; os
// controles do Leaflet andam com a gaveta; celular com trilho embaixo e folha de baixo;
// tema abre na gaveta e "Catálogo" volta; clicar no mapa não fecha o tema; camadas ativas
// (esconder, ordem, opacidade); busca (UC, coordenada em graus e UTM, código do CAR);
// barra de status (escala que se digita); ferramentas; sem emoji na moldura.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page, largura = 1366, altura = 768) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  await page.route('**/cdn.jsdelivr.net/**', r => r.abort());
  await page.route('**/*.tile.openstreetmap.org/**', r => r.abort());
  await page.route('**/mt*.google.com/**', r => r.abort());
  await page.route('**/server.arcgisonline.com/**', r => r.abort());
  await page.route('**/geoservicos.ibge.gov.br/**', r => r.abort());
  await page.route('**/unpkg.com/**', r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof wgMontar === 'function');
  await page.evaluate(() => {
    appState.perfil = 'super_admin'; appState.usuario = { id: 'u1', nome_completo: 'Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    iniciarMapa();
  });
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer);
}

const caixa = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } }, sel);

for (const [largura, altura] of [[1366, 768], [768, 1000], [390, 844]]) {
  for (const imersivo of [false, true]) {
    test(`${largura}px ${imersivo ? 'tela cheia' : 'normal'}: mapa na área toda, trilho e gaveta por cima, sem rolagem lateral`, async ({ page }) => {
      await abrir(page, largura, altura);
      if (imersivo) { await page.evaluate(() => entrarTelaCheia()); await page.waitForTimeout(400); }
      const wg = await caixa(page, '#wg'), mapa = await caixa(page, '#mapa'), tri = await caixa(page, '.wg-trilho');
      expect(Math.abs(mapa.w - wg.w), 'mapa com a largura da área').toBeLessThan(1.5);
      expect(Math.abs(mapa.h - wg.h), 'mapa com a altura da área').toBeLessThan(1.5);
      expect(tri && tri.w > 0, 'trilho visível').toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), 'página sem rolagem lateral').toBe(false);
      const celular = largura <= 768;
      if (!celular) {
        // no computador a gaveta nasce aberta no Catálogo, com os temas um embaixo do outro
        await expect(page.locator('#wg-gaveta')).toBeVisible();
        const xs = await page.evaluate(() => [...document.querySelectorAll('.mlb-tab')].map(t => Math.round(t.getBoundingClientRect().left)));
        expect(new Set(xs).size, 'temas numa coluna').toBe(1);
        // os controles do Leaflet ficam à direita da gaveta, não por baixo dela
        const gav = await caixa(page, '#wg-gaveta'), zoom = await caixa(page, '.leaflet-control-zoom');
        expect(zoom.l, 'zoom à direita da gaveta').toBeGreaterThanOrEqual(gav.r);
      } else {
        // no celular: gaveta fechada, trilho embaixo; o Catálogo abre como folha de baixo
        await expect(page.locator('#wg-gaveta')).toBeHidden();
        expect(Math.abs(tri.b - wg.b), 'trilho colado embaixo').toBeLessThan(1.5);
        await page.click('.wg-trilho [data-wg="catalogo"]');
        const gav = await caixa(page, '#wg-gaveta');
        expect(gav.b, 'folha acima do trilho').toBeLessThanOrEqual(tri.t + 1);
        expect(gav.l).toBeGreaterThanOrEqual(-0.5);
        expect(gav.r).toBeLessThanOrEqual(largura + 0.5);
      }
    });
  }
}

test('tema abre na gaveta, "Catálogo" volta à lista e clicar no mapa não fecha o tema', async ({ page }) => {
  await abrir(page);
  await page.click('#mlb-btn-acre');
  await expect(page.locator('#mlb-dropdown')).toBeVisible();
  await expect(page.locator('#mlb-btn-veg')).toBeHidden();
  await expect(page.locator('#wg-cat-filtro')).toBeHidden();
  const gav = await caixa(page, '#wg-gaveta'), dd = await caixa(page, '#mlb-dropdown');
  expect(dd.l).toBeGreaterThanOrEqual(gav.l - 0.5);
  expect(dd.r).toBeLessThanOrEqual(gav.r + 0.5);
  // clique no mapa (fora da gaveta): o painel do tema continua aberto
  const m = await caixa(page, '#mapa');
  await page.mouse.click(m.r - 200, m.b - 200);
  await expect(page.locator('#mlb-dropdown')).toBeVisible();
  await page.click('#mlb-dropdown .mlb-close');
  await expect(page.locator('#mlb-dropdown')).toBeHidden();
  await expect(page.locator('#mlb-btn-veg')).toBeVisible();
  // o atalho Alertas do trilho abre o tema certo e marca o botão
  await page.click('.wg-trilho [data-wg="tema:alertas"]');
  await expect(page.locator('#alertas-toggle')).toBeAttached();
  await expect(page.locator('.wg-trilho [data-wg="tema:alertas"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.wg-trilho [data-wg="catalogo"]')).toHaveAttribute('aria-pressed', 'false');
});

test('procurar tema no catálogo filtra a lista e os grupos', async ({ page }) => {
  await abrir(page);
  await page.fill('#wg-cat-filtro', 'zoneamento');
  await expect(page.locator('#mlb-btn-zee')).toBeVisible();
  await expect(page.locator('#mlb-btn-car')).toBeHidden();
  expect(await page.locator('.wg-cat-grupo:visible').count()).toBe(1);
  await page.fill('#wg-cat-filtro', '');
  expect(await page.locator('.mlb-tab:visible').count()).toBe(12);
});

test('camadas ativas: esconder, mudar a ordem (lembrada) e opacidade da imagem', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => MapaCatalogo.ligar('veg:hidrografia', true));
  await page.click('.wg-trilho [data-wg="ativas"]');
  await expect(page.locator('.wg-cam[data-id="uc"]')).toBeVisible();
  await expect(page.locator('#wg-n-ativas')).toHaveText(/\d/);
  // a ordem inicial segue o desenho: imagem por baixo dos desenhos
  const ordem = () => page.evaluate(() => [...document.querySelectorAll('#wg-ativas .wg-cam')].map(li => li.dataset.id));
  const o1 = await ordem();
  expect(o1.indexOf('veg:hidrografia')).toBe(o1.length - 1);
  // esconder pelo olho desliga a camada, mas o cartão fica
  await page.click('.wg-cam[data-id="uc"] [data-acao="olho"]');
  await page.waitForFunction(() => !MapaCatalogo.ligada('uc'));
  await expect(page.locator('.wg-cam[data-id="uc"]')).toHaveClass(/oculta/);
  await page.click('.wg-cam[data-id="uc"] [data-acao="olho"]');
  await page.waitForFunction(() => MapaCatalogo.ligada('uc'));
  // descer a UC: muda a lista e fica guardado
  const antes = await ordem();
  await page.click('.wg-cam[data-id="uc"] [data-acao="descer"]');
  const depois = await ordem();
  expect(depois.indexOf('uc')).toBe(antes.indexOf('uc') + 1);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('siguc_mapa_ordem'))).slice(0, depois.length)).toEqual(depois);
  // opacidade da imagem pela barra do cartão
  const r = page.locator('.wg-cam[data-id="veg:hidrografia"] input[data-acao="opacidade"]');
  // a lista é redesenhada quando outra camada termina de carregar: se o cartão foi trocado no meio,
  // o evento cai num elemento que saiu da página — tenta de novo no cartão atual
  await expect.poll(async () => {
    await r.evaluate(e => { e.value = '30'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    return page.evaluate(() => VEG_LAYERS.hidrografia.layer.options.opacity)
  }, { timeout: 5000 }).toBeCloseTo(0.3, 2);
  // tirar da lista desliga a camada
  await page.click('.wg-cam[data-id="veg:hidrografia"] [data-acao="remover"]');
  await page.waitForFunction(() => !MapaCatalogo.ligada('veg:hidrografia'));
  await expect(page.locator('.wg-cam[data-id="veg:hidrografia"]')).toHaveCount(0);
});

test('busca: UC pelo nome, coordenada em graus e em UTM, código do CAR', async ({ page }) => {
  await abrir(page);
  await page.click('#wg-busca');
  // a ligadura "ﬂ" do arquivo ("Aﬂuente") não impede achar digitando "afluente"
  await page.keyboard.type('afluente');
  await expect(page.locator('#wg-busca-res li').first()).toContainText('Aﬂuente');
  await page.fill('#wg-busca', 'chandles');
  await expect(page.locator('#wg-busca-res li').first()).toContainText('Unidade de Conservação');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => _wg.destaque && mapaL.getZoom() > 7);
  // coordenada em graus (vírgula decimal)
  await page.fill('#wg-busca', '-9,97 -67,81');
  await expect(page.locator('#wg-busca-res li').first()).toContainText('Coordenada');
  // UTM sem zona: escolhe a que cai no Acre
  expect(await page.evaluate(() => { const c = wgLerCoordenada('629412 8898210'); return c.length >= 1 && c.every(x => x.lng > -74.5 && x.lng < -65.5) })).toBe(true)
  await page.fill('#wg-busca', '19L 629412 8898210');
  await expect(page.locator('#wg-busca-res li').first()).toContainText('UTM 19S');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => mapaL.getZoom() >= 15);
  // código do CAR vira busca no SICAR
  await page.fill('#wg-busca', 'AC-1200104-' + 'A'.repeat(32));
  await expect(page.locator('#wg-busca-res li').first()).toContainText('Imóvel do CAR');
});

test('barra de status: coordenada do cursor e escala que se digita', async ({ page }) => {
  await abrir(page);
  const m = await caixa(page, '#mapa');
  await page.mouse.move(m.r - 300, m.t + 300);
  await expect(page.locator('#wg-st-graus')).toContainText('°');
  await expect(page.locator('#wg-st-utm')).toContainText('UTM');
  const z0 = await page.evaluate(() => mapaL.getZoom());
  await page.fill('#wg-escala', '100.000');
  await page.press('#wg-escala', 'Enter');
  await page.waitForFunction(z => mapaL.getZoom() > z, z0);
  await expect(page.locator('#wg-st-utm')).toBeVisible();
  expect(await page.locator('.wg-status').innerText()).toContain('SIRGAS 2000');
});

test('ferramentas acionam a medição e a tela cheia; tela cheia troca o rótulo do botão', async ({ page }) => {
  await abrir(page);
  await page.click('.wg-trilho [data-wg="ferramentas"]');
  await page.click('.wg-ferr[data-ferr="dist"]');
  expect(await page.evaluate(() => medFerramentaAtiva())).toBe('dist');
  await page.evaluate(() => medDesativar());
  await page.click('#btn-tela-cheia');
  await expect(page.locator('.mapa-wrapper')).toHaveClass(/imersivo/);
  await expect(page.locator('#btn-tela-cheia')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#btn-tela-cheia');
  await expect(page.locator('.mapa-wrapper')).not.toHaveClass(/imersivo/);
});

test('moldura sem emoji: temas, títulos dos painéis, trilho e mapa base com ícone SVG', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => [...document.querySelectorAll('.mlb-tab, .wg-trilho button, .wg-ferr')].map(t => ({ svg: !!t.querySelector('svg.bico'), emoji: /\p{Extended_Pictographic}/u.test(t.textContent) })));
  expect(r.length).toBe(12 + 6 + 12);   // 12 temas, 6 no trilho (Analisar entrou na etapa 7), 12 ferramentas
  for (const t of r) { expect(t.svg).toBe(true); expect(t.emoji).toBe(false); }
  for (const id of ['areas', 'veg', 'car', 'mun', 'acre', 'alertas', 'asv', 'brigadas', 'hidro', 'projetos']) {
    await page.click(`#mlb-btn-${id}`);
    const t = await page.locator('#mlb-dropdown .mlb-dropdown-title').innerText();
    expect(/\p{Extended_Pictographic}/u.test(t), `título do painel ${id}`).toBe(false);
    await page.click('#mlb-dropdown .mlb-close');
  }
  expect(/\p{Extended_Pictographic}/u.test(await page.locator('.bmg-header-title').innerText())).toBe(false);
});
