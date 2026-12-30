// Frota — Veículos e Motoristas (aba de Administrar). Aqui, a página e os veículos (prefixo fve); os motoristas em js/frota-motoristas-mesa.js (fmo).
// Listas e fichas na peça comum (js/cadastro.js).

const FVE = { veiculos: [], motoristas: [], setores: [], contas: [], docs: [], multas: [], planos: [], T: {}, abas: null, edita: false }

const FVE_TIPO = { carro: 'Carro', caminhonete: 'Caminhonete', van: 'Van', onibus: 'Ônibus', caminhao: 'Caminhão', motocicleta: 'Motocicleta', quadriciclo: 'Quadriciclo', embarcacao: 'Embarcação', outro: 'Outro' }
const FVE_COMBUSTIVEL = { flex: 'Flex', gasolina: 'Gasolina', etanol: 'Etanol', diesel: 'Diesel', eletrico: 'Elétrico', hibrido: 'Híbrido' }
const FVE_SITUACAO = { disponivel: { rotulo: 'Disponível', curto: 'Disponíveis' }, em_viagem: { rotulo: 'Em viagem' }, em_manutencao: { rotulo: 'Em manutenção' }, cedido: { rotulo: 'Cedido' }, baixado: { rotulo: 'Baixado' } }
const FVE_NIVEL = { disponivel: 'feito', em_manutencao: 'alerta' }
const FVE_DOC = { crlv: 'CRLV', licenciamento: 'Licenciamento', ipva: 'IPVA', seguro: 'Seguro', vistoria: 'Vistoria', tacografo: 'Tacógrafo', outro: 'Outro' }
const FVE_MULTA = { pendente: 'Pendente', paga: 'Paga', recorrida: 'Recorrida', cancelada: 'Cancelada' }
const FVE_PENDENCIA = {
  vencido: { rotulo: 'Documento vencido', curto: 'Vencidos', urgente: true },
  revisao: { rotulo: 'Revisão atrasada', curto: 'Revisão', urgente: true },
  multa:   { rotulo: 'Multa pendente', curto: 'Multas', dica: 'Pagar ou recorrer' },
  perto:   { rotulo: 'Documento a vencer', curto: 'A vencer', dica: 'Nos próximos 30 dias' },
  dados:   { rotulo: 'Faltam dados do cadastro', curto: 'Faltam dados' },
  ok:      { rotulo: 'Em dia' },
  fora:    { rotulo: 'Baixados e retirados' },
}
const FVE_EXTRAS = [['tem_starlink', 'Starlink'], ['tem_guincho', 'Guincho'], ['tem_reboque', 'Reboque']]
const FVE_DETRAN = 'https://www.detran.ac.gov.br/site/apps/veiculo/consulta/filtro-consulta-veiculo.jsp'

// ── Regras ──────────────────────────────────────────────────────────
const fveVeiculo = id => FVE.veiculos.find(v => v.id === id)
const fveMotorista = id => FVE.motoristas.find(m => m.id === id)
const fveNome = v => [v.marca, v.modelo].filter(Boolean).join(' ')
const fveSetor = id => (FVE.setores.find(s => s.id === id) || {})
const fveDocs = v => FVE.docs.filter(d => d.veiculo_id === v.id).sort((a, b) => (a.data_vencimento || '9').localeCompare(b.data_vencimento || '9'))
const fveMultas = v => FVE.multas.filter(m => m.veiculo_id === v.id)
const fveAtrasada = v => FVE.planos.find(p => p.veiculo_id === v.id && frmRevisao(p) === 'vencido')
// Sem o vencimento do licenciamento, o SIGUC não tem como avisar que ele está chegando.
const fveSemLicenca = v => !FVE.docs.some(d => d.veiculo_id === v.id && ['crlv', 'licenciamento'].includes(d.tipo) && d.data_vencimento)
const fveFaltam = v => [!v.renavam && 'Renavam', !v.capacidade_passageiros && 'nº de passageiros', fveSemLicenca(v) && 'vencimento do licenciamento'].filter(Boolean)
const fveDocDe = (v, s) => fveDocs(v).find(d => frmVencendo(d.data_vencimento) === s)
function fvePendencia(v) {
  if (!v.ativo || v.status === 'baixado') return 'fora'
  return fveDocDe(v, 'vencido') ? 'vencido' : fveAtrasada(v) ? 'revisao' : fveMultas(v).some(m => m.status === 'pendente') ? 'multa' : fveDocDe(v, 'perto') ? 'perto' : fveFaltam(v).length ? 'dados' : 'ok'
}
function fvePorQue(v) {
  const p = fvePendencia(v), d = fveDocDe(v, p)
  return { vencido: () => `${FVE_DOC[d.tipo]}: ${frmVence(d.data_vencimento).toLowerCase()}`, perto: () => `${FVE_DOC[d.tipo]}: ${frmVence(d.data_vencimento).toLowerCase()}`, revisao: () => `Revisão atrasada: ${fveAtrasada(v).item}`,
    multa: () => imtQtd(fveMultas(v).filter(m => m.status === 'pendente').length, 'multa pendente', 'multas pendentes'), dados: () => `Falta ${fveFaltam(v).join(', ')}`, ok: () => '', fora: () => v.ativo ? '' : 'Retirado do cadastro' }[p]()
}
const FVE_COR = { vencido: 'erro', revisao: 'erro', multa: 'alerta', perto: 'alerta', dados: 'alerta', ok: 'feito', fora: 'neutro' }

