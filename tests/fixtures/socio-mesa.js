// Diagnóstico Socioeconômico (mesa) com banco falso com memória (tests/fixtures/banco-falso.js). Tudo inventado.
const B = require('./banco-falso.js')
const { EU, dia, em } = B
const DEP = 'dep-um', OUTRO = 'dep-dois'

const ESTRUTURA = {
  identificacao: { nome: 'opcional', gps: 'opcional' },
  lista: { titulo: 'Moradores', max_linhas: 30, marca_entrevistado: true, colunas: [{ chave: 'idade', rotulo: 'Idade', tipo: 'inteiro', min: 0, max: 120 }, { chave: 'apelido', rotulo: 'Apelido', tipo: 'texto', identificacao: true }] },
  blocos: [{ id: 'agua', titulo: 'Água', perguntas: [
    { n: 1, chave: 'agua_fonte', tipo: 'unica', texto: 'De onde vem a água?', opcoes: [{ v: 'rio', r: 'Rio' }, { v: 'poco', r: 'Poço' }, { v: 'outro', r: 'Outro', especificar: true }] },
    { n: 2, chave: 'agua_trata', tipo: 'unica', texto: 'É tratada?', opcoes: [{ v: 'sim', r: 'Sim' }, { v: 'nao', r: 'Não' }], mostrar_se: { se: 'agua_fonte', op: '=', valor: 'rio' } },
    { n: 3, chave: 'renda', tipo: 'inteiro', texto: 'Renda mensal?' }, { n: 4, chave: 'moradores', tipo: 'tabela', texto: 'Quem mora' }, { n: 5, chave: 'obs', tipo: 'texto_longo', texto: 'Observações' }] }],
}
const quest = (id, codigo, titulo, mais = {}) => ({ id, codigo, titulo, finalidade: 'Conhecer as famílias que vivem nas UCs.', unidade_analise: 'domicilio', ativo: true, unidade_org_id: DEP, departamento_sigla: 'DEPUM', departamento_nome: 'Departamento Um', versao_publicada: 1,
  pode_ver: true, pode_ler_fichas: true, pode_aplicar: false, pode_gerir: true, sou_admin: false, do_meu_departamento: true, pedidos_pendentes: [], acessos_vigentes: [], ...mais })
const deFora = { unidade_org_id: OUTRO, departamento_sigla: 'DEPDOIS', departamento_nome: 'Departamento Dois', pode_ver: false, pode_ler_fichas: false, pode_gerir: false, do_meu_departamento: false }
const versao = (id, inst, n, mais = {}) => ({ id, instrumento_id: inst, versao: n, status: 'publicado', publicado_em: em(-30), hash_sha256: 'a'.repeat(64), criado_em: em(-31), atualizado_em: em(-30), aviso_entrevistado: 'Aviso lido ao entrevistado antes de começar.', estrutura: ESTRUTURA, ...mais })
const campanha = (id, inst, nome, mais = {}) => ({ id, inst, nome, inicio: dia(-20), fim: dia(20), situacao: 'aberta', questionario_id: 'v1', versao: 1, exige_municipio: true, exige_uc: false, municipios: ['1200203'], ucs: [], n_aplicadores: 1, n_enviadas: 0, n_devolvidas: 0, n_validadas: 0, n_descartadas: 0, criado_em: em(-21), ...mais })
const ficha = (id, mais = {}) => ({ id, inst: 'q1', codigo: 'DSA-' + id.toUpperCase(), status: 'enviada', treino: false, campanha_id: 'c1', campanha_nome: 'Campanha Juruá', versao: 1, dt_entrevista: dia(-3), enviado_em: em(-2), entrevistador_id: 'u2', entrevistador_nome: 'Pessoa Dois', cd_mun: '1200203', municipio_nome: 'Cruzeiro do Sul',
  uc_nome: null, comunidade_nome: 'Vila Um', comunidade_nova: null, aceitou_participar: true, n_alertas: 0, n_pendentes: 0, n_fotos: 0, usou_carencia: false, motivo_devolucao: null, validado_em: null, ...mais })
const pedido = (id, inst, quem, mais = {}) => ({ id, instrumento_id: inst, usuario_id: quem, nivel: 'leitor', justificativa: 'Cruzar com o monitoramento de fauna.', data_fim: dia(60), status: 'pendente', parecer: null, criado_em: em(-1), decidido_em: null, solicitante: { nome_completo: quem === EU ? 'Pessoa de Teste' : 'Pessoa de Fora', email: 'fora@exemplo.invalid' }, ...mais })
const pessoa = (id, nome, mais = {}) => ({ usuario_id: id, nome, email: id + '@exemplo.invalid', papeis: [], e_chefe: false, ...mais })

