// Dados INVENTADOS das telas de cadastro (Usuários, Unidades, Estrutura, Brigadas, Biomonitor) sobre o banco falso.
const B = require('./banco-falso.js')
const { em, dia, EU } = B

// Edge Functions: responde e guarda o que a tela mandou em page.__servidor
async function servidor(page, respostas = {}) {
  page.__servidor = []
  await page.route('**/functions/v1/**', async r => {
    const fn = new URL(r.request().url()).pathname.split('/').pop()
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } })
    page.__servidor.push({ fn, args: r.request().postDataJSON() })
    const x = respostas[fn] || { ok: true }
    return r.fulfill({ status: x.error ? 400 : 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(x) })
  })
}

// ── Usuários ──
const pessoa = (id, nome, perfil, x = {}) => ({ id, nome_completo: nome, email: `${id}@exemplo.invalid`, perfil, ativo: true, cargo: null, telefone: null, uc_id: null, unidades_conservacao: null, foto_url: null, ultimo_login: em(-2), bloqueado_ate: null, deve_trocar_senha: false, criado_em: em(-300), ...x })
const uc1 = { id: 'u1', codigo: 'UC-901', nome: "Floresta d'Água" }
const gente = perfil => [
  pessoa(EU, 'Pessoa de Teste', perfil),
  pessoa('p1', "Ana D'Ávila Teste", 'gestor', { cargo: 'Analista', uc_id: 'u1', unidades_conservacao: uc1, telefone: '(68) 90000-0001' }),
  pessoa('p2', 'Beto Teste', 'tecnico', { ultimo_login: null, deve_trocar_senha: true }),
  pessoa('p3', 'Caio Teste', 'brigadista', { ultimo_login: null, deve_trocar_senha: true }),
  pessoa('p4', 'Dora Teste', 'gestor', { bloqueado_ate: em(0, 1) }),
  pessoa('p5', 'Enzo Teste', 'visualizador', { ativo: false }),
]
const setores = [{ id: 's1', sigla: 'DEUC', nome: 'Departamento de Teste', ativo: true }, { id: 's2', sigla: 'DIMA', nome: 'Diretoria de Teste', ativo: true }]
async function usuarios(page, { respostas, ...op } = {}) {
  await B.abrir(page, 'usuarios', { fontes: { usuarios: 'gente', unidades_conservacao: 'ucs', unidades_organizacionais: 'setores' }, rpc: T => ({ admin_atualizar_foto_usuario: a => { T.gente.find(u => u.id === a.p_usuario_id).foto_url = a.p_url; return a.p_url } }),
    ...op, tab: { gente: gente(op.perfil || 'super_admin'), ucs: [{ ...uc1, ativo: true }], setores, ...op.tab } })
  await servidor(page, respostas)   // depois: a última rota registrada é a que vale
}

// ── Unidades ──
const uc = (id, codigo, nome, x = {}) => ({ id, codigo, nome, sigla: null, categoria: 'APA', grupo: 'uso_sustentavel', esfera: 'estadual', status: 'criada', area_ha: 5200.5, ato_criacao: 'Decreto de teste nº 1', data_criacao: '2005-07-14', municipios: ['Rio Branco'], regional: 'baixo_acre', observacoes: null,
  centroide: { type: 'Point', coordinates: [-67.81, -9.97] }, gestor_id: null, gestor: null, ativo: true, ...x })
