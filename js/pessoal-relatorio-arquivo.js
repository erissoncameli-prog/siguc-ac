// Quadro de pessoal › Relatórios: o PDF e a planilha do que está filtrado na tela. Prefixo prl, depois de js/pessoal-relatorio.js.
// O PDF sai da Secretaria: só números, sem nome de ninguém. A relação com os nomes vem do banco (pessoal_exportar), que registra quem baixou, e não leva CPF nem salário.

const prlFiltrosTexto = () => { const { f } = PRL; return [f.setor ? `Setor: ${pesNome(pesSetor(f.setor))}, com tudo abaixo dele.` : `${prlTodos()}.`, f.tipo ? `Vínculo: ${prlTipoNome(f.tipo)}.` : 'Todos os vínculos.'].join(' ') }
const PRL_NOTAS = 'Quem trabalha em dois setores conta em um. O custo é o que a Secretaria paga por mês pelos postos das pessoas cadastradas, com salário, encargos, material, tributos e lucro. Salário de efetivo e de comissionado não é registrado. Brigadistas e monitores ficam nos módulos deles.'
function prlBaixar() {
  const n = prlFiltrar(PRL.r, PRL.f, PES.q.setores).length
  if (!n) { toast('Não há ninguém com estes filtros.', 'warning'); return }
  const j = imtJanela('Baixar o relatório', `<p class="imt-nota imt-nota-1">${esc(prlFiltrosTexto())} ${imtQtd(n, 'pessoa', 'pessoas')}.</p><div role="radiogroup" aria-label="Formato">${[['pdf', 'PDF', 'só os números, sem o nome de ninguém, para enviar'], ['xlsx', 'Excel', 'os números e a relação das pessoas, para trabalhar']].map(([k, r, p], i) => `<label class="imt-check etb-op"><input type="radio" name="prl-formato" value="${k}"${i ? '' : ' checked'}><span><b>${r}</b>, ${p}</span></label>`).join('')}</div>
    <p class="imt-nota">A planilha não leva CPF nem salário. Fica registrado quem baixou, para o Super Admin.</p>`, 'Baixar', 460, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const k = j.el.querySelector('input:checked').value
    if (!await imtGravar(j.ok, async () => {
      await arqLibs(k)
      if (k === 'pdf') await _agpdfCarregarLibs()
      const r = await pesRpc('pessoal_exportar', { p_formato: k, p_setor: PRL.f.setor || null, p_tipo: PRL.f.tipo || null })
      if (r.error) return r
      await (k === 'pdf' ? prlPdf() : prlXlsx(r.data.linhas))
      return {}
    }, 'Arquivo baixado.')) return
    j.fechar()
    if (PES.q.admin) prlCarregar()   // a lista de quem baixou mudou
  })
}
// O que vence, sem nome: quem termina no mesmo dia e tem o mesmo vínculo vira uma linha
function prlVenceLinhas(l) {
  const m = new Map()
  for (const x of l) {
    const k = x.contrato ? x.contrato.id : `${x.pessoa.tipo}|${x.dia}`, a = m.get(k)
    if (a) a[1] += x.n; else m.set(k, [x.contrato ? `Contrato ${x.contrato.numero}, ${x.contrato.empresa}` : prlTipoNome(x.pessoa.tipo), x.n, pesDia(x.dia), prlQuando(x.dias)])
  }
  return [...m.values()]
}

