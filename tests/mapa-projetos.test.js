// ── Mapa das UCs · projetos de acompanhamento (WebGIS, etapa 3, docs/mapa-ucs/plano-webgis.md) ──
// Executar: npx playwright test tests/mapa-projetos.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// Página REAL (pages/mapa.html) com o stub de tests/mapa-dados.test.js e um banco falso em memória para as
// RPCs projeto_* (a regra de acesso de verdade é testada no banco: supabase/tests/mapa/10_projetos.sql).
// Trava: lista com filtros Meus/Comigo/Do setor e procura sem acento; criar projeto pela janela (acima do
// mapa); desenhar área com o Geoman guardado em js/vendor (sem internet) e gravar pela RPC; "Neste ponto"
// calado enquanto desenha; "Guardar no projeto" a partir do "Neste ponto"; botões só para quem pode;
// título antigo com emoji sai limpo; Esc cancela o desenho.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page, largura = 1366, altura = 768, opts = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  for (const h of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'server.arcgisonline.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof pjMontar === 'function');
  await page.evaluate((perm) => {
    appState.perfil = 'tecnico'; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    window.sigucConfirmar = async () => true;
    // ── banco falso: só o que a tela chama ──
    const agora = () => new Date().toISOString()
    const B = window._B = { chamadas: [], projetos: [
      { id: 'p1', titulo: 'Análise do desmatamento no Antimary', tipo: 'verificacao_campo', status: 'em_analise', visibilidade: 'setor', relacao: 'meu', papel: 'dono', pode_editar: true, pode_gerir: true, segue: false, dono_nome: 'Ana Teste', unidade_sigla: 'DEUC', n_itens: 0, n_diario: 0, criado_por: 'u1', criado_em: agora(), atualizado_em: agora() },
      { id: 'p2', titulo: '\u{1F525} Verificação queimada — Rio Gregório — 2026-08-09', tipo: 'verificacao_campo', status: 'rascunho', visibilidade: 'setor', relacao: 'comigo', papel: perm.papel || 'leitor', pode_editar: perm.papel === 'editor', pode_gerir: false, segue: true, dono_nome: 'Bruno', unidade_sigla: 'DIMA', n_itens: 0, n_diario: 2, criado_por: 'u2', criado_em: agora(), atualizado_em: agora() },
      { id: 'p3', titulo: 'Ugai do Chandless', tipo: 'outro', status: 'concluido', visibilidade: 'setor', relacao: 'setor', papel: null, pode_editar: false, pode_gerir: false, segue: false, dono_nome: 'Carla', unidade_sigla: 'DEUC', n_itens: 0, n_diario: 0, criado_por: 'u3', criado_em: agora(), atualizado_em: agora() },
    ], itens: [], diario: [] }
    const det = id => {
      const p = B.projetos.find(x => x.id === id)
      return { projeto: { ...p, dono_nome: p.dono_nome, vista: p.vista || null }, permissoes: { editar: p.pode_editar, gerir: p.pode_gerir }, segue: p.segue, n_seguidores: 0,
        pessoas: [], itens: B.itens.filter(i => i.projeto_id === id && i.ativo !== false), diario: B.diario.filter(d => d.projeto_id === id), eventos: [] }
    }
    const rpc = async (fn, a) => {
      B.chamadas.push({ fn, a: JSON.parse(JSON.stringify(a || {})) })
      if (fn === 'projetos_listar') return { data: B.projetos.map(p => ({ ...p, n_itens: B.itens.filter(i => i.projeto_id === p.id).length })), error: null }
      if (fn === 'projeto_detalhe') return { data: det(a.p_projeto), error: null }
      if (fn === 'projetos_itens_mapa') return { data: B.itens.map(i => { const p = B.projetos.find(x => x.id === i.projeto_id); return { projeto_id: p.id, item_id: i.id, titulo: p.titulo, status: p.status, tipo_item: i.tipo, nome: i.nome, cor: i.cor, medida_ha: 1, medida_m: null, geojson: JSON.stringify(i.geometria) } }), error: null }
      if (fn === 'projeto_salvar') {
        if (a.p_projeto) { Object.assign(B.projetos.find(x => x.id === a.p_projeto), a.p_dados); return { data: a.p_projeto, error: null } }
        const id = 'n' + B.projetos.length
        B.projetos.unshift({ id, ...a.p_dados, relacao: 'meu', papel: 'dono', pode_editar: true, pode_gerir: true, segue: false, dono_nome: 'Ana Teste', unidade_sigla: 'DEUC', n_diario: 0, criado_por: 'u1', criado_em: agora(), atualizado_em: agora() })
        return { data: id, error: null }
      }
      if (fn === 'projeto_item_salvar') {
        const id = a.p_item.id || 'i' + B.itens.length
        B.itens.push({ id, projeto_id: a.p_projeto, ...a.p_item, id, ativo: true })
        return { data: id, error: null }
      }
      if (fn === 'projeto_diario_anotar') { B.diario.unshift({ id: 'd' + B.diario.length, projeto_id: a.p_projeto, item_id: a.p_item, texto: a.p_texto, autor_nome: 'Ana Teste', criado_em: agora() }); return { data: 'd', error: null } }
      if (fn === 'projeto_seguir') { B.projetos.find(x => x.id === a.p_projeto).segue = a.p_segue; return { data: null, error: null } }
      return { data: null, error: null }
    }
    db = { rpc, from: () => { const q = new Proxy({}, { get: (t, k) => k === 'then' ? r => r({ data: [], error: null }) : () => q }); return q } }
    iniciarMapa();
    carregarProjetos();
  }, opts);
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
}

