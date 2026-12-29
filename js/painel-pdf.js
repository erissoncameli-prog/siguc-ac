// Peças dos painéis no PDF: números grandes, barras, barras divididas e colunas por mês. Prefixo re. Usadas pelos relatórios das Reuniões e dos
// Chamados de TI, sobre o timbre e a tabela de js/agua-relatorio-pdf.js. Depois de js/reunioes.js.
const RE_PDF = { barra: [47, 125, 87], trilho: [228, 234, 230], mulher: [91, 87, 181], homem: [201, 119, 43], outro: [31, 122, 82], cinza: [169, 180, 173], vencida: [179, 38, 30] }
// ctx: o de _agpdfCtx. Cada peça escreve em ctx.y e avança.
function rePdfPecas(ctx) {
  const { pdf } = ctx, larg = ctx.W - AGPDF_M * 2, { muted, texto } = AGPDF_COR
  const letra = (peso, tam, cor) => { pdf.setFont('DMSans', peso); pdf.setFontSize(tam); pdf.setTextColor(...cor) }
  const kpis = l => {
    const passo = larg / l.length
    l.forEach(([v, r], i) => { letra('bold', 20, texto); pdf.text(String(v), AGPDF_M + i * passo, ctx.y + 4); letra('normal', 8, muted); pdf.text(pdf.splitTextToSize(r, passo - 4), AGPDF_M + i * passo, ctx.y + 9) })
    ctx.y += 20
  }
  // barras deitadas em colunas lado a lado: [[título, [[nome, n]], pct]]
  const barras = (grupos, colunas) => {
    const w = (larg - 8 * (colunas - 1)) / colunas, alto = Math.max(...grupos.map(g => g[1].length)) * 5.4 + 8
    _agpdfGarantirEspaco(ctx, alto)
    grupos.forEach(([titulo, linhas, max], i) => {
      const x0 = AGPDF_M + i * (w + 8), nome = Math.min(42, w * .44), m = max || Math.max(1, ...linhas.map(k => k[1]))
      let y = ctx.y
      if (titulo) { letra('bold', 8.5, texto); pdf.text(titulo, x0, y); y += 5 }
      for (const [r, n] of linhas) {
        letra('normal', 8, texto); pdf.text(pdf.splitTextToSize(r, nome - 1)[0], x0, y + 2.6)
        pdf.setFillColor(...RE_PDF.trilho); pdf.rect(x0 + nome, y, w - nome - 9, 3.4, 'F')
        if (n) { pdf.setFillColor(...RE_PDF.barra); pdf.rect(x0 + nome, y, Math.max(.4, (w - nome - 9) * n / m), 3.4, 'F') }
        letra('bold', 8, texto); pdf.text(String(n), x0 + w, y + 2.7, { align: 'right' }); y += 5.4
      }
    })
    ctx.y += alto
  }
  const pilhas = (legenda, linhas, pct) => {
    let lx = AGPDF_M
    _agpdfGarantirEspaco(ctx, linhas.length * 7 + 10)
    for (const [cor, r] of legenda) { pdf.setFillColor(...RE_PDF[cor]); pdf.rect(lx, ctx.y - 2.4, 3, 3, 'F'); letra('normal', 7.5, muted); pdf.text(r, lx + 4.2, ctx.y); lx += pdf.getTextWidth(r) + 10 }
    ctx.y += 3
    for (const [nome, partes, nota] of linhas) {
      const t = reuSoma(partes, n => n), w = larg - 30; let px = AGPDF_M + 30
      letra('normal', 8, texto); pdf.text(nome, AGPDF_M, ctx.y + 3.6)
      if (!t) { letra('normal', 7.5, muted); pdf.text(nota, px, ctx.y + 3.6) }
      partes.forEach((n, i) => {
        if (!n) return
        const cor = legenda[i][0], v = w * n / t; pdf.setFillColor(...RE_PDF[cor]); pdf.rect(px, ctx.y, Math.max(.4, v - .5), 5, 'F')
        if (v > 9) { letra('bold', 7, ['cinza', 'homem'].includes(cor) ? texto : [255, 255, 255]); pdf.text(pct ? reuPct(n, t) + '%' : String(n), px + v / 2, ctx.y + 3.5, { align: 'center' }) }
        px += v
      })
      ctx.y += 7
    }
    ctx.y += 6
  }
  // pares: [[título, campo]], lado a lado; max: a mesma escala nos dois
  const colunas = (l, pares, max) => {
    _agpdfGarantirEspaco(ctx, 40)
    const meio = (larg - 10) / 2
    pares.forEach(([r, k], i) => {
      const x0 = AGPDF_M + i * (meio + 10), m = max || Math.max(1, ...l.map(z => z[k])), w = meio / l.length
      letra('bold', 8.5, texto); pdf.text(r, x0, ctx.y)
      l.forEach((z, j) => {
        const h = 20 * z[k] / m, cx = x0 + j * w + w / 2
        if (h) { pdf.setFillColor(...RE_PDF.barra); pdf.rect(cx - Math.min(3.2, w * .37), ctx.y + 28 - h, Math.min(6.4, w * .74), h, 'F') }
        letra('bold', 7, texto); pdf.text(String(z[k]), cx, ctx.y + 26.8 - h, { align: 'center' }); letra('normal', 6.4, muted); pdf.text([z.rotulo, z.ano].filter(Boolean), cx, ctx.y + 31.5, { align: 'center' })
      })
    })
    ctx.y += 41
  }
  return { letra, kpis, barras, pilhas, colunas }
}
