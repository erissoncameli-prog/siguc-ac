// SIGUC-AC · Sentinel-2 L2A — endpoint único (tiles e datas)
//
//   GET /api/sentinel?z={z}&x={x}&y={y}&data=AAAA-MM-DD&nuvem=30
//     → tile PNG em cor real das cenas daquele dia (até `nuvem`% de nuvem).
//   GET /api/sentinel?z={z}&x={x}&y={y}&ano=AAAA
//     → tile PNG da melhor cena da época seca (mai–out) de cada área.
//   GET /api/sentinel?bbox=oeste,sul,leste,norte[&desde=AAAA-MM-DD]
//     → datas com cena ali, com % de nuvem (sem `desde` = últimos 60 dias).
//
// Fonte principal: acervo ABERTO na AWS (api/_sentinel-cog.js), sem chave e sem
// cota. Copernicus Data Space fica de reserva: só é chamado se o acervo aberto
// falhar E houver CDSE_CLIENT_ID/CDSE_CLIENT_SECRET no servidor (nunca no front).
// X-Sentinel-Fonte diz de onde veio; X-Sentinel-Status, por que não veio.

const ACERVO = require('./_sentinel-cog.js').criar();

const CDSE_CLIENT_ID     = process.env.CDSE_CLIENT_ID;
const CDSE_CLIENT_SECRET = process.env.CDSE_CLIENT_SECRET;

const TOKEN_URL   = 'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';
const PROCESS_URL = 'https://sh.dataspace.copernicus.eu/api/v1/process';

const TILE_SIZE   = 256;
const DIAS_JANELA = 60; // sem `desde`, lista as cenas dos últimos N dias

const { TILE_VAZIO } = require('./_cog.js');

// Vazio de verdade (sem cena ali) = 200. Falha = 502, para a tela poder dizer
// que a fonte caiu: com 200 ela contava como imagem recebida.
function tileVazio(res, motivo, falha){
  res.status(falha ? 502 : 200)
     .setHeader('Content-Type', 'image/png')
     .setHeader('Cache-Control', falha ? 'no-store' : 'public, max-age=3600')
     .setHeader('X-Sentinel-Status', motivo)
     .send(TILE_VAZIO);
}

// Cache do token em memória (dura enquanto a função serverless ficar "quente").
let _tokenCache = { token: null, expira: 0 };
async function _obterToken(){
  if(_tokenCache.token && Date.now() < _tokenCache.expira) return _tokenCache.token;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: CDSE_CLIENT_ID,
    client_secret: CDSE_CLIENT_SECRET,
  });
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });
  if(!r.ok) throw new Error(`token-http-${r.status}`);
  const json = await r.json();
  _tokenCache = { token: json.access_token, expira: Date.now() + (json.expires_in - 60) * 1000 };
  return _tokenCache.token;
}

// Converte tile z/x/y (slippy map) em bbox EPSG:3857 [minX,minY,maxX,maxY].
function _tileParaBBox3857(z, x, y){
  const ORIGEM = 20037508.342789244;
  const tamanho = (ORIGEM * 2) / Math.pow(2, z);
  const minX = x * tamanho - ORIGEM;
  const maxX = (x + 1) * tamanho - ORIGEM;
  const maxY = ORIGEM - y * tamanho;
  const minY = ORIGEM - (y + 1) * tamanho;
  return [minX, minY, maxX, maxY];
}

const EVALSCRIPT_COR_REAL = `//VERSION=3
function setup() {
  return { input: ["B02","B03","B04","dataMask"], output: { bands: 4 } };
}
function evaluatePixel(s) {
  // dataMask no alfa: fora da faixa do satélite (cena de UM dia cobre só
  // parte do tile) o pixel sai transparente, não preto.
  return [s.B04 * 2.5, s.B03 * 2.5, s.B02 * 2.5, s.dataMask];
}`;

async function _tiles(req, res){
  const { z, x, y, data, ano, nuvem } = req.query;
  const zi = parseInt(z, 10), xi = parseInt(x, 10), yi = parseInt(y, 10);
  if(!Number.isInteger(zi) || !Number.isInteger(xi) || !Number.isInteger(yi) ||
     zi < 0 || zi > 20 || xi < 0 || yi < 0 || xi >= 2 ** zi || yi >= 2 ** zi){
    res.status(400).json({ error: 'Parâmetros z/x/y inválidos' }); return;
  }
  const hoje = new Date().toISOString().slice(0, 10);
  const nuvemMax = Math.min(100, Math.max(0, Number.isFinite(parseInt(nuvem, 10)) ? parseInt(nuvem, 10) : (ano ? 60 : 30)));
  let anoi = null;
  if(typeof ano === 'string' && ano){
    anoi = parseInt(ano, 10);
    if(!Number.isInteger(anoi) || anoi < ACERVO.anoMin || anoi > Number(hoje.slice(0, 4))){
      res.status(400).json({ error: 'Parâmetro ano inválido' }); return;
    }
  } else if(typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)){
    res.status(400).json({ error: 'Parâmetro data inválido (use AAAA-MM-DD) ou informe ano=AAAA' }); return;
  }
  if(zi < ACERVO.Z_MIN || zi > ACERVO.Z_MAX){ tileVazio(res, 'zoom-fora-da-faixa'); return; }

  // Época seca já encerrada e cena com mais de 10 dias não mudam mais.
  const fechado = anoi ? hoje > `${anoi}-11-10` : Date.now() - Date.parse(data) > 10 * 86400e3;
  try {
    const r = anoi ? await ACERVO.tileDoAno(zi, xi, yi, anoi) : await ACERVO.tileDaData(zi, xi, yi, data, nuvemMax);
    if(!r.pintados){ tileVazio(res, r.quadros ? 'sem-cena' : 'fora-da-area'); return; }
    res.status(200)
       .setHeader('Content-Type', 'image/png')
       .setHeader('Cache-Control', fechado ? 'public, max-age=86400, s-maxage=2592000, immutable' : 'public, max-age=3600, s-maxage=21600')
       .setHeader('X-Sentinel-Fonte', 'aberto')
       .setHeader('X-Sentinel-Cenas', r.cenas.join(' ').slice(0, 400))
       .send(ACERVO.png(r));
  } catch(err){
    const motivo = _motivo(err);
    console.error('[sentinel] acervo', zi, xi, yi, motivo);
    if(CDSE_CLIENT_ID && CDSE_CLIENT_SECRET) return _tilesCopernicus(res, { zi, xi, yi, data, anoi, nuvemMax, hoje, fechado });
    tileVazio(res, motivo, true);
  }
}

