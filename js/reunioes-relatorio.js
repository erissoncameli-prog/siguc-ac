// Painel de reuniões — o relatório do filtro que está na tela, em PDF ou Excel. Prefixo re, depois de js/reunioes-tela.js.
// Só sai o que a tela mostra: nenhum nome de participante, e gênero, cor e idade só em totais de 5 respostas ou mais. As bibliotecas só carregam no clique.
// Reunião restrita entra nas contas; o assunto dela não vai para o arquivo, que costuma ir para fora da Secretaria.

function reBaixar() {
  const l = reuFiltrar(RE.d, RE.f)
  if (!reuRealizadas(l).length) { toast('Não há reunião realizada com estes filtros.', 'warning'); return }
  const j = imtJanela('Baixar o relatório', `<p class="imt-nota imt-nota-1">${esc(reFiltrosTexto())}</p><div role="radiogroup" aria-label="Formato">${[['pdf', 'PDF', 'com os gráficos, para enviar'], ['xlsx', 'Excel', 'para fazer outras contas']].map(([k, n, p], i) => `<label class="imt-check"><input type="radio" name="re-formato" value="${k}"${i ? '' : ' checked'}> <span><b>${n}</b>, ${p}</span></label>`).join('<br>')}</div>
    <p class="imt-nota">Não leva o nome de quem participou. A lista de cada reunião se baixa na ficha dela, em Tarefas.</p>`, 'Baixar', 460, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (await imtGravar(j.ok, async () => { await arqLibs(f); await (f === 'pdf' ? rePdf : reXlsx)(await reJuntar(l)); return {} }, 'Arquivo baixado.')) j.fechar()
  })
}
const reSiglas = () => { const { d, f } = RE; return f.setor ? [reuSigla(d, f.setor === REU_SEM ? '' : f.setor)] : [...d.setores.map(s => s.sigla), ...(reSemSetor(d) ? ['Sem setor'] : [])] }
const reFiltrosTexto = () => { const { d, f } = RE; return `Período: ${reuPeriodoNome(f, d.hoje)}. ${reSiglas().length > 1 ? 'Setores' : 'Setor'}: ${reSiglas().join(', ')}. Projeto: ${f.projeto === REU_SEM ? 'só as sem projeto' : f.projeto || 'todos'}.` }
async function reJuntar(l) {
  const { d, f } = RE, x = { d, f, l, realizadas: reuRealizadas(l), contas: reuContas(l), colunas: reuColunas(l, f, d.hoje), origens: reuOrigens(d, l), filtros: reFiltrosTexto(), por: appState.usuario.nome_completo, publico: null }
  x.setores = reuSetores(d, f).filter(s => !f.setor || s.id === (f.setor === REU_SEM ? '' : f.setor)).sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
  if (d.super || d.chefia) {
    const r = await reRpc('reunioes_publico', reuParametros(f, d.hoje))
    if (r.error) throw new Error('o público não carregou: ' + r.error.message)
    x.publico = r.data
  }
  return x
}
const _reTitulo = r => r.restrita ? 'Reunião restrita' : r.titulo
const _rePct = v => v == null ? '—' : v + '%'

