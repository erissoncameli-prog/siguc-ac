// Etiquetas com QR para colar no bem: a janela de escolha e a folha em PDF. Prefixo etb. Usada pelo Patrimônio e pelos Chamados de TI.
// Depois de js/qrcode-generator.js, js/baixar-arquivo.js e js/lista-detalhe.js. A etiqueta de frasco, ninho e berçário é outra: js/etiqueta-termica.js.
const ETB_TAMANHOS = {
  placa:   { nome: 'Placa de 6 × 8 cm', dica: 'folha adesiva inteira, 9 por folha, cortar nas marcas', w: 60, h: 80, col: 3, lin: 3, topo: 28.5, lado: 15, vao: 0, corte: true },
  media:   { nome: 'Etiqueta de 99,1 × 67,7 mm', dica: 'folha já cortada, 8 por folha', w: 99.1, h: 67.7, col: 2, lin: 4, topo: 13.1, lado: 4.65, vao: 2.5 },
  pequena: { nome: 'Etiqueta de 63,5 × 38,1 mm', dica: 'folha já cortada, 21 por folha, para bem pequeno', w: 63.5, h: 38.1, col: 3, lin: 7, topo: 15.15, lado: 7.25, vao: 2.5 },
}
// itens(el) → [{ url, codigo, nome, frase, convite }], lido na hora de baixar; convite: a frase é um convite e sai maior; mais = o que a tela põe na janela; modulo = de quem é o timbre
function etbJanela({ nota, mais = '', modulo, itens }) {
  const j = imtJanela('Etiquetas com QR', `<p class="imt-nota imt-nota-1">${nota} Imprima em tamanho real (100%).</p>
    <div role="radiogroup" aria-label="Tamanho">${Object.entries(ETB_TAMANHOS).map(([k, e], i) => `<label class="imt-check etb-op"><input type="radio" name="etb-tamanho" value="${k}"${i ? '' : ' checked'}> <span><b>${esc(e.nome)}</b>, ${esc(e.dica)}</span></label>`).join('')}</div>${mais}
    <div class="imt-curto">${imtRot('etb-pular', 'Começar na posição')}<input class="form-control" type="number" id="etb-pular" min="1" max="21" step="1" value="1"></div><p class="imt-nota">Para aproveitar uma folha já começada.</p>`, 'Baixar', 480, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const m = ETB_TAMANHOS[j.el.querySelector('[name=etb-tamanho]:checked').value], de = Math.min(m.col * m.lin, Math.max(1, parseInt(j.el.querySelector('#etb-pular').value) || 1))
    if (await imtGravar(j.ok, async () => { await arqLibs('pdf'); await etbPdf(itens(j.el), m, de - 1, modulo); return {} }, 'Etiquetas baixadas.')) j.fechar()
  })
}
async function etbPdf(itens, m, pular, modulo) {
  itens = [...itens].sort((a, b) => a.codigo.localeCompare(b.codigo))
  await _agpdfCarregarLibs()
  const pdf = _agpdfNovoDocumento(), cab = await getCabecalhoRelatorio(modulo), porFolha = m.col * m.lin
  const logos = m.h > 40 ? [await _agpdfBuscarDataURL(cab.logoGoverno), await _agpdfBuscarDataURL(cab.logoSecr)].filter(Boolean) : []
  const texto = (t, x, y, tam, peso, larg, max, alinha) => { pdf.setFont('DMSans', peso); pdf.setFontSize(tam); const l = pdf.splitTextToSize(t, larg); const s = l.slice(0, max); if (l.length > max) s[max - 1] = s[max - 1].replace(/.{2}$/, '…'); pdf.text(s, x, y, { align: alinha }); return s.length * tam * .4 }
  // o número nunca é cortado: diminui a letra até caber
  const numero = (t, x, y, tam, larg, alinha) => { pdf.setFont('DMSans', 'bold'); while (tam > 6 && pdf.setFontSize(tam).getTextWidth(t) > larg) tam -= .5; return texto(t, x, y, tam, 'bold', larg + 1, 1, alinha) }
  // QR em quadrados cheios, uma faixa por vez: sai nítido em qualquer tamanho
  const qr = (t, x, y, lado) => {
    const q = qrcode(0, 'M'); q.addData(t); q.make()
    const n = q.getModuleCount(), u = lado / n
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (q.isDark(i, k)) { let f = k; while (f + 1 < n && q.isDark(i, f + 1)) f++; pdf.rect(x + k * u, y + i * u, (f - k + 1) * u + .01, u + .01, 'F'); k = f }
  }
  itens.forEach((b, i) => {
    const pos = (i + pular) % porFolha
    if (i && !pos) pdf.addPage()
    const x = m.lado + (pos % m.col) * (m.w + m.vao), y = m.topo + Math.floor(pos / m.col) * m.h, meio = x + m.w / 2, f = b.frase
    pdf.setFillColor(0, 0, 0); pdf.setTextColor(0, 0, 0)
    if (m.corte) { pdf.setDrawColor(150); pdf.setLineWidth(.1); for (const [cx, dx] of [[x, 1], [x + m.w, -1]]) for (const [cy, dy] of [[y, 1], [y + m.h, -1]]) { pdf.line(cx, cy, cx + dx * 3, cy); pdf.line(cx, cy, cx, cy + dy * 3) } }
    if (m.h > m.w) {   // em pé: logos, QR, número, nome
      logos.forEach((l, k) => { const g = _relpdfEncaixarLogo(pdf, l), e = 8 / Math.max(g.h, g.w * .5); pdf.addImage(l, g.fmt, k ? x + m.w - 5 - g.w * e : x + 5, y + 4, g.w * e, g.h * e) })
      qr(b.url, meio - 17, y + 14, 34)
      numero(b.codigo, meio, y + 54.5, 14, m.w - 6, 'center')
      const h = texto(b.nome, meio, y + 60, 8, 'normal', m.w - 8, 2, 'center')
      if (f) texto(f, meio, y + 63 + h, b.convite ? 9 : 6.5, b.convite ? 'bold' : 'normal', m.w - 8, 2, 'center')
    } else {
      const g = m.h > 50, lado = g ? 40 : 25, x0 = x + (g ? 6 : 3.5), tx = x0 + lado + (g ? 5 : 3), larg = x + m.w - tx - 3
      if (g) logos.forEach((l, k) => { const z = _relpdfEncaixarLogo(pdf, l), e = 8 / Math.max(z.h, z.w * .5); pdf.addImage(l, z.fmt, k ? x + m.w - 6 - z.w * e : tx, y + 6, z.w * e, z.h * e) })
      qr(b.url, x0, y + (m.h - lado) / 2, lado)
      const y0 = y + (g ? 24 : 10), a = numero(b.codigo, tx, y0, g ? 14 : 10, larg), h = texto(b.nome, tx, y0 + a + (g ? 1 : .5), g ? 8.5 : 6.5, 'normal', larg, g ? 3 : 2)
      if (f) texto(f, tx, y0 + a + h + (g ? 5 : 2.5), b.convite ? (g ? 10 : 7) : g ? 7 : 5.5, b.convite ? 'bold' : 'normal', larg, 3)
    }
  })
  arqBaixar(pdf.output('arraybuffer'), arqNome(itens.length === 1 ? `etiqueta ${itens[0].codigo}` : `etiquetas ${itens[0].codigo} e mais ${itens.length - 1}`, 'pdf'))
}