const fveDef = {
  campos: {
    pendencia: { titulo: 'O que fazer', valor: fvePendencia, opcoes: FVE_PENDENCIA },
    status: { titulo: 'Situação agora', valor: v => v.status, opcoes: FVE_SITUACAO },
    tipo: { titulo: 'Tipo', valor: v => v.tipo, nome: v => FVE_TIPO[v.tipo] || v.tipo, todos: 'Todos' },
    setor: { titulo: 'Setor', valor: v => v.setor_id, nome: v => fveSetor(v.setor_id).sigla || 'Setor desativado', sem: 'Sem setor', todos: 'Todos' },
  },
  marcas: { dedicado: { rotulo: 'Só para o setor', vale: v => v.dedicado_setor }, ...Object.fromEntries(FVE_EXTRAS.map(([k, r]) => [k, { rotulo: 'Com ' + r.toLowerCase().replace('starlink', 'Starlink'), vale: v => v[k] }])) },
  texto: v => [v.placa, v.marca, v.modelo, fveSetor(v.setor_id).sigla, (fveMotorista(v.motorista_padrao_id) || {}).nome].join(' '),
  antiga: v => fvePendencia(v) === 'fora',
  ordenar: l => [...l].sort((a, b) => fveNome(a).localeCompare(fveNome(b), 'pt-BR') || a.placa.localeCompare(b.placa)),
}

