// SIGUC-AC · Sentinel-2 aberto — tile XYZ desenhado a partir do acervo público
//
// Fonte: `sentinel-cogs` na AWS (Element 84): as cenas Sentinel-2 L2A do
// Copernicus, uma pasta por cena, sem chave e sem cota. Cada cena traz a cor
// real pronta (TCI.tif, 10 m, 3 bandas) e uma miniatura (L2A_PVI.tif, 320 m).
// Este módulo lê SÓ os blocos que caem no tile e devolve PNG; o `_` do nome faz
// a Vercel não o transformar em função. Quem atende o pedido é api/sentinel.js.
//
// Que cenas existem vem de data/sentinel/cenas.json (scripts/sentinel_cenas.py);
// o que for mais novo que o índice é procurado no próprio acervo.
//
// O Acre cabe em 34 quadros de 110 km (grade MGRS, zonas UTM 18 e 19) que se
// sobrepõem ~10 km. Cada satélite passa em faixas (órbitas): num quadro cortado
// por duas faixas, nenhuma cena cobre tudo — por isso o desenho vai por rodadas:
// a 1ª cena de cada quadro e, no que ficou vazio, a 2ª, a 3ª…

const { TILE_PX, leitorHttp, lerCabecalho, lerBloco, latDoPixel, montarPng } = require('./_cog.js');

const BALDE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/';
const LADO_QUADRO = 109800;              // m
const Z_MIN = 5, Z_MAX = 16;
const Z_MINIATURA = 9;                   // até aqui o pixel do tile tem ≥ 300 m: basta a miniatura
const RODADAS = 5;                       // cenas tentadas, no máximo, em cada quadro

// ── projeção: lat/lon → UTM (série de Krüger, erro < 1 mm) ──────────
const A = 6378137, F = 1 / 298.257223563, N_ = F / (2 - F);
const RAIO = A / (1 + N_) * (1 + N_ ** 2 / 4 + N_ ** 4 / 64);
const ALFA = [
  N_ / 2 - 2 / 3 * N_ ** 2 + 5 / 16 * N_ ** 3,
  13 / 48 * N_ ** 2 - 3 / 5 * N_ ** 3,
  61 / 240 * N_ ** 3,
];
const E_ = Math.sqrt(F * (2 - F));
function utm(lat, lon, zona) {
  const f = lat * Math.PI / 180, l = (lon - (zona * 6 - 183)) * Math.PI / 180;
  const t = Math.sinh(Math.atanh(Math.sin(f)) - E_ * Math.atanh(E_ * Math.sin(f)));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  ALFA.forEach((a, i) => {
    const k = 2 * (i + 1);
    x += a * Math.cos(k * xi) * Math.sinh(k * eta);
    y += a * Math.sin(k * xi) * Math.cosh(k * eta);
  });
  return [500000 + 0.9996 * RAIO * x, 10000000 + 0.9996 * RAIO * y];
}

// ── índice de cenas ─────────────────────────────────────────────────
// 'AAMMDD'+satélite+sequência, nuvem %, sem imagem %, órbita
function lerCena(quadro, linha) {
  const [chave, nuvem, vazio, orbita] = linha.split(',');
  return cena(quadro, chave, Number(nuvem), Number(vazio), Number(orbita));
}
function cena(quadro, chave, nuvem, vazio, orbita) {
  const data = `20${chave.slice(0, 2)}-${chave.slice(2, 4)}-${chave.slice(4, 6)}`;
  return { quadro, chave, data, nuvem, vazio, orbita,
    nome: `S2${chave[6]}_${quadro}_20${chave.slice(0, 6)}_${chave[7]}_L2A` };
}
function pasta(quadro, data) {
  return `sentinel-s2-l2a-cogs/${Number(quadro.slice(0, 2))}/${quadro[2]}/${quadro.slice(3)}/${data.slice(0, 4)}/${Number(data.slice(5, 7))}/`;
}

