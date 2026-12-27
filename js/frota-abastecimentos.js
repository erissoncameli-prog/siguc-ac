// Frota — Abastecimentos: conferir o que o motorista registrou no app e dizer qual contrato paga.
// Lista, filtros e detalhe são da peça comum (js/lista-detalhe.js). As regras do cupom estão em js/frota-cupom.js; quem valida e
// rejeita é o banco (migrations 175 e 416).

const FAB = { lista: [], contratos: [], tela: null, abas: null }

const FAB_FONTE = { orcamentaria: 'Orçamentária', nao_orcamentaria: 'Não orçamentária' }
const FAB_COMB = { gasolina: 'Gasolina', etanol: 'Etanol', flex: 'Flex', diesel: 'Diesel', eletrico: 'Elétrico', hibrido: 'Híbrido' }
const FAB_PASSOS = {
  repetido:  { rotulo: 'Cupom repetido', curto: 'Repetidos',    dica: 'A mesma nota em dois', urgente: true },
  validar:   { rotulo: 'Para validar',   curto: 'Para validar', dica: 'Falta dizer o contrato' },
  rejeitado: { rotulo: 'Rejeitados',     curto: 'Rejeitados',   dica: 'O motorista vê o motivo' },
  validado:  { rotulo: 'Validados',      curto: 'Validados' },
}
const fabPasso = a => a.status !== 'pendente' ? a.status : a.cupom_repetido ? 'repetido' : 'validar'
const FAB_SIT = { repetido: ['Cupom repetido', 'erro'], validar: ['Para validar', 'alerta'], rejeitado: ['Rejeitado', 'neutro'], validado: ['Validado', 'feito'] }

const fabDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: fabPasso, opcoes: FAB_PASSOS },
    veiculo: { titulo: 'Veículo', valor: a => a.veiculo_id, nome: frmVeiculo, todos: 'Todos' },
    motorista: { titulo: 'Motorista', valor: a => a.motorista_id, nome: a => a.motorista_nome || 'Sem nome', todos: 'Todos' },
    contrato: { titulo: 'Contrato', valor: a => a.contrato_id, nome: a => a.contrato_numero, sem: 'Sem contrato', todos: 'Todos' },
  },
  texto: a => [a.codigo, a.placa, a.modelo, a.motorista_nome, a.posto_nome, a.contrato_numero, a.cupom_chave ? 'nota ' + fcuDaChave(a.cupom_chave).numero : ''].join(' '),
  antiga: a => a.status !== 'pendente' && Date.now() - Date.parse(a.data_hora) > 30 * 864e5,
  // o que espera há mais tempo vem primeiro; o que já foi resolvido, do mais recente para trás
  ordenar: l => [...l].sort((a, b) => (a.status === 'pendente' && b.status === 'pendente' ? 1 : -1) * (Date.parse(a.data_hora) - Date.parse(b.data_hora))),
}

// Só o que foi validado soma, com o ajuste da mesa quando houver (litros_final e valor_final vêm da view).
function fabSomar(lista, chave) {
  const m = new Map()
  for (const a of lista.filter(x => x.status === 'validado')) {
    const k = `${chave(a)}|${a.combustivel || ''}`, t = m.get(k) || { de: a, litros: 0, valor: 0 }
    t.litros += Number(a.litros_final || 0); t.valor += Number(a.valor_final || 0)
    m.set(k, t)
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor)
}
function fabMes(lista, agora = new Date()) {
  const l = lista.filter(a => { const d = new Date(a.data_hora); return a.status === 'validado' && d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth() })
  return { n: l.length, litros: l.reduce((s, a) => s + Number(a.litros_final || 0), 0), valor: l.reduce((s, a) => s + Number(a.valor_final || 0), 0) }
}

