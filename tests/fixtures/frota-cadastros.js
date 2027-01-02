// Dados INVENTADOS dos cadastros da Frota (Veículos e Motoristas, Contratos, Inspeções) sobre o banco falso.
const B = require('./banco-falso.js')
const { servidor } = require('./cadastros.js')
const { em, dia, EU } = B
const setores = [{ id: 's1', sigla: 'DEP', nome: 'Departamento de Teste', ativo: true }, { id: 's2', sigla: 'GAB', nome: 'Gabinete de Teste', ativo: true }, { id: 's3', sigla: 'VELHO', nome: 'Setor antigo', ativo: false }]
const contas = [{ id: EU, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid' }, { id: 'p1', nome_completo: "Ana D'Ávila Teste", email: 'ana@exemplo.invalid' }, { id: 'p2', nome_completo: 'Beto Teste', email: 'beto@exemplo.invalid' }].map(c => ({ ...c, ativo: true, perfil: 'tecnico', telefone: null, foto_url: null }))

const veiculo = (id, placa, modelo, x = {}) => ({ id, placa, marca: 'Marca', modelo, tipo: 'caminhonete', status: 'disponivel', ano_fabricacao: 2023, ano_modelo: 2024, cor: 'Branca', renavam: '900000000' + id.slice(1), chassi: null, combustivel: 'diesel', capacidade_passageiros: 4, medidor: 'hodometro',
  hodometro_km: 45200, horimetro_horas: 0, setor_id: 's1', dedicado_setor: false, motorista_padrao_id: null, tem_starlink: false, tem_guincho: false, tem_reboque: false, foto_url: null, observacoes: null, ativo: true, ...x })
const motorista = (id, nome, x = {}) => ({ id, nome, cpf: '000.000.000-00', usuario_id: null, conta: null, vinculo: 'servidor', matricula: '90' + id.slice(1), telefone: '(68) 90000-000' + id.slice(1), cnh_numero: '900', cnh_categoria: 'AB', cnh_validade: dia(400), habilitacao_fluvial: null, habilitacao_fluvial_validade: null,
  portaria_autorizacao: null, setor_id: 's1', status: 'ativo', foto_url: null, observacoes: null, ativo: true, ...x })
const doc = (id, veiculo_id, x = {}) => ({ id, veiculo_id, tipo: 'crlv', numero: null, descricao: null, data_vencimento: dia(300), ...x })
const contaDe = id => { const c = contas.find(x => x.id === id); return { usuario_id: id, conta: { nome_completo: c.nome_completo, email: c.email, ativo: true } } }
const frota = () => ({
  veiculos: [
    veiculo('v1', 'TST1A01', 'Caminhonete <Azul>', { motorista_padrao_id: 'm1', tem_starlink: true, foto_url: B.foto('veiculo') }), veiculo('v2', 'TST2B02', 'Caminhonete Verde', { status: 'em_viagem' }), veiculo('v3', 'TST3C03', 'Carro Branco', { tipo: 'carro', renavam: null, setor_id: null, dedicado_setor: true }),
    veiculo('v4', 'BARCO01', 'Voadeira', { tipo: 'embarcacao', medidor: 'horimetro', horimetro_horas: 310.5, hodometro_km: 0, setor_id: 's3', status: 'em_manutencao' }), veiculo('v5', 'TST5E05', 'Carro Velho', { ativo: false }), veiculo('v6', 'TST6F06', 'Van', { tipo: 'van', capacidade_passageiros: 15 }),
  ],
  motoristas: [
    motorista('m1', "Ana D'Ávila Teste", { ...contaDe('p1'), vinculo: 'terceirizado' }), motorista('m2', 'Dora Teste', { cnh_validade: dia(-10), usuario_id: 'app-2', conta: { nome_completo: 'Dora Teste', email: '00000000000@motoristas.siguc.local', ativo: true } }),
    motorista('m3', 'Caio Teste', { cpf: null }), motorista('m4', 'Enzo Teste', { status: 'ferias', cnh_validade: null, cnh_numero: null }), motorista('m5', 'Fabi Teste', { ativo: false }),
  ],
  docs: [doc('d1', 'v1', { data_vencimento: dia(-5), numero: 'N-1' }), doc('d2', 'v2'), doc('d3', 'v4', { data_vencimento: dia(12), tipo: 'licenciamento' }), doc('d4', 'v6'), doc('d5', 'v6', { tipo: 'seguro', data_vencimento: null, descricao: 'Apólice <1>' })],
  multas: [{ id: 'mu1', veiculo_id: 'v6', data_infracao: dia(-20), descricao: 'Estacionar em local proibido', orgao_autuador: 'DETRAN-AC', valor: 130.16, pontos: 4, status: 'pendente', vencimento: dia(5), observacoes: null }],
  planos: [{ id: 'pl1', veiculo_id: 'v2', item: 'Troca de óleo', medidor: 'hodometro', intervalo_km: 10000, intervalo_meses: 6, restante_uso: -300, restante_dias: 40, ativo: true }],
  os: [{ id: 'o1', veiculo_id: 'v1', codigo: 'OS-2026-0001', tipo: 'corretiva', descricao: 'Trocar pastilhas', status: 'concluida', data_abertura: dia(-40), custo_total: 350 }],
  abast: [{ id: 'b1', veiculo_id: 'v1', status: 'validado', data_hora: em(-30), motorista_nome: "Ana D'Ávila Teste", litros_final: 40, valor_final: 260, medida_no_abastecimento: 44800 }, { id: 'b2', veiculo_id: 'v1', status: 'validado', data_hora: em(-3), motorista_nome: "Ana D'Ávila Teste", litros_final: 40, valor_final: 260, medida_no_abastecimento: 45200 }],
  liberados: [{ veiculo_id: 'v1', motorista_id: 'm2' }], viagens: [], setores, contas,
})
async function veiculos(page, { respostas, nivel = 'editar', ...op } = {}) {
  await B.abrir(page, 'frota-veiculos', { fontes: { frota_veiculos: 'veiculos', frota_motoristas: 'motoristas', frota_veiculo_documentos: 'docs', frota_multas: 'multas', vw_frota_manutencoes_pendentes: 'planos', vw_frota_os_detalhe: 'os', vw_frota_abastecimentos_detalhe: 'abast', frota_veiculo_motoristas: 'liberados', vw_frota_viagens_detalhe: 'viagens', unidades_organizacionais: 'setores', usuarios: 'contas' },
    rpc: new Function('T', 'achar', `return { nivel_efetivo: () => '${nivel}', admin_atualizar_foto_usuario: a => a.p_url }`), ...op, tab: { ...frota(), ...op.tab } })
  await servidor(page, respostas)
}

// ── Contratos ──
const fonte = (id, codigo, x = {}) => ({ id, codigo, tipo: 'orcamentaria', descricao: 'Fundo de teste ' + codigo, ativo: true, ...x })
const contrato = (id, numero, fornecedor, x = {}) => ({ id, numero, fornecedor, fonte_recurso_id: 'f1', vigencia_inicio: dia(-200), vigencia_fim: dia(165), valor_global: 10000, usado_antes: 0, saldo_atual: 6000, ativo: true, observacoes: null, ...x })
const gasto = (id, contrato_id, valor_final, x = {}) => ({ id, contrato_id, status: 'validado', data_hora: em(-Number(id.slice(1))), valor_final, litros_final: valor_final / 6.5, veiculo_placa: 'TST1A01', posto_nome: 'Posto Modelo', ...x })
const dinheiro = () => ({
  contratos: [contrato('c1', '012/2026', "Posto D'Água"), contrato('c2', '013/2026', 'Posto Terminado', { vigencia_fim: dia(-3), saldo_atual: 10000 }), contrato('c3', '014/2026', 'Posto no Fim', { valor_global: 5000, saldo_atual: 200, fonte_recurso_id: 'f2' }), contrato('c4', '015/2026', 'Posto Sem Valor', { valor_global: null, usado_antes: null, saldo_atual: null, vigencia_fim: dia(40) }), contrato('c6', '016/2026', 'Posto Sem Fonte', { fonte_recurso_id: null, usado_antes: null, saldo_atual: 10000 }), contrato('c5', '001/2024', 'Posto Encerrado', { ativo: false })],
  fontes: [fonte('f1', 'FR-1'), fonte('f2', 'FR-2', { tipo: 'nao_orcamentaria' }), fonte('f3', 'FR-3', { ativo: false })],
  gastos: [gasto('g1', 'c1', 1500), gasto('g2', 'c1', 2500), gasto('g3', 'c3', 4800), gasto('g4', 'c4', 700)],
})
const contratos = (page, { nivel = 'editar', ...op } = {}) => B.abrir(page, 'frota-contratos', { fontes: { frota_contratos_combustivel: 'contratos', frota_fontes_recurso: 'fontes', vw_frota_abastecimentos_detalhe: 'gastos' }, rpc: new Function('T', 'achar', `return { nivel_efetivo: () => '${nivel}' }`), ...op, tab: { ...dinheiro(), ...op.tab } })

// ── Inspeções ──
const feita = (id, d, x = {}) => ({ id, veiculo_id: 'v1', veiculo_placa: 'TST1A01', veiculo_modelo: 'Caminhonete Azul', motorista_id: 'm1', motorista_nome: "Ana D'Ávila Teste", momento: 'saida', data_hora: em(d), viagem_destino: 'Xapuri', observacoes: null, comunicado_id: null, total_itens: 3, itens_reprovados: 0, criticos_reprovados: 0, ...x })
const passo = (id, inspecao_id, item_nome, x = {}) => ({ id, inspecao_id, item_nome, ordem: 1, conforme: true, critico: false, observacao: null, foto_url: null, ...x })
const item = (id, nome, ordem, x = {}) => ({ id, item: nome, descricao: 'Como conferir ' + nome.toLowerCase(), ordem, na_saida: true, na_chegada: false, tipos_veiculo: null, critico: false, ativo: true, ...x })
const conferencias = () => ({
  feitas: [feita('i1', -1), feita('i2', -2, { itens_reprovados: 2, criticos_reprovados: 1, comunicado_id: 'k1' }), feita('i3', -3, { itens_reprovados: 1, momento: 'chegada', veiculo_id: 'v2', veiculo_placa: 'TST2B02', veiculo_modelo: 'Caminhonete Verde' }), feita('i4', -60)],
  passos: [passo('x1', 'i1', 'Pneus'), passo('x2', 'i2', 'Freio', { conforme: false, critico: true, observacao: 'Pedal <baixo>', foto_url: B.foto('freio') }), passo('x3', 'i2', 'Lataria', { conforme: false }), passo('x4', 'i2', 'Pneus', { ordem: 2 }), passo('x5', 'i3', 'Faróis', { conforme: false })],
  avisos: [{ id: 'k1', status: 'pendente', os_id: null, motivo_descarte: null }],
  itens: [item('q1', 'Pneus', 1), item('q2', 'Freio', 2, { critico: true, na_chegada: true, tipos_veiculo: ['carro', 'caminhonete'] }), item('q3', 'Coletes', 3, { tipos_veiculo: ['embarcacao'], na_saida: false, na_chegada: true }), item('q4', 'Item velho', 9, { ativo: false })],
})
const inspecoes = (page, { nivel = 'editar', ...op } = {}) => B.abrir(page, 'frota-inspecoes', { fontes: { vw_frota_inspecoes: 'feitas', frota_inspecao_itens: 'passos', vw_frota_comunicados_manutencao: 'avisos', frota_checklist_itens: 'itens' }, rpc: new Function('T', 'achar', `return { nivel_efetivo: () => '${nivel}' }`), ...op, tab: { ...conferencias(), ...op.tab } })

module.exports = { ...B, veiculos, contratos, inspecoes, veiculo, motorista, doc, contrato, fonte, feita, item, frota }
