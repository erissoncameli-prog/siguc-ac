// Chamados de TI — o relatório do filtro que está no painel, em PDF ou Excel. Prefixo chp, depois de js/chamados-painel-tela.js.
// O arquivo costuma sair da TI: não leva quem pediu nem o texto do chamado, só o número dele. As bibliotecas só carregam no clique.

const chpFiltrosTexto = () => { const { d, f } = CHP, x = Object.entries(CHP_COMPARA).filter(([k]) => f[k]).map(([k, c]) => `${c.rotulo}: ${c.nome(d, f[k] === CHP_SEM ? '' : f[k])}.`); return `Período: ${reuPeriodoNome(f, d.hoje).replace('primeira reunião registrada', 'primeiro chamado')}. ${x.join(' ') || 'Todos os assuntos e setores.'}` }
function chpBaixar() {
  const c = chpContas(CHP.d, CHP.f)
  if (!c.chegaram && !c.resolvidos) { toast('Não há chamado com estes filtros.', 'warning'); return }
  const j = imtJanela('Baixar o relatório', `<p class="imt-nota imt-nota-1">${esc(chpFiltrosTexto())}</p><div role="radiogroup" aria-label="Formato">${[['pdf', 'PDF', 'com os gráficos, para enviar'], ['xlsx', 'Excel', 'com uma linha por chamado']].map(([k, n, p], i) => `<label class="imt-check etb-op"><input type="radio" name="chp-formato" value="${k}"${i ? '' : ' checked'}> <span><b>${n}</b>, ${p}</span></label>`).join('')}</div>
    <p class="imt-nota">Não leva o nome de quem pediu nem o que a pessoa escreveu. O número do chamado permite achar a ficha aqui.</p>`, 'Baixar', 460, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (await imtGravar(j.ok, async () => { await arqLibs(f); await (f === 'pdf' ? chpPdf : chpXlsx)(); return {} }, 'Arquivo baixado.')) j.fechar()
  })
}
// as comparações que dizem alguma coisa: mais de um valor
const chpTabelas = () => Object.entries(CHP_COMPARA).map(([k, c]) => [c.rotulo, chpCompara(CHP.d, CHP.f, k).filter(x => !CHP.f[k] || x.id === (CHP.f[k] === CHP_SEM ? '' : CHP.f[k]))]).filter(([, l]) => l.length > 1)
const _chpDe = p => p[1] ? `${p[0]} de ${p[1]}${p[1] < 5 ? '' : ` (${chpParte(p)})`}` : '—'
const CHP_NOTAS = 'O tempo conta só o expediente da TI, sem o que ficou parado esperando resposta, peça ou assistência. “Para resolver”: metade dos chamados levou menos que isso. Chamado reaberto soma o tempo de todas as vezes, e só conta como no prazo se todas foram. “Chegaram” vale pelo dia do pedido; prazo, tempo e nota, pelo dia em que ficou pronto. Pedido de equipamento novo só entra depois de aprovado pela chefia.'

async function chpPdf() {
  await _agpdfCarregarLibs()
  const { d, f } = CHP, c = chpContas(d, f), meses = chpMeses(d, f), equip = chpEquipamentos(d, f), dono = await getCabecalhoRelatorio('chamados'), cab = { ...dono, diretoria: dono.departamento, siglaDiret: dono.siglaDep, departamento: 'Chamados de TI' }, pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, `CHAMADOS-${d.hoje.replace(/-/g, '')}`)
  const logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }, { letra, kpis, barras, colunas } = rePdfPecas(ctx), nNotas = reuSoma(c.notas, n => n)
  ctx.linhaModulo = 'painel do atendimento'   // obrigatório: sem ele o timbre comum escreve o nome de outro módulo
  ctx.y = 36
  letra('bold', 15, AGPDF_COR.texto); pdf.text('Chamados de TI', AGPDF_M, ctx.y); ctx.y += 6
  _agpdfParagrafo(ctx, chpFiltrosTexto())
  ctx.y += 4
  kpis([[c.chegaram, `chamados chegaram${c.abertos ? `, ${reuQtd(c.abertos, 'ainda aberto', 'ainda abertos')}` : ''}`], [chpParte(c.prazo), `resolvidos no prazo${c.resolvidos >= 5 ? `, ${c.prazo[0]} de ${c.prazo[1]}` : ''}`], [chpTempo(c.tempo, d.dia_min), 'para resolver: metade levou menos'], [chpNota(c.nota), `de nota média, de 1 a 5${nNotas ? `, em ${reuQtd(nNotas, 'resposta', 'respostas')}` : ''}`]])
  if (meses.length > 1) {
    _agpdfTitulo(ctx, meses[0].chave.length === 4 ? 'Por ano' : 'Por mês')
    colunas(meses, [['Chegaram', 'chegaram'], ['Resolvidos', 'resolvidos']], Math.max(1, ...meses.flatMap(m => [m.chegaram, m.resolvidos])))
  }
  // título, cabeçalho e linhas na mesma página; na página nova, longe do fio do timbre
  const junta = n => { const p = pdf.internal.getNumberOfPages(); _agpdfGarantirEspaco(ctx, 24 + Math.min(n, 12) * 7.4); if (pdf.internal.getNumberOfPages() > p) ctx.y += 5 }
  for (const [rotulo, l] of chpTabelas()) {
    junta(l.length)
    _agpdfTitulo(ctx, `Por ${rotulo[0].toLowerCase()}${rotulo.slice(1)}`.replace('Por como pediram', 'Como pediram').replace('Por quem atendeu', 'Quem atendeu'))
    _agpdfTabela(ctx, { head: [[rotulo, 'Chegaram', 'No prazo', 'Para resolver', 'Nota']], columnStyles: { 0: { cellWidth: 62 } }, body: l.map(x => [x.nome, x.chegaram, _chpDe(x.prazo), chpTempo(x.tempo, d.dia_min), chpNota(x.nota)]) })
  }
  if (equip.length) {
    junta(equip.length)
    _agpdfTitulo(ctx, 'Equipamentos que mais deram problema')
    _agpdfTabela(ctx, { head: [['Equipamento', 'Número', 'Setor', 'Chamados', 'Último']], columnStyles: { 0: { cellWidth: 66 } }, body: equip.slice(0, 20).map(e => [chmEquipNome(e), chmMaiuscula(chmEquipNum(e)), e.setor || '—', e.n, reuBr(e.ultimo)]) })
    if (equip.length > 20) _agpdfParagrafo(ctx, `E mais ${equip.length - 20}, no relatório em Excel.`, { muted: true })
  }
  if (nNotas) { junta(4); _agpdfTitulo(ctx, 'Notas de quem pediu'); barras([['', [5, 4, 3, 2, 1].map(n => [`${n} · ${CHM_NOTA[n]}`, c.notas[n - 1]])]], 2) }
  _agpdfParagrafo(ctx, `${c.resposta == null ? '' : `Primeira resposta: metade em até ${chpTempo(Math.max(1, c.resposta), d.dia_min)}; no prazo, ${_chpDe(c.prazoResposta)}. `}Reabertos depois de resolvidos: ${_chpDe(c.reabertos)}. Pelo QR Code: ${c.qr}.`)
  _agpdfParagrafo(ctx, `Baixado por ${appState.usuario.nome_completo} em ${imtDataHora(new Date())}. ${CHP_NOTAS}`, { muted: true })
  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`chamados de ti ${d.hoje}`, 'pdf'))
}

