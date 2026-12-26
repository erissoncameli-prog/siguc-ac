// ── Páginas que criam o próprio cliente depois de /api/env ──
// Executar: npx playwright test tests/env-atrasado.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
// O `db` só existe quando /api/env responde. Usar `db` no nível do script derruba a página, e com a resposta
// imediata dos outros testes isso não aparece: aqui o js/env-loader.js é o de verdade e a resposta demora.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

const PESQUISADOR = { id: 'c1', nome_completo: 'Pessoa Teste', email: 'p@x.invalid', instituicao: 'UFAC', ativo: true }

// cfg.sessao: há conta aberta · cfg.tabelas: linha devolvida por tabela (sem ela, erro, como no .single() do banco)
async function preparar(page, cfg = {}) {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.route('**/api/env', async r => {
    await new Promise(ok => setTimeout(ok, 150))
    await r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' } })
  })
  await page.addInitScript(cfg => {
    const consulta = tabela => {
      const linha = cfg.tabelas?.[tabela]
      const q = new Proxy({}, { get: (t, k) => {
        if (k === 'then') return (ok, er) => Promise.resolve(linha ? { data: linha, error: null } : { data: null, error: { message: 'sem linha' } }).then(ok, er)
        if (k === 'catch') return undefined
        return () => q
      } })
      return q
    }
    window.supabase = { createClient: () => {
      const ouvintes = []
      // como a biblioteca real: lê o link ao nascer, limpa o endereço e avisa UMA vez quem já estiver ouvindo
      if (/type=recovery/.test(location.hash)) setTimeout(() => { location.hash = ''; ouvintes.forEach(f => f('PASSWORD_RECOVERY', {})) }, 0)
      return {
        from: consulta, rpc: consulta,
        auth: {
          getSession: async () => ({ data: { session: cfg.sessao ? { user: { id: 'u1', email: 'p@x.invalid' } } : null } }),
          onAuthStateChange: f => { ouvintes.push(f); return { data: { subscription: { unsubscribe() {} } } } },
          signOut: async () => ({}),
        },
      }
    } }
  }, cfg)
  return erros
}

test('perfil do pesquisador abre com os dados da pessoa', async ({ page }) => {
  const erros = await preparar(page, { sessao: true, tabelas: { pesquisadores: PESQUISADOR } })
  await page.goto(`${BASE}/pages/perfil-pesquisador.html`)
  await expect(page.locator('#p-nome')).toHaveValue('Pessoa Teste')
  await expect(page.locator('#loading')).toBeHidden()
  expect(erros).toEqual([])
})

test('perfil do pesquisador sem conta aberta leva ao login', async ({ page }) => {
  const erros = await preparar(page)
  await page.goto(`${BASE}/pages/perfil-pesquisador.html`)
  await expect(page).toHaveURL(/login-pesquisador\.html/)
  expect(erros).toEqual([])
})

test('portal do pesquisador abre com o nome da pessoa', async ({ page }) => {
  const erros = await preparar(page, { sessao: true, tabelas: { pesquisadores: PESQUISADOR, pesquisas: [] } })
  await page.goto(`${BASE}/pages/portal-pesquisador.html`)
  await expect(page.locator('#bv-titulo')).toHaveText('Olá, Pessoa')
  expect(erros).toEqual([])
})

test('portal do pesquisador sem conta aberta leva ao login', async ({ page }) => {
  const erros = await preparar(page)
  await page.goto(`${BASE}/pages/portal-pesquisador.html`)
  await expect(page).toHaveURL(/login-pesquisador\.html/)
  expect(erros).toEqual([])
})

test('nova senha: o link do e-mail abre o formulário, pelo evento da biblioteca', async ({ page }) => {
  const erros = await preparar(page)
  await page.goto(`${BASE}/pages/redefinir-senha-pesquisador.html#access_token=t&refresh_token=r&type=recovery`)
  await expect(page.locator('#estado-form')).toBeVisible()
  // não basta o formulário: ele também aparece sozinho em 1,2 s, mesmo com o evento perdido
  expect(await page.evaluate(() => _recoveryReady)).toBe(true)
  expect(erros).toEqual([])
})

