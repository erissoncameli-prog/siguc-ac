// ── SIGUC — Camadas de mapa compartilhadas ────────────────────
// Fonte única do endereço de cada imagem: base de satélite, NASA, Planet,
// Sentinel-2, INPE, PRODES, MapBiomas e Esri. Requer Leaflet (L) já carregado.

// ── NASA (GIBS): o que os satélites viram em cada dia ────────────────
// A pessoa escolhe o que quer ver e o dia; o satélite é escolhido aqui, na ordem da lista. Se ele não tem imagem
// daquele dia (dia sem dado, ou satélite aposentado), a camada passa sozinha para o seguinte. Nunca um satélite fixo:
// o Suomi NPP parou em 02/11/2026 e o Terra em 1º/12/2026.
// VIIRS (NOAA e Suomi NPP) cobre o Acre inteiro todo dia; Terra e Aqua deixam faixas pretas entre uma passagem e outra.
// `nivel` é o último da grade da NASA e faz parte do endereço: `GoogleMapsCompatible` sem ele devolve erro 400.
const MAPA_NASA = {
  cor: {
    nome: 'Foto do dia', nota: 'Cor real, 250 m por ponto. Nuvem aparece branca e fumaça, cinza: vá de dia em dia até achar um dia limpo.',
    grade: { nivel: 9, fmt: 'jpg' }, simbolo: { simbolo: 'rect', cor: '#6B7280', opacidade: 0.7 },
    satelites: [
      ['NOAA-20', 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', '2018-01-05'],
      ['NOAA-21', 'VIIRS_NOAA21_CorrectedReflectance_TrueColor', '2024-02-29'],
      ['Suomi NPP', 'VIIRS_SNPP_CorrectedReflectance_TrueColor', '2015-11-24'],
      ['Terra', 'MODIS_Terra_CorrectedReflectance_TrueColor', '2000-02-24'],
      ['Aqua', 'MODIS_Aqua_CorrectedReflectance_TrueColor', '2002-07-03'],
    ],
  },
  focos: {
    nome: 'Focos de calor do dia', nota: 'Os pontos vermelhos que a NASA publicou, de dia e de noite. Para contar focos e cruzar com as UCs, use o painel Alertas.',
    simbolo: { simbolo: 'circle', cor: '#F02828' },      // publicado como desenho, sem grade pronta: vem do WMS
    satelites: [
      ['NOAA-20', 'VIIRS_NOAA20_Thermal_Anomalies_375m_All', '2020-01-01'],
      ['NOAA-21', 'VIIRS_NOAA21_Thermal_Anomalies_375m_All', '2024-02-29'],
      ['Suomi NPP', 'VIIRS_SNPP_Thermal_Anomalies_375m_All', '2012-01-20'],
      ['Terra e Aqua', 'MODIS_Combined_Thermal_Anomalies_All', '2002-07-04'],
      ['Terra', 'MODIS_Terra_Thermal_Anomalies_All', '2000-11-01'],
    ],
  },
  temperatura: {
    nome: 'Temperatura do solo', nota: 'Temperatura da superfície durante o dia, não a do ar. Onde havia nuvem não há medida.',
    grade: { nivel: 7, fmt: 'png' },
    simbolo: { simbolo: 'degrade', cores: ['#b3ff00', '#d7ff00', '#f4ff00', '#fff100', '#ffd600', '#ffbe00', '#ffa600', '#ff8800', '#ff7000'], min: '15 °C', max: '55 °C' },
    satelites: [
      ['NOAA-20', 'VIIRS_NOAA20_Land_Surface_Temp_Day', '2018-01-05'],
      ['Aqua', 'MODIS_Aqua_Land_Surface_Temp_Day', '2002-07-03'],
      ['Terra', 'MODIS_Terra_Land_Surface_Temp_Day', '2000-02-24'],
    ],
  },
};
const MAPA_NASA_PRIMEIRO_DIA = '2000-02-24';
const _mapaNasaDia = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' });
const mapaNasaOntem = () => _mapaNasaDia(Date.now() - 864e5);
// O satélite passa no começo da tarde e a NASA publica algumas horas depois: antes das 20h do Acre, a foto de hoje
// existe, mas vem preta.
function mapaNasaUltimoDia() {
  const h = Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Rio_Branco', hour: '2-digit' }));
  return h >= 20 && h < 24 ? _mapaNasaDia(Date.now()) : mapaNasaOntem();
}

// Camada de um dia. Avisa pelo evento 'nasa' quem respondeu: { satelite } ou { satelite: null } (nenhum tem imagem do dia).
function mapaNasaLayer(L, { produto = 'cor', dia, opacidade, ...extra } = {}) {
  const p = MAPA_NASA[produto] || MAPA_NASA.cor, d = dia || mapaNasaOntem(), sats = p.satelites.filter(s => s[2] <= d);
  const BASE = 'https://gibs.earthdata.nasa.gov/', LADO = 40075016.68557849;
  let i = 0, achou = false, fim = false;
  const Camada = L.TileLayer.extend({
    // também é chamado pela folha impressa (js/mapa-folha.js), já com o satélite que respondeu
    getTileUrl(c) {
      const s = sats[i]; if (!s) return MAPA_TILE_VAZIO;
      const z = this._getZoomForUrl();
      if (p.grade) return `${BASE}wmts/epsg3857/best/${s[1]}/default/${d}/GoogleMapsCompatible_Level${p.grade.nivel}/${z}/${c.y}/${c.x}.${p.grade.fmt}`;
      const t = LADO / 2 ** z, x = -LADO / 2 + c.x * t, y = LADO / 2 - c.y * t;
      return `${BASE}wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${s[1]}&STYLES=&FORMAT=image/png&TRANSPARENT=true`
        + `&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&TIME=${d}&BBOX=${[x, y - t, x + t, y].map(v => v.toFixed(2)).join(',')}`;
    },
    createTile(c, pronto) { const t = L.TileLayer.prototype.createTile.call(this, c, pronto); t._nasa = i; return t; },
    nasa: () => ({ produto, dia: d, satelite: achou ? sats[i][0] : null, fim }),
  });
  const camada = new Camada('', {
    attribution: 'NASA EOSDIS GIBS', opacity: (opacidade ?? 80) / 100,
    maxZoom: 22, maxNativeZoom: p.grade ? p.grade.nivel : 14, errorTileUrl: MAPA_TILE_VAZIO, ...extra,
  });
  const avisar = () => camada.fire('nasa', { satelite: achou ? sats[i][0] : null });
  camada.on('tileload', e => { if (!achou && e.tile._nasa === i && !/^data:/.test(e.tile.src)) { achou = fim = true; avisar(); } });
  // Só troca de satélite enquanto nenhum quadro dele chegou: um quadro perdido no meio é queda de rede
  camada.on('tileerror', e => {
    if (achou || fim || e.tile._nasa !== i) return;
    if (i < sats.length - 1) { i++; setTimeout(() => { if (camada._map) camada.redraw(); }, 0); } else { fim = true; avisar(); }
  });
  if (!sats.length) camada.on('add', () => setTimeout(() => { fim = true; avisar(); }, 0));
  return camada;
}

// Base de satélite de alta resolução. Usa a MESMA fonte do mapa.html
// (Google Satellite), já comprovada no projeto. ESRI fica como fallback.
function mapaBasemapSatelite(L) {
  return L.tileLayer(
    'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    { maxZoom: 21, subdomains: ['mt0', 'mt1', 'mt2', 'mt3'], attribution: 'Google Satélite' }
  );
}

// Fallback de satélite (ESRI World Imagery) — sem chave.
function mapaBasemapSateliteEsri(L) {
  return L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 21, maxNativeZoom: 19, attribution: 'ESRI World Imagery' }
  );
}

