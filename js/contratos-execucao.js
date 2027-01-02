// Contratos — mês a mês, problema, recebido e pago, termo aditivo, prorrogação e como terminou (migration 485); combustível da Frota e bens do Patrimônio (487). Prefixo cex.
// Partes da ficha e formulários de js/contratos-tela.js. As contas vêm do banco; as frases, de js/contratos.js. Quem só vê o resumo não recebe nada disto.

const cexLista = (l, linha, n = 6, rotulo = 'Ver os anteriores') => `<ul class="cad-itens ctr-entregas">${l.slice(0, n).map(linha).join('')}</ul>${l.length > n ? `<details class="ctr-mais"><summary>${rotulo} (${l.length - n})</summary><ul class="cad-itens ctr-entregas">${l.slice(n).map(linha).join('')}</ul></details>` : ''}`
const cexDocs = (d, id) => { const l = d.arquivos.filter(a => a.entrega === id); return l.length ? `<span class="ctr-docs">${l.map(a => ctrLk(a.nome, 'abrir-doc', a.caminho)).join(' ')}</span>` : '' }
const cexNoAlto = (d, acao) => (ctrPasso(d, ctrHoje()) || {}).acao === acao
const cexVivo = d => !ctrEncerrado(d, ctrHoje())
const cexEmbaixo = b => `<span class="cex-botoes">${b.filter(Boolean).join('')}</span>`
const cexDir = b => b.filter(Boolean).length ? `<span class="cad-dir">${b.filter(Boolean).join('')}</span>` : ''