test('nova senha: sem link mostra "Link inválido"', async ({ page }) => {
  const erros = await preparar(page)
  await page.goto(`${BASE}/pages/redefinir-senha-pesquisador.html`)
  await expect(page.locator('#estado-erro')).toBeVisible()
  await expect(page.locator('#estado-form')).toBeHidden()
  expect(erros).toEqual([])
})

test('nova senha: link vencido não abre o formulário da conta que já estava aberta', async ({ page }) => {
  const erros = await preparar(page, { sessao: true })
  await page.goto(`${BASE}/pages/redefinir-senha-pesquisador.html#error=access_denied&error_code=otp_expired`)
  await expect(page.locator('#estado-erro')).toBeVisible()
  await expect(page.locator('#estado-form')).toBeHidden()
  expect(erros).toEqual([])
})

test.describe('login do pesquisador', () => {
  // o portal tem os próprios testes: aqui só importa chegar a ele
  const portalVazio = page => page.route('**/portal-pesquisador.html', r => r.fulfill({ contentType: 'text/html', body: 'portal' }))

  test('quem já está logado vai direto ao portal', async ({ page }) => {
    const erros = await preparar(page, { sessao: true, tabelas: { pesquisadores: PESQUISADOR } })
    await portalVazio(page)
    await page.goto(`${BASE}/pages/login-pesquisador.html`)
    await expect(page).toHaveURL(/portal-pesquisador\.html/)
    expect(erros).toEqual([])
  })

  for (const [caso, cfg] of [
    ['sem conta aberta', {}],
    ['com conta inativa', { sessao: true, tabelas: { pesquisadores: { ...PESQUISADOR, ativo: false } } }],
    ['quando o cadastro não pôde ser lido', { sessao: true }],
  ]) test(`fica no login ${caso}`, async ({ page }) => {
    const erros = await preparar(page, cfg)
    await portalVazio(page)
    const env = page.waitForResponse('**/api/env')
    await page.goto(`${BASE}/pages/login-pesquisador.html`)
    await env
    await page.waitForTimeout(300)
    await expect(page).toHaveURL(/login-pesquisador\.html/)
    await expect(page.locator('#btn-entrar')).toBeVisible()
    expect(erros).toEqual([])
  })
})

test.describe('tela de entrada do SIGUC', () => {
  const destinosVazios = page => page.route(/\/pages\/(dashboard|trocar-senha)\.html/, r => r.fulfill({ contentType: 'text/html', body: 'destino' }))
  const ativo = { usuarios: { ativo: true, deve_trocar_senha: false } }

  for (const [caso, usuarios, destino] of [
    ['com sessão aberta na aba vai direto ao dashboard', ativo.usuarios, /pages\/dashboard\.html/],
    ['com sessão aberta e senha provisória vai à troca de senha', { ativo: true, deve_trocar_senha: true }, /pages\/trocar-senha\.html/],
  ]) test(caso, async ({ page }) => {
    const erros = await preparar(page, { sessao: true, tabelas: { usuarios } })
    await destinosVazios(page)
    await page.goto(`${BASE}/index.html`)
    await expect(page).toHaveURL(destino)
    expect(erros).toEqual([])
  })

  for (const [caso, cfg, busca] of [
    ['sem sessão', {}, ''],
    ['depois da inatividade, mesmo que tenha sobrado sessão', { sessao: true, tabelas: ativo }, '?motivo=inatividade'],
    // ir ao dashboard sem conferir virava vaivém sem fim com o Supabase fora do ar
    ['quando o cadastro não pôde ser lido', { sessao: true }, ''],
    ['com conta desativada', { sessao: true, tabelas: { usuarios: { ativo: false, deve_trocar_senha: false } } }, ''],
  ]) test(`fica no login ${caso}`, async ({ page }) => {
    const erros = await preparar(page, cfg)
    await destinosVazios(page)
    const env = page.waitForResponse('**/api/env')
    await page.goto(`${BASE}/index.html${busca}`)
    await env
    await page.waitForTimeout(300)
    await expect(page).toHaveURL(/index\.html/)
    await expect(page.locator('#btn-login')).toBeVisible()
    await expect(page.locator('#aviso-inatividade')).toBeVisible({ visible: !!busca })
    expect(erros).toEqual([])
  })
})
