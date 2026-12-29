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
    serv: [],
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
// Servidores sem conta: as mesmas respostas do banco, sem as recusas (essas são testadas em supabase/tests/organograma)
const semConta = (id, nome, unidade_id, x = {}) => ({ id, nome, funcao: null, unidade_id, chefia: false, ativo: true, foto_url: null, foto_em: null, foto_por: null, usuario_id: null, conta: null, parecida: null, ...x })
const rpcServidores = T => ({
  servidores_lista: () => T.serv,
  servidor_salvar: a => { const p = a.p, s = T.serv.find(x => x.id === p.id); if (s) Object.assign(s, p); else T.serv.push({ id: 'srv' + (T.serv.length + 1), funcao: null, chefia: false, ativo: true, foto_url: null, usuario_id: null, parecida: null, ...p }); return p.id || 'srv' + T.serv.length },
  servidores_importar: a => { a.p_linhas.forEach(p => { const s = T.serv.find(x => x.id === p.id); if (s) Object.assign(s, p); else T.serv.push({ id: 'srv' + (T.serv.length + 1), ativo: true, foto_url: null, usuario_id: null, parecida: null, ...p }) }); return {} },
  servidor_ativo: a => { const s = T.serv.find(x => x.id === a.p_id), f = s.foto_url; s.ativo = a.p_ativo; if (!a.p_ativo) Object.assign(s, { foto_url: null, chefia: false, usuario_id: null }); return a.p_ativo ? null : f },
  servidor_foto: a => { const s = T.serv.find(x => x.id === a.p_id), f = s.foto_url; s.foto_url = a.p_url; s.foto_por = 'Pessoa de Teste'; s.foto_em = '2026-12-16T15:00:00Z'; return f },
  servidor_conta: a => { const s = T.serv.find(x => x.id === a.p_id), u = T.gente.find(x => x.id === a.p_usuario); s.usuario_id = a.p_usuario; s.conta = u ? u.nome_completo : null; s.parecida = null; return null },
  admin_atualizar_foto_usuario: a => { T.gente.find(x => x.id === a.p_usuario_id).foto_url = a.p_url; return a.p_url },
})
const estrutura = (page, op = {}) => B.abrir(page, 'estrutura-organizacional', {
  rpc: rpcServidores,
  fontes: { cargos_atuais: 'cargos', cargos: 'cargosTodos', usuarios: 'gente', cargo_ocupacoes: 'ocup', delegacoes_temporarias: 'subst', unidades_organizacionais: 'setores', vw_lotacoes_vigentes: 'lotacoes', usuario_lotacoes: 'lotacoes', modulos: 'modulos', vw_modulo_unidades: 'donos', modulo_unidades: 'donos', vw_credenciamentos: 'cred', credenciamentos: 'cred' },
  ...op, tab: { ...organograma(op.perfil || 'super_admin'), ...op.tab } })

// A Secretaria inteira, lida da migration do organograma (só nomes de setor; as pessoas são inventadas)
function sema() {
  const sql = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../supabase/migrations/462_estrutura_organograma_sema.sql'), 'utf8')
  const t = '(NULL|\'[^\']*\')', v = x => x === 'NULL' ? null : x.slice(1, -1)
  const caixas = [...sql.matchAll(new RegExp(`^    \\(${Array(6).fill(t).join(', ')}\\)[,;]`, 'gm'))].map(m => m.slice(1).map(v))
  const pela = Object.fromEntries(caixas.map(c => [c[1], 'x-' + c[1]])), o = organograma('super_admin'), dora = o.gente.find(p => p.id === 'p4')
  const setores = caixas.map(([antiga, sigla, nome, tipo, pai]) => setor(pela[sigla], sigla, nome, tipo, pai && pela[pai], { anteriores: antiga && antiga !== sigla ? [antiga] : [] }))
  const cargos = caixas.filter(c => c[5] !== '-').map(c => cargo(setores.find(s => s.sigla === c[1]), c[1] === 'CBIO' ? dora : null))
  return { ...o, setores, cargos, lotacoes: [], donos: [], cred: [], subst: [], ocup: [] }
}
const estruturaSema = (page, op = {}) => estrutura(page, { ...op, tab: { ...sema(), ...op.tab } })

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

