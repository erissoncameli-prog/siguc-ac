// Confere a folha impressa dos relatórios do Biomonitor (js/biomonitor-impressao.js) medindo a própria página na largura do papel.
const PAGINA_PX = (297 - 29) * 96 / 25.4

const terminar = page => page.evaluate(() => window.dispatchEvent(new Event('afterprint')))

// Avisa da impressão e devolve o que está errado na folha, em texto (lista vazia = certo). Tudo no mesmo instante: é nele que o
// navegador fotografa a página, e o que ainda estiver se movendo sai no lugar errado.
const imprimir = page => page.evaluate(alturaPagina => {
  window.dispatchEvent(new Event('beforeprint'))
  const ver = e => { const r = e.getBoundingClientRect(); return r.width && r.height ? r : null }
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className.baseVal ?? e.className).split(' ')[0]}`
  const dir = document.body.getBoundingClientRect().right, erros = []
  const area = document.querySelector('.page-body').getBoundingClientRect()
  if (Math.abs(area.width - 182 * 96 / 25.4) > 2) erros.push(`área do relatório com ${Math.round(area.width)} px`)
  for (const s of ['.sidebar', '.topbar', '#siguc-progress-bar', '.guia-fab', '.btn']) for (const e of document.querySelectorAll(s)) if (ver(e)) erros.push('no papel: ' + nome(e))
  for (const e of document.querySelectorAll('.page-body *')) {
    if (e.closest('svg') && e.tagName !== 'svg') continue
    const r = ver(e); if (!r) continue
    const c = getComputedStyle(e)
    if (r.right > dir + 1) erros.push(`passa ${Math.round(r.right - dir)} px da folha: ${nome(e)}`)
    if (/auto|scroll/.test(c.overflowX + c.overflowY)) erros.push('caixa com rolagem: ' + nome(e))
    if (c.breakInside === 'avoid' && r.height > alturaPagina) erros.push(`não cabe numa página: ${nome(e)}`)
  }
  for (const c of document.querySelectorAll('canvas')) {
    const r = ver(c); if (!r) continue
    const g = Chart.getChart(c), k = c.closest('.rel-chart-card,.painel-card,.ac-chart-wrap,.ac-fig').getBoundingClientRect()
    if (!g) { erros.push('gráfico em branco: ' + nome(c)); continue }
    if (Math.abs(r.width - g.width) > 2 || Math.abs(r.height - g.height) > 2) erros.push('gráfico deformado: ' + nome(c))
    if (r.right > k.right + 1 || r.bottom > k.bottom + 1) erros.push('gráfico sai do cartão: ' + nome(c))
    if (g.legend?.options.display !== false) for (const b of g.legend?.legendHitBoxes || []) if (b.left < -1 || b.left + b.width > g.width + 1) erros.push('legenda cortada: ' + nome(c))
    if (g.scales.y && g.options.indexAxis === 'y') { const y = g.scales.y; g.ctx.font = Chart.helpers.toFont(y.options.ticks.font).string
      for (const t of y.ticks) if (g.ctx.measureText(t.label).width > y.width) erros.push('nome cortado: ' + t.label) }
  }
  return erros
}, PAGINA_PX)

module.exports = { imprimir, terminar }