function _motivo(err){ return String((err && err.message) || 'erro').replace(/[^\w.-]/g, '-').slice(0, 60); }

// ── Reserva: Process API do Copernicus ──────────────────────────────
async function _tilesCopernicus(res, { zi, xi, yi, data, anoi, nuvemMax, hoje, fechado }){
  const fim = anoi ? (`${anoi}-10-31` > hoje ? hoje : `${anoi}-10-31`) : data;
  const timeRange = { from: `${anoi ? `${anoi}-05-01` : data}T00:00:00Z`, to: `${fim}T23:59:59Z` };
  const mosaickingOrder = anoi ? 'leastCC' : null;
  try {
    const token = await _obterToken();
    const bbox = _tileParaBBox3857(zi, xi, yi);
    const dataFilter = { timeRange, maxCloudCoverage: nuvemMax };
    if(mosaickingOrder) dataFilter.mosaickingOrder = mosaickingOrder;
    const payload = {
      input: {
        bounds: {
          bbox,
          properties: { crs: 'http://www.opengis.net/def/crs/EPSG/0/3857' },
        },
        data: [{
          type: 'sentinel-2-l2a',
          dataFilter,
        }],
      },
      output: {
        width: TILE_SIZE,
        height: TILE_SIZE,
        responses: [{ identifier: 'default', format: { type: 'image/png' } }],
      },
      evalscript: EVALSCRIPT_COR_REAL,
    };

    const r = await fetch(PROCESS_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
    if(!r.ok){ tileVazio(res, `upstream-${r.status}`, true); return; }

    const buf = Buffer.from(await r.arrayBuffer());
    res.status(200)
       .setHeader('Content-Type', 'image/png')
       .setHeader('Cache-Control', fechado ? 'public, max-age=86400, s-maxage=2592000, immutable' : 'public, max-age=3600, s-maxage=21600')
       .setHeader('X-Sentinel-Fonte', 'copernicus')
       .send(buf);
  } catch(err){
    // a causa vai no cabeçalho (ex.: token-http-401 = chave do Copernicus recusada)
    const motivo = _motivo(err);
    console.error('[sentinel] copernicus', motivo);
    tileVazio(res, motivo, true);
  }
}

// Datas: só do acervo aberto. As cenas são as mesmas nas duas fontes, e o índice
// que acompanha o site responde mesmo com o acervo fora do ar.
async function _dates(req, res){
  const partes = String(req.query.bbox || '').split(',').map(Number);
  if(partes.length !== 4 || partes.some(n => !Number.isFinite(n))){
    res.status(400).json({ error: 'Parâmetro bbox inválido (use oeste,sul,leste,norte)' }); return;
  }
  const [w, s, e, n] = partes;
  if(w < -180 || e > 180 || s < -90 || n > 90 || w >= e || s >= n){
    res.status(400).json({ error: 'bbox fora dos limites geográficos' }); return;
  }
  const { desde } = req.query;
  if(desde !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(desde))){
    res.status(400).json({ error: 'Parâmetro desde inválido (use AAAA-MM-DD)' }); return;
  }
  const de = desde || new Date(Date.now() - DIAS_JANELA * 86400e3).toISOString().slice(0, 10);
  try {
    const datas = await ACERVO.datas([w, s, e, n], de);
    res.status(200)
       .setHeader('Cache-Control', 'public, max-age=1800, s-maxage=1800') // 30min
       .json({ disponivel: datas.length > 0, dias: DIAS_JANELA, ano_min: ACERVO.anoMin, datas });
  } catch(err){
    const motivo = _motivo(err);
    console.error('[sentinel] datas', motivo);
    res.status(200).setHeader('Cache-Control', 'no-store').json({ disponivel: false, motivo, datas: [] });
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if(req.method === 'OPTIONS'){ res.status(204).end(); return; }
  if(req.method !== 'GET'){ res.status(405).json({ error: 'Method not allowed' }); return; }

  // Roteamento por parâmetro: bbox → lista de datas · z → tile de imagem.
  if(req.query.bbox !== undefined) return _dates(req, res);
  if(req.query.z !== undefined)    return _tiles(req, res);
  res.status(400).json({ error: 'Informe bbox (datas) ou z/x/y/data (tile)' });
};
