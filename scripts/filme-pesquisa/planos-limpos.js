const { chromium } = require('playwright'); const fs = require('fs')
// planos limpos do voo: sem texto, sem topo
;(async () => { const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), c = await b.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'pt-BR' }), p = await c.newPage(), B = 'http://localhost:5500'
  const pub = JSON.parse(fs.readFileSync(__dirname + '/publico.json'))
  await p.route('**/*', r => { const u = new URL(r.request().url()); return u.origin === B || /fonts\./.test(u.hostname) ? r.continue() : r.abort() })
  await p.addInitScript(pub => { localStorage.setItem('siguc_tema', 'escuro'); window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' }); window.loadEnv = () => window._sigucEnvPromise; window.supabase = { createClient: () => ({ rpc: async f => ({ data: f === 'pesquisa_banco_publico' ? pub : null, error: null }), from: () => new Proxy({}, { get: (t, k, r) => k === 'then' ? ok => ok({ data: null }) : () => r }), auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } }) } }, pub)
  await p.goto(B + '/pages/pesquisas-publicas.html'); await p.waitForTimeout(3000)
  await p.addStyleTag({ content: '#pt-topo,.pv-t,.pv-trilha{visibility:hidden!important}.pv-t *{visibility:hidden!important}.pv-palco::before,.pv-palco::after{opacity:0!important}' })
  for (const [s, f] of [['acre', .1], ['unidades', .3], ['chandless', .25], ['rio', .25], ['acervo', .35]]) { await p.evaluate(([id, f]) => { const e = document.getElementById('v-' + id); scrollTo(0, e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * f) }, [s, f]); await p.waitForTimeout(1500); await p.screenshot({ path: `${__dirname}/out/limpo-${s}.png` }) }
  await b.close() })()
