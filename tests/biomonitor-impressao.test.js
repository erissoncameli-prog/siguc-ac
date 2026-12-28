// ── Biomonitor · Impressão dos relatórios ───────────────────────────────
// Relato do dono (28/12/2026): a visualização de impressão saía cortada. Trava: (1) só o relatório vai para o papel, com o
// timbre; (2) nada passa da largura da folha nem fica dentro de caixa com rolagem; (3) gráfico no tamanho do próprio cartão,
// sem deformar e com a legenda inteira; (4) bloco que não pode ser partido cabe numa página; (5) depois de imprimir, a tela volta.
// O evento "beforeprint" põe a página na largura do papel, então dá para medir aqui o mesmo desenho que vai para a folha.
const { test, expect } = require('@playwright/test')
const { abrir } = require('./fixtures/biomonitor-tela.js')
const { imprimir, terminar } = require('./fixtures/impressao.js')
const DADOS = require('./fixtures/biomonitor-relatorio.js')   // 41 praias, nomes compridos, todos os gráficos
const svg = (w, h, cor) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${cor}"/></svg>`)}`
const LOGOS = { governo_url: svg(120, 100, '#0a0'), secretaria_url: svg(300, 100, '#00a') }
for (const tema of ['claro', 'escuro']) for (const aba of ['painel', 'detalhado']) {
  test(`relatório, ${aba}, tema ${tema}: folha com timbre e nada cortado`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 820 })
    await abrir(page, 'relatorios-biomonitor', { tema, logos: LOGOS, dados: DADOS })
    await page.locator('#painel-conteudo .painel-kpis').waitFor()
    if (aba !== 'painel') await page.locator('#tab-btn-detalhado').click()
    const graf = aba === 'painel' ? '#graf-p-desfecho, #painel-conteudo canvas' : '#graf-desfecho'
    await page.waitForFunction(s => Chart.getChart(document.querySelector(s)), graf)
    const largura = () => page.evaluate(s => Chart.getChart(document.querySelector(s)).width, graf)
    const antes = await largura()
    await expect(page.locator('#rel-imp-cab img')).toHaveCount(2)
    await expect(page.locator('#rel-imp-cab')).toBeHidden()

    expect(await imprimir(page)).toEqual([])
    await expect(page.locator('#rel-imp-cab h1')).toHaveText(aba === 'painel' ? 'Relatório do Biomonitor: Painel' : 'Relatório do Biomonitor: Relatório detalhado')
    const [acre, sema] = await page.locator('#rel-imp-cab img').evaluateAll(l => l.map(i => { const r = i.getBoundingClientRect(); return { x: r.x, alt: i.alt } }))
    expect(acre.alt).toBe('Governo do Acre'); expect(acre.x).toBeLessThan(sema.x)
    expect(await page.evaluate(() => [getComputedStyle(document.querySelector('.main-content')).backgroundColor, document.documentElement.dataset.tema])).toEqual(['rgb(255, 255, 255)', 'claro'])
    expect(await largura()).not.toBe(antes)

    await terminar(page)
    await expect(page.locator('.topbar')).toBeVisible()
    await expect(page.locator('#rel-imp-cab')).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe(tema)
    await expect.poll(largura).toBe(antes)
    expect(await page.evaluate(s => Chart.getChart(document.querySelector(s)).options.plugins.legend.position, graf)).toBe('right')
  })
}

test('na aba Mapa, Imprimir abre a folha do mapa; nas outras, a impressão do navegador', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor', { logos: LOGOS, dados: DADOS })
  await page.locator('#painel-conteudo .painel-kpis').waitFor()
  await page.evaluate(() => { window._feito = []; window.print = () => _feito.push('print'); window.mapaExportarPDF = () => _feito.push('mapa') })
  await page.getByRole('button', { name: 'Imprimir' }).click()
  await expect.poll(() => page.evaluate(() => _feito)).toEqual(['print'])
  await page.evaluate(() => relTab('mapa'))
  await page.getByRole('button', { name: 'Imprimir' }).click()
  await expect.poll(() => page.evaluate(() => _feito)).toEqual(['print', 'mapa'])
})