// ── Campos ──────────────────────────────────────────────────────────
const FVE_V = 'Veículo', FVE_U = 'Uso', FVE_E = 'Equipamentos e observações'
const fveOpSetores = () => FVE.setores.filter(s => s.ativo).map(s => [s.id, `${s.sigla} — ${s.nome}`])
const fveAno = { t: 'numero', min: 1950, max: 2100, passo: 1, ver: false, confere: v => v == null || (v >= 1950 && v <= 2100) ? '' : 'Confira o ano.' }
const fvePlaca = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '')   // como o banco guarda
const fveUso = (k, r, un, medidor, casas) => ({ sec: FVE_U, k, r, t: 'numero', obr: true, min: 0, un, casas, se: ['medidor', v => v === medidor], dica: 'O app atualiza sozinho a cada saída e chegada.', confere: v => v < 0 ? 'Informe quanto o medidor marca hoje.' : '' })
const FVE_CAMPOS = [
  { sec: FVE_V, k: 'placa', r: 'Placa ou nº de inscrição', obr: true, maiusculas: true, ph: 'ABC1D23', confere: (v, _, d) => {
    const x = FVE.veiculos.find(o => fvePlaca(o.placa) === fvePlaca(v) && o.id !== (d && d.id))
    return !x ? '' : x.ativo ? 'Já existe um veículo com essa placa.' : 'Essa placa é de um veículo retirado do cadastro. Procure por ela na lista e traga de volta.'
  } },
  { sec: FVE_V, k: 'tipo', r: 'Tipo', t: 'escolha', obr: true, novo: 'carro', ops: cadPares(FVE_TIPO) },
  { sec: FVE_V, k: 'marca', r: 'Marca', ph: 'Toyota', ver: false },
  { sec: FVE_V, k: 'modelo', r: 'Modelo', obr: true, ph: 'Hilux SW4', ver: false },
  { sec: FVE_V, k: 'ano_fabricacao', r: 'Ano de fabricação', ...fveAno },
  { sec: FVE_V, k: 'ano_modelo', r: 'Ano do modelo', ...fveAno },
  { sec: FVE_V, k: 'cor', r: 'Cor' },
  { sec: FVE_V, k: 'combustivel', r: 'Combustível', t: 'escolha', vazio: 'Não informado', ops: cadPares(FVE_COMBUSTIVEL) },
  { sec: FVE_V, k: 'renavam', r: 'Renavam' },
  { sec: FVE_V, k: 'chassi', r: 'Chassi' },
  // sem contar quem dirige: é este número que decide quantos veículos uma viagem precisa (migration 242)
  { sec: FVE_V, k: 'capacidade_passageiros', r: 'Passageiros, além do motorista', t: 'numero', min: 1, max: 99, passo: 1, dica: 'Não conte quem dirige: caminhonete de 5 lugares = 4.', confere: v => v == null || (Number.isInteger(v) && v >= 1 && v <= 99) ? '' : 'Confira o número de passageiros.' },
  { sec: FVE_U, k: 'status', r: 'Situação', t: 'escolha', obr: true, novo: 'disponivel', ops: v => cadPares(FVE_SITUACAO).filter(([k]) => k !== 'em_viagem' && !(k === 'baixado' && pmoSemBaixa(v))).map(([k, o]) => [k, o.rotulo]), atual: () => 'Em viagem', dica: '“Em viagem” o app põe e tira sozinho.', ver: false },
  { sec: FVE_U, k: 'medidor', r: 'Medidor', t: 'escolha', obr: true, novo: 'hodometro', ops: [['hodometro', 'Hodômetro (km)'], ['horimetro', 'Horímetro (horas)']], ver: false },
  fveUso('hodometro_km', 'Hodômetro', 'km', 'hodometro', 0), fveUso('horimetro_horas', 'Horímetro', 'h', 'horimetro', 1),
  { sec: FVE_U, k: 'setor_id', r: 'Setor', t: 'escolha', vazio: 'Sem setor', ops: fveOpSetores, atual: v => fveSetor(v.setor_id).sigla || 'Setor desativado' },
  { sec: FVE_U, k: 'motorista_padrao_id', r: 'Motorista vinculado', t: 'escolha', vazio: 'Nenhum', ops: () => fveOpMotoristas(), atual: v => (fveMotorista(v.motorista_padrao_id) || {}).nome || 'Motorista não encontrado', ver: false },
  { sec: FVE_U, k: 'dedicado_setor', r: 'Uso exclusivo do setor', t: 'sim', largo: true, dica: 'Fica fora da divisão automática das viagens dos outros setores.' },
  ...FVE_EXTRAS.map(([k, r]) => ({ sec: FVE_E, k, r: 'Tem ' + r.toLowerCase().replace('starlink', 'Starlink'), t: 'sim', ver: false })),
  { sec: FVE_E, k: 'observacoes', r: 'Observações', t: 'area' },
]
const fveOpMotoristas = () => FVE.motoristas.filter(m => m.ativo && m.status !== 'inativo').map(m => [m.id, m.nome])
const FVE_CAMPOS_DOC = [
  { k: 'tipo', r: 'Documento', t: 'escolha', obr: true, novo: 'crlv', ops: cadPares(FVE_DOC) },
  { k: 'data_vencimento', r: 'Vence em', t: 'data', dica: 'O Sigabio avisa quando estiver perto.' },
  { k: 'numero', r: 'Número' },
  { k: 'descricao', r: 'Descrição' },
]
const FVE_CAMPOS_MULTA = [
  { k: 'data_infracao', r: 'Data da infração', t: 'data', obr: true, confere: v => v > imtDia() ? 'A data da infração ainda não chegou.' : '' },
  { k: 'descricao', r: 'O que foi', obr: true, ph: 'Ex.: excesso de velocidade' },
  { k: 'orgao_autuador', r: 'Órgão', ph: 'DETRAN-AC' },
  { k: 'valor', r: 'Valor (R$)', t: 'numero', min: 0, passo: '0.01' },
  { k: 'pontos', r: 'Pontos', t: 'numero', min: 0, max: 20, passo: 1 },
  { k: 'vencimento', r: 'Pagar até', t: 'data' },
  { k: 'status', r: 'Situação', t: 'escolha', obr: true, novo: 'pendente', ops: cadPares(FVE_MULTA) },
  { k: 'observacoes', r: 'Observações', t: 'area' },
]

