// Foto de teste para o enquadramento: em pé, com faixas de cor — vermelho no alto (o rosto), verde no meio (o peito), azul embaixo.
const foto = (page, w = 600, h = 1200) => page.evaluate(async ([w, h]) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h
  ;['#ff0000', '#00ff00', '#0000ff'].forEach((x, i) => { g.fillStyle = x; if (h >= w) g.fillRect(0, i * h / 3, w, h / 3 + 1); else g.fillRect(i * w / 3, 0, w / 3 + 1, h) })
  const b = await new Promise(r => c.toBlob(r, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]
}, [w, h]).then(b => ({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(b) }))
// Cor de pontos do arquivo que subiu (window.__ARQ): [x, y] de 0 a 1
const cores = (page, nome, pontos) => page.evaluate(async ([nome, pontos]) => {
  const k = Object.keys(window.__ARQ).filter(k => new RegExp(nome).test(k)).pop(), i = await createImageBitmap(window.__ARQ[k]), c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = i.width; c.height = i.height; g.drawImage(i, 0, 0)
  return { w: i.width, h: i.height, cor: pontos.map(([x, y]) => { const d = g.getImageData(Math.min(i.width - 1, x * i.width), Math.min(i.height - 1, y * i.height), 1, 1).data; return d[0] > 180 ? 'vermelho' : d[1] > 180 ? 'verde' : d[2] > 180 ? 'azul' : '?' }) }
}, [nome, pontos])
module.exports = { foto, cores }
