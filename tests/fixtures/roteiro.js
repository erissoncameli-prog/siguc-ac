// Roteiro de primeiros cadastros: banco falso com a mesma lógica das migrations 476, 479, 480 e 486 (conferida de verdade em supabase/tests/roteiro). Dados INVENTADOS.
const { abrir, EU } = require('./banco-falso.js')
const ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const pessoa = (n, nome, x = {}) => ({ id: ID(n), nome_completo: nome, email: `p${n}@exemplo.invalid`, perfil: 'tecnico', cargo: null, ativo: true, ...x })

const dados = (x = {}) => ({
  eu: [{ super: true, quem: ['super', 'frota', 'patrimonio', 'patrimonio-chefia', 'ti', 'brigadas', 'biomonitor', 'bacias', 'agua', 'unidades', 'monitoramento', 'pesquisa', 'pessoal', 'projetos', 'contratos'], so: ['socio'] }],   // so: vê, mas não faz
  gente: [],   // { quem, id, nome }: quem mais pode, além do Super Admin
  usuarios: [pessoa(1, 'Pessoa de Teste', { perfil: 'super_admin' }), pessoa(2, 'Ana Lima', { cargo: 'Analista Ambiental' }), pessoa(3, 'Bruno Reis'), pessoa(4, 'Carla Consulta', { perfil: 'visualizador' }), pessoa(5, 'Zé Brigadista', { perfil: 'brigadista' })],
  setores: [['DEUC', 'Departamento de Unidades de Conservação'], ['SETLOG', 'Setorial de Transporte e Logística'], ['DITEC', 'Divisão de Tecnologia da Informação']].map(([sigla, nome], i) => ({ id: ID(100 + i), sigla, nome, tipo: 'departamento', ativo: true })),
  lotacoes: [{ id: ID(200), usuario_id: ID(1), unidade_org_id: ID(100), data_fim: null }, { id: ID(201), usuario_id: ID(4), unidade_org_id: ID(100), data_fim: null }],
  cargos: [{ id: ID(300), unidade_org_id: ID(101), denominacao: 'Chefe do SETLOG', ativo: true }, { id: ID(301), unidade_org_id: ID(102), denominacao: 'Chefe da DITEC', ativo: true }],
  ocup: [], cred: [], modulos: [{ id: ID(400), chave: 'patrimonio' }],
  donos: [{ id: ID(410), modulo_chave: 'frota', unidade_org_id: ID(101), unidade_sigla: 'SETLOG', unidade_nome: 'Setorial de Transporte e Logística' }, { id: ID(411), modulo_chave: 'chamados', unidade_org_id: ID(102), unidade_sigla: 'DITEC', unidade_nome: 'Divisão de Tecnologia da Informação' }],
  ucs: [{ id: ID(500), nome: 'APA Lago do Amapá', codigo: 'UC-009', ativo: true, esfera: 'estadual', status: 'criada', tem_plano_manejo: false }, { id: ID(501), nome: 'Parque de Teste', codigo: 'UC-010', ativo: true, esfera: 'estadual', status: 'criada', tem_plano_manejo: true }],
  // hoje é 16/12/2026: a temporada das brigadas acaba em 31/12 e o contrato de três pessoas já terminou
  brigadas: [{ id: ID(600), nome: 'Brigada Norte', ativa: true, temporada_inicio: '2026-06-10', temporada_fim: '2026-12-31', chefe_id: ID(610) }, { id: ID(601), nome: 'Brigada Sul', ativa: true, temporada_inicio: '2026-06-10', temporada_fim: '2026-12-31', chefe_id: null }],
  equipes: [{ id: ID(605), brigada_id: ID(600), nome: 'A', ativa: true }, { id: ID(606), brigada_id: ID(601), nome: 'A', ativa: true }, { id: ID(607), brigada_id: ID(601), nome: 'B', ativa: true }],
  brigadistas: [[610, 600, 'Alda Norte', 'chefe_brigada', '2026-12-10', 1], [611, 600, 'Beto Norte', 'brigadista', '2026-12-10', 1], [612, 601, 'Caio Sul', 'brigadista', '2026-12-10', 1], [613, 601, 'Dina Sul', 'brigadista', '2027-12-31', 0], [614, 601, 'Edu Sul', 'motorista', null, 1]]
    .map(([id, b, nome, funcao, fim, conta]) => ({ id: ID(id), brigada_id: ID(b), nome_completo: nome, funcao, status: 'ativo', cpf: '00000000191', email: null, data_fim: fim, usuario_id: conta ? ID(id + 100) : null, equipe_id: null, tipo_sanguineo: null, contato_emergencia_nome: null, contato_emergencia_telefone: null })),
  monitores: [{ id: ID(620), nome_completo: 'Fia Monitora', email: null, grupo_id: ID(625), funcao: 'monitor', status: 'ativo', usuario_id: null, data_fim: null }], grupos: [{ id: ID(625), nome: 'Grupo do Rio', temporada_fim: '2027-12-20' }],
  estacoes: [['Porto de Teste', 'fluviometrica'], ['Só Chuva', 'pluviometrica']].map(([nome, tipo], i) => ({ id: ID(630 + i), nome, tipo, codigo: `1360${i}`, rio: 'Rio Acre', municipio: 'Rio Branco', ativo: true, lat: null, lng: null, cota_atencao_cm: null, cota_alerta_cm: null, cota_inundacao_cm: null })),
  pontos: [{ id: ID(640), nome: 'Ponto da Ponte', rio: 'Rio Acre', municipio: 'Rio Branco', ativo: true, coordenada_conferida: false }], campanhas: [],
  modelos: [{ chave: 'a', versao: 2, titulo: 'Cancelamento', situacao: 'minuta' }, { chave: 'a', versao: 1, titulo: 'Velho', situacao: 'minuta' }, { chave: 'b', versao: 1, titulo: 'Retificação', situacao: 'validado' }], socio: { q: 0, k: 0, a: 0 }, leituras: 0, emails: [],
  prazos: [{ chave: 'analise', dias: 30, uteis: false, base: 'art. 7º, § 1º', conferido: false }, { chave: 'entrega_termos', dias: 30, uteis: false, base: 'prazo de trabalho; a norma não fixa', conferido: false }, { chave: 'ida_campo', dias: 5, uteis: true, base: 'art. 14', conferido: true }],
  cuida: [], ctr: [], portal: null, prj: [['asl', 'ASL Fase 2', 'tela'], ['rem', 'Projeto Um', 'metas', 'Banco Exemplo'], ['fc', 'Projeto Dois', 'entregas'], ['velho', 'Projeto Velho', 'entregas', null, 'encerrado']].map(([id, nome, medida, financiador, situacao]) => ({ id, nome, medida, financiador, situacao, responsavel: null })),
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
  brigadas: 'brigadas', equipes_brigada: 'equipes', brigadistas: 'brigadistas', monitores_biodiversidade: 'monitores', grupos_biomonitor: 'grupos', rh_estacoes: 'estacoes', vw_rh_estacoes_detalhe: 'estacoes', agua_pontos_coleta: 'pontos', agua_campanhas: 'campanhas', car_fundamentacao_modelos: 'modelos', pesquisa_prazos_regras: 'prazos',
}
// Roda dentro da página
const rpc = (T, achar, EU) => {
  const HOJE = '2026-12-16', eu = T.eu[0], CAT = [['setor', 'super', 1], ['chefia-transporte', 'super', 1], ['chefia-ti', 'super', 1], ['gestor-patrimonio', 'super', 1], ['cuida-contratos', 'super', 1], ['chefias', 'super'], ['servidores', 'pessoal'], ['responsavel-projeto', 'projetos'], ['contratos-vigentes', 'contratos', 1, 'cuida-contratos'], ['fonte', 'frota', 1], ['contrato', 'frota', 1, 'fonte'], ['veiculo', 'frota', 1], ['motorista', 'frota', 1],
    ['licenciamento', 'frota', 0, 'veiculo'], ['revisao', 'frota', 0, 'veiculo'], ['compras', 'patrimonio', 1], ['donos', 'patrimonio'], ['vida-util', 'patrimonio-chefia'], ['expediente', 'ti'], ['computadores', 'ti'],
    ['temporada', 'brigadas', 1], ['contratos-brigada', 'brigadas', 1, 'temporada'], ['chefe-brigada', 'brigadas', 1, 'contratos-brigada'], ['equipe-brigada', 'brigadas', 0, 'contratos-brigada'], ['contato-emergencia', 'brigadas', 0, 'contratos-brigada'], ['acesso-brigada', 'brigadas', 0, 'contratos-brigada'], ['contratos-monitor', 'biomonitor', 1], ['acesso-monitor', 'biomonitor', 1, 'contratos-monitor'],
    ['cotas', 'bacias', 1], ['lugar-estacao', 'bacias'], ['relatorio-rios', 'bacias'], ['lugar-ponto', 'agua'], ['campanha-agua', 'agua'], ['situacao-uc', 'unidades'], ['contato-uc', 'unidades'], ['plano-manejo', 'unidades'], ['modelos-imac', 'monitoramento', 1], ['prazos-pesquisa', 'pesquisa'], ['questionario', 'socio', 1], ['campanha-socio', 'socio', 1, 'questionario'], ['aplicadores', 'socio', 1, 'campanha-socio'], ['perfil', 'todos']]
  const um = l => [l.length ? 0 : 1, 1], n = (l, falta) => [l.filter(falta).length, l.length], ativos = () => T.brigadistas.filter(p => p.status === 'ativo'), ocupa = n => T.ocup.find(o => o.cargo_id === T.cargos[n].id), pode = o => o && (T.usuarios.find(u => u.id === o.usuario_id) || {}).perfil !== 'visualizador'
  const mesa = () => T.usuarios.filter(u => u.ativo && u.perfil !== 'brigadista'), vivos = () => T.veiculos.filter(v => v.ativo !== false && v.status !== 'baixado')
  const conta = {
    setor: () => [mesa().filter(u => !T.lotacoes.some(l => l.usuario_id === u.id) && !T.ocup.some(o => o.usuario_id === u.id)).length, mesa().length], 'chefia-transporte': () => [pode(ocupa(0)) ? 0 : 1, 1], 'chefia-ti': () => [pode(ocupa(1)) ? 0 : 1, 1], 'gestor-patrimonio': () => um(T.cred),
    'cuida-contratos': () => um(T.cuida), 'contratos-vigentes': () => um(T.ctr), 'responsavel-projeto': () => n(T.prj.filter(p => p.medida !== 'tela' && p.situacao !== 'encerrado'), p => !p.responsavel),
    chefias: () => [12, 20], servidores: () => um(T.servidores), fonte: () => um(T.fontes), contrato: () => um(T.contratos), veiculo: () => um(vivos()), motorista: () => um(T.motoristas), licenciamento: () => [vivos().filter(v => !T.docs.some(d => d.veiculo_id === v.id && d.data_vencimento)).length, vivos().length], revisao: () => [vivos().length, vivos().length],
    compras: () => { const l = T.plano.filter(p => p.comprado); return [l.filter(p => !p.fechado && (p.quantidade == null || p.com_ficha < p.quantidade)).length, l.length] }, donos: () => n(T.projetos.filter(p => T.plano.some(c => c.comprado && c.projeto === p.codigo)), p => p.titularidade === 'a_confirmar'), 'vida-util': () => [T.categorias.filter(c => !c.conferida).length, T.categorias.length],
    expediente: () => [T.exp[0].conferido ? 0 : 1, 1], computadores: () => um(T.equip),
    temporada: () => n(T.brigadas.filter(b => b.ativa), b => b.temporada_fim <= '2027-01-15'), 'contratos-brigada': () => n(ativos(), p => p.data_fim && p.data_fim < HOJE), 'chefe-brigada': () => n(T.brigadas.filter(b => b.ativa), b => !b.chefe_id), 'equipe-brigada': () => n(ativos().filter(p => p.funcao === 'brigadista'), p => !p.equipe_id),
    'contato-emergencia': () => n(ativos(), p => !p.contato_emergencia_telefone), 'acesso-brigada': () => n(ativos(), p => !p.usuario_id), 'contratos-monitor': () => n(T.monitores.filter(m => m.status === 'ativo'), m => m.data_fim && m.data_fim < HOJE), 'relatorio-rios': () => um(T.emails), 'prazos-pesquisa': () => n(T.prazos, p => !p.conferido), 'acesso-monitor': () => n(T.monitores.filter(m => m.status === 'ativo' && !(m.data_fim < HOJE)), m => !m.usuario_id), cotas: () => n(T.estacoes.filter(e => e.tipo !== 'pluviometrica'), e => e.cota_atencao_cm == null && e.cota_alerta_cm == null && e.cota_inundacao_cm == null), 'lugar-estacao': () => n(T.estacoes, e => !e.geom),
    'lugar-ponto': () => n(T.pontos, p => !p.coordenada_conferida), 'campanha-agua': () => um(T.campanhas), 'situacao-uc': () => [T.ucs.every(u => u.status === 'criada') ? T.ucs.length : 0, T.ucs.length], 'contato-uc': () => n(T.ucs, u => !u.telefone_contato && !u.email_contato), 'plano-manejo': () => n(T.ucs.filter(u => u.tem_plano_manejo), u => !u.plano_manejo_ano),
    'modelos-imac': () => [1, 2], questionario: () => [T.socio.q ? 0 : 1, 1], 'campanha-socio': () => [T.socio.k ? 0 : 1, 1], aplicadores: () => [T.socio.a ? 0 : 1, 1],
  }
  const padroes = () => { for (const l of [T.fontes, T.contratos, T.veiculos, T.motoristas]) for (const d of l) d.ativo ??= true; for (const e of T.estacoes) if (e.geom && e.lat == null) [e.lng, e.lat] = e.geom.match(/-?[\d.]+/g).slice(1).map(Number) }   // o que o banco preenche sozinho
  const passos = () => (padroes(), CAT.filter(([, q]) => q === 'todos' || eu.quem.includes(q) || (eu.so || []).includes(q)).map(([passo, quem, trava, dep]) => {
    if (quem === 'todos') {
      const u = T.usuarios.find(z => z.id === EU), a = T.adiados.find(z => z.passo === passo), falta = (u.foto_url ? 0 : 1) + (u.telefone ? 0 : 1), nao = !!falta && !!a && a.ate === '9999-12-31'
      return { passo, quem, trava: false, falta, total: 2, feito: nao || !falta, como: nao ? 'nao_se_aplica' : 'dado', em: HOJE + 'T12:00:00Z', motivo: nao ? 'você preferiu não informar' : null, por: null, espera: null, aviso: null, adiado: !nao && a ? a.ate : null, meu: true, pode: true, lembrar: !!falta && !a, gente: [] }
    }
    let f = T.feitos.find(x => x.passo === passo), n = [null, null], espera = null
    if (!f) { if (dep && !T.feitos.some(x => x.passo === dep) && !(CAT.find(c => c[0] === dep)[1] !== quem && !conta[dep]()[0])) espera = dep; else { n = conta[passo](); if (!n[0]) T.feitos.push(f = { passo, como: 'dado', em: HOJE + 'T12:00:00Z' }) } }
    const gente = T.gente.filter(g => g.quem === quem).map(({ id, nome }) => ({ id, nome })), a = T.adiados.find(x => x.passo === passo), meu = !eu.super || quem === 'super' || !gente.length, o = passo === 'chefia-transporte' && !f && ocupa(0)
    return { passo, quem, trava: !!trava, falta: f ? null : n[0], total: f ? null : n[1], feito: !!f, como: f ? f.como : null, em: f ? f.em : null, motivo: f ? f.motivo || null : null, por: f ? f.por || null : null, espera, aviso: o ? { id: o.usuario_id, nome: T.usuarios.find(u => u.id === o.usuario_id).nome_completo } : null, adiado: a ? a.ate : null, meu, pode: eu.quem.includes(quem), oculto: passo === 'relatorio-rios' && !f && !T.leituras, lembrar: !f && !espera && meu && !a, gente }
  }))
  const muda = (l, k, a, x) => { Object.assign(l.find(i => i.codigo === a), x); return null }
  return {
    roteiro_passos: () => ({ super: eu.super, hoje: HOJE, passos: passos() }),
    roteiro_adiar: a => { T.adiados.push({ passo: a.p_passo, ate: '2026-12-23' }); return '2026-12-23' },
    roteiro_nao_se_aplica: a => { if (a.p_passo === 'perfil') { T.adiados.push({ passo: 'perfil', ate: '9999-12-31' }); return null } T.feitos.push({ passo: a.p_passo, como: 'nao_se_aplica', motivo: a.p_motivo, por: 'Pessoa de Teste', em: HOJE + 'T12:00:00Z' }); return null },
    rh_relatorio_emails_lista: () => T.emails, rh_relatorio_emails_salvar: a => { T.emails = a.p_emails; return null }, pesq_prazo_conferir: a => { Object.assign(T.prazos.find(p => p.chave === a.p_chave), { dias: a.p_dias, uteis: a.p_uteis, conferido: true }); return null },
    roteiro_reabrir: a => { if (a.p_passo === 'perfil') { T.adiados = T.adiados.filter(x => x.passo !== 'perfil'); return null } T.feitos.splice(T.feitos.findIndex(f => f.passo === a.p_passo), 1); return null },
    ct_cuidador: a => { T.cuida.push(a.p_usuario); return null }, ct_dados: () => ({ contratos: T.ctr, portal: T.portal }), prj_dados: () => ({ projetos: T.prj }), prj_contas: () => T.usuarios.filter(u => u.ativo && u.perfil !== 'brigadista').map(u => ({ id: u.id, nome: u.nome_completo, setor: u.id.endsWith('2') ? 'DEUC' : null })),
    prj_salvar: a => { T.prj.find(p => p.id === a.p_codigo).responsavel = T.usuarios.find(u => u.id === a.p.responsavel_id).nome_completo; return a.p_codigo },
    pat_dados: () => ({ bens: [], plano: T.plano, projetos: T.projetos, categorias: T.categorias }),
    pat_projeto_salvar: a => muda(T.projetos, 'codigo', a.p_codigo, a.p), pat_categoria_salvar: a => muda(T.categorias, 'codigo', a.p_codigo, { vida_util_meses: a.p_vida, residual_pct: a.p_residual, conferida: a.p_conferida }),
    agua_campanha_salvar: a => { T.campanhas.push({ ano: a.p_ano, ordem: a.p_ordem, data_inicio: a.p_inicio }); return null },
    chamados_lista: () => ({ expediente: T.exp[0] }), chamado_expediente_salvar: a => { Object.assign(T.exp[0], a.p, { conferido: true }); return null },
    tarefa_criar: a => { T.tarefas.push(a.p); return 'tarefa1' }, tarefas_lista: () => [],
  }
}
const roteiro = (page, { x, tela = 'primeiros-cadastros', ...o } = {}) => abrir(page, tela, { tab: dados(x), fontes: FONTES, rpc: rpc.toString(), ...o })
module.exports = { roteiro, dados, FONTES, rpc, ID, EU, pessoa }
