// Banco falso com memória para as telas de mesa: guarda o que a tela grava, para o teste conferir. Sem rede e sem dado real.
// abrir(page, tela, { tab, fontes, rpc, ... }):
//   tab    { chave: [linhas] }                     fontes { tabela ou view: chave }  (a view e a tabela da mesma coisa usam a mesma chave)
//   rpc    função (T, achar, eu) => ({ nome: args => resposta }), escrita para rodar DENTRO da página (não enxerga nada de fora)
//   erros  { funcao: 'frase do banco' }            falha  { tabela | 'tabela.update': 'frase' }   recusa ['tabela'] = UPDATE volta sem erro e sem linha
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const EU = '00000000-0000-4000-8000-000000000001'
const AGORA = '2026-12-16T10:00:00-05:00'   // quarta-feira, hora do Acre
const em = (dias, hora = 0) => new Date(Date.parse(AGORA) + dias * 864e5 + hora * 36e5).toISOString()
const dia = dias => em(dias).slice(0, 10)
const foto = nome => `http://supabase.falso/storage/v1/object/public/fotos-teste/${nome}.jpg`

async function abrir(page, tela, { tab = {}, fontes = {}, rpc = () => ({}), erros = {}, falha = {}, recusa = [], perfil = 'super_admin', tema = 'claro', largura = 1366, altura = 860, busca = '' } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date(AGORA))
  await page.route('**/*', r => {
    const u = new URL(r.request().url()), lib = /unpkg\.com\/leaflet(?:-draw)?@[^/]+\/dist\/(leaflet(?:\.draw)?\.(?:js|css))$/.exec(u.href)
    if (/foto-falsa/.test(u.href)) return r.fulfill({ path: path.join(__dirname, 'agua-teste.jpg'), contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' } })
    if (lib) return r.fulfill({ path: path.join(__dirname, 'vendor', lib[1]) })
    return u.origin === new URL(BASE).origin && !u.pathname.startsWith('/api/') ? r.continue() : r.abort()
  })
  await page.addInitScript(({ EU, perfil }) => { window.__USUARIO_TESTE = { id: EU, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil, ativo: true, telefone: null, foto_url: null } }, { EU, perfil })
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(({ tab, fontes, rpc, erros, falha, recusa, tema, EU }) => {
    if (!localStorage.getItem('siguc_tema')) localStorage.setItem('siguc_tema', tema)
    const T = window.__TAB = tab, R = window.__RPC = [], copia = x => x === undefined ? null : JSON.parse(JSON.stringify(x))
    window.__FALHA = falha; window.__ERROS = erros; window.__ARQ = {}
    const achar = (l, id) => T[l].find(x => x.id === id) || {}
    const RPC = Object.assign({ perfil_atualizar_foto: a => a.p_url }, new Function('return ' + rpc)()(T, achar, EU))
    if (T.patModulo) Object.assign(RPC, { pat_modulo: () => T.patModulo, pat_modulo_ligar: () => null, pat_modulo_desligar: () => null, pat_ocorrencia_registrar: a => a.p.id })   // o que o módulo sabe do Patrimônio
    const consulta = nome => {
      const chave = fontes[nome], filtros = []
      if (!chave) return null
      let muda = null, um = false, faixa = null, devolve = false
      const casa = l => l.filter(d => filtros.every(f => f(d)))
      const rodar = () => {
        const erro = window.__FALHA[muda ? nome + '.' + muda.tipo : nome]
        if (erro) return { data: null, error: { message: erro } }
        const base = T[chave] || (T[chave] = [])
        if (muda) {
          R.push({ fn: nome + '.' + muda.tipo, args: copia(muda.v) })
          if (recusa.includes(nome)) return { data: devolve ? [] : null, error: null }
          let saida = casa(base)
          if (muda.tipo === 'insert' || muda.tipo === 'upsert') { saida = [].concat(muda.v).map(v => ({ id: 'novo' + (base.length + 1), ...v })); base.push(...saida) }
          else if (muda.tipo === 'update') saida.forEach(x => Object.assign(x, muda.v))
          else T[chave] = base.filter(x => !saida.includes(x))
          return { data: devolve ? (um ? copia(saida[0]) || null : copia(saida)) : null, error: null }
        }
        let d = casa(base)
        d = faixa ? d.slice(faixa[0], faixa[1] + 1) : d.slice(0, 1000)
        return { data: um ? copia(d[0]) || null : copia(d), error: null }
      }
      const q = new Proxy({}, { get(_, k) {
        if (k === 'then') return (ok, er) => Promise.resolve(rodar()).then(ok, er)
        if (k === 'eq') return (c, v) => { filtros.push(d => d[c] === undefined ? c !== 'id' : d[c] === v); return q }
        if (k === 'is') return (c, v) => { filtros.push(d => (d[c] ?? null) === v); return q }
        if (k === 'in') return (c, l) => { filtros.push(d => l.includes(d[c])); return q }
        if (k === 'ilike') return (c, v) => { const t = v.replace(/%/g, '').toLowerCase(); filtros.push(d => String(d[c] || '').toLowerCase().includes(t)); return q }
        if (k === 'range') return (a, b) => { faixa = [a, b]; return q }
        if (k === 'single' || k === 'maybeSingle') return () => { um = true; return q }
        if (k === 'select') return c => { devolve = true; if (!muda) (window.__COLUNAS || (window.__COLUNAS = {}))[nome] = c; return q }
        if (['insert', 'update', 'delete', 'upsert'].includes(k)) return v => { muda = { tipo: k, v }; return q }
        return () => q
      } })
      return q
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get: (o, k) => {
      if (k === 'from') return n => consulta(n) || o.from(n)
      if (k === 'rpc') return (fn, args) => {
        if (!RPC[fn]) return o.rpc(fn, args)
        R.push({ fn, args: copia(args) })
        // como a API de verdade: lista sem .range() vem cortada em 1.000, sem aviso
        const r = window.__ERROS[fn] ? { data: null, error: { message: window.__ERROS[fn] } } : { data: copia(RPC[fn](args || {})), error: null }, corta = (a, b) => ({ ...r, data: Array.isArray(r.data) ? r.data.slice(a, b + 1) : r.data })
        return Object.assign(Promise.resolve(corta(0, 999)), { range: async (a, b) => corta(a, b) })
      }
      if (k === 'storage') return { from: b => ({
        createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: 'http://supabase.falso/foto-falsa/' + p })), error: null }),
        createSignedUrl: async p => ({ data: { signedUrl: 'http://supabase.falso/foto-falsa/' + p }, error: null }),
        download: async p => { const e = window.__FALHA['storage.download']; if (e) return { data: null, error: { message: e } }; R.push({ fn: 'storage.download', args: b + '/' + p }); return { data: window.__ARQ[b + '/' + p] || await (await fetch('/tests/fixtures/agua-teste.jpg')).blob(), error: null } },   // o que subiu volta igual
        upload: async (p, arq, op) => { if (window.__FALHA['storage.upload']) return { data: null, error: { message: window.__FALHA['storage.upload'] } }; window.__ARQ[b + '/' + p] = arq; R.push({ fn: 'storage.upload', args: { balde: b, caminho: p, tamanho: arq.size, upsert: !!(op && op.upsert) } }); return { data: { path: p }, error: null } },
        remove: async ps => { R.push({ fn: 'storage.remove', args: ps }); const e = window.__FALHA['storage.remove']; return e ? { data: null, error: { message: e } } : { data: [], error: null } },
        getPublicUrl: p => ({ data: { publicUrl: `http://supabase.falso/storage/v1/object/public/${b}/${p}` } }),
      }) }
      if (k === 'auth') return new Proxy(o.auth, { get: (x, m) => m === 'signInWithPassword' ? async ({ password }) => ({ data: {}, error: password === 'senha-certa' ? null : { message: 'Invalid login credentials' } }) : x[m] })
      return o[k]
    } })
  }, { tab, fontes, rpc: rpc.toString(), erros, falha, recusa, tema, EU })
  page.__erros = []
  page.on('pageerror', e => page.__erros.push(e.message))
  await page.goto(`${BASE}/pages/${tela}.html${busca}`)
}
const pedidos = async (page, fn) => (await page.evaluate(() => window.__RPC)).filter(r => !fn || r.fn === fn)
module.exports = { BASE, EU, AGORA, em, dia, foto, abrir, pedidos }
