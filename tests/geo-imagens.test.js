// ── Rotas de imagem do mapa: o que respondem quando a fonte cai ──────
// Executar: npx playwright test tests/geo-imagens.test.js   (sem navegador, sem rede)
//
// `fetch` é trocado por um servidor falso. Trava: falha da fonte sai como 502 e
// nunca fica guardada (com 200, a tela contava a imagem vazia como recebida);
// "sem cena" é 200; Copernicus só entra se o acervo aberto falhar; a lista de
// versões da Esri não espera pelas datas, que são um pedido por foto.

const { test, expect } = require('@playwright/test');

const real = global.fetch;
test.afterEach(() => { global.fetch = real; });

// Carrega a rota do zero (o módulo guarda índice e memória entre pedidos)
function rota(arquivo, env = {}) {
  for (const k of Object.keys(require.cache)) if (/\/api\//.test(k)) delete require.cache[k];
  const antes = { ...process.env }; Object.assign(process.env, env);
  const f = require(`../api/${arquivo}`);
  process.env = antes;
  return async query => {
    const r = { cab: {} };
    const res = { status(s) { r.status = s; return res; }, setHeader(k, v) { r.cab[k.toLowerCase()] = v; return res; }, send(b) { r.corpo = b; return res; }, json(o) { r.json = o; return res; }, end() { return res; } };
    await f({ method: 'GET', query }, res);
    return r;
  };
}
const resposta = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, text: async () => JSON.stringify(corpo), arrayBuffer: async () => Buffer.from(typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) });
const RIO_BRANCO = { z: '12', x: '1275', y: '2162' };

test('MapBiomas fechado: estado diz o motivo; tile sai como falha e não fica guardado', async () => {
  global.fetch = async () => resposta('<Error/>', 403);
  const geo = rota('geo.js');
  expect((await geo({ svc: 'tile', op: 'estado' })).json).toEqual({ disponivel: false, motivo: 'cog-http-403' });
  const t = await geo({ svc: 'tile', ano: '2024', ...RIO_BRANCO });
  expect(t.status).toBe(502);
  expect(t.cab).toMatchObject({ 'cache-control': 'no-store', 'x-mapbiomas-status': 'cog-http-403' });
  // reaberto pela MapBiomas: volta sozinho
  global.fetch = async () => resposta('II+', 206);
  expect((await geo({ svc: 'tile', op: 'estado' })).json).toEqual({ disponivel: true });
});

test('Sentinel: falha do acervo = 502; Copernicus só entra na falha e com chave; sem cena = 200', async () => {
  const pedidos = [];
  global.fetch = async url => { pedidos.push(String(url)); throw new Error('fetch failed'); };
  const s = rota('sentinel.js', { CDSE_CLIENT_ID: '', CDSE_CLIENT_SECRET: '' });
  const f = await s({ ...RIO_BRANCO, ano: '2024' });
  expect(f.status).toBe(502);
  expect(f.cab['cache-control']).toBe('no-store');
  expect(pedidos.every(u => u.startsWith('https://sentinel-cogs.s3.us-west-2.amazonaws.com/'))).toBe(true);
  // fora do Acre: vazio de verdade, sem pedir nada a ninguém
  pedidos.length = 0;
  const longe = await s({ z: '12', x: '1517', y: '2323', ano: '2024' });
  expect([longe.status, longe.cab['x-sentinel-status'], pedidos.length]).toEqual([200, 'fora-da-area', 0]);
  expect((await s({ ...RIO_BRANCO, ano: '2016' })).status).toBe(400);
  expect((await s({ ...RIO_BRANCO, data: '../x' })).status).toBe(400);

  const c = rota('sentinel.js', { CDSE_CLIENT_ID: 'id', CDSE_CLIENT_SECRET: 'seg' });
  global.fetch = async url => {
    if (String(url).includes('amazonaws')) throw new Error('fetch failed');
    return String(url).includes('/token') ? resposta({ access_token: 't', expires_in: 600 }) : resposta('PNG');
  };
  const r = await c({ ...RIO_BRANCO, ano: '2024' });
  expect([r.status, r.cab['x-sentinel-fonte']]).toEqual([200, 'copernicus']);
  // chave recusada: 502 com a causa
  const d = rota('sentinel.js', { CDSE_CLIENT_ID: 'id', CDSE_CLIENT_SECRET: 'seg' });
  global.fetch = async url => { if (String(url).includes('amazonaws')) throw new Error('fetch failed'); return resposta({}, 401); };
  const e = await d({ ...RIO_BRANCO, ano: '2024' });
  expect([e.status, e.cab['x-sentinel-status']]).toEqual([502, 'token-http-401']);
});

test('datas do Sentinel vêm do índice mesmo com o acervo fora do ar', async () => {
  global.fetch = async () => { throw new Error('fetch failed'); };
  const s = rota('sentinel.js');
  const r = await s({ bbox: '-67.9,-10.1,-67.8,-10', desde: '2024-07-01' });
  expect(r.json.disponivel).toBe(true);
  expect(r.json.datas.length).toBeGreaterThan(20);
  expect(r.json.datas.every(d => d.data >= '2024-07-01' && d.nuvem >= 0 && d.nuvem <= 100)).toBe(true);
  expect((await s({ bbox: 'x' })).status).toBe(400);
});

test('Wayback: a lista não espera pelas datas; cada data é um pedido; sem resposta da Esri não vira "sem data"', async () => {
  const cfg = {}; for (const [n, d] of [[3, '2026-09-24'], [2, '2024-03-01'], [1, '2014-02-20']]) cfg[n] = { itemTitle: `World Imagery (Wayback ${d})`, metadataLayerUrl: `https://metadata.maptiles.arcgis.com/m${n}` };
  const pedidos = []; let mudo = false;
  global.fetch = async url => {
    const u = String(url); pedidos.push(u);
    if (u.includes('waybackconfig')) return resposta(cfg);
    if (u.includes('/tilemap/')) return resposta({ data: [1], select: [Number(u.split('/tilemap/')[1].split('/')[0]) === 3 ? 2 : 1] });
    if (mudo) throw new Error('timeout');
    // a subcamada do zoom vem vazia; a vizinha tem a data
    return resposta({ features: u.includes('/8/') ? [] : [{ attributes: { SRC_DATE: 20230618, NICE_DESC: 'Airbus DS' } }] });
  };
  const geo = rota('geo.js'), onde = { svc: 'wayback', lat: '-10.02', lng: '-67.87', z: '15' };
  const m = await geo({ ...onde, op: 'mudancas' });
  expect(m.json.mudancas).toEqual([{ num: 2, data: '2024-03-01' }, { num: 1, data: '2014-02-20' }]);
  expect(pedidos.some(u => u.includes('metadata'))).toBe(false);
  const c = await geo({ ...onde, op: 'captura', num: '2' });
  expect(c.json).toEqual({ disponivel: true, num: 2, captura: { data: '2023-06-18', fonte: 'Airbus DS', resolucao_m: null } });
  expect(c.cab['cache-control']).toContain('s-maxage');
  mudo = true;
  const f = await geo({ ...onde, op: 'captura', num: '1' });
  expect(f.json).toEqual({ disponivel: false, motivo: 'wb-datas-sem-resposta' });
  expect(f.cab['cache-control']).toBe('no-store');
  expect((await geo({ ...onde, op: 'captura', num: '99' })).status).toBe(400);
});
