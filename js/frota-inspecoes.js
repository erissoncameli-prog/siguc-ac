// Frota — conferências do veículo feitas no app e a lista do que o motorista confere (aba de Administrar). Prefixo fis.
// Listas e fichas na peça comum (js/cadastro.js).

const FIS = { feitas: [], itens: [], T: {}, abas: null, edita: false }
const FIS_TIPO = { carro: 'Carro', caminhonete: 'Caminhonete', van: 'Van', onibus: 'Ônibus', caminhao: 'Caminhão', motocicleta: 'Motocicleta', quadriciclo: 'Quadriciclo', embarcacao: 'Embarcação', outro: 'Outro' }
const FIS_MOMENTO = { saida: 'Saída', chegada: 'Chegada' }
const FIS_QUANDO = { saida: 'Só na saída', ambos: 'Na saída e na chegada', chegada: 'Só na chegada' }
const FIS_RESULTADO = {
  critico: { rotulo: 'Problema em item crítico', curto: 'Críticos', dica: 'Põe alguém em risco', urgente: true },
  problema: { rotulo: 'Com problema', curto: 'Com problema' },
  certo: { rotulo: 'Tudo certo' },
}
const fisResultado = i => i.criticos_reprovados > 0 ? 'critico' : i.itens_reprovados > 0 ? 'problema' : 'certo'
const FIS_COR = { critico: 'erro', problema: 'alerta', certo: 'feito' }
const fisQuando = i => i.na_saida && i.na_chegada ? 'ambos' : i.na_chegada ? 'chegada' : 'saida'
const fisCarro = i => [i.veiculo_modelo, i.veiculo_placa].filter(Boolean).join(' · ') || 'Veículo não encontrado'
const FIS_DIAS = 30

const fisDef = {
  campos: {
    resultado: { titulo: 'Resultado', valor: fisResultado, opcoes: FIS_RESULTADO },
    momento: { titulo: 'Quando', valor: i => i.momento, opcoes: { saida: { rotulo: 'Na saída' }, chegada: { rotulo: 'Na chegada' } } },
    veiculo: { titulo: 'Veículo', valor: i => i.veiculo_id, nome: fisCarro, todos: 'Todos' },
    motorista: { titulo: 'Motorista', valor: i => i.motorista_id, nome: i => i.motorista_nome || 'Não encontrado', todos: 'Todos' },
  },
  texto: i => [fisCarro(i), i.motorista_nome, i.viagem_destino, i.observacoes].join(' '),
  antiga: i => frmDias(imtDia(new Date(i.data_hora))) < -FIS_DIAS,
  ordenar: l => [...l].sort((a, b) => b.data_hora.localeCompare(a.data_hora)),
}
const fisDefItem = {
  campos: {
    quando: { titulo: 'Quando aparece', valor: fisQuando, opcoes: Object.fromEntries(cadPares(FIS_QUANDO).map(([k, r]) => [k, { rotulo: r }])) },
    tipo: { titulo: 'Tipo de veículo', valor: i => i.tipos_veiculo && i.tipos_veiculo.length ? i.tipos_veiculo : Object.keys(FIS_TIPO), nome: (i, v) => FIS_TIPO[v] || v, todos: 'Todos' },
  },
  marcas: { critico: { rotulo: 'Só os críticos', vale: i => i.critico } },
  texto: i => [i.item, i.descricao].join(' '),
  antiga: i => !i.ativo,
  ordenar: l => [...l].sort((a, b) => a.ordem - b.ordem || a.item.localeCompare(b.item, 'pt-BR')),
}
const FIS_CAMPOS = [
  { k: 'item', r: 'O que conferir', obr: true, largo: true, ver: false, ph: 'Pneus e estepe' },
  { k: 'descricao', r: 'Como conferir', largo: true, ph: 'Calibragem, sulco e estepe no lugar' },
  { k: 'quando', r: 'Quando aparece', t: 'escolha', obr: true, valor: fisQuando, novo: 'saida', ops: cadPares(FIS_QUANDO) },
  { k: 'ordem', r: 'Posição na lista', t: 'numero', obr: true, min: 1, max: 999, passo: 1, novo: 100, dica: 'Número menor aparece antes.', confere: v => Number.isInteger(v) && v >= 1 && v <= 999 ? '' : 'A posição vai de 1 a 999.' },
  { k: 'tipos_veiculo', r: 'Para quais veículos', t: 'marcas', ops: cadPares(FIS_TIPO), dica: 'Nenhum marcado: vale para todos.', ver: i => esc(i.tipos_veiculo && i.tipos_veiculo.length ? i.tipos_veiculo.map(t => FIS_TIPO[t] || t).join(', ') : 'Todos') },
  { k: 'critico', r: 'Item crítico', t: 'sim', largo: true, dica: 'Marque se o problema põe alguém em risco, como freio. A gestão é avisada em destaque.' },
]