// Ruas/labels (overlay opcional sobre o satélite).
function mapaBasemapRuas(L) {
  return L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    { maxZoom: 19, attribution: '© OpenStreetMap', subdomains: ['a', 'b', 'c'] });
}

// ── Planet / NICFI (mosaicos mensais ~4,77 m) ─────────────────────
// Tiles passam pelo proxy /api/planet?op=tiles (chave protegida no
// servidor) — api/planet-tiles.js e api/planet-mosaics.js foram unidos
// num arquivo só (api/planet.js) para caber no limite de 12 Serverless
// Functions do plano Hobby da Vercel (achado ao investigar por que a
// produção parou de receber deploy). O nome do mosaico vem de
// mapaPlanetMosaicos(); nada de chave no front.

// Lista os mosaicos disponíveis (mais recentes primeiro). Cacheia em memória
// para não repetir a chamada a cada mapa. Retorna { disponivel, recente, mosaicos }.
let _mapaPlanetCache = null;
async function mapaPlanetMosaicos() {
  if (_mapaPlanetCache) return _mapaPlanetCache;
  try {
    const r = await fetch('/api/planet?op=mosaics', { signal: AbortSignal.timeout(15000) });
    _mapaPlanetCache = await r.json();
  } catch (_) {
    _mapaPlanetCache = { disponivel: false, motivo: 'rede', mosaicos: [] };
  }
  return _mapaPlanetCache;
}

