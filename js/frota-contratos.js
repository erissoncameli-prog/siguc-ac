// Frota — contratos de combustível e fontes de recurso (aba de Administrar). Prefixo fco. Listas e fichas na peça comum (js/cadastro.js).
// Desde a migration 487 é o MESMO contrato de Contratos (contratos.html), com o mesmo id. Aqui ficam a fonte de recurso, as observações e os abastecimentos; prazo, valor e encerramento, depois do
// primeiro uso, mudam lá, pelo termo. O saldo é conta do banco: valor, menos o gasto antes, menos os abastecimentos validados.

const FCO = { contratos: [], fontes: [], gastos: [], T: {}, abas: null }
const FCO_TIPO = { orcamentaria: 'Orçamentária', nao_orcamentaria: 'Não orçamentária' }
const FCO_PENDENCIA = {
  acabou:  { rotulo: 'Vigência terminada', curto: 'Terminados', dica: 'Registrar o termo ou encerrar', urgente: true },
  saldo:   { rotulo: 'Saldo no fim', curto: 'Saldo no fim', dica: 'Resta 10% ou menos', urgente: true },
  falta:   { rotulo: 'Falta completar', curto: 'Falta completar', dica: 'Fonte de recurso, valor ou gasto anterior' },
  perto:   { rotulo: 'Termina em 60 dias', curto: 'Terminando' },
  ok:      { rotulo: 'Em vigor' },
  fechado: { rotulo: 'Encerrados' },
}
const FCO_COR = { acabou: 'erro', saldo: 'erro', falta: 'alerta', perto: 'alerta', ok: 'feito', fechado: 'neutro' }

// ── Regras ──────────────────────────────────────────────────────────
const fcoFonte = id => FCO.fontes.find(f => f.id === id) || {}
const fcoGastos = c => FCO.gastos.filter(a => a.contrato_id === c.id)
const fcoGasto = c => Math.round(fcoGastos(c).reduce((s, a) => s + Number(a.valor_final || 0), 0) * 100) / 100
const fcoEmUso = c => fcoGastos(c).length > 0
// O que ninguém informou ainda, em palavras
const fcoFalta = c => [!c.fonte_recurso_id && 'a fonte de recurso', c.valor_global == null && 'o valor do contrato', c.valor_global != null && c.usado_antes == null && 'quanto já tinha sido gasto antes'].filter(Boolean)
const fcoTemSaldo = c => c.valor_global != null && c.saldo_atual != null
function fcoPendencia(c) {
  const dias = frmDias(c.vigencia_fim)
  return !c.ativo ? 'fechado' : dias < 0 ? 'acabou' : fcoTemSaldo(c) && Number(c.saldo_atual) <= Number(c.valor_global) * 0.1 ? 'saldo' : fcoFalta(c).length ? 'falta' : dias <= 60 ? 'perto' : 'ok'
}
const fcoSaldo = c => fcoTemSaldo(c) ? `Saldo ${formatBRL(c.saldo_atual)}` : 'Sem valor informado'
const fcoContrato = (c, rotulo, classe) => `<a class="${classe || 'btn btn-sm btn-secondary'}" target="_top" href="contratos.html?item=${encodeURIComponent(c.id)}">${esc(rotulo)}</a>`

