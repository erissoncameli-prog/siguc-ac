// SIGUC-AC · MapBiomas por ano — tile XYZ desenhado a partir do COG oficial
//
// A MapBiomas não publica tiles prontos: o bucket público guarda, por ano,
// um Cloud Optimized GeoTIFF do Brasil inteiro (Coleção 11, 1985–2025,
// EPSG:4326, 30 m, uint8 = código da classe, BigTIFF, blocos 512×512 com
// deflate + predictor 2 e versões reduzidas até ~300 px). Este módulo lê SÓ
// os blocos que caem no tile pedido (requisição por faixa de bytes) e devolve
// um PNG de paleta com as cores oficiais. Nenhuma dependência: zlib do Node.
//
// O prefixo `_` faz a Vercel NÃO transformar este arquivo em função — ele é
// carregado por api/geo.js (svc=tile), que já existia e apontava para tiles
// da Coleção 8 que NÃO existem no bucket (404 em todo pedido, tile vazio em
// silêncio — achado ao planejar a comparação de imagens).
//
// Legenda (códigos e cores) em data/mapbiomas-col11-legenda.json — a MESMA
// que a tela usa para desenhar a legenda; nunca uma segunda tabela de cores.

const { TILE_PX, leitorHttp, lerCabecalho, lerBloco, latDoPixel, montarPng } = require('./_cog.js');
const LEGENDA = require('../data/mapbiomas-col11-legenda.json');

// Nível mais grosso cujo pixel ainda é ≤ o pixel do tile pedido (nunca
// "inventa" detalhe; nunca lê mais blocos que o necessário).
function escolherNivel(niveis, grausPorPx) {
  let k = 0;
  for (let i = 1; i < niveis.length; i++) if (niveis[i].dx <= grausPorPx) k = i;
  return k;
}

// ── desenho: z/x/y → matriz de códigos 256×256 ──────────────────────
async function codigosDoTile(ler, cab, z, x, y, cacheIdx) {
  const { niveis, geo } = cab;
  const lonOeste = x / 2 ** z * 360 - 180;
  const grausPorPx = 360 / (TILE_PX * 2 ** z);
  const nivel = niveis[escolherNivel(niveis, grausPorPx)];
  const cols = new Int32Array(TILE_PX), linhas = new Int32Array(TILE_PX);
  for (let p = 0; p < TILE_PX; p++) {
    cols[p] = Math.floor((lonOeste + (p + 0.5) * grausPorPx - geo.x0) / nivel.dx);
    linhas[p] = Math.floor((geo.y0 - latDoPixel(z, y, p)) / nivel.dy);
  }
  const nbx = Math.ceil(nivel.largura / nivel.blocoL), nby = Math.ceil(nivel.altura / nivel.blocoA);
  const precisa = new Map();
  for (let py = 0; py < TILE_PX; py++) {
    const l = linhas[py]; if (l < 0 || l >= nivel.altura) continue;
    for (let px = 0; px < TILE_PX; px++) {
      const c = cols[px]; if (c < 0 || c >= nivel.largura) continue;
      const idx = Math.floor(l / nivel.blocoA) * nbx + Math.floor(c / nivel.blocoL);
      if (!precisa.has(idx)) precisa.set(idx, null);
    }
  }
  if (precisa.size > 16) throw new Error('cog-blocos-demais');   // proteção: nunca deveria passar de 4
  await Promise.all([...precisa.keys()].map(async idx => { precisa.set(idx, await lerBloco(ler, nivel, idx, cacheIdx)); }));
  const saida = new Uint8Array(TILE_PX * TILE_PX);
  for (let py = 0; py < TILE_PX; py++) {
    const l = linhas[py]; if (l < 0 || l >= nivel.altura) continue;
    const by = Math.floor(l / nivel.blocoA), ly = l - by * nivel.blocoA;
    for (let px = 0; px < TILE_PX; px++) {
      const c = cols[px]; if (c < 0 || c >= nivel.largura) continue;
      const bx = Math.floor(c / nivel.blocoL);
      const bloco = precisa.get(by * nbx + bx);
      saida[py * TILE_PX + px] = bloco[ly * nivel.blocoL + (c - bx * nivel.blocoL)];
    }
  }
  return { codigos: saida, vazio: precisa.size === 0, nby };
}

// ── PNG de paleta (tipo 3) com transparência no código 0 ────────────
// paleta: índice 0 = transparente; código → índice
const PALETA = (() => {
  const idx = new Uint8Array(256);           // código → índice da paleta (0 = vazio)
  const cores = [[0, 0, 0]];
  for (const c of LEGENDA.classes) {
    const h = c.cor.replace('#', '');
    idx[c.valor] = cores.length;
    cores.push([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]);
  }
  return { idx, cores };
})();

function pngDosCodigos(codigos) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(TILE_PX, 0); ihdr.writeUInt32BE(TILE_PX, 4);
  ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = Buffer.from(PALETA.cores.flat());
  const trns = Buffer.from(PALETA.cores.map((_, i) => (i === 0 ? 0 : 255)));
  const linhas = Buffer.alloc(TILE_PX * (TILE_PX + 1));
  for (let y = 0; y < TILE_PX; y++) {
    linhas[y * (TILE_PX + 1)] = 0;
    for (let x = 0; x < TILE_PX; x++) linhas[y * (TILE_PX + 1) + 1 + x] = PALETA.idx[codigos[y * TILE_PX + x]];
  }
  return montarPng(ihdr, [['PLTE', plte], ['tRNS', trns]], linhas);
}

// ── cache por instância quente da função (cabeçalho e índice de blocos) ─
const _cabecalhos = new Map();
const _indices = new Map();

function urlDoAno(ano) { return LEGENDA.url_ano.replace('{ano}', String(ano)); }
function anoValido(ano) { return Number.isInteger(ano) && ano >= LEGENDA.ano_min && ano <= LEGENDA.ano_max; }

async function mbTilePng(ano, z, x, y, { ler } = {}) {
  const leitor = ler || leitorHttp(urlDoAno(ano));
  let cab = ler ? null : _cabecalhos.get(ano);
  if (!cab) { cab = await lerCabecalho(leitor); if (!ler) _cabecalhos.set(ano, cab); }
  let cacheIdx = ler ? new Map() : _indices.get(ano);
  if (!cacheIdx) { cacheIdx = new Map(); _indices.set(ano, cacheIdx); }
  if (cacheIdx.size > 50000) cacheIdx.clear();
  const { codigos } = await codigosDoTile(leitor, cab, z, x, y, cacheIdx);
  return pngDosCodigos(codigos);
}

// Os arquivos abrem? Devolve '' ou o motivo. Em 28/12/2026 a MapBiomas fechou o
// acesso público ao bucket inteiro (403 em todo arquivo, inclusive no link que o
// site deles divulga); quando reabrir, a camada volta sozinha.
async function testarAcesso(fetchFn = fetch) {
  try { await leitorHttp(urlDoAno(LEGENDA.ano_max), fetchFn)(0, 16); return ''; }
  catch (err) { return String((err && err.message) || 'erro').replace(/[^\w.-]/g, '-').slice(0, 60); }
}

module.exports = { testarAcesso, mbTilePng, anoValido, urlDoAno, lerCabecalho, codigosDoTile, escolherNivel, pngDosCodigos, LEGENDA };
