// Patrimônio — o que o gestor e a chefia fazem com um bem que quebrou, sumiu ou não serve mais: encerrar a ocorrência, conserto e baixa. Prefixo pab. Migrations 470 e 474.
// Usado em Controle de bens, depois de js/patrimonio-aviso.js. O gestor pede a baixa; quem decide é outra pessoa da chefia, com a senha. O banco confere tudo de novo.

// ── Na ficha ──
function pabSecoes(d) {
  const p = d.pode, li = (titulo, meta, mais) => `<li><span><b>${titulo}</b><span class="imt-meta">${meta}</span>${mais || ''}</span></li>`, junta = l => l.filter(Boolean).join(', ')
  const ocs = (d.ocorrencias || []).map(o => li(`${esc(o.codigo)}, ${esc(PAT_OCORRENCIA[o.tipo].nome.toLowerCase())}`, esc(junta([patDia(o.ocorrido_em), o.lugar, o.por && `registrada por ${o.por}`, o.com && `o bem estava com ${o.com}`])),
    `${o.relato ? `<p class="cad-texto pab-relato">${esc(o.relato)}</p>` : ''}${o.boletim ? `<p class="pab-relato">Boletim ${esc(o.boletim)}</p>` : ''}${pavArquivosHTML(o.arquivos)}${o.situacao === 'encerrada' ? `<span class="imt-meta">Encerrada em ${patDia(o.encerrada_em)}: ${esc(PAT_DESFECHO[o.desfecho])}${o.desfecho_texto ? `. ${esc(o.desfecho_texto)}` : ''}</span>` : ''}`)).join('')
  const cons = (d.consertos || []).map(s => li(esc(s.oficina), esc(junta([s.voltou_em ? `de ${patDia(s.saiu_em)} a ${patDia(s.voltou_em)}` : `desde ${patDia(s.saiu_em)}, volta prevista para ${patDia(s.previsto_para)}`, { consertado: 'consertado', sem_conserto: 'sem conserto possível' }[s.resultado], s.custo != null && patBRL(s.custo)])),
    `<p class="pab-relato">${esc([s.servico, s.texto].filter(Boolean).join('. '))}</p>${pavArquivosHTML(s.arquivos)}`)).join('')
  const bxs = (d.baixas || []).map(x => { const i = (x.bens || []).find(b => b.id === d.id) || {}
    return li(`${esc(x.codigo)}, ${esc(PAT_BAIXA[x.motivo].toLowerCase())}`, esc(junta([PAT_BAIXA_SIT[x.situacao], `pedida por ${x.por} em ${patDia(x.pedido_em)}`, x.decidido_por && x.situacao !== 'cancelada' && `decidida por ${x.decidido_por} em ${patDia(x.decidido_em)}`])),
      `${x.resposta ? `<p class="pab-relato">${esc(x.resposta)}</p>` : ''}${i.desfeita_em ? `<p class="pab-relato">Desfeita em ${patDia(i.desfeita_em)}: ${esc(i.desfeita_motivo || '')}</p>` : ''}${x.situacao === 'aprovada' ? `<div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-pat="pdf" data-tipo="baixa" data-v="${esc(x.id)}">Termo de baixa</button></div>` : ''}`) }).join('')
  const custo = (d.consertos || []).reduce((s, x) => s + Number(x.custo || 0), 0), caro = d.contas && custo > Number(d.contas.hoje) && patVivo(d)
  return imtSec('Ocorrências', (ocs ? `<ul class="cad-itens">${ocs}</ul>` : p.avisar ? '<p class="imt-nota imt-nota-1">Nenhuma. Registre aqui defeito, acidente, perda ou furto.</p>' : '') + patBotoes([p.avisar && ['avisar', 'Registrar uma ocorrência', 'alert-triangle'], p.completar && ['completar', 'Acrescentar informação']]))
    + imtSec('Consertos', (cons ? `<ul class="cad-itens">${cons}</ul>${caro ? `<p class="mesa-nota pab-caro">Os consertos somam ${patBRL(custo)}, mais do que o bem vale hoje.</p>` : ''}` : '') + (!d.ocorrencia && p.consertar && cons ? patBotoes([['consertar', 'Mandar para o conserto', 'wrench']]) : ''))
    + imtSec('Baixa', bxs ? `<ul class="cad-itens">${bxs}</ul>` : '')
}
// O que a TI já disse sobre os dados do equipamento. Só o gestor recebe, e só quando há o que dizer.
function pabDados(d) {
  const x = d.dados
  if (!x || (x.falta && !x.chamado)) return ''
  return x.falta ? `Pedido à TI, no chamado ${pabChamado(x.chamado)}` : esc(`${{ apagado: 'Apagados', disco: 'Disco retirado ou destruído', sem_dados: 'Não tem' }[x.como]}, confirmado por ${x.por || 'alguém da TI'} em ${patDia(x.em)}`)
}
const pabChamado = c => `<a class="imt-link" href="chamados.html?item=${encodeURIComponent(c.id)}">${esc(c.codigo)}</a>`
// O que não é o próximo passo, mas pode ser feito
const pabMais = d => [d.pode.consertar && !d.ocorrencia && !(d.consertos || []).length && ['consertar', 'Mandar para o conserto', 'wrench'], d.pode.pedir_baixa && (patPasso(d, true) || {}).acao !== 'pedir-baixa' && ['pedir-baixa', 'Pedir a baixa'], d.pode.reaver && ['reaver', 'O bem voltou', 'refresh-cw']]