const fcoDef = {
  campos: {
    pendencia: { titulo: 'O que fazer', valor: fcoPendencia, opcoes: FCO_PENDENCIA },
    fonte: { titulo: 'Fonte de recurso', valor: c => c.fonte_recurso_id, nome: c => fcoFonte(c.fonte_recurso_id).codigo || 'Fonte não encontrada', sem: 'Sem fonte' },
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
const fcoTrava = c => c && fcoEmUso(c) ? 'Já há abastecimento validado: muda pelo termo, em Contratos.' : ''
const FCO_FIM = { k: 'vigencia_fim', r: 'Fim da vigência', t: 'data', obr: true, trava: fcoTrava, confere: (v, x, c) => v < (x.vigencia_inicio || (c && c.vigencia_inicio)) ? 'O fim da vigência vem antes do início.' : '' }
const FCO_CAMPOS = [
  { k: 'numero', r: 'Número', obr: true, ph: '012/2026', ver: false },
  { k: 'fornecedor', r: 'Fornecedor ou posto', obr: true, ph: 'Posto Central', ver: false },
  { k: 'fonte_recurso_id', r: 'Fonte de recurso', t: 'escolha', obr: true, largo: true, ops: () => FCO.fontes.filter(f => f.ativo).map(f => [f.id, `${f.codigo} — ${f.descricao}`]), atual: c => `${fcoFonte(c.fonte_recurso_id).codigo || 'Fonte'} (desativada)` },
  { k: 'vigencia_inicio', r: 'Início da vigência', t: 'data', obr: true, trava: fcoTrava }, FCO_FIM,
  { k: 'valor_global', r: 'Valor do contrato (R$)', t: 'numero', min: 0, passo: '0.01', ver: false, trava: c => c && c.valor_global != null ? fcoTrava(c) : '', dica: 'Cada abastecimento validado é descontado dele.', confere: v => v != null && v < 0 ? 'O valor não pode ser negativo.' : '' },
  { k: 'usado_antes', r: 'Já gasto antes de entrar no Sigabio (R$)', t: 'numero', min: 0, passo: '0.01', ver: false, trava: c => c && c.usado_antes != null ? 'Já informado. Para corrigir, peça a quem cuida dos contratos.' : '', dica: 'Se o contrato já estava em uso. Se não havia gasto, escreva 0.', confere: (v, x, c) => v != null && v > (x.valor_global ?? (c && c.valor_global) ?? Infinity) ? 'Passa do valor do contrato.' : '' },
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
    linha: c => ({ titulo: c.fornecedor, meta: esc([c.numero, fcoFonte(c.fonte_recurso_id).codigo || 'sem fonte'].join(' · ')), sit: fcoPendencia(c) === 'acabou' ? `Terminou em ${formatData(c.vigencia_fim)}` : `Até ${formatData(c.vigencia_fim)}`, nivel: fcoPendencia(c) === 'saldo' ? 'neutro' : FCO_COR[fcoPendencia(c)], extra: `<span class="imt-${fcoPendencia(c) === 'saldo' ? 'erro' : 'neutro'}">${esc(fcoSaldo(c))}</span>` }),
    cabeca: c => c.numero, titulo: c => c.fornecedor, sub: c => esc(['Contrato ' + c.numero, fcoFonte(c.fonte_recurso_id).codigo || 'sem fonte de recurso'].join(' · ')), sit: c => [FCO_PENDENCIA[fcoPendencia(c)].rotulo, FCO_COR[fcoPendencia(c)]],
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
  const p = fcoPendencia(c), la = { acao: 'contrato', rotulo: 'Abrir em Contratos' }
  if (p === 'fechado') return { texto: 'Encerrado: não aparece para validar abastecimento.' }
  if (p === 'acabou') return { texto: `A vigência terminou em ${formatData(c.vigencia_fim)}, mas o contrato ainda aparece para validar abastecimento. Registre o termo ou encerre, em Contratos.`, ...la }
  if (p === 'saldo') return { texto: `${Number(c.saldo_atual) > 0 ? `Restam ${formatBRL(c.saldo_atual)} de ${formatBRL(c.valor_global)}` : 'O saldo acabou'}. Se houve aditivo, registre o termo em Contratos.`, ...la }
  if (p === 'falta') { const f = fcoFalta(c); return { texto: `Falta dizer ${f.length > 1 ? `${f.slice(0, -1).join(', ')} e ${f[f.length - 1]}` : f[0]}.`, acao: 'editar', rotulo: 'Completar' } }
  if (p === 'perto') return { texto: `Termina em ${imtQtd(frmDias(c.vigencia_fim), 'dia', 'dias')}. A prorrogação é em Contratos.`, ...la }
  return null
}
function fcoCorpo(c) {
  const g = fcoGastos(c), gasto = fcoGasto(c), antes = Number(c.usado_antes || 0), usado = c.valor_global > 0 ? Math.min(100, Math.max(0, (gasto + antes) / c.valor_global * 100)) : null
  return cadFicha(FCO_CAMPOS, c, { titulo: 'Contrato', botoes: (fcoPendencia(c) === 'falta' ? '' : cadBtn('editar', 'Editar')) + (((fcoPasso(c) || {}).acao) === 'contrato' ? '' : fcoContrato(c, 'Abrir em Contratos')) })
    + imtSec('Dinheiro', FCO.semGastos ? '<p class="imt-erro imt-nota-1">Os abastecimentos não carregaram. Atualize a página.</p>' : imtDl([['Valor do contrato', c.valor_global != null ? formatBRL(c.valor_global) : 'Não informado'], ['Gasto antes', c.usado_antes == null ? '' : formatBRL(antes)], ['Abastecimentos', formatBRL(gasto)], ['Saldo', fcoTemSaldo(c) ? `${formatBRL(c.saldo_atual)}${c.usado_antes == null ? ', no máximo' : ''}` : '']])
      + (usado === null ? '' : `<div class="fco-barra" role="img" aria-label="${formatNum(usado, 0)}% do valor já foi gasto"><span style="width:${usado.toFixed(1)}%"></span></div>`))
    + imtSec('Últimos abastecimentos', cadLinhas(g.slice(0, 8).map(a => [`${formatBRL(a.valor_final)} · ${formatNum(a.litros_final, 1)} litros`, esc([imtDataHora(a.data_hora), a.veiculo_placa, a.posto_nome].filter(Boolean).join(' · ')), frmAba('abastecimentos', a.id, 'Abrir')]), 'Nenhum abastecimento validado neste contrato.')
      + (g.length > 8 ? `<p class="imt-nota">Aparecem os 8 mais novos, de ${g.length}.</p>` : ''))
}

// ── Ações ───────────────────────────────────────────────────────────
// Usado também pelo roteiro de Primeiros cadastros. O banco leva a mudança para Contratos e recalcula o saldo.
async function fcoGravar(c, x) {
  if (!c && x.usado_antes == null) { x = { ...x }; delete x.usado_antes }   // não informado é não informado: nada a mandar
  const r = await cadTabela('frota_contratos_combustivel', c, x)
  return r.error ? { ...r, error: { message: String(r.error.message).replace(/^(frota|contratos):\s*/, '') } } : r
}
function fcoForm(c) {
  if (!FCO.fontes.some(f => f.ativo)) { toast('Cadastre primeiro a fonte de recurso.', 'warning'); FCO.abas.ir('fontes'); return }
  cadAbrir({ T: FCO.T.contratos, titulo: c ? 'Editar o contrato' : 'Novo contrato', campos: FCO_CAMPOS, d: c, pref: 'con', certo: c ? 'Contrato atualizado.' : 'Contrato cadastrado. Ele também aparece em Contratos.', gravar: x => fcoGravar(c, x), fim: fcoCarregar })
}
function fcoAcao(acao, c) {
  if (acao === 'editar') fcoForm(c)
  else if (acao === 'contrato') window.top.location.href = `contratos.html?item=${encodeURIComponent(c.id)}`
}
function fcoFonteForm(f) {
  cadAbrir({ T: FCO.T.fontes, titulo: f ? 'Editar a fonte' : 'Nova fonte de recurso', campos: FCO_CAMPOS_FONTE, d: f, pref: 'fon', certo: f ? 'Fonte atualizada.' : 'Fonte cadastrada.', gravar: x => cadTabela('frota_fontes_recurso', f, x), fim: fcoCarregar })
}
