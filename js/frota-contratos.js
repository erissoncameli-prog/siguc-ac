// Frota — contratos de combustível e fontes de recurso (aba de Administrar). Prefixo fco. Listas e fichas na peça comum (js/cadastro.js).
// O saldo é debitado pelo banco a cada abastecimento validado. Quando o valor do contrato muda (aditivo), o saldo muda junto, aqui.

const FCO = { contratos: [], fontes: [], gastos: [], T: {}, abas: null }
const FCO_TIPO = { orcamentaria: 'Orçamentária', nao_orcamentaria: 'Não orçamentária' }
const FCO_PENDENCIA = {
  acabou:  { rotulo: 'Vigência terminada', curto: 'Terminados', dica: 'Prorrogar ou encerrar', urgente: true },
  saldo:   { rotulo: 'Saldo no fim', curto: 'Saldo no fim', dica: 'Resta 10% ou menos', urgente: true },
  perto:   { rotulo: 'Termina em 60 dias', curto: 'Terminando' },
  ok:      { rotulo: 'Em vigor' },
  fechado: { rotulo: 'Encerrados' },
}
const FCO_COR = { acabou: 'erro', saldo: 'erro', perto: 'alerta', ok: 'feito', fechado: 'neutro' }

// ── Regras ──────────────────────────────────────────────────────────
const fcoReal = v => Math.round(v * 100) / 100
const fcoFonte = id => FCO.fontes.find(f => f.id === id) || {}
const fcoGastos = c => FCO.gastos.filter(a => a.contrato_id === c.id)
const fcoGasto = c => fcoReal(fcoGastos(c).reduce((s, a) => s + Number(a.valor_final || 0), 0))
const fcoTemSaldo = c => c.valor_global != null && c.saldo_atual != null
function fcoPendencia(c) {
  const dias = frmDias(c.vigencia_fim)
  return !c.ativo ? 'fechado' : dias < 0 ? 'acabou' : fcoTemSaldo(c) && Number(c.saldo_atual) <= Number(c.valor_global) * 0.1 ? 'saldo' : dias <= 60 ? 'perto' : 'ok'
}
const fcoSaldo = c => fcoTemSaldo(c) ? `Saldo ${formatBRL(c.saldo_atual)}` : 'Sem valor global'

const fcoDef = {
  campos: {
    pendencia: { titulo: 'O que fazer', valor: fcoPendencia, opcoes: FCO_PENDENCIA },
    fonte: { titulo: 'Fonte de recurso', valor: c => c.fonte_recurso_id, nome: c => fcoFonte(c.fonte_recurso_id).codigo || 'Fonte não encontrada' },
  },
  texto: c => [c.numero, c.fornecedor, fcoFonte(c.fonte_recurso_id).codigo, fcoFonte(c.fonte_recurso_id).descricao].join(' '),
  antiga: c => !c.ativo,
  ordenar: l => [...l].sort((a, b) => a.vigencia_fim.localeCompare(b.vigencia_fim)),
}
const fcoDefFonte = {
  campos: { situacao: { titulo: 'Situação', valor: f => f.ativo ? 'sim' : 'nao', opcoes: { sim: { rotulo: 'Em uso' }, nao: { rotulo: 'Desativadas' } } }, tipo: { titulo: 'Tipo', valor: f => f.tipo, opcoes: Object.fromEntries(cadPares(FCO_TIPO).map(([k, r]) => [k, { rotulo: r }])) } },
  texto: f => [f.codigo, f.descricao].join(' '),
}