const MAPA_TILE_VAZIO = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

// Camada de um mosaico Planet (nome ex.: planet_medres_visual_2026-05_mosaic).
// `extra` (opcional) entra por último nas opções do Leaflet — ex.: { pane }.
function mapaPlanetLayer(L, mosaico, opacidade, extra) {
  return L.tileLayer(
    `/api/planet?op=tiles&z={z}&x={x}&y={y}&m=${encodeURIComponent(mosaico)}`,
    {
      attribution: 'Planet / NICFI',
      opacity: (opacidade ?? 80) / 100,
      maxZoom: 21, maxNativeZoom: 18,
      errorTileUrl: MAPA_TILE_VAZIO,
      ...(extra || {}),
    }
  );
}

// ── Sentinel-2 (/api/sentinel — acervo aberto na AWS, 10 m) ──────────
// Dois modos: { data: 'AAAA-MM-DD', nuvem } = cenas do dia; { ano: AAAA } =
// melhor cena da época seca (mai–out) em cada área. Fonte única da URL: Mapa das
// UCs (camada do painel, linha do tempo e comparação de imagens). Nunca remontar
// a URL numa página.
function mapaSentinelLayer(L, { data, ano, nuvem, opacidade, ...extra } = {}) {
  const q = ano ? `ano=${encodeURIComponent(ano)}`
    : `data=${encodeURIComponent(data)}&nuvem=${encodeURIComponent(nuvem ?? 30)}`;
  return L.tileLayer(`/api/sentinel?z={z}&x={x}&y={y}&${q}`, {
    attribution: 'Contém dados Copernicus Sentinel modificados',
    opacity: (opacidade ?? 80) / 100,
    maxZoom: 21, maxNativeZoom: 14,        // pixel de 10 m ≈ zoom 14
    errorTileUrl: MAPA_TILE_VAZIO,
    ...extra,
  });
}

