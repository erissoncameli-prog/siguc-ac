// Percorre telas em colunas medindo letra, contraste, largura e alvo de toque. Casos: [tela, endereço, botão da ficha ou 'novo']
// V[tela](page, { tema, largura, busca }) abre cada uma; `semLista`: telas que não têm lista (o texto casa com o endereço).
const { expect } = require('@playwright/test')
const textosRuins = require('./contraste.js')
module.exports = async (page, V, casos, { tema, largura, semLista = /^$/ }) => {
  for (const [tela, busca, a] of casos) {
    const caso = `${tela} ${busca} ${a || ''}`
    await V[tela](page, { tema, largura, busca })
    const ver = s => page.locator(s).filter({ visible: true }).first()
    if (!busca || !semLista.test(busca)) await ver('.imt-linha, .imt-det-topo, .re-kpis').waitFor()
    if (a === 'novo') await ver('[data-cad-novo]').click()
    else if (a) {
      if (!/item=/.test(busca) && largura < 700) await ver('.imt-abre').click()
      await ver(`[data-imt-acao="${a}"]`).click()
    }
    if (a) await ver('.imt-form [data-ok], .imt-janela [data-ok]').waitFor()
    else if (/item=/.test(busca)) await ver('.imt-det-topo').waitFor()
    await page.waitForTimeout(280)
    // botão apagado não entra na conta (WCAG 1.4.3); .avatar-foto: iniciais verdes sobre degradê dourado, que a medida não enxerga
    expect.soft(await textosRuins(page, ':is(.fade-in, .imt-gaveta, .imt-ov) *:not(.avatar-foto):not(.leaflet-container *):not(:disabled, :disabled *)'), caso).toEqual([])
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
    if (largura >= 700) continue
    const baixos = await page.locator(':is(.imt-gaveta.aberta, .imt-janela) :is(button, summary, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), .btn)').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => [e.textContent.trim().slice(0, 30) || e.id || e.className, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 32))
    expect.soft(baixos, `${caso}: baixo demais para o dedo`).toEqual([])
  }
}