const doc = (id, titulo, u, x = {}) => ({ id, titulo, tipo: 'plano_manejo', uc_id: u && u.id, unidades_conservacao: u && { id: u.id, nome: u.nome, codigo: u.codigo }, arquivo_url: `https://exemplo.invalid/${id}.pdf`, arquivo_nome: id + '.pdf', data_documento: null, descricao: null, publico: true, ...x })
function acervo() {
  const a = uc('u1', 'UC-901', "Floresta d'Água", { gestor_id: 'p1', gestor: { id: 'p1', nome_completo: "Ana D'Ávila Teste", ativo: true, email: 'p1@exemplo.invalid', telefone: null } })
  return {
    ucs: [a, uc('u2', 'UC-902', 'Área Dois'), uc('u3', 'UC-903', 'Área Três', { gestor_id: 'p9', gestor: { id: 'p9', nome_completo: 'Gil Teste', ativo: false } }),
      uc('u4', 'UC-904', 'Área Quatro', { gestor_id: 'p1', gestor: a.gestor, regional: null }), uc('u5', 'UC-905', 'Parque Cinco', { esfera: 'federal', categoria: 'PI', grupo: 'protecao_integral', regional: null, area_ha: 837555 })],
    docs: [doc('d1', 'Plano de manejo <2009>', a), doc('d2', 'Decreto de criação', a, { tipo: 'decreto_criacao' }), doc('d3', 'Regimento interno', null, { tipo: 'outro', publico: false })],
  }
}
const unidades = (page, { chefia = true, ...op } = {}) => B.abrir(page, 'unidades', { fontes: { unidades_conservacao: 'ucs', documentos: 'docs', usuarios: 'gente' },
  rpc: new Function('T', 'achar', `return { imac_minha_visao: () => ({ chefia: ${chefia} }) }`), ...op, tab: { ...acervo(), gente: gente(op.perfil || 'super_admin'), ...op.tab } })

