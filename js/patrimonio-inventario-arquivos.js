// Patrimônio — relatório do inventário em PDF e planilha. Prefixo pin. As bibliotecas só carregam no clique (js/baixar-arquivo.js); a folha e as assinaturas são as de js/patrimonio-arquivos.js.
// Sem valor: o relatório circula com a comissão. Quem precisa do valor usa a Relação de bens.
const _pinLinhaPdf = x => [x.codigo + (x.tombamento ? `\n${x.tombamento}` : ''), x.nome + (x.serie ? `\nsérie ${x.serie}` : ''), x.com || '']

async function pinPdf(d) {
  const ctx = await _patFolha('Relatório de inventário', d.codigo, true), itens = d.itens, preside = d.comissao.find(c => c.preside), porque = { concluido: '', assinatura: 'AINDA NÃO VALE: falta a assinatura de parte da comissão.', aberto: 'AINDA NÃO VALE: a conferência está em andamento.', cancelado: 'NÃO VALE: inventário cancelado.' }[d.situacao]
  const tab = (titulo, head, body, estilo) => { if (!body.length) return; _agpdfTitulo(ctx, `${titulo} (${body.length})`); _agpdfTabela(ctx, { head: [head], body, rowPageBreak: 'avoid', columnStyles: { 0: { cellWidth: 26 }, ...estilo } }) }
  _patTituloPdf(ctx, `${d.codigo}, ${d.titulo}`)
  if (porque) _agpdfParagrafo(ctx, porque, { bold: true })
  _agpdfParagrafo(ctx, `${d.escopo_texto}. Aberto em ${patDia(d.aberto_em)} por ${d.aberto_por}${d.concluido_em ? ` e concluído em ${patDia(d.concluido_em)}` : ''}.${d.ato ? ` Comissão designada por: ${d.ato}.` : ''}`)
  _agpdfParagrafo(ctx, pinResumo(d), { bold: true })
  for (const p of pinPartes(d)) {
    const l = p.itens, de = x => x.local || 'sem lugar'
    if (p.id === 'nao') tab(p.titulo, ['Número', 'Bem', 'Com quem', 'Lugar no cadastro', 'O que a comissão anotou', 'Ocorrência'], l.map(x => [..._pinLinhaPdf(x), de(x), x.observacao || '', x.ocorrencia || '']))
    else if (p.id === 'acesso' || p.id === 'sabe') tab(p.titulo, ['Número', 'Bem', 'Com quem', 'Lugar no cadastro', 'Por quê'], l.map(x => [..._pinLinhaPdf(x), de(x), x.observacao || '']))
    else tab(p.titulo, ['Número', 'Bem', 'Com quem', 'O que foi encontrado', 'Conferido por'], l.map(x => [..._pinLinhaPdf(x), pinAchado(x) + (x.observacao ? `. ${x.observacao}` : ''), pinQuem(x)]))
  }
  tab('Achados sem ficha', ['Lugar', 'O que é', 'Observação', 'Achado por', 'Situação'], d.achados_sem_ficha.map(a => [a.local, a.descricao, a.observacao || '', a.por, a.codigo ? `Cadastrado: ${a.codigo}` : a.fora ? `Não é patrimônio: ${a.fora}` : 'A resolver']))
  tab('Conferidos sem diferença', ['Número', 'Bem', 'Com quem', 'Lugar', 'Estado', 'Conferido por'], pinIguais(d).map(x => [..._pinLinhaPdf(x), x.achado_nome || '', PAT_CONDICAO[x.achado_condicao] || '', pinQuem(x)]))
  tab('Sem resposta', ['Número', 'Bem', 'Com quem', 'Lugar no cadastro'], itens.filter(x => x.esperado && !x.resultado).map(x => [..._pinLinhaPdf(x), x.local || '']))
  _patAssinaturas(ctx, d.comissao.map(c => [c === preside ? 'Presidente' : 'Membro', c.nome, c.assinou_em ? `Assinou com a senha em ${patQuando(c.assinou_em)}. Código de verificação ${_patVerifica(d.hash)}` : 'Ainda não assinou']))
  if (d.hash) _agpdfParagrafo(ctx, d.integro ? 'O código de verificação confere com o resultado guardado no Sigabio.' : 'ATENÇÃO: o código de verificação não confere com o resultado guardado no Sigabio.', { muted: d.integro, bold: !d.integro })
  _patFim(ctx, `Inventário ${d.codigo}`)
}

const PIN_RES = { achado: 'Encontrado', nao_achado: 'Não encontrado', sem_acesso: 'Não deu para conferir', ausente: 'Já se sabia onde estava' }, PIN_MODO = { qr: 'câmera', digitado: 'número digitado', lista: 'pela lista' }
async function pinXlsx(d) {
  const wb = new ExcelJS.Workbook()
  arqAba(wb, 'Bens', [['Número', 14], ['Tombamento', 16], ['Bem', 40], ['Série', 20], ['Categoria', 24], ['Na lista', 10], ['Resultado', 22], ['Lugar no cadastro', 28], ['Lugar encontrado', 28], ['Estado no cadastro', 18], ['Estado encontrado', 18], ['Quem responde', 28], ['Com outra pessoa', 28], ['Sem etiqueta', 12], ['Observação', 40], ['Conferido por', 28], ['Quando', 18], ['Como', 16], ['Ocorrência', 14]],
    d.itens.map(x => [x.codigo, x.tombamento, x.nome, x.serie, x.categoria, x.esperado ? 'Sim' : 'Não', PIN_RES[x.resultado] || 'Sem resposta', x.local, x.achado_nome, PAT_CONDICAO[x.condicao], PAT_CONDICAO[x.achado_condicao] || '', x.com, x.com_outra, x.sem_etiqueta ? 'Sim' : '', x.observacao, x.por, x.em && x.por ? patQuando(x.em) : '', x.por ? PIN_MODO[x.modo] || '' : '', x.ocorrencia]))
  if (d.achados_sem_ficha.length) arqAba(wb, 'Sem ficha', [['O que é', 40], ['Lugar', 28], ['Observação', 40], ['Achado por', 28], ['Quando', 18], ['Ficha', 14], ['Não é patrimônio', 30]], d.achados_sem_ficha.map(a => [a.descricao, a.local, a.observacao, a.por, patQuando(a.em), a.codigo, a.fora]))
  arqAba(wb, 'Comissão', [['Quem', 34], ['Papel', 14], ['Assinou em', 20]], d.comissao.map(c => [c.nome, c.preside ? 'Preside' : 'Membro', c.assinou_em ? patQuando(c.assinou_em) : '']))
  arqAba(wb, 'Sobre', [['Inventário', 26], ['', 80]], [['Código', d.codigo], ['Nome', d.titulo], ['O que entrou', d.escopo_texto], ['Situação', PIN_SIT[d.situacao].rotulo], ['Aberto em', patQuando(d.aberto_em)], ['Concluído em', d.concluido_em ? patQuando(d.concluido_em) : ''], ['Portaria', d.ato || ''], ['Resumo', pinResumo(d)]])
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`Inventário ${d.codigo}`, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
