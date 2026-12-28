// O menu Sistema é só do Super Admin (decisão do dono, 28/12/2026): os outros perfis nem abrem as telas, e nada delas é lido.
// Quem decide de verdade é o banco (migration 438, supabase/tests/usuarios/20_menu_sistema.sql); aqui se confere a tela.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
test.describe.configure({ mode: 'parallel' })
test.setTimeout(60_000)

// Todo perfil do banco, menos o Super Admin
const PERFIS = ['gestor', 'tecnico', 'financeiro', 'visualizador', 'brigadista', 'biologo', 'secretario', 'diretor', 'chefe_departamento', 'gestor_uc',
  'assistente_admin', 'pesquisador_externo', 'validador_brigada', 'validador_fauna']
// O que só estas telas pedem ao banco
const DELAS = /auditoria_acessos|cargo_ocupacoes|delegacoes_temporarias|vw_lotacoes_vigentes|vw_credenciamentos|vw_modulo_unidades|app_erros_resumo|lgpd_solicitacoes/
const TELAS = { usuarios: '#usr-lista .imt-lista', 'historico-acessos': '#filter-chips', 'estrutura-organizacional': '#est-setores', configuracoes: '#pane-identidade', 'saude-sistema': '#saude-essenciais' }

async function preparar(page, perfil) {
  await page.addInitScript(p => {
    window.__USUARIO_TESTE = { id: '00000000-0000-4000-8000-000000000001', nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: p, ativo: true }
    localStorage.setItem('siguc_tema', 'claro')
  }, perfil)
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.origin !== new URL(BASE).origin) return r.abort()
    return u.pathname === '/pages/dashboard.html' ? r.fulfill({ contentType: 'text/html', body: '<title>visão geral</title>' }) : r.continue()
  })
}

for (const [tela, pronta] of Object.entries(TELAS)) {
  test(`${tela}: abre para o Super Admin; os outros perfis voltam para a Visão Geral sem ler nada`, async ({ browser, page }) => {
    await preparar(page, 'super_admin')
    await page.goto(`${BASE}/pages/${tela}.html`)
    await expect(page.locator(pronta)).toBeAttached({ timeout: 15000 })
    await expect(page.locator('.nav-grupo[data-grupo="sistema"]')).toHaveCount(1)
    const entraram = [], lidos = []
    for (const perfil of PERFIS) {
      const outra = await browser.newPage()
      await outra.exposeFunction('__AO_PEDIR', nome => { if (DELAS.test(nome)) lidos.push(`${perfil}: ${nome}`) })
      await preparar(outra, perfil)
      await outra.goto(`${BASE}/pages/${tela}.html`, { waitUntil: 'commit' })
      await outra.waitForURL('**/dashboard.html', { timeout: 6000, waitUntil: 'commit' }).catch(() => entraram.push(perfil))
      await outra.close()
    }
    expect(entraram).toEqual([])
    expect(lidos).toEqual([])
  })
}
