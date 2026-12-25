// ── Unidades: gestor(a) da UC (DEUC etapa 3, migration 394) ──
// Executar: npx playwright test tests/unidades-gestor.test.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

async function abrir(page, { chefia = true, recusa = false } = {}) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript(([chefia, recusa]) => {
    localStorage.setItem('siguc_tema', 'claro')
    window.__UPD = []
    const uc = (id, codigo, nome, esfera, gestor_id, gestor) => ({ id, codigo, nome, esfera, gestor_id, gestor, categoria: 'APA', grupo: 'uso_sustentavel', status: 'criada', municipios: ['Rio Branco'] })
    const tabelas = {
      unidades_conservacao: [
        uc('u1', 'UC-901', "Floresta d'Água", 'estadual', 'p1', { id: 'p1', nome_completo: 'Ana Teste', ativo: true }),
        uc('u2', 'UC-902', 'Área Dois', 'estadual', null, null),
        uc('u3', 'UC-903', 'Área Três', 'estadual', 'p9', { id: 'p9', nome_completo: 'Caio Teste', ativo: false })],
      usuarios: [{ id: 'p1', nome_completo: 'Ana Teste', perfil: 'gestor' }, { id: 'p2', nome_completo: 'Beto Teste', perfil: 'tecnico' }],
    }
    const cadeia = (nome, dados) => {
      let d = dados
      const p = new Proxy(function () {}, { get(_, k) {
        if (k === 'then') return (ok, er) => Promise.resolve({ data: d, error: null }).then(ok, er)
        if (k === 'update') return v => { window.__UPD.push(v); d = recusa ? [] : [{ id: 'x' }]; return p }
        if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: { id: '00000000-0000-4000-8000-000000000001', nome_completo: 'Pessoa de Teste', perfil: 'super_admin', ativo: true }, error: null })
        return () => p
      } })
      return p
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get(t, k) {
      if (k === 'from') return n => tabelas[n] ? cadeia(n, tabelas[n]) : t.from(n)
      if (k === 'rpc') return (fn, x) => fn === 'imac_minha_visao' ? Promise.resolve({ data: { chefia }, error: null }) : t.rpc(fn, x)
      return t[k]
    } })
  }, [chefia, recusa])
  await page.goto(`${BASE}/pages/unidades.html`)
  await expect(page.locator('#tbody-ucs tr')).toHaveCount(3)
}

test('a lista mostra quem gere, avisa o que falta e a busca acha pelo gestor', async ({ page }) => {
  await abrir(page)
  const l = page.locator('#tbody-ucs tr')
  await expect(l.nth(0).locator('.und-gestor')).toHaveText('Ana Teste')
  await expect(l.nth(1).locator('.und-gestor')).toHaveText('Sem gestor definido')
  await expect(l.nth(2).locator('.und-gestor')).toContainText('conta desativada')
  await page.fill('#busca-uc', 'ana t')
  await expect(l).toHaveCount(1)
})

test('chefia troca o gestor; sem trocar, o campo não vai no pedido', async ({ page }) => {
  await abrir(page)
  await page.locator('#tbody-ucs tr').nth(0).getByText('Editar').click()   // nome com apóstrofo
  await expect(page.locator('#f-nome')).toHaveValue("Floresta d'Água")
  await expect(page.locator('#f-gestor')).toHaveValue('p1')
  await page.click('#btn-salvar-uc')
  await expect(page.locator('#modal-uc')).not.toHaveClass(/aberto/)
  expect(await page.evaluate(() => 'gestor_id' in window.__UPD[0])).toBe(false)
  await page.locator('#tbody-ucs tr').nth(1).getByText('Editar').click()
  await page.selectOption('#f-gestor', 'p2')
  await page.click('#btn-salvar-uc')
  await expect.poll(() => page.evaluate(() => window.__UPD[1]?.gestor_id)).toBe('p2')
})

test('quem não é chefia vê o gestor travado', async ({ page }) => {
  await abrir(page, { chefia: false })
  await page.locator('#tbody-ucs tr').nth(0).getByText('Editar').click()
  await expect(page.locator('#f-gestor')).toBeDisabled()
  await expect(page.locator('#f-gestor')).toHaveValue('p1')
  await expect(page.locator('#f-gestor-dica')).toContainText('Só o secretário')
})

test('edição recusada pelo banco não aparece como sucesso', async ({ page }) => {
  await abrir(page, { recusa: true })
  await page.locator('#tbody-ucs tr').nth(1).getByText('Editar').click()
  await page.click('#btn-salvar-uc')
  await expect(page.getByText('não tem permissão para editar')).toBeVisible()
  await expect(page.locator('#modal-uc')).toHaveClass(/aberto/)
})
