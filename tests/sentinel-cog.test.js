// ── Sentinel-2 aberto: leitor do acervo e desenho do tile (api/_sentinel-cog.js) ──
// Executar: npx playwright test tests/sentinel-cog.test.js   (sem navegador, sem rede)
//
// Monta EM MEMÓRIA cenas com o formato do acervo (TIFF, UTM, 3 bandas
// intercaladas, deflate + predictor 2, blocos, 0,0,0 fora da faixa do satélite) e
// um índice falso com um quadro do Acre. Trava: posição UTM de cada pixel; a cena
// que não cobre tudo é completada pela de outra órbita; escolha da melhor cena do
// ano; filtro de nuvem; cena mais nova que o índice; falha de rede nunca vira
// imagem pela metade; e a "imagem vazia" é transparente de verdade.

const { test, expect } = require('@playwright/test');
const zlib = require('zlib');
const cog = require('../api/_sentinel-cog.js');
const { TILE_VAZIO } = require('../api/_cog.js');

const X0 = 600000, Y0 = 8900020, LADO = 549, DX = 200;   // 549 × 200 m = 109,8 km (o quadro inteiro)
const BLOCO = 256;

// TIFF clássico de uma versão só; cor(coluna, linha) → [r,g,b]
function tiff(cor) {
  const nb = Math.ceil(LADO / BLOCO), blocos = [];
  for (let by = 0; by < nb; by++) for (let bx = 0; bx < nb; bx++) {
    const raw = Buffer.alloc(BLOCO * BLOCO * 3);
    for (let y = 0; y < BLOCO; y++) {
      let ant = [0, 0, 0];
      for (let x = 0; x < BLOCO; x++) {
        const c = bx * BLOCO + x, l = by * BLOCO + y, v = c < LADO && l < LADO ? cor(c, l) : [0, 0, 0];
        for (let i = 0; i < 3; i++) raw[(y * BLOCO + x) * 3 + i] = (v[i] - ant[i]) & 255;
        ant = v;
      }
    }
    blocos.push(zlib.deflateSync(raw));
  }
  const n = blocos.length, ent = [
    [256, 4, 1, LADO], [257, 4, 1, LADO], [259, 3, 1, 8], [277, 3, 1, 3], [317, 3, 1, 2], [322, 3, 1, BLOCO], [323, 3, 1, BLOCO],
    [324, 4, n, 'off'], [325, 4, n, 'tam'], [33550, 12, 3, 'esc'], [33922, 12, 6, 'pto']];
  let pos = 8 + 2 + ent.length * 12 + 4;
  const onde = {}; for (const [k, t] of [['off', 4 * n], ['tam', 4 * n], ['esc', 24], ['pto', 48]]) { onde[k] = pos; pos += t; }
  const cab = Buffer.alloc(pos);
  cab.write('II', 0, 'latin1'); cab.writeUInt16LE(42, 2); cab.writeUInt32LE(8, 4); cab.writeUInt16LE(ent.length, 8);
  ent.forEach(([t, ty, c, v], i) => {
    const p = 10 + i * 12; cab.writeUInt16LE(t, p); cab.writeUInt16LE(ty, p + 2); cab.writeUInt32LE(c, p + 4);
    if (typeof v === 'string') cab.writeUInt32LE(onde[v], p + 8); else if (ty === 3) cab.writeUInt16LE(v, p + 8); else cab.writeUInt32LE(v, p + 8);
  });
  let o = pos; blocos.forEach((b, i) => { cab.writeUInt32LE(o, onde.off + 4 * i); cab.writeUInt32LE(b.length, onde.tam + 4 * i); o += b.length; });
  [DX, DX, 0].forEach((v, i) => cab.writeDoubleLE(v, onde.esc + 8 * i));
  [0, 0, 0, X0, Y0, 0].forEach((v, i) => cab.writeDoubleLE(v, onde.pto + 8 * i));
  return Buffer.concat([cab, ...blocos]);
}