async function fabIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Abastecimentos', 'frota-abastecimentos'), 'editar', () =>
    frmAbasHTML('fab', 'O que ver', [{ id: 'lista', rotulo: 'Abastecimentos', icone: 'fuel' }, { id: 'totais', rotulo: 'Totais por contrato', icone: 'bar-chart' }]))
  if (!p) return
  const T = FAB.tela = imtCriar({
    id: 'fab', ficha: 'fab-ficha', el: document.getElementById('fab-lista'), acoes: document.getElementById('fab-acoes'), chave: 'siguc_frota_abastecimentos_tela', eu: () => p.usuario.id,
    def: fabDef, lista: () => FAB.lista, vaziaInteira: true, agrupar: { passo: 'O que fazer', veiculo: 'Veículo' },
    textos: {
      lista: 'Lista de abastecimentos', buscar: 'Buscar placa, motorista, posto ou nota…', buscarRotulo: 'Buscar abastecimento', detalhe: 'Detalhe do abastecimento', todos: 'Todos',
      semFiltro: 'Nenhum abastecimento com esses filtros.', escolha: 'Escolha um abastecimento na lista.', detalheVazio: '', naoAchou: 'Abastecimento não encontrado.',
      vazia: () => 'Nenhum abastecimento registrado ainda. Eles aparecem aqui quando o motorista lança pelo app.',
      antigas: (n, aberto) => aberto ? 'Esconder os antigos' : `Ver os resolvidos há mais de 30 dias (${n})`,
    },
    topoAcoes: estreita => frmGpsBotao('captura_abastecimento', estreita),
    linha: a => {
      const [sit, nivel] = FAB_SIT[fabPasso(a)]
      return { titulo: frmVeiculo(a), meta: `${esc(a.motorista_nome || 'Sem motorista')} · ${esc(formatDataHora(a.data_hora))}`, sit, nivel, extra: `${formatBRL(a.valor_final)} · ${formatNum(a.litros_final, 1)} L` }
    },
    buscar: id => ({ data: FAB.lista.find(a => a.id === id) || null }),
    cabeca: a => a.codigo || 'Abastecimento', topo: fabTopo, passo: fabProximo, corpo: fabCorpo, acao: fabAcao, aoDesenhar: frotaAssinarFotos,
    clique: ev => { if (ev.target.closest('[data-frm="gps"]')) frmGpsJanela('captura_abastecimento', 'O app guarda onde o veículo estava na hora do abastecimento. Só o setor de transporte vê.', () => T.pintar()) },
    aoAbrir: id => frmEndereco({ item: id }), aoFechar: () => frmEndereco({ item: '' }),
  })
  FAB.abas = frmAbas(document.querySelector('.fade-in'), (id, perguntar) => perguntar ? T.podeDescartar() : T.mostrar(id === 'lista'))
  const q = frmLerEndereco()
  await FAB.abas.ir(q.ver)
  await Promise.all([frmGpsCarregar(), db.from('frota_contratos_combustivel').select('*, frota_fontes_recurso(tipo,codigo,descricao)').eq('ativo', true).order('numero').then(r => { FAB.contratos = r.data || [] })])
  await fabCarregar(q.item)
}

async function fabCarregar(item) {
  const { data, error } = await frmTudo(() => db.from('vw_frota_abastecimentos_detalhe').select('*').order('data_hora', { ascending: false }).order('id'))
  if (error) { FAB.tela.erro(`Os abastecimentos não carregaram: ${esc(error.message)}`); return false }
  FAB.lista = data
  const n = data.filter(a => a.status === 'pendente').length, m = fabMes(data)
  frmContar('fab-n-lista', n, frmQtd(n, 'abastecimento espera', 'abastecimentos esperam') + ' validação')
  document.getElementById('fab-frase').textContent = `Neste mês: ${frmQtd(m.n, 'validado', 'validados')}, ${formatNum(m.litros, 1)} litros, ${formatBRL(m.valor)}.`
  fabTotais()
  FAB.tela.desenhar(item)
  return true
}