function criar({ indice, buscar = fetch, agora = () => new Date(), leitorDe } = {}) {
  const idx = indice || require('../data/sentinel/cenas.json');
  const quadros = Object.entries(idx.quadros).map(([codigo, q]) => ({ codigo, zona: q.epsg % 100, x0: q.x0, y0: q.y0, bruto: q.cenas }));
  const porCodigo = new Map(quadros.map(q => [q.codigo, q]));
  const cenasDe = q => (q.cenas ||= (q.bruto ? q.bruto.split(';') : []).map(l => lerCena(q.codigo, l)));

  // ── cenas mais novas que o índice, lidas do acervo ────────────────
  const _novas = new Map();              // código → { em, cenas (promessa) }
  async function texto(url) {
    const pedir = () => buscar(url, { headers: { 'User-Agent': 'Sigabio/1.0 (SEMA-AC)' }, signal: AbortSignal.timeout(10000) });
    let r = await pedir().catch(() => null);
    if (!r || r.status >= 500) r = await pedir();
    if (!r.ok) throw new Error(`acervo-http-${r.status}`);
    return r.text();
  }
  async function lerNovas(q) {
    const conhecidas = new Set(cenasDe(q).map(c => c.chave));
    const hoje = agora().toISOString().slice(0, 10), meses = [];
    // mês do índice em diante; cena às vezes entra no acervo com atraso
    for (let [a, m] = [Number(idx.ate.slice(0, 4)), Number(idx.ate.slice(5, 7))];
      `${a}-${String(m).padStart(2, '0')}` <= hoje.slice(0, 7); m === 12 ? (a++, m = 1) : m++) meses.push(`${a}-${String(m).padStart(2, '0')}-01`);
    const nomes = (await Promise.all(meses.map(async d => {
      const x = await texto(`${BALDE}?list-type=2&delimiter=/&prefix=${pasta(q.codigo, d)}`);
      return [...x.matchAll(/\/S2([A-D])_\w{5}_20(\d{6})_(\d)_L2A\/<\/Prefix>/g)].map(k => k[2] + k[1] + k[3]);
    }))).flat().filter(k => !conhecidas.has(k));
    const lidas = await Promise.all(nomes.map(async chave => {
      const c = cena(q.codigo, chave, 100, 0, 0);
      try {
        const p = JSON.parse(await texto(`${BALDE}${pasta(q.codigo, c.data)}${c.nome}/${c.nome}.json`)).properties;
        const orb = /_R(\d{3})_/.exec(p['s2:product_uri'] || '');
        // sem medição de nuvem válida (vem 0% com aviso à parte): fora, como no script do índice
        if (typeof p['eo:cloud_cover'] !== 'number' || p['sentinel:valid_cloud_cover'] === false || !orb) return null;
        return { ...c, nuvem: Math.round(p['eo:cloud_cover']), vazio: Math.round(p['s2:nodata_pixel_percentage'] || 0), orbita: Number(orb[1]) };
      } catch (_) { return null; }         // cena ainda sendo gravada no acervo
    }));
    return lidas.filter(Boolean);
  }
  // Nunca lança: sem o acervo, vale o índice.
  async function cenasNovas(q) {
    const g = _novas.get(q.codigo), t = agora().getTime();
    if (g && t - g.em < 3600e3) return g.cenas;
    const cenas = lerNovas(q).catch(err => {
      console.error('[sentinel] novas', q.codigo, err && err.message);
      _novas.delete(q.codigo);
      return [];
    });
    _novas.set(q.codigo, { em: t, cenas });
    return cenas;
  }
  const precisaDoAcervo = data => data >= `${idx.ate.slice(0, 7)}-01`;

  // Melhor cena do ano: a menos nublada da época seca (mai–out) em cada órbita,
  // de preferência perto de 1º/ago — assim dois anos se comparam na mesma época.
  // Depois as segundas opções, para tapar o que a primeira não cobre.
  function escolherDoAno(cenas, ano) {
    const alvo = Date.UTC(ano, 7, 1);
    const seca = cenas.filter(c => c.data >= `${ano}-05-01` && c.data <= `${ano}-10-31` && c.vazio < 98)
      .map(c => ({ c, nota: c.nuvem + Math.abs(Date.parse(c.data) - alvo) / 86400e3 / 30 }))
      .sort((a, b) => a.nota - b.nota);
    const vez = new Map(), marcadas = seca.map(({ c, nota }) => {
      const k = vez.get(c.orbita) || 0; vez.set(c.orbita, k + 1);
      return { c, k, ordem: nota + c.vazio / 10 };
    });
    return marcadas.sort((a, b) => a.k - b.k || a.ordem - b.ordem).slice(0, RODADAS).map(m => m.c);
  }
  // a mesma cena reprocessada (dia, satélite e órbita iguais): fica a última
  function semRepetir(cenas) {
    const m = new Map();
    for (const c of cenas) {
      const k = `${c.chave.slice(0, 7)}:${c.orbita}`, a = m.get(k);
      if (!a || a.chave < c.chave) m.set(k, c);
    }
    return [...m.values()];
  }

  // ── leitura dos arquivos, com memória curta por instância ─────────
  const _arquivos = new Map();           // url → promessa { niveis, geo, ler, indices }
  const _blocos = new Map();             // url:nível:bloco → { px (promessa), n }
  let _bytesBlocos = 0;
  const limitar = (mapa, max) => { while (mapa.size > max) mapa.delete(mapa.keys().next().value); };

  function abrirArquivo(c, miniatura) {
    const url = `${BALDE}${pasta(c.quadro, c.data)}${c.nome}/${miniatura ? 'L2A_PVI.tif' : 'TCI.tif'}`;
    let p = _arquivos.get(url);
    if (!p) {
      p = (async () => {
        const http = leitorDe ? leitorDe(url) : leitorHttp(url, buscar);
        // miniatura: ~230 KB, vem inteira num pedido só. Cena: 16 KB bastam para o cabeçalho.
        const cab = await lerCabecalho(http, miniatura ? 400000 : 16384);
        const ler = async (i, n) => (i + n <= cab.bytes.length ? cab.bytes.subarray(i, i + n) : http(i, n));
        return { url, ...cab, ler, indices: new Map() };
      })();
      p.catch(() => _arquivos.delete(url));
      _arquivos.set(url, p); limitar(_arquivos, 300);
    }
    return p;
  }
  function blocoDe(arq, nivel, i) {
    const chave = `${arq.url}:${nivel.largura}:${i}`;
    let b = _blocos.get(chave);
    if (b) { _blocos.delete(chave); _blocos.set(chave, b); return b.px; }        // usado agora = fim da fila
    b = { n: nivel.blocoL * nivel.blocoA * nivel.amostras, px: lerBloco(arq.ler, nivel, i, arq.indices) };
    b.px.catch(() => { if (_blocos.delete(chave)) _bytesBlocos -= b.n; });
    _blocos.set(chave, b); _bytesBlocos += b.n;
    for (const [k, v] of _blocos) { if (_bytesBlocos <= 160e6 || k === chave) break; _blocos.delete(k); _bytesBlocos -= v.n; }
    return b.px;
  }

  // Versão reduzida cujo pixel ainda serve ao do tile (até 15% maior: 20 m para 18,8 m)
  function escolherNivel(niveis, mPorPx) {
    let k = 0;
    for (let i = 1; i < niveis.length; i++) if (niveis[i].dx <= mPorPx * 1.15) k = i;
    return niveis[k];
  }

  // ── desenho ───────────────────────────────────────────────────────
  // posição UTM de cada pixel do tile: calculada numa malha de 17×17 e
  // interpolada (erro < 1 cm no zoom 9, muito menor que o pixel)
  const MALHA = 16;
  function posicoes(z, x, y, zona) {
    const e = new Float64Array(TILE_PX * TILE_PX), n = new Float64Array(TILE_PX * TILE_PX);
    const passo = TILE_PX / MALHA, nos = [];
    for (let j = 0; j <= MALHA; j++) for (let i = 0; i <= MALHA; i++) {
      const lon = (x + (i * passo) / TILE_PX) / 2 ** z * 360 - 180;
      nos.push(utm(latDoPixel(z, y, j * passo - 0.5), lon, zona));
    }
    for (let py = 0; py < TILE_PX; py++) {
      const v = (py + 0.5) / passo, j = Math.floor(v), fv = v - j;
      for (let px = 0; px < TILE_PX; px++) {
        const u = (px + 0.5) / passo, i = Math.floor(u), fu = u - i;
        const a = nos[j * (MALHA + 1) + i], b = nos[j * (MALHA + 1) + i + 1];
        const c = nos[(j + 1) * (MALHA + 1) + i], d = nos[(j + 1) * (MALHA + 1) + i + 1];
        const k = py * TILE_PX + px;
        e[k] = (a[0] * (1 - fu) + b[0] * fu) * (1 - fv) + (c[0] * (1 - fu) + d[0] * fu) * fv;
        n[k] = (a[1] * (1 - fu) + b[1] * fu) * (1 - fv) + (c[1] * (1 - fu) + d[1] * fu) * fv;
      }
    }
    return { e, n };
  }

  async function pintar(saida, pixels, pos, c, z, y) {
    const mPorPx = 40075016.686 / (TILE_PX * 2 ** z) * Math.cos(latDoPixel(z, y, TILE_PX / 2) * Math.PI / 180);
    const arq = await abrirArquivo(c, z <= Z_MINIATURA);
    const nv = escolherNivel(arq.niveis, mPorPx), g = arq.geo;
    const nbx = Math.ceil(nv.largura / nv.blocoL);
    const col = k => (pos.e[k] - g.x0) / nv.dx - 0.5, lin = k => (g.y0 - pos.n[k]) / nv.dy - 0.5;
    const cx = v => (v < 0 ? 0 : v >= nv.largura ? nv.largura - 1 : v), ly = v => (v < 0 ? 0 : v >= nv.altura ? nv.altura - 1 : v);
    const precisa = new Map();
    const bl = (c0, l0) => Math.floor(l0 / nv.blocoA) * nbx + Math.floor(c0 / nv.blocoL);
    for (const k of pixels) {
      const c0 = Math.floor(col(k)), l0 = Math.floor(lin(k));
      for (const b of [bl(cx(c0), ly(l0)), bl(cx(c0 + 1), ly(l0)), bl(cx(c0), ly(l0 + 1)), bl(cx(c0 + 1), ly(l0 + 1))]) if (!precisa.has(b)) precisa.set(b, null);
    }
    if (precisa.size > 20) throw new Error('cena-blocos-demais');
    await Promise.all([...precisa.keys()].map(async b => { precisa.set(b, await blocoDe(arq, nv, b)); }));
    const am = nv.amostras;
    const onde = (c0, l0) => [precisa.get(bl(c0, l0)), ((l0 % nv.blocoA) * nv.blocoL + (c0 % nv.blocoL)) * am];
    const vazio = ([b, o]) => b && !(b[o] | b[o + 1] | b[o + 2]);    // 0,0,0 = fora da faixa do satélite
    // Na beirada da faixa vêm pixels quase pretos (1/1/1, 2/4/5) já misturados com o
    // vazio. Só contam como borda com vazio de verdade a até 4 pixels: sombra e rio
    // escuro no meio da imagem continuam desenhados.
    const beirada = (c0, l0) => {
      const [b, o] = onde(c0, l0);
      if (b[o] > 6 || b[o + 1] > 6 || b[o + 2] > 6) return false;
      for (let d = 1; d <= 4; d++) for (const [i, j] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) if (vazio(onde(cx(c0 + i), ly(l0 + j)))) return true;
      return false;
    };
    for (const k of pixels) {
      const fc = col(k), fl = lin(k), c0 = Math.floor(fc), l0 = Math.floor(fl), u = fc - c0, v = fl - l0;
      const p = [onde(cx(c0), ly(l0)), onde(cx(c0 + 1), ly(l0)), onde(cx(c0), ly(l0 + 1)), onde(cx(c0 + 1), ly(l0 + 1))];
      // O último pixel da faixa já vem misturado com o vazio (linha escura na emenda):
      // perto dele não se pinta, e a cena de outra órbita entra no lugar.
      if (p.some(vazio) || vazio(onde(cx(c0 - 1), ly(l0 - 1))) || vazio(onde(cx(c0 + 2), ly(l0 - 1)))
        || vazio(onde(cx(c0 - 1), ly(l0 + 2))) || vazio(onde(cx(c0 + 2), ly(l0 + 2)))) continue;
      if (beirada(cx(c0), ly(l0)) || beirada(cx(c0 + 1), ly(l0)) || beirada(cx(c0), ly(l0 + 1)) || beirada(cx(c0 + 1), ly(l0 + 1))) continue;
      const s = k * 4, w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      for (let i = 0; i < 3; i++) saida[s + i] = Math.round(p[0][0][p[0][1] + i] * w[0] + p[1][0][p[1][1] + i] * w[1] + p[2][0][p[2][1] + i] * w[2] + p[3][0][p[3][1] + i] * w[3]);
      saida[s + 3] = 255;
    }
  }

  // `cenasPorQuadro(quadro)` → lista na ordem de preferência
  async function desenhar(z, x, y, cenasPorQuadro) {
    const saida = new Uint8ClampedArray(TILE_PX * TILE_PX * 4), total = TILE_PX * TILE_PX;
    const pos = new Map();
    const alvo = [];
    for (const zona of [...new Set(quadros.map(q => q.zona))]) pos.set(zona, posicoes(z, x, y, zona));
    const dentro = (q, k) => { const p = pos.get(q.zona); return p.e[k] >= q.x0 && p.e[k] < q.x0 + LADO_QUADRO && p.n[k] <= q.y0 && p.n[k] > q.y0 - LADO_QUADRO; };
    for (const q of quadros) { let toca = false; for (let k = 0; k < total && !toca; k++) toca = dentro(q, k); if (toca) alvo.push(q); }
    if (!alvo.length) return { saida, pintados: 0, quadros: 0 };
    const listas = await Promise.all(alvo.map(q => cenasPorQuadro(q)));
    const usadas = new Set();
    let falha = null, pintados = 0;
    for (let r = 0; r < RODADAS; r++) {
      const lotes = alvo.map(() => []);
      for (let k = 0; k < total; k++) {
        if (saida[k * 4 + 3]) continue;
        const i = alvo.findIndex((q, j) => listas[j][r] && dentro(q, k));
        if (i >= 0) lotes[i].push(k);
      }
      if (lotes.every(l => !l.length)) break;
      await Promise.all(lotes.map(async (px, i) => {
        if (!px.length) return;
        try { await pintar(saida, px, pos.get(alvo[i].zona), listas[i][r], z, y); usadas.add(listas[i][r].nome); }
        catch (err) {
          if (/cog-http-(403|404)/.test(err.message)) return;   // cena sem o arquivo: segue para a próxima
          falha = err;
        }
      }));
    }
    for (let k = 3; k < saida.length; k += 4) if (saida[k]) pintados++;
    // com falha de rede só entrega o que está completo; metade de imagem ficaria guardada como se fosse a cena
    if (falha) throw falha;
    return { saida, pintados, quadros: alvo.length, cenas: [...usadas] };
  }

  function png({ saida, pintados }) {
    const alfa = pintados < TILE_PX * TILE_PX, am = alfa ? 4 : 3, passo = TILE_PX * am;
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(TILE_PX, 0); ihdr.writeUInt32BE(TILE_PX, 4); ihdr[8] = 8; ihdr[9] = alfa ? 6 : 2;
    const linhas = Buffer.alloc(TILE_PX * (passo + 1));
    for (let y = 0; y < TILE_PX; y++) {
      const o = y * (passo + 1); linhas[o] = 1;                  // filtro "sub": foto comprime ~25% melhor
      for (let x = 0; x < TILE_PX; x++) for (let i = 0; i < am; i++) {
        const v = saida[(y * TILE_PX + x) * 4 + i], a = x ? saida[(y * TILE_PX + x - 1) * 4 + i] : 0;
        linhas[o + 1 + x * am + i] = (v - a) & 255;
      }
    }
    return montarPng(ihdr, [], linhas);
  }

  // ── o que a rota usa ──────────────────────────────────────────────
  async function tileDoAno(z, x, y, ano) {
    return desenhar(z, x, y, async q => {
      let cs = cenasDe(q);
      if (precisaDoAcervo(`${ano}-10-31`)) cs = cs.concat(await cenasNovas(q));
      return escolherDoAno(semRepetir(cs), ano);
    });
  }
  async function tileDaData(z, x, y, data, nuvemMax = 100) {
    return desenhar(z, x, y, async q => {
      let cs = cenasDe(q);
      if (precisaDoAcervo(data)) cs = cs.concat(await cenasNovas(q));
      return semRepetir(cs.filter(c => c.data === data && c.nuvem <= nuvemMax)).sort((a, b) => a.vazio - b.vazio).slice(0, RODADAS);
    });
  }

  // Datas com cena no retângulo, da mais nova para a mais antiga. `nuvem` é a
  // média das cenas do dia ali; `parte` = o dia não cobre a vista toda.
  async function datas([o, s, l, n], desde) {
    const toca = quadros.filter(q => {
      const c = [[s, o], [s, l], [n, o], [n, l], [(s + n) / 2, (o + l) / 2]].map(([la, lo]) => utm(la, lo, q.zona));
      const es = c.map(p => p[0]), ns = c.map(p => p[1]);
      return Math.max(...es) > q.x0 && Math.min(...es) < q.x0 + LADO_QUADRO && Math.max(...ns) > q.y0 - LADO_QUADRO && Math.min(...ns) < q.y0;
    });
    const dias = new Map();
    await Promise.all(toca.map(async q => {
      const cs = semRepetir(cenasDe(q).concat(await cenasNovas(q)));
      for (const c of cs) {
        if (desde && c.data < desde) continue;
        const d = dias.get(c.data) || { soma: 0, n: 0, cobre: new Map() };
        d.soma += c.nuvem; d.n++;
        d.cobre.set(q.codigo, Math.min(100, (d.cobre.get(q.codigo) || 0) + 100 - c.vazio));
        dias.set(c.data, d);
      }
    }));
    return [...dias].map(([data, d]) => {
      const cobre = [...d.cobre.values()].reduce((a, b) => a + b, 0) / (toca.length * 100);
      return { data, nuvem: Math.round(d.soma / d.n), ...(cobre < 0.9 ? { parte: true } : {}) };
    }).sort((a, b) => (a.data < b.data ? 1 : -1));
  }

  return { tileDoAno, tileDaData, datas, png, escolherDoAno, semRepetir, cenasDe: cod => cenasDe(porCodigo.get(cod)), anoMin: idx.ano_min, ate: idx.ate, Z_MIN, Z_MAX };
}

module.exports = { criar, utm, lerCena, pasta };