// ── Campos ──────────────────────────────────────────────────────────
const FCO_FIM = { k: 'vigencia_fim', r: 'Fim da vigência', t: 'data', obr: true, confere: (v, x, c) => v < (x.vigencia_inicio || (c && c.vigencia_inicio)) ? 'O fim da vigência vem antes do início.' : '' }
const FCO_CAMPOS = [
  { k: 'numero', r: 'Número', obr: true, ph: '012/2026', ver: false },
  { k: 'fornecedor', r: 'Fornecedor ou posto', obr: true, ph: 'Posto Central', ver: false },
  { k: 'fonte_recurso_id', r: 'Fonte de recurso', t: 'escolha', obr: true, largo: true, ops: () => FCO.fontes.filter(f => f.ativo).map(f => [f.id, `${f.codigo} — ${f.descricao}`]), atual: c => `${fcoFonte(c.fonte_recurso_id).codigo || 'Fonte'} (desativada)` },
  { k: 'vigencia_inicio', r: 'Início da vigência', t: 'data', obr: true }, FCO_FIM,
  { k: 'valor_global', r: 'Valor global (R$)', t: 'numero', min: 0, passo: '0.01', ver: false, dica: 'Se informar, cada abastecimento validado é descontado. Aditivo: escreva o novo total.', confere: v => v != null && v < 0 ? 'O valor não pode ser negativo.' : '' },
  { k: 'observacoes', r: 'Observações', t: 'area' },
]
const FCO_CAMPOS_FONTE = [
  { k: 'codigo', r: 'Código', obr: true, ph: 'FR-2026-01', ver: false },
  { k: 'tipo', r: 'Tipo', t: 'escolha', obr: true, novo: 'orcamentaria', ops: cadPares(FCO_TIPO) },
  { k: 'descricao', r: 'Descrição', obr: true, largo: true, ph: 'Fundo Estadual do Meio Ambiente', ver: false },
]

// ── Início ──────────────────────────────────────────────────────────
async function fcoIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Contratos de Combustível', 'frota-contratos'), 'editar', () => '<div id="cad-falha" role="alert"></div>'
    + imtAbasHTML('fco', 'O que ver', [{ id: 'contratos', rotulo: 'Contratos', icone: 'file-text' }, { id: 'fontes', rotulo: 'Fontes de recurso', icone: 'list' }]))
  if (!p) return
  const T = FCO.T, comum = { acoes: document.getElementById('fco-acoes'), eu: p.usuario.id }
  T.contratos = cadTela({ ...comum, id: 'fcoc', el: document.getElementById('fco-contratos'), chave: 'siguc_frota_contratos_tela', um: 'contrato', varios: 'contratos', buscar: 'Buscar número, posto ou fonte…',
    def: fcoDef, lista: () => FCO.contratos, agrupar: { pendencia: 'O que fazer', fonte: 'Fonte' }, novo: { rotulo: 'Novo contrato', abrir: () => fcoForm() },
    antigas: (n, aberto) => aberto ? 'Esconder os encerrados' : `Ver os encerrados (${n})`,
    linha: c => ({ titulo: c.fornecedor, meta: esc(`${c.numero} · ${fcoFonte(c.fonte_recurso_id).codigo || ''}`), sit: fcoPendencia(c) === 'acabou' ? `Terminou em ${formatData(c.vigencia_fim)}` : `Até ${formatData(c.vigencia_fim)}`, nivel: fcoPendencia(c) === 'saldo' ? 'neutro' : FCO_COR[fcoPendencia(c)], extra: `<span class="imt-${fcoPendencia(c) === 'saldo' ? 'erro' : 'neutro'}">${esc(fcoSaldo(c))}</span>` }),
    cabeca: c => c.numero, titulo: c => c.fornecedor, sub: c => esc(`Contrato ${c.numero} · ${fcoFonte(c.fonte_recurso_id).codigo || ''}`), sit: c => [FCO_PENDENCIA[fcoPendencia(c)].rotulo, FCO_COR[fcoPendencia(c)]],
    passo: fcoPasso, corpo: fcoCorpo, acao: fcoAcao })
  T.fontes = cadTela({ ...comum, id: 'fcof', el: document.getElementById('fco-fontes'), chave: 'siguc_frota_fontes_tela', um: 'fonte', varios: 'fontes', fem: true, buscar: 'Buscar código ou descrição…',
    def: fcoDefFonte, lista: () => FCO.fontes, agrupar: { situacao: 'Situação', tipo: 'Tipo' }, novo: { rotulo: 'Nova fonte', abrir: () => fcoFonteForm() },
    linha: f => ({ titulo: f.descricao, meta: esc(f.codigo), sit: FCO_TIPO[f.tipo], extra: imtQtd(FCO.contratos.filter(c => c.fonte_recurso_id === f.id).length, 'contrato', 'contratos') }),
    cabeca: f => f.codigo, titulo: f => f.descricao, sub: f => esc(`${f.codigo} · ${FCO_TIPO[f.tipo]}`), sit: f => f.ativo ? ['Em uso', 'feito'] : ['Desativada: não aparece em contrato novo', 'neutro'],
    corpo: f => cadFicha(FCO_CAMPOS_FONTE, f, { titulo: 'Fonte', botoes: cadBtn('editar', 'Editar') + cadBtn('ligar', f.ativo ? 'Desativar' : 'Voltar a usar') })
      + imtSec('Contratos', cadLinhas(FCO.contratos.filter(c => c.fonte_recurso_id === f.id).map(c => [esc(c.fornecedor), esc(`${c.numero} · ${fcoSaldo(c)}`), cadBtn('contrato', 'Abrir', ` data-id="${esc(c.id)}" aria-label="Abrir o contrato ${esc(c.numero)}"`)]), 'Nenhum contrato com esta fonte.')),
    acao: async (acao, f, botao) => {
      if (acao === 'editar') fcoFonteForm(f)
      else if (acao === 'contrato') { if (await FCO.abas.ir('contratos')) FCO.T.contratos.abrir(botao.dataset.id) }
      else if (await imtGravar(botao, () => cadTabela('frota_fontes_recurso', f, { ativo: !f.ativo }), f.ativo ? 'Fonte desativada.' : 'Fonte em uso de novo.')) fcoCarregar(f.id)
    } })
  FCO.abas = cadAbas(T)
  const { ver, item } = imtLerEndereco()
  await FCO.abas.ir(ver)
  await fcoCarregar(item)
}

