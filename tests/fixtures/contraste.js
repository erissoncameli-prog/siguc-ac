// Mede no navegador, em cada texto à vista, o contraste com o fundo de verdade (mínimo 4,5:1) e o tamanho da letra (mínimo 12 px).
// Devolve a lista do que não passa. Uso: expect(await textosRuins(page, '#raiz *')).toEqual([])
module.exports = (page, seletor) => page.evaluate(seletor => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0)
  const fundo = el => { const cam = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) cam.push(c); if (c[3] === 1) break } return cam.reverse().reduce((b, c) => b.map((v, i) => v * (1 - c[3]) + c[i] * c[3]), [255, 255, 255]) }
  const out = []
  for (const el of document.querySelectorAll(seletor)) {
    if (!el.offsetParent || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const s = getComputedStyle(el), a = lum(rgba(s.color)), b = lum(fundo(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
    if (r < 4.5 || parseFloat(s.fontSize) < 12) out.push(`${el.className || el.tagName} ${r.toFixed(2)} ${s.fontSize} "${el.textContent.trim().slice(0, 24)}"`)
  }
  return out
}, seletor)
