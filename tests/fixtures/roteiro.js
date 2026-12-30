// Roteiro de primeiros cadastros: banco falso com a mesma lógica da migration 476 (conferida de verdade em supabase/tests/roteiro). Dados INVENTADOS.
const { abrir, EU } = require('./banco-falso.js')
const ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const pessoa = (n, nome, x = {}) => ({ id: ID(n), nome_completo: nome, email: `p${n}@exemplo.invalid`, perfil: 'tecnico', cargo: null, ativo: true, ...x })

const dados = (x = {}) => ({
  eu: [{ super: true, quem: ['super', 'frota', 'patrimonio', 'patrimonio-chefia', 'ti'] }],
  gente: [],   // { quem, id, nome }: quem mais pode, além do Super Admin
  usuarios: [pessoa(1, 'Pessoa de Teste', { perfil: 'super_admin' }), pessoa(2, 'Ana Lima', { cargo: 'Analista Ambiental' }), pessoa(3, 'Bruno Reis'), pessoa(4, 'Carla Consulta', { perfil: 'visualizador' }), pessoa(5, 'Zé Brigadista', { perfil: 'brigadista' })],
  setores: [['DEUC', 'Departamento de Unidades de Conservação'], ['SETLOG', 'Setorial de Transporte e Logística'], ['DITEC', 'Divisão de Tecnologia da Informação']].map(([sigla, nome], i) => ({ id: ID(100 + i), sigla, nome, tipo: 'departamento', ativo: true })),
  lotacoes: [{ id: ID(200), usuario_id: ID(1), unidade_org_id: ID(100), data_fim: null }, { id: ID(201), usuario_id: ID(4), unidade_org_id: ID(100), data_fim: null }],
  cargos: [{ id: ID(300), unidade_org_id: ID(101), denominacao: 'Chefe do SETLOG', ativo: true }, { id: ID(301), unidade_org_id: ID(102), denominacao: 'Chefe da DITEC', ativo: true }],
  ocup: [], cred: [], modulos: [{ id: ID(400), chave: 'patrimonio' }],
  donos: [{ id: ID(410), modulo_chave: 'frota', unidade_org_id: ID(101), unidade_sigla: 'SETLOG', unidade_nome: 'Setorial de Transporte e Logística' }, { id: ID(411), modulo_chave: 'chamados', unidade_org_id: ID(102), unidade_sigla: 'DITEC', unidade_nome: 'Divisão de Tecnologia da Informação' }],
  ucs: [{ id: ID(500), nome: 'APA Lago do Amapá', codigo: 'UC-009', ativo: true }],
  servidores: [], fontes: [], contratos: [], veiculos: [], motoristas: [], docs: [], planos: [], equip: [], feitos: [], adiados: [], tarefas: [],
  exp: [{ manha_ini: '08:00', manha_fim: '12:00', tarde_ini: '14:00', tarde_fim: '18:00', conferido: false }],
  plano: [{ projeto: 'fundo-amazonia', projeto_nome: 'Fundo Amazônia', item: '1.13', nome: 'Cadeira giratória', quantidade: 6, com_ficha: 0, comprado: true, fechado: null }, { projeto: 'asl', projeto_nome: 'ASL Fase 2', item: '0007', nome: 'Combate a incêndios', quantidade: null, com_ficha: 0, comprado: true, fechado: null },
    { projeto: 'fundo-amazonia', projeto_nome: 'Fundo Amazônia', item: '1.14', nome: 'Servidor', quantidade: 1, com_ficha: 0, comprado: false, fechado: null }],
  projetos: [{ codigo: 'fundo-amazonia', nome: 'Fundo Amazônia', financiador: 'Banco Exemplo', contrato: null, titularidade: 'a_confirmar', frase_etiqueta: 'Comprado com recursos do projeto', ativo: true }, { codigo: 'asl', nome: 'ASL Fase 2', financiador: null, contrato: null, titularidade: 'a_confirmar', frase_etiqueta: null, ativo: true }],
  categorias: [{ codigo: 'informatica', nome: 'Computadores e informática', vida_util_meses: 60, residual_pct: 10, conferida: false, ativo: true }, { codigo: 'moveis', nome: 'Mobiliário', vida_util_meses: 120, residual_pct: 10, conferida: false, ativo: true }],
  ...x,
})
const FONTES = {
  usuarios: 'usuarios', unidades_organizacionais: 'setores', usuario_lotacoes: 'lotacoes', cargos: 'cargos', cargo_ocupacoes: 'ocup', credenciamentos: 'cred', modulos: 'modulos', vw_modulo_unidades: 'donos', unidades_conservacao: 'ucs',
  frota_fontes_recurso: 'fontes', frota_contratos_combustivel: 'contratos', frota_veiculos: 'veiculos', frota_motoristas: 'motoristas', frota_veiculo_documentos: 'docs',
}
// Roda dentro da página
const rpc = (T, achar, EU) => {
  const HOJE = '2026-12-16', eu = T.eu[0], CAT = [['setor', 'super', 1], ['chefia-transporte', 'super', 1], ['chefia-ti', 'super', 1], ['gestor-patrimonio', 'super', 1], ['chefias', 'super'], ['servidores', 'super'], ['fonte', 'frota', 1], ['contrato', 'frota', 1, 'fonte'], ['veiculo', 'frota', 1], ['motorista', 'frota', 1],
    ['licenciamento', 'frota', 0, 'veiculo'], ['revisao', 'frota', 0, 'veiculo'], ['compras', 'patrimonio', 1], ['donos', 'patrimonio'], ['vida-util', 'patrimonio-chefia'], ['expediente', 'ti'], ['computadores', 'ti']]
  const um = l => [l.length ? 0 : 1, 1], ocupa = n => T.ocup.find(o => o.cargo_id === T.cargos[n].id), pode = o => o && (T.usuarios.find(u => u.id === o.usuario_id) || {}).perfil !== 'visualizador'
  const mesa = () => T.usuarios.filter(u => u.ativo && u.perfil !== 'brigadista'), vivos = () => T.veiculos.filter(v => v.ativo !== false && v.status !== 'baixado')
  const conta = {
    setor: () => [mesa().filter(u => !T.lotacoes.some(l => l.usuario_id === u.id) && !T.ocup.some(o => o.usuario_id === u.id)).length, mesa().length], 'chefia-transporte': () => [pode(ocupa(0)) ? 0 : 1, 1], 'chefia-ti': () => [pode(ocupa(1)) ? 0 : 1, 1], 'gestor-patrimonio': () => um(T.cred),
    chefias: () => [12, 20], servidores: () => um(T.servidores), fonte: () => um(T.fontes), contrato: () => um(T.contratos), veiculo: () => um(vivos()), motorista: () => um(T.motoristas), licenciamento: () => [vivos().filter(v => !T.docs.some(d => d.veiculo_id === v.id && d.data_vencimento)).length, vivos().length], revisao: () => [vivos().length, vivos().length],
    compras: () => { const l = T.plano.filter(p => p.comprado); return [l.filter(p => !p.fechado && (p.quantidade == null || p.com_ficha < p.quantidade)).length, l.length] }, donos: () => [T.projetos.filter(p => p.titularidade === 'a_confirmar').length, T.projetos.length], 'vida-util': () => [T.categorias.filter(c => !c.conferida).length, T.categorias.length],
    expediente: () => [T.exp[0].conferido ? 0 : 1, 1], computadores: () => um(T.equip),
  }
  const padroes = () => { for (const l of [T.fontes, T.contratos, T.veiculos, T.motoristas]) for (const d of l) d.ativo ??= true }   // o que o banco preenche sozinho
  const passos = () => (padroes(), CAT.filter(([, q]) => eu.quem.includes(q)).map(([passo, quem, trava, dep]) => {
    let f = T.feitos.find(x => x.passo === passo), n = [null, null], espera = null
    if (!f) { if (dep && !T.feitos.some(x => x.passo === dep)) espera = dep; else { n = conta[passo](); if (!n[0]) T.feitos.push(f = { passo, como: 'dado', em: HOJE + 'T12:00:00Z' }) } }
    const gente = T.gente.filter(g => g.quem === quem).map(({ id, nome }) => ({ id, nome })), a = T.adiados.find(x => x.passo === passo), meu = !eu.super || quem === 'super' || !gente.length, o = passo === 'chefia-transporte' && !f && ocupa(0)
    return { passo, quem, trava: !!trava, falta: f ? null : n[0], total: f ? null : n[1], feito: !!f, como: f ? f.como : null, em: f ? f.em : null, motivo: f ? f.motivo || null : null, por: f ? f.por || null : null, espera, aviso: o ? { id: o.usuario_id, nome: T.usuarios.find(u => u.id === o.usuario_id).nome_completo } : null, adiado: a ? a.ate : null, meu, lembrar: !f && !espera && meu && !a, gente }
  }))
  const muda = (l, k, a, x) => { Object.assign(l.find(i => i.codigo === a), x); return null }
  return {
    roteiro_passos: () => ({ super: eu.super, hoje: HOJE, passos: passos() }),
    roteiro_adiar: a => { T.adiados.push({ passo: a.p_passo, ate: '2026-12-23' }); return '2026-12-23' },
    roteiro_nao_se_aplica: a => { T.feitos.push({ passo: a.p_passo, como: 'nao_se_aplica', motivo: a.p_motivo, por: 'Pessoa de Teste', em: HOJE + 'T12:00:00Z' }); return null },
    roteiro_reabrir: a => { T.feitos.splice(T.feitos.findIndex(f => f.passo === a.p_passo), 1); return null },
    pat_dados: () => ({ plano: T.plano, projetos: T.projetos, categorias: T.categorias }),
    pat_projeto_salvar: a => muda(T.projetos, 'codigo', a.p_codigo, a.p), pat_categoria_salvar: a => muda(T.categorias, 'codigo', a.p_codigo, { vida_util_meses: a.p_vida, residual_pct: a.p_residual, conferida: a.p_conferida }),
    chamados_lista: () => ({ expediente: T.exp[0] }), chamado_expediente_salvar: a => { Object.assign(T.exp[0], a.p, { conferido: true }); return null },
    tarefa_criar: a => { T.tarefas.push(a.p); return 'tarefa1' }, tarefas_lista: () => [],
  }
}
const roteiro = (page, { x, tela = 'primeiros-cadastros', ...o } = {}) => abrir(page, tela, { tab: dados(x), fontes: FONTES, rpc: rpc.toString(), ...o })
module.exports = { roteiro, dados, FONTES, rpc, ID, EU, pessoa }
