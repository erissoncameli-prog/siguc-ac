// Mapa das UCs com alertas (DETER) e focos (FIRMS e BDQueimadas) inventados, por cima de tests/fixtures/mapa-car.js.
// O banco falso respeita o período pedido e as páginas de 1.000 linhas da API.
const { abrir } = require('./mapa-car.js')

const PONTO = { estadual: [-7.95, -71.2], federal: [-8.6, -73.3], fora: [-9.95, -67.8] }        // FE Rio Gregório · PARNA Serra do Divisor · Rio Branco
const dia = n => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' })
// alerta('desmatamento', 'baixa', ha, há quantos dias, ponto)
let _id = 0
const alerta = (tipo, severidade, area_ha, dias, [lat, lon], extra) => ({ id: 'd' + ++_id, tipo, severidade, fonte: 'DETER', ativo: true, uc_id: null, uc_nome: null, area_ha, data_referencia: dia(dias), geom: { type: 'Point', coordinates: [lon, lat] }, ...extra })
// foco('FIRMS', há quantas horas, ponto)
const foco = (fonte, horas, [lat, lon], satelite) => { const q = new Date(Date.now() - horas * 36e5).toISOString()
  return fonte === 'FIRMS' ? { id: ++_id, lat, lon, data_hora: q, satelite: satelite || 'N20', fonte, frp: 4.1, confianca: 'n' }
    : { id: 'b' + ++_id, lat: String(lat), lon: String(lon), quando: q.slice(0, 19).replace('T', ' '), satelite: satelite || 'NOAA-20', frp: '4.1', data_referencia: q.slice(0, 10) } }

// `o`: deter, firms, bdq (listas), falha: ['DETER' | 'FIRMS' | 'BDQUEIMADAS'], ligar: false; o resto é de mapa-car.js
async function abrirAlertas(page, o = {}) {
  await abrir(page, o)
  await page.evaluate(({ deter, firms, bdq, falha }) => {
    const base = db, T = window.__T = { deter, firms, bdq, falha, pedidos: [] }
    db = new Proxy(base, { get: (t, k) => k !== 'from' ? base[k] : nome => {
      if (nome !== 'alertas_ambientais' && nome !== 'focos_calor') return base.from(nome)
      const c = { eq: {}, gte: null, sel: '' }, q = {}
      const fim = (de = 0, ate = 999) => {
        const qual = nome === 'focos_calor' ? 'FIRMS' : c.eq.fonte === 'BDQUEIMADAS' ? 'BDQUEIMADAS' : 'DETER'
        T.pedidos.push([qual, c.gte])
        if (T.falha.includes(qual)) return { data: null, error: { message: 'fora do ar' } }
        const col = qual === 'FIRMS' ? 'data_hora' : 'data_referencia', l = { FIRMS: T.firms, BDQUEIMADAS: T.bdq, DETER: T.deter }[qual]
        return { data: l.filter(x => (!c.gte || x[col] >= c.gte) && (!c.lt || x[col] < c.lt) && (!c.eq.data_referencia || x.data_referencia === c.eq.data_referencia)).slice(de, Math.min(ate, de + 999) + 1).map(x => ({ ...x })), error: null }
      }
      Object.assign(q, { select: s => (c.sel = s, q), eq: (k2, v) => (c.eq[k2] = v, q), neq: () => q, in: () => q, order: () => q, gte: (k2, v) => (c.gte = v, q), lt: (k2, v) => (c.lt = v, q), limit: n => Promise.resolve(fim(0, n - 1)), range: async (a, b) => fim(a, b),
        single: async () => ({ data: { municipio: 'Tarauacá', poligono: null }, error: null }) })
      return q
    } })
  }, { deter: o.deter || [], firms: o.firms || [], bdq: o.bdq || [], falha: o.falha || [] })
  if (o.ligar !== false) await ligar(page)
}
async function ligar(page) { await page.evaluate(async () => { wgAbrirTema('alertas'); await toggleAlertasMapa(true) }) }

module.exports = { PONTO, dia, alerta, foco, abrirAlertas, ligar }
