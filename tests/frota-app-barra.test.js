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

// ── A luz que corre entre as abas (js/luz-nav.js) ──
const anel = page => page.evaluate(() => {
  const n = document.querySelector('.fm-abas').getBoundingClientRect(), l = document.querySelector('.luz-nav-nucleo'), b = document.querySelector('.fm-aba.ativa').getBoundingClientRect()
  return { largura: +l.getAttribute('width'), altura: +l.getAttribute('height'), desvio: Math.abs(n.left + +l.getAttribute('x') + l.getAttribute('width') / 2 - (b.left + b.width / 2)), acesa: getComputedStyle(l.closest('svg')).opacity !== '0' }
})
const naAba = (a, folga = 1.5) => { expect(a.acesa).toBe(true); expect(a.desvio).toBeLessThan(folga); expect(Math.abs(a.largura - a.altura)).toBeLessThan(folga) }

test.describe('luz da barra, no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const modo of ['motorista', 'gestor', 'solicitante']) {
    test(`[${modo}] a luz corre da aba antiga para a nova e para no centro dela`, async ({ page }) => {
      await preparar(page, modo)
      await page.evaluate(() => fmAba('inicio')); await page.waitForTimeout(700)
      naAba(await anel(page))
      // A tela que entra de lado não pode alargar a página: a barra fixa alargaria junto e a luz pararia fora do lugar.
      const v = await page.evaluate(async () => {
        const l = document.querySelector('.luz-nav-nucleo'), q = [], t0 = performance.now(), w0 = document.querySelector('.fm-abas').offsetWidth
        document.querySelector('.fm-aba[data-tab="perfil"]').click()
        await new Promise(ok => { const p = () => { q.push([+l.getAttribute('width'), document.querySelector('.fm-abas').offsetWidth - w0]); performance.now() - t0 < 1000 ? requestAnimationFrame(p) : ok() }; requestAnimationFrame(p) })
        return { maior: Math.max(...q.map(x => x[0])), alargou: Math.max(...q.map(x => Math.abs(x[1]))) }
      })
      expect(v.maior, 'a luz não esticou no caminho').toBeGreaterThan(100)
      expect(v.alargou).toBe(0)
      naAba(await anel(page))
    })
  }

  test('número que chega no meio do caminho não corta a luz', async ({ page }) => {
    await preparar(page, 'motorista')
    await page.evaluate(() => { fmAba('inicio'); fmSelo('viagens', 2); fmSelo('perfil', 0) }); await page.waitForTimeout(700)
    const meio = await page.evaluate(async () => {
      document.querySelector('.fm-aba[data-tab="resumo"]').click()
      const l = document.querySelector('.luz-nav-nucleo'); let maior = 0
      for (let i = 0; i < 40; i++) { await new Promise(requestAnimationFrame); fmSelo('viagens', 3); fmSelo('perfil', 0); maior = Math.max(maior, +l.getAttribute('width')) }
      return maior
    })
    expect(meio).toBeGreaterThan(100)
  })

  test('arrastar o dedo pela barra leva a luz e abre a aba onde ele parou', async ({ page }) => {
    await preparar(page, 'motorista')
    await page.evaluate(() => fmAba('inicio')); await page.waitForTimeout(700)
    const c = await page.context().newCDPSession(page)
    const meio = a => page.evaluate(x => { const r = document.querySelector(`.fm-aba[data-tab="${x}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }, a)
    const toque = (type, p) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
    const de = await meio('inicio'), ate = await meio('resumo')
    await toque('touchStart', de)
    for (let i = 1; i <= 10; i++) { await toque('touchMove', { x: de.x + (ate.x - de.x) * i / 10, y: de.y + 2 }); await page.waitForTimeout(16) }
    await toque('touchEnd')
    await expect(page.locator('.fm-aba[aria-current]')).toHaveText(/Resumo/)
    await page.waitForTimeout(700); naAba(await anel(page))
    // Gesto cortado pelo Android: nada abre, e a luz volta.
    await toque('touchStart', ate); await toque('touchMove', { x: ate.x - 60, y: ate.y }); await toque('touchMove', { x: ate.x - 150, y: ate.y }); await page.waitForTimeout(60); await toque('touchCancel')
    await page.waitForTimeout(500)
    await expect(page.locator('.fm-aba[aria-current]')).toHaveText(/Resumo/); naAba(await anel(page))
  })

  test('com "reduzir movimento" a luz muda de aba sem correr', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await preparar(page, 'motorista')
    await page.evaluate(() => fmAba('inicio')); await page.evaluate(() => fmAba('perfil'))
    naAba(await anel(page))
  })

  test('sem o arquivo da luz, a barra continua marcando a aba aberta', async ({ page }) => {
    await page.route('**/js/luz-nav.js', r => r.abort())
    await preparar(page, 'motorista')
    await page.locator('.fm-aba[data-tab="viagens"]').tap()
    const v = await page.evaluate(() => [...document.querySelectorAll('.fm-aba')].map(b => getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)'))
    expect(v).toEqual([false, true, false, false])
  })
})

for (const w of [320, 390, 844]) {
  test(`${w}px: a aba inteira responde ao toque, e os nomes não se encostam`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 640 })
    await preparar(page, 'gestor')
    const v = await page.evaluate(() => {
      const n = document.querySelector('.fm-abas').getBoundingClientRect(), abas = [...document.querySelectorAll('.fm-aba')], meio = abas.map(b => { const r = b.getBoundingClientRect(); return r.left + r.width / 2 }), passo = meio[1] - meio[0], erros = []
      abas.forEach((b, i) => {
        for (const fx of [-.44, 0, .44]) for (const fy of [.1, .5, .9]) {
          const e = document.elementFromPoint(meio[i] + passo * fx, n.top + n.height * fy)
          if (!e || e.closest('.fm-aba') !== b) erros.push(`${b.dataset.tab} ${fx}x${fy}`)
        }
      })
      const nomes = abas.map(b => { const s = b.querySelector('span:not(.fm-selo)'), r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect() })
      return { erros, folga: Math.min(...nomes.slice(1).map((r, i) => r.left - nomes[i].right)), fora: nomes.some(r => r.left < n.left || r.right > n.right || r.bottom > n.bottom) }
    })
    expect(v.erros).toEqual([]); expect(v.folga).toBeGreaterThan(5); expect(v.fora).toBe(false)
  })
}