// Datas com cena Sentinel-2 no CENTRO do retângulo [oeste, sul, leste, norte].
// Uma cena é uma faixa: na vista do estado inteiro nenhum dia cobre tudo, por
// isso a caixa é limitada a ~0,8° de lado. Sem `desde`, os últimos 60 dias.
// Devolve { disponivel, motivo?, dias, ano_min, bbox, datas:[{data, nuvem, parte?}] };
// `parte` = o satélite não cobriu a área toda naquele dia.
async function mapaSentinelCenas(bbox, { desde } = {}) {
  const lado = (a, b) => { const c = (a + b) / 2, m = Math.min((b - a) / 2, 0.4); return [c - m, c + m]; };
  const [o, l] = lado(bbox[0], bbox[2]), [s, n] = lado(bbox[1], bbox[3]);
  const caixa = [o, s, l, n].map(v => Number(v.toFixed(3)));
  try {
    const r = await fetch(`/api/sentinel?bbox=${encodeURIComponent(caixa.join(','))}${desde ? `&desde=${desde}` : ''}`, { signal: AbortSignal.timeout(25000) });
    return { ...(await r.json()), bbox: caixa };
  } catch (_) {
    return { disponivel: false, motivo: 'rede', datas: [], bbox: caixa };
  }
}

// ── INPE — mosaico anual de satélite (o que o PRODES interpreta) ─────
// WMS do TerraBrasilis com dimensão de tempo: uma imagem por ano desde 2000,
// Landsat e similares, 30 m, em cor falsa (verde = vegetação). Sem chave.
const MAPA_INPE_MOSAICO_ANO_MIN = 2000;
function _mapaInpeMosaicoParams(ano) {
  return { layers: 'prodes-amazon-nb:temporal_mosaic_amz_biome', format: 'image/png8', transparent: true, version: '1.1.1', time: `${ano}-01-01T00:00:00.000Z` };
}
function mapaInpeMosaicoLayer(L, { ano, opacidade, ...extra } = {}) {
  return L.tileLayer.wms(MAPA_PRODES_WMS, {
    ..._mapaInpeMosaicoParams(ano),
    attribution: 'Mosaico INPE/TerraBrasilis',
    opacity: (opacidade ?? 100) / 100,
    tileSize: 512,                         // o servidor leva o mesmo tempo para 256 e 512
    maxZoom: 22, maxNativeZoom: 14,
    errorTileUrl: MAPA_TILE_VAZIO,
    ...extra,
  });
}
// Anos publicados, do mais novo para o mais antigo ([] = servidor do INPE não
// respondeu). O ano novo é descoberto pedindo uma imagem mínima: a lista oficial
// (GetCapabilities) tem 4 MB.
let _mapaInpeAnos = null;
function mapaInpeMosaicoAnos() {
  if (_mapaInpeAnos) return _mapaInpeAnos;
  const existe = ano => new Promise(ok => {
    const img = new Image(), fim = v => { clearTimeout(t); ok(v); };
    const t = setTimeout(() => { img.src = ''; fim(false); }, 12000);
    img.onload = () => fim(true); img.onerror = () => fim(false);
    const q = new URLSearchParams({ service: 'WMS', request: 'GetMap', styles: '', srs: 'EPSG:4326', bbox: '-68,-10.1,-67.9,-10', width: 8, height: 8, ..._mapaInpeMosaicoParams(ano) });
    img.src = `${MAPA_PRODES_WMS}?${q}`;
  });
  _mapaInpeAnos = (async () => {
    const atual = new Date().getFullYear();
    // do ano corrente e do anterior ao mesmo tempo (é onde a resposta está quase sempre)
    const [a, b] = await Promise.all([existe(atual), existe(atual - 1)]);
    let max = a ? atual : b ? atual - 1 : (await existe(atual - 2)) ? atual - 2 : null;
    if (!max) { _mapaInpeAnos = null; return []; }
    return Array.from({ length: max - MAPA_INPE_MOSAICO_ANO_MIN + 1 }, (_, i) => max - i);
  })();
  return _mapaInpeAnos;
}

