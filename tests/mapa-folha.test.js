// ── Mapa das UCs · folha cartográfica (WebGIS, etapa 5, docs/mapa-ucs/plano-webgis.md, D3) ──
// Executar: npx playwright test tests/mapa-folha.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500). FOLHA_SAIDA=<pasta> guarda os PDFs gerados.
//
// Página REAL (pages/mapa.html) com Supabase falso. Os ladrilhos do fundo são servidos por stub (PNG de
// cor sólida com CORS liberado). Trava: os 16 elementos da folha (timbre, título, moldura, grade UTM e
// graus, norte, escala gráfica e numérica, referência, localização, legenda, fontes, notas, elaboração,
// coordenada do centro, paginação), NENHUM texto abaixo de 6 pt, nada fora do papel, legenda e fontes
// iguais ao que foi desenhado (camada ligada sem desenho no recorte não entra), fundo Google da tela vira
// Esri com a troca escrita, PDF VETORIAL (texto pesquisável, página do tamanho da folha), A3 e em pé, e
// o relatório A4 do projeto (folha + páginas de texto, "Página X de Y" em todas).

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } });
const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'fixtures', 'vendor');
// PNG 1×1 verde — o fundo "de satélite" do teste
const PNG_VERDE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mNg0GAAAACOAEHqIDl/AAAAAElFTkSuQmCC', 'base64');

