// ── Validação de Ninhos: Validar só grava depois da confirmação ──────
// Servidor estático na raiz: python3 -m http.server 5500
const { test, expect } = require('@playwright/test')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'

async function abrir(page) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: __dirname + '/fixtures/supabase-falso.js' })
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro')
    window.__GRAVOU = []
    const ninho = { id: 'n1', numero_ninho: 'PT-TR-2026-001', praia_nome: 'Praia Teste', qtd_ovos: 21, status: 'encontrado',
      status_validacao: 'pendente', especie: 'tracaja', data_encontro: '2026-09-01', criado_em: '2026-09-01T10:00:00Z' }
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = base(...a)
      return new Proxy(c, { get(o, k) {
        if (k !== 'from') return o[k]
        return t => {
          if (t !== 'vw_ninhos_validacao' && t !== 'ninhos_quelonios') return o.from(t)
          const p = new Proxy(function () {}, { get: (_, m) => {
            if (m === 'update') return v => { window.__GRAVOU.push(v.status_validacao); return p }
            if (m === 'then') return (f, g) => Promise.resolve({ data: t[0] === 'v' ? [ninho] : [], error: null }).then(f, g)
            return () => p
          } })
          return p
        }
      } })
    }
  })
  await page.goto(`${BASE}/pages/biomonitor-validacao.html`)
}
const gravou = page => page.evaluate(() => window.__GRAVOU)

for (const vista of ['cards', 'lista']) {
  test(`Validar (${vista}) pede confirmação: cancelar não grava, confirmar grava uma vez`, async ({ page }) => {
    await abrir(page)
    if (vista === 'lista') await page.locator('#btn-view-lista').click()
    const validar = page.locator('#lista-ninhos').getByRole('button', { name: 'Validar', exact: true })
    await validar.click({ timeout: 20_000 })
    const janela = page.getByRole('alertdialog').or(page.getByRole('dialog'))
    await expect(janela).toContainText('Validar o ninho PT-TR-2026-001?')
    await expect(janela).toContainText('Praia: Praia Teste. Ovos: 21.')
    await janela.getByRole('button', { name: 'Cancelar' }).click()
    await expect(janela).toHaveCount(0)
    expect(await gravou(page)).toEqual([])

    await validar.click()
    await janela.getByRole('button', { name: 'Validar', exact: true }).click()
    await expect.poll(() => gravou(page)).toEqual(['validado'])
  })
}