// ── Mês a mês ───────────────────────────────────────────────────────
function cexMeses(d) {
  if (d.tipo !== 'mensal') return ''
  const p = d.pode, livres = ctrMesesAcabados(d, ctrHoje()).filter(m => !d.meses.some(x => x.mes === m)), antigos = livres.filter(m => !d.meses_pendentes.includes(m))
  const linha = m => { const s = CTR_MES[m.situacao]; return `<li><span><b>${esc(ctrMaiuscula(ctrMes(m.mes)))}</b> <span class="imt-${s[1]} cex-sit">${s[0]}</span><span class="imt-meta">${esc([m.valor != null && ctrReais(m.valor), m.nota && `nota ${m.nota}`, m.por].filter(Boolean).join(' · '))}</span>${m.observacao ? `<span class="imt-meta cad-texto">${esc(m.observacao)}</span>` : ''}${cexDocs(d, m.id)}</span>${cexDir([p.registrar && (p.gerir || m.meu) && cadBtn('mes-corrigir', 'Corrigir', ` data-v="${esc(m.id)}" aria-label="Corrigir a conferência de ${esc(ctrMes(m.mes))}"`)])}</li>` }
  const faltam = d.meses_pendentes, noAlto = m => cexNoAlto(d, 'mes') && m === d.mes_falta
  return imtSec('Mês a mês', `${faltam.length ? `<ul class="cad-itens ctr-entregas">${faltam.slice(0, 12).map(m => `<li><span><b>${esc(ctrMaiuscula(ctrMes(m)))}</b> <span class="imt-alerta cex-sit">Falta conferir</span></span>${cexDir([p.registrar && !noAlto(m) && cadBtn('mes', 'Conferir', ` data-v="${m}" aria-label="Conferir ${esc(ctrMes(m))}"`)])}</li>`).join('')}</ul>` : ''}
    ${d.meses.length ? cexLista(d.meses, linha) : faltam.length ? '' : '<p class="imt-nota imt-nota-1">Nenhum mês para conferir ainda. Cada mês aparece aqui quando acaba.</p>'}
    ${p.registrar && antigos.length && cexVivo(d) ? `<p class="ctr-tirar">${ctrLk(`Conferir um mês de antes de o contrato entrar aqui (${antigos.length})`, 'mes-antigo', d.id)}</p>` : ''}`)
}
// m: 'AAAA-MM-01' ou uma conferência já feita, para corrigir
function cexMesForm(d, mes, feito, meses) {
  const comProblema = ['situacao', v => v && v !== 'ok'], arq = cexArquivo('Nota fiscal ou foto', true)
  cadAbrir({ T: CTR.tela, dentro: true, titulo: feito ? `Corrigir ${ctrMes(feito.mes)}` : meses ? 'Conferir um mês' : `Conferir ${ctrMes(mes)}`, pref: 'cxm', rotulo: feito ? 'Corrigir' : 'Conferir', certo: 'Mês conferido.', ligar: arq.ligar, campos: [
    ...(meses ? [{ k: 'mes', r: 'Mês', t: 'escolha', obr: true, ops: meses.map(m => [m, ctrMes(m)]) }] : []),
    { k: 'situacao', r: 'O serviço foi feito?', t: 'escolha', obr: true, novo: feito ? feito.situacao : undefined, ops: [['ok', 'Sim, por completo'], ['ressalva', 'Sim, mas com alguma falta'], ['nao', 'Não foi feito']] },
    ctrCampoNum('valor', 'Valor a pagar (R$)', { novo: feito ? (feito.valor == null ? '' : ctrNum(feito.valor, 2)) : d.valor_mensal == null ? '' : ctrNum(d.valor_mensal, 2), dica: 'Já com o desconto do que não foi feito.' }),
    { k: 'nota', r: 'Nota fiscal', ph: 'Número', novo: feito && feito.nota }, { k: 'observacao', r: 'O que faltou', t: 'area', linhas: 2, obr: true, se: comProblema, novo: feito && feito.observacao, confere: (v, x) => x.situacao !== 'ok' && (v || '').length < 5 ? 'Diga o que faltou.' : '' },
    ...(feito ? [{ k: 'motivo', r: 'Por que está corrigindo', obr: true, largo: true, confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }] : [])],
    gravar: async v => { if (arq.erro()) return { error: arq.erro() }; const r = await ctrRpc('ct_mes', { p_contrato: d.id, p_mes: feito ? feito.mes : meses ? v.mes : mes, p: { situacao: v.situacao, valor: v.valor, nota: v.nota, observacao: v.observacao, ...(feito ? { motivo: v.motivo } : {}) } }); return r.error ? r : arq.enviar(d, r.data, 'nota') }, fim: () => ctrReler(d.id) })
}
// Arquivo junto de um registro: sobe depois de gravar; se falhar, o registro vale e a tela avisa
function cexArquivo(rotulo, varios) {
  const pega = () => [...(document.getElementById('cex-arq') || { files: [] }).files]
  return { ligar: raiz => raiz.querySelector('.cad-grade').insertAdjacentHTML('afterend', `<div class="imt-mt">${ctrCampoArq('cex-arq', `${rotulo} <span class="imt-opc">(opcional)</span>`, varios)}</div>`), erro: () => pega().map(ctrArqErro).find(Boolean) || '',
    enviar: async (d, id, tipo) => { let n = 0; for (const f of pega()) if ((await ctrSubir(d, f, /^image\//.test(CTR_ARQUIVOS[ctrExt(f.name)]) ? 'foto' : tipo, id)).error) n++; return n ? { aviso: 'Gravado, mas o arquivo não foi enviado. Guarde em Documentos.' } : {} } }
}

// ── Combustível: o uso são os abastecimentos validados na Frota ─────
function cexFrota(d) {
  const f = d.frota
  const linha = m => `<li><span><b>${esc(ctrMaiuscula(ctrMes(m.mes)))}</b><span class="imt-meta">${esc([ctrReais(m.valor), ctrN(Number(m.vezes), 'abastecimento', 'abastecimentos'), `${ctrNum(m.litros, 1)} litros`].join(' · '))}</span></span></li>`
  return imtSec('Abastecimentos', `${f.meses.length ? cexLista(f.meses, linha, 6, 'Ver os meses anteriores') : '<p class="imt-nota imt-nota-1">Nenhum abastecimento validado neste contrato ainda.</p>'}
    <p class="imt-nota">O saldo cai sozinho quando o abastecimento é validado na Frota.${f.fonte ? ` Fonte de recurso lá: ${esc(f.fonte)}.` : ''}</p>${f.abre && !cexNoAlto(d, 'frota') ? `<div class="imt-docs">${cadBtn('frota', 'Ver os abastecimentos')}</div>` : ''}`)
}
// ── Bens: o que chegou e já tem ficha no Patrimônio ─────────────────
function cexBensDaEntrega(d, n) {
  const b = ctrBens(n.bens)
  return b ? `<span class="imt-${b[1]}">${esc(b[0])}</span>${d.bens.gere && n.bens.falta > 0 ? `<span class="cex-botoes">${cadLink(`patrimonio.html?entrega=${encodeURIComponent(n.id)}`, 'Cadastrar os bens')}</span>` : ''}` : ''
}
const cexBens = d => d.bens && Number(d.bens.n) ? imtSec('Patrimônio', `<p class="imt-nota imt-nota-1">${ctrN(Number(d.bens.n), 'bem cadastrado', 'bens cadastrados')} por este contrato, no valor de ${ctrReais(d.bens.valor)}.</p>${d.bens.abre ? `<div class="imt-docs">${cadLink(`patrimonio.html?contrato=${encodeURIComponent(d.id)}`, 'Ver no Patrimônio')}</div>` : ''}`) : ''

// ── Problemas ───────────────────────────────────────────────────────
function cexProblemas(d) {
  const p = d.pode, l = d.ocorrencias, h = ctrHoje()
  const linha = o => { const aberto = !o.resolvida_em && o.anulada == null, tarde = aberto && o.prazo && o.prazo < h
    return `<li class="${o.anulada != null ? 'fora' : ''}"><span><b>${esc(CTR_PROBLEMA[o.tipo])}, ${ctrDia(o.data)}</b><span class="cad-texto cex-txt">${esc(o.descricao)}</span>${o.providencia || o.prazo ? `<span class="imt-meta cad-texto">${esc([o.providencia && `Providência: ${o.providencia}`].filter(Boolean).join(''))}${o.prazo && aberto ? `${o.providencia ? '. ' : ''}<span class="${tarde ? 'imt-erro' : ''} cex-linha">Prazo ${ctrDia(o.prazo)}${tarde ? ', vencido' : ''}</span>` : ''}</span>` : ''}
      ${o.resolvida_em ? `<span class="imt-feito">Resolvido em ${ctrDia(o.resolvida_em)}: ${esc(o.resolucao)}</span>` : ''}${o.anulada != null ? `<span class="imt-erro">Anulado: ${esc(o.anulada)}</span>` : ''}${o.por ? `<span class="imt-meta">${esc(o.por)}</span>` : ''}${cexDocs(d, o.id)}
      ${p.registrar && o.anulada == null ? cexEmbaixo(aberto ? [cadBtn('resolver', 'Resolver', ` data-v="${esc(o.id)}" aria-label="Resolver o problema de ${ctrDia(o.data)}"`), cadBtn('providencia', 'Mudar a providência', ` data-v="${esc(o.id)}" aria-label="Mudar a providência do problema de ${ctrDia(o.data)}"`), (p.gerir || o.meu) && cadBtn('anular-problema', 'Anular', ` data-v="${esc(o.id)}" aria-label="Anular o registro de ${ctrDia(o.data)}"`)] : [cadBtn('reabrir-problema', 'Reabrir', ` data-v="${esc(o.id)}" aria-label="Reabrir o problema de ${ctrDia(o.data)}"`)]) : ''}</span></li>` }
  return imtSec('Problemas', `${l.length ? cexLista(l, linha, 5) : '<p class="imt-nota imt-nota-1">Nenhum problema registrado.</p>'}${p.registrar ? `<div class="imt-docs">${cadBtn('problema', `${bico('plus')} Registrar problema`)}</div>` : ''}`)
}
const cexProvidencia = o => [{ k: 'providencia', r: 'O que foi pedido à empresa', t: 'area', linhas: 2, ph: 'Ofício pedindo a troca', novo: o && o.providencia }, { k: 'prazo', r: 'Prazo para resolver', t: 'data', novo: o && o.prazo, dica: 'O sino avisa quando vencer.' }]
function cexProblemaForm(d) {
  const id = crypto.randomUUID(), arq = cexArquivo('Foto ou documento', true)
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Registrar problema', pref: 'cxp', rotulo: 'Registrar', certo: 'Problema registrado.', ligar: arq.ligar, campos: [{ k: 'tipo', r: 'Que problema é', t: 'escolha', obr: true, ops: Object.entries(CTR_PROBLEMA) },
    { k: 'data', r: 'Quando foi', t: 'data', obr: true, novo: ctrHoje(), confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : d.inicio && v < d.inicio ? `O contrato começou em ${ctrDia(d.inicio)}.` : '' },
    { k: 'descricao', r: 'O que aconteceu', t: 'area', obr: true, confere: v => v.length < 5 ? 'Conte o que aconteceu.' : '' }, ...cexProvidencia()],
    gravar: async v => { if (arq.erro()) return { error: arq.erro() }; const r = await ctrRpc('ct_ocorrencia', { p_id: id, p_contrato: d.id, p: v }); return r.error ? r : arq.enviar(d, id, 'outro') }, fim: () => ctrReler(d.id) })
}

// ── Recebido e pago ─────────────────────────────────────────────────
function cexDinheiro(d) {
  const m = d.dinheiro, p = d.pode, v = d.valor, f = ctrDinheiro(d), barra = (rotulo, n, cor, sub) => `<li><span class="ctr-item-n"><b>${rotulo}</b><span class="imt-meta">${ctrReais(n)}</span></span>${v > 0 ? ctrBarra(n / v * 100, cor) : ''}${sub ? `<span class="ctr-item-t"><span class="imt-meta">${esc(sub)}</span></span>` : ''}</li>`
  const so = d.tipo === 'mensal' && !m.inteiro && m.recebido != null ? 'Só os meses conferidos aqui.' : d.tipo !== 'mensal' && m.recebido != null && d.sem_usado ? 'Sem contar o que foi usado antes de entrar aqui.' : d.combustivel ? 'Os abastecimentos validados na Frota.' : ''
  const nada = m.recebido == null && !d.pagamentos.length && !d.empenhado.length && d.pago_antes == null
  const origem = { sicaf: 'SICAF', fa: 'SICAF, pelo Fundo Amazônia', mao: 'Registrado à mão' }
  const pago = g => `<li><span><b>${ctrReais(g.valor)}</b><span class="imt-meta">${esc([ctrDia(g.data), g.nota && `nota ${g.nota}`, origem[g.origem], g.observacao].filter(Boolean).join(' · '))}</span>${g.ja_contado ? `<span class="imt-meta">Já está no que foi pago até ${ctrDia(d.pago_ate)}</span>` : ''}${g.repetido ? '<span class="imt-alerta">Parece o mesmo que veio do SICAF: confira e anule</span>' : ''}</span>${cexDir([p.gerir && g.origem === 'mao' && cadBtn('anular-pago', 'Anular', ` data-v="${esc(g.id)}" aria-label="Anular o pagamento de ${ctrDia(g.data)}"`)])}</li>`
  const emp = k => `<li><span><b>Empenho ${esc(k.empenho)}</b><span class="imt-meta">${esc([k.valor != null && `empenhado ${ctrReais(k.valor)}`, `pago ${ctrReais(k.pago)}`, k.paga && ctrPaga(k.paga, ctrProjetos())].filter(Boolean).join(' · '))}</span></span>${cexDir([p.gerir && cadBtn('tirar-empenho', 'Tirar', ` data-v="${esc(k.id)}" aria-label="Tirar o empenho ${esc(k.empenho)}"`)])}</li>`
  return imtSec('Recebido e pago', `<ul class="ctr-itens">${v == null ? '' : `<li><span class="ctr-item-n"><b>Contratado</b><span class="imt-meta">${ctrReais(v)}</span></span></li>`}${m.recebido == null ? '' : barra('Recebido', m.recebido, '', so)}${nada ? '' : barra('Pago', m.pago, 'pago', d.pago_antes > 0 ? `${ctrReais(d.pago_antes)} até ${ctrDia(d.pago_ate)}` : '')}</ul>
    <p class="imt-nota ${f[1] ? 'imt-' + f[1] : ''}">${esc(f[0])}</p>${d.empenhado.length ? `<h5 class="cex-sub">Empenhos</h5><ul class="cad-itens">${d.empenhado.map(emp).join('')}</ul>` : ''}${d.pagamentos.length ? '<h5 class="cex-sub">Pagamentos</h5>' + cexLista(d.pagamentos, pago, 5, 'Ver os pagamentos anteriores') : ''}${d.sicaf_ate ? `<p class="imt-nota">SICAF lido até ${ctrDia(d.sicaf_ate)}.</p>` : ''}
    ${p.gerir ? `<div class="imt-docs">${cadBtn('empenho', `${bico('plus')} Ligar empenho`)}${cadBtn('pagamento', 'Registrar pagamento')}${m.sabe_antes || d.pago_antes != null ? '' : cadBtn('pago-antes', 'Dizer o já pago')}</div>` : ''}`)
}
const cexEmpenhoOk = v => /^\D*\d{10}\D*\d{4}\D*$/.test(v || '') ? '' : 'Escreva como no SICAF: 10 números, barra e o ano.'
function cexEmpenhoForm(d) {
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Ligar empenho', pref: 'cxe', rotulo: 'Ligar', certo: 'Empenho ligado. O pago passa a vir do relatório do SICAF.', campos: [{ k: 'empenho', r: 'Número do empenho', obr: true, ph: '0000000000/2026', confere: cexEmpenhoOk }, ctrCampoNum('valor', 'Valor empenhado (R$)'),
    { k: 'paga', r: 'Quem paga', t: 'escolha', vazio: 'O mesmo do contrato', ops: [['sema', 'Recurso da Secretaria'], ...ctrProjetos().filter(p => p.ativo).map(p => [p.id, p.nome])] }], gravar: v => ctrRpc('ct_empenho', { p_contrato: d.id, p: v }), fim: () => ctrReler(d.id) })
}
function cexPagamentoForm(d) {
  const id = crypto.randomUUID()
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Registrar pagamento', pref: 'cxg', rotulo: 'Registrar', certo: 'Pagamento registrado.', antes: '<p class="imt-nota imt-nota-1">Só para o que não vem do SICAF. Com o empenho ligado, a leitura do relatório traz os pagamentos sozinha.</p>', campos: [
    { k: 'data', r: 'Quando foi pago', t: 'data', obr: true, novo: ctrHoje(), confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : d.inicio && v < d.inicio ? `O contrato começou em ${ctrDia(d.inicio)}.` : '' }, ctrCampoNum('valor', 'Valor pago (R$)', { obr: true, confere: v => !(v > 0) ? 'Diga quanto foi pago.' : '' }), { k: 'nota', r: 'Nota fiscal ou de pagamento', ph: 'Número' }, { k: 'observacao', r: 'Observação' }],
    gravar: v => ctrRpc('ct_pagamento', { p_id: id, p_contrato: d.id, p: v }), fim: () => ctrReler(d.id) })
}
const CEX_PAGO = mais => [ctrCampoNum('pago_antes', 'Já pago (R$)', mais), { k: 'pago_ate', r: 'Já pago até o dia', t: 'data', ...mais, confere: v => v && v > ctrHoje() ? 'O dia não pode ser no futuro.' : '', dica: 'Pagamento de depois deste dia soma; o de antes já está na conta.' }]

