// ── Mapa das UCs · alertas de até 30 dias e ocorrências no mapa (menu da DEUC, etapa 2) ──
// Executar: npx playwright test tests/mapa-ocorrencias.test.js --config scripts/visual/pw.config.js
// Página REAL (pages/mapa.html) com banco falso em memória. As regras do banco (RLS, promover registro
// das brigadas) são testadas em supabase/tests/mapa/40_ocorrencias.sql.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');

async function abrir(page, { perfil = 'gestor', query = '', largura = 1366, altura = 768, recusa = false } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro'); localStorage.setItem('siguc_resumo_alertas', '0');
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  for (const h of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'mt*.google.com', 'server.arcgisonline.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => r.abort());
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html${query}`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof mocForm === 'function');
  await page.evaluate(() => _dbReady);   // a conexão da página chega depois e tomaria o lugar do banco falso
  await page.evaluate(({ perfil, recusa }) => {
    appState.perfil = perfil; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    const dia = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)
    const ucs = [{ id: 'uc1', nome: 'FLOE Antimary', codigo: 'UC-001', ativo: true }, { id: 'uc2', nome: 'PE Chandless', codigo: 'UC-002', ativo: true }]
    // 1.250 avisos com data recente + 1 antigo que só CHEGOU agora (recarga da base)
    const alertas = Array.from({ length: 1250 }, (_, i) => ({ id: 'a' + String(i).padStart(4, '0'), tipo: 'desmatamento', severidade: i % 2 ? 'alta' : 'baixa', fonte: 'DETER', ativo: true,
      uc_nome: null, area_ha: 2, data_referencia: dia(3 + i % 25), data_deteccao: new Date().toISOString(), geom: { type: 'Point', coordinates: [-68.5 + (i % 50) / 100, -9.8 + Math.floor(i / 50) / 100] } }))
    alertas.push({ ...alertas[0], id: 'velho', data_referencia: dia(120) })
    const B = window._B = { invocacoes: 0, gravacoes: [], pedidos: 0, ucDoPonto: 'uc1', tabelas: { unidades_conservacao: ucs, alertas_ambientais: alertas,
      focos_calor: [{ id: 1, lat: -9.7, lon: -68.4, data_hora: new Date().toISOString(), fonte: 'FIRMS', satelite: 'N', frp: 3 }],
      ocorrencias: [
        { id: 'o1', titulo: "Roçado <b>d'Oeste</b>", tipo: 'invasao', severidade: 'alta', status: 'aberta', data_ocorrencia: dia(2), uc_id: 'uc1', area_afetada_ha: 3, descricao: 'x', localizacao: { type: 'Point', coordinates: [-68.4, -9.5] }, unidades_conservacao: ucs[0] },
        { id: 'o2', titulo: 'Sem ponto', tipo: 'incendio', severidade: 'media', status: 'aberta', data_ocorrencia: dia(5), uc_id: 'uc1', localizacao: null, unidades_conservacao: ucs[0] }] } }
    const consulta = tab => {
      let l = [...(B.tabelas[tab] || [])], faixa = null, grava = null, id = null
      const q = { select: () => q, order: () => q, in: (c, v) => { l = l.filter(x => v.includes(x[c])); return q }, limit: () => q,
        eq: (c, v) => { if (grava) id = v; else l = l.filter(x => x[c] === v); return q }, neq: (c, v) => { l = l.filter(x => x[c] !== v); return q },
        gte: (c, v) => { l = l.filter(x => x[c] >= v); return q }, range: (a, b) => { faixa = [a, b]; return q },
        insert: d => { grava = d; return q }, update: d => { grava = d; return q }, upsert: () => q, maybeSingle: () => q, single: () => q,
        then: ok => {
          if (grava && tab === 'ocorrencias') {
            B.gravacoes.push({ id, ...grava })
            if (recusa) return ok({ data: [], error: null })
            const m = /POINT\((\S+) (\S+)\)/.exec(grava.localizacao || ''), novo = { ...grava }
            if (m) novo.localizacao = { type: 'Point', coordinates: [Number(m[1]), Number(m[2])] }
            if (grava.uc_id) novo.unidades_conservacao = ucs.find(u => u.id === grava.uc_id)
            const alvo = B.tabelas.ocorrencias.find(o => o.id === id)
            if (alvo) Object.assign(alvo, novo); else B.tabelas.ocorrencias.push({ id: 'novo', status: 'aberta', ...novo })
            return ok({ data: [{ id: id || 'novo' }], error: null })
          }
          if (tab === 'alertas_ambientais') B.pedidos++
          const [a, b] = faixa || [0, 999]              // a API nunca devolve mais de 1.000 linhas
          return ok({ data: l.slice(a, Math.min(b + 1, a + 1000)), error: null })
        } }
      return q
    }
    db = { from: consulta, rpc: async fn => ({ data: fn === 'encontrar_uc_por_ponto' && B.ucDoPonto ? [{ id: B.ucDoPonto }] : [], error: null }),
      functions: { invoke: async () => { B.invocacoes++; return { data: { ok: true, novos_alertas: 2, erros: [] }, error: null } } }, auth: new Proxy({}, { get: () => () => new Promise(() => {}) }) }   // sem resposta: a página não vai para o login
    iniciarMapa();
  }, { perfil, recusa });
  await page.waitForFunction(() => _ucLayer && _ucGeojson);
  await page.evaluate(() => carregarOcorrencias());
}
const abrirBloco = page => page.evaluate(() => _wgConfigurar('ocorrencias'));
const clicar = async (page, lat, lng) => {
  await page.evaluate(([a, b]) => mapaL.setView([a, b], 12, { animate: false }), [lat, lng]);
  await page.waitForTimeout(200);
  const p = await page.evaluate(([a, b]) => { const r = mapaL.getContainer().getBoundingClientRect(), q = mapaL.latLngToContainerPoint([a, b]); return { x: r.left + q.x, y: r.top + q.y } }, [lat, lng]);
  await page.mouse.move(p.x - 5, p.y - 5); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y);
};

test('alertas: 30 dias pela data do aviso, sem corte em 1.000, e o período muda a carga', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { wgAbrirTema('alertas'); await toggleAlertasMapa(true) });
  expect(await page.evaluate(() => _alertasMapa.length)).toBe(1250);
  expect(await page.evaluate(() => _alertasMapa.some(a => a.id === 'velho'))).toBe(false);
  await expect(page.locator('#alertas-mapa-stat')).toContainText('1250 alertas exibidos · o mais recente é de');
  await page.selectOption('#alertas-dias', '7');
  await page.waitForFunction(() => _alertasMapa.length < 1250);
  const n = await page.evaluate(() => _alertasMapa.length);
  expect(n).toBeGreaterThan(0);
  expect(await page.evaluate(() => { const c = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10); return _alertasMapa.every(a => a.data_referencia >= c) })).toBe(true);
  // tabela e exportação enxergam os alertas
  expect(await page.evaluate(() => wdFolhas('alertas').length)).toBe(n);
  expect(await page.evaluate(() => wdFolhas('focos').length)).toBe(1);
});

test('a atualização automática não limpa os alertas quando outro tema está aberto, e o filtro volta', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { wgAbrirTema('alertas'); await toggleAlertasMapa(true) });
  await page.locator('[data-alerta-sev="baixa"]').uncheck();
  const antes = await page.evaluate(() => _alertasLayer.getLayers().length);
  expect(antes).toBe(625);
  await page.evaluate(async () => { wgAbrirTema('mun'); await _autoTick(); renderAlertasMapa() });
  expect(await page.evaluate(() => _alertasLayer.getLayers().length)).toBe(antes);
  expect(await page.evaluate(() => MapaCatalogo.legenda().some(i => /FIRMS/.test(i.label)))).toBe(true);
  await page.evaluate(() => wgAbrirTema('alertas'));
  await expect(page.locator('[data-alerta-sev="baixa"]')).not.toBeChecked();
  await expect(page.locator('#alertas-toggle')).toBeChecked();
});

test('"Atualizar agora": só gestor e super_admin, chama a coleta e recarrega', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => { wgAbrirTema('alertas'); await toggleAlertasMapa(true); _B.pedidos = 0 });
  await page.click('#btn-atualizar-alertas');
  await page.waitForFunction(() => _B.invocacoes === 1 && _B.pedidos > 0);
  await expect(page.locator('body')).toContainText('2 avisos novos.');
  await page.evaluate(() => { appState.perfil = 'tecnico'; toggleLayerBar('mun'); toggleLayerBar('alertas') });
  await expect(page.locator('#btn-atualizar-alertas')).toHaveCount(0);
});

test('registrar: clique no mapa, UC sugerida pelo ponto, grava e aparece', async ({ page }) => {
  await abrir(page);
  await abrirBloco(page);
  await page.click('[data-moc="nova"]');
  await page.waitForSelector('#pj-barra-desenho');
  await clicar(page, -9.6, -68.3);
  await page.waitForSelector('#moc-form');
  await expect(page.locator('#moc-uc')).toHaveValue('uc1');
  await page.click('#moc-salvar');                                  // sem título nem tipo: não grava
  expect(await page.evaluate(() => _B.gravacoes.length)).toBe(0);
  await page.fill('#moc-titulo', 'Fogo no ramal'); await page.selectOption('#moc-tipo', 'incendio');
  await page.click('#moc-salvar');
  await expect(page.locator('#moc-form')).toHaveCount(0);
  const g = await page.evaluate(() => _B.gravacoes[0]);
  expect(g).toMatchObject({ id: null, titulo: 'Fogo no ramal', uc_id: 'uc1', tipo: 'incendio', severidade: 'media' });
  const [, lng, lat] = /^SRID=4326;POINT\((\S+) (\S+)\)$/.exec(g.localizacao);
  expect(Number(lng)).toBeCloseTo(-68.3, 2); expect(Number(lat)).toBeCloseTo(-9.6, 2);
  expect(await page.evaluate(() => clusters.getLayers().length)).toBe(2);
  expect(await page.evaluate(() => wdFolhas('ocorrencias').length)).toBe(2);
});

test('ponto fora das UCs pede a unidade; fora do Acre é recusado', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { _B.ucDoPonto = null; mocNova() });
  await page.waitForSelector('#pj-barra-desenho');
  await clicar(page, -9.95, -67.8);
  await expect(page.locator('#moc-uc-nota')).toContainText('fora das UCs');
  await expect(page.locator('#moc-uc')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.locator('#moc-form')).toHaveCount(0);
  await page.evaluate(() => { mocNova() });
  await page.waitForSelector('#pj-barra-desenho');
  await clicar(page, -11.5, -68.7);
  await expect(page.locator('body')).toContainText('fora do Acre');
  await expect(page.locator('#moc-form')).toHaveCount(0);
});

test('editar pelo balão: texto escapado, resolver grava a data; sem ponto fica na lista e pode ser marcada', async ({ page }) => {
  await abrir(page, { query: '?ocorrencia=o1' });
  await page.evaluate(() => mocAbrirDoEndereco());
  const balao = page.locator('.leaflet-popup');
  await expect(balao).toContainText("Roçado <b>d'Oeste</b>");
  expect(page.url()).not.toContain('ocorrencia=');
  await balao.locator('[data-moc="editar"]').click();
  await expect(page.locator('#moc-titulo')).toHaveValue("Roçado <b>d'Oeste</b>");
  await page.selectOption('#moc-status', 'resolvida'); await page.click('#moc-salvar');
  await expect(page.locator('#moc-form')).toHaveCount(0);
  const g = await page.evaluate(() => _B.gravacoes[0]);
  expect(g.id).toBe('o1'); expect(g.data_resolucao).toMatch(/^\d{4}-/); expect(g.localizacao).toBeUndefined();
  await page.uncheck('[data-oc-status="resolvida"]', { force: true });
  expect(await page.evaluate(() => _ocorrenciasVisiveis().length)).toBe(0);
  await expect(page.locator('.moc-sem')).toContainText('Sem ponto');
  await page.locator('.moc-sem [data-moc="mover"]').click();
  await page.waitForSelector('#pj-barra-desenho');
  await clicar(page, -9.6, -68.3);
  await page.waitForFunction(() => _B.gravacoes.length === 2);
  expect(await page.evaluate(() => Object.keys(_B.gravacoes[1]).sort())).toEqual(['id', 'localizacao']);
  await expect(page.locator('.moc-sem')).toHaveCount(0);
});

test('banco recusa em silêncio (zero linhas): a janela fica aberta e a tela diz', async ({ page }) => {
  await abrir(page, { recusa: true });
  await page.evaluate(() => mocForm(_todasOcorrencias[0]));
  await page.click('#moc-salvar');
  await expect(page.locator('body')).toContainText('não pode alterar esta ocorrência');
  await expect(page.locator('#moc-form')).toBeVisible();
});

test('quem só vê não registra nem edita', async ({ page }) => {
  await abrir(page, { perfil: 'visualizador' });
  await abrirBloco(page);
  await expect.poll(() => page.evaluate(() => _todasOcorrencias.length)).toBeGreaterThan(0);
  await expect(page.locator('[data-moc="nova"]')).toHaveCount(0);
  await expect(page.locator('.moc-sem [data-moc]')).toHaveCount(0);
  expect(await page.evaluate(() => mocPopupHTML(_todasOcorrencias[0]).includes('data-moc'))).toBe(false);
});

test('endereço da tela antiga abre o tema certo; no celular o formulário cabe', async ({ page }) => {
  await abrir(page, { query: '?tema=alertas' });
  await page.evaluate(() => mocAbrirDoEndereco());
  await expect(page.locator('#alertas-toggle')).toBeChecked();
  expect(await page.evaluate(() => !!_alertasLayer)).toBe(true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => mocForm(_todasOcorrencias[0], { lat: -9.6, lng: -68.3 }));
  await page.waitForSelector('#moc-form');
  expect(await page.evaluate(() => { const m = document.querySelector('.moc-jan'); return m.scrollWidth - m.clientWidth <= 1 && m.getBoundingClientRect().right <= 390 })).toBe(true);
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).redirects;
  for (const t of ['alertas-ambientais', 'ocorrencias']) {
    expect(v.find(r => r.source === `/pages/${t}.html`).destination).toMatch(/^\/pages\/mapa\.html\?tema=/);
    expect(fs.existsSync(path.join(__dirname, '..', 'pages', t + '.html'))).toBe(false);
  }
});