const pabPerto = (b, d) => (patNome(b) === patNome(d) ? 2 : 0) + (['ruim', 'inservivel'].includes(b.condicao) ? 1 : 0)

const PAB_ACAO = {
  avisar: d => pavRegistrar({ T: PAT.tela, id: d.id, nome: d.descricao, fim: () => patReler(d.id) }),
  completar: d => pavCompletar({ T: PAT.tela, id: d.id, fim: () => patReler(d.id) }, d.ocorrencias.find(o => o.id === d.ocorrencia.id)),
  encerrar(d) {
    const sumiu = patSumiu(d)
    cadAbrir({ T: PAT.tela, titulo: sumiu ? 'O bem foi encontrado' : 'Encerrar sem conserto', dentro: true, pref: 'pb', rotulo: 'Encerrar a ocorrência', certo: 'Ocorrência encerrada.', campos: [
      { k: 'desfecho', r: 'Como terminou', t: 'escolha', obr: true, largo: true, novo: sumiu ? 'encontrado' : '', ops: [...(sumiu ? [['encontrado', 'O bem foi encontrado']] : [['resolvido', 'Resolvido: o bem funciona'], ['continua', 'O bem fica em uso como está']]), ['engano', 'Foi registrada por engano']] },
      { k: 'condicao', r: 'Como o bem está', t: 'escolha', obr: true, novo: d.condicao, ops: patEstados() }, { k: 'texto', r: sumiu ? 'Onde e como apareceu' : 'O que foi feito', t: 'area', linhas: 2, obr: true }],
      fim: () => patReler(d.id), gravar: v => patRpc('pat_ocorrencia_encerrar', { p_ocorrencia: d.ocorrencia.id, p_desfecho: v.desfecho, p_texto: v.texto, p_condicao: v.condicao }) })
  },
  consertar(d) {
    const o = d.ocorrencia && d.ocorrencias.find(x => x.id === d.ocorrencia.id), garantia = d.garantia_ate && d.garantia_ate >= patHojeISO()
    const j = cadAbrir({ T: PAT.tela, titulo: 'Mandar para o conserto', dentro: true, pref: 'ph', rotulo: 'Registrar a saída', certo: 'Saída registrada.', antes: `${garantia ? `<p>Ainda está na garantia, até ${patDia(d.garantia_ate)}: procure antes ${esc(d.entrada.fornecedor || 'o fornecedor')}.</p>` : ''}${d.responsavel ? `<p>O bem continua no nome de ${esc(d.responsavel.nome)}.</p>` : ''}`, campos: [
      { k: 'oficina', r: 'Para onde vai', obr: true, largo: true, sug: () => PAT.d.oficinas || [], ph: 'Nome da oficina ou da assistência' }, { k: 'servico', r: 'O que precisa ser feito', t: 'area', linhas: 2, obr: true, novo: o && o.relato && o.relato.length <= 300 ? o.relato : '' },
      { k: 'saiu_em', r: 'Saiu em', t: 'data', obr: true, novo: patHojeISO, confere: pavPassado }, { k: 'previsto_para', r: 'Volta prevista', t: 'data', obr: true, confere: (v, x) => v < x.saiu_em ? 'A volta não pode ser antes da saída.' : '' }],
      ligar(raiz) { raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', pavArq('comprovante', 'Orçamento ou recibo de entrega')); pavLigar(raiz) },
      fim: () => patReler(d.id), gravar: async v => patRpc('pat_conserto_sair', { p: { ...v, bem: d.id, arquivos: await pavEnviar(j.el, d.id) } }) })
  },
  voltar(d) {
    const j = cadAbrir({ T: PAT.tela, titulo: 'Registrar a volta do conserto', dentro: true, pref: 'pm', rotulo: 'Registrar a volta', certo: 'Volta registrada.', campos: [
      { k: 'resultado', r: 'Como voltou', t: 'escolha', obr: true, largo: true, ops: [['consertado', 'Consertado'], ['sem_conserto', 'Não tem conserto, ou não compensa']] }, { k: 'voltou_em', r: 'Voltou em', t: 'data', obr: true, novo: patHojeISO, confere: pavPassado },
      { k: 'condicao', r: 'Estado do bem', t: 'escolha', obr: true, ops: patEstados() }, { k: 'custo', r: 'Quanto custou (R$)', t: 'numero', passo: '0.01', min: 0, dica: 'Em branco se foi na garantia ou se ainda não sabe.' }, { ...PAT_LOCAL, obr: false, r: 'Onde ficou', dica: d.local ? `Em branco, volta para ${d.local}.` : '' }, { k: 'texto', r: 'O que foi feito', t: 'area', linhas: 2 }],
      ligar(raiz) { raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', pavArq('laudo', 'Nota do serviço ou laudo')); pavLigar(raiz) },
      fim: () => patReler(d.id), gravar: async ({ local, ...v }) => patRpc('pat_conserto_voltar', { p: { ...v, bem: d.id, local_id: local ? await patLocalId(local) : null, arquivos: await pavEnviar(j.el, d.id) } }) })
  },
  'pedir-baixa'(d) {
    const motivos = patMotivosBaixa(d), perda = v => ['furto', 'extravio', 'acidente'].includes(v), destino = v => ['doacao', 'leilao', 'devolvido'].includes(v), id = crypto.randomUUID()
    if (!motivos.length) { toast(d.responsavel ? `Está com ${d.responsavel.nome}. Receba de volta antes, ou registre a ocorrência se sumiu ou foi furtado.` : 'O bem está em uso agora. Registre a volta antes.', 'info'); return }
    if (patFaltaTI(d)) {
      const j = PAT.tela.formulario('Antes da baixa, a TI', `<p class="imt-nota imt-nota-1">Este equipamento guarda dados. A baixa só anda depois que a TI confirmar que eles foram apagados.</p>${d.dados.chamado ? `<p class="imt-nota">O pedido já está com a TI, no chamado ${pabChamado(d.dados.chamado)}. Você recebe um aviso quando ela confirmar.</p>` : '<p class="imt-nota">Isso abre um chamado no seu nome, já ligado a este bem. Você recebe um aviso quando a TI confirmar.</p>'}`, d.dados.chamado ? '' : 'Pedir à TI')
      if (!d.dados.chamado) j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => patRpc('pat_dados_pedir', { p_bem: d.id }), 'Pedido enviado à TI.')) { j.fechar(); patReler(d.id) } })
      return
    }
    // vão juntos os que podem sair pelo mesmo motivo: iguais primeiro, depois os que estão ruins
    const junto = PAT.d.bens.filter(b => b.id !== d.id && patVivo(b) && !b.termo && !b.conserto && !b.baixa && !patFaltaTI(b) && patMotivosBaixa(b).some(m => motivos.includes(m))).sort((a, b) => pabPerto(b, d) - pabPerto(a, d)).slice(0, 40)
    const j = cadAbrir({ T: PAT.tela, titulo: 'Pedir a baixa', dentro: true, pref: 'pi', rotulo: 'Pedir a baixa', certo: 'Pedido enviado. O bem só sai quando a chefia aprovar.', antes: `<p>Outra pessoa da chefia lê e decide com a senha.</p>${d.compra && d.titularidade !== 'sema' ? `<p>Comprado pelo projeto ${esc(d.compra.nome)}. ${d.titularidade === 'executora' ? 'O bem é de quem executa o projeto' : 'Ainda falta conferir no contrato de quem é o bem'}: veja se o financiador precisa autorizar.</p>` : ''}`, campos: [
      { k: 'motivo', r: 'Motivo', t: 'escolha', obr: true, largo: true, novo: motivos.length === 1 ? motivos[0] : '', ops: motivos.map(m => [m, PAT_BAIXA[m]]) }, { k: 'destino', r: 'Para quem vai', obr: true, largo: true, se: ['motivo', destino] },
      { k: 'justificativa', r: 'Explique para quem vai decidir', t: 'area', linhas: 4, obr: true, confere: v => v.length < 20 ? 'Explique um pouco mais: é o que a chefia vai ler.' : '' }, { k: 'processo', r: 'Número do processo', largo: true, dica: 'Se já houver processo aberto no SEI.' },
      ...(junto.length ? [{ k: 'junto', r: 'Incluir no mesmo pedido', t: 'marcas', ops: junto.map(b => [b.id, `${patNome(b)}, ${b.codigo}`]) }] : [])],
      ligar(raiz) {
        raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', pavArq('foto', 'Fotos do estado do bem') + pavArq('laudo', 'Laudo ou documento'))
        const m = raiz.querySelector('[data-cad="motivo"]'), nota = raiz.querySelector('[data-pav="laudo"] p'), pintar = () => { nota.textContent = m.value === 'inservivel' ? 'Mande pelo menos uma foto ou um laudo.' : destino(m.value) ? 'Mande o documento que autoriza ou comprova a saída.' : '' }
        m.addEventListener('change', pintar); pintar(); pavLigar(raiz)
      },
      fim: () => patReler(d.id), gravar: async ({ junto: mais, ...v }) => {
        const arquivos = await pavEnviar(j.el, d.id)
        if (!perda(v.motivo) && !arquivos.length) return { error: { message: v.motivo === 'inservivel' ? 'falta uma foto do bem ou um laudo.' : 'falta o documento que autoriza ou comprova a saída.' } }
        return patRpc('pat_baixa_pedir', { p: { ...v, id, bens: [d.id, ...(mais || [])], arquivos } })
      } })
  },
  decidir(d) {
    const x = d.baixas.find(b => b.situacao === 'pedida'), soma = x.bens.reduce((s, b) => s + Number(b.valor || 0), 0)
    cadAbrir({ T: PAT.tela, titulo: `Decidir a baixa ${x.codigo}`, dentro: true, pref: 'pj', rotulo: 'Decidir', certo: 'Decisão registrada. Quem pediu foi avisado.', antes: `${imtDl([['Motivo', esc(PAT_BAIXA[x.motivo])], ['Pedido de', `${esc(x.por)}, em ${patDia(x.pedido_em)}`], ['Para quem vai', esc(x.destino || '')], ['Processo', esc(x.processo || '')]])}
      <blockquote class="cad-texto pab-pedido">${esc(x.justificativa)}</blockquote>${pavArquivosHTML(x.arquivos)}
      <p class="imt-rot">${patQtd(x.bens.length, 'bem', 'bens')}, ${patBRL(soma)} na compra</p><ul class="cad-itens">${x.bens.map(b => `<li><span>${esc(b.descricao)}<span class="imt-meta">${esc([b.codigo, b.serie && 'série ' + b.serie, 'estado: ' + PAT_CONDICAO[b.condicao].toLowerCase(), b.boletim && 'boletim ' + b.boletim].filter(Boolean).join(', '))}</span></span></li>`).join('')}</ul>`, campos: [
      { k: 'aprova', r: 'Sua decisão', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: [['sim', 'Aprovar a baixa'], ['nao', 'Recusar']] }, { k: 'texto', r: 'Observação', t: 'area', linhas: 2, confere: (v, y) => y.aprova === 'nao' && !v ? 'Diga por que está recusando.' : '' }],
      fim: () => patReler(d.id), gravar: async v => {
        if (v.aprova === 'sim' && !await patAssinar(`aprovar a baixa ${x.codigo}`)) return { desistiu: true }
        return patRpc('pat_baixa_decidir', { p_baixa: x.id, p_aprova: v.aprova === 'sim', p_texto: v.texto, p_hash: x.hash })
      } })
  },
  'retirar-baixa': d => cadAbrir({ T: PAT.tela, titulo: 'Retirar o pedido de baixa', dentro: true, pref: 'pn', rotulo: 'Retirar o pedido', certo: 'Pedido retirado.', campos: [{ k: 'texto', r: 'Por quê', t: 'area', linhas: 2, obr: true }], fim: () => patReler(d.id), gravar: v => patRpc('pat_baixa_cancelar', { p_baixa: d.baixa.id, p_texto: v.texto }) }),
  'termo-baixa': (d, b) => patDocumento('baixa', d.baixa.id, b),
  reaver: d => cadAbrir({ T: PAT.tela, titulo: 'O bem voltou', dentro: true, pref: 'pl', rotulo: 'Trazer de volta e assinar', certo: 'O bem está de volta, guardado, com o mesmo número.', antes: '<p>Para bem recuperado ou baixa feita por engano. A baixa continua no histórico.</p>', campos: [
    { k: 'motivo', r: 'Como voltou', t: 'area', linhas: 2, obr: true, confere: v => v.length < 10 ? 'Conte um pouco mais.' : '' }, { k: 'condicao', r: 'Como ele está', t: 'escolha', obr: true, ops: patEstados() }, PAT_LOCAL],
    fim: () => patReler(d.id), gravar: async v => {
      const local_id = await patLocalId(v.local)
      if (!await patAssinar(`trazer ${d.codigo} de volta`)) return { desistiu: true }
      return patRpc('pat_bem_reaver', { p: { bem: d.id, local_id, condicao: v.condicao, motivo: v.motivo } })
    } }),
}