// ── Início ──────────────────────────────────────────────────────────
async function fveIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Veículos e Motoristas', 'frota-veiculos'), 'ver', () => '<div id="cad-falha" role="alert"></div>'
    + imtAbasHTML('fve', 'O que ver', [{ id: 'veiculos', rotulo: 'Veículos', icone: 'truck' }, { id: 'motoristas', rotulo: 'Motoristas', icone: 'users' }]))
  if (!p) return
  FVE.edita = p.edita
  const T = FVE.T, acoes = document.getElementById('fve-acoes')
  T.veiculos = cadTela({
    id: 'fvei', el: document.getElementById('fve-veiculos'), acoes, chave: 'siguc_frota_veiculos_tela', eu: p.usuario.id, um: 'veículo', varios: 'veículos', buscar: 'Buscar placa, modelo ou motorista…',
    def: fveDef, lista: () => FVE.veiculos, agrupar: { pendencia: 'O que fazer', status: 'Situação' }, novo: p.edita ? { rotulo: 'Novo veículo', abrir: () => fveForm() } : null,
    antigas: (n, aberto) => aberto ? 'Esconder os baixados e retirados' : `Ver os baixados e retirados (${n})`,
    linha: v => ({ titulo: fveNome(v), meta: esc([v.placa, fveSetor(v.setor_id).sigla].filter(Boolean).join(' · ')), sit: (FVE_SITUACAO[v.status] || {}).rotulo || v.status, nivel: FVE_NIVEL[v.status], extra: fvePorQue(v) && `<span class="imt-${FVE_COR[fvePendencia(v)]}">${esc(fvePorQue(v))}</span>` }),
    completar: fveCompletar, cabeca: v => v.placa, titulo: fveNome, sub: v => esc([v.placa, FVE_TIPO[v.tipo], fveSetor(v.setor_id).sigla].filter(Boolean).join(' · ')),
    sit: v => [(FVE_SITUACAO[v.status] || {}).rotulo || v.status, FVE_NIVEL[v.status] || 'neutro'],
    foto: v => v.foto_url ? `<img class="fve-foto" ${fotoAttr(v.foto_url)} alt="">` : '', passo: fvePasso, corpo: fveCorpo, acao: fveAcao,
  })
  T.motoristas = fmoTela(document.getElementById('fve-motoristas'), acoes, p.usuario.id)
  FVE.abas = cadAbas(T)
  const { ver, item } = imtLerEndereco()
  await FVE.abas.ir(ver)
  await fveCarregar(item)
  pmoDoEndereco(b => fveForm(null, b))
}
async function fveIr(aba, item) { if (await FVE.abas.ir(aba)) FVE.T[aba].abrir(item) }

async function fveCarregar(item) {
  const [ve, mo, se, co, dc, mu, pl] = await Promise.all([
    db.from('frota_veiculos').select('*').order('placa'),
    db.from('frota_motoristas').select('*,conta:usuarios!frota_motoristas_usuario_id_fkey(nome_completo,email,ativo)').order('nome'),
    db.from('unidades_organizacionais').select('id,sigla,nome,ativo').order('sigla'),
    FVE.edita ? imtTudo(() => db.from('usuarios').select('id,nome_completo,email').eq('ativo', true).neq('perfil', 'brigadista').order('nome_completo').order('id')) : { data: [] },
    imtTudo(() => db.from('frota_veiculo_documentos').select('*').order('id')),
    imtTudo(() => db.from('frota_multas').select('*').order('data_infracao', { ascending: false }).order('id')),
    db.from('vw_frota_manutencoes_pendentes').select('*'),
    pmoCarregar('frota'),
  ])
  pmoEspera(b => fveForm(null, b))
  cadFalhas([[ve, 'Os veículos'], [mo, 'Os motoristas'], [se, 'Os setores'], [co, 'As contas do Sigabio'], [dc, 'Os documentos'], [mu, 'As multas'], [pl, 'As revisões']])
  for (const [k, r] of [['veiculos', ve], ['motoristas', mo], ['setores', se], ['contas', co], ['docs', dc], ['multas', mu], ['planos', pl]]) if (!r.error) FVE[k] = r.data || []
  const frota = FVE.veiculos.filter(v => fvePendencia(v) !== 'fora'), n = s => frota.filter(v => v.status === s).length, mot = FVE.motoristas.filter(m => fmoPendencia(m) !== 'fora')
  document.getElementById('fve-frase').textContent = [imtQtd(frota.length, 'veículo', 'veículos'), imtQtd(n('disponivel'), 'disponível agora', 'disponíveis agora'), n('em_viagem') && `${n('em_viagem')} em viagem`, n('em_manutencao') && `${n('em_manutencao')} em manutenção`, imtQtd(mot.length, 'motorista', 'motoristas')].filter(Boolean).join(' · ')
  imtContar('fve-n-veiculos', frota.filter(v => FVE_PENDENCIA[fvePendencia(v)].urgente).length, 'Documento vencido ou revisão atrasada')
  imtContar('fve-n-motoristas', mot.filter(m => FMO_PENDENCIA[fmoPendencia(m)].urgente).length, 'Habilitação vencida ou sem acesso ao app')
  for (const [k, T] of Object.entries(FVE.T)) T.desenhar(FVE.abas.atual === k ? item : undefined)
}
// O que só a ficha mostra. A parte que não carregou é dita na seção dela.
async function fveCompletar(v) {
  const [os, ab, au] = await Promise.all([
    imtTudo(() => db.from('vw_frota_os_detalhe').select('id,codigo,tipo,descricao,status,data_abertura,custo_total').eq('veiculo_id', v.id).order('data_abertura', { ascending: false }).order('id')),
    // só os validados: os outros ainda não têm contrato nem número conferido
    imtTudo(() => db.from('vw_frota_abastecimentos_detalhe').select('id,data_hora,motorista_nome,litros_final,valor_final,medida_no_abastecimento').eq('veiculo_id', v.id).eq('status', 'validado').order('data_hora', { ascending: false }).order('id')),
    db.from('frota_veiculo_motoristas').select('motorista_id').eq('veiculo_id', v.id),
  ])
  return { data: { ...v, os, ab, au } }
}