// ── Termo aditivo ───────────────────────────────────────────────────
function cexTermos(d) {
  const p = d.pode, l = d.termos, lim = ctrLimite(d), vivo = cexVivo(d), ultimo = l.find(t => t.anulado == null)
  const linha = t => `<li class="${t.anulado != null ? 'fora' : ''}"><span><b>${esc(t.numero)}</b><span class="imt-meta">Assinado em ${ctrDia(t.data)}</span><span class="cad-texto cex-txt">${esc(ctrTermo(t))}</span>${t.fora.length ? `<span class="imt-alerta">Fora da referência da lei: ${esc(ctrLista(t.fora.map(x => CTR_FORA[x])))}</span>` : ''}${t.justificativa ? `<span class="imt-meta cad-texto">${esc(t.justificativa)}</span>` : ''}${t.observacao ? `<span class="imt-meta cad-texto">${esc(t.observacao)}</span>` : ''}${t.anulado != null ? `<span class="imt-erro">Anulado: ${esc(t.anulado)}</span>` : ''}${cexDocs(d, t.id)}</span>${cexDir([p.gerir && vivo && t === ultimo && cadBtn('anular-termo', 'Anular', ` data-v="${esc(t.id)}" aria-label="Anular o ${esc(t.numero)}"`)])}</li>`
  if (!l.length && !lim.length && !p.gerir) return ''
  return imtSec('Termos aditivos', `${l.length ? cexLista(l, linha, 4) : '<p class="imt-nota imt-nota-1">Nenhum termo registrado aqui.</p>'}${vivo && lim.length ? `<div class="cex-limite">${lim.map(x => `<p>${esc(x)}</p>`).join('')}<p class="imt-nota">${d.limite.conferido ? 'Regra conferida pela área de contratos.' : 'Referência da lei, ainda não conferida pela área de contratos.'}${CTR.d.eu.chefe ? ' ' + ctrLk(d.limite.conferido ? 'Ver as regras' : 'Conferir as regras', 'regras', d.id) : ''}</p></div>` : ''}
    ${p.gerir && vivo && !cexNoAlto(d, 'termo') ? `<div class="imt-docs">${cadBtn('termo', `${bico('plus')} Registrar termo`)}</div>` : ''}`)
}
function cexTermoForm(d) {
  const id = crypto.randomUUID(), n = d.termos.filter(t => t.anulado == null).length + 1, tem = d.lista.length > 0, mensal = d.tipo === 'mensal', quer = (...x) => ['muda', m => x.some(k => (m || []).includes(k))], arq = cexArquivo('O termo assinado', false)
  const ops = [['prazo', 'O prazo'], ...(tem ? [['quantidade', 'A quantidade']] : []), ['valor', tem ? 'Só o valor, sem mudar a quantidade' : 'O valor'], ['reajuste', 'Reajuste ou repactuação de preço']], dentro = m => m && m.includes('prazo') && m.includes('quantidade')
  const campos = [
    { k: 'numero', r: 'Que termo é', obr: true, novo: `${n}º termo aditivo` }, { k: 'data', r: 'Assinado em', t: 'data', obr: true, confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : d.inicio && v < d.inicio ? `O contrato começou em ${ctrDia(d.inicio)}.` : '' },
    { k: 'muda', r: 'O que ele muda', t: 'marcas', obr: true, ops },
    { k: 'fim', r: 'Novo fim', t: 'data', obr: true, se: quer('prazo'), dica: `Hoje vai até ${ctrDia(d.fim)}.`, confere: v => d.fim && v <= d.fim ? `O novo fim vem depois de ${ctrDia(d.fim)}.` : '' },
    ctrCampoNum('valor_prazo', 'Valor do período novo (R$)', { se: quer('prazo'), dica: mensal && d.valor_mensal ? `Em branco: ${ctrReais(d.valor_mensal)} vezes os meses novos.` : 'Quanto o contrato ganha com o prazo novo. Não conta no limite.' }),
    { k: 'sentido', r: 'Aumenta ou diminui', t: 'escolha', obr: true, novo: 'aumenta', ops: [['aumenta', 'Aumenta'], ['diminui', 'Diminui']], se: quer('quantidade', 'valor') },
    ...d.lista.map(i => ({ k: 'i' + i.id, r: i.por_valor ? `${i.descricao}, em R$` : `${i.descricao}, em ${i.unidade}`, ph: '0', limpa: ctrLer, se: quer('quantidade'), dica: `Contratado: ${ctrQtd(i, i.quantidade)}. Cabe de acréscimo: ${ctrQtd(i, i.por_valor ? d.cresce[i.id] : Math.floor(d.cresce[i.id]))}.`, confere: v => Number.isNaN(v) ? `Confira o número em ${i.descricao}.` : '' })),
    { k: 'periodo_novo', r: 'A quantidade é do período novo, não do atual: não conta no limite', t: 'sim', largo: true, se: ['muda', dentro] },
    ctrCampoNum('valor', 'Quanto muda no total (R$)', { se: quer('quantidade', 'valor'), dica: tem ? 'Em branco, sai do preço dos itens.' : '' }), ctrCampoNum('reajuste', 'Quanto o total sobe com o reajuste (R$)', { se: quer('reajuste') }),
    ...(mensal ? [ctrCampoNum('valor_mensal', 'Novo valor por mês (R$)', { se: quer('reajuste', 'valor'), dica: d.valor_mensal == null ? '' : `Hoje: ${ctrReais(d.valor_mensal)}.` })] : []),
    { k: 'justificativa', r: 'Justificativa', t: 'area', linhas: 2, dica: 'Só se passar do limite ou do prazo da lei. Com o número do parecer.' }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 },
  ]
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Registrar termo', campos, pref: 'cxt', rotulo: 'Registrar', certo: 'Termo registrado. O contrato já mudou.', ligar: raiz => { arq.ligar(raiz); ctrLigarBusca(raiz) }, antes: `${d.fim && d.fim < ctrHoje() ? '<p class="imt-nota imt-nota-1 imt-alerta">Este contrato já venceu. O termo só vale se foi assinado antes.</p>' : ''}${d.lista.length > 10 ? ctrBuscaItem(d.lista.length) : ''}`,
    gravar: async v => {
      const m = v.muda, p = { numero: v.numero, data: v.data, justificativa: v.justificativa, observacao: v.observacao }
      if (arq.erro()) return { error: arq.erro() }
      if (m.includes('quantidade') && m.includes('valor')) return { error: 'marque a quantidade ou só o valor, não os dois.' }
      if (m.includes('prazo')) { p.fim = v.fim; p.valor_prazo = v.valor_prazo ?? (mensal && d.valor_mensal && !m.includes('reajuste') ? Math.round(d.valor_mensal * ctrMesesEntre(d.fim, v.fim) * 100) / 100 : null) }
      if (m.includes('quantidade')) { p.itens = ctrDosItens(v); if (!Object.values(p.itens).some(x => x > 0)) return { error: 'diga quanto muda em pelo menos um item.' }; p.periodo_novo = !!v.periodo_novo }
      if (m.includes('quantidade') || m.includes('valor')) { p.sentido = v.sentido; p.valor = v.valor; if (m.includes('valor') && !(v.valor > 0)) return { error: 'diga quanto o valor muda.' } }
      if (m.includes('reajuste')) { p.reajuste = v.reajuste; if (!(v.reajuste > 0) && !(v.valor_mensal > 0)) return { error: 'diga de quanto foi o reajuste.' } }
      if (v.valor_mensal != null) p.valor_mensal = v.valor_mensal
      const r = await ctrRpc('ct_termo', { p_id: id, p_contrato: d.id, p })
      return r.error ? r : arq.enviar(d, id, 'aditivo')
    }, fim: () => ctrReler(d.id) })
}
// Regras da lei: a DAF e a chefia conferem; até lá são referência
function cexRegras() {
  const j = imtJanela('Regras da lei', `<p class="imt-nota imt-nota-1">São as contas que a ficha usa para dizer até onde o contrato pode ir. Confira com a lei e com o decreto do Estado. Mudou o número, muda em todos os contratos.</p><ul class="cad-itens cex-regras">${CTR.d.regras.map(r => `<li><span><label for="cxr-${r.codigo}"><b>${esc(r.nome)}</b></label><span class="imt-meta">${esc(r.fonte)}</span>${r.conferido_em ? `<span class="imt-feito">Conferida em ${ctrDia(r.conferido_em)}${r.por ? `, por ${esc(r.por)}` : ''}</span>` : '<span class="imt-alerta">Ainda não conferida</span>'}</span>
    <span class="cad-dir"><input class="form-control" id="cxr-${r.codigo}" inputmode="decimal" value="${esc(ctrNum(r.valor, 2))}"><button type="button" class="btn btn-sm btn-secondary" data-cxr="${r.codigo}" aria-label="Conferi: ${esc(r.nome)}">Conferi</button></span></li>`).join('')}</ul>`, 'Fechar', 620, { soConsulta: true })
  j.ok.addEventListener('click', () => j.fechar())
  j.el.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-cxr]'), n = b && ctrLer(j.el.querySelector(`#cxr-${b.dataset.cxr}`).value)
    if (!b) return
    if (!(n > 0 && n <= 100)) { toast('Confira o número.', 'warning'); return }
    if (await imtGravar(b, () => ctrRpc('ct_regra_conferir', { p_codigo: b.dataset.cxr, p_valor: n }), 'Regra conferida.')) { j.fechar(); await ctrReler(CTR.tela.sel); cexRegras() }
  })
}