// Cada cena com a sua cor; "leste" só cobre a metade leste do quadro
const VERDE = [30, 90, 40], AZUL = [20, 40, 160], CINZA = [200, 200, 200];
const cheia = cor => tiff(() => cor), leste = cor => tiff(c => (c >= LADO / 2 ? cor : [0, 0, 0]));
// beirada como no acervo: dois pixels quase pretos entre o vazio e a imagem; e uma lagoa escura no meio
const comBeirada = cor => tiff((c, l) => (c < 275 ? [0, 0, 0] : c < 277 ? [1, 1, 1] : c > 400 && c < 420 && l > 270 && l < 290 ? [2, 3, 5] : cor));
const ARQ = {
  S2A_19LFJ_20200728_0_L2A: leste(VERDE), S2B_19LFJ_20200910_0_L2A: cheia(AZUL), S2A_19LFJ_20200301_0_L2A: cheia(CINZA),
  S2B_19LFJ_20270105_0_L2A: cheia(CINZA),
};
const INDICE = { ate: '2026-12-28', ano_min: 2017, quadros: { '19LFJ': { epsg: 32719, x0: X0, y0: Y0,
  cenas: '200301A0,0,0,96;200728A0,1,50,39;200910B0,12,0,96;200920A0,70,0,96' } } };

function acervo({ arquivos = ARQ, buscar, agora } = {}) {
  const pedidos = [];
  const a = cog.criar({ indice: JSON.parse(JSON.stringify(INDICE)), agora: agora || (() => new Date('2026-12-28T12:00:00Z')),
    buscar: buscar || (async () => ({ ok: true, status: 200, text: async () => '<ListBucketResult/>' })),
    leitorDe: url => async (i, n) => {
      const nome = url.split('/').at(-2); pedidos.push([nome, url.split('/').at(-1), i, n]);
      if (arquivos[nome] === 'queda') throw new Error('fetch failed');
      if (!arquivos[nome]) throw new Error('cog-http-404');
      return arquivos[nome].subarray(i, i + n);
    } });
  return { ...a, pedidos };
}
// tile XYZ que contém o ponto UTM dado (busca simples em lat/lon)
const tileDe = (lat, lon, z) => { const n = 2 ** z, r = lat * Math.PI / 180; return [z, Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n)]; };
const px = (r, x, y) => [...r.saida.slice((y * 256 + x) * 4, (y * 256 + x) * 4 + 4)];

test('projeção UTM igual à do pyproj, inclusive fora da zona', () => {
  for (const [zona, lat, lon, e, n] of [[19, -10.02, -67.87, 623842.9373, 8892163.7324], [18, -7.6, -72.9, 731688.6563, 9159360.6085],
    [19, -8.0, -73.2, 36761.7715, 9113336.0015], [18, -9.5, -70.1, 1038443.7129, 8946061.4289]]) {
    const [ce, cn] = cog.utm(lat, lon, zona);
    expect(Math.abs(ce - e)).toBeLessThan(0.001); expect(Math.abs(cn - n)).toBeLessThan(0.001);
  }
});

test('melhor cena do ano: só época seca, menos nuvem; a de outra órbita completa o que falta', async () => {
  const a = acervo();
  // centro do quadro (E 654.900): a oeste a cena verde não tem imagem, a leste tem
  const r = await a.tileDoAno(...tileDe(-10.45, -67.586, 10), 2020);
  expect(r.pintados).toBe(256 * 256);
  const cores = new Set(); for (let x = 0; x < 256; x += 5) cores.add(px(r, x, 128).join());
  expect([...cores].sort()).toEqual([[...AZUL, 255].join(), [...VERDE, 255].join()].sort());
  // a verde (1% de nuvem) manda onde existe: o lado leste é todo dela
  expect(px(r, 255, 128)).toEqual([...VERDE, 255]);
  expect(px(r, 0, 128)).toEqual([...AZUL, 255]);
  // a divisa cai na coluna certa: E = 654.920 (coluna 274,5 → 275 do arquivo)
  const [z, x, y] = tileDe(-10.45, -67.586, 10);
  const corte = [...Array(256).keys()].find(i => px(r, i, 128)[1] === VERDE[1]);
  const lat = 180 / Math.PI * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * (y + 128.5 / 256) / 2 ** z));
  const [e] = cog.utm(lat, (x + (corte + 0.5) / 256) / 2 ** z * 360 - 180, 19);
  expect(Math.abs(e - (X0 + 276 * DX))).toBeLessThan(DX);          // um pixel para dentro: a beirada da faixa não se pinta
  // a cena de março, sem nuvem nenhuma, fica fora: não é época seca
  expect(r.cenas).not.toContain('S2A_19LFJ_20200301_0_L2A');
});