// ── Administração do Biomonitor ──
const quadrado = (lng, lat, d = .002) => JSON.stringify({ type: 'MultiPolygon', coordinates: [[[[lng, lat], [lng + d, lat], [lng + d, lat + d], [lng, lat + d], [lng, lat]]]] })
const praia = (id, nome, x = {}) => ({ id, nome, codigo: 'AC-T-' + id, sigla: id.toUpperCase(), programa_id: 'pg1', tipo_localizacao: 'dentro_uc', uc_id: 'u1', localizacao_referencia: null, rio: 'Rio de Teste', lat: -9.1, lng: -70.1, area_geojson: quadrado(-70.1, -9.1), area_ha: 4.9, comprimento_m: 300,
  ativa: true, experimental: false, monitor_responsavel_id: null, ninhos_total: 12, ninhos_proprios: 10, ninhos_recebidos: 2, ovos_postura_total: 300, filhotes_vivos: 40, taxa_eclosao_pct: 81.5, ...x })
const mon = (id, nome, x = {}) => ({ id, nome_completo: nome, usuario_id: 'conta-' + id, grupo_id: 'gr1', funcao: 'monitor', status: 'ativo', cpf: '000.000.000-00', data_inicio: dia(-100), email: `${id}@exemplo.invalid`, ...x })
const limite = (id, especie, x = {}) => ({ id, especie, nome_referencia: 'Referência de teste', temp_letal_min: 25, temp_macho_max: 31, temp_pivotal: 32.5, temp_femea_min: 34, temp_critico_max: 36, umidade_min_pct: 4, umidade_max_pct: 14, dist_rio_min_m: 10, incubacao_dias_max: 65, friagem_temp_ar_min: 18, ...x })
const alq = (id, status, severidade, x = {}) => ({ id, status, severidade, titulo: 'Predação no ninho P1-TR-2026-00' + id.slice(-1), faixa: 'Predação', mensagem: 'Sinais de <cachorro> perto do ninho.', providencia: 'Reponha a tela e visite de novo em dois dias.', praia_id: 'p1', praia_nome: 'Praia Um', grupo_nome: 'Grupo Um', criado_em: em(-3), ...x })
function biomonitor_() {
  return {
    ucs: [{ id: 'u1', nome: uc1.nome, sigla: 'FA' }], programas: [{ id: 'pg1', nome: 'Quelônios de Teste' }],
    grupos: [{ id: 'gr1', nome: "Grupo D'Um", programa_id: 'pg1', tipo_localizacao: 'dentro_uc', uc_id: 'u1', localizacao_referencia: null, ativo: true }, { id: 'gr2', nome: 'Grupo Dois', programa_id: 'pg1', tipo_localizacao: 'margem_livre', uc_id: null, localizacao_referencia: 'Rio de Teste, km 12', ativo: true }],
    monitores: [mon('m1', "Ana D'Ávila Teste", { rg: '900', comunidade: 'Boa Vista', observacoes: 'Tem barco.' }), mon('m2', 'Beto Teste', { usuario_id: null, email: null }), mon('m3', 'Caio Teste', { funcao: 'coordenador' }), mon('m4', 'Dora Teste', { status: 'encerrado' })],
    praias: [praia('p1', 'Praia Um'), praia('p2', 'Praia Dois', { area_geojson: null, lat: null, lng: null, ninhos_total: 0 }), praia('p3', 'Praia Três', { experimental: true, area_geojson: quadrado(-70.2, -9.2), lat: -9.2, lng: -70.2 }), praia('p4', 'Praia Quatro', { ativa: false })],
    bercarios: [{ id: 'be1', nome: 'Berçário <Um>', codigo: 'BERC-01', tipo: 'viveiro', capacidade_max: 2000, uc_id: 'u1', responsavel_id: 'm1', status: true }],
    temporadas: [{ id: 't1', nome: 'Temporada 2026', programa_id: 'pg1', ano_base: 2026, data_inicio: dia(-260), data_fim: dia(70), status: 'em_andamento', is_atual: true }, { id: 't2', nome: 'Temporada 2027', programa_id: 'pg1', ano_base: 2027, data_inicio: dia(100), data_fim: dia(400), status: 'planejada', is_atual: false }],
    tp: [{ id: 'tp1', temporada_id: 't1', praia_id: 'p1', meta_ninhos: 20 }, { id: 'tp2', temporada_id: 't1', praia_id: 'p3', meta_ninhos: null }],
    especies: [{ id: 'e1', codigo: 'tracaja', nome_popular: 'Tracajá', nome_cientifico: 'Podocnemis unifilis', sigla_placa: 'TR', ordem: 1, ativo: true }, { id: 'e2', codigo: 'cabecudo', nome_popular: 'Cabeçudo', sigla_placa: 'CB', ordem: 2, ativo: false }],
    alertas: [alq('a1', 'resolvido', 'media', { resolvido_em: em(-1), resolvido_por_nome: 'Pessoa de Teste' }), alq('a2', 'ciente', 'alta'), alq('a3', 'aberto', 'critica')],
    limites: [limite('l1', null), limite('l2', 'tracaja')], transf: [{ praia_origem_id: 'p1', praia_destino_id: 'p3' }, { praia_origem_id: 'p1', praia_destino_id: 'p3' }],
  }
}
async function biomonitor(page, { respostas, ...op } = {}) {
  await B.abrir(page, 'admin-biomonitor', { fontes: { grupos_biomonitor: 'grupos', monitores_biodiversidade: 'monitores', vw_praias_biomonitor: 'praias', praias_monitoramento: 'praias', temporadas_biomonitor: 'temporadas', programas_biomonitoramento: 'programas', unidades_conservacao: 'ucs', bercarios: 'bercarios', especies_quelonio_catalogo: 'especies',
    vw_alertas_quelonios: 'alertas', parametros_incubacao_quelonios: 'limites', temporada_praias: 'tp', vw_transferencias_praia: 'transf' },
    rpc: T => ({ bio_monitores_login_info: () => [{ monitor_id: 'm1', email_login: 'm1@exemplo.invalid', ultimo_acesso: '2026-12-14T20:00:00Z', email_cadastro: 'm1@exemplo.invalid', divergente: false }, { monitor_id: 'm3', email_login: 'outro@exemplo.invalid', ultimo_acesso: null, email_cadastro: 'm3@exemplo.invalid', divergente: true }],
      quelonio_tratar_alerta: a => { Object.assign(T.alertas.find(x => x.id === a.p_alerta_id), { status: a.p_status, observacao: a.p_observacao }); return null },
      ativar_temporada: a => { T.temporadas.forEach(t => { t.is_atual = t.id === a.p_temporada_id; t.status = t.is_atual ? 'em_andamento' : 'encerrada' }); return null }, encerrar_temporada: () => null,
      gerar_nova_temporada: a => { T.temporadas.push({ id: 't9', nome: a.p_nome, programa_id: a.p_programa_id, ano_base: a.p_ano_base, data_inicio: a.p_data_inicio, data_fim: a.p_data_fim, status: 'planejada', is_atual: false }); return 't9' } }),
    ...op, tab: { ...biomonitor_(), ...op.tab } })
  await servidor(page, respostas)
}