// ── Prorrogação ─────────────────────────────────────────────────────
function cexProrroga(d) {
  const q = d.prorrogacao, p = d.pode, perto = d.fim && ctrDias(d.fim, ctrHoje()) <= CTR_JANELA && d.fim >= ctrHoje()
  if (!cexVivo(d) || !d.fim || (!q && !perto)) return q || !cexVivo(d) || !d.fim || !p.registrar || d.tipo === 'unica' || d.fim < ctrHoje() ? '' : imtSec('Prorrogação', `<p class="imt-nota imt-nota-1">O contrato vai até ${ctrDia(d.fim)}. Dá para adiantar a decisão.</p><div class="imt-docs">${cadBtn('decidir', 'Decidir o que fazer')}</div>`)
  if (!q) return ''   // o botão já está no alto da ficha
  const linha = ([k, [texto, artigo]]) => { const f = q.passos[k]; return `<li><span><b class="${f ? 'cex-feito' : ''}">${esc(texto)}</b><span class="imt-meta">${f ? esc([`Cumprido em ${ctrDia(f.em)}`, f.por, f.nota].filter(Boolean).join(' · ')) : artigo}</span></span>${cexDir([p.registrar && (f ? cadBtn('desfazer-passo', 'Desmarcar', ` data-v="${k}" aria-label="Desmarcar: ${esc(texto)}"`) : cadBtn('passo', 'Feito', ` data-v="${k}" aria-label="Feito: ${esc(texto)}"`))])}</li>` }
  return imtSec('Prorrogação', `<p class="imt-nota imt-nota-1">${esc(`Decisão: ${CTR_DECISAO[q.decisao].toLowerCase()}`)}${q.por ? `, por ${esc(q.por)} em ${ctrDia(q.em)}` : ''}.${q.motivo ? ` ${esc(q.motivo)}` : ''}</p>${q.decisao === 'prorrogar' ? `<ul class="cad-itens">${Object.entries(CTR_PASSOS).map(linha).join('')}</ul><p class="imt-nota">Passos da Lei 14.133/2021. Por último, o termo assinado antes de ${ctrDia(d.fim)}.</p>` : ''}${p.registrar ? `<p class="ctr-tirar">${ctrLk('Mudar a decisão', 'decidir', d.id)}</p>` : ''}`)
}
function cexDecidirForm(d) {
  const q = d.prorrogacao
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'O que fazer quando vencer', pref: 'cxd', certo: 'Decisão registrada.', campos: [{ k: 'decisao', r: 'Decisão', t: 'escolha', obr: true, ops: Object.entries(CTR_DECISAO).filter(([k]) => !q || k !== q.decisao), dica: 'Ao escolher prorrogar, a ficha mostra os passos que a lei pede.' }, { k: 'motivo', r: q ? 'Por que mudou' : 'Motivo', obr: !!q, largo: true, confere: v => q && v.length < 5 ? 'Explique em poucas palavras.' : '' }],
    gravar: v => ctrRpc('ct_prorrogar', { p_contrato: d.id, p_decisao: v.decisao, p_motivo: v.motivo }), fim: () => ctrReler(d.id) })
}