const tabelas = () => ({
  cat: [quest('q1', 'DSA', 'Diagnóstico de domicílios'), quest('q2', 'RENDA', 'Renda das famílias', { versao_publicada: null, unidade_analise: 'pessoa' }), quest('q3', 'PESCA', 'Pesca artesanal', deFora),
    quest('q4', 'TURISMO', 'Turismo de base comunitária', { ...deFora, pode_ver: true, acessos_vigentes: [{ id: 'a9', nivel: 'agregados', data_fim: dia(30) }] }), quest('q5', 'ANTIGO', 'Questionário antigo', { ativo: false })],
  deps: [{ unidade_org_id: DEP, sigla: 'DEPUM', nome: 'Departamento Um', origem: 'lotacao' }],
  versoes: [versao('v1', 'q1', 1), versao('v2', 'q2', 1, { status: 'rascunho', publicado_em: null, atualizado_em: em(-1) }), versao('v4', 'q4', 2)],
  camps: [campanha('c1', 'q1', 'Campanha Juruá', { n_enviadas: 2, n_validadas: 1, n_devolvidas: 1 }), campanha('c2', 'q1', 'Campanha Purus', { situacao: 'planejada', n_aplicadores: 0, inicio: dia(5), fim: dia(40) }), campanha('c3', 'q1', 'Campanha antiga', { fim: dia(-5) }),
    campanha('c4', 'q1', 'Piloto', { situacao: 'encerrada', fim: dia(-100), inicio: dia(-130), n_validadas: 3 })],
  equipe: [{ usuario_id: 'u2', nome: 'Pessoa Dois', email: 'u2@exemplo.invalid', origem: 'departamento', pode_aplicar: true, na_equipe: true, n_fichas: 4 }, { usuario_id: 'u3', nome: 'Pessoa Três', email: 'u3@exemplo.invalid', origem: 'acesso', pode_aplicar: true, na_equipe: false, n_fichas: 0 }],
  pessoas: [pessoa('u1', 'Chefe do Departamento', { e_chefe: true }), pessoa(EU, 'Pessoa de Teste', { papeis: ['gestor'] }), pessoa('u2', 'Pessoa Dois', { papeis: ['aplicador'] }), pessoa('u4', 'Pessoa Quatro')],
  acessos: [pedido('a1', 'q1', 'u5'), pedido('a2', 'q3', EU, { status: 'recusado', parecer: 'Peça de novo no ano que vem.' }), pedido('a3', 'q1', 'u6', { status: 'aprovado', nivel: 'agregados' }), pedido('a9', 'q4', EU, { status: 'aprovado', nivel: 'agregados', data_fim: dia(30) })],
  coms: [{ id: 'm1', nome: 'Vila Um', cd_mun: '1200203', uc_id: null, ativo: true }, { id: 'm2', nome: 'Bairro Novo', cd_mun: '1200401', uc_id: 'uc1', ativo: true }, { id: 'm3', nome: 'Vila Fechada', cd_mun: '1200203', uc_id: null, ativo: false }],
  municipios: [{ cd_ibge: '1200203', nome: 'Cruzeiro do Sul' }, { cd_ibge: '1200401', nome: 'Rio Branco' }], ucs: [{ id: 'uc1', nome: 'UC de Teste', sigla: 'UCT' }],
  fichas: [ficha('f1', { comunidade_nome: null, comunidade_nova: 'Vila do Assis', n_alertas: 2, n_pendentes: 1, n_fotos: 1, enviado_em: em(-6) }), ficha('f2'), ficha('f3', { status: 'validada', validado_em: em(-1) }), ficha('f4', { status: 'devolvida', motivo_devolucao: 'Faltou a renda.' }), ficha('f5', { treino: true, campanha_id: null, campanha_nome: null })],
  resp: [{ id: 'f1', respostas: { agua_fonte: 'outro', agua_fonte_outro: 'Cacimba', renda: '_nr' }, alertas: [{ tipo: 'pendente', chave: 'obs', n: 5 }, { tipo: 'comunidade_nova' }] }],
  estrutura: [{ id: 'e', v: ESTRUTURA }],
})