// ── Estrutura Organizacional ──
const setor = (id, sigla, nome, tipo, pai_id, x = {}) => ({ id, sigla, nome, tipo, pai_id, ativo: true, criado_em: em(-300), ...x })
const cargo = (s, titular, x = {}) => ({ cargo_id: 'c' + s.id, denominacao: 'Chefia ' + s.nome, nivel: 'chefe_deuc', simbolo: null, unidade_sigla: s.sigla, unidade_nome: s.nome, titular_id: titular && titular.id, titular_nome: titular && titular.nome_completo, titular_desde: titular ? '2026-03-02' : null, portaria_nomeacao: titular ? 'Portaria nº 1/2026' : null, substituto_id: null, substituto_nome: null, delegacao_fim: null, ...x })
function organograma(perfil) {
  const g = gente(perfil).filter(p => p.ativo), [, ana, beto, , dora] = g
  const sec = setor('s1', 'SEC', 'Secretaria de Teste', 'secretaria', null), dir = setor('s2', 'DIR', 'Diretoria de Teste', 'diretoria', 's1'), dep = setor('s3', 'DEP', "Departamento d'Água", 'departamento', 's2'), nuc = setor('s4', 'NUC', 'Núcleo de Teste', 'nucleo', 's3'), velho = setor('s5', 'OLD', 'Setor Antigo', 'setor', 's2', { ativo: false })
  const cargos = [cargo(sec, dora), cargo(dir, ana, { substituto_id: 'p2', substituto_nome: beto.nome_completo, delegacao_fim: dia(5) }), cargo(dep, null), cargo(nuc, null)]
  const cred = (id, x) => ({ id, usuario_id: 'p2', usuario_nome: beto.nome_completo, modulo_id: 'm1', modulo_nome: 'Frota', nivel: 'editar', data_inicio: dia(-80), data_fim: dia(10), dias_restantes: 10, justificativa: 'Precisa lançar as viagens da diretoria.', portaria: null, concedido_por_nome: 'Pessoa de Teste', concedido_em: em(-80), revogado_em: null, renovado_de: null, situacao: 'ativo', ...x })
  return {
    gente: g, setores: [sec, dir, dep, nuc, velho], cargos,
    cargosTodos: cargos.map(c => ({ id: c.cargo_id, denominacao: c.denominacao, nivel: c.nivel, ativo: true, unidades_organizacionais: { sigla: c.unidade_sigla, nome: c.unidade_nome } })),
    ocup: [{ id: 'o1', cargo_id: 'cs1', usuario_id: 'p4', data_inicio: '2026-03-02', data_fim: null, portaria: 'Portaria nº 1/2026', usuarios: { nome_completo: dora.nome_completo } }, { id: 'o2', cargo_id: 'cs2', usuario_id: 'p1', data_inicio: '2026-03-02', data_fim: null, portaria: null, usuarios: { nome_completo: ana.nome_completo } },
      { id: 'o3', cargo_id: 'cs2', usuario_id: 'p4', data_inicio: '2024-01-10', data_fim: '2026-03-01', portaria: 'Portaria nº 9/2024', usuarios: { nome_completo: dora.nome_completo } }],
    subst: [{ id: 'd1', cargo_id: 'cs2', delegante_id: 'p1', delegado_id: 'p2', data_inicio: dia(-2), data_fim: dia(5), motivo: 'ferias', portaria: null, ativa: true, cargos: { denominacao: cargos[1].denominacao }, delegante: { nome_completo: ana.nome_completo }, delegado: { nome_completo: beto.nome_completo } }],
    lotacoes: [{ id: 'l1', usuario_id: 'p2', usuario_nome: beto.nome_completo, unidade_org_id: 's3', unidade_sigla: 'DEP', unidade_nome: dep.nome, principal: true, data_inicio: '2026-05-04', portaria: null, observacoes: null }, { id: 'l2', usuario_id: 'p2', usuario_nome: beto.nome_completo, unidade_org_id: 's4', unidade_sigla: 'NUC', unidade_nome: nuc.nome, principal: false, data_inicio: '2026-12-16', portaria: null, observacoes: null }],
    modulos: [{ id: 'm1', chave: 'frota', nome: 'Frota', grupo: 'Frota', exige_lotacao: true, ativo: true }, { id: 'm2', chave: 'mapa', nome: 'Mapa', grupo: 'Gestão', exige_lotacao: false, ativo: true }],
    donos: [{ id: 'x1', modulo_id: 'm1', modulo_chave: 'frota', modulo_nome: 'Frota', unidade_org_id: 's3', unidade_sigla: 'DEP', unidade_nome: dep.nome, nivel_concedido: 'editar', observacoes: null }],
    cred: [cred('k1'), cred('k2', { situacao: 'revogado', data_fim: dia(20), dias_restantes: 20, revogado_em: em(-3), revogado_por_nome: 'Pessoa de Teste', revogado_motivo: 'Mudou de setor.' })],
  }
}
const estrutura = (page, op = {}) => B.abrir(page, 'estrutura-organizacional', {
  fontes: { cargos_atuais: 'cargos', cargos: 'cargosTodos', usuarios: 'gente', cargo_ocupacoes: 'ocup', delegacoes_temporarias: 'subst', unidades_organizacionais: 'setores', vw_lotacoes_vigentes: 'lotacoes', usuario_lotacoes: 'lotacoes', modulos: 'modulos', vw_modulo_unidades: 'donos', modulo_unidades: 'donos', vw_credenciamentos: 'cred', credenciamentos: 'cred' },
  ...op, tab: { ...organograma(op.perfil || 'super_admin'), ...op.tab } })

// ── Brigadas ──
const brig = (id, nome, x = {}) => ({ id, nome, uc_id: 'u1', unidades_conservacao: { nome: uc1.nome, sigla: 'FA' }, regional: 'purus', tipo: 'mista', fonte_recurso: 'rem', vagas_previstas: 10, temporada_inicio: dia(-200), temporada_fim: dia(20), numero_contrato: null, chefe_id: null,
  coordenador_contato: null, observacoes: null, ativa: true, ...x })
const bg = (id, nome, brigada_id, x = {}) => ({ id, nome_completo: nome, cpf: '000.000.000-00', brigada_id, funcao: 'brigadista', status: 'ativo', usuario_id: 'conta-' + id, conta: { ativo: true, email: `${id}@exemplo.invalid` }, data_inicio: dia(-200), data_fim: dia(60), equipe_id: null,
  treinamento_basico: false, foto_url: null, fonte_recurso: 'outro', tipo_vinculo: 'voluntario', ...x })