async function fisIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Inspeções', 'frota-inspecoes'), 'ver', () => '<div id="cad-falha" role="alert"></div>'
    + imtAbasHTML('fis', 'O que ver', [{ id: 'feitas', rotulo: 'Conferências feitas', icone: 'clipboard' }, { id: 'itens', rotulo: 'O que o motorista confere', icone: 'list' }]))
  if (!p) return
  FIS.edita = p.edita
  const T = FIS.T, comum = { acoes: document.getElementById('fis-acoes'), eu: p.usuario.id }
  T.feitas = cadTela({ ...comum, id: 'fisf', el: document.getElementById('fis-feitas'), chave: 'siguc_frota_inspecoes_tela', um: 'conferência', varios: 'conferências', fem: true, buscar: 'Buscar veículo, motorista ou destino…',
    vazia: 'Nenhuma conferência feita ainda. Ela chega do app quando o motorista registra a saída ou a chegada.', antigas: (n, aberto) => aberto ? 'Esconder as mais antigas' : `Ver as de mais de ${FIS_DIAS} dias (${n})`,
    def: fisDef, lista: () => FIS.feitas, agrupar: { resultado: 'Resultado', veiculo: 'Veículo' },
    linha: i => ({ titulo: fisCarro(i), meta: esc([i.motorista_nome, FIS_MOMENTO[i.momento]].filter(Boolean).join(' · ')), sit: imtDataHora(i.data_hora), extra: `<span class="imt-${FIS_COR[fisResultado(i)]}">${i.itens_reprovados > 0 ? imtQtd(i.itens_reprovados, 'problema', 'problemas') : 'Tudo certo'}</span>` }),
    completar: fisCompletar, cabeca: i => `${FIS_MOMENTO[i.momento]} de ${new Date(i.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`, titulo: fisCarro, sub: i => esc([i.motorista_nome, imtDataHora(i.data_hora)].filter(Boolean).join(' · ')),
    sit: i => [`${FIS_RESULTADO[fisResultado(i)].rotulo}${i.itens_reprovados > 0 ? `: ${i.itens_reprovados} de ${i.total_itens}` : ''}`, FIS_COR[fisResultado(i)]], passo: fisPasso, corpo: fisCorpo, acao: () => {} })
  T.itens = cadTela({ ...comum, id: 'fisi', el: document.getElementById('fis-itens'), chave: 'siguc_frota_checklist_tela', um: 'item', varios: 'itens', buscar: 'Buscar item…',
    def: fisDefItem, lista: () => FIS.itens, agrupar: { quando: 'Quando aparece' }, novo: p.edita ? { rotulo: 'Novo item', abrir: () => fisForm() } : null,
    pe: () => '<div class="imt-pe-texto"><p>É a lista que o motorista vê no app. O aparelho recebe a mudança quando abre com internet.</p></div>', antigas: (n, aberto) => aberto ? 'Esconder os desativados' : `Ver os desativados (${n})`,
    linha: i => ({ titulo: i.item, meta: esc(i.descricao || ''), sit: i.ativo ? (i.critico ? 'Crítico' : 'Comum') : 'Desativado', nivel: i.ativo && i.critico ? 'erro' : 'neutro', extra: esc(!i.tipos_veiculo || !i.tipos_veiculo.length ? 'Todos os veículos' : i.tipos_veiculo.length === 1 ? FIS_TIPO[i.tipos_veiculo[0]] : `${i.tipos_veiculo.length} tipos de veículo`) }),
    titulo: i => i.item, sub: i => esc(FIS_QUANDO[fisQuando(i)]), sit: i => !i.ativo ? ['Desativado: não aparece no app', 'neutro'] : i.critico ? ['Item crítico', 'erro'] : ['Aparece no app', 'feito'],
    corpo: i => cadFicha(FIS_CAMPOS, i, { titulo: 'Item', botoes: FIS.edita ? cadBtn('editar', 'Editar') + cadBtn('ligar', i.ativo ? 'Desativar' : 'Voltar a usar') : '' }),
    acao: async (acao, i, botao) => { if (acao === 'editar') fisForm(i); else if (await imtGravar(botao, () => cadTabela('frota_checklist_itens', i, { ativo: !i.ativo }), i.ativo ? 'Item desativado.' : 'Item de volta ao app.')) fisCarregar(i.id) } })
  FIS.abas = cadAbas(T)
  const { ver, item } = imtLerEndereco()
  await FIS.abas.ir(ver)
  await fisCarregar(item)
}
async function fisCarregar(item) {
  const [fe, it] = await Promise.all([imtTudo(() => db.from('vw_frota_inspecoes').select('*').order('data_hora', { ascending: false }).order('id')), db.from('frota_checklist_itens').select('*').order('ordem')])
  cadFalhas([[fe, 'As conferências'], [it, 'Os itens']])
  if (!fe.error) FIS.feitas = fe.data || []
  if (!it.error) FIS.itens = it.data || []
  const novas = FIS.feitas.filter(i => !fisDef.antiga(i)), ruins = novas.filter(i => i.itens_reprovados > 0).length
  document.getElementById('fis-frase').textContent = [novas.length ? `${imtQtd(novas.length, 'conferência', 'conferências')} em ${FIS_DIAS} dias` : '', ruins ? `${ruins} com problema` : '', imtQtd(FIS.itens.filter(i => i.ativo).length, 'item na lista', 'itens na lista')].filter(Boolean).join(' · ')
  imtContar('fis-n-feitas', novas.filter(i => i.criticos_reprovados > 0).length, 'Com problema em item crítico')
  for (const [k, T] of Object.entries(FIS.T)) T.desenhar(FIS.abas.atual === k ? item : undefined)
}
async function fisCompletar(i) {
  const [it, co] = await Promise.all([
    db.from('frota_inspecao_itens').select('*').eq('inspecao_id', i.id).order('ordem'),
    i.comunicado_id ? db.from('vw_frota_comunicados_manutencao').select('id,status,os_id,motivo_descarte').eq('id', i.comunicado_id).maybeSingle() : { data: null },
  ])
  return it.error ? { error: it.error } : { data: { ...i, itens: it.data, aviso: co.data } }
}
function fisPasso(i) {
  const a = i.aviso
  if (!a) return null
  if (a.status === 'pendente') return { texto: 'O problema virou um defeito comunicado e espera resposta em Manutenção.', html: frmAba('manutencao', 'd:' + a.id, 'Abrir o defeito em Manutenção', 'btn imt-btn-ouro') }
  if (a.os_id) return { texto: 'O problema já virou ordem de serviço.', html: frmAba('manutencao', 'o:' + a.os_id, 'Ver a ordem de serviço') }
  return { texto: a.status === 'descartado' ? `O aviso foi descartado em Manutenção${a.motivo_descarte ? `: ${a.motivo_descarte}` : ''}.` : 'O aviso já foi tratado em Manutenção.' }
}
function fisCorpo(i) {
  const ruins = i.itens.filter(x => !x.conforme), bons = i.itens.filter(x => x.conforme), nome = x => esc(x.item_nome) + (x.critico ? ' <span class="imt-erro">(crítico)</span>' : '')
  return (ruins.length ? imtSec('Com problema', cadLinhas(ruins.map(x => [nome(x), esc(x.observacao || 'Sem explicação')]), '') + imtFotos(ruins.map(x => [x.item_nome, x.foto_url]))) : '')
    + imtSec('Conferência', imtDl([['Veículo', esc(fisCarro(i))], ['Motorista', esc(i.motorista_nome || '')], ['Quando', esc(`${FIS_MOMENTO[i.momento]}, ${imtDataHora(i.data_hora)}`)], ['Viagem', esc(i.viagem_destino || '')], ['Observações', esc(i.observacoes || '')]]))
    + imtSec('Conferido e certo', bons.length ? cadLinhas(bons.map(x => [nome(x), esc(x.observacao || '')]), '') + imtFotos(bons.map(x => [x.item_nome, x.foto_url])) : '')
}
function fisForm(i) {
  cadAbrir({ T: FIS.T.itens, titulo: i ? 'Editar o item' : 'Novo item', campos: FIS_CAMPOS, d: i, pref: 'it', certo: i ? 'Item atualizado.' : 'Item cadastrado.', fim: fisCarregar,
    gravar: ({ quando, ...x }) => {
      if (quando) Object.assign(x, { na_saida: quando !== 'chegada', na_chegada: quando !== 'saida' })
      if (x.tipos_veiculo && !x.tipos_veiculo.length) x.tipos_veiculo = null   // vazio = todos
      return cadTabela('frota_checklist_itens', i, x)
    } })
}