function questionarios(page, { mudar = () => {}, ...o } = {}) {
  const tab = tabelas()
  mudar(tab)
  return B.abrir(page, 'socio-questionarios', { perfil: 'tecnico', ...o, tab, fontes: { socio_acessos: 'acessos', socio_questionarios: 'versoes', socio_comunidades: 'coms' },
    rpc: (T, achar, eu) => {
      const q = id => achar('cat', id), foto = 'http://supabase.falso/storage/v1/object/public/socio-fotos/u/f.jpg'
      return {
        socio_catalogo: () => T.cat, socio_meus_departamentos: () => T.deps, socio_app_pacote: () => ({ municipios: T.municipios, ucs: T.ucs, comunidades: T.coms.filter(m => m.ativo) }),
        socio_pessoas_do_departamento: () => T.pessoas, socio_campanhas_resumo: a => T.camps.filter(k => k.inst === a.p_instrumento).map(({ inst, ...k }) => k), socio_campanha_equipe: () => T.equipe,
        socio_criar_instrumento: a => { T.cat.push({ ...T.cat[1], id: 'novo', codigo: a.p_codigo, titulo: a.p_titulo, finalidade: a.p_finalidade, unidade_analise: a.p_unidade_analise }); return 'novo' },
        socio_atualizar_instrumento: a => { const c = q(a.p_id); if (a.p_titulo) c.titulo = a.p_titulo; if (a.p_ativo !== null) c.ativo = a.p_ativo },
        socio_transferir_instrumento: () => null, socio_definir_papel: a => { const p = T.pessoas.find(x => x.usuario_id === a.p_usuario); p.papeis = a.p_ativo ? [...p.papeis, a.p_papel] : p.papeis.filter(x => x !== a.p_papel) },
        fn_socio_validar_estrutura: a => a.p && Array.isArray(a.p.blocos) && a.p.blocos.length ? [] : ['falta "blocos", com pelo menos um bloco'],
        socio_salvar_versao: a => {
          let v = a.p_questionario_id && achar('versoes', a.p_questionario_id)
          if (!v) { v = { id: 'vn', instrumento_id: a.p_instrumento, versao: 1 + Math.max(0, ...T.versoes.filter(x => x.instrumento_id === a.p_instrumento).map(x => x.versao)), status: 'rascunho', hash_sha256: 'b'.repeat(64), criado_em: new Date().toISOString() }; T.versoes.unshift(v) }
          Object.assign(v, { estrutura: a.p_estrutura, aviso_entrevistado: a.p_aviso, atualizado_em: new Date().toISOString() })
          return { id: v.id, versao: v.versao, status: 'rascunho', erros: [] }
        },
        socio_publicar_versao: a => { const v = achar('versoes', a.p_questionario_id); v.status = 'publicado'; q(v.instrumento_id).versao_publicada = v.versao; return v }, socio_arquivar_versao: a => { achar('versoes', a.p_questionario_id).status = 'arquivado' },
        socio_pedir_acesso: a => { q(a.p_instrumento).pedidos_pendentes = [a.p_nivel]; T.acessos.unshift({ id: 'an', instrumento_id: a.p_instrumento, usuario_id: eu, nivel: a.p_nivel, justificativa: a.p_justificativa, data_fim: a.p_data_fim, status: 'pendente', criado_em: new Date().toISOString(), solicitante: { nome_completo: 'Pessoa de Teste' } }); return 'an' },
        socio_decidir_acesso: a => { Object.assign(achar('acessos', a.p_acesso), { status: a.p_aprovar ? 'aprovado' : 'recusado', parecer: a.p_parecer, ...(a.p_data_fim ? { data_fim: a.p_data_fim } : {}) }) },
        socio_encerrar_acesso: a => { const x = achar('acessos', a.p_acesso); x.status = x.status === 'pendente' ? 'cancelado' : 'revogado'; x.parecer = a.p_motivo || null },
        socio_salvar_campanha: a => { const v = { nome: a.p_nome, inicio: a.p_inicio, fim: a.p_fim, questionario_id: a.p_questionario, exige_municipio: a.p_exige_municipio, exige_uc: a.p_exige_uc, municipios: a.p_municipios, ucs: a.p_ucs }
          if (a.p_id) { Object.assign(achar('camps', a.p_id), v); return a.p_id }
          T.camps.push({ ...T.camps[1], id: 'cn', inst: a.p_instrumento, situacao: 'planejada', n_aplicadores: 0, ...v }); return 'cn' },
        socio_situacao_campanha: a => { achar('camps', a.p_id).situacao = a.p_situacao }, socio_definir_aplicador: a => { T.equipe.find(x => x.usuario_id === a.p_usuario).na_equipe = a.p_incluir; achar('camps', a.p_campanha).n_aplicadores += a.p_incluir ? 1 : -1 },
        socio_salvar_comunidade: a => { const v = { nome: a.p_nome, cd_mun: a.p_cd_mun, uc_id: a.p_uc_id, ativo: a.p_ativo !== false }; if (a.p_id) { Object.assign(achar('coms', a.p_id), v); return a.p_id } T.coms.push({ id: 'mn', ...v }); return 'mn' },
        socio_fichas_lista: a => T.fichas.filter(f => f.inst === a.p_instrumento && f.treino === a.p_treino).map(({ inst, ...f }) => f),
        socio_ficha_detalhe: a => {
          const f = achar('fichas', a.p_ficha), r = achar('resp', f.id), g = q(f.inst).pode_gerir
          return { ficha: { ...f, instrumento_id: f.inst, comunidade_id: null, uc_id: null, fotos_autorizadas: true, respostas: r.respostas || { agua_fonte: 'rio', agua_trata: 'sim', renda: 900, obs: 'Sem observação' }, linhas: [{ ordem: 1, idade: 41, e_entrevistado: true }, { ordem: 2, idade: 9 }], alertas: r.alertas || [] },
            questionario: { versao: 1, estrutura: T.estrutura[0].v, hash: 'a'.repeat(64) }, campanha_nome: f.campanha_nome, municipio_nome: f.municipio_nome, uc_nome: null, comunidade_nome: f.comunidade_nome, entrevistador_nome: f.entrevistador_nome, validado_por_nome: null, pode_gerir: g, ve_identificacao: g,
            identificacao: g ? { entrevistado_nome: 'Família de Teste', lat: -7.63, lon: -72.67, gps_precisao_m: 8, obs_localizacao: null, linhas: [{ ordem: 1, apelido: 'Apelido de Teste' }] } : null, fotos: g ? (f.n_fotos ? [{ id: 'ft1', tema: 'moradia', legenda: 'Frente', arquivo_url: foto }] : []) : null,
            historico: [{ status_de: null, status_para: 'enviada', motivo: null, por_nome: 'Pessoa Dois', em: f.enviado_em }] }
        },
        socio_mudar_status: a => { Object.assign(achar('fichas', a.p_ficha_id), { status: a.p_status, motivo_devolucao: a.p_motivo }) }, socio_vincular_comunidade: a => { Object.assign(achar('fichas', a.p_ficha), { comunidade_nome: achar('coms', a.p_comunidade).nome, comunidade_nova: null }) },
        socio_indicadores: a => a.p_cd_mun ? { minimo: 5, suprimido: true, n_fichas: 2, n_recusas: 0, n_aguardando: 0, versao_referencia: 1, por_municipio: [], perguntas: null, lista: null }
          : { minimo: 5, suprimido: false, n_fichas: 6, n_recusas: 1, n_aguardando: 2, versao_referencia: 1, por_municipio: [{ cd_mun: '1200203', nome: 'Cruzeiro do Sul', n: 6 }], perguntas: [
            { bloco: 'Água', chave: 'agua_fonte', n: 1, texto: 'De onde vem a água?', tipo: 'unica', n_respostas: 5, n_nr: 1, opcoes: [{ v: 'rio', r: 'Rio', n: 3 }, { v: 'poco', r: 'Poço', n: 2 }, { v: 'outro', r: 'Outro', n: 0 }] },
            { bloco: 'Água', chave: 'renda', n: 3, texto: 'Renda mensal?', tipo: 'inteiro', n_respostas: 6, n_nr: 0, estat: { n: 6, media: 1200.5, q1: 800, mediana: 1100, q3: 1500 } }, { bloco: 'Água', chave: 'obs', n: 5, texto: 'Observações', tipo: 'texto_longo', n_respostas: 4, n_nr: 0 }],
            lista: { titulo: 'Moradores', n_linhas: 14, colunas: [{ chave: 'idade', rotulo: 'Idade', tipo: 'inteiro', estat: { n: 14, media: 30, q1: 12, mediana: 28, q3: 45 } }] } },
        socio_exportar: a => { const g = q(a.p_instrumento).pode_gerir; return { exportacao_id: 'exp-1', gerado_em: new Date().toISOString(), identificada: !!a.p_identificada, sem_texto: !g, n_fichas: 1, estrutura: T.estrutura[0].v, colunas_omitidas: g ? [] : ['obs'],
          fichas: [{ codigo: 'DSA-F3', campanha: 'Campanha Juruá', versao: 1, dt_entrevista: T.fichas[2].dt_entrevista, municipio: 'Cruzeiro do Sul', uc: null, comunidade: 'Vila Um', entrevistador: g ? 'Pessoa Dois' : null, aceitou_participar: true, validado_em: T.fichas[2].validado_em, respostas: { agua_fonte: 'rio', agua_trata: 'sim', renda: '_nr' }, entrevistado_nome: a.p_identificada ? 'Família de Teste' : null, lat: null, lon: null }],
          linhas: [{ codigo: 'DSA-F3', ordem: 1, idade: 41, e_entrevistado: true }] } },
      }
    } })
}
module.exports = { ...B, questionarios, quest, deFora, versao, campanha, ficha, pedido, pessoa, ESTRUTURA, tabelas }