// ── Ficha ───────────────────────────────────────────────────────────
function fvePasso(v) {
  const p = fvePendencia(v), edita = FVE.edita, d = fveDocDe(v, p), so = (texto, acao, rotulo) => edita ? { texto, acao, rotulo } : { texto }
  if (p === 'fora') return v.ativo ? null : so('Fora do cadastro: não aparece nas viagens nem no app. O histórico continua guardado.', 'voltar', 'Trazer de volta')
  if (p === 'vencido' || p === 'perto') return so(`${FVE_DOC[d.tipo]}: ${frmVence(d.data_vencimento).toLowerCase()}. Depois de renovar, registre a nova data.`, 'renovar', 'Registrar o novo vencimento')
  if (p === 'revisao') { const r = fveAtrasada(v); return { texto: `${r.item}: ${frmRevisaoPrazo(r).toLowerCase()}. A ordem de serviço é aberta em Manutenção.`, html: frmAba('manutencao', 'p:' + r.id, 'Abrir a revisão em Manutenção', 'btn imt-btn-ouro') } }
  if (p === 'multa') { const m = fveMultas(v).find(x => x.status === 'pendente'); return so(`Multa de ${formatData(m.data_infracao)}: ${m.descricao}${m.vencimento ? `. ${frmVencendo(m.vencimento) === 'vencido' ? 'O prazo acabou' : 'Pagar até'} ${frmVencendo(m.vencimento) === 'vencido' ? 'em ' : ''}${formatData(m.vencimento)}` : ''}.`, 'multa-pendente', 'Dizer o que foi feito') }
  if (p === 'dados') { const f = fveFaltam(v); return so(`Falta ${f.join(', ')}.${fveSemLicenca(v) ? ' Com a data do licenciamento, o Sigabio avisa antes de vencer.' : ''}`, f.length === 1 && fveSemLicenca(v) ? 'doc-novo' : 'editar', f.length === 1 && fveSemLicenca(v) ? 'Registrar o licenciamento' : 'Completar o cadastro') }
  return null
}
const fveNaoVeio = r => r && r.error ? `<p class="imt-erro imt-nota-1">Não carregou. Atualize a página.</p>` : ''
function fveCorpo(v) {
  const e = FVE.edita, dono = fveMotorista(v.motorista_padrao_id), at = (acao, id, rotulo, nome) => cadBtn(acao, rotulo, ` data-id="${esc(id)}" aria-label="${esc(rotulo)}: ${esc(nome)}"`)
  const extras = (v.au.data || []).map(a => fveMotorista(a.motorista_id)).filter(Boolean), abast = v.ab.data || [], soma = k => abast.reduce((s, a) => s + Number(a[k] || 0), 0)
  const anos = [v.ano_fabricacao, v.ano_modelo].filter(Boolean).join('/'), tem = FVE_EXTRAS.filter(([k]) => v[k]).map(([, r]) => r).join(', ')
  return cadFicha(FVE_CAMPOS, v, { titulo: FVE_V, mais: { [FVE_V]: [['Ano', esc(anos)], ['Equipamentos', esc(tem)]] },
    botoes: e ? cadBtn('editar', 'Editar') + cadBtn('foto', v.foto_url ? 'Trocar a foto' : 'Pôr foto') + (v.foto_url ? cadBtn('tirar-foto', 'Tirar a foto') : '') + (v.ativo && !pmoDe(v) ? cadBtn('retirar', 'Retirar do cadastro') : '') : '' })
    + pmoSecao(v)
    + imtSec('Quem dirige', fveNaoVeio(v.au) + cadLinhas([...(dono ? [[esc(dono.nome), 'Motorista vinculado', at('motorista', dono.id, 'Ver', dono.nome)]] : []), ...extras.map(m => [esc(m.nome), 'Liberado para usar', at('motorista', m.id, 'Ver', m.nome) + (e ? at('desliberar', m.id, 'Tirar', m.nome) : '')])], 'Ninguém ainda. Sem isso, o veículo só aparece no app para quem tem viagem com ele.')
      + (e ? `<div class="imt-docs">${cadBtn('liberar', 'Liberar outro motorista')}</div>` : ''))
    + imtSec('Documentos', cadLinhas(fveDocs(v).map(d => [`${esc(FVE_DOC[d.tipo] || d.tipo)}${d.numero ? ' ' + esc(d.numero) : ''}`, `<span class="imt-${{ vencido: 'erro', perto: 'alerta' }[frmVencendo(d.data_vencimento)] || 'neutro'}">${esc(frmVence(d.data_vencimento))}</span>${d.descricao ? ' · ' + esc(d.descricao) : ''}`, e ? at('doc', d.id, 'Mudar', FVE_DOC[d.tipo]) + at('doc-tirar', d.id, 'Excluir', FVE_DOC[d.tipo]) : '']), 'Nenhum documento.')
      + (e ? `<div class="imt-docs">${cadBtn('doc-novo', 'Adicionar documento')}</div>` : ''))
    + imtSec('Manutenção', fveNaoVeio(v.os) + cadLinhas([...FVE.planos.filter(p => p.veiculo_id === v.id).map(p => [esc(p.item), `Revisão programada · <span class="imt-${{ vencido: 'erro', proximo: 'alerta', ok: 'feito' }[frmRevisao(p)]}">${esc(frmRevisaoPrazo(p))}</span>`, frmAba('manutencao', 'p:' + p.id, 'Abrir')]),
      ...(v.os.data || []).slice(0, 8).map(o => [esc(o.descricao), esc([o.codigo, { aberta: 'aberta', em_andamento: 'em andamento', concluida: 'concluída', cancelada: 'cancelada' }[o.status], formatData(o.data_abertura), o.custo_total ? formatBRL(o.custo_total) : ''].filter(Boolean).join(' · ')), frmAba('manutencao', 'o:' + o.id, 'Abrir')])], 'Nenhuma revisão programada nem ordem de serviço.')
      + ((v.os.data || []).length > 8 ? `<p class="imt-nota">Aparecem as 8 mais novas, de ${v.os.data.length}. As outras estão em Manutenção.</p>` : ''))
    + imtSec('Multas', cadLinhas(fveMultas(v).map(m => [esc(m.descricao), esc([formatData(m.data_infracao), m.orgao_autuador, m.valor != null ? formatBRL(m.valor) : '', m.pontos ? imtQtd(m.pontos, 'ponto', 'pontos') : '', FVE_MULTA[m.status]].filter(Boolean).join(' · ')), e ? at('multa', m.id, 'Mudar', m.descricao) + at('multa-tirar', m.id, 'Excluir', m.descricao) : '']), 'Nenhuma multa registrada.')
      + `<p class="imt-nota">A consulta é feita no site do Detran-AC, com a placa e o Renavam.</p><div class="imt-docs">${e ? cadBtn('multa-nova', 'Registrar multa') : ''}<a class="btn btn-sm btn-secondary" href="${FVE_DETRAN}" target="_blank" rel="noopener">Consultar no Detran-AC</a>${v.renavam ? `<button type="button" class="btn btn-sm btn-secondary" data-imt-copiar="${esc(v.renavam)}">Copiar o Renavam</button>` : ''}</div>`)
    + imtSec('Consumo', fveNaoVeio(v.ab) || (abast.length ? imtDl([['Consumo médio', esc(frotaConsumoTexto(frotaConsumoVeiculo(abast, v.medidor)))], ['Abastecimentos', String(abast.length)], ['Litros', formatNum(soma('litros_final'), 1)], ['Total gasto', formatBRL(soma('valor_final'))]])
      + cadLinhas(abast.slice(0, 5).map(a => [`${formatNum(a.litros_final, 1)} litros · ${formatBRL(a.valor_final)}`, esc(`${imtDataHora(a.data_hora)} · ${a.motorista_nome || ''}`), frmAba('abastecimentos', a.id, 'Abrir')]), '') : '<p class="imt-nota imt-nota-1">Nenhum abastecimento validado.</p>')
      + (abast.length ? '<p class="imt-nota">Só entram os abastecimentos já validados.</p>' : ''))
}

