// ── Pesquisa: envio pelo portal, documentos e login do pesquisador (migration 396) ──
// Executar: npx playwright test tests/pesquisa-acesso.test.js   (servidor estático na raiz, porta 5500)
// A regra de quem pode o quê é do banco (supabase/tests/pesquisa/10_controle_de_acesso.sql); aqui é o que a tela faz.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

// nome de arquivo escolhido pelo pesquisador que, dentro de um onclick, virava código
const NOME_MAU = "a');window.__invadiu=1;('.pdf"

// Cliente com a MESMA limitação do real: a consulta tem .then, mas não tem .catch
async function preparar(page, cfg = {}) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(cfg => {
    window.__chamadas = []
    window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })
    window.loadEnv = () => window._sigucEnvPromise
    const sessao = { user: { id: 'u1', email: 'p@x.invalid' }, access_token: 't' }
    const conta = { id: 'c1', nome_completo: 'Pessoa Teste', email: 'p@x.invalid', ativo: true }
    const resp = (nome, args) => {
      window.__chamadas.push(nome)
      if (nome === 'rpc:buscar_pesquisa_por_token') return { data: cfg.pesquisa }
      if (nome === 'rpc:submeter_pesquisa_autenticada') return { data: { id: 'p1', numero_processo: 'PESQ/1', token_publico: 'tok' } }
      if (nome === 'from:pesquisadores') return { data: conta }
      return { data: null }
    }
    const consulta = nome => {
      const q = new Proxy({}, { get: (t, k) => {
        if (k === 'then') return (ok, er) => Promise.resolve({ error: null, ...resp(nome) }).then(ok, er)
        if (k === 'catch') return undefined
        return () => q
      } })
      return q
    }
    let falhas = cfg.falharEnvio || 0
    window.supabase = { createClient: () => ({
      from: t => consulta('from:' + t), rpc: f => consulta('rpc:' + f),
      auth: {
        getSession: async () => ({ data: { session: cfg.logado === false ? null : sessao } }),
        signInWithPassword: async () => ({ data: sessao, error: null }), signOut: async () => ({}),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      storage: { from: () => ({
        upload: async p => { window.__chamadas.push('upload:' + p); return p.includes('proposta') && falhas-- > 0 ? { error: { message: 'sem internet' } } : { error: null } },
        createSignedUrl: async p => { window.__chamadas.push('assinar:' + p); return { data: { signedUrl: '' } } },
      }) },
    }) }
  }, cfg)
}

const PESQUISA = {
  id: 'p1', numero_processo: 'PESQ/1', titulo: 'Teste', tipo: 'fauna', etapa: 'submetida', historico: [], criado_em: '2026-12-01T12:00:00Z',
  documentos: [{ id: 'd1', tipo: 'proposta', nome_original: NOME_MAU, storage_path: "p1/x');window.__invadiu=1;('", mime_type: 'application/pdf', criado_em: '2026-12-01T12:00:00Z' }],
}

test('acompanhamento sem login mostra o andamento, mas não abre nem recebe documento', async ({ page }) => {
  await preparar(page, { logado: false, pesquisa: PESQUISA })
  await page.goto(`${BASE}/pages/pesquisa-status.html?token=tok`)
  await expect(page.getByText('PESQ/1').first()).toBeVisible()
  await expect(page.locator('[data-doc]')).toHaveCount(0)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await expect(page.getByText('entre com a sua conta de pesquisador')).toBeVisible()
})

test('acompanhamento com login abre o documento e o nome do arquivo não vira código', async ({ page }) => {
  await preparar(page, { pesquisa: PESQUISA })
  await page.goto(`${BASE}/pages/pesquisa-status.html?token=tok`)
  await page.locator('[data-doc]').click()
  expect(await page.evaluate(() => window.__chamadas.filter(c => c.startsWith('assinar')))).toEqual(['assinar:' + PESQUISA.documentos[0].storage_path])
  expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
  await expect(page.locator('#uz-extra input[type=file]')).toHaveCount(1)
})

test('complementação pedida: com login aparece um só lugar de envio', async ({ page }) => {
  await preparar(page, { pesquisa: { ...PESQUISA, complementacao_solicitada: true, complementacao_motivo: 'Falta o seguro' } })
  await page.goto(`${BASE}/pages/pesquisa-status.html?token=tok`)
  await expect(page.locator('input[type=file]')).toHaveCount(1)
  await expect(page.locator('#btn-comp')).toBeVisible()
})

test('envio que cai no meio continua o mesmo pedido, sem abrir outro', async ({ page }) => {
  await preparar(page, { falharEnvio: 1 })
  await page.goto(`${BASE}/pages/pesquisa-publica.html`)
  await page.waitForFunction(() => window.__chamadas.includes('from:unidades_conservacao'))
  const enviar = () => page.evaluate(async () => {
    _formInicio = Date.now() - 200000
    document.getElementById('captcha-resp').value = _captchaResp
    _arquivos.formulario = new File(['a'], 'form.PDF', { type: 'application/pdf' })
    _arquivos.proposta = new File(['b'], 'proposta sem extensao', { type: 'application/pdf' })
    _equipe = [{ nome_completo: 'A' }]
    await enviarSubmissao()
  })
  await enviar()
  await expect(page.locator('#toast-pub')).toContainText('sem internet')
  await enviar()
  await expect(page.locator('#passo-sucesso')).toBeVisible()
  const c = await page.evaluate(() => window.__chamadas)
  expect(c.filter(x => x === 'rpc:submeter_pesquisa_autenticada')).toHaveLength(1)
  expect(c.filter(x => x === 'rpc:inserir_equipe_pesquisa_publica')).toHaveLength(1)
  expect(c.filter(x => x === 'rpc:anexar_documento_publico')).toHaveLength(2)
  const ups = c.filter(x => x.startsWith('upload:'))
  expect(ups[0]).toMatch(/^upload:p1\/formulario_\d+\.pdf$/)
  expect(ups[2]).toMatch(/^upload:p1\/proposta_\d+\.bin$/)
})

test('login do pesquisador chega ao portal', async ({ page }) => {
  await preparar(page)
  await page.goto(`${BASE}/pages/login-pesquisador.html`)
  if (page.url().includes('login-pesquisador')) {
    await page.evaluate(() => { document.getElementById('inp-email').value = 'p@x.invalid'; document.getElementById('inp-senha').value = 'Senha123'; return fazerLogin() }).catch(() => {})
  }
  await page.waitForURL('**/portal-pesquisador.html')
})

test('mesa: nome de arquivo do pesquisador não vira código e o documento abre', async ({ page }) => {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript(() => localStorage.setItem('siguc_tema', 'claro'))
  await page.goto(`${BASE}/pages/pesquisas.html`)
  await expect(page.locator('#pipeline')).toBeVisible()
  await page.evaluate(d => {
    window.__abriu = null
    abrirDocumento = async p => { window.__abriu = p }
    document.body.insertAdjacentHTML('beforeend', `<div id="t" class="mesa-ov" style="position:fixed;inset:0;z-index:9999">${_renderDocsList([d])}</div>`)
  }, PESQUISA.documentos[0])
  await page.locator('#t [data-ps-doc]').click()
  expect(await page.evaluate(() => [window.__abriu, window.__invadiu])).toEqual([PESQUISA.documentos[0].storage_path, undefined])
})