async function prlPdf() {
  const { r, f } = PRL, q = PES.q, c = prlContas(r, f, q), dono = await getCabecalhoRelatorio('pessoal'), cab = { ...dono, diretoria: dono.departamento, siglaDiret: dono.siglaDep, departamento: 'Quadro de pessoal' }, pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, `PESSOAL-${r.hoje.replace(/-/g, '')}`)
  const logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }, { letra, kpis, barras } = rePdfPecas(ctx)
  ctx.linhaModulo = 'relatório'   // obrigatório: sem ele o timbre comum escreve o nome de outro módulo
  ctx.y = 36
  letra('bold', 15, AGPDF_COR.texto); pdf.text('Quadro de pessoal', AGPDF_M, ctx.y); ctx.y += 6
  _agpdfParagrafo(ctx, prlFiltrosTexto())
  ctx.y += 4
  kpis([[c.n, c.n === 1 ? 'pessoa' : 'pessoas'], [`${c.emDia} de ${c.n}`, 'com a ficha completa'], ...(c.terceirizados ? [[prlReais0(c.custo.total), `por mês com terceirizados${c.custo.sem ? `, sem ${c.custo.sem} que ${c.custo.sem === 1 ? 'está' : 'estão'} sem custo` : ''}`]] : []), [c.vence.perto.length, prlVenceRotulo(c.vence.perto)]])
  const junta = n => { const p = pdf.internal.getNumberOfPages(); _agpdfGarantirEspaco(ctx, 24 + Math.min(n, 12) * 7.4); if (pdf.internal.getNumberOfPages() > p) ctx.y += 5 }   // título, cabeçalho e linhas na mesma página
  _agpdfTitulo(ctx, 'Por vínculo'); barras([['', c.tipos.filter(t => !f.tipo || t.id === f.tipo).map(t => [t.nome, t.n])]], 1)
  junta(c.partes.length); _agpdfTitulo(ctx, 'Por setor')
  const tipos = c.tipos.filter(t => c.l.some(p => prlTipo(p) === t.id)), siglaCurta = t => t.id === PRL_SEM ? 'Sem vínculo' : t.nome.split(' ')[0]
  _agpdfTabela(ctx, { head: [['Setor', 'Pessoas', ...(tipos.length > 1 ? tipos.map(siglaCurta) : [])]], columnStyles: { 0: { cellWidth: tipos.length > 5 ? 50 : 72 } }, body: c.partes.map(x => [`${x.sigla} · ${x.nome}`, x.gente.length, ...(tipos.length > 1 ? tipos.map(t => x.gente.filter(p => prlTipo(p) === t.id).length || '—') : [])]) })
  if (c.contratos.length) {
    const inteiro = c.contratos.some(x => x.inteiro), dif = c.contratos.filter(x => x.diferenca != null)
    junta(c.contratos.length); _agpdfTitulo(ctx, 'Por contrato de terceirização')
    _agpdfTabela(ctx, { head: [['Contrato', 'Termina em', 'Pessoas', ...(inteiro ? ['Vagas'] : []), 'Custo por mês', ...(inteiro ? ['Valor mensal'] : [])]], columnStyles: { 0: { cellWidth: 62 } },
      body: c.contratos.map(x => [`${x.numero} · ${x.empresa}`, x.fim ? pesDia(x.fim) : 'sem data', x.gente, ...(inteiro ? [x.vagas || '—'] : []), x.gente ? pesReais(x.total) + (x.sem ? ' *' : '') : '—', ...(inteiro ? [x.valor_mensal == null ? '—' : pesReais(x.valor_mensal)] : [])]) })
    if (c.contratos.some(x => x.sem)) _agpdfParagrafo(ctx, '* Falta o custo de algum posto: a soma está incompleta.', { muted: true })
    for (const x of dif) _agpdfParagrafo(ctx, `Contrato ${x.numero}: ${prlConfere(x).replace(/^Os/, 'os')}.`, { muted: true })
  }
  const v = prlVenceLinhas(c.vence.perto)
  junta(v.length); _agpdfTitulo(ctx, 'O que vence')
  if (v.length) _agpdfTabela(ctx, { head: [['O que', 'Pessoas', 'Data', 'Quando']], columnStyles: { 0: { cellWidth: 92 } }, body: v })
  else _agpdfParagrafo(ctx, `Nada vence nos próximos ${PRL_JANELA} dias.`)
  _agpdfParagrafo(ctx, `Baixado por ${appState.usuario.nome_completo} em ${imtDataHora(new Date())}. ${PRL_NOTAS}`, { muted: true })
  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`quadro de pessoal ${r.hoje}`, 'pdf'))
}

