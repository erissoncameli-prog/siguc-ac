// Validação de Ninhos: reaplica a marca d'água nas fotos do encontro. Usa o mesmo desenho do app de campo
// (js/brigada-captura.js) com os dados já salvos no ninho; ninguém precisa fotografar de novo. Grava por cima do
// arquivo original, no mesmo caminho, e muda o fim do endereço para o navegador não mostrar a foto antiga.

// Caminho do arquivo dentro do bucket, a partir do endereço gravado
function _bnvCaminho(url) {
  const marca = '/biomonitor-fotos/', i = url.indexOf(marca)
  return i === -1 ? null : url.slice(i + marca.length).split('?')[0]
}

// Devolve { ok, falhas, urls }: quantas fotos ganharam a marca, quantas não, e os endereços para gravar no ninho.
async function bnvReaplicarMarca(n) {
  const gps = n.lat != null && n.lng != null ? { lat: Number(n.lat), lng: Number(n.lng) } : null
  const contexto = { brigada: n.grupo_nome || null, tipoOcorrencia: 'Encontro de Ninho', local: n.praia_nome ? `Praia: ${n.praia_nome}` : null, logos: await logosAtualizar() }
  const urls = [...n.foto_urls]
  let ok = 0, falhas = 0
  for (let i = 0; i < urls.length; i++) {
    const original = urls[i], caminho = _bnvCaminho(original)
    if (!caminho) { falhas++; continue }
    try {
      const resp = await fetch(await fotoUrlAssinada(original) || original)   // bucket privado: assina antes de baixar
      if (!resp.ok) throw new Error('não foi possível baixar a foto original')
      const marcada = await bCapturaProcessarArquivo(await resp.blob(), { nome: n.monitor_nome || 'Monitor' }, gps, contexto)
      const { error } = await db.storage.from('biomonitor-fotos').upload(caminho, marcada, { upsert: true, contentType: marcada.type || 'image/jpeg' })
      if (error) throw error
      urls[i] = `${original.split('?')[0]}?v=${Date.now()}`
      ok++
    } catch (e) { console.warn('[marca d\'água] falha na foto', original, e); falhas++ }
  }
  return { ok, falhas, urls }
}
