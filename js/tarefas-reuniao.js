// Painel de Tarefas — a reunião por dentro: quem vai, pauta, lista de presença por QR Code, e a agenda do mês. Prefixo tr. Migrations 450 e 451.
// Quando abre, quem assina e quem cuida da lista vêm prontos do banco (d.presenca).

const TR_RESPOSTA = { vou: ['Vai', 'feito'], nao_vou: ['Não vai', 'neutro'] }
const TR_PERFIL = {
  sexo: ['Sexo', { mulher: 'Mulher', homem: 'Homem', outro: 'Outro', nao_disse: 'Prefiro não dizer' }],
  raca: ['Cor ou raça', { branca: 'Branca', preta: 'Preta', parda: 'Parda', amarela: 'Amarela', indigena: 'Indígena', nao_disse: 'Prefiro não dizer' }],
  idade: ['Idade', { ate_17: 'Até 17 anos', '18_29': '18 a 29', '30_44': '30 a 44', '45_59': '45 a 59', '60_mais': '60 ou mais', nao_disse: 'Prefiro não dizer' }],
}
const TR_IMAGEM = { sim: 'autorizou imagem', nao: 'não autorizou imagem', retirada: 'retirou a autorização de imagem' }
const trLink = p => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}presenca.html?l=${p.token}`
// Reunião é sempre na hora do Acre, mesmo que o computador esteja em outra
const trDataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Rio_Branco' })
const trHoraDe = iso => tarHora(new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Rio_Branco' }))

// ── Ficha ───────────────────────────────────────────────────────────
function trDados(d) {
  const x = d.dados, link = x.link ? `<a class="imt-link" href="${esc(x.link)}" target="_blank" rel="noopener">Abrir a chamada</a>` : ''
  return [['Quando', `${tarMaiuscula(tarSemana(x.dia))}, ${tarDia(x.dia, imtDia())}, ${tarHoras(x)}`], ['Local', esc(x.local || '')], ['Chamada', link], ['De fora', x.de_fora ? `<span class="tf-fala">${esc(x.de_fora)}</span>` : '']]
}
// O que foi decidido vem no alto, e não de novo na conversa
const trDecisao = d => tarReuniao(d) && d.situacao === 'concluida' ? d.conversa.filter(c => c.tipo === 'conclusao').pop() : undefined
function trCorpo(d) {
  const r = d.reuniao, fim = trDecisao(d), falta = r.participantes - r.vao - r.nao_vao, conta = [`${r.vao} ${r.vao === 1 ? 'vai' : 'vão'}`, r.nao_vao && `${r.nao_vao} não`, falta && !tarEncerrada(d) && `${falta} sem resposta`].filter(Boolean).join(', ')
  const pessoas = d.observadores.map(p => { const [t, n] = TR_RESPOSTA[p.resposta] || ['Sem resposta', 'neutro']; return `<li><span>${esc(tarMaiuscula(tarNome(p, TF.eu)))}</span><span class="imt-meta imt-${n}">${t}</span></li>` }).join('')
  return `${fim ? imtSec('O que foi decidido', `<p class="tf-fala">${esc(fim.texto)}</p>`) : ''}${d.dados.pauta ? imtSec('Pauta', `<p class="tf-fala">${esc(d.dados.pauta)}</p>`) : ''}
    ${r.participantes ? imtSec(`Quem foi chamado (${conta})`, `<ul class="tr-pessoas">${pessoas}</ul>`) : ''}${d.situacao === 'cancelada' && !d.presenca.lista.length ? '' : trPresenca(d)}`
}

function trPresenca(d) {
  const p = d.presenca, n = p.lista.length, chamados = p.lista.filter(a => a.convidado).length, b = (acao, icone, rotulo) => `<button type="button" class="btn btn-sm btn-secondary" data-tr="${acao}">${bico(icone)} ${rotulo}</button>`
  const estado = p.estado === 'aberta' ? `Aberta até as ${trHoraDe(p.fecha)}.` : p.estado === 'antes' ? `Abre em ${tarDia(d.dados.dia, imtDia())}, às ${trHoraDe(p.abre)}, 15 minutos antes da reunião.` : 'Encerrada.'
  const resumo = n ? ` ${tarQtd(n, 'pessoa assinou', 'pessoas assinaram')}${chamados < n ? `, ${n - chamados} de fora da lista de chamados` : ''}.` : p.estado === 'antes' ? '' : ' Ninguém assinou ainda.'
  const linha = a => {
    const meta = [a.contato, a.origem === 'manual' && 'incluída por quem organiza', a.imagem && TR_IMAGEM[a.imagem]].filter(Boolean).join(' · ')
    return `<li><span><b>${esc(a.nome)}</b> <span class="imt-meta">${esc(a.de_onde)}${meta ? `<br>${esc(meta)}` : ''}</span></span>${p.gere ? `<button type="button" class="btn btn-sm btn-ghost" data-tr="corrigir" data-id="${esc(a.id)}" aria-label="Corrigir a assinatura de ${esc(a.nome)}">${bico('edit')}</button>` : ''}</li>`
  }
  const perguntas = [p.perfil && 'sexo, cor ou raça e idade', p.imagem && 'uso de imagem'].filter(Boolean).join(' e ')
  const botoes = !p.gere ? '' : [p.estado === 'aberta' && (tarPasso(d, TF.eu) || {}).acao !== 'qr' && b('qr', 'qr', 'Mostrar o QR Code'), p.estado !== 'antes' && d.situacao !== 'cancelada' && b('incluir', 'plus', 'Incluir quem está sem celular'), !n && p.estado !== 'encerrada' && b('perguntas', 'list', 'Escolher as perguntas'),
    n && b('baixar', 'download', 'Baixar a lista'), p.estado === 'aberta' && b('encerrar', 'x', 'Encerrar a lista'), p.estado === 'encerrada' && d.situacao !== 'cancelada' && b('reabrir', 'refresh-cw', 'Abrir por 2 horas')].filter(Boolean).join('')
  return imtSec('Lista de presença', `<p class="imt-nota imt-nota-1">${esc(estado + resumo)}${p.gere && perguntas ? ` Pergunta também ${perguntas}.` : ''}</p>
    ${n ? `<ul class="tr-assinaturas">${p.lista.map(linha).join('')}</ul>` : ''}
    ${p.estado !== 'antes' && n && p.faltaram.length ? `<p class="imt-nota">Chamados que não assinaram: ${esc(p.faltaram.join(', '))}.</p>` : ''}${trPerfil(p)}
    ${botoes ? `<div class="imt-docs">${botoes}</div>` : ''}`)
}
// Totais, nunca por pessoa: a resposta não fica ligada ao nome
function trPerfilLinhas(p) {
  return Object.entries(TR_PERFIL).map(([k, [rotulo, nomes]]) => [rotulo, Object.entries(nomes).filter(([v]) => p.totais[k][v]).map(([v, nome]) => [nome, p.totais[k][v]])])
}
function trPerfil(p) {
  if (!p.totais) return ''
  return p.totais.n < 5 ? '<p class="imt-nota">O perfil do público aparece com 5 respostas ou mais, sempre em totais.</p>'
    : `<div class="tr-perfil">${imtDl(trPerfilLinhas(p).map(([r, l]) => [r, esc(l.map(([nome, n]) => `${nome} ${n}`).join(', '))]))}</div>`
}

// ── Ações ───────────────────────────────────────────────────────────
const _trResponder = resposta => async (d, b) => { if (await imtGravar(b, () => tfRpc('tarefa_responder', { p_tarefa: d.id, p_resposta: resposta }), resposta === 'vou' ? 'Resposta enviada: você vai.' : `Resposta enviada. ${tarMaiuscula(tarNome(d.criador, TF.eu))} foi avisado.`)) tfReler(d.id) }
const TR_ACAO = {
  vou: _trResponder('vou'), nao_vou: _trResponder('nao_vou'),
  convite: (d, b) => imtCopiar(tarConvite(d), b),
  agenda: d => { arqBaixar(tarIcs(d), arqNome(d.titulo, 'ics'), 'text/calendar;charset=utf-8'); toast('Arquivo baixado. Abra para pôr a reunião no calendário.', 'success') },
  assinar: trAssinar,
  qr: d => qrProjetar({
    link: trLink(d.presenca), titulo: d.titulo, n: d.presenca.lista.length, passos: ['Aponte a câmera do celular para o código.', 'Toque no endereço que aparecer.', 'Escreva seu nome e de onde você é. Pronto.'],
    frase: n => n === 1 ? 'pessoa já assinou' : 'pessoas já assinaram', contar: () => tfRpc('presenca_contagem', { p_tarefa: d.id }).then(r => r.data), aoFechar: () => tfReler(d.id) }),
}
function trClique(a, d, b) {
  if (TR_ACAO[a]) return TR_ACAO[a](d, b)
  if (a === 'encerrar' || a === 'reabrir') return imtGravar(b, () => tfRpc('presenca_lista', { p_tarefa: d.id, p_acao: a }), a === 'encerrar' ? 'Lista encerrada.' : 'Lista aberta por 2 horas.').then(ok => ok && tfReler(d.id))
  if (a === 'corrigir') return trCorrigir(d, d.presenca.lista.find(x => x.id === b.dataset.id))
  return { incluir: trIncluir, perguntas: trPerguntas, baixar: trBaixar }[a](d)
}
const _trEnviar = (d, j, chamada, certo) => j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, chamada, certo)) { j.fechar(); tfReler(d.id) } })

const trPerfilCampos = () => Object.entries(TR_PERFIL).map(([k, [rotulo, nomes]]) => `${imtRot('tr-' + k, rotulo)}<select id="tr-${k}" class="form-control"><option value="">Escolher…</option>${Object.entries(nomes).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`).join('')
async function trAssinar(d, b) {
  const p = d.presenca, certo = 'Presença registrada.'
  if (!p.perfil && !p.imagem) { if (await imtGravar(b, () => tfRpc('presenca_assinar', { p_tarefa: d.id, p_dados: {} }), certo)) tfReler(d.id); return }
  const j = TF.tela.formulario('Assinar presença', `${p.imagem ? `<details class="tf-mais"><summary>${bico('chevron-right')}Ler o termo de uso de imagem</summary><p class="tf-fala">${esc(p.termo.texto)}</p></details>
    <div role="radiogroup" aria-label="Uso da minha imagem"><label class="imt-check tr-op"><input type="radio" name="tr-imagem" value="true"> Autorizo o uso da minha imagem</label><label class="imt-check tr-op"><input type="radio" name="tr-imagem" value="false"> Não autorizo</label></div>` : ''}
    ${p.perfil ? `<p class="imt-nota">As três respostas abaixo não ficam ligadas ao seu nome. Só aparecem em totais.</p>${trPerfilCampos()}` : ''}`, 'Assinar')
  const v = id => (j.el.querySelector('#tr-' + id) || {}).value
  _trEnviar(d, j, () => tfRpc('presenca_assinar', { p_tarefa: d.id, p_dados: { ...(p.perfil ? { sexo: v('sexo'), raca: v('raca'), idade: v('idade') } : {}), ...(p.imagem ? { imagem: (j.el.querySelector('[name=tr-imagem]:checked') || {}).value, termo: p.termo.versao } : {}) } }), certo)
}
function trIncluir(d) {
  const j = TF.tela.formulario('Incluir quem está sem celular', `${imtRot('tr-nome', 'Nome e sobrenome')}<input id="tr-nome" class="form-control" maxlength="120" autocomplete="off">${imtRot('tr-de', 'De onde é')}<input id="tr-de" class="form-control" maxlength="120" placeholder="Setor, instituição ou comunidade" autocomplete="off">
    ${imtRot('tr-contato', 'Telefone ou e-mail', true)}<input id="tr-contato" class="form-control" maxlength="120" autocomplete="off">`, 'Incluir'), v = id => j.el.querySelector('#tr-' + id).value
  _trEnviar(d, j, () => tfRpc('presenca_incluir', { p_tarefa: d.id, p_dados: { nome: v('nome'), de_onde: v('de'), contato: v('contato') } }), 'Incluída na lista.')
}
function trPerguntas(d) {
  const p = d.presenca, op = (id, on, titulo, texto) => `<label class="imt-check tr-op"><input type="checkbox" id="tr-p-${id}"${on ? ' checked' : ''}> <span><b>${titulo}</b><br>${texto}</span></label>`
  const j = TF.tela.formulario('O que a lista pergunta', `<p class="imt-nota imt-nota-1">Nome e de onde a pessoa é são sempre perguntados. Ligue o resto só se for usar. Depois da primeira assinatura, não muda mais.</p>
    ${op('perfil', p.perfil, 'Perfil do público', 'Sexo, cor ou raça e idade. Não ficam ligados ao nome: você vê só os totais.')}${op('imagem', p.imagem, 'Uso de imagem', 'Cada pessoa autoriza ou não o uso de fotos e vídeos em que aparece.')}`, 'Salvar'), v = id => j.el.querySelector('#tr-p-' + id).checked
  _trEnviar(d, j, () => tfRpc('presenca_perguntas', { p_tarefa: d.id, p_perfil: v('perfil'), p_imagem: v('imagem') }), 'Salvo.')
}
function trCorrigir(d, a) {
  const imagem = a.imagem === 'sim', j = TF.tela.formulario(`Corrigir: ${a.nome}`, `<div role="radiogroup" aria-label="O que fazer"><label class="imt-check tr-op"><input type="radio" name="tr-c" value="tirar" checked> Tirar da lista (nome errado ou repetido)</label>${imagem ? '<label class="imt-check tr-op"><input type="radio" name="tr-c" value="imagem"> A pessoa retirou a autorização de uso de imagem</label>' : ''}</div>
    ${imtRot('tr-motivo', 'Motivo')}<input id="tr-motivo" class="form-control" maxlength="300">`, 'Salvar', true)
  _trEnviar(d, j, () => tfRpc('presenca_corrigir', { p_assinatura: a.id, p_acao: j.el.querySelector('[name=tr-c]:checked').value, p_motivo: j.el.querySelector('#tr-motivo').value }), 'Salvo.')
}

// ── Baixar a lista ──────────────────────────────────────────────────
function trBaixar(d) {
  const j = TF.tela.formulario('Baixar a lista de presença', '<div role="radiogroup" aria-label="Formato"><label class="imt-check tr-op"><input type="radio" name="tr-f" value="pdf" checked> <span><b>PDF</b>, para arquivar e enviar</span></label><label class="imt-check tr-op"><input type="radio" name="tr-f" value="xlsx"> <span><b>Excel</b>, para somar com outras listas</span></label></div><p class="imt-nota">O download fica no histórico da reunião.</p>', 'Baixar')
  j.ok.addEventListener('click', async () => {
    const f = j.el.querySelector('input:checked').value
    if (await imtGravar(j.ok, async () => {
      await arqLibs(f)
      const r = await tfRpc('presenca_exportar', { p_tarefa: d.id, p_formato: f })
      if (!r.error) await (f === 'pdf' ? trPdf : trXlsx)(r.data)
      return r
    }, 'Arquivo baixado.')) { j.fechar(); tfReler(d.id) }
  })
}
const _trOnde = x => [x.local, x.link && (x.local ? 'chamada pela internet' : 'Chamada pela internet')].filter(Boolean).join(' e ')
const _trColunas = d => ['Nome', 'De onde é', 'Telefone ou e-mail', 'Assinou em', ...(d.presenca.imagem ? ['Uso de imagem'] : [])]
const _trLinhas = d => d.presenca.lista.map(a => [a.nome, a.de_onde, a.contato || '', `${trDataHora(a.assinada_em)}${a.origem === 'manual' ? ' (por quem organizou)' : ''}`, ...(d.presenca.imagem ? [{ sim: 'Autorizou', nao: 'Não autorizou', retirada: 'Retirou' }[a.imagem] || 'Não perguntado'] : [])])
async function trPdf(d) {
  await _agpdfCarregarLibs()
  const x = d.dados, p = d.presenca, cab = { ...await getCabecalhoRelatorio(), diretoria: 'Lista de presença', siglaDiret: 'Lista de presença', departamento: d.setor || '' }
  const pdf = _agpdfNovoDocumento(), ctx = _agpdfCtx(pdf, cab, d.codigo), logos = { gov: await _agpdfBuscarDataURL(cab.logoGoverno), secr: await _agpdfBuscarDataURL(cab.logoSecr) }
  ctx.linhaModulo = 'reuniões'
  ctx.y = 36
  pdf.setFont('DMSans', 'bold'); pdf.setFontSize(15); pdf.setTextColor(...AGPDF_COR.texto)
  const t = pdf.splitTextToSize(d.titulo, ctx.W - AGPDF_M * 2)
  pdf.text(t, AGPDF_M, ctx.y); ctx.y += t.length * 6 + 1
  _agpdfParagrafo(ctx, `${tarMaiuscula(tarSemana(x.dia))}, ${x.dia.split('-').reverse().join('/')}, ${tarHoras(x)}. ${_trOnde(x)}.`)
  _agpdfParagrafo(ctx, `Organizada por ${d.criador ? d.criador.nome : 'conta apagada'}. ${tarMaiuscula(tarQtd(p.lista.length, 'pessoa assinou', 'pessoas assinaram'))}.`)
  if (x.pauta) { _agpdfTitulo(ctx, 'Pauta'); _agpdfParagrafo(ctx, x.pauta) }
  _agpdfTitulo(ctx, 'Quem participou')
  _agpdfTabela(ctx, { head: [['Nº', ..._trColunas(d)]], body: _trLinhas(d).map((l, i) => [i + 1, ...l]), columnStyles: { 0: { cellWidth: 9 } } })
  if (p.faltaram.length) _agpdfParagrafo(ctx, `Chamados que não assinaram: ${p.faltaram.join(', ')}.`)
  if (p.totais && p.totais.n >= 5) { _agpdfTitulo(ctx, 'Perfil do público'); for (const [r, l] of trPerfilLinhas(p)) _agpdfParagrafo(ctx, `${r}: ${l.map(([nome, n]) => `${nome.toLowerCase()} ${n}`).join(', ')}.`) }
  const fim = trDecisao(d)
  if (fim) { _agpdfTitulo(ctx, 'O que foi decidido'); _agpdfParagrafo(ctx, fim.texto) }
  _agpdfParagrafo(ctx, `Baixado por ${d.exportado_por} em ${trDataHora(d.exportado_em)}.${p.totais ? ' O perfil não fica ligado ao nome de quem respondeu.' : ''}`, { muted: true })
  _agpdfAplicarCabecalhoRodapeGlobal(ctx, logos)
  arqBaixar(pdf.output('arraybuffer'), arqNome(`presenca ${d.titulo}`, 'pdf'))
}
async function trXlsx(d) {
  const wb = new ExcelJS.Workbook(), x = d.dados, p = d.presenca
  wb.creator = 'Sigabio'
  arqAba(wb, 'Presenças', _trColunas(d).map((c, i) => [c, [40, 34, 30, 30, 18][i]]), _trLinhas(d))
  arqAba(wb, 'Reunião', [['Item', 26], ['Valor', 90]], [['Reunião', d.titulo], ['Dia', x.dia.split('-').reverse().join('/')], ['Hora', tarHoras(x)], ['Onde', _trOnde(x)], ['Organizada por', d.criador ? d.criador.nome : ''], ['Assinaram', p.lista.length], ['Chamados que não assinaram', p.faltaram.join(', ')], ['Baixado por', `${d.exportado_por}, ${trDataHora(d.exportado_em)}`]])
  if (p.totais && p.totais.n >= 5) arqAba(wb, 'Perfil do público', [['Pergunta', 20], ['Resposta', 24], ['Quantas', 10]], trPerfilLinhas(p).flatMap(([r, l]) => l.map(([nome, n]) => [r, nome, n])))
  arqBaixar(await wb.xlsx.writeBuffer(), arqNome(`presenca ${d.titulo}`, 'xlsx'))
}

// ── Agenda: reuniões e prazos do mês, com os filtros da lista ───────
function tfIrMes(n) { TF.mes = n ? tarMesVizinho(TF.mes, n) : imtDia().slice(0, 7); tfAgenda() }
function tfAgenda() {
  const el = document.getElementById('tf-agenda')
  if (!el || el.hidden || !TF.apoio) return
  const hoje = imtDia(), f = { ...TF.tela.filtro, eu: TF.eu, todas: true }, tudo = TF.lista.filter(d => d.prazo && d.situacao !== 'cancelada' && !(tarEncerrada(d) && !tarReuniao(d))), l = imtFiltrar(tarDef(imtDia), tudo, f)
  TF.mes = TF.mes || hoje.slice(0, 7)
  const dias = tarMes(TF.mes, l), item = d => `<button type="button" class="tf-dia-item${tarReuniao(d) ? ' reuniao' : ''}${tarFaixa(d, hoje) === 'venceu' && !tarReuniao(d) ? ' venceu' : ''}" data-tf-abrir="${esc(d.id)}">${tarReuniao(d) ? `<b>${tarHora(d.reuniao.hora)}</b> ` : '<span class="imt-so-leitor">Prazo: </span>'}${esc(d.titulo)}</button>`
  const foco = document.activeElement && document.activeElement.dataset.n
  el.innerHTML = `<div class="tf-quadro-topo"><div class="tf-mes"><button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="-1" aria-label="Mês anterior">${bico('chevron-left')}</button><h3 aria-live="polite">${tarMaiuscula(tarMesNome(TF.mes))}</h3><button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="1" aria-label="Próximo mês">${bico('chevron-right')}</button>
      ${TF.mes === hoje.slice(0, 7) ? '' : '<button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="0">Hoje</button>'}</div>
      ${l.length === tudo.length ? '' : '<button type="button" class="btn btn-sm btn-secondary" data-tf="limpar">Limpar filtros</button>'}${TF.apoio.cria ? `<div class="tf-novos">${tfBotoesNovos()}</div>` : ''}</div>
    <div class="tf-agenda"><div class="tf-semana" aria-hidden="true">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div>
      <ol>${dias.map(x => `<li class="${x.fora ? 'fora' : ''}${x.dia === hoje ? ' hoje' : ''}${x.itens.length ? '' : ' vazio'}"><p class="tf-dia"><span class="tf-dia-sem">${tarSemana(x.dia)}, </span>${+x.dia.slice(8)}${x.dia === hoje ? ' <span>hoje</span>' : ''}</p>${x.itens.map(item).join('')}</li>`).join('')}</ol></div>
    ${dias.some(x => !x.fora && x.itens.length) ? '' : '<p class="imt-nota tf-agenda-vazia">Nenhuma reunião ou prazo neste mês.</p>'}`
  if (foco) { const b = el.querySelector(`[data-n="${foco}"]`); if (b) b.focus() }
}
