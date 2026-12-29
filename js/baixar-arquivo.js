// Baixar arquivo montado no navegador: bibliotecas só no clique, nome do arquivo e a aba de planilha. Prefixo arq.
// Tirado do Pulso da Equipe; usado também pela lista de presença das reuniões.
const ARQ_LIBS = {
  xlsx: ['../js/vendor/exceljs-4.4.0.bare.min.js'],
  pptx: ['../js/vendor/pptxgenjs-4.0.1.bundle.js'],
  // o mesmo timbre e a mesma tabela dos outros relatórios
  pdf: ['../js/config-sistema.js', '../js/biomonitor-pdf-fonts.js', '../js/relatorio-cabecalho-pdf.js', '../js/agua-relatorio-pdf.js'],
}
const _arqCarregados = {}
const _arqLib = src => _arqCarregados[src] ||= new Promise((ok, falha) => {
  const s = document.createElement('script')
  s.src = src
  s.onload = ok
  s.onerror = () => { delete _arqCarregados[src]; falha(new Error('O gerador do arquivo não carregou. Confira a internet e tente de novo.')) }
  document.head.append(s)
})
async function arqLibs(formato) { for (const src of ARQ_LIBS[formato]) await _arqLib(src) }

const arqNome = (titulo, ext) => `sigabio-${imtNorm(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}.${ext}`
function arqBaixar(conteudo, nome, tipo) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([conteudo], tipo ? { type: tipo } : {}))
  a.href = url; a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
// colunas: [[título, largura]]
function arqAba(wb, nome, colunas, linhas) {
  const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = colunas.map(([header, width]) => ({ header, width, style: { alignment: { vertical: 'top', wrapText: width > 24 } } }))
  linhas.forEach(l => ws.addRow(l))
  ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D5A3C' } } })
  return ws
}