// ── Encerramento ────────────────────────────────────────────────────
// Contratado, recebido, pago, problemas e meses com falta. Serve antes de encerrar e depois, na ficha.
function cexResumo(d) {
  const m = d.dinheiro, probl = d.ocorrencias.filter(o => o.anulada == null), ruins = d.meses.filter(x => x.situacao !== 'ok')
  return imtDl([['Contratado', d.valor == null ? '' : ctrReais(d.valor)], ['Recebido', m.recebido == null ? '' : ctrReais(m.recebido)], ['Pago', m.pago > 0 || m.sabe_antes ? ctrReais(m.pago) : ''], ['Problemas', probl.length ? esc(`${ctrN(probl.length, 'registrado', 'registrados')}, ${ctrN(probl.filter(o => o.resolvida_em).length, 'resolvido', 'resolvidos')}`) : 'Nenhum'], ['Meses com falta', ruins.length ? esc(ruins.map(x => ctrMes(x.mes)).join(', ')) : ''], ['A empresa', d.avaliacao ? CTR_AVALIA[d.avaliacao] : ''], ['Sobre ela', d.avaliacao_texto ? `<span class="cad-texto">${esc(d.avaliacao_texto)}</span>` : '']])
}
const cexFim = d => cexVivo(d) ? '' : imtSec('Como terminou', cexResumo(d))
function cexEncerrarForm(d) {
  const pend = [d.problemas && ctrN(d.problemas, 'problema em aberto', 'problemas em aberto'), d.meses_falta && ctrN(d.meses_falta, 'mês por conferir', 'meses por conferir'), d.dinheiro.a_pagar > 0 && `${ctrReais(d.dinheiro.a_pagar)} recebidos e não pagos`, d.equipe && d.equipe.pessoas && `${ctrN(d.equipe.pessoas, 'pessoa ligada', 'pessoas ligadas')} a ele no Quadro de pessoal`].filter(Boolean)
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Encerrar o contrato', pref: 'cxf', rotulo: 'Encerrar', certo: 'Contrato encerrado.', antes: `<p class="imt-nota imt-nota-1">Para de avisar e sai da lista do dia a dia. Dá para reabrir.</p>${pend.length ? `<p class="imt-nota imt-nota-1 imt-alerta">Ainda há ${esc(ctrLista(pend))}.</p>` : ''}${cexResumo(d)}`, campos: [
    { k: 'em', r: 'Último dia', t: 'data', obr: true, novo: d.fim && d.fim < ctrHoje() ? d.fim : ctrHoje(), confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : '' }, { k: 'avaliacao', r: 'Como foi a empresa', t: 'escolha', vazio: 'Sem avaliação', ops: Object.entries(CTR_AVALIA) },
    { k: 'motivo', r: 'Por que está encerrando', obr: true, largo: true, ph: 'Acabou o prazo e não foi prorrogado', confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }, { k: 'texto', r: 'Sobre a empresa', t: 'area', linhas: 2, confere: (v, x) => x.avaliacao === 'ruim' && (v || '').length < 10 ? 'Conte o que não foi bem com a empresa.' : '' }],
    gravar: v => ctrRpc('ct_encerrar', { p_id: d.id, p_em: v.em, p_motivo: v.motivo, p_avaliacao: v.avaliacao, p_texto: v.texto }), fim: () => ctrReler(d.id) })
}