// ── PDF: o mesmo timbre e a mesma tabela dos outros relatórios (js/agua-relatorio-pdf.js) ──
async function rePdf(x) {
  await _agpdfCarregarLibs()
  const { d, contas: c } = x, setor = x.setores.length === 1 ? (d.setores.find(s => s.id === x.setores[0].id) || {}).nome : ''
  const projeto = x.f.projeto && x.f.projeto !== REU_SEM ? x.f.projeto : ''
  const cab = { ...await getCabecalhoRelatorio(), diretoria: setor || reSiglas().join(', '), siglaDiret: 'Reuniões', departamento: 'Relatório de reuniões' }
  const pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, `REUNIOES-${d.hoje.replace(/-/g, '')}`), { texto } = AGPDF_COR
  const logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }
  const { letra, kpis, barras, pilhas, colunas } = rePdfPecas(ctx)
  ctx.linhaModulo = projeto ? 'projeto ' + projeto : 'todos os projetos'   // obrigatório: sem ele o timbre comum escreve o nome de outro módulo
  ctx.y = 36
  letra('bold', 15, texto); pdf.text('Reuniões', AGPDF_M, ctx.y); ctx.y += 6
  _agpdfParagrafo(ctx, x.filtros)
  ctx.y += 4
  kpis([[c.realizadas, 'reuniões realizadas'], [c.presencas, `presenças, de cerca de ${c.pessoas} pessoas`], [_rePct(c.comparecimento), 'dos chamados compareceram'], [_rePct(c.concluidas), `das ${c.tarefas} tarefas concluídas`]])
  if (x.colunas.length > 1) {
    _agpdfTitulo(ctx, x.colunas[0].chave.length === 4 ? 'Por ano' : 'Por mês')
    colunas(x.colunas, [['Reuniões', 'reunioes'], ['Presenças', 'presencas']])
  }
  if (x.setores.length > 1) {
    _agpdfTitulo(ctx, 'Por setor que organizou')
    _agpdfTabela(ctx, { head: [['Setor', 'Reuniões', 'Presenças', 'Comparecimento', 'Tarefas concluídas']], body: x.setores.map(s => { const k = reuContas(s.reunioes); return [s.sigla, k.realizadas, k.presencas, _rePct(k.comparecimento), k.tarefas ? `${k.feitas} de ${k.tarefas}` : '—'] }) })
  }
  if (c.presencas) {
    _agpdfTitulo(ctx, 'De onde são os participantes')
    const { sema, fora } = x.origens, l = o => o.linhas.map(y => [y.nome, y.n]), max = Math.max(1, ...[...sema.linhas, ...fora.linhas].map(y => y.n))
    barras([[`Da SEMA (${sema.total})`, l(sema), max], [`De fora (${fora.total})`, l(fora), max]].filter(g => g[1].length), 2)
  }
  const p = x.publico
  if (p) {
    _agpdfTitulo(ctx, 'Quem participou')
    _agpdfParagrafo(ctx, reuPublicoTexto(p))
    if (p.genero) {
      ctx.y += 2
      barras(Object.entries(REU_PUBLICO).map(([k, [r]]) => [r, reuPublicoLinhas(p, k).map(y => [y.nome, y.n])]), 3)
      const s = p.por_setor.filter(y => !x.f.setor || y.setor === (x.f.setor === REU_SEM ? '' : x.f.setor)).map(y => [reuSigla(d, y.setor), ['mulher', 'homem', 'outro', 'nao_disse'].map(k => (y.genero || {})[k] || 0), 'menos de 5 respostas']).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
      if (s.length > 1) {
        const pag = pdf.internal.getNumberOfPages()
        _agpdfGarantirEspaco(ctx, s.length * 7 + 20)
        if (pdf.internal.getNumberOfPages() > pag) ctx.y += 4   // longe do fio do timbre
        letra('bold', 8.5, texto); pdf.text('Gênero em cada setor', AGPDF_M, ctx.y); ctx.y += 6
        pilhas([['mulher', 'Mulheres'], ['homem', 'Homens'], ['outro', 'Outro'], ['cinza', 'Não informado']], s, true)
      }
    }
  }
  if (c.tarefas) {
    _agpdfTitulo(ctx, `O que saiu das reuniões (${reuQtd(c.tarefas, 'tarefa', 'tarefas')})`)
    pilhas([['outro', 'Concluídas'], ['cinza', 'Em andamento'], ['vencida', 'Vencidas']], x.setores.map(s => { const k = reuContas(s.reunioes); return [s.sigla, [k.feitas, k.abertas - k.vencidas, k.vencidas], 'nenhuma tarefa'] }))
  }
  _agpdfTitulo(ctx, 'As reuniões')
  _agpdfTabela(ctx, { head: [['Dia', 'Reunião', 'Setor', 'Projeto', 'Vieram', 'De fora', 'Tarefas']], columnStyles: { 0: { cellWidth: 21 }, 1: { cellWidth: 66 } },
    body: x.realizadas.map(r => [reuBr(r.dia), _reTitulo(r), reuSigla(d, r.setor), r.projeto || '—', r.presencas.length ? `${reuDaLista(r)} de ${r.chamados}` : 'sem lista', r.presencas.length ? reuDeFora(r) : '—', reuTarefas(r)]) })
  _agpdfParagrafo(ctx, `Baixado por ${x.por} em ${imtDataHora(new Date())}. “Vieram”: quantos dos chamados assinaram a lista de presença. Quem foi a mais de uma reunião conta uma presença em cada. O número de pessoas é aproximado: quem é de fora é reconhecido só pelo nome.`, { muted: true })
  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`reunioes ${projeto ? projeto + ' ' : ''}${d.hoje}`, 'pdf'))
}