// ── PRODES (WMS TerraBrasilis) ───────────────────────────────────────
// { ano } recorta o desmatamento anual por CQL (year=N); { acumulado:true }
// = camada do acumulado até 2007; { ate:N } = TUDO o que foi desmatado até
// o ano N (acumulado 2007 + anuais <= N, CQL por camada separado por ';').
// Mesma camada que prodes_resumo_ano lê.
// O pedido leva sempre o período: sem ele, o INPE desenha só até o ano que ele deixou como padrão (2024 em 12/2026),
// e o ano mais novo, já publicado, saía em branco.
// `cor` repinta o desenho numa cor só, a da legenda: o INPE dá um amarelo claro diferente a cada ano, que some no satélite.
const MAPA_PRODES_PERIODO = '2007-01-01/2100-01-01';
function _mapaTinta(cor) {
  const id = 'mapa-tinta-' + String(cor).replace(/[^0-9a-z]/gi, '');
  if (!document.getElementById(id)) {
    const e = document.createElement('div');
    e.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feFlood flood-color="${cor}"/><feComposite in2="SourceAlpha" operator="in"/></filter></svg><style>.${id} img.leaflet-tile{filter:url(#${id})}</style>`;
    document.body.append(...e.childNodes);
  }
  return id;
}
const MAPA_PRODES_WMS = 'https://terrabrasilis.dpi.inpe.br/geoserver/prodes-amazon-nb/wms';
function mapaProdesLayer(L, { ano, ate, acumulado, opacidade, cor, ...extra } = {}) {
  const o = {
    layers: acumulado ? 'prodes-amazon-nb:accumulated_deforestation_2007_biome'
                      : 'prodes-amazon-nb:yearly_deforestation_biome',
    format: 'image/png', transparent: true, version: '1.1.1',
    attribution: acumulado ? 'PRODES/INPE Acumulado' : 'PRODES/INPE',
    opacity: (opacidade ?? 70) / 100,
    maxZoom: 22, maxNativeZoom: 15,
    ...(acumulado ? {} : { time: MAPA_PRODES_PERIODO }),
    ...extra,
  };
  if (ate) {
    o.layers = 'prodes-amazon-nb:accumulated_deforestation_2007_biome,prodes-amazon-nb:yearly_deforestation_biome';
    o.CQL_FILTER = `INCLUDE;year<=${Number(ate)}`;
    o.attribution = 'PRODES/INPE';
  } else if (ano && !acumulado) o.CQL_FILTER = `year=${ano}`;
  const camada = L.tileLayer.wms(MAPA_PRODES_WMS, o);
  // depois de criada: o que vai nas opções do WMS vira parte do endereço
  if (cor) { camada.options.className = _mapaTinta(cor); camada.options.tinta = cor; }      // `tinta` é lida pela folha impressa (js/mapa-folha.js)
  return camada;
}

// ── MapBiomas — uso e cobertura do solo POR ANO (Coleção 11) ────────
// Tiles desenhados pelo nosso servidor a partir do COG oficial
// (/api/geo?svc=tile, api/_mapbiomas-cog.js) — a MapBiomas não publica
// tiles prontos. Legenda/cores/anos em data/mapbiomas-col11-legenda.json,
// o MESMO arquivo que o servidor usa para pintar (nunca uma 2ª tabela).
const MAPA_MB_LEGENDA_URL = '/data/mapbiomas-col11-legenda.json';
let _mapaMbLegenda = null;
async function mapaMapbiomasLegenda() {
  if (_mapaMbLegenda) return _mapaMbLegenda;
  try {
    const r = await fetch(MAPA_MB_LEGENDA_URL, { signal: AbortSignal.timeout(15000) });
    _mapaMbLegenda = await r.json();
  } catch (_) {
    _mapaMbLegenda = null;
  }
  return _mapaMbLegenda;
}
// Os arquivos da MapBiomas abrem agora? { disponivel, motivo? }. Em 28/12/2026
// ela fechou o acesso público; quando reabrir, a camada volta sozinha.
let _mapaMbEstado = null;
async function mapaMapbiomasEstado() {
  if (_mapaMbEstado) return _mapaMbEstado;
  try {
    const r = await fetch('/api/geo?svc=tile&op=estado&z=0&x=0&y=0', { signal: AbortSignal.timeout(20000) });
    _mapaMbEstado = await r.json();
  } catch (_) {
    return { disponivel: false, motivo: 'rede' };
  }
  return _mapaMbEstado;
}
function mapaMapbiomasMotivoTexto(motivo) {
  if (!motivo) return '';
  return motivo === 'cog-http-403'
    ? 'MapBiomas fora do ar: a MapBiomas fechou o acesso público aos arquivos do mapa. A camada volta sozinha quando eles reabrirem.'
    : 'MapBiomas fora do ar no momento. Tente de novo mais tarde.';
}
function mapaMapbiomasLayer(L, { ano, opacidade, ...extra } = {}) {
  const q = ano ? `&ano=${encodeURIComponent(ano)}` : '';
  return L.tileLayer(`/api/geo?svc=tile${q}&z={z}&x={x}&y={y}`, {
    attribution: 'MapBiomas Coleção 11 (CC BY 4.0)',
    opacity: (opacidade ?? 80) / 100,
    maxZoom: 22, maxNativeZoom: 13,        // pixel de 30 m ≈ zoom 12–13
    errorTileUrl: MAPA_TILE_VAZIO,
    ...extra,
  });
}

// ── Esri World Imagery Wayback (foto de satélite, versões desde 2014) ──
// Tiles direto da Esri (img-src https:); a LISTA de versões e as mudanças
// num ponto passam por /api/geo?svc=wayback (o CSP não libera o domínio em
// connect-src). Gratuito, sem chave.
let _mapaWbCache = null;
async function mapaWaybackVersoes() {
  if (_mapaWbCache) return _mapaWbCache;
  try {
    const r = await fetch('/api/geo?svc=wayback&op=lista', { signal: AbortSignal.timeout(15000) });
    _mapaWbCache = await r.json();
  } catch (_) {
    _mapaWbCache = { disponivel: false, motivo: 'rede', versoes: [] };
  }
  return _mapaWbCache;
}
// Só as versões em que a foto DAQUELE ponto mudou. A data em que cada foto foi
// tirada vem depois, uma a uma (mapaWaybackCaptura): a Esri demora a responder.
async function mapaWaybackMudancas(lat, lng, z) {
  try {
    const r = await fetch(`/api/geo?svc=wayback&op=mudancas&lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}&z=${z}`,
      { signal: AbortSignal.timeout(30000) });
    return await r.json();
  } catch (_) {
    return { disponivel: false, motivo: 'rede', mudancas: [] };
  }
}
// Quando foi tirada a foto de uma versão naquele ponto: { data, fonte } | null
// (a Esri não informa) | undefined (não respondeu).
async function mapaWaybackCaptura(num, lat, lng, z) {
  try {
    const r = await fetch(`/api/geo?svc=wayback&op=captura&num=${num}&lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}&z=${z}`,
      { signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    return j.disponivel ? j.captura : undefined;
  } catch (_) {
    return undefined;
  }
}
function mapaWaybackLayer(L, num, { opacidade, ...extra } = {}) {
  return L.tileLayer(
    `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${encodeURIComponent(num)}/{z}/{y}/{x}`,
    { attribution: 'Esri World Imagery Wayback', opacity: (opacidade ?? 100) / 100,
      maxZoom: 22, maxNativeZoom: 19, errorTileUrl: MAPA_TILE_VAZIO, ...extra });
}

// Google Satélite como CAMADA (a base do mapa é outra coisa): só a foto atual
// — o Google não publica datas antigas por endereço de tile.
function mapaGoogleSateliteLayer(L, { opacidade, ...extra } = {}) {
  return L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    { attribution: 'Google Satélite', subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      opacity: (opacidade ?? 100) / 100, maxZoom: 22, errorTileUrl: MAPA_TILE_VAZIO, ...extra });
}
