// ── SIGUC-AC · Mapa das UCs — imprimir o mapa na folha cartográfica ───
// (WebGIS, etapa 5). O que está na tela vira a folha de js/mapa-folha.js:
// mesmo enquadramento, as camadas do catálogo que estão ligadas e têm
// desenho no recorte, legenda e fontes geradas desse desenho. A folha sai
// como PDF vetorial. Antes o próprio #mapa era levado à folha e impresso
// pelo navegador (raster da tela, legenda copiada da tela inteira, fontes
// fixas e sem escala numérica nem localização).

async function mapaImprimirAbrir(titulo) {
  if (typeof cmpSairParaImprimir === 'function') cmpSairParaImprimir()
  const m = typeof mapaL !== 'undefined' ? mapaL : null
  if (!m || typeof folAbrirPrevia !== 'function') return false
  const b = m.getBounds()
  const bbox = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]
  let timbre = null, protocolo = null
  const preparar = (async () => {
    timbre = await folPrepararTimbre('monitoramento')
    try { if (typeof gerarProtocolo === 'function') protocolo = await gerarProtocolo() } catch (e) {}
  })()
  const nomePessoa = () => (typeof appState !== 'undefined' && appState.usuario && (appState.usuario.nome_completo || appState.usuario.nome)) || null
  const dataImagem = () => {
    const t = (document.getElementById('cart-imgdata-ctrl')?.textContent || '').replace(/[^\p{L}\p{N}\s.,:;·/%()–—-]/gu, '').replace(/\s+/g, ' ').trim()
    return t || null
  }
  folAbrirPrevia({
    titulo: titulo || 'Mapa das Unidades de Conservação — Acre',
    valores: { fundo: 'tela' },
    gerar: async o => {
      await preparar
      const modo = typeof modoMapaAtual !== 'undefined' ? modoMapaAtual : 'satelite'
      let fundo = o.fundo || 'tela', fundoNota = null
      if (fundo === 'tela') {
        fundo = FOLHA_FUNDO_DA_TELA[modo] || 'esri'
        const tela = (typeof MODOS_MAPA !== 'undefined' && MODOS_MAPA[modo]?.label) || modo
        if (['satelite', 'hibrido', 'ruas'].includes(modo)) fundoNota = `na tela: Google ${tela}, que não libera a imagem para impressão`
      }
      const lido = folLerMapa(bbox, { mapa: m })
      const folha = await folMontar({
        ...o, bbox, fundo, fundoNota, lido, timbre, protocolo,
        rotuloImagem: dataImagem(),
        elaborador: nomePessoa(), origem: 'Mapa das Unidades de Conservação', modulo: 'Mapa das UCs',
      })
      return { folha }
    },
  })
  return true
}