function brigadas_() {
  return {
    ucs: [{ ...uc1, ativo: true, regional: 'purus' }, { id: 'u2', codigo: 'UC-902', nome: 'Área Dois', ativo: true, regional: 'jurua' }],
    brigadas: [brig('b1', "Brigada D'Oeste", { chefe_id: 'g1', numero_contrato: '900/2026', coordenador_contato: '(68) 90000-0100', observacoes: 'Alojamento na sede.' }), brig('b2', 'Brigada Norte'), brig('b3', 'Brigada Sul', { regional: 'jurua', temporada_fim: dia(-3), chefe_id: 'g4' }), brig('b4', 'Brigada Antiga', { ativa: false })],
    pessoas: [bg('g1', "Ana D'Ávila Teste", 'b1', { equipe_id: 'e1', telefone: '(68) 90000-0001', tipo_sanguineo: 'O+', treinamento_basico: true }), bg('g2', 'Beto Teste', 'b1', { usuario_id: null, conta: null }), bg('g3', 'Caio Teste', 'b2', { funcao: 'chefe_brigada', data_fim: dia(-6) }),
      bg('g4', 'Dora Teste', 'b3', { funcao: 'gestor', status: 'afastado' }), bg('g5', 'Enzo Teste', 'b1', { status: 'encerrado', data_fim: dia(-100) })],
    equipes: [{ id: 'e1', brigada_id: 'b1', nome: 'A', lider_id: 'g1', ativa: true }, { id: 'e2', brigada_id: 'b1', nome: 'B', lider_id: null, ativa: true }, { id: 'e3', brigada_id: 'b2', nome: 'A', lider_id: null, ativa: true }],
    diario: [{ id: 'd1', brigada_id: 'b1', uc_id: 'u1', tipo: 'treinamento', data_inicio: '2026-12-10T13:30:00+00:00', data_fim: null, localidade: 'Sede', num_brigadistas: 8, area_afetada_ha: null, descricao: "Uso de bomba d'água", resultado: null }],
    equip: [{ id: 'q1', brigada_id: 'b1', descricao: 'Abafador', quantidade: 6, condicao: 'bom', valor_aquisicao: 120.5 }, { id: 'q2', brigada_id: 'b2', descricao: 'Motosserra', quantidade: 1, condicao: 'inoperante' }],
    ativ: [{ id: 'a1', slug: 'fogo', label: 'Combate a fogo', icone: '🔥', naturezas: ['combate'], ordem: 1, ativo: true }, { id: 'a2', slug: 'plantio', label: 'Plantio', icone: '🌱', naturezas: ['prevencao', 'monitoramento'], ordem: 2, ativo: false }],
    registros: [{ id: 'r1', fotos_urls: ['http://supabase.falso/storage/v1/object/public/registros-campo/x/1.jpg', 'http://supabase.falso/storage/v1/object/public/registros-campo/x/2.jpg'] }, { id: 'r2', fotos_urls: null }], fauna: [{ id: 'f1', fotos_urls: [] }],
  }
}
async function brigadas(page, { respostas, ...op } = {}) {
  await B.abrir(page, 'admin-brigadas', { fontes: { unidades_conservacao: 'ucs', brigadas: 'brigadas', brigadistas: 'pessoas', equipes_brigada: 'equipes', atividades_brigada: 'diario', equipamentos_brigada: 'equip', atividades_campo_catalogo: 'ativ', registros_campo: 'registros', registro_fauna: 'fauna' },
    rpc: T => ({ admin_atualizar_foto_usuario: a => a.p_url, zerar_registros_campo: () => { const f = T.registros.flatMap(r => r.fotos_urls || []); T.registros = []; T.fauna = []; return { registros_deletados: 2, fauna_deletada: 1, fotos_paths: f } } }),
    ...op, tab: { ...brigadas_(), ...op.tab } })
  await servidor(page, respostas)
}

module.exports = { ...B, brigadas, servidor, pessoa, gente, usuarios, uc, doc, acervo, unidades, organograma, estrutura }