async function reXlsx(x) {
  const wb = new ExcelJS.Workbook(), { d, contas: c } = x
  wb.creator = 'Sigabio'
  arqAba(wb, 'Resumo', [['Item', 38], ['Valor', 80]], [['Filtros', x.filtros], ['Reuniões realizadas', c.realizadas], ['Marcadas', c.marcadas], ['Canceladas', c.canceladas], ['Presenças', c.presencas], ['Pessoas (aproximado)', c.pessoas], ['Comparecimento dos chamados (%)', c.comparecimento], ['Tarefas que saíram das reuniões', c.tarefas], ['Tarefas concluídas', c.feitas], ['Tarefas vencidas', c.vencidas], ['Baixado por', `${x.por}, ${imtDataHora(new Date())}`]])
  arqAba(wb, 'Reuniões', [['Dia', 12], ['Reunião', 60], ['Setor', 14], ['Projeto', 18], ['Situação', 32], ['Chamados', 10], ['Vieram', 10], ['De fora', 10], ['Tarefas', 10], ['Concluídas', 11], ['Vencidas', 10]],
    x.l.map(r => { const f = r.presencas.length > 0; return [reuBr(r.dia), _reTitulo(r), reuSigla(d, r.setor), r.projeto, reuSituacao(r)[0], r.chamados, f ? reuDaLista(r) : null, f ? reuDeFora(r) : null, r.feitas + r.abertas, r.feitas, r.vencidas] }))
  if (x.colunas.length > 1) arqAba(wb, x.colunas[0].chave.length === 4 ? 'Por ano' : 'Por mês', [['Período', 12], ['Reuniões', 10], ['Presenças', 10]], x.colunas.map(z => [z.chave.length === 4 ? z.chave : `${z.chave.slice(5)}/${z.chave.slice(0, 4)}`, z.reunioes, z.presencas]))
  arqAba(wb, 'Por setor', [['Setor', 14], ['Reuniões', 10], ['Presenças', 10], ['Comparecimento (%)', 19], ['Tarefas', 10], ['Concluídas', 11], ['Vencidas', 10]], x.setores.map(s => { const k = reuContas(s.reunioes); return [s.sigla, k.realizadas, k.presencas, k.comparecimento, k.tarefas, k.feitas, k.vencidas] }))
  arqAba(wb, 'De onde são', [['Lugar', 50], ['Tipo', 12], ['Presenças', 10]], [...x.origens.sema.todos, ...x.origens.fora.todos].map(o => [o.nome, o.sema ? 'SEMA' : 'De fora', o.n]))
  if (x.publico && x.publico.genero) arqAba(wb, 'Público', [['Pergunta', 16], ['Resposta', 20], ['Presenças', 10]], [...Object.entries(REU_PUBLICO).flatMap(([k, [r]]) => reuPublicoLinhas(x.publico, k).map(y => [r, y.nome, y.n])), ['Sobre estes números', reuPublicoTexto(x.publico), null]])
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`reunioes ${x.f.projeto && x.f.projeto !== REU_SEM ? x.f.projeto + ' ' : ''}${d.hoje}`, 'xlsx'))
}
