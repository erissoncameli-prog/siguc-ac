// ── Biomonitor · Impressão dos relatórios ───────────────────────────────
// O gráfico (Chart.js) é uma imagem pronta no tamanho da TELA: no papel ele passava da margem ou ficava num canto. Aqui, ao
// imprimir, a folha css/biomonitor-impressao.css vale por um instante também na tela, com a página na largura do papel
// (A4 menos as margens), e cada gráfico é redesenhado nesse tamanho. Ao terminar, tudo volta.
// bioImpressaoAntes(fn): o que a página faz antes de os gráficos serem medidos (ex.: redesenhar no tema claro).
;(function () {
  const LARGURA = '182mm'
  const ESTREITO = 420          // px: gráfico de meia coluna no papel
  let ligado = false, desfazer = []
  const antes = []
  const folha = () => document.querySelector('link[data-bio-impressao]')
  const trocar = (alvo, campo, valor) => { const era = alvo[campo]; desfazer.push(() => { alvo[campo] = era }); alvo[campo] = valor }
  // Na meia coluna a legenda ao lado da rosca e os nomes compridos das barras não cabiam: legenda embaixo, letra um pouco menor.
  function caberNoPapel(g, caixa) {
    if (caixa.clientWidth >= ESTREITO) return
    const o = g.config.options || {}
    const leg = o.plugins && o.plugins.legend
    if (leg && leg.display !== false && /left|right/.test(leg.position || '')) {
      trocar(leg, 'position', 'bottom')
      trocar(leg, 'labels', { ...leg.labels, padding: 7, boxWidth: 8, boxHeight: 8, font: { size: 9.5 } })
      trocar(caixa.style, 'height', '290px')
    }
    if (o.indexAxis === 'y') {
      const y = o.scales && o.scales.y
      if (y && y.ticks) trocar(y, 'ticks', { ...y.ticks, font: { size: 9 } })
    }
  }
  function redesenhar(noPapel) {
    if (!window.Chart) return
    const vistos = [...document.querySelectorAll('canvas')].filter(c => c.offsetParent)
    for (const c of vistos) {
      const g = Chart.getChart(c)
      if (!g) { if (noPapel && c.closest('.rel-chart-wrap')) c.parentElement.classList.add('bio-imp-vazio'); continue }
      if (noPapel) caberNoPapel(g, c.parentElement)
      g.stop(); g.resize(); g.update('none')
    }
  }
  window.bioImpressaoAntes = fn => antes.push(fn)
  window.bioImpressaoLigar = function () {
    const f = folha()
    if (ligado || !f) return
    ligado = true
    antes.forEach(fn => fn())
    f.media = 'all'
    document.documentElement.classList.add('bio-imp-pronta')
    document.body.style.setProperty('width', LARGURA, 'important')
    redesenhar(true)
  }
  window.bioImpressaoDesligar = function () {
    if (!ligado) return
    ligado = false
    const area = document.querySelector('.main-content')
    if (area) area.style.transition = 'none'       // o recuo do menu volta de uma vez, antes de medir os gráficos
    folha().media = 'print'
    document.documentElement.classList.remove('bio-imp-pronta')
    document.body.style.removeProperty('width')
    desfazer.reverse().forEach(f => f()); desfazer = []
    document.querySelectorAll('.bio-imp-vazio').forEach(e => e.classList.remove('bio-imp-vazio'))
    redesenhar(false)
    if (area) requestAnimationFrame(() => { area.style.transition = '' })
  }
  window.addEventListener('beforeprint', window.bioImpressaoLigar)
  window.addEventListener('afterprint', window.bioImpressaoDesligar)

  // Timbre da folha impressa: Acre à esquerda, SEMA à direita, na proporção de cada logo. Escondido na tela.
  window.bioImpressaoTimbreHTML = function (cab, titulo, linha) {
    const img = (u, alt) => u ? `<img src="${esc(u)}" alt="${alt}">` : '<span></span>'
    return `<div class="bio-imp-timbre">${img(cab.logoGoverno, 'Governo do Acre')}<div><b>${esc(cab.secretaria)} — ${esc(cab.siglaSecr)}</b>${esc(cab.diretoria)}<br>${esc(cab.departamento)} · Biomonitoramento</div>${img(cab.logoSecr, 'SEMA')}</div>
      <h1>${esc(titulo)}</h1><p>${esc(linha)}</p>`
  }
})()