async function fcoCarregar(item) {
  const [co, fo, ga] = await Promise.all([
    db.from('frota_contratos_combustivel').select('*').order('numero'),
    db.from('frota_fontes_recurso').select('*').order('codigo'),
    imtTudo(() => db.from('vw_frota_abastecimentos_detalhe').select('id,contrato_id,data_hora,valor_final,litros_final,veiculo_placa,posto_nome').eq('status', 'validado').order('data_hora', { ascending: false }).order('id')),
  ])
  cadFalhas([[co, 'Os contratos'], [fo, 'As fontes de recurso'], [ga, 'Os abastecimentos']])
  for (const [k, r] of [['contratos', co], ['fontes', fo], ['gastos', ga]]) if (!r.error) FCO[k] = r.data || []
  FCO.semGastos = !!ga.error
  const vivos = FCO.contratos.filter(c => c.ativo), comSaldo = vivos.filter(fcoTemSaldo)
  document.getElementById('fco-frase').textContent = [imtQtd(vivos.length, 'contrato ativo', 'contratos ativos'), comSaldo.length && `${formatBRL(comSaldo.reduce((s, c) => s + Number(c.saldo_atual), 0))} de saldo`, imtQtd(FCO.fontes.filter(f => f.ativo).length, 'fonte em uso', 'fontes em uso')].filter(Boolean).join(' · ')
  imtContar('fco-n-contratos', vivos.filter(c => FCO_PENDENCIA[fcoPendencia(c)].urgente).length, 'Vigência terminada ou saldo no fim')
  for (const [k, T] of Object.entries(FCO.T)) T.desenhar(FCO.abas.atual === k ? item : undefined)
}

