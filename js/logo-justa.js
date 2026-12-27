// ── Logo sem a margem vazia do arquivo ──────────────────────────────────────
// Usada na tela de entrada (js/tela-inicial.js) e no topo das páginas do pesquisador (js/portal.js). A logo do Acre tem muita
// margem no arquivo: sem o corte ela sai com metade do tamanho da outra. A versão pequena fica no aparelho (siguc_logos), porque
// o original pesa 640 KB. Logo trocada em Configurações muda de endereço e é lida de novo.
async function logoJusta(url) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; await i.decode()
  const k = Math.min(1, 560 / i.naturalWidth), c = document.createElement('canvas'), w = c.width = Math.round(i.naturalWidth * k), h = c.height = Math.round(i.naturalHeight * k), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(i, 0, 0, w, h)
  const p = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = (y * w + x) * 4; if (p[n + 3] > 12 && Math.min(p[n], p[n + 1], p[n + 2]) < 246) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } }
  if (x1 <= x0 || y1 <= y0) return url
  const r = document.createElement('canvas'); r.width = x1 - x0 + 1; r.height = y1 - y0 + 1; r.getContext('2d').drawImage(c, -x0, -y0)
  return r.toDataURL('image/png')
}

// Versão para fundo escuro, sem placa branca: bloco de uma cor só com pouco contraste (as letras verdes e cinza) vira claro; brasão e barra
// amarela ficam como são. Devolve null se a logo não tem fundo transparente ou não pode ser lida: aí a página usa a placa.
async function logoNoEscuro(src) {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode()
  const c = document.createElement('canvas'), w = c.width = i.naturalWidth, h = c.height = i.naturalHeight, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0)
  const d = g.getImageData(0, 0, w, h), p = d.data, luz = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  let vazio = 0; for (let n = 3; n < p.length; n += 4) if (p[n] < 20) vazio++
  if (vazio < w * h * .15) return null
  const cheia = x => { for (let y = 0; y < h; y++) if (p[(y * w + x) * 4 + 3] > 20) return true; return false }
  for (let x = 0; x < w; x++) {
    if (!cheia(x)) continue
    const x0 = x, cor = [[], [], []]; while (x < w && cheia(x)) x++
    for (let y = 0; y < h; y++) for (let k = x0; k < x; k++) { const n = (y * w + k) * 4; if (p[n + 3] > 240) for (let j = 0; j < 3; j++) cor[j].push(p[n + j]) }
    if (!cor[0].length) continue
    const m = cor.map(l => [...l].sort((a, b) => a - b)[l.length >> 1]), igual = cor[0].filter((_, k) => m.every((v, j) => Math.abs(cor[j][k] - v) < 28)).length / cor[0].length
    if (igual < .8 || .2126 * luz(m[0]) + .7152 * luz(m[1]) + .0722 * luz(m[2]) > .42) continue
    for (let y = 0; y < h; y++) for (let k = x0; k < x; k++) { const n = (y * w + k) * 4; p[n] = 246; p[n + 1] = 244; p[n + 2] = 236 }
  }
  g.putImageData(d, 0, 0); return c.toDataURL('image/png')
}

// { governo_url, secretaria_url } → [{ u, nome, src }] na ordem do timbre: Acre à esquerda, SEMA à direita
async function logosJustas(l) {
  let guardadas = {}; try { guardadas = JSON.parse(localStorage.getItem('siguc_logos')) || {} } catch (_) { /* navegação privada */ }
  const r = await Promise.all([[l?.governo_url, 'Governo do Acre'], [l?.secretaria_url, 'SEMA/AC']].filter(x => x[0]).map(async ([u, nome]) => ({ u, nome, src: /^data:image/.test(guardadas[u]) ? guardadas[u] : await logoJusta(u).catch(() => u) })))
  const novas = Object.fromEntries(r.filter(x => x.src !== x.u).map(x => [x.u, x.src]))
  if (Object.keys(novas).some(u => !guardadas[u])) try { localStorage.setItem('siguc_logos', JSON.stringify(novas)) } catch (_) { /* idem */ }
  return r
}