// ── Ações ───────────────────────────────────────────────────────────
// Veículo novo: barco conta horas; os outros, quilômetros. Usada também pelo roteiro (js/roteiro-tela.js).
function fveLigarTipo(el, pref) {
  el.querySelector(`#${pref}-tipo`).addEventListener('change', ev => {
    const m = el.querySelector(`#${pref}-medidor`)
    m.value = ev.target.value === 'embarcacao' ? 'horimetro' : 'hodometro'
    m.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
// bem: o que chegou do Patrimônio. Marca, modelo e chassi vêm dele; placa, medidor e o resto são daqui.
function fveForm(v, bem) {
  const tipo = bem && Object.keys(FVE_TIPO).find(k => imtNorm(bem.descricao).includes(imtNorm(FVE_TIPO[k]))), campos = pmoCampos(FVE_CAMPOS, bem, v).map(c => c.k === 'tipo' && tipo ? { ...c, novo: tipo } : c.k === 'medidor' && tipo === 'embarcacao' ? { ...c, novo: 'horimetro' } : c)
  cadAbrir({ T: FVE.T.veiculos, titulo: v ? 'Editar o veículo' : bem ? 'Completar o cadastro na Frota' : 'Novo veículo', antes: bem ? `<p>${esc(pmoNome(bem))}, ${esc(bem.codigo)}.</p>` : '', campos, d: v, pref: 'vei', janela: 720, certo: v ? 'Veículo atualizado.' : 'Veículo cadastrado.', fim: fveCarregar,
    ligar: el => { if (!v) fveLigarTipo(el, 'vei') },
    gravar: x => bem ? pmoGravar(bem, false, x, y => fveGravar(null, y)) : fveGravar(v, x) })
}
async function fveGravar(v, x) {
  // o medidor que não é usado fica escondido no formulário: o que ele marcava continua guardado
  for (const k of ['hodometro_km', 'horimetro_horas']) if (x[k] == null) delete x[k]
  if (v && v.status === 'em_viagem' && x.status && !(await sigucConfirmar({ titulo: 'O veículo está em viagem', texto: 'A situação muda sozinha quando o motorista registra a chegada. Se mudar agora, ele aparece livre para outra viagem.', ok: 'Mudar mesmo assim' }))) return { error: 'a situação não foi mudada.' }
  const k = ['hodometro_km', 'horimetro_horas'].find(c => v && x[c] < Number(v[c]))
  if (k && !(await sigucConfirmar({ titulo: 'A leitura diminuiu', texto: `O Sigabio guarda ${formatNum(v[k], k === 'hodometro_km' ? 0 : 1)} e você escreveu ${formatNum(x[k], k === 'hodometro_km' ? 0 : 1)}. As revisões e o consumo passam a contar do número novo.`, ok: 'O número novo está certo' }))) return { error: 'a leitura não foi mudada.' }
  return cadTabela('frota_veiculos', v, x)
}
// Quantas viagens ainda dependem deste veículo ou motorista
async function fveViagens(coluna, id) {
  const { data, error } = await db.from('vw_frota_viagens_detalhe').select('id,status,status_efetivo').eq(coluna, id).in('status', ['aprovada', 'em_andamento'])
  return error ? { error } : { andando: data.some(v => v.status === 'em_andamento'), n: data.filter(v => (v.status_efetivo || v.status) !== 'nao_realizada').length }
}
async function fveRetirar({ tabela, coluna, d, nome, certo, depois }) {
  const g = await fveViagens(coluna, d.id)
  if (g.error) { toast('Não foi possível conferir as viagens. Tente de novo.', 'error'); return }
  if (g.andando) { toast(`${nome} está em viagem. Retire depois da chegada.`, 'warning'); return }
  const texto = `${g.n ? `Atenção: ${imtQtd(g.n, 'viagem aprovada conta', 'viagens aprovadas contam')} com ${nome}. Troque antes em Agenda de Viagens.\n\n` : ''}Sai das listas e do app. O histórico continua guardado e dá para trazer de volta.`
  if (!(await sigucConfirmar({ titulo: `Retirar ${nome} do cadastro?`, texto, ok: 'Retirar', perigo: true }))) return
  const { error } = await cadTabela(tabela, d, { ativo: false })
  if (error) { toast('Não foi salvo: ' + error.message, 'error'); return }
  toast(certo, 'success')
  depois()
}
async function fveFeito(r, certo, id) {
  if (r.error) { toast('Não foi salvo: ' + (r.error.message || r.error), 'error'); return }
  toast(certo, 'success')
  fveCarregar(id)
}
// Apagar de verdade: a regra de acesso recusa sem dizer nada, então confere o que voltou.
async function fveApagar(tabela, filtro, titulo, texto, certo, volta) {
  if (!(await sigucConfirmar({ titulo, texto, ok: 'Excluir', perigo: true }))) return
  let q = db.from(tabela).delete()
  for (const [k, x] of Object.entries(filtro)) q = q.eq(k, x)
  const { data, error } = await q.select(Object.keys(filtro)[0])
  fveFeito({ error: cadErro(error || (data.length ? null : { code: '42501' })) }, certo, volta)
}
async function fveAcao(acao, v, botao) {
  const T = FVE.T.veiculos, id = botao.dataset.id, comum = { T, dentro: true, fim: () => fveCarregar(v.id) }
  const doc = d => cadAbrir({ ...comum, titulo: d ? `Mudar: ${FVE_DOC[d.tipo]}` : 'Adicionar documento', campos: d ? FVE_CAMPOS_DOC : FVE_CAMPOS_DOC.map(c => c.k === 'data_vencimento' ? { ...c, obr: true } : c), d, pref: 'doc', certo: d ? 'Documento atualizado.' : 'Documento adicionado.', gravar: x => cadTabela('frota_veiculo_documentos', d, d ? x : { ...x, veiculo_id: v.id }) })
  const multa = m => cadAbrir({ ...comum, titulo: m ? 'Mudar a multa' : 'Registrar multa', campos: FVE_CAMPOS_MULTA, d: m, pref: 'mul', certo: m ? 'Multa atualizada.' : 'Multa registrada.', gravar: x => cadTabela('frota_multas', m, m ? x : { ...x, veiculo_id: v.id }) })
  if (pmoAcao(acao, v, T, fveCarregar)) return
  if (acao === 'editar') fveForm(v)
  else if (acao === 'voltar') fveFeito(await cadTabela('frota_veiculos', v, { ativo: true }), 'Veículo de volta ao cadastro.', v.id)
  else if (acao === 'retirar') fveRetirar({ tabela: 'frota_veiculos', coluna: 'veiculo_id', d: v, nome: v.placa, certo: 'Veículo retirado do cadastro.', depois: () => fveCarregar() })
  else if (acao === 'foto') fveFoto(v)
  else if (acao === 'tirar-foto') { if (await sigucConfirmar({ titulo: 'Tirar a foto do veículo?', texto: 'O cadastro fica sem foto.', ok: 'Tirar', perigo: true })) fveFeito(await cadTabela('frota_veiculos', v, { foto_url: null }), 'Foto retirada.', v.id) }
  else if (acao === 'motorista') fveIr('motoristas', id)
  else if (acao === 'liberar') {
    const ja = new Set([v.motorista_padrao_id, ...(v.au.data || []).map(a => a.motorista_id)]), ops = fveOpMotoristas().filter(([m]) => !ja.has(m))
    cadAbrir({ ...comum, titulo: 'Liberar outro motorista', rotulo: 'Liberar', pref: 'lib', certo: 'Motorista liberado.', campos: [{ t: 'nota', r: 'A pessoa passa a ver este veículo no app para abastecer, sem trocar o motorista vinculado.' }, { k: 'motorista_id', r: 'Motorista', t: 'escolha', obr: true, vazio: ops.length ? 'Escolha…' : 'Todos já podem usar', ops }],
      gravar: async x => ({ error: cadErro((await db.from('frota_veiculo_motoristas').insert({ ...x, veiculo_id: v.id, concedido_por: appState.usuario.id })).error) }) })
  } else if (acao === 'desliberar') fveApagar('frota_veiculo_motoristas', { veiculo_id: v.id, motorista_id: id }, 'Tirar a liberação?', `${fveMotorista(id).nome} deixa de ver este veículo no app.`, 'Liberação retirada.', v.id)
  else if (acao === 'renovar') doc(fveDocDe(v, fvePendencia(v)))
  else if (acao === 'doc' || acao === 'doc-novo') doc(FVE.docs.find(d => d.id === id))
  else if (acao === 'doc-tirar') fveApagar('frota_veiculo_documentos', { id }, 'Excluir o documento?', 'O Sigabio deixa de avisar o vencimento dele. Se foi renovado, use Mudar.', 'Documento excluído.', v.id)
  else if (acao === 'multa-pendente') multa(fveMultas(v).find(m => m.status === 'pendente'))
  else if (acao === 'multa' || acao === 'multa-nova') multa(FVE.multas.find(m => m.id === id))
  else if (acao === 'multa-tirar') fveApagar('frota_multas', { id }, 'Excluir a multa?', 'Some do histórico do veículo. Se foi paga ou cancelada, use Mudar.', 'Multa excluída.', v.id)
}
function fveFoto(v) {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'fve-foto-arq', hidden: true })
  i.addEventListener('change', async () => {
    const arq = i.files[0]
    i.remove()
    if (!arq) return
    if (arq.type && !/^image\//.test(arq.type)) { toast('Escolha uma imagem.', 'warning'); return }
    toast('Enviando a foto…', 'info')
    const foto = await otimizarFoto(arq), caminho = `${Date.now()}_${Math.random().toString(36).slice(2)}.${fotoExtDoTipo(foto)}`
    const { error } = await db.storage.from('frota-veiculos').upload(caminho, foto, { contentType: foto.type })
    fveFeito(error ? { error } : await cadTabela('frota_veiculos', v, { foto_url: db.storage.from('frota-veiculos').getPublicUrl(caminho).data.publicUrl }), 'Foto trocada.', v.id)
  })
  document.body.appendChild(i)
  i.click()
}