test('entre cenas igualmente limpas, prefere a mais perto de agosto; reprocessada vale a última', () => {
  const a = acervo();
  const c = l => cog.lerCena('19LFJ', l);
  const r = a.escolherDoAno([c('200502A0,0,0,39'), c('200803A0,1,0,39'), c('201020A0,0,0,39'), c('200805B0,40,0,96')], 2020);
  expect(r.map(x => x.chave)).toEqual(['200803A0', '200805B0', '201020A0', '200502A0']);   // 20/out está mais perto de 1º/ago que 2/mai
  expect(a.semRepetir([c('200803A0,1,0,39'), c('200803A1,2,0,39'), c('200803B0,2,0,96')]).map(x => x.chave)).toEqual(['200803A1', '200803B0']);
});

test('cena do dia: filtro de nuvem, dia sem cena fica vazio, fora do Acre fica vazio', async () => {
  const a = acervo(), t = tileDe(-10.45, -67.3, 12);
  expect((await a.tileDaData(...t, '2020-09-10', 30)).pintados).toBe(65536);
  expect((await a.tileDaData(...t, '2020-09-10', 5)).pintados).toBe(0);
  expect(await a.tileDaData(...t, '2020-09-11', 100)).toMatchObject({ pintados: 0, quadros: 1 });
  expect(await a.tileDaData(...tileDe(-23.5, -46.6, 12), '2020-09-10', 100)).toMatchObject({ pintados: 0, quadros: 0 });
  // cena que o índice cita e o acervo não tem mais: segue sem ela, não quebra
  expect((await a.tileDaData(...t, '2020-09-20', 100)).pintados).toBe(0);
});

test('zoom afastado usa a miniatura; perto lê só o cabeçalho e os blocos que o tile toca', async () => {
  const a = acervo(), t = tileDe(-10.45, -67.3, 13);
  await a.tileDaData(...t, '2020-09-10', 100);
  expect(new Set(a.pedidos.map(p => p[1]))).toEqual(new Set(['TCI.tif']));
  expect(a.pedidos.length).toBeLessThanOrEqual(5);          // cabeçalho + até 4 blocos
  const antes = a.pedidos.length; await a.tileDaData(...t, '2020-09-10', 100);
  expect(a.pedidos.length).toBe(antes);                       // o mesmo tile não relê nada
  const b = acervo(); await b.tileDaData(...tileDe(-10.45, -67.3, 9), '2020-09-10', 100);
  expect(new Set(b.pedidos.map(p => p[1]))).toEqual(new Set(['L2A_PVI.tif']));
});

test('queda de rede em uma cena derruba o tile inteiro (nunca metade de imagem guardada como certa)', async () => {
  const a = acervo({ arquivos: { ...ARQ, S2B_19LFJ_20200910_0_L2A: 'queda' } });
  await expect(a.tileDoAno(...tileDe(-10.45, -67.586, 10), 2020)).rejects.toThrow('fetch failed');
});

