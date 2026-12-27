// Validação de Ninhos: reaplica a marca d'água nas fotos do encontro. Usa o mesmo desenho do app de campo
// (js/brigada-captura.js) com os dados já salvos no ninho; ninguém precisa fotografar de novo. Grava por cima do
// arquivo original, no mesmo caminho, e muda o fim do endereço para o navegador não mostrar a foto antiga.

let _bnvLogos = null
async function _bnvBuscarLogos() {
  if (_bnvLogos) return _bnvLogos
  try {
    const { data } = await db.from('config_sistema').select('dados').eq('id', 1).single()
    const logos = data?.dados?.logos
    if (!logos) return null
    const baixar = async url => {
      if (!url) return null
      try { const r = await fetch(url); return r.ok ? await r.blob() : null } catch { return null }
    }
    const blobParaBase64 = blob => new Promise((res, rej) => {
      const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob)
    })
    const logoParaBranco = async blob => {
      const img = new Image()
      const bUrl = URL.createObjectURL(blob)
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = bUrl })
      const cv = document.createElement('canvas')
      cv.width = img.naturalWidth; cv.height = img.naturalHeight
      const ctx = cv.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const d = ctx.getImageData(0, 0, cv.width, cv.height)
      const p = d.data
      for (let i = 0; i < p.length; i += 4) {
        const lum = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / 255
        const tinta = (1 - lum) * (p[i + 3] / 255)
        p[i] = p[i + 1] = p[i + 2] = 255
        p[i + 3] = Math.round(255 * Math.min(1, tinta * 1.25))
      }
      ctx.putImageData(d, 0, 0)
      URL.revokeObjectURL(bUrl)
      return new Promise(res => cv.toBlob(b => res(b), 'image/png'))
    }
    const preparar = async (urlBranca, urlColorida) => {
      const oficial = await baixar(urlBranca)
      if (oficial) return blobParaBase64(oficial)
      const colorida = await baixar(urlColorida)
      if (!colorida) return null
      return blobParaBase64(await logoParaBranco(colorida))
    }
    _bnvLogos = {
      gov: await preparar(logos.governo_branca_url,    logos.governo_url),
      sec: await preparar(logos.secretaria_branca_url, logos.secretaria_url),
    }
  } catch (e) { console.warn('[reprocessar-fotos] logos:', e); _bnvLogos = null }
  return _bnvLogos
}

// Caminho do arquivo dentro do bucket, a partir do endereço gravado
function _bnvCaminho(url) {
  const marca = '/biomonitor-fotos/', i = url.indexOf(marca)
  return i === -1 ? null : url.slice(i + marca.length).split('?')[0]
}

// Devolve { ok, falhas, urls }: quantas fotos ganharam a marca, quantas não, e os endereços para gravar no ninho.
async function bnvReaplicarMarca(n) {
  const gps = n.lat != null && n.lng != null ? { lat: Number(n.lat), lng: Number(n.lng) } : null
  const contexto = { brigada: n.grupo_nome || null, tipoOcorrencia: 'Encontro de Ninho', local: n.praia_nome ? `Praia: ${n.praia_nome}` : null, logos: await _bnvBuscarLogos() }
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