async function chpXlsx() {
  const wb = new ExcelJS.Workbook(), { d, f } = CHP, c = chpContas(d, f), nome = (k, v) => CHP_COMPARA[k].nome(d, v)
  // na planilha valem os chamados que chegaram OU ficaram prontos no período: é deles que saem os números
  const l = chpFiltrar(d, f).filter(r => chpNoPeriodo(r.dia, f, d.hoje) || (r.solucao != null && chpNoPeriodo(r.fim, f, d.hoje)))
  wb.creator = 'Sigabio'
  arqAba(wb, 'Resumo', [['Item', 44], ['Valor', 90]], [['Filtros', chpFiltrosTexto()], ['Chegaram', c.chegaram], ['Ainda abertos', c.abertos], ['Cancelados', c.cancelados], ['Resolvidos', c.resolvidos], ['Resolvidos no prazo', c.prazo[0]], ['Para resolver, em minutos de expediente (mediana)', c.tempo], ['Primeira resposta, em minutos de expediente (mediana)', c.resposta],
    ['Respondidos no prazo', _chpDe(c.prazoResposta)], ['Nota média, de 1 a 5', c.nota == null ? null : Math.round(c.nota * 100) / 100], ['Reabertos', c.reabertos[0]], ['Pelo QR Code', c.qr], ['Um dia de expediente, em minutos', d.dia_min], ['Como se conta', CHP_NOTAS]])
  arqAba(wb, 'Chamados', [['Número', 11], ['Dia', 12], ['Resolvido em', 13], ['Assunto', 18], ['Setor', 12], ['Prioridade', 11], ['Situação', 24], ['Quem atendeu', 28], ['Como pediu', 15], ['Resposta (min)', 13], ['Resposta no prazo', 13], ['Para resolver (min)', 13], ['No prazo', 10], ['Reaberto', 10], ['Nota', 8], ['Equipamentos', 40]],
    l.map(r => { const sn = v => v == null ? null : v ? 'sim' : 'não'; return [r.codigo, reuBr(r.dia), r.fim ? reuBr(r.fim) : null, nome('cat', r.cat), r.setor || null, CHP_PRI[r.pri], chpSituacao(r), r.quem ? nome('quem', r.quem) : null, CHP_ORIGEM[r.origem], r.resposta, sn(r.resposta_ok), r.solucao, sn(r.solucao_ok), sn(r.reaberto), r.nota, r.eq.map(id => d.equipamentos[id]).filter(Boolean).map(e => `${chmEquipNome(e)} (${chmEquipNum(e)})`).join('; ') || null] }))
  const meses = chpMeses(d, f)
  if (meses.length > 1) arqAba(wb, meses[0].chave.length === 4 ? 'Por ano' : 'Por mês', [['Período', 12], ['Chegaram', 11], ['Resolvidos', 11]], meses.map(m => [m.chave.length === 4 ? m.chave : `${m.chave.slice(5)}/${m.chave.slice(0, 4)}`, m.chegaram, m.resolvidos]))
  for (const [rotulo, x] of chpTabelas()) arqAba(wb, rotulo, [[rotulo, 30], ['Chegaram', 11], ['Resolvidos', 11], ['No prazo', 11], ['Para resolver (min)', 13], ['Nota média', 11]], x.map(y => [y.nome, y.chegaram, y.resolvidos, y.prazo[0], y.tempo, y.nota == null ? null : Math.round(y.nota * 100) / 100]))
  const eq = chpEquipamentos(d, f)
  if (eq.length) arqAba(wb, 'Equipamentos', [['Equipamento', 40], ['Número', 24], ['Setor', 12], ['Chamados', 11], ['Abertos', 10], ['Último', 12]], eq.map(e => [chmEquipNome(e), chmMaiuscula(chmEquipNum(e)), e.setor, e.n, e.abertos, reuBr(e.ultimo)]))
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`chamados de ti ${d.hoje}`, 'xlsx'))
}
