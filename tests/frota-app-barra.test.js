// ── App Frota · barra de abas ──────────────────────
// Executar: npx playwright test tests/frota-app-barra.test.js
//
// A barra já sumiu três vezes pelo mesmo motivo: um ANCESTRAL com `transform` diferente de `none` prende o
// `position: fixed` dos descendentes (CSS Transforms L1). Ela ia para o fim do documento, "voltava" ao rolar até
// lá e a área de toque descolava da pintada. As animações de troca de tela (.fw-tela-*) deixavam esse resto.
// Estes testes montam a casca de cada perfil com muito conteúdo, sem login, e reprovam se isso voltar.
const { test, expect } = require('@playwright/test')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'

async function abrirSemSessao(page) {
  await page.goto(`${BASE}/pages/frota-app.html`)
  await page.locator('#tela-login-frota').waitFor({ state: 'visible', timeout: 15_000 })
}
async function preparar(page, modo) {
  await abrirSemSessao(page)
  await page.evaluate(m => {
    document.getElementById('tela-login-frota').hidden = true
    _usuario = { id: 'u1', nome_completo: 'Pessoa de Teste' }; _papeis = ['motorista', 'gestor']; _modoAtivo = m
    montarShell(m)
    document.getElementById('fm-conteudo').innerHTML = '<div style="height:3000px"></div>'
    fwTransicaoTela(document.querySelector('.fm-shell'), 'fade'); fwTransicaoTela('fm-conteudo', 'avancar')
  }, modo)
  await page.waitForTimeout(700)
}

for (const modo of ['motorista', 'gestor', 'solicitante']) {
  test(`[${modo}] a barra fica no pé da janela, parada ao rolar, sem transform acima dela`, async ({ page }) => {
    await preparar(page, modo)
    const medir = () => page.evaluate(() => { const r = document.querySelector('.fm-abas').getBoundingClientRect(); return { topo: r.top, pe: r.bottom, janela: innerHeight } })
    const antes = await medir()
    expect(antes.pe).toBeLessThanOrEqual(antes.janela + 1); expect(antes.topo).toBeGreaterThan(0)
    await page.evaluate(() => window.scrollTo(0, 1200)); await page.waitForTimeout(200)
    expect(Math.abs((await medir()).topo - antes.topo)).toBeLessThanOrEqual(1)
    // transform, filter e perspective prendem o position:fixed do mesmo jeito
    expect(await page.evaluate(() => { const fora = []; for (let el = document.querySelector('.fm-abas').parentElement; el && el !== document.documentElement; el = el.parentElement) { const c = getComputedStyle(el); if (c.transform !== 'none' || c.filter !== 'none' || c.perspective !== 'none') fora.push(el.id || el.className) } return fora })).toEqual([])
  })

  test(`[${modo}] quatro abas, e o toque chega à aba certa`, async ({ page }) => {
    await preparar(page, modo)
    await page.evaluate(() => { window.__aba = null; window.fmAba = a => { window.__aba = a } })
    const abas = page.locator('.fm-aba')
    await expect(abas).toHaveCount(4)
    for (const b of await abas.all()) {
      await b.click({ timeout: 5000 })
      expect(await page.evaluate(() => window.__aba)).toBe(await b.getAttribute('data-tab'))
    }
  })
}

test('login e escolha de perfil não têm barra', async ({ page }) => {
  await preparar(page, 'motorista')
  await page.evaluate(() => trocarPerfil())
  await expect(page.locator('.fm-abas')).toHaveCount(0)
  await page.evaluate(() => { montarShell('gestor'); mostrarLoginFrota() })
  await expect(page.locator('.fm-abas')).toHaveCount(0)
})