// ── Ficha ───────────────────────────────────────────────────────────
function fcoPasso(c) {
  const p = fcoPendencia(c)
  if (p === 'fechado') return { texto: 'Encerrado: não aparece para validar abastecimento.', acao: 'reabrir', rotulo: 'Reabrir o contrato' }
  if (p === 'acabou') return { texto: `A vigência terminou em ${formatData(c.vigencia_fim)}, mas o contrato ainda aparece para validar abastecimento. Prorrogue ou encerre.`, acao: 'prorrogar', rotulo: 'Prorrogar a vigência' }
  if (p === 'saldo') return { texto: `${Number(c.saldo_atual) > 0 ? `Restam ${formatBRL(c.saldo_atual)} de ${formatBRL(c.valor_global)}` : 'O saldo acabou'}. Se houve aditivo, informe o novo valor.`, acao: 'aditivo', rotulo: 'Registrar aditivo' }
  if (p === 'perto') return { texto: `Termina em ${imtQtd(frmDias(c.vigencia_fim), 'dia', 'dias')}.`, acao: 'prorrogar', rotulo: 'Prorrogar a vigência' }
  return null
}
function fcoCorpo(c) {
  const g = fcoGastos(c), gasto = fcoGasto(c), p = fcoPendencia(c), dif = fcoTemSaldo(c) && !FCO.semGastos ? fcoReal(c.valor_global - gasto - c.saldo_atual) : 0
  const usado = c.valor_global > 0 ? Math.min(100, Math.max(0, gasto / c.valor_global * 100)) : null
  return cadFicha(FCO_CAMPOS, c, { titulo: 'Contrato', botoes: cadBtn('editar', 'Editar') + (['acabou', 'perto'].includes(p) || p === 'fechado' ? '' : cadBtn('prorrogar', 'Prorrogar')) + (p === 'saldo' || p === 'fechado' ? '' : cadBtn('aditivo', 'Registrar aditivo')) + (c.ativo ? cadBtn('encerrar', 'Encerrar') : '') })
    + imtSec('Dinheiro', FCO.semGastos ? '<p class="imt-erro imt-nota-1">Os abastecimentos não carregaram. Atualize a página.</p>' : imtDl([['Valor global', c.valor_global != null ? formatBRL(c.valor_global) : 'Não informado'], ['Já gasto', `${formatBRL(gasto)}${usado === null ? '' : ` (${formatNum(usado, 0)}%)`}`], ['Saldo', fcoTemSaldo(c) ? formatBRL(c.saldo_atual) : '']])
      + (usado === null ? '' : `<div class="fco-barra" role="img" aria-label="${formatNum(usado, 0)}% do valor já foi gasto"><span style="width:${usado.toFixed(1)}%"></span></div>`)
      + (dif ? `<p class="imt-nota imt-alerta">O saldo guardado difere em ${formatBRL(Math.abs(dif))} da conta valor menos abastecimentos.</p><div class="imt-docs">${cadBtn('acertar', 'Acertar o saldo')}</div>` : ''))
    + imtSec('Últimos abastecimentos', cadLinhas(g.slice(0, 8).map(a => [`${formatBRL(a.valor_final)} · ${formatNum(a.litros_final, 1)} litros`, esc([imtDataHora(a.data_hora), a.veiculo_placa, a.posto_nome].filter(Boolean).join(' · ')), frmAba('abastecimentos', a.id, 'Abrir')]), 'Nenhum abastecimento validado neste contrato.')
      + (g.length > 8 ? `<p class="imt-nota">Aparecem os 8 mais novos, de ${g.length}.</p>` : ''))
}

