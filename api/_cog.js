// SIGUC-AC · leitura de Cloud Optimized GeoTIFF por faixa de bytes + PNG
//
// Parte comum dos tiles que o servidor desenha a partir de arquivos públicos:
// api/_mapbiomas-cog.js (classe de uso do solo) e api/_sentinel-cog.js (foto).
// Lê só o cabeçalho e os blocos pedidos. Aceita TIFF e BigTIFF, 8 bits,
// deflate, predictor 2, uma ou mais bandas intercaladas. Nenhuma dependência:
// zlib do Node. O prefixo `_` faz a Vercel não transformar isto em função.

const zlib = require('zlib');

const TILE_PX = 256;
const CABECALHO_BYTES = 131072;          // as 10 IFDs do MapBiomas cabem aqui (conferido)

// ── leitura por faixa ───────────────────────────────────────────────
// `ler(inicio, tamanho)` → Buffer. Injetável (o teste usa um TIFF em memória).
function leitorHttp(url, fetchFn = fetch) {
  return async (inicio, tamanho) => {
    const pedir = () => fetchFn(url, {
      headers: { Range: `bytes=${inicio}-${inicio + tamanho - 1}`, 'User-Agent': 'Sigabio/1.0 (SEMA-AC)' },
      signal: AbortSignal.timeout(12000),
    });
    // uma repetição para queda de conexão ou erro passageiro do servidor
    let r = await pedir().catch(() => null);
    if (!r || r.status >= 500) r = await pedir();
    if (r.status !== 206 && r.status !== 200) throw new Error(`cog-http-${r.status}`);
    const b = Buffer.from(await r.arrayBuffer());
    // servidor que ignorou o Range devolve o arquivo todo: recorta
    return r.status === 200 && b.length > tamanho ? b.subarray(inicio, inicio + tamanho) : b;
  };
}

const TAM_TIPO = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8, 17: 8, 18: 8 };

function lerValor(buf, pos, tipo) {
  switch (tipo) {
    case 1: case 7: return buf.readUInt8(pos);
    case 3: return buf.readUInt16LE(pos);
    case 4: return buf.readUInt32LE(pos);
    case 16: return Number(buf.readBigUInt64LE(pos));
    case 12: return buf.readDoubleLE(pos);
    default: throw new Error(`tiff-tipo-${tipo}`);
  }
}

// ── cabeçalho: IFDs (nível 0 + versões reduzidas) ───────────────────
async function lerCabecalho(ler, bytes = CABECALHO_BYTES) {
  let cab = await ler(0, bytes);
  if (cab.toString('latin1', 0, 2) !== 'II') throw new Error('tiff-nao-little-endian');
  const big = cab.readUInt16LE(2) === 43;
  if (!big && cab.readUInt16LE(2) !== 42) throw new Error('tiff-invalido');
  const garantir = async (fim) => { if (fim > cab.length) cab = Buffer.concat([cab, await ler(cab.length, fim - cab.length + Math.min(bytes, 65536))]); };

  let off = big ? Number(cab.readBigUInt64LE(8)) : cab.readUInt32LE(4);
  const niveis = [];
  while (off && niveis.length < 32) {
    await garantir(off + 16);
    const n = big ? Number(cab.readBigUInt64LE(off)) : cab.readUInt16LE(off);
    const tamEnt = big ? 20 : 12, ini = off + (big ? 8 : 2);
    await garantir(ini + n * tamEnt + 8);
    const tags = {};
    for (let i = 0; i < n; i++) {
      const p = ini + i * tamEnt;
      const tag = cab.readUInt16LE(p), tipo = cab.readUInt16LE(p + 2);
      const cont = big ? Number(cab.readBigUInt64LE(p + 4)) : cab.readUInt32LE(p + 4);
      const posValor = p + (big ? 12 : 8);
      const tam = (TAM_TIPO[tipo] || 1) * cont;
      const cabe = tam <= (big ? 8 : 4);
      const ondeDados = cabe ? posValor : (big ? Number(cab.readBigUInt64LE(posValor)) : cab.readUInt32LE(posValor));
      tags[tag] = { tipo, cont, ondeDados, cabe };
    }
    const um = async (t) => { const x = tags[t]; if (!x) return undefined; await garantir(x.ondeDados + (TAM_TIPO[x.tipo] || 1)); return lerValor(cab, x.ondeDados, x.tipo); };
    const varios = async (t) => { const x = tags[t]; if (!x) return undefined; const s = TAM_TIPO[x.tipo]; await garantir(x.ondeDados + s * x.cont); return Array.from({ length: x.cont }, (_, k) => lerValor(cab, x.ondeDados + k * s, x.tipo)); };
    const nivel = {
      largura: await um(256), altura: await um(257),
      blocoL: await um(322), blocoA: await um(323),
      compressao: await um(259), preditor: (await um(317)) || 1,
      amostras: (await um(277)) || 1,          // bandas por pixel, intercaladas (1 = classe, 3 = cor)
      offsets: tags[324], contagens: tags[325],
    };
    if (!nivel.blocoL || !nivel.offsets) throw new Error('tiff-sem-blocos');
    if (nivel.compressao !== 8 && nivel.compressao !== 32946 && nivel.compressao !== 1) throw new Error(`tiff-compressao-${nivel.compressao}`);
    if (niveis.length === 0) {
      const escala = await varios(33550), ponto = await varios(33922);
      if (!escala || !ponto) throw new Error('tiff-sem-georreferencia');
      nivel.geo = { x0: ponto[3] - ponto[0] * escala[0], y0: ponto[4] + ponto[1] * escala[1], dx: escala[0], dy: escala[1] };
    }
    niveis.push(nivel);
    const posProx = ini + n * tamEnt;
    off = big ? Number(cab.readBigUInt64LE(posProx)) : cab.readUInt32LE(posProx);
  }
  // tamanho do pixel de cada versão reduzida, proporcional ao nível 0
  const g = niveis[0].geo;
  for (const nv of niveis) { nv.dx = g.dx * niveis[0].largura / nv.largura; nv.dy = g.dy * niveis[0].altura / nv.altura; }
  return { niveis, geo: g, bytes: cab };
}