test('datas: caixa pequena, nuvem do dia, dia que não cobre tudo e cena mais nova que o índice', async () => {
  const caixa = [-67.6, -10.5, -67.5, -10.4];
  const quieto = acervo();
  expect(await quieto.datas(caixa, '2020-06-01')).toEqual([
    { data: '2020-09-20', nuvem: 70 }, { data: '2020-09-10', nuvem: 12 }, { data: '2020-07-28', nuvem: 1, parte: true }]);
  const pedidos = [];
  const buscar = async url => {
    pedidos.push(url);
    if (url.includes('prefix=')) return { ok: true, status: 200, text: async () => (url.includes('/2027/1/') ? '<Prefix>sentinel-s2-l2a-cogs/19/L/FJ/2027/1/S2B_19LFJ_20270105_0_L2A/</Prefix>' : '') };
    return { ok: true, status: 200, text: async () => JSON.stringify({ properties: { 'eo:cloud_cover': 3.4, 's2:nodata_pixel_percentage': 0, 's2:product_uri': 'S2B_MSIL2A_20270105T145731_N0511_R039_T19LFJ_x.SAFE' } }) };
  };
  const a = acervo({ buscar, agora: () => new Date('2027-01-20T12:00:00Z') });
  expect(await a.datas(caixa, '2026-12-01')).toEqual([{ data: '2027-01-05', nuvem: 3 }]);
  expect(pedidos.filter(u => u.includes('prefix=')).map(u => u.split('/').slice(-3, -1).join('/'))).toEqual(['2026/12', '2027/1']);
  expect((await a.tileDaData(...tileDe(-10.45, -67.3, 12), '2027-01-05', 30)).pintados).toBe(65536);
  expect(pedidos.length).toBe(3);                              // guardado: não pergunta de novo
  // acervo sem resposta: a lista do índice continua valendo
  const fora = acervo({ buscar: async () => { throw new Error('rede') }, agora: () => new Date('2027-01-20T12:00:00Z') });
  expect((await fora.datas(caixa, '2020-06-01')).length).toBe(3);
});

test('PNG: cor real quando cheio, com transparência onde não há imagem; "imagem vazia" é transparente', async ({ page }) => {
  const a = acervo();
  const ler = async buf => page.evaluate(async b64 => {
    const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = (a, b) => [...x.getImageData(a, b, 1, 1).data]; return { l: i.width, a: d(0, i.height >> 1), z: d(i.width - 1, i.height >> 1) };
  }, buf.toString('base64'));
  const cheio = await ler(a.png(await a.tileDaData(...tileDe(-10.45, -67.3, 12), '2020-09-10', 100)));
  expect(cheio).toEqual({ l: 256, a: [...AZUL, 255], z: [...AZUL, 255] });
  const meio = await ler(a.png(await a.tileDaData(...tileDe(-10.45, -67.586, 10), '2020-07-28', 100)));
  expect(meio.a[3]).toBe(0); expect(meio.z).toEqual([...VERDE, 255]);
  // até 28/12/2026 a "imagem vazia" dos proxies era um PNG corrompido, pintado de PRETO opaco
  expect((await ler(TILE_VAZIO)).a[3]).toBe(0);
});

test('beirada quase preta da faixa não aparece na emenda; lagoa escura no meio da imagem continua lá', async () => {
  const a = acervo({ arquivos: { ...ARQ, S2A_19LFJ_20200728_0_L2A: comBeirada(VERDE) } });
  const r = await a.tileDoAno(...tileDe(-10.45, -67.586, 10), 2020);
  expect(r.pintados).toBe(65536);
  let escuros = 0; for (let k = 0; k < 65536; k++) if (r.saida[k * 4] < 15 && r.saida[k * 4 + 1] < 30) escuros++;
  expect(escuros).toBe(0);
  // só a cena verde, no dia dela: a lagoa é desenhada, não vira furo
  const E = X0 + 410 * DX, N = Y0 - 280 * DX;
  let lat = -10.4, lon = -67.4; for (let i = 0; i < 20; i++) { const [e, n] = cog.utm(lat, lon, 19); lon += (E - e) / 109500; lat += (N - n) / 110600; }
  const [z, x, y] = tileDe(lat, lon, 12), d = await a.tileDaData(z, x, y, '2020-07-28', 100);
  const n2 = 2 ** z, rad = lat * Math.PI / 180;
  const cx = Math.floor(((lon + 180) / 360 * n2 - x) * 256), cy = Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * n2 - y) * 256);
  expect(px(d, cx, cy)).toEqual([2, 3, 5, 255]);
});