// ── Berçários ──
const berc = (id, nome, x = {}) => ({ id, nome, codigo: 'BERC-0' + id.slice(1), tipo: 'viveiro', capacidade_max: 100, uc_id: 'u1', uc_nome: uc1.nome, uc_sigla: 'FA', responsavel_nome: "Ana D'Ávila Teste", status: true, lotes_ativos: 0, filhotes_vivos_atual: 0, total_entrada_historico: 0, total_mortes_historico: 0, taxa_mortalidade_pct: null, alertas_abertos: 0, ...x })
const lote = (id, status, x = {}) => ({ id, bercario_id: 'c1', status, data_entrada: dia(-40), qtd_entrada: 50, observacoes: null, ninhos_quelonios: { numero_ninho: 'P1-TR-2026-00' + id.slice(1), especie: 'tracaja' }, temporadas_biomonitor: { nome: 'Temporada 2026' }, ...x })
const ocor = (id, tipo, d, x = {}) => ({ id, lote_id: 'l1', tipo, data_ocorrencia: dia(d), ...x })
function bercarios_() {
  return {
    berc: [berc('c1', 'Berçário Um', { lotes_ativos: 1, filhotes_vivos_atual: 45, total_entrada_historico: 100, total_mortes_historico: 20, taxa_mortalidade_pct: 20, alertas_abertos: 1 }), berc('c2', 'Berçário Dois', { filhotes_vivos_atual: 95, lotes_ativos: 2 }), berc('c3', 'Berçário Três'), berc('c4', 'Berçário Velho', { status: false })],
    lotes: [lote('l1', 'ativo', { observacoes: 'Água trocada <2x>' }), lote('l2', 'soltado', { data_entrada: dia(-90) })], mortes: [{ lote_id: 'l1', bercario_id: 'c1', mortes: 5, vivos_atual: 45 }, { lote_id: 'l2', bercario_id: 'c1', mortes: 15, vivos_atual: 0 }],
    solturas: [{ id: 'so1', lote_bercario_id: 'l2', data_soltura: dia(-20), hora_soltura: '07:30:00', qtd_soltada: 35, mortalidade: 0, local_descricao: 'Praia Um', foto_urls: [B.foto('soltura')] }],
    ocorrencias: [ocor('o1', 'biometria', -30, { comprimento_medio_cm: 4.2, peso_medio_g: 15.1, n_amostrados: 10 }), ocor('o2', 'mortalidade', -10, { qtd_afetados: 5, causa: 'Doença', foto_urls: [B.foto('morte')] })],
    filhotes: [{ id: 'i1', lote_id: 'l1', numero: 1, status: 'ativo', doente: true, anomalia: false, ultima_data_medicao: dia(-5), ultimo_comprimento_cm: 5.1, ultimo_largura_plastrao_cm: 3.3, ultimo_peso_g: 21, total_medicoes: 2 }], medidas: [{ id: 'b1', individuo_id: 'i1', data_medicao: dia(-15), comprimento_cm: 4.6, peso_g: 18 }, { id: 'b2', individuo_id: 'i1', data_medicao: dia(-5), comprimento_cm: 5.1, peso_g: 21 }],
    alertas: [{ ...alq('a7', 'aberto', 'critica'), bercario_id: 'c1', titulo: 'Mortalidade alta', mensagem: '5 mortes em um dia.', providencia: 'Separe os doentes.' }, { ...alq('a8', 'resolvido', 'media'), bercario_id: 'c1', titulo: 'Lotação' }],
  }
}
const bercarios = (page, op = {}) => B.abrir(page, 'biomonitor-bercarios', { fontes: { vw_bercarios_resumo: 'berc', lotes_bercario: 'lotes', vw_lotes_bercario_mortalidade: 'mortes', solturas_filhotes: 'solturas', ocorrencias_bercario: 'ocorrencias', vw_filhotes_bercario: 'filhotes', biometrias_individuais: 'medidas', alertas_quelonios: 'alertas', especies_quelonio_catalogo: 'especies' },
  rpc: T => ({ quelonio_tratar_alerta: a => { T.alertas.find(x => x.id === a.p_alerta_id).status = a.p_status; if (a.p_status === 'resolvido') T.berc[0].alertas_abertos = 0; return null } }), ...op, tab: { ...bercarios_(), especies: biomonitor_().especies, ...op.tab } })

// Os mesmos dados, por nome de tabela: para quem não usa o banco com memória (tests/ajuda-telas.test.js)
function porTabela(tela) {
  const abrir = B.abrir
  let o
  B.abrir = (_, __, op) => { o = op }
  tela({ route() {} })
  B.abrir = abrir
  return { ...o.tab, ...Object.fromEntries(Object.entries(o.fontes).map(([t, k]) => [t, o.tab[k]])) }
}

module.exports = { ...B, porTabela, brigadas, biomonitor, bercarios, servidor, pessoa, gente, usuarios, uc, doc, acervo, unidades, organograma, estrutura, sema, estruturaSema, semConta, rpcServidores }
