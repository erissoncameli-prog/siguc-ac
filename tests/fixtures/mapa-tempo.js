// Linha do Tempo do Mapa das UCs: totais por ano (públicos, copiados do banco em 30/12/2026) e respostas inventadas das duas
// funções da migration 477, por cima de tests/fixtures/mapa-alertas.js.
const { abrirAlertas, dia } = require('./mapa-alertas.js')
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

const FOCOS = { 2001: 1101, 2002: 7431, 2003: 12105, 2004: 7924, 2005: 22893, 2006: 6815, 2007: 9369, 2008: 6341, 2009: 3772, 2010: 10393, 2011: 3418, 2012: 23974, 2013: 24687, 2014: 21797, 2015: 28623, 2016: 41259, 2017: 30662, 2018: 33814, 2019: 36197, 2020: 43798, 2021: 49716, 2022: 61251, 2023: 35674, 2024: 47805, 2025: 14527, 2026: 19285 }
const PRODES = [[2008, 2701, 28873], [2009, 1725, 16162], [2010, 2671, 26537], [2011, 3049, 29579], [2012, 2573, 27053], [2013, 2265, 20024], [2014, 3759, 34859], [2015, 2100, 22300], [2016, 4655, 36631], [2017, 2224, 24573], [2018, 4558, 42659], [2019, 5842, 70694], [2020, 5510, 66081], [2021, 6934, 89243], [2022, 10643, 100586], [2023, 5877, 46295], [2024, 5699, 41135], [2025, 5096, 27546]]

// `o`: falhaTempo ['anos' | 'mapa' | 'dias' | 'perto'], perto (focos um por um), responde(url) → o servidor de imagem tem aquele
// quadro?, demora (ms por imagem), abrir: false; o resto é de mapa-alertas.js. Devolve os endereços de imagem pedidos
async function abrirTempo(page, o = {}) {
  const pedidos = []
  await abrirAlertas(page, { ligar: false, ...o })
  const imagem = async r => {
    const u = r.request().url(); pedidos.push(u)
    if (o.demora) await new Promise(ok => setTimeout(ok, o.demora))
    return (o.responde || (() => true))(u) ? r.fulfill({ body: PNG, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }).catch(() => {}) : r.fulfill({ status: 404, body: '' }).catch(() => {})
  }
  for (const h of ['**/gibs.earthdata.nasa.gov/**', '**/terrabrasilis.dpi.inpe.br/**', '**/api/sentinel?**']) await page.route(h, imagem)
  await page.evaluate(({ FOCOS, PRODES, falha, perto }) => {
    const base = db, C = window.__tempo = { rpc: [], perto: [] }
    const erro = { data: null, error: { message: 'fora do ar' } }
    // 40 quadrados inventados que somam o total do ano
    const quadras = total => Array.from({ length: 40 }, (_, i) => [-8.2 - (i % 8) * .32, -72.4 + Math.floor(i / 8) * .8, Math.floor(total / 40) + (i < total % 40 ? 1 : 0)])
    const rpc = async (n, a) => {
      if (n === 'mapa_focos_ano') { C.rpc.push([n, a.p_ano]); return falha.includes('mapa') ? erro : { data: { total: FOCOS[a.p_ano], quadras: quadras(FOCOS[a.p_ano]) }, error: null } }
      if (n === 'mapa_tempo_dias') {
        C.rpc.push([n, a.p_de, a.p_ate]); if (falha.includes('dias')) return erro
        const out = [], ultimo = altDia(Date.now() - 16 * 864e5)       // o DETER para numa imagem de duas semanas atrás
        for (let t = Date.parse(a.p_de + 'T12:00:00Z'), i = 0; t <= Date.parse(a.p_ate + 'T12:00:00Z'); t += 864e5, i++) {
          const d = new Date(t).toISOString().slice(0, 10), md = d.slice(5), foco = d >= '2026-01-01' || (md >= '07-01' && md <= '11-04'), deter = d >= '2024-08-01' && d <= ultimo
          out.push([d, foco ? i % 7 : null, deter ? i % 3 : null, deter ? (i % 3) * 12.5 : null])
        }
        return { data: out, error: null }
      }
      return base.rpc(n, a)
    }
    const from = nome => {
      if (nome === 'focos_resumo_ano') return { select: async () => falha.includes('anos') ? erro : { data: Object.entries(FOCOS).map(([a, n]) => ({ ano: +a, focos: n, periodo_ini: `${a}-07-01`, periodo_fim: `${a}-11-04` })), error: null } }
      if (nome === 'prodes_resumo_ano') return { select: async () => falha.includes('anos') ? erro : { data: PRODES.map(([ano, poligonos, area_ha]) => ({ ano, poligonos, area_ha })), error: null } }
      if (nome === 'vw_focos_linha_tempo') {
        const f = {}, q = { select: () => q, order: () => q, eq: (k, v) => (f[k] = v, q), gte: (k, v) => (f[k + '>'] = v, q), lte: (k, v) => (f[k + '<'] = v, q), range: async () => { C.perto.push(f); return falha.includes('perto') ? erro : { data: perto.filter(p => p.ano === f.ano && (!f.acq_date || f.acq_date === p.acq_date) && !(p.lat < f['lat>'] || p.lat > f['lat<'] || p.lon < f['lon>'] || p.lon > f['lon<'])), error: null } } }
        return q
      }
      return base.from(nome)
    }
    db = new Proxy(base, { get: (t, k) => k === 'rpc' ? rpc : k === 'from' ? from : base[k] })
  }, { FOCOS, PRODES, falha: o.falhaTempo || [], perto: o.perto || [] })
  if (o.abrir !== false) { await page.evaluate(() => toggleTimeline()); await page.waitForFunction(() => _tl.resumo || _tl.parcial) }
  return pedidos
}
// Leva a régua a um ano (ou dia 'AAAA-MM-DD') e espera o mapa terminar
async function irPara(page, chave) {
  await page.evaluate(c => { const i = _tl.serie.findIndex(s => s.chave === c); if (i < 0) throw new Error('fora da régua: ' + c); _tlIr(i) }, chave)
  await page.waitForTimeout(220)
  await page.evaluate(() => _tl.desenho)
}

module.exports = { abrirTempo, irPara, FOCOS, PRODES, dia, PNG }