async function prlXlsx(linhas) {
  const wb = new ExcelJS.Workbook(), { r, f } = PRL, q = PES.q, c = prlContas(r, f, q), sn = v => v ? 'sim' : 'não', br = d => d ? pesDia(d) : null, conta = (l, t) => l.filter(p => prlTipo(p) === t.id).length
  wb.creator = 'Sigabio'
  arqAba(wb, 'Resumo', [['Item', 44], ['Valor', 90]], [['Filtros', prlFiltrosTexto()], ['Dia', br(r.hoje)], ['Pessoas', c.n], ['Com a ficha completa', c.emDia], ['Terceirizados', c.terceirizados], ['Custo dos terceirizados por mês', c.terceirizados ? c.custo.total : null], ['Terceirizados sem custo informado', c.custo.sem], [`Vencidos ou a vencer em ${PRL_JANELA} dias`, c.vence.perto.length], ['Como se conta', PRL_NOTAS]])
  arqAba(wb, 'Pessoas', [['Nome', 36], ['Função', 26], ['Setor', 12], ['Nome do setor', 40], ['Vínculo', 22], ['Cargo', 28], ['Símbolo', 12], ['Matrícula', 14], ['Empresa', 30], ['Contrato', 14], ['Posto', 28], ['Órgão ou instituição', 28], ['Município', 16], ['Desde', 12], ['Prazo', 12], ['Chefia', 14], ['Portaria da chefia', 24], ['Gratificação', 24], ['Tem conta', 10], ['O que falta', 50]],
    linhas.map(x => [x.nome, x.funcao, x.setor, x.setor_nome, x.vinculo, x.cargo, x.simbolo, x.matricula, x.empresa, x.contrato, x.posto, x.orgao, x.municipio, br(x.desde), br(x.prazo), x.chefia, x.portaria, x.gratificacao, sn(x.conta), x.falta]))
  arqAba(wb, 'Por vínculo', [['Vínculo', 30], ['Pessoas', 11]], c.tipos.filter(t => !f.tipo || t.id === f.tipo).map(t => [t.nome, t.n]))
  const tipos = c.tipos.filter(t => conta(c.l, t)), setores = q.setores.map(s => [s, c.l.filter(p => p.setor === s.id)]).filter(x => x[1].length), sem = c.l.filter(p => !p.setor)
  arqAba(wb, 'Por setor', [['Setor', 12], ['Nome', 50], ['Pessoas', 11], ...tipos.map(t => [t.nome, 14])], [...setores.map(([s, l]) => [s.sigla, s.nome, l.length, ...tipos.map(t => conta(l, t))]), ...(sem.length ? [['Sem setor', null, sem.length, ...tipos.map(t => conta(sem, t))]] : [])])
  if (c.contratos.length) arqAba(wb, 'Contratos', [['Contrato', 14], ['Empresa', 40], ['Termina em', 13], ['Pessoas', 11], ['Custo por mês', 16], ['Sem custo informado', 13], ...(r.tudo ? [['Fonte', 24], ['Vagas', 10], ['Valor mensal', 16], ['Soma dos postos', 16], ['Diferença', 14]] : [])],
    c.contratos.map(x => [x.numero, x.empresa, br(x.fim), x.gente, x.total, x.sem, ...(r.tudo ? [x.fonte, x.vagas, x.valor_mensal, x.custo_previsto, x.diferenca == null ? null : Math.round(x.diferenca * 100) / 100] : [])]))
  if (c.vence.perto.length) arqAba(wb, 'O que vence', [['O que', 50], ['Pessoas', 11], ['Data', 13], ['Quando', 20]], c.vence.perto.map(x => [x.contrato ? `Contrato ${x.contrato.numero}, ${x.contrato.empresa}` : `${prlNome(x.pessoa.id)} (${prlTipoNome(x.pessoa.tipo)})`, x.n, br(x.dia), prlQuando(x.dias)]))
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`quadro de pessoal ${r.hoje}`, 'xlsx'))
}