async function abrir(page, opts = {}) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('siguc_tema', 'claro'); } catch (e) {}
    const mk = pend => { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === 'then') return pend ? () => {} : r => r({ data: null, error: null }); if (k === 'auth') return mk(true); return mk(pend) }, apply() { return p } }); return p };
    window.supabase = { createClient: () => mk(false) };
  });
  for (const h of ['cdn.jsdelivr.net', '*.tile.openstreetmap.org', 'tile.openstreetmap.org', 'mt*.google.com', 'geoservicos.ibge.gov.br', 'terrabrasilis.dpi.inpe.br', 'unpkg.com'])
    await page.route(`**/${h}/**`, r => r.abort());
  await page.route('**/server.arcgisonline.com/**', r => opts.semFundo ? r.abort() : r.fulfill({ body: PNG_VERDE, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.js'), contentType: 'application/javascript' }));
  await page.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', r => r.fulfill({ path: path.join(VENDOR, 'leaflet.css'), contentType: 'text/css' }));
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof renderPagina === 'function' && typeof L !== 'undefined' && typeof folMontar === 'function');
  await page.evaluate(() => _dbReady);   // a conexão da página chega depois e tomaria o lugar do banco falso
  await page.evaluate(() => {
    appState.perfil = 'tecnico'; appState.usuario = { id: 'u1', nome_completo: 'Ana Teste' }; appState.permissoes = {};
    document.getElementById('app').innerHTML = gerarLayout('Mapa das UCs', 'mapa') + renderPagina() + '</div></div></div>';
    if (!L.Control.MiniMap) L.Control.MiniMap = L.Control.extend({ onAdd() { return L.DomUtil.create('div') } });
    if (!L.markerClusterGroup) L.markerClusterGroup = () => L.layerGroup();
    window.sigucConfirmar = async () => true;
    window.getCabecalhoRelatorio = async () => ({ secretaria: 'Secretaria de Estado do Meio Ambiente do Acre', siglaSecr: 'SEMA-AC', diretoria: 'Diretoria de Meio Ambiente', siglaDiret: 'DIMA', departamento: 'Departamento de Unidades de Conservação', logoGoverno: null, logoSecr: null });
    window.gerarProtocolo = async () => 'SIGUC-2026-0777';
    iniciarMapa();
  });
  await page.waitForFunction(() => typeof mapaL !== 'undefined' && mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
}

// Abre a impressão e espera a folha na prévia
async function imprimir(page) {
  await page.evaluate(() => CART.imprimir('Mapa de teste'));
  await expect(page.locator('#fol-ov .fol-papel svg.fol-svg')).toHaveCount(1, { timeout: 20000 });
  await expect(page.locator('#fol-ov [data-fol="pdf"]')).toBeEnabled();
}
const textos = page => page.evaluate(() => [...document.querySelectorAll('#fol-ov .fol-svg text')].map(t => t.textContent).join(' '));

// pdf-parse v2 (API por classe); require preguiçoso, como em tests/agua-relatorios.test.js
async function lerPdf(buf) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: buf });
  const t = await parser.getText();
  await parser.destroy();
  return { text: t.text, paginas: (t.pages || []).map(p => p.text) };
}
async function baixarPdf(page) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#fol-ov [data-fol="pdf"]')]);
  const f = await dl.path();
  const r = { nome: dl.suggestedFilename(), buf: fs.readFileSync(f) };
  if (process.env.FOLHA_SAIDA) fs.writeFileSync(path.join(process.env.FOLHA_SAIDA, r.nome), r.buf);   // para olhar o PDF
  return r;
}
// conteúdo das páginas, descomprimido (os desenhos vetoriais ficam aí: "x y l" = linha)
function conteudoPdf(buf) {
  const zlib = require('node:zlib'), out = []
  const txt = buf.toString('latin1'); let i = 0
  while ((i = txt.indexOf('>>\nstream\n', i)) >= 0) {
    const ini = i + 10, fim = txt.indexOf('\nendstream', ini)
    if (fim < 0) break
    try { out.push(zlib.inflateSync(buf.subarray(ini, fim)).toString('latin1')) } catch (e) { }
    i = fim + 10
  }
  return Object.assign(out.join('\n'), { streams: out })
}
// tamanho da página (pt) de cada página do PDF, lido do próprio arquivo
const tamanhosPdf = buf => [...buf.toString('latin1').matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map(m => [Math.round(+m[1]), Math.round(+m[2])]);

test('folha: os 16 elementos, nenhum texto abaixo de 6 pt e nada fora do papel', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => mapaL.setView([-9.6, -69.5], 9, { animate: false }));
  await imprimir(page);
  const jan = page.locator('#fol-ov');
  expect(await jan.evaluate(e => +getComputedStyle(e).zIndex), 'acima do mapa em tela cheia (300)').toBeGreaterThan(300);
  const t = await textos(page);
  for (const s of ['Secretaria de Estado do Meio Ambiente do Acre — SEMA-AC', 'Mapa de teste', 'Escala 1:', 'vale para a folha A4 impressa', 'Localização',
    'Acre no Brasil', 'Área do mapa no Acre', 'Legenda', 'Referência espacial', 'SIRGAS 2000', 'EPSG:3197', 'Centro do mapa:', 'UTM 19S',
    'Fontes dos dados', 'Notas', 'sem valor registral', 'Elaboração', 'Elaborado por Ana Teste', 'Página 1 de 1 · Prot. SIGUC-2026-0777'])
    expect(t, s).toContain(s);
  expect(t).toMatch(/\d{3}\.000 E/);                   // grade UTM rotulada
  expect(t).toMatch(/\d\.\d{3}\.000 N/);
  expect(t).toMatch(/\d+°(\d\d')?O/);                  // graus nas bordas
  expect(t).toMatch(/\d+°(\d\d')?S/);
  const r = await page.evaluate(() => {
    const svg = document.querySelector('#fol-ov .fol-svg'), [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number)
    const txt = [...svg.querySelectorAll('text')]
    const fora = txt.filter(e => { const b = e.getBBox(); const m = e.getCTM && svg.getCTM ? null : null; const tr = e.getAttribute('transform'); if (tr) return false; return b.x < -0.1 || b.y < -0.1 || b.x + b.width > W + 0.1 || b.y + b.height > H + 0.1 }).map(e => e.textContent)
    return { W, H, menor: Math.min(...txt.map(e => +e.getAttribute('font-size'))), fora, semPeso: txt.filter(e => !e.getAttribute('font-weight')).length,
      norte: !!svg.querySelector('[aria-label="Norte"]'), escala: !!svg.querySelector('[aria-label="Escala gráfica e numérica"]'),
      moldura: svg.querySelectorAll('rect[fill="none"][stroke="#111827"]').length, fundo: !!svg.querySelector('image[href^="data:image/jpeg"]') }
  });
  expect([r.W, r.H]).toEqual([297, 210]);
  expect(r.menor, 'letra mínima 6 pt = 2,117 mm').toBeGreaterThanOrEqual(6 * 25.4 / 72 - 0.001);
  expect(r.fora).toEqual([]);
  expect(r.semPeso, 'peso explícito em todo texto (no PDF o negrito vazava para o texto seguinte)').toBe(0);
  expect(r.norte && r.escala).toBe(true);
  expect(r.moldura, 'moldura dupla').toBeGreaterThanOrEqual(2);
  expect(r.fundo, 'fundo montado dos ladrilhos').toBe(true);
});

test('escala numérica e coordenadas conferidas na conta', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => {
    const v = folVista([0, -0.5, 1, 0.5], 100, 100, 0)            // 1° no equador ≈ 111,32 km em 100 mm
    return { den: folEscalaNumerica(v), g: folGrausTexto(-9.974, -67.81), u: folUtmTexto(-9.974, -67.81), q: folQuebrar('um dois três quatro cinco seis', 12, 7) }
  });
  expect(r.den).toBe(1100000);
  expect(r.g).toBe('9°58\'26" S · 67°48\'36" O');   // ′ e ″ não existem na fonte do PDF
  expect(r.u).toMatch(/^UTM 19S · \d{3}\.\d{3} E · 8\.\d{3}\.\d{3} N$/);
  expect(r.q.length).toBeGreaterThan(1);
});

test('legenda e fontes saem do que foi DESENHADO no recorte', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    mapaL.setView([-9.6, -69.5], 10, { animate: false })
    const dentro = L.polygon([[-9.62, -69.52], [-9.62, -69.48], [-9.58, -69.48]], { color: '#AA0000', fillColor: '#AA0000' }).addTo(mapaL)
    const fora = L.polygon([[-8.0, -72.0], [-8.0, -71.9], [-7.9, -71.9]], { color: '#00AA00' }).addTo(mapaL)
    MapaCatalogo.registrar({ id: 'teste:dentro', nome: 'Camada de teste', fonte: 'Fonte dentro', ligada: () => true, camadas: () => [dentro],
      legenda: () => [{ simbolo: 'rect', cor: '#AA0000', label: 'Classe usada' }, { simbolo: 'rect', cor: '#0000AA', label: 'Classe sem desenho' }] })
    MapaCatalogo.registrar({ id: 'teste:fora', nome: 'Camada fora', fonte: 'Fonte fora', ligada: () => true, camadas: () => [fora],
      legenda: () => [{ simbolo: 'rect', cor: '#00AA00', label: 'Camada fora do recorte' }] })
  });
  await imprimir(page);
  const t = await textos(page);
  expect(t).toContain('Classe usada');
  expect(t).not.toContain('Classe sem desenho');
  expect(t).not.toContain('Camada fora do recorte');
  expect(t).toContain('Camada de teste: Fonte dentro');
  expect(t).not.toContain('Fonte fora');
  // a classe da legenda tem a cor do desenho
  expect(await page.locator('#fol-ov .fol-svg path[fill="#AA0000"]').count()).toBeGreaterThan(0);
});

