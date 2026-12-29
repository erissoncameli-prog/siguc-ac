// Página REAL do Mapa das UCs (pages/mapa.html) com banco e serviços falsos, e imóveis inventados sobre o limite real
// da Floresta Estadual Rio Gregório. Usada por mapa-car-painel, mapa-car-consulta e mapa-alerta-painel.
const path = require('node:path');

const BASE = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://localhost:5500';
const VENDOR = path.join(__dirname, 'vendor');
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
    window.__resp = { mapa_asv: { asv: o.asv || [], carga: '2026-12-29T08:00:08Z' }, mapa_analisar_area: { focos_ano: o.focos || [{ ano: 2022, focos: 1 }, { ano: 2024, focos: 1 }] }, car_consultar_local: o.local ? [o.local] : [], car_buscar_local: o.planilha || [],
      car_embargos_busca: o.embargos || [], car_embargos_atualizacao: [{ fonte: 'ibama', executado_em: '2026-12-28T17:58:22Z', ok: true }, { fonte: 'imac', executado_em: '2026-12-28T17:58:37Z', ok: true }] };
    window.__erros = o.erros || {};
    const rpc = async (n, a) => { chamadas.push([n, a]); return __erros[n] ? { data: null, error: { message: __erros[n] } } : { data: __resp[n] ?? null, error: null } };
    const tabela = nome => {
      if (nome === 'alertas_ambientais' && o.alerta) return { select: () => ({ eq: () => ({ single: async () => o.alerta }) }) };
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
  }, { o: { embargos: o.embargos, asv: o.asv, focos: o.focos, local: o.local, erros: o.erros, planilha: o.planilha, alerta: o.alerta }, feats: [A, B, F] });
  await page.waitForFunction(() => mapaL && _ucLayer && _ucLayer.getLayers().length > 0);
  await page.evaluate(() => { _aplicarCamadaCAR(); wgFechar() });
}

module.exports = { BASE, EMOJI, quad, imovel, A, B, F, PRODES, abrir };