// As ações destas partes. ctrAcao (js/contratos-tela.js) junta com as dele.
function cexAcoes(d, v) {
  const r = ctrRpc, prob = d.ocorrencias && (d.ocorrencias.find(o => o.id === v) || d.ocorrencias.filter(o => !o.resolvida_em && o.anulada == null && o.prazo).sort((a, b) => a.prazo.localeCompare(b.prazo))[0]), passo = CTR_PASSOS[v]
  return {
    mes: () => cexMesForm(d, v || d.mes_falta), 'mes-corrigir': () => { const m = d.meses.find(x => x.id === v); cexMesForm(d, m.mes, m) }, 'mes-antigo': () => cexMesForm(d, null, null, ctrMesesAcabados(d, ctrHoje()).filter(m => !d.meses.some(x => x.mes === m))),
    problema: () => cexProblemaForm(d), termo: () => cexTermoForm(d), empenho: () => cexEmpenhoForm(d), pagamento: () => cexPagamentoForm(d), decidir: () => cexDecidirForm(d), encerrar: () => cexEncerrarForm(d), regras: () => cexRegras(),
    resolver: () => cadAbrir({ T: CTR.tela, dentro: true, titulo: `Resolver o problema de ${ctrDia(prob.data)}`, pref: 'cxs', rotulo: 'Resolvido', certo: 'Problema resolvido.', antes: `<p class="imt-nota imt-nota-1 cad-texto">${esc(prob.descricao)}</p>`, campos: [{ k: 'resolvida_em', r: 'Resolvido em', t: 'data', obr: true, novo: ctrHoje(), confere: x => x > ctrHoje() || x < prob.data ? `A data vai de ${ctrDia(prob.data)} até hoje.` : '' }, { k: 'resolucao', r: 'Como foi resolvido', t: 'area', linhas: 2, obr: true, confere: x => x.length < 5 ? 'Explique em poucas palavras.' : '' }], gravar: x => r('ct_ocorrencia_andar', { p_id: prob.id, p: x }), fim: () => ctrReler(d.id) }),
    providencia: () => cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Mudar a providência', pref: 'cxv', certo: 'Providência atualizada.', campos: cexProvidencia(prob), gravar: x => r('ct_ocorrencia_andar', { p_id: prob.id, p: x }), fim: () => ctrReler(d.id) }),
    'reabrir-problema': () => ctrMotivo(d, 'Reabrir o problema', prob.descricao, 'Reabrir', m => r('ct_ocorrencia_andar', { p_id: v, p: { reabrir: m } }), 'Problema reaberto.', { perigo: false }),
    'anular-problema': () => ctrMotivo(d, 'Anular o registro', 'Para o que foi registrado errado. O que foi resolvido deve ser marcado como resolvido.', 'Anular', m => r('ct_ocorrencia_anular', { p_id: v, p_motivo: m }), 'Registro anulado.'),
    'tirar-empenho': () => ctrMotivo(d, 'Tirar o empenho', 'Os pagamentos dele saem deste contrato.', 'Tirar', m => r('ct_empenho_tirar', { p_id: v, p_motivo: m }), 'Empenho tirado.'),
    'anular-pago': () => ctrMotivo(d, 'Anular o pagamento', 'Sai da conta do que foi pago.', 'Anular', m => r('ct_pagamento_anular', { p_id: v, p_motivo: m }), 'Pagamento anulado.', { ph: 'Veio também no SICAF' }),
    'pago-antes': () => cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Quanto já foi pago', pref: 'cxo', certo: 'Anotado.', campos: CEX_PAGO({ obr: true }).map(c => c.k === 'pago_ate' ? { ...c, novo: ctrHoje() } : c), gravar: x => r('ct_salvar', { p_id: d.id, p: x, p_versao: d.versao }), fim: () => ctrReler(d.id) }),
    'anular-termo': () => ctrMotivo(d, `Anular o ${d.termos.find(t => t.id === v).numero}`, 'Prazo, quantidade e valor voltam ao que eram antes dele.', 'Anular', m => r('ct_termo_anular', { p_id: v, p_motivo: m }), 'Termo anulado.'),
    passo: () => cadAbrir({ T: CTR.tela, dentro: true, titulo: passo[0], pref: 'cxq', rotulo: 'Feito', certo: 'Passo cumprido.', campos: [{ k: 'nota', r: 'Onde está', largo: true, ph: 'Cláusula 5ª, ou o número do documento no SEI' }], gravar: x => r('ct_prorroga_passo', { p_contrato: d.id, p_passo: v, p_feito: true, p_nota: x.nota }), fim: () => ctrReler(d.id) }),
    'desfazer-passo': async () => { if (await sigucConfirmar({ titulo: 'Desmarcar este passo?', texto: passo[0] + '.', ok: 'Desmarcar' })) { const x = await r('ct_prorroga_passo', { p_contrato: d.id, p_passo: v, p_feito: false }); if (x.error) toast('Não foi salvo: ' + x.error.message, 'error'); else ctrReler(d.id) } },
  }
}