test('fundo: Google da tela vira Esri com a troca escrita; sem fundo; fundo que falha vira aviso', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => mapaL.setView([-9.6, -69.5], 9, { animate: false }));
  await imprimir(page);
  expect(await textos(page)).toContain('na tela: Google Satélite, que não libera a imagem para impressão');
  await page.selectOption('#fol-ov select[name="fundo"]', 'sem');
  await expect(page.locator('#fol-ov .fol-svg image[href^="data:image/jpeg"]')).toHaveCount(0);
  await expect.poll(() => textos(page)).toContain('Sem imagem de fundo.');
  await page.click('#fol-ov [data-fechar]');
  await expect(page.locator('#fol-ov')).toHaveCount(0);
});

test('fundo fora do ar: a folha sai e diz por quê', async ({ page }) => {
  await abrir(page, { semFundo: true });
  await page.evaluate(() => mapaL.setView([-9.6, -69.5], 9, { animate: false }));
  await imprimir(page);
  await expect(page.locator('#fol-ov .fol-avisos')).toContainText('não pôde ser montado');
  expect(await textos(page)).toContain('Sem imagem de fundo.');
});

test('PDF vetorial: texto pesquisável, página do tamanho da folha; A3 em pé', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => mapaL.setView([-9.6, -69.5], 9, { animate: false }));
  await imprimir(page);
  let pdf = await baixarPdf(page);
  expect(pdf.nome).toBe('mapa-de-teste.pdf');
  expect(tamanhosPdf(pdf.buf)).toEqual([[842, 595]]);                  // A4 deitada
  let txt = (await lerPdf(pdf.buf)).text;
  for (const s of ['Mapa de teste', 'Escala 1:', 'Referência espacial', 'Página 1 de 1'])
    expect(txt, s).toContain(s);
  expect(txt.replace(/\s+/g, ' '), 'minutos e segundos com glifos que a fonte do PDF tem').toMatch(/Centro do mapa: \d+°\d\d'\d\d" S/);
  // vetor de verdade: o desenho da UC sai como caminho, não como imagem da tela
  const conteudo = conteudoPdf(pdf.buf);
  expect((conteudo.match(/ l\n/g) || []).length, 'segmentos de linha vetoriais').toBeGreaterThan(200);
  expect((pdf.buf.toString('latin1').match(/\/Subtype \/Image/g) || []).length, 'só o fundo é imagem').toBe(1);
  await page.selectOption('#fol-ov select[name="formato"]', 'A3');
  await page.selectOption('#fol-ov select[name="orientacao"]', 'retrato');
  await expect.poll(() => page.evaluate(() => document.querySelector('#fol-ov .fol-svg')?.getAttribute('viewBox'))).toBe('0 0 297 420');
  await expect(page.locator('#fol-ov [data-fol="pdf"]')).toBeEnabled();
  expect(await textos(page)).toContain('vale para a folha A3');
  pdf = await baixarPdf(page);
  expect(tamanhosPdf(pdf.buf)).toEqual([[842, 1191]]);                 // A3 em pé
});