// ── bloco: offset + tamanho + descompressão ─────────────────────────
async function lerBloco(ler, nivel, idx, cacheIdx) {
  const chave = `${nivel.largura}:${idx}`;
  let pos = cacheIdx && cacheIdx.get(chave);
  if (!pos) {
    const o = nivel.offsets, c = nivel.contagens;
    const so = TAM_TIPO[o.tipo], sc = TAM_TIPO[c.tipo];
    const [bo, bc] = await Promise.all([ler(o.ondeDados + idx * so, so), ler(c.ondeDados + idx * sc, sc)]);
    pos = { inicio: lerValor(bo, 0, o.tipo), tamanho: lerValor(bc, 0, c.tipo) };
    if (cacheIdx) cacheIdx.set(chave, pos);
  }
  const am = nivel.amostras || 1, passo = nivel.blocoL * am;
  const n = passo * nivel.blocoA;
  if (!pos.tamanho) return new Uint8Array(n);              // bloco vazio = sem dado
  const bruto = await ler(pos.inicio, pos.tamanho);
  const px = nivel.compressao === 1 ? bruto : zlib.inflateSync(bruto);
  const out = new Uint8Array(px.buffer, px.byteOffset, Math.min(px.length, n));
  if (nivel.preditor === 2) {                               // diferença horizontal, 8 bits
    for (let l = 0; l < nivel.blocoA; l++) {
      const b = l * passo;
      for (let i = am; i < passo; i++) out[b + i] = (out[b + i] + out[b + i - am]) & 255;
    }
  }
  return out;
}

// lat de cada linha de pixel de um tile Web Mercator (centro do pixel)
function latDoPixel(z, y, py) {
  const n = Math.PI - 2 * Math.PI * (y + (py + 0.5) / TILE_PX) / 2 ** z;
  return 180 / Math.PI * Math.atan(Math.sinh(n));
}

// ── PNG ─────────────────────────────────────────────────────────────
const TABELA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = TABELA_CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'latin1'), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(dados.length); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
  return Buffer.concat([len, t, dados, crc]);
}

// `ihdr` de 13 bytes, blocos extras [[tipo, dados]] e as linhas já com o byte de filtro
function montarPng(ihdr, extras, linhas) {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    bloco('IHDR', ihdr), ...extras.map(([t, d]) => bloco(t, d)),
    bloco('IDAT', zlib.deflateSync(linhas, { level: 6 })), bloco('IEND', Buffer.alloc(0)),
  ]);
}

// Imagem 1×1 TRANSPARENTE para "sem imagem aqui". Montada, nunca colada em
// base64: a que os proxies usavam até 28/12/2026 estava corrompida, e o navegador
// pintava preto opaco por cima do mapa ("o Sentinel fica escuro").
const TILE_VAZIO = (() => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6;
  return montarPng(ihdr, [], Buffer.alloc(5));
})();

module.exports = { TILE_VAZIO, TILE_PX, leitorHttp, lerCabecalho, lerBloco, latDoPixel, montarPng };
