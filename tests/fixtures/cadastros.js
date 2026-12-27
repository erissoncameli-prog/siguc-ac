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

module.exports = { ...B, servidor, pessoa, gente, usuarios, uc, doc, acervo, unidades }