const chamadas = (page, fn) => page.evaluate(f => _B.chamadas.filter(c => c.fn === f), fn);

test('lista: filtros Meus/Comigo/Do setor, procura sem acento e título sem emoji', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => wgAbrirTema('projetos'));
  await expect(page.locator('#pj-raiz .pj-cartao')).toHaveCount(3);
  // título antigo gerado com emoji aparece limpo
  const titulos = await page.locator('#pj-raiz .pj-cartao-tit').allTextContents();
  expect(titulos.join('|')).toContain('Verificação queimada — Rio Gregório');
  expect(titulos.join('|')).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  await page.click('#pj-raiz [data-pj="filtro"][data-v="comigo"]');
  await expect(page.locator('#pj-raiz .pj-cartao')).toHaveCount(1);
  await expect(page.locator('#pj-raiz [data-v="comigo"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#pj-raiz [data-pj="filtro"][data-v="todos"]');
  await page.fill('#pj-raiz [data-pj-in="busca"]', 'analise antimary');
  await expect(page.locator('#pj-raiz .pj-cartao')).toHaveCount(1);
  await expect(page.locator('#pj-raiz .pj-cartao-tit')).toHaveText('Análise do desmatamento no Antimary');
});

test('novo projeto: janela acima do mapa, grava pela RPC e abre o detalhe', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => wgAbrirTema('projetos'));
  await page.click('#pj-raiz [data-pj="novo"]');
  const jan = page.locator('.pj-ov');
  await expect(jan).toBeVisible();
  expect(await jan.evaluate(e => +getComputedStyle(e).zIndex), 'janela acima do mapa em tela cheia (300)').toBeGreaterThan(300);
  await page.fill('#pj-f-titulo', 'Acompanhar ramal novo');
  await page.check('input[name="pj-f-vis"][value="pessoas"]');
  await page.click('.pj-ov [data-pj-ok]');
  await expect(jan).toHaveCount(0);
  const c = await chamadas(page, 'projeto_salvar');
  expect(c[0].a.p_projeto).toBeNull();
  expect(c[0].a.p_dados).toMatchObject({ titulo: 'Acompanhar ramal novo', visibilidade: 'pessoas', status: 'rascunho' });
  await expect(page.locator('#pj-raiz .pj-titulo')).toHaveText('Acompanhar ramal novo');
  await expect(page.locator('#pj-raiz [data-pj="desenhar"]')).toHaveCount(3);
});

test('título vazio não grava', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { pjNovo() });  // não espera a janela fechar
  await page.click('.pj-ov [data-pj-ok]');
  await expect(page.locator('.pj-ov')).toBeVisible();
  expect(await chamadas(page, 'projeto_salvar')).toHaveLength(0);
});