// ── Ações ───────────────────────────────────────────────────────────
// Mudou o valor, muda o saldo: o banco só debita, não refaz a conta. A leitura é na hora, e a gravação só vale se ninguém validou no meio.
async function fcoGravar(c, x) {
  const TAB = 'frota_contratos_combustivel'
  if (!c || !('valor_global' in x)) return cadTabela(TAB, c, x)
  const { data: a, error } = await db.from(TAB).select('valor_global,saldo_atual').eq('id', c.id).single()
  if (error) return { error: cadErro(error) }
  const semValor = a.valor_global == null, gasto = semValor || a.saldo_atual == null ? fcoGasto(c) : fcoReal(a.valor_global - a.saldo_atual)
  const saldo = x.valor_global == null ? null : fcoReal(x.valor_global - gasto)
  const q = db.from(TAB).update({ ...x, saldo_atual: saldo }).eq('id', c.id)
  const r = await (a.saldo_atual == null ? q.is('saldo_atual', null) : q.eq('saldo_atual', a.saldo_atual)).select('id')
  if (r.error || !r.data.length) return { error: cadErro(r.error) || 'o saldo mudou agora há pouco. Abra o contrato de novo e repita.' }
  // contrato que ganha valor pela primeira vez: o banco começa pelo valor cheio, sem o que já foi gasto (gatilho frota_inicializar_saldo_contrato)
  return semValor && saldo !== null && gasto ? cadTabela(TAB, c, { saldo_atual: saldo }) : { id: c.id }
}
function fcoForm(c) {
  if (!FCO.fontes.some(f => f.ativo)) { toast('Cadastre primeiro a fonte de recurso.', 'warning'); FCO.abas.ir('fontes'); return }
  cadAbrir({ T: FCO.T.contratos, titulo: c ? 'Editar o contrato' : 'Novo contrato', campos: FCO_CAMPOS, d: c, pref: 'con', certo: c ? 'Contrato atualizado.' : 'Contrato cadastrado.', gravar: x => fcoGravar(c, x), fim: fcoCarregar })
}
async function fcoAcao(acao, c, botao) {
  const comum = { T: FCO.T.contratos, d: c, pref: 'con', gravar: x => fcoGravar(c, x), fim: () => fcoCarregar(c.id) }
  if (acao === 'editar') fcoForm(c)
  else if (acao === 'prorrogar') cadAbrir({ ...comum, titulo: 'Prorrogar a vigência', campos: [{ ...FCO_FIM, r: 'Novo fim da vigência', confere: v => v <= c.vigencia_fim ? `Precisa ser depois de ${formatData(c.vigencia_fim)}.` : '' }], rotulo: 'Prorrogar', certo: 'Vigência prorrogada.' })
  else if (acao === 'aditivo') cadAbrir({ ...comum, titulo: 'Registrar aditivo', campos: [{ ...FCO_CAMPOS.find(f => f.k === 'valor_global'), r: 'Novo valor global (R$)', obr: true, largo: true, dica: `Hoje: ${c.valor_global != null ? formatBRL(c.valor_global) : 'não informado'}. O saldo muda junto.` }], certo: 'Aditivo registrado.' })
  else if (acao === 'encerrar') { if (await sigucConfirmar({ titulo: `Encerrar o contrato ${c.numero}?`, texto: 'Ele deixa de aparecer para validar abastecimento. O histórico continua.', ok: 'Encerrar', perigo: true }) && await imtGravar(botao, () => cadTabela('frota_contratos_combustivel', c, { ativo: false }), 'Contrato encerrado.')) fcoCarregar(c.id) }
  else if (acao === 'reabrir') { if (await imtGravar(botao, () => cadTabela('frota_contratos_combustivel', c, { ativo: true }), 'Contrato reaberto.')) fcoCarregar(c.id) }
  else if (acao === 'acertar') { const certo = fcoReal(c.valor_global - fcoGasto(c)); if (await sigucConfirmar({ titulo: 'Acertar o saldo?', texto: `O saldo passa de ${formatBRL(c.saldo_atual)} para ${formatBRL(certo)}: o valor global menos os abastecimentos validados.`, ok: 'Acertar' }) && await imtGravar(botao, () => cadTabela('frota_contratos_combustivel', c, { saldo_atual: certo }), 'Saldo acertado.')) fcoCarregar(c.id) }
}
function fcoFonteForm(f) {
  cadAbrir({ T: FCO.T.fontes, titulo: f ? 'Editar a fonte' : 'Nova fonte de recurso', campos: FCO_CAMPOS_FONTE, d: f, pref: 'fon', certo: f ? 'Fonte atualizada.' : 'Fonte cadastrada.', gravar: x => cadTabela('frota_fontes_recurso', f, x), fim: fcoCarregar })
}
