// Contratos — relatório em PDF e planilha (migration 487). Prefixo crl, depois de js/contratos.js. Baixado no clique por ctrRelatorio (js/contratos-tela.js).
// Os dados vêm de ct_exportar: só os contratos que a pessoa vê por inteiro, e fica registrado quem baixou. As contas são do banco; aqui só se recorta o período e se soma.
if (typeof module !== 'undefined' && typeof ctrDia === 'undefined') Object.assign(globalThis, require('./contratos.js'))

// ── Contas do relatório (sem tela) ──────────────────────────────────
const crlNoPeriodo = (dia, f) => (!f.de || dia >= f.de) && (!f.ate || dia <= f.ate)
const crlSoma = (l, fn) => Math.round(l.reduce((t, x) => t + Number(fn(x) || 0), 0) * 100) / 100
// Pagamentos do período. De um projeto: só os dele; o que não diz de quem é, num contrato pago por mais de um, fica fora e é contado à parte.
function crlPagamentos(contratos, f) {
  const r = { linhas: [], sem_dono: 0, repetidos: 0 }
  for (const c of contratos) for (const g of c.pagamentos) {
    if (g.ja_contado || !crlNoPeriodo(g.data, f)) continue
    const e = (c.empenhado || []).find(k => k.empenho === g.empenho), paga = c.quem_paga.length === 1 ? c.quem_paga[0] : e && e.paga
    if (f.projeto && !paga) r.sem_dono++
    else if (!f.projeto || paga === f.projeto) { r.linhas.push({ c, ...g }); if (g.repetido) r.repetidos++ }
  }
  r.linhas.sort((a, b) => a.data.localeCompare(b.data) || a.c.numero.localeCompare(b.c.numero))
  r.total = crlSoma(r.linhas, x => x.valor)
  return r
}
// Mês é contado se qualquer parte dele cai no período
const crlMesNoPeriodo = (m, f) => (!f.de || m.slice(0, 7) >= f.de.slice(0, 7)) && (!f.ate || m.slice(0, 7) <= f.ate.slice(0, 7))
// O que chegou no período: entregas, meses conferidos e abastecimentos, na mesma lista
function crlRecebidos(contratos, f) {
  const l = [], preco = (c, i) => i.por_valor ? 1 : (c.lista.find(x => x.descricao === i.item) || {}).preco   // pelo preço do contrato; sem preço em algum item, não se diz o valor
  for (const c of contratos) {
    for (const n of c.entregas) if (n.anulada == null && crlNoPeriodo(n.data, f)) l.push({ c, data: n.data, quando: ctrDia(n.data), oque: n.itens.map(i => `${i.item}: ${ctrQtd(i, i.quantidade)}`).join('; '), nota: n.nota, valor: n.itens.every(i => preco(c, i) != null) ? crlSoma(n.itens, i => i.quantidade * preco(c, i)) : null })
    for (const m of c.meses) if (crlMesNoPeriodo(m.mes, f)) l.push({ c, data: m.mes, quando: ctrMaiuscula(ctrMes(m.mes)), oque: CTR_MES[m.situacao][0] + (m.observacao ? `: ${m.observacao}` : ''), nota: m.nota, valor: m.valor })
    for (const m of (c.frota || { meses: [] }).meses) if (crlMesNoPeriodo(m.mes, f)) l.push({ c, data: m.mes, quando: ctrMaiuscula(ctrMes(m.mes)), oque: `${ctrN(Number(m.vezes), 'abastecimento', 'abastecimentos')}, ${ctrNum(m.litros, 1)} litros`, valor: m.valor })
  }
  return l.sort((a, b) => a.data.localeCompare(b.data) || a.c.numero.localeCompare(b.c.numero))
}
// Recebido que não cobre o contrato inteiro: mês por conferir, já usado ou preço por informar
const crlRecMenos = c => c.dinheiro.recebido != null && !c.dinheiro.inteiro
const crlPago = (c, f) => f.projeto ? (c.pago_projeto || { pago: 0 }) : { pago: c.dinheiro.pago, parcial: false }
function crlContas(r, f) {
  const l = r.contratos, vivos = l.filter(c => !ctrEncerrado(c, r.hoje))
  return { n: l.length, vivos: vivos.length, valor: crlSoma(l, c => c.valor), sem_valor: l.filter(c => c.valor == null).length, recebido: crlSoma(l, c => c.dinheiro.recebido), recebido_parcial: l.some(crlRecMenos), pago: crlSoma(l, c => crlPago(c, f).pago), parcial: l.some(c => crlPago(c, f).parcial), divididos: f.projeto ? l.filter(c => c.quem_paga.length > 1).length : 0,
    vencem: vivos.filter(c => c.fim && ctrDias(c.fim, r.hoje) <= CTR_JANELA).length, bens: l.reduce((t, c) => t + Number(c.bens ? c.bens.n : 0), 0), antes: crlSoma(l, c => c.pago_antes) }
}
const crlPeriodo = f => f.de && f.ate ? `de ${ctrDia(f.de)} a ${ctrDia(f.ate)}` : f.de ? `desde ${ctrDia(f.de)}` : f.ate ? `até ${ctrDia(f.ate)}` : 'desde o começo de cada contrato'
const CRL_SIT = { todos: 'valendo e encerrados', valendo: 'só os que estão valendo', encerrados: 'só os encerrados' }
const crlFiltros = (r, f) => `${r.projeto ? `Contratos pagos por ${r.projeto.nome}` : 'Todos os contratos'}, ${CRL_SIT[f.situacao || 'todos']}. Entregas e pagamentos ${crlPeriodo(f)}.`
// O que quem lê precisa saber para não somar errado
function crlNotas(r, f, c, pag) {
  return [c.divididos && `${ctrN(c.divididos, 'contrato também é pago', 'contratos também são pagos')} por outro recurso: o valor e o recebido são do contrato inteiro, e o pago é só a parte deste.`, c.parcial && `(*) ${pag.sem_dono ? ctrN(pag.sem_dono, 'pagamento não diz', 'pagamentos não dizem') : 'Há pagamento que não diz'} qual dos recursos pagou: a soma do pago está incompleta${pag.sem_dono ? `, e ${pag.sem_dono === 1 ? 'ele não entra' : 'eles não entram'} na lista` : ''}. Falta dizer quem paga em cada empenho.`, c.recebido_parcial && '(**) O recebido está incompleto: falta conferir mês, dizer o já usado ou o preço de algum item.',
    c.sem_valor && `${ctrN(c.sem_valor, 'contrato está', 'contratos estão')} sem valor informado e fora da soma.`, c.antes > 0 && `O pago inclui ${ctrReais(c.antes)} de antes de o contrato entrar no Sigabio, que não aparecem na lista de pagamentos.`,
    pag.repetidos && `${ctrN(pag.repetidos, 'pagamento registrado à mão parece', 'pagamentos registrados à mão parecem')} repetir um do SICAF e ${pag.repetidos === 1 ? 'está somado' : 'estão somados'}: confira na ficha.`, 'O valor já traz os termos aditivos. Os pagamentos vêm do SICAF, pelo empenho, ou foram registrados à mão.'].filter(Boolean)
}