test('desenhar área com o Geoman: o "Neste ponto" fica calado e o item vai para a RPC', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => pjAbrir('p1'));
  await expect(page.locator('#pj-raiz .pj-titulo')).toHaveText('Análise do desmatamento no Antimary');
  // desenha DENTRO de uma UC: sem a trava, o clique do desenho abriria o "Neste ponto" da UC
  await page.evaluate(() => { const c = turf.pointOnFeature(_ucLayer.getLayers()[0].feature).geometry.coordinates; mapaL.setView([c[1], c[0]], 13, { animate: false }) });
  await page.click('#pj-raiz [data-pj="desenhar"][data-v="area"]');
  await expect(page.locator('#pj-barra-desenho')).toBeVisible();
  // o Geoman veio de js/vendor (a internet está bloqueada no teste)
  expect(await page.evaluate(() => !!(window.L && L.PM && mapaL.pm))).toBe(true);
  expect(await page.evaluate(() => pjDesenhando())).toBe(true);
  const box = await page.evaluate(() => { const r = mapaL.getContainer().getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  const pts = [[-60, -40], [60, -40], [60, 40], [-60, 40]].map(([dx, dy]) => ({ x: box.x + dx, y: box.y + dy }));
  for (const p of pts) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(80); }
  await page.mouse.click(pts[0].x, pts[0].y);
  await expect(page.locator('.pj-ov')).toBeVisible();
  // enquanto desenhava, o clique não abriu o painel "Neste ponto"
  await expect(page.locator('#wg-detalhes')).toBeHidden();
  await page.fill('#pj-i-nome', 'Área do ramal');
  await page.click('.pj-ov [data-pj-ok]');
  await expect(page.locator('.pj-ov')).toHaveCount(0);
  const c = await chamadas(page, 'projeto_item_salvar');
  expect(c).toHaveLength(1);
  expect(c[0].a.p_projeto).toBe('p1');
  expect(c[0].a.p_item.tipo).toBe('area');
  expect(c[0].a.p_item.nome).toBe('Área do ramal');
  expect(c[0].a.p_item.geometria.type).toBe('Polygon');
  expect(c[0].a.p_item.geometria.coordinates[0].length).toBe(5);
  await expect(page.locator('#pj-raiz .pj-item-nome')).toHaveText('Área do ramal');
  expect(await page.evaluate(() => pjDesenhando())).toBe(false);
  // o item entra na camada do mapa
  await page.waitForFunction(() => _projetosLayer.getLayers().length === 1);
});

test('Esc cancela o desenho sem gravar', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => pjAbrir('p1'));
  await page.click('#pj-raiz [data-pj="desenhar"][data-v="ponto"]');
  await expect(page.locator('#pj-barra-desenho')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pj-barra-desenho')).toHaveCount(0);
  expect(await page.evaluate(() => pjDesenhando())).toBe(false);
  expect(await chamadas(page, 'projeto_item_salvar')).toHaveLength(0);
});

test('Guardar no projeto pelo "Neste ponto": vira feição com a origem', async ({ page }) => {
  await abrir(page);
  const alvo = await page.evaluate(() => { const f = _ucLayer.getLayers()[0].feature; const c = turf.pointOnFeature(f).geometry.coordinates; return { lat: c[1], lng: c[0], nome: f.properties.nome } });
  await page.evaluate(([la, ln]) => { wgFechar(); mapaL.setView([la, ln], 11, { animate: false }) }, [alvo.lat, alvo.lng]);
  await page.waitForTimeout(250);
  const p = await page.evaluate(([la, ln]) => { const r = mapaL.getContainer().getBoundingClientRect(), q = mapaL.latLngToContainerPoint([la, ln]); return { x: r.left + q.x, y: r.top + q.y } }, [alvo.lat, alvo.lng]);
  await page.mouse.click(p.x, p.y);
  const item = page.locator('#wd-corpo .wd-item').filter({ has: page.locator('.wd-camada', { hasText: 'Unidades de Conserva' }) });
  if (!(await item.evaluate(d => d.open))) await item.locator('summary').click();
  await item.locator('[data-wd="projeto"]').click();
  await expect(page.locator('.pj-ov')).toBeVisible();
  // só os projetos que a pessoa edita aparecem para escolher (p1; p2 é só leitura; p3 do setor)
  const opcoes = await page.locator('#pj-g-proj option').allTextContents();
  expect(opcoes).toEqual(['Análise do desmatamento no Antimary', 'Novo projeto…']);
  await page.click('.pj-ov [data-pj-ok]');
  await expect(page.locator('.pj-ov')).toHaveCount(0);
  const c = await chamadas(page, 'projeto_item_salvar');
  expect(c).toHaveLength(1);
  expect(c[0].a.p_projeto).toBe('p1');
  expect(c[0].a.p_item.tipo).toBe('feicao');
  expect(c[0].a.p_item.origem.camada).toMatch(/Unidades de Conserva/);
  expect(Object.keys(c[0].a.p_item.origem.props).length).toBeGreaterThan(0);
  expect(Object.keys(c[0].a.p_item.origem.props).some(k => k.startsWith('_'))).toBe(false);
  await expect(page.locator('#pj-raiz .pj-titulo')).toHaveText('Análise do desmatamento no Antimary');
});

