// Quadro de pessoal › Contratos: a empresa, os postos, o salário e o custo de cada um, e quem está neles. Só para quem vê todos. Prefixo pec. Banco: migration 481.
// Salário é o que a pessoa recebe da empresa; custo é o que a SEMA paga pelo posto. Os dois são do posto, com data: reajuste é linha nova.

const PEC_SIT = {
  vencido: { rotulo: 'Terminou, com gente', dica: 'Passe a equipe para o novo contrato', urgente: true },
  posto:   { rotulo: 'Sem postos', dica: 'Diga o que o contrato prevê' },
  valor:   { rotulo: 'Falta salário ou custo', curto: 'Falta valor' },
  vaga:    { rotulo: 'Com vaga sem ninguém', curto: 'Com vaga', dica: 'Falta cadastrar, ou o posto está vazio' },
  ok:      { rotulo: 'Completos', curto: 'Completo' },
  fim:     { rotulo: 'Encerrados', curto: 'Encerrado' },
}
const PEC_NIVEL = { vencido: 'erro', posto: 'alerta', valor: 'alerta', vaga: 'info', ok: 'feito', fim: 'neutro' }
const pecFim = c => [c.fim, c.encerrado_em].filter(Boolean).sort()[0] || ''
const pecVivo = c => !(pecFim(c) && pecFim(c) < imtDia())
const pecPostos = c => c.postos.filter(p => p.ativo)
const pecGente = c => c.postos.reduce((t, p) => t + p.gente.length, 0)
const pecPrevistas = c => pecPostos(c).reduce((t, p) => t + p.quantidade, 0)
// Custo de quem está cadastrado. Nulo se alguém está em posto sem custo.
const pecOcupado = c => c.postos.every(p => !p.gente.length || p.custo != null) ? c.postos.reduce((t, p) => t + p.gente.length * (p.custo || 0), 0) : null
const _pecIgual = (a, b) => a != null && b != null && Math.abs(a - b) < 0.05
// Custo do que foi contratado, não de quem está cadastrado. Nulo se algum posto está sem custo: soma pela metade enganaria.
const pecCusto = c => pecPostos(c).length && pecPostos(c).every(p => p.custo != null) ? pecPostos(c).reduce((t, p) => t + p.quantidade * p.custo, 0) : null
function pecSit(c) {
  if (!pecVivo(c)) return pecGente(c) ? 'vencido' : 'fim'
  const l = pecPostos(c)
  return !l.length ? 'posto' : l.some(p => p.salario == null || p.custo == null) ? 'valor' : l.some(p => p.gente.length < p.quantidade) ? 'vaga' : 'ok'
}
const PEC_DEF = {
  campos: { situacao: { titulo: 'Situação', valor: pecSit, opcoes: PEC_SIT }, empresa: { titulo: 'Empresa', valor: c => c.empresa, nome: c => c.empresa }, fonte: { titulo: 'Fonte de recurso', valor: c => c.fonte || '', nome: c => c.fonte, sem: 'Sem fonte informada' } },
  texto: c => [c.empresa, c.numero, c.objeto, c.processo, c.fonte, ...c.postos.flatMap(p => [p.nome, ...p.gente.map(g => g.nome)])].join(' '),
  ordenar: l => [...l].sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR') || a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })),
}
const _pecValor = (k, r, dica) => pesCampoValor(k, r, '', { valor: c => pesDigitado(c[k]), antes: c => c[k] == null ? null : Number(c[k]).toFixed(2), limpa: t => pesValorAte(t, 1e9), ver: false, ph: '', dica })
const PEC_CAMPOS = [
  { k: 'empresa', r: 'Empresa', obr: true, largo: true, sug: () => PES.contratos.map(c => c.empresa) }, { k: 'numero', r: 'Número do contrato', obr: true, ph: '10/2026' },
  { k: 'cnpj', r: 'CNPJ', ph: '00.000.000/0000-00', limpa: s => s.replace(/\D/g, ''), confere: v => v && v.length !== 14 ? 'O CNPJ tem 14 números.' : '', ver: c => esc((c.cnpj || '').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')) },
  { k: 'inicio', r: 'Início', t: 'data' }, { k: 'fim', r: 'Fim da vigência', t: 'data', dica: 'Com os aditivos.', confere: (v, d) => v && d.inicio && v < d.inicio ? 'O fim é antes do início.' : '' },
  { k: 'fonte', r: 'Fonte de recurso', ph: 'Tesouro Estadual', sug: () => PES.contratos.map(c => c.fonte), confere: v => v && v.length > 80 ? 'Use até 80 letras na fonte.' : '' }, { k: 'processo', r: 'Processo' },
  _pecValor('valor_mensal', 'Valor mensal', 'O que está no contrato.'), _pecValor('valor_global', 'Valor global', 'De toda a vigência, com os aditivos.'), { k: 'objeto', r: 'Objeto', t: 'area', linhas: 2 }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 },
]
const PEC_POSTO = p => [
  { k: 'nome', r: 'Posto', obr: true, novo: p ? p.nome : '', ph: 'Servente de limpeza', sug: () => PES.contratos.flatMap(c => c.postos.map(x => x.nome)) }, { k: 'jornada', r: 'Jornada', novo: p ? p.jornada : '', ph: '44 h por semana' },
  { k: 'quantidade', r: 'Quantas pessoas o contrato prevê', t: 'numero', obr: true, min: 1, max: 500, passo: 1, novo: p ? p.quantidade : 1, confere: v => Number.isInteger(v) && v >= 1 && v <= 500 ? '' : 'Use um número de 1 a 500.' },
]
const PEC_VALORES = [
  pesCampoValor('salario', 'Salário', '', { dica: 'O que a pessoa recebe da empresa, por mês.' }), pesCampoValor('custo', 'Custo para a SEMA', '', { dica: 'O que a SEMA paga pelo posto, por mês: salário, encargos, material, tributos e lucro.' }),
  { k: 'desde', r: 'Valem desde', t: 'data', confere: (v, d) => !v && (d.salario || d.custo) ? 'Diga desde quando valem o salário e o custo.' : '' },
]
// O custo inclui o salário: menor que ele quase sempre é troca de campo.
const pecConfere = async x => !(x.salario && x.custo && +x.custo < +x.salario) || await sigucConfirmar({ titulo: 'O custo é menor que o salário', texto: 'O custo para a SEMA costuma ser maior, porque inclui o salário. Os dois estão certos?', ok: 'Estão certos' })

function pecTela(comum, el) {
  const muda = PES.q.cadastra
  return cadTela({ ...comum, id: 'pec', el, chave: 'siguc_pessoal_contratos_tela', um: 'contrato', varios: 'contratos', buscar: 'Buscar empresa, contrato, posto ou pessoa…', vazia: 'Nenhum contrato ainda. Cadastre a empresa, os postos e os valores; depois, ligue cada pessoa ao posto dela.',
    def: PEC_DEF, lista: () => PES.contratos, agrupar: { situacao: 'Situação', empresa: 'Empresa', fonte: 'Fonte de recurso' }, novo: muda ? { rotulo: 'Novo contrato', abrir: () => pecForm() } : null,
    linha: c => ({ titulo: c.empresa, meta: esc(`Contrato ${c.numero}${pecFim(c) ? ` · até ${pesDia(pecFim(c))}` : ''}`), sit: PEC_SIT[pecSit(c)].curto || PEC_SIT[pecSit(c)].rotulo, nivel: PEC_NIVEL[pecSit(c)], extra: esc(`${pecGente(c)} de ${pecPrevistas(c)} pessoas`) }),
    cabeca: c => `Contrato ${c.numero}`, titulo: c => c.empresa, sub: c => esc(`Contrato ${c.numero}`), sit: c => [PEC_SIT[pecSit(c)].rotulo, PEC_NIVEL[pecSit(c)]], passo: pecPasso, corpo: pecCorpo, acao: pecAcao })
}
function pecPasso(c) {
  const k = pecSit(c)
  if (!PES.q.cadastra) return null
  if (k === 'vencido') return { texto: `O contrato terminou em ${pesDia(pecFim(c))} e ainda há ${imtQtd(pecGente(c), 'pessoa', 'pessoas')} nele. Se foi prorrogado, edite o fim da vigência.`, acao: 'trocar', rotulo: 'Passar a equipe para outro contrato' }
  if (k === 'posto') return { texto: 'Cadastre cada posto do contrato, com quantas pessoas prevê, o salário e o custo.', acao: 'posto', rotulo: 'Cadastrar um posto' }
  if (k === 'valor') return { texto: `Falta o salário ou o custo de ${pecPostos(c).filter(p => p.salario == null || p.custo == null).map(p => p.nome).join(', ')}.`, acao: 'valor', rotulo: 'Informar os valores' }
  return null
}
function pecCorpo(c) {
  const muda = PES.q.cadastra, custo = pecCusto(c), ocupado = pecOcupado(c), vivo = pecVivo(c), difere = c.valor_mensal != null && custo != null && !_pecIgual(c.valor_mensal, custo) && !_pecIgual(c.valor_mensal, ocupado)
  const posto = p => {
    const falta = p.quantidade - p.gente.length, id = ` data-id="${esc(p.id)}"`, antigos = p.valores.filter(v => v.anulado || v.desde !== p.valor_desde)
    return `<article class="pec-posto${p.ativo ? '' : ' fora'}"><h5>${esc(p.nome)}${p.jornada ? ` <small>${esc(p.jornada)}</small>` : ''}${p.ativo ? '' : ' <small>desativado</small>'}</h5>
      ${imtDl([['Salário', esc(pesReais(p.salario)) || (p.ativo ? '<span class="imt-erro">Falta informar</span>' : '')], ['Custo para a SEMA', esc(pesReais(p.custo)) || (p.ativo ? '<span class="imt-erro">Falta informar</span>' : '')], ['Valem desde', esc(pesDia(p.valor_desde))]])}
      <p class="pec-conta">${imtQtd(p.gente.length, 'pessoa', 'pessoas')} de ${p.quantidade}${!p.ativo || !vivo ? '' : falta > 0 ? ` · <b class="imt-info">falta ${falta}</b>` : falta < 0 ? ` · <b class="imt-erro">${-falta} a mais que o contrato</b>` : ''}</p>
      ${p.gente.length ? `<ul class="pec-gente">${p.gente.map(g => `<li><button type="button" class="pec-nome" data-imt-acao="pessoa" data-id="${esc(g.id)}">${esc(g.nome)}</button> <small>${esc(pesSiglas(g))}</small></li>`).join('')}</ul>` : ''}
      ${antigos.length ? `<details><summary>Outros valores (${antigos.length})</summary><ul class="pec-antes">${antigos.map(v => `<li${v.anulado ? ' class="fora"' : ''}>${esc(pesDia(v.desde))}: salário ${esc(pesReais(v.salario) || '—')}, custo ${esc(pesReais(v.custo) || '—')}${v.anulado ? ' (corrigido)' : ''}${v.motivo ? `<small>${esc(v.motivo)}</small>` : ''}</li>`).join('')}</ul></details>` : ''}
      ${muda ? `<div class="imt-docs">${p.ativo ? cadBtn('valor', 'Reajuste ou correção', id) + cadBtn('posto', 'Editar', id) + (p.gente.length ? '' : cadBtn('posto-fora', 'Desativar', id)) : cadBtn('posto-volta', 'Reativar', id)}</div>` : ''}</article>`
  }
  return imtSec('Resumo', imtDl([['Pessoas', `${pecGente(c)} de ${pecPrevistas(c)} previstas`], ['Custo por mês', custo == null ? '' : `<b>${esc(pesReais(custo))}</b> <small>somando os postos contratados</small>`], ['De quem está cadastrado', ocupado && !_pecIgual(ocupado, custo) ? esc(pesReais(ocupado)) + ' <small>por mês</small>' : ''],
    ['Valor mensal', c.valor_mensal == null ? '' : `${esc(pesReais(c.valor_mensal))}${difere ? ' <small class="imt-erro">não bate com a soma dos postos: confira</small>' : ''}`], ['Valor global', esc(pesReais(c.valor_global))]]))
    + `<section class="imt-sec"><h4>Postos</h4>${c.postos.length ? [...c.postos].sort((a, b) => b.ativo - a.ativo).map(posto).join('') : '<p class="imt-nota">Nenhum ainda.</p>'}${muda && vivo ? `<div class="imt-docs">${cadBtn('posto', 'Novo posto')}</div>` : ''}</section>`
    + cadFicha(PEC_CAMPOS, c, { titulo: 'Contrato', mais: { Contrato: [['Encerrado em', esc(pesDia(c.encerrado_em))]] }, botoes: muda ? cadBtn('editar', 'Editar') + (pecGente(c) ? cadBtn('trocar', 'Trocou a empresa: passar a equipe') : '') + (c.encerrado_em ? cadBtn('reabrir', 'Não foi encerrado') : vivo ? cadBtn('encerrar', 'Encerrado antes do fim') : '') : '' })
}
function pecForm(c) {
  cadAbrir({ T: PES.T.contratos, titulo: c ? 'Editar contrato' : 'Novo contrato', campos: PEC_CAMPOS, d: c, pref: 'pec', certo: c ? 'Contrato atualizado.' : 'Contrato cadastrado. Agora, os postos.', fim: pesCarregar, gravar: async x => { const r = await pesRpc('pessoal_contrato', { p: { ...x, ...(c ? { id: c.id } : {}) } }); return { id: r.data, error: r.error } } })
}
async function pecAcao(acao, c, botao) {
  const T = PES.T.contratos, id = botao && botao.dataset.id, p = c.postos.find(x => x.id === id), fim = () => pesCarregar(c.id)
  const direto = async (chamada, certo) => { const r = await chamada; if (r.error) { toast('Não foi salvo: ' + r.error.message, 'error'); return } toast(certo, 'success'); fim() }
  if (acao === 'editar') pecForm(c)
  else if (acao === 'pessoa') pesIr('pessoas', id)
  else if (acao === 'posto') {
    cadAbrir({ T, titulo: p ? `Editar: ${p.nome}` : 'Novo posto', dentro: true, pref: 'pos', certo: p ? 'Posto atualizado.' : 'Posto cadastrado.', fim, campos: [...PEC_POSTO(p), ...(p ? [] : PEC_VALORES)], antes: p ? '<p class="imt-nota imt-nota-1">O salário e o custo mudam em Reajuste ou correção.</p>' : '',
      gravar: async x => !p && !(await pecConfere(x)) ? { desistiu: true } : pesRpc('pessoal_posto', { p: { ...x, ...(p ? { id: p.id } : { contrato: c.id }) } }) })
  } else if (acao === 'valor') {
    const q = p || pecPostos(c).find(x => x.salario == null || x.custo == null)
    cadAbrir({ T, titulo: `Salário e custo: ${q.nome}`, dentro: true, pref: 'val', certo: 'Valores guardados. Valem para todos deste posto.', fim,
      antes: `<p class="imt-nota imt-nota-1">Reajuste: diga a nova data, e o valor de hoje fica guardado.${q.valor_desde ? ` Erro de digitação: use a mesma data, ${esc(pesDia(q.valor_desde))}, e diga o motivo.` : ''}</p>`,
      campos: [...PEC_VALORES.map(x => x.k === 'desde' ? { ...x, obr: true, confere: undefined } : { ...x, novo: pesDigitado(q[x.k]) }), { k: 'motivo', r: 'Motivo', largo: true, ph: 'Convenção coletiva de 2026', confere: (v, d) => q.valores.some(z => !z.anulado && z.desde === d.desde) && (v || '').length < 5 ? `Já há um valor desde ${pesDia(d.desde)}. Para corrigir, diga o motivo.` : '' }],
      gravar: async x => !(await pecConfere(x)) ? { desistiu: true } : pesRpc('pessoal_posto_valor', { p: { ...x, posto: q.id } }) })
  } else if (acao === 'posto-fora') direto(pesRpc('pessoal_posto', { p: { id, ativo: false } }), 'Posto desativado.')
  else if (acao === 'posto-volta') direto(pesRpc('pessoal_posto', { p: { id, ativo: true } }), 'Posto reativado.')
  else if (acao === 'reabrir') direto(pesRpc('pessoal_contrato', { p: { id: c.id, encerrado_em: null } }), 'Contrato de volta.')
  else if (acao === 'encerrar') {
    cadAbrir({ T, titulo: 'Encerrado antes do fim', dentro: true, perigo: true, pref: 'enc', certo: 'Contrato encerrado.', fim, antes: pecGente(c) ? `<p>Ainda há ${imtQtd(pecGente(c), 'pessoa', 'pessoas')} nele. Depois de encerrar, passe a equipe para o novo contrato ou registre a saída de cada uma.</p>` : '',
      campos: [{ k: 'encerrado_em', r: 'Último dia', t: 'data', obr: true, novo: imtDia() }], gravar: x => pesRpc('pessoal_contrato', { p: { id: c.id, ...x } }) })
  } else if (acao === 'trocar') pecTrocar(c)
}
// Cada posto com gente pergunta para qual posto do novo contrato vai. Posto de mesmo nome já vem escolhido.
function pecTrocar(c) {
  const outros = PES.contratos.filter(x => x.id !== c.id && pecVivo(x) && pecPostos(x).length), com = c.postos.filter(p => p.gente.length)
  if (!outros.length) { toast('Cadastre antes o novo contrato, com os postos.', 'warning'); return }
  const campos = [{ k: 'para', r: 'Novo contrato', t: 'escolha', obr: true, ops: outros.map(x => [x.id, `${x.empresa}, contrato ${x.numero}`]) }, { k: 'desde', r: 'Primeiro dia no novo contrato', t: 'data', obr: true }]
  for (const x of outros) for (const p of com) {
    const igual = pecPostos(x).find(z => _srvChave(z.nome) === _srvChave(p.nome) && _srvChave(z.jornada || '') === _srvChave(p.jornada || '')) || pecPostos(x).find(z => _srvChave(z.nome) === _srvChave(p.nome))
    campos.push({ k: `p__${x.id}__${p.id}`, r: `${[p.nome, p.jornada].filter(Boolean).join(', ')} (${imtQtd(p.gente.length, 'pessoa', 'pessoas')}) vai para`, t: 'escolha', largo: true, vazio: 'Não passar', novo: igual ? igual.id : '', ops: pecPostos(x).map(z => [z.id, [z.nome, z.jornada].filter(Boolean).join(', ')]), se: ['para', v => v === x.id] })
  }
  const o = { T: PES.T.contratos, titulo: 'Passar a equipe para outro contrato', dentro: true, pref: 'tro', rotulo: 'Passar a equipe', fim: () => pesCarregar(c.id), antes: '<p class="imt-nota imt-nota-1">Cada pessoa ganha um vínculo novo. O de hoje termina na véspera e fica guardado na ficha dela.</p>', campos,
    gravar: async x => { const r = await pesRpc('pessoal_trocar_contrato', { p_de: c.id, p_para: x.para, p_desde: x.desde, p_postos: Object.fromEntries(com.map(p => [p.id, x[`p__${x.para}__${p.id}`]]).filter(([, v]) => v)) }); o.certo = `${imtQtd(r.data, 'pessoa passou', 'pessoas passaram')} para o novo contrato.`; return { error: r.error } } }
  cadAbrir(o)
}

if (typeof module !== 'undefined') module.exports = { pecSit, pecCusto, pecOcupado }