// ── Detalhe ─────────────────────────────────────────────────────────
function fabTopo(a) {
  const [sit, nivel] = FAB_SIT[fabPasso(a)]
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(frmVeiculo(a))}</h4>
    <p class="imt-meta">${esc(a.motorista_nome || 'Sem motorista')} · ${esc(formatDataHora(a.data_hora))}</p>
    <p class="imt-det-sit imt-${nivel}">${esc(sit)} · ${formatBRL(a.valor_final)} · ${formatNum(a.litros_final, 2)} L</p></header>`
}
const fabOutros = a => a.cupom_repetido ? FAB.lista.filter(x => x.id !== a.id && x.cupom_chave === a.cupom_chave) : []

function fabProximo(a) {
  const p = fabPasso(a)
  if (p === 'validar') return { texto: 'Confira as fotos com os números e diga qual contrato paga.', acao: 'validar', rotulo: 'Validar' }
  if (p === 'repetido') return { texto: `A mesma nota fiscal está em ${a.cupom_repetido}. Se for o mesmo abastecimento lançado duas vezes, rejeite este.`, acao: 'rejeitar', rotulo: 'Rejeitar este' }
  if (p === 'rejeitado') return { texto: `Rejeitado: ${a.motivo_rejeicao || 'sem motivo escrito'}` }
  return null
}

// O que o QR do cupom contou. A chave é única por nota: em dois abastecimentos, é o mesmo cupom.
function fabNota(a) {
  if (!a.cupom_chave) return ''
  const n = fcuDaChave(a.cupom_chave), link = fcuLinkSefaz(a.cupom_qr)
  return `${fcuOutroMes(n, a.data_hora) ? '<p class="imt-alerta frm-nota-1"><strong>Confira:</strong> a nota é de outro mês.</p>' : ''}
    ${a.cupom_repetido ? `<p class="imt-erro frm-nota-1"><strong>Cupom repetido:</strong> a mesma nota está em ${esc(a.cupom_repetido)}.</p>` : ''}
    ${imtDl([['Número', `${n.numero}, série ${n.serie}`], ['Mês', `${FCU_MES[n.mes - 1]} de ${n.ano}`], ['CNPJ', esc(fcuCnpj(n.cnpj))], ['Chave', `<span class="imt-cod">${esc(a.cupom_chave)}</span>`]])}
    <div class="imt-docs">${link ? `<a class="btn btn-sm btn-secondary" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Abrir a nota na Sefaz</a>` : ''}${fabOutros(a).map(o =>
      `<button type="button" class="btn btn-sm btn-secondary" data-imt-abrir="${esc(o.id)}">Abrir ${esc(o.codigo || 'o outro')}</button>`).join('')}</div>`
}

function fabCorpo(a) {
  const p = fabPasso(a), ajuste = (v, t) => v != null ? ` <span class="imt-meta">(ajustado para ${t})</span>` : ''
  const bt = (acao, r) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}">${r}</button>`
  const outras = { validar: bt('rejeitar', 'Rejeitar'), repetido: bt('validar', 'Validar mesmo assim'), rejeitado: bt('validar', 'Validar') }[p]
  return imtSec('Fotos', frmFotos([['Cupom', a.foto_cupom_url], ['Medidor do veículo', a.foto_hodometro_url]]) || '<p class="imt-nota frm-nota-1">O motorista não enviou fotos.</p>')
    + imtSec('O que o motorista informou', imtDl([
      ['Litros', `${formatNum(a.litros, 2)} L${ajuste(a.litros_ajustado, formatNum(a.litros_ajustado, 2) + ' L')}`],
      ['Preço do litro', formatBRL(a.preco_litro)],
      ['Total', `${formatBRL(a.valor_total)}${ajuste(a.valor_ajustado, formatBRL(a.valor_ajustado))}`],
      [a.medidor === 'horimetro' ? 'Horímetro' : 'Hodômetro', a.medida_no_abastecimento == null ? '' : `${formatNum(a.medida_no_abastecimento, 1)} ${frmUn(a.medidor)}`],
      ['Tanque cheio', a.tanque_cheio ? 'Sim' : 'Não'], ['Posto', esc(a.posto_nome || '')], ['Lugar', frmMapa(a.lat, a.lng)], ['Em viagem', a.viagem_id ? 'Sim' : ''], ['Observação', esc(a.observacoes_motorista || '')],
    ]))
    + imtSec('Nota fiscal', fabNota(a))
    + imtSec('Quem paga', imtDl([['Contrato', a.contrato_numero ? esc([a.contrato_numero, a.contrato_fornecedor].filter(Boolean).join(' · ')) : ''], ['Fonte', a.fonte_codigo ? esc(`${FAB_FONTE[a.fonte_tipo] || ''} · ${a.fonte_codigo} · ${a.fonte_descricao || ''}`) : ''], ['Validado em', a.validado_em && a.status === 'validado' ? esc(formatDataHora(a.validado_em)) : '']]))
    + (outras ? imtSec('Outras ações', `<div class="imt-docs frm-nota-1">${outras}</div>`) : '')
}