// ── Janela ──────────────────────────────────────────────────────────
const CRL_ID = f => `crl-${f}`
function crlAbrir() {
  const d = CTR.d, filtro = CTR.tela.filtro.paga || '', ops = [['sema', 'Recurso da Secretaria'], ...d.projetos.filter(p => p.ativo || p.id === filtro).map(p => [p.id, p.nome])]
  const j = imtJanela('Baixar o relatório', `<div class="cad-grade">
      <div class="cad-largo">${imtRot('crl-projeto', 'Quem paga')}<select class="form-control" id="crl-projeto"><option value="">Todos os contratos</option>${ops.map(([v, n]) => `<option value="${esc(v)}"${v === filtro ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><p class="imt-nota">Para a prestação de contas, escolha o projeto.</p></div>
      <div class="cad-largo">${imtRot('crl-situacao', 'Quais')}<select class="form-control" id="crl-situacao">${Object.entries(CRL_SIT).map(([v, n]) => `<option value="${v}">${esc(ctrMaiuscula(n))}</option>`).join('')}</select></div>
      <div>${imtRot('crl-de', 'Entregas e pagamentos de', 1)}<input class="form-control" type="date" id="crl-de" max="${ctrHoje()}"></div><div>${imtRot('crl-ate', 'Até', 1)}<input class="form-control" type="date" id="crl-ate"></div></div>
    <div role="radiogroup" aria-label="Formato" class="imt-mt">${[['pdf', 'PDF', 'para enviar ou imprimir'], ['xlsx', 'Excel', 'com uma aba para cada assunto, para fazer contas']].map(([k, n, p], i) => `<label class="imt-check etb-op"><input type="radio" name="crl-formato" value="${k}"${i ? '' : ' checked'}><span><b>${n}</b>, ${p}</span></label>`).join('')}</div>
    <p class="imt-nota">Só entram os contratos que você vê por inteiro. O arquivo leva valores e o nome de gestor e fiscal. Fica registrado quem baixou, para o Super Admin.</p>
    ${(d.baixados || []).length ? `<details class="ctr-mais"><summary>Quem baixou</summary>${cadLinhas(d.baixados.map(x => [esc(x.quem || 'Conta removida'), esc([imtDataHora(x.em), { pdf: 'PDF', xlsx: 'Excel' }[x.formato], x.contrato ? `contrato ${x.contrato}` : ctrN(x.contratos, 'contrato', 'contratos'), x.projeto && ctrPaga(x.projeto, d.projetos)].filter(Boolean).join(' · '))]), '')}</details>` : ''}`, 'Baixar', 560, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const q = x => j.el.querySelector('#' + CRL_ID(x)).value, f = { projeto: q('projeto'), situacao: q('situacao'), de: q('de'), ate: q('ate') }, k = j.el.querySelector('input:checked').value
    if (f.de && f.ate && f.ate < f.de) { toast('A data final vem antes da inicial.', 'warning'); j.el.querySelector('#crl-ate').focus(); return }
    if (!await imtGravar(j.ok, async () => {
      await crlLibs(k)
      const r = await ctrRpc('ct_exportar', { p_formato: k, p: { projeto: f.projeto, situacao: f.situacao } })
      if (r.error) return r
      await (k === 'pdf' ? crlPdf : crlXlsx)(r.data, f)
      return {}
    }, 'Arquivo baixado.')) return
    j.fechar()
  })
}
async function crlLibs(k) { await arqLibs(k); if (k === 'pdf') { await _arqLib('../js/painel-pdf.js'); await _agpdfCarregarLibs() } }

// ── PDF ─────────────────────────────────────────────────────────────
async function crlDocumento(titulo, modulo, r) {
  const dono = await getCabecalhoRelatorio('contratos'), cab = { ...dono, diretoria: dono.departamento, siglaDiret: dono.siglaDep, departamento: 'Contratos' }, pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, `CONTRATOS-${r.hoje.replace(/-/g, '')}`)
  const logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }, pecas = rePdfPecas(ctx)
  ctx.linhaModulo = modulo   // obrigatório: sem ele o timbre comum escreve o nome de outro módulo
  ctx.y = 36
  pecas.letra('bold', 15, AGPDF_COR.texto)
  const linhas = pdf.splitTextToSize(titulo, ctx.W - AGPDF_M * 2)
  pdf.text(linhas, AGPDF_M, ctx.y); ctx.y += linhas.length * 6
  return { pdf, ctx, ...pecas, fechar: nome => {
    _agpdfParagrafo(ctx, `Baixado por ${r.por} em ${imtDataHora(new Date())}.`, { muted: true })
    _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
    arqBaixar(pdf.output('arraybuffer'), arqNome(`${nome} ${r.hoje}`, 'pdf'))
  } }
}
// Título com a tabela na mesma página. dir: colunas alinhadas à direita
function crlTabela(D, titulo, head, body, larguras, dir = []) {
  const { ctx, pdf } = D, p = pdf.internal.getNumberOfPages()
  _agpdfGarantirEspaco(ctx, 24 + Math.min(body.length, 5) * 8); if (pdf.internal.getNumberOfPages() > p) ctx.y += 5
  _agpdfTitulo(ctx, titulo)
  _agpdfTabela(ctx, { head: [head], body, rowPageBreak: 'avoid', columnStyles: Object.fromEntries(head.map((_, i) => [i, { ...(larguras[i] ? { cellWidth: larguras[i] } : {}), ...(dir.includes(i) ? { halign: 'right' } : {}) }])),
    didParseCell: c => { if (c.section === 'head' && dir.includes(c.column.index)) c.cell.styles.halign = 'right'; if (c.section === 'body' && c.row.raw.total) c.cell.styles.fontStyle = 'bold' } })
}
const crlTotal = l => Object.assign(l, { total: true })
const _crlNum = v => v == null ? '—' : ctrReais(v).replace('R$ ', '')
const crlVigencia = c => c.encerrado_em ? `Encerrado em ${ctrDia(c.encerrado_em)}` : c.inicio && c.fim ? `${ctrDia(c.inicio)} a ${ctrDia(c.fim)}` : c.fim ? `até ${ctrDia(c.fim)}` : 'não informada'

async function crlPdf(r, f) {
  const c = crlContas(r, f), pag = crlPagamentos(r.contratos, f), rec = crlRecebidos(r.contratos, f), proj = r.projeto, recorte = !!(f.de || f.ate)
  const D = await crlDocumento(proj ? `Contratos: ${proj.nome}` : 'Contratos da Secretaria', proj ? 'prestação de contas' : 'relatório', r), { ctx } = D
  if (proj && (proj.financiador || proj.contrato)) _agpdfParagrafo(ctx, [proj.financiador && `Financiador: ${proj.financiador}`, proj.contrato && `instrumento ${proj.contrato}`].filter(Boolean).join(', ') + '.')
  _agpdfParagrafo(ctx, crlFiltros(r, f)); ctx.y += 4
  const grande = v => v >= 1e6 ? `R$ ${ctrNum(v / 1e6, 2)} mi` : ctrReais(Math.round(v)).replace(/,00$/, '')   // o número inteiro está no total da tabela
  D.kpis([[c.n, c.n === 1 ? 'contrato' : 'contratos'], [grande(c.valor), 'valor dos contratos'], [grande(c.pago) + (c.parcial ? ' *' : ''), proj ? 'pago por este recurso até hoje' : 'pago até hoje'], ...(c.vivos ? [[c.vencem, `${c.vencem === 1 ? 'vencido ou vence' : 'vencidos ou vencem'} em até ${CTR_JANELA} dias`]] : [])])
  crlTabela(D, 'Os contratos', ['Contrato', 'Vigência', 'Valor (R$)', 'Recebido (R$)', proj ? 'Pago por este (R$)' : 'Pago (R$)', 'Gestor e fiscal'], [...r.contratos.map(x => { const p = crlPago(x, f); return [`${x.numero} · ${x.empresa}${x.objeto ? `\n${x.objeto}` : ''}`, crlVigencia(x), _crlNum(x.valor), _crlNum(x.dinheiro.recebido) + (crlRecMenos(x) ? ' **' : ''), _crlNum(p.pago) + (p.parcial ? ' *' : ''), [...x.gestores, ...x.fiscais].join('\n') || 'Ninguém indicado'] }),
    ...(r.contratos.length > 1 ? [crlTotal(['Total', '', _crlNum(c.valor), _crlNum(c.recebido) + (c.recebido_parcial ? ' **' : ''), _crlNum(c.pago) + (c.parcial ? ' *' : ''), ''])] : [])], [58, 24, 24, 24, 25], [2, 3, 4])
  for (const n of crlNotas(r, f, c, pag)) _agpdfParagrafo(ctx, n)
  ctx.y += 2
  if (pag.linhas.length) crlTabela(D, recorte ? 'Pagamentos do período' : 'Pagamentos', ['Data', 'Contrato', 'Nota ou ordem', 'Empenho', 'Valor (R$)'], [...pag.linhas.map(g => [ctrDia(g.data), `${g.c.numero} · ${g.c.empresa}`, g.nota || '—', g.empenho || '—', _crlNum(g.valor)]), crlTotal(['Total', '', '', '', _crlNum(pag.total)])], [20, 66, 32, 34], [4])
  else { _agpdfTitulo(ctx, 'Pagamentos'); _agpdfParagrafo(ctx, recorte ? 'Nenhum pagamento no período.' : 'Nenhum pagamento registrado ainda.') }
  if (rec.length) crlTabela(D, recorte ? 'O que foi recebido no período' : 'O que foi recebido', ['Quando', 'Contrato', 'O que', 'Nota', 'Valor (R$)'], rec.map(x => [x.quando, `${x.c.numero} · ${x.c.empresa}`, x.oque, x.nota || '—', _crlNum(x.valor)]), [28, 50, 64, 18], [4])
  const termos = r.contratos.flatMap(x => x.termos.filter(t => t.anulado == null && crlNoPeriodo(t.data, f)).map(t => [ctrDia(t.data), `${x.numero} · ${x.empresa}`, t.numero, ctrTermo(t)]))
  if (termos.length) crlTabela(D, 'Termos aditivos', ['Assinado em', 'Contrato', 'Termo', 'O que mudou'], termos, [22, 50, 34])
  if (c.bens) _agpdfParagrafo(ctx, `${ctrN(c.bens, 'bem do Patrimônio veio', 'bens do Patrimônio vieram')} destes contratos. A relação deles se baixa em Controle de bens.`)
  D.fechar(proj ? `contratos ${proj.nome}` : 'contratos')
}

// A ficha de um contrato só, para juntar ao processo
async function crlFicha(d) {
  await crlLibs('pdf')
  const { data: r, error } = await ctrRpc('ct_exportar', { p_formato: 'pdf', p: { contrato: d.id } })
  if (error) throw new Error(error.message)
  const c = r.contratos[0], D = await crlDocumento(ctrNome(c), 'ficha do contrato', r), { ctx } = D, sim = v => v != null && v !== ''
  _agpdfParagrafo(ctx, `Contrato ${c.numero}, ${c.empresa}. Situação em ${ctrDia(r.hoje)}.`); ctx.y += 2
  const dados = [['CNPJ', ctrCnpj(c.cnpj)], ['Vigência', crlVigencia(c)], ['Como funciona', CTR_TIPO[c.tipo].rotulo], ['Valor total', c.valor == null ? '' : ctrReais(c.valor)], ['Valor por mês', c.valor_mensal == null ? '' : ctrReais(c.valor_mensal)], ['Quem paga', c.quem_paga.map(k => ctrPaga(k, ctrProjetos())).join(', ')], ['Fonte', c.fonte], ['Processo SEI', c.sei], ['Origem', c.origem], ['Lei que vale', c.lei && CTR_LEI[c.lei]], ['Setor', c.setor], ['Prazo de entrega', ctrDia(c.entrega_ate)], ['Observação', c.observacao], ['Como terminou', c.avaliacao && [CTR_AVALIA[c.avaliacao], c.avaliacao_texto].filter(Boolean).join('. ')]].filter(x => sim(x[1]))
  crlTabela(D, 'O contrato', ['Dado', 'Informação'], dados, [42])
  const gente = c.pessoas.map(x => [CTR_PAPEL[x.papel], x.nome, x.portaria || '—', x.ate ? `${ctrDia(x.desde)} a ${ctrDia(x.ate)}` : `desde ${ctrDia(x.desde)}`])
  if (gente.length) crlTabela(D, 'Gestor e fiscal', ['Papel', 'Nome', 'Portaria', 'Quando'], gente, [40, 62, 40])
  if (c.lista.length) { crlTabela(D, 'Itens e saldo', ['Item', 'Contratado', 'Usado', 'Saldo', 'Preço (R$)'], c.lista.map(i => [i.descricao, ctrQtd(i, i.quantidade), ctrQtd(i, i.usado), ctrQtd(i, i.saldo), i.por_valor ? '—' : _crlNum(i.preco)]), [62], [1, 2, 3, 4])
    if (c.sem_usado) _agpdfParagrafo(ctx, 'Falta informar quanto já tinha sido usado antes de o contrato entrar no Sigabio: o saldo é o máximo possível.', { muted: true }) }
  const termos = c.termos.filter(t => t.anulado == null)
  if (termos.length) crlTabela(D, 'Termos aditivos', ['Assinado em', 'Termo', 'O que mudou'], termos.map(t => [ctrDia(t.data), t.numero, ctrTermo(t)]), [24, 46])
  const rec = crlRecebidos([c], {}), pag = crlPagamentos([c], {})
  if (rec.length) crlTabela(D, c.combustivel ? 'Abastecimentos validados' : c.tipo === 'mensal' ? 'Mês a mês' : 'Entregas', ['Quando', 'O que', 'Nota', 'Valor (R$)'], rec.map(x => [x.quando, x.oque, x.nota || '—', _crlNum(x.valor)]), [34, 92, 24], [3])
  const abertos = c.ocorrencias.filter(o => o.anulada == null)
  if (abertos.length) crlTabela(D, 'Problemas', ['Quando', 'O que aconteceu', 'Como ficou'], abertos.map(o => [ctrDia(o.data), `${CTR_PROBLEMA[o.tipo]}. ${o.descricao}`, o.resolvida_em ? `Resolvido em ${ctrDia(o.resolvida_em)}. ${o.resolucao}` : `Em aberto${o.prazo ? `, prazo ${ctrDia(o.prazo)}` : ''}${o.providencia ? `. ${o.providencia}` : ''}`]), [22, 78])
  _agpdfGarantirEspaco(ctx, 24); _agpdfTitulo(ctx, 'Recebido e pago')
  _agpdfParagrafo(ctx, [c.dinheiro.recebido != null && `Recebido: ${ctrReais(c.dinheiro.recebido)}`, `Pago: ${ctrReais(c.dinheiro.pago)}${c.pago_antes > 0 ? `, sendo ${ctrReais(c.pago_antes)} até ${ctrDia(c.pago_ate)}` : ''}`].filter(Boolean).join('. ') + '. ' + ctrDinheiro(c)[0])
  if (pag.linhas.length) crlTabela(D, 'Pagamentos', ['Data', 'Nota ou ordem', 'Empenho', 'Valor (R$)'], [...pag.linhas.map(g => [ctrDia(g.data), g.nota || '—', g.empenho || '—', _crlNum(g.valor)]), crlTotal(['Total', '', '', _crlNum(pag.total)])], [26, 48, 52], [3])
  if (Number(c.bens && c.bens.n)) _agpdfParagrafo(ctx, `${ctrN(Number(c.bens.n), 'bem do Patrimônio veio', 'bens do Patrimônio vieram')} deste contrato, no valor de ${ctrReais(c.bens.valor)}.`)
  D.fechar(`contrato ${c.numero}`)
  toast('Ficha baixada.', 'success')
}

// ── Planilha ────────────────────────────────────────────────────────
async function crlXlsx(r, f) {
  const wb = new ExcelJS.Workbook(), c = crlContas(r, f), pag = crlPagamentos(r.contratos, f), rec = crlRecebidos(r.contratos, f), proj = r.projeto, br = d => d ? ctrDia(d) : null, l = r.contratos, paga = x => x.quem_paga.map(k => ctrPaga(k, ctrProjetos())).join(', '), NC = [['Contrato', 14], ['Empresa', 34]], nc = x => [x.numero, x.empresa]
  wb.creator = 'Sigabio'
  arqAba(wb, 'Resumo', [['Item', 44], ['Valor', 90]], [['Filtros', crlFiltros(r, f)], ['Dia', br(r.hoje)], ['Contratos', c.n], ['Valor dos contratos', c.valor], ['Recebido até hoje', c.recebido], [proj ? 'Pago por este recurso até hoje' : 'Pago até hoje', c.pago], ['Pagamentos do período', pag.total], [`Vencidos ou a vencer em ${CTR_JANELA} dias`, c.vencem], ['Bens do Patrimônio', c.bens], ...crlNotas(r, f, c, pag).map((n, i) => [i ? null : 'Como se lê', n]), ['Baixado por', r.por]])
  arqAba(wb, 'Contratos', [...NC, ['CNPJ', 20], ['Objeto', 44], ['Como funciona', 18], ['Início', 12], ['Fim', 12], ['Encerrado em', 13], ['Valor', 16], ['Valor por mês', 14], ['Recebido', 16], ['Pago', 16], ...(proj ? [['Pago por este recurso', 16], ['Falta dizer quem pagou', 14]] : []), ['Quem paga', 30], ['Fonte', 22], ['Setor', 12], ['Gestor', 30], ['Fiscal', 30], ['Processo SEI', 24], ['Empenhos', 24], ['Bens no Patrimônio', 12], ['O que falta no cadastro', 34]],
    l.map(x => [...nc(x), ctrCnpj(x.cnpj), x.objeto, CTR_TIPO[x.tipo].rotulo, br(x.inicio), br(x.fim), br(x.encerrado_em), x.valor, x.valor_mensal, x.dinheiro.recebido, x.dinheiro.pago, ...(proj ? [crlPago(x, f).pago, crlPago(x, f).parcial ? 'sim' : 'não'] : []), paga(x), x.fonte, x.setor, x.gestores.join(', '), x.fiscais.join(', '), x.sei, (x.empenhos || []).join(', '), Number(x.bens ? x.bens.n : 0), (x.faltas || []).map(k => CTR_FALTA[k]).join(', ')]))
  arqAba(wb, 'Itens', [...NC, ['Item', 40], ['Unidade', 14], ['Contratado', 14], ['Preço', 12], ['Usado antes', 14], ['Usado', 14], ['Saldo', 14], ['Acaba por volta de', 14]], l.flatMap(x => x.lista.map(i => [...nc(x), i.descricao, i.unidade, i.quantidade, i.por_valor ? null : i.preco, i.usado_antes, i.usado, i.saldo, br(i.acaba_em)])))
  arqAba(wb, 'Recebidos', [['Quando', 18], ...NC, ['O que', 60], ['Nota', 16], ['Valor', 14]], rec.map(x => [x.quando, ...nc(x.c), x.oque, x.nota, x.valor ?? null]))
  arqAba(wb, 'Pagamentos', [['Data', 12], ...NC, ['Nota ou ordem', 20], ['Empenho', 20], ['Valor', 16], ['De onde veio', 24]], pag.linhas.map(g => [br(g.data), ...nc(g.c), g.nota, g.empenho, g.valor, { sicaf: 'SICAF', fa: 'SICAF, pelo Fundo Amazônia', mao: 'Registrado à mão' }[g.origem]]))
  arqAba(wb, 'Termos', [['Assinado em', 13], ...NC, ['Termo', 24], ['O que mudou', 60], ['Novo fim', 12], ['Acréscimo', 14], ['Redução', 14], ['Reajuste', 14], ['Período novo', 14]], l.flatMap(x => x.termos.filter(t => t.anulado == null).map(t => [br(t.data), ...nc(x), t.numero, ctrTermo(t), br(t.fim), t.acrescimo, t.supressao, t.reajuste, t.valor_prazo])))
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`contratos ${proj ? proj.nome + ' ' : ''}${r.hoje}`, 'xlsx'))
}

if (typeof module !== 'undefined') module.exports = { crlNoPeriodo, crlPagamentos, crlRecebidos, crlContas, crlNotas, crlFiltros, crlPeriodo }