test('leitor: sem desenhar, sem mudar item, sem dados nem pessoas; pode anotar e seguir', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { _B.itens.push({ id: 'ix', projeto_id: 'p2', tipo: 'ponto', nome: 'Local do alerta', cor: '#DC2626', geometria: { type: 'Point', coordinates: [-70.2, -8.6] }, ativo: true }); pjAbrir('p2') });
  await expect(page.locator('#pj-raiz .pj-item')).toHaveCount(1);
  await expect(page.locator('#pj-raiz [data-pj="desenhar"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="item-remover"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="item-editar"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="editar"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="pessoas"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="vista-guardar"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="item-enquadrar"]')).toHaveCount(1);
  await expect(page.locator('#pj-raiz [data-pj="seguir"]')).toHaveText(/Seguindo/);
  await page.fill('#pj-diario-txt', 'Equipe foi a campo e confirmou o desmatamento.');
  await page.click('#pj-raiz [data-pj="anotar"]');
  await expect(page.locator('#pj-raiz .pj-diario li')).toHaveCount(1);
  const c = await chamadas(page, 'projeto_diario_anotar');
  expect(c[0].a).toMatchObject({ p_projeto: 'p2', p_texto: 'Equipe foi a campo e confirmou o desmatamento.' });
});

test('editor escolhido desenha, mas não muda dados nem pessoas', async ({ page }) => {
  await abrir(page, 1366, 768, { papel: 'editor' });
  await page.evaluate(() => pjAbrir('p2'));
  await expect(page.locator('#pj-raiz [data-pj="desenhar"]')).toHaveCount(3);
  await expect(page.locator('#pj-raiz [data-pj="vista-guardar"]')).toHaveCount(1);
  await expect(page.locator('#pj-raiz [data-pj="editar"]')).toHaveCount(0);
  await expect(page.locator('#pj-raiz [data-pj="pessoas"]')).toHaveCount(0);
});

test('guardar e abrir a vista do projeto usam a vista do mapa', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { mapaL.setView([-10.1, -69.2], 10, { animate: false }); pjAbrir('p1') });
  await expect(page.locator('#pj-raiz [data-pj="vista-guardar"]')).toBeVisible();
  await page.click('#pj-raiz [data-pj="vista-guardar"]');
  const c = await chamadas(page, 'projeto_vista_salvar');
  expect(c).toHaveLength(1);
  const [la, ln, z] = c[0].a.p_vista.v.split(',').map(Number);
  expect(Math.abs(la + 10.1)).toBeLessThan(0.01); expect(Math.abs(ln + 69.2)).toBeLessThan(0.01); expect(z).toBe(10);
  expect(c[0].a.p_vista.l).toContain('uc');
});

test('celular: lista e detalhe sem rolagem lateral', async ({ page }) => {
  await abrir(page, 390, 844);
  await page.evaluate(() => pjAbrir('p1'));
  await expect(page.locator('#pj-raiz .pj-titulo')).toBeVisible();
  const larg = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, raiz: document.getElementById('pj-raiz').scrollWidth - document.getElementById('pj-raiz').clientWidth }));
  expect(larg.doc).toBeLessThanOrEqual(390);
  expect(larg.raiz).toBeLessThanOrEqual(1);
});