// ── Ações ───────────────────────────────────────────────────────────
function fabFonteTexto(id) {
  const c = FAB.contratos.find(x => x.id === id), f = c && c.frota_fontes_recurso
  return f ? `Fonte: ${FAB_FONTE[f.tipo] || ''} · ${f.codigo || ''} · ${f.descricao || ''}` : ''
}
function fabAcao(acao, a) {
  const T = FAB.tela
  if (acao === 'rejeitar') {
    const j = T.formulario('Rejeitar', `${frmRot('fab-motivo', 'Motivo')}<textarea class="form-control" id="fab-motivo" rows="3"></textarea><p class="imt-nota">O motorista lê este motivo no app e pode lançar de novo.</p>`, 'Rejeitar', true)
    j.ok.addEventListener('click', async () => {
      const m = j.el.querySelector('#fab-motivo')
      if (!m.value.trim()) { toast('Escreva o motivo.', 'warning'); m.focus(); return }
      fabConcluir(a, j, () => db.rpc('frota_rejeitar_abastecimento', { p_id: a.id, p_motivo: m.value.trim() }), 'Abastecimento rejeitado.')
    })
    return
  }
  const escolhido = a.contrato_id || (FAB.contratos.length === 1 ? FAB.contratos[0].id : '')
  const j = T.formulario('Validar', `${frmRot('fab-contrato', 'Contrato que paga')}<select class="form-control" id="fab-contrato"><option value="">Escolha…</option>${FAB.contratos.map(c => `<option value="${esc(c.id)}"${c.id === escolhido ? ' selected' : ''}>${esc(c.numero)} · ${esc(c.fornecedor)}</option>`).join('')}</select>
    <p class="imt-nota" id="fab-fonte">${esc(fabFonteTexto(escolhido))}</p>
    <div class="imt-2col"><div>${frmRot('fab-litros', 'Litros certos', true)}<input class="form-control" id="fab-litros" type="number" min="0" step="0.01" value="${a.litros_ajustado ?? ''}"></div>
      <div>${frmRot('fab-valor', 'Total certo, em R$', true)}<input class="form-control" id="fab-valor" type="number" min="0" step="0.01" value="${a.valor_ajustado ?? ''}"></div></div>
    <p class="imt-nota">Preencha só se o cupom mostrar outro número. O que o motorista informou continua guardado.</p>`, 'Validar')
  const sel = j.el.querySelector('#fab-contrato')
  sel.addEventListener('change', () => { j.el.querySelector('#fab-fonte').textContent = fabFonteTexto(sel.value) })
  j.ok.addEventListener('click', async () => {
    if (!sel.value) { toast('Escolha o contrato.', 'warning'); sel.focus(); return }
    if (a.cupom_repetido && !await sigucConfirmar({ titulo: 'Validar com cupom repetido?', perigo: true, ok: 'Validar mesmo assim',
      texto: `A mesma nota fiscal está em ${a.cupom_repetido}. Validando os dois, o contrato paga duas vezes.\n\nSe for um lançamento em dobro, volte e use Rejeitar.` })) return
    fabConcluir(a, j, () => db.rpc('frota_validar_abastecimento', { p_id: a.id, p_contrato_id: sel.value, p_litros_ajust: frmNum(j.el.querySelector('#fab-litros').value), p_valor_ajust: frmNum(j.el.querySelector('#fab-valor').value) }), 'Abastecimento validado.')
  })
}
// Resolvido um, abre o seguinte da fila.
async function fabConcluir(a, j, chamada, certo) {
  if (!await frmGravar(j.ok, chamada, certo)) return
  const proximo = frmSeguinte(FAB.tela, a.id)
  j.fechar()
  await fabCarregar(proximo)
}

// ── Totais ──────────────────────────────────────────────────────────
function fabTotais() {
  const nums = t => `<td class="frm-num">${formatNum(t.litros, 2)} L</td><td class="frm-num">${formatBRL(t.valor)}</td>`
  const comb = a => `<td>${esc(FAB_COMB[a.combustivel] || '—')}</td>`
  const tabela = (id, titulo, cab, linhas) => `<section class="card frm-bloco"><h3 class="frm-tab-tit">${titulo}</h3><div class="table-wrap"><table id="${id}"><thead><tr>${cab.map((c, i) => `<th${i > cab.length - 3 ? ' class="frm-num"' : ''}>${c}</th>`).join('')}</tr></thead>
    <tbody>${linhas.length ? linhas.join('') : `<tr><td colspan="${cab.length}" class="frm-vazio">Nenhum abastecimento validado ainda.</td></tr>`}</tbody></table></div></section>`
  document.getElementById('fab-totais').innerHTML = '<p class="frm-sub frm-mb8">Tudo o que já foi validado, desde o começo. Com ajuste, vale o número ajustado.</p>'
    + tabela('fab-t-contratos', 'Por contrato', ['Contrato', 'Fornecedor', 'Fonte', 'Combustível', 'Litros', 'Valor'], fabSomar(FAB.lista, a => a.contrato_id).map(t =>
      `<tr><td>${esc(t.de.contrato_numero || '—')}</td><td>${esc(t.de.contrato_fornecedor || '—')}</td><td>${esc([FAB_FONTE[t.de.fonte_tipo], t.de.fonte_codigo].filter(Boolean).join(' · ') || '—')}</td>${comb(t.de)}${nums(t)}</tr>`))
    + tabela('fab-t-fontes', 'Por fonte de recurso', ['Fonte', 'Tipo', 'Combustível', 'Litros', 'Valor'], fabSomar(FAB.lista, a => a.fonte_codigo).map(t =>
      `<tr><td>${esc(t.de.fonte_descricao || '—')}</td><td>${esc(FAB_FONTE[t.de.fonte_tipo] || '—')}</td>${comb(t.de)}${nums(t)}</tr>`))
}

if (typeof module !== 'undefined') module.exports = { fabPasso, fabDef, fabSomar, fabMes }