test('relatório A4 do projeto: folha com os itens e páginas de texto, "Página X de Y" em todas', async ({ page }) => {
  await abrir(page);
  await page.evaluate(async () => {
    const det = { projeto: { id: 'p1', titulo: 'Ramal novo no Antimary', tipo: 'verificacao_campo', status: 'em_analise', uc_nome: 'FES Antimary', visibilidade: 'setor', unidade_sigla: 'DEUC', dono_nome: 'Ana Teste', criado_em: new Date().toISOString(), observacoes: 'Conferir em campo.' },
      permissoes: { editar: true, gerir: true }, segue: false, pessoas: [], tarefas: [{ titulo: 'Ir a campo', destinatario_nome: 'Diego', status: 'gerada', sla_prazo: null }],
      diario: [{ id: 'd1', texto: 'Ramal visto na imagem de dezembro.', autor_nome: 'Ana Teste', criado_em: new Date().toISOString() }],
      eventos: [{ resumo: 'Item incluído: Área do ramal', usuario_nome: 'Ana Teste', criado_em: new Date().toISOString() }],
      itens: [
        { id: 'i1', tipo: 'area', nome: 'Área do ramal', cor: '#DC2626', medida_ha: 12.4, geometria: { type: 'Polygon', coordinates: [[[-68.42, -9.62], [-68.38, -9.62], [-68.38, -9.58], [-68.42, -9.62]]] } },
        { id: 'i2', tipo: 'ponto', nome: 'Acampamento', cor: '#2563EB', geometria: { type: 'Point', coordinates: [-68.40, -9.60] } }] }
    window._pjrMud = 0
    db = { rpc: async (fn, a) => { if (fn === 'projeto_mudancas') { window._pjrMud++; return { data: { n_alertas: 1, n_focos: 2, area_desmatada_ha: 3.2, n_diario: 1, alertas: [{ data_referencia: '2026-12-10', fonte: 'DETER', tipo: 'desmatamento', area_ha: 3.2, item_nome: 'Área do ramal' }] }, error: null } } return { data: null, error: null } },
      from: () => { const q = new Proxy({}, { get: (t, k) => k === 'then' ? r => r({ data: [], error: null }) : () => q }); return q } }
    _pj.aberto = 'p1'; _pj.det = det
    wgAbrirTema('projetos')
    _pjRenderDetalhe(document.getElementById('pj-raiz'))
  });
  await page.click('#pj-raiz [data-pj="relatorio"]');
  await expect(page.locator('#fol-ov .fol-papel svg.fol-svg')).toHaveCount(1, { timeout: 20000 });
  await expect(page.locator('#fol-ov [data-fol="pdf"]')).toBeEnabled();
  const t = await textos(page);
  for (const s of ['Projeto: Ramal novo no Antimary', 'Verificação de campo · Em análise · FES Antimary', 'Área do ramal', 'Acampamento', 'Itens do projeto: SIGUC-AC'])
    expect(t, s).toContain(s);
  expect(t).toMatch(/Página 1 de [2-9]/);
  await expect(page.locator('#fol-ov .fol-nota')).toContainText('O PDF tem');
  expect(await page.evaluate(() => window._pjrMud), 'mudanças lidas sem marcar a visita').toBe(1);
  const pdf = await baixarPdf(page);
  expect(pdf.nome).toBe('projeto-ramal-novo-no-antimary.pdf');
  const pags = (await lerPdf(pdf.buf)).paginas.map(x => x.replace(/\s+/g, ' '));
  expect(pags.length).toBeGreaterThanOrEqual(2);
  pags.forEach((s, i) => {
    expect(s, `página ${i + 1}`).toContain(`Página ${i + 1} de ${pags.length}`);
    expect(s, `timbre na página ${i + 1}`).toContain('SEMA-AC');
  });
  const resto = pags.slice(1).join(' ');
  for (const s of ['Dados do projeto', 'Ramal novo no Antimary', 'Itens no mapa (2)', 'Centro (graus', 'UTM 19S', 'O que mudou nos últimos 30 dias', 'Ir a campo', 'Ramal visto na imagem', 'Item incluído'])
    expect(resto, s).toContain(s);
  expect(tamanhosPdf(pdf.buf).every(x => x[0] === 842 && x[1] === 595)).toBe(true);
  // a folha (página 1) usa a fonte normal E a negrita — depois da tabela, o negrito não pode vazar para tudo
  const porPagina = conteudoPdf(pdf.buf).streams.filter(x => / Tf/.test(x)).map(x => new Set((x.match(/\/F\d+ [\d.]+ Tf/g) || []).map(y => y.split(' ')[0])).size);
  expect(porPagina.length).toBe(pags.length);
  porPagina.forEach((n, i) => expect(n, `normal e negrito na página ${i + 1}`).toBeGreaterThanOrEqual(2));
});
