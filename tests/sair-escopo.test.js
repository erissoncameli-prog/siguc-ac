// ── Sair de um app não derruba os outros, e falha de rede não desconecta ninguém ──
// Executar: npx playwright test tests/sair-escopo.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
//
// signOut() sem argumento revoga TODAS as sessões da pessoa: quem saía no celular derrubava o computador e os outros
// apps, e só descobria quando a fila offline não enviava. A regra que este arquivo trava:
//   - saída pedida pela pessoa e limpeza de sessão = só a sessão deste app ('local');
//   - conta desativada em `usuarios` = todas ('global'); não encontrada aqui = só esta (monitor do Biomonitor
//     não tem linha em usuarios, e o app dele segue valendo);
//   - servidor sem resposta não é "conta inativa": ninguém é desconectado.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const F = require('./fixtures/frota-servidor-falso.js')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const RAIZ = path.join(__dirname, '..')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

const REDE = { data: null, status: 0, error: { message: 'TypeError: Failed to fetch', code: '' } }
const PESSOA = { id: 'u1', nome_completo: 'Pessoa Teste', email: 'p@x.invalid', perfil: 'gestor', ativo: true, deve_trocar_senha: false }

function cliente() {
  window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' })
  window.loadEnv = () => window._sigucEnvPromise
  const sessao = { user: { id: 'u1', email: 'p@x.invalid' }, access_token: 't', expires_at: 4102444800 }
  const q = nome => {
    let um = false
    const px = new Proxy(function () {}, { get(_, k) {
      if (k === 'then') return (a, b) => window.__resp(nome, um).then(a, b)
      if (k === 'catch') return undefined   // como a biblioteca de verdade
      if (k === 'single' || k === 'maybeSingle') um = true
      return () => px
    } })
    return px
  }
  let falha = null
  window.supabase = { createClient: () => ({
    from: t => q(t), rpc: f => q('rpc:' + f),
    auth: {
      getSession: async () => {
        const s = falha || await window.__sessao()
        if (s === 'vencida-sem-rede') falha = s   // a biblioteca repete a falha por 60 s sem ir à rede; só a página nova começa limpa
        return falha ? { data: { session: null }, error: { name: 'AuthRetryableFetchError' } } : { data: { session: s ? sessao : null }, error: null }
      },
      signInWithPassword: async () => ({ data: { session: sessao, user: sessao.user }, error: null }),
      signOut: async o => { await window.__saiu(o || null); return { error: null } },
      refreshSession: async () => ({ data: { session: sessao }, error: null }),
      getUser: async () => ({ data: { user: sessao.user } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    storage: { from: () => ({ createSignedUrl: async () => ({ data: null }), createSignedUrls: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    channel: () => ({ on() { return this }, subscribe() { return this } }), functions: { invoke: async () => ({ data: null }) },
  }) }
}

// `srv` é o servidor: tabelas, rede ligada ou não e as saídas recebidas (sobrevive à troca de página).
async function abrir(page, endereco, { tabelas = {}, rede = true, sessao = true } = {}) {
  const srv = { saidas: [], rede, sessao, tabelas: { usuarios: PESSOA, pesquisadores: null, ...tabelas } }
  await page.exposeFunction('__saiu', o => { srv.saidas.push(o?.scope || 'sem escopo'); srv.sessao = false })
  await page.exposeFunction('__sessao', () => srv.sessao)
  await page.exposeFunction('__resp', (nome, um) => {
    if (!srv.rede) return REDE
    const v = nome in srv.tabelas ? srv.tabelas[nome] : null
    return { data: v ?? (um || nome.startsWith('rpc:') ? null : []), error: null, status: 200 }
  })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname === 'supabase.falso') return srv.rede ? r.fulfill({ status: 200, body: '' }) : r.abort()
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.addInitScript(() => localStorage.setItem('siguc_tema', 'claro'))
  await page.addInitScript(cliente)
  page.on('dialog', d => d.accept())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${BASE}/${endereco}`)
  return srv
}
const clicar = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel)

test('toda saída declara o escopo, e "todas as sessões" só para conta desativada ou senha trocada', () => {
  const arquivos = ['index.html', ...['js', 'pages'].flatMap(d => fs.readdirSync(path.join(RAIZ, d)).filter(f => /\.(js|html)$/.test(f)).map(f => `${d}/${f}`))]
  const sem = [], todas = []
  for (const a of arquivos) for (const [, arg] of fs.readFileSync(path.join(RAIZ, a), 'utf8').matchAll(/auth\.signOut\(([^)]*)\)/g)) {
    if (!/scope:/.test(arg)) sem.push(a)
    if (/^\{ scope: 'global' \}$/.test(arg)) todas.push(a)
  }
  expect(sem).toEqual([])
  expect(todas).toEqual(['js/portal-senha.js', 'pages/brigada.html'])
})

// ── Sair: só a sessão deste app ──
const MONITOR = { id: 'm1', nome_completo: 'Monitora Teste', grupo_id: 'g1', deve_trocar_senha: false }
const PESQUISADOR = { id: 'c1', ...PESSOA }
const confirmarDlg = page => page.locator('.dlg [data-r="1"]').click()
const APPS = {
  brigadas: { url: 'pages/brigada.html', espera: '#tela-config-pin', sair: p => clicar(p, '#btn-sair'),
    tabelas: { usuarios: { ...PESSOA, perfil: 'brigadista' }, brigadistas: { id: 'b1', nome_completo: 'Pessoa Teste', brigada_id: 'br1' }, brigadas: { id: 'br1', nome: 'Brigada Teste' } } },
  biomonitor: { url: 'pages/biomonitor.html', espera: '#tela-config-pin', sair: p => clicar(p, '#bio-btn-sair'), tabelas: { usuarios: null, 'rpc:bio_monitor_atual': MONITOR } },
  socio: { url: 'pages/socio-app.html', espera: '#tela-pin', sair: async p => { await clicar(p, '#btn-sair'); await confirmarDlg(p) } },
  projetos: { url: 'pages/projeto-campo.html', espera: '#tela-pin', sair: async p => { await clicar(p, '#btn-sair'); await confirmarDlg(p) } },
  pesquisa: { url: 'pages/pesquisa-campo.html', espera: '#tela-pin', sair: async p => { await clicar(p, '#btn-sair'); await clicar(p, '#btn-sair') } },
}
for (const [nome, app] of Object.entries(APPS)) {
  test(`${nome}: sair encerra só a sessão deste app`, async ({ page }) => {
    const srv = await abrir(page, app.url, app)
    await expect(page.locator(app.espera)).toBeVisible({ timeout: 20000 })
    await app.sair(page)
    await expect(page.locator('#tela-login')).toBeVisible()
    expect(srv.saidas).toEqual(['local'])
  })
}

test('frota: sair encerra só a sessão deste app', async ({ page }) => {
  const srv = F.criar(), saidas = []
  await F.instalar(page, srv)
  await F.entrar(page)
  await page.exposeFunction('__saiu', o => { saidas.push(o?.scope || 'sem escopo') })
  await page.evaluate(() => { db.auth.signOut = async o => { await window.__saiu(o || null); return {} }; fazerLogout() })
  await page.locator('.fm-folha.aberto button', { hasText: /^Sair$/ }).click()
  await expect.poll(() => saidas).toEqual(['local'])
})

test('portal do pesquisador: sair encerra só esta sessão', async ({ page }) => {
  const srv = await abrir(page, 'pages/portal-pesquisador.html', { tabelas: { pesquisadores: PESQUISADOR } })
  await page.locator('#pt-sair').click()
  await page.waitForURL('**/login-pesquisador.html')
  expect(srv.saidas).toEqual(['local'])
})

// ── Conta desativada × conta que não existe aqui ──
const ERRO_DE = { frota: '#lf-erro' }
for (const nome of ['frota', 'socio', 'projetos', 'pesquisa']) {
  for (const [caso, usuarios, escopo] of [['desativada', { ...PESSOA, ativo: false }, 'global'], ['não encontrada', null, 'local']]) {
    test(`${nome}: conta ${caso} encerra ${escopo === 'global' ? 'todas as sessões' : 'só a deste app'}`, async ({ page }) => {
      const srv = await abrir(page, APPS[nome]?.url || 'pages/frota-app.html', { tabelas: { usuarios } })
      await expect(page.locator(ERRO_DE[nome] || '#login-erro')).toContainText('inativ')
      expect(srv.saidas).toEqual([escopo])
    })
  }
}
test('brigadas: conta desativada não entra, encerra todas as sessões e o PIN não abre o app sem internet', async ({ page }) => {
  const app = APPS.brigadas
  const srv = await abrir(page, app.url, app)
  await expect(page.locator(app.espera)).toBeVisible({ timeout: 20000 })
  await page.evaluate(async () => { await bOfflineSetConfig('pin_hash', 'x'); await bOfflineSetConfig('pin_dono', 'b1') })
  srv.tabelas.usuarios = { ...PESSOA, perfil: 'brigadista', ativo: false }
  await page.reload()
  await expect(page.locator('#login-erro')).toContainText('Usuário inativo', { timeout: 20000 })
  expect(srv.saidas).toEqual(['global'])
  srv.rede = false
  await page.reload()
  await expect(page.locator('#tela-login')).toBeVisible({ timeout: 20000 })
  await expect(page.locator('#tela-bloqueio')).toBeHidden()
})
test('brigadas: sem resposta do servidor abre pelo PIN, sem desconectar', async ({ page }) => {
  const app = APPS.brigadas
  const srv = await abrir(page, app.url, app)
  await expect(page.locator(app.espera)).toBeVisible({ timeout: 20000 })
  await page.evaluate(async () => { await bOfflineSetConfig('pin_hash', 'x'); await bOfflineSetConfig('pin_dono', 'b1') })
  srv.rede = false
  await page.reload()
  await expect(page.locator('#tela-bloqueio')).toBeVisible({ timeout: 20000 })
  expect(srv.saidas).toEqual([])
})
for (const [caso, usuarios, escopo] of [['desativada', { ...PESSOA, ativo: false }, 'global'], ['não encontrada', null, 'local']]) {
  test(`mesa: conta ${caso} vai ao login e encerra ${escopo === 'global' ? 'todas as sessões' : 'só esta'}`, async ({ page }) => {
    const srv = await abrir(page, 'pages/usuarios.html', { tabelas: { usuarios } })
    await page.waitForURL('**/index.html')
    expect(srv.saidas).toEqual([escopo])
  })
}

// ── Falha de rede ──
for (const sessao of [true, 'vencida-sem-rede']) {
  test(`mesa sem resposta do servidor (sessão ${sessao === true ? 'valendo' : 'vencida'}): avisa e reabre quando ele volta, sem desconectar`, async ({ page }) => {
    const srv = await abrir(page, 'pages/usuarios.html', { rede: false, sessao, tabelas: { usuarios: { ...PESSOA, perfil: 'super_admin' } } })   // a tela é só do Super Admin
    const aviso = page.locator('#sem-servidor')
    await expect(aviso).toContainText('Sua sessão continua aberta')
    await aviso.getByRole('button').click()                  // ainda sem rede: o aviso fica
    await expect(aviso.getByRole('button')).toBeEnabled()
    await expect(page.locator('.sidebar')).toHaveCount(0)
    srv.rede = true; srv.sessao = true
    await aviso.getByRole('button').click()
    await expect(page.locator('.sidebar')).toBeVisible()
    await expect(aviso).toHaveCount(0)
    expect(page.url()).toContain('usuarios.html')
    expect(srv.saidas).toEqual([])
  })
}

test('login da mesa: queda de rede depois da senha não vira "conta desativada"', async ({ page }) => {
  const srv = await abrir(page, 'index.html', { sessao: false })
  await page.evaluate(() => { const r = window.__resp; window.__resp = (n, u) => n === 'usuarios' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : r(n, u) })
  await page.fill('#inp-email', 'p@x.invalid'); await page.fill('#inp-senha', 'x'); await page.click('#btn-login')
  await expect(page.locator('#erro-msg')).toContainText('Erro ao conectar')
  expect(srv.saidas).toEqual([])
})

for (const nome of ['socio', 'projetos', 'pesquisa']) {
  test(`${nome}: sem resposta do servidor a sessão fica`, async ({ page }) => {
    const srv = await abrir(page, APPS[nome].url, { rede: false })
    await expect(page.locator('#login-erro')).toContainText('Sem conexão')
    expect(srv.saidas).toEqual([])
  })
}

test('biomonitor: sem resposta do servidor abre pelo PIN de quem já usa o aparelho, sem desconectar', async ({ page }) => {
  const srv = await abrir(page, APPS.biomonitor.url, { ...APPS.biomonitor, rede: false })
  await expect(page.locator('#bio-login-erro')).toContainText('Sem conexão', { timeout: 20000 })   // 1ª vez: não há o que abrir
  srv.rede = true; await page.reload()
  await expect(page.locator('#tela-config-pin')).toBeVisible({ timeout: 20000 })
  await page.evaluate(() => bioOfflineSetPin('1234'))
  for (const sessao of [true, 'vencida-sem-rede']) {
    srv.rede = false; srv.sessao = sessao
    await page.evaluate(() => localStorage.setItem('siguc-biomonitor-session', JSON.stringify({ user: { id: 'u1' } })))
    await page.reload()
    await expect(page.locator('#tela-bloqueio')).toBeVisible({ timeout: 20000 })
    await expect(page.locator('#bio-lock-nome')).toHaveText('Monitora')
  }
  // aparelho com os dados de outra pessoa não abre para esta
  srv.sessao = true
  await page.evaluate(() => bioOfflineSetConfig('monitor_dono', 'outra'))
  await page.reload()
  await expect(page.locator('#bio-login-erro')).toContainText('Sem conexão', { timeout: 20000 })
  expect(srv.saidas).toEqual([])
})

test('páginas do pesquisador: sem resposta do servidor a sessão fica', async ({ page }) => {
  const srv = await abrir(page, 'pages/portal-pesquisador.html', { rede: false })
  for (const pagina of ['portal-pesquisador', 'perfil-pesquisador', 'pesquisa-publica']) for (const sessao of [true, 'vencida-sem-rede']) {
    srv.sessao = sessao
    await page.goto(`${BASE}/pages/${pagina}.html`)
    await expect(page.locator('#toast-pub')).toContainText('Não foi possível carregar')
    expect(page.url()).toContain(pagina)
  }
  srv.sessao = true
  await page.goto(`${BASE}/pages/login-pesquisador.html`)
  await page.fill('#inp-email', 'p@x.invalid'); await page.fill('#inp-senha', 'x'); await page.click('#btn-entrar')
  await expect(page.locator('#erro-msg')).toContainText('Não foi possível entrar agora')
  expect(srv.saidas).toEqual([])
})
