// Administrar Brigadas: brigadas e equipes, brigadistas e o acesso ao app, diário, equipamentos e as atividades do app. Prefixo abr.
// Listas e fichas na peça comum (js/cadastro.js).

const ABR = { ucs: [], brigadas: [], pessoas: [], equipes: [], diario: [], equip: [], ativ: [], T: {}, abas: null, eu: null, dono: false }
const ABR_APP = 'https://siguc-ac.vercel.app/pages/instalar-brigadas.html'

const ABR_REGIONAL = { baixo_acre: 'Baixo Acre', purus: 'Purus', jurua: 'Juruá', tarauaca_envira: 'Tarauacá/Envira', alto_acre: 'Alto Acre' }
const ABR_TIPO = { mista: 'Mista', preventiva: 'Preventiva', combate: 'Combate' }
const ABR_FONTE = { prevfogo: 'PREVFOGO', rem: 'REM', estadual: 'Estadual', municipal: 'Municipal', funbio: 'FUNBIO', outro: 'Outro' }
const ABR_FUNCAO = { brigadista: 'Brigadista', chefe_brigada: 'Chefe de brigada', motorista: 'Motorista', apoio_administrativo: 'Apoio administrativo', cozinheiro: 'Cozinheiro' }
const ABR_SITUACAO = { ativo: 'Ativo', afastado: 'Afastado', suspenso: 'Suspenso', encerrado: 'Encerrado' }
const ABR_ATIVIDADE = { patrulha: 'Patrulha', combate_incendio: 'Combate a incêndio', aceiro: 'Aceiro', treinamento: 'Treinamento', reuniao: 'Reunião', manutencao_equipamento: 'Manutenção de equipamento', monitoramento: 'Monitoramento', outro: 'Outro' }
const ABR_NATUREZA = { prevencao: 'Prevenção', combate: 'Combate', monitoramento: 'Monitoramento' }
const ABR_VEZ = {
  chefe:   { rotulo: 'Sem chefe', dica: 'Falta dizer quem comanda', urgente: true },
  fim:     { rotulo: 'Temporada terminada', curto: 'Terminadas' },
  ok:      { rotulo: 'Em atividade' },
  inativa: { rotulo: 'Desativadas' },
}
const ABR_PESSOA = {
  sem:       { rotulo: 'Sem acesso ao app', curto: 'Sem acesso', dica: 'Não conseguem registrar em campo', urgente: true },
  vencido:   { rotulo: 'Contrato terminado', curto: 'Contrato', dica: 'Continuam como ativos' },
  ativo:     { rotulo: 'Em atividade', curto: 'Ativos' },
  parado:    { rotulo: 'Afastados e suspensos', curto: 'Parados' },
  encerrado: { rotulo: 'Encerrados' },
}
const ABR_CONDICAO = { inoperante: { rotulo: 'Inoperante', urgente: true }, ruim: { rotulo: 'Ruim' }, regular: { rotulo: 'Regular' }, bom: { rotulo: 'Bom' }, baixado: { rotulo: 'Com baixa' } }
const abrCond = e => e.baixado_em ? 'baixado' : e.condicao   // a baixa vem do Patrimônio (migration 470)

// ── Regras ──────────────────────────────────────────────────────────
const abrBrigada = id => ABR.brigadas.find(b => b.id === id)
const abrNome = id => (abrBrigada(id) || {}).nome || 'Brigada não encontrada'
const abrPessoa = id => ABR.pessoas.find(p => p.id === id)
const abrDaBrigada = id => ABR.pessoas.filter(p => p.brigada_id === id && p.status === 'ativo')
const abrFuncao = f => ABR_FUNCAO[f] || (f === 'gestor' ? 'Gestor (uso do app)' : f)
const abrUC = b => (b.unidades_conservacao || {})
const abrVez = b => !b.ativa ? 'inativa' : !b.chefe_id ? 'chefe' : b.temporada_fim && b.temporada_fim < imtDia() ? 'fim' : 'ok'
const abrEmDia = b => b.temporada_inicio && b.temporada_inicio > imtDia() ? `Começa em ${formatData(b.temporada_inicio)}` : 'Em atividade'
function abrVezPessoa(p) {
  if (p.status !== 'ativo') return p.status === 'encerrado' ? 'encerrado' : 'parado'
  return p.data_fim && p.data_fim < imtDia() ? 'vencido' : p.usuario_id ? 'ativo' : 'sem'
}
const abrOpBrigadas = () => ABR.brigadas.map(b => [b.id, b.nome])
const abrDepois = (k, frase) => (v, d) => v && d[k] && v < d[k] ? frase : ''

const abrDefs = {
  brigadas: {
    campos: { vez: { titulo: 'O que fazer', valor: abrVez, opcoes: ABR_VEZ }, regional: { titulo: 'Regional', valor: b => b.regional, nome: b => ABR_REGIONAL[b.regional], sem: 'Sem regional' } },
    texto: b => [b.nome, abrUC(b).nome, abrUC(b).sigla, (abrPessoa(b.chefe_id) || {}).nome_completo].join(' '),
  },
  pessoas: {
    campos: {
      vez: { titulo: 'O que fazer', valor: abrVezPessoa, opcoes: ABR_PESSOA },
      brigada: { titulo: 'Brigada', valor: p => p.brigada_id, nome: p => abrNome(p.brigada_id), todos: 'Todas' },
      funcao: { titulo: 'Função', valor: p => p.funcao, nome: p => abrFuncao(p.funcao) },
    },
    marcas: { treino: { rotulo: 'Sem formação básica', vale: p => p.status === 'ativo' && !p.treinamento_basico }, equipe: { rotulo: 'Sem equipe', vale: p => p.status === 'ativo' && !p.equipe_id } },
    texto: p => [p.nome_completo, p.cpf, abrNome(p.brigada_id), abrFuncao(p.funcao)].join(' '),
  },
  diario: {
    campos: { brigada: { titulo: 'Brigada', valor: a => a.brigada_id, nome: a => abrNome(a.brigada_id), todos: 'Todas' }, tipo: { titulo: 'Tipo', valor: a => a.tipo, nome: a => ABR_ATIVIDADE[a.tipo] || a.tipo } },
    texto: a => [a.descricao, a.localidade, abrNome(a.brigada_id)].join(' '), ordenar: l => [...l].sort((a, b) => String(b.data_inicio).localeCompare(a.data_inicio)),
  },
  equipamentos: {
    campos: { condicao: { titulo: 'Condição', valor: abrCond, opcoes: ABR_CONDICAO }, brigada: { titulo: 'Brigada', valor: e => e.brigada_id, nome: e => abrNome(e.brigada_id), todos: 'Todas' } },
    texto: e => [e.descricao, e.numero_serie, abrNome(e.brigada_id)].join(' '), antiga: e => !!e.baixado_em,
  },
  atividades: {
    campos: { situacao: { titulo: 'Situação', valor: a => a.ativo ? 'sim' : 'nao', opcoes: { sim: { rotulo: 'Aparecem no app' }, nao: { rotulo: 'Desativadas' } } }, natureza: { titulo: 'Natureza', valor: a => a.naturezas, nome: (a, v) => ABR_NATUREZA[v] || v } },
    texto: a => a.label, ordenar: l => [...l].sort((a, b) => a.ordem - b.ordem),
  },
}

// ── Campos dos cadastros ────────────────────────────────────────────
const ABR_CAMPOS_BRIGADA = [
  { k: 'uc_id', r: 'Unidade de Conservação', t: 'escolha', obr: true, vazio: 'Escolha…', ops: () => ABR.ucs.map(u => [u.id, `${u.codigo} — ${u.nome}`]), atual: b => abrUC(b).nome || '—', largo: true, ver: false },
  { k: 'nome', r: 'Nome da brigada', obr: true, largo: true, ver: false, dica: 'É o nome que aparece no app.' },
  { k: 'regional', r: 'Regional', t: 'escolha', vazio: 'Sem regional', ops: cadPares(ABR_REGIONAL), ver: false },
  { k: 'tipo', r: 'Tipo', t: 'escolha', ops: cadPares(ABR_TIPO), novo: 'mista' },
  { k: 'fonte_recurso', r: 'Fonte do recurso', t: 'escolha', ops: cadPares(ABR_FONTE), novo: 'prevfogo' },
  { k: 'vagas_previstas', r: 'Vagas', t: 'numero', min: 1, passo: 1 },
  { k: 'temporada_inicio', r: 'Início da temporada', t: 'data' },
  { k: 'temporada_fim', r: 'Fim da temporada', t: 'data', confere: abrDepois('temporada_inicio', 'O fim da temporada vem antes do início.') },
  { k: 'chefe_id', r: 'Chefe da brigada', t: 'escolha', vazio: 'Ainda não definido', ops: () => abrOpChefes(), atual: b => (abrPessoa(b.chefe_id) || {}).nome_completo || 'Pessoa não encontrada', dica: 'Só aparece quem está cadastrado com a função Chefe de brigada.' },
  { k: 'coordenador_contato', r: 'Contato do coordenador', ph: 'Telefone ou e-mail' },
  { k: 'numero_contrato', r: 'Nº do contrato', ph: '001/2026' },
  { k: 'observacoes', r: 'Observações', t: 'area' },
  { k: 'ativa', r: 'Brigada ativa', t: 'sim', novo: true, largo: true, ver: false },
]
const abrOpChefes = id => ABR.pessoas.filter(p => p.funcao === 'chefe_brigada' && p.status === 'ativo' && (!id || p.brigada_id === id)).map(p => [p.id, `${p.nome_completo} (${abrNome(p.brigada_id)})`])
const ABR_ID = 'Quem é', ABR_VINC = 'Brigada e contrato', ABR_SAUDE = 'Saúde e emergência', ABR_CONT = 'Contato e endereço', ABR_FORM = 'Formação'
const ABR_CAMPOS_PESSOA = [
  { sec: ABR_ID, k: 'nome_completo', r: 'Nome completo', obr: true, largo: true, ver: false },
  { sec: ABR_ID, k: 'cpf', r: 'CPF', obr: true, ph: '000.000.000-00', dica: 'Também serve de login no app, para quem não tem e-mail.', confere: (v, _, d) => (d && d.cpf === v) || v.replace(/\D/g, '').length === 11 ? '' : 'O CPF tem 11 números.' },
  { sec: ABR_ID, k: 'rg', r: 'RG' },
  { sec: ABR_ID, k: 'data_nascimento', r: 'Data de nascimento', t: 'data' },
  { sec: ABR_ID, k: 'sexo', r: 'Sexo', t: 'escolha', vazio: 'Não informado', ops: [['masculino', 'Masculino'], ['feminino', 'Feminino'], ['outro', 'Outro']] },
  { sec: ABR_VINC, k: 'brigada_id', r: 'Brigada', t: 'escolha', obr: true, vazio: 'Escolha…', ops: abrOpBrigadas },
  { sec: ABR_VINC, k: 'equipe_id', r: 'Equipe', t: 'escolha', vazio: 'Sem equipe', ops: d => abrOpEquipes(d && d.brigada_id), atual: () => 'Equipe desativada' },
  { sec: ABR_VINC, k: 'funcao', r: 'Função', t: 'escolha', ops: cadPares(ABR_FUNCAO), atual: d => abrFuncao(d.funcao), novo: 'brigadista' },
  { sec: ABR_VINC, k: 'status', r: 'Situação', t: 'escolha', ops: cadPares(ABR_SITUACAO), novo: 'ativo' },
  { sec: ABR_VINC, k: 'data_inicio', r: 'Início do contrato', t: 'data', obr: true },
  { sec: ABR_VINC, k: 'data_fim', r: 'Fim do contrato', t: 'data', confere: abrDepois('data_inicio', 'O fim do contrato vem antes do início.') },
  { sec: ABR_VINC, k: 'tipo_vinculo', r: 'Vínculo', t: 'escolha', vazio: 'Não informado', ops: [['voluntario', 'Voluntário'], ['contratado', 'Contratado'], ['convenio', 'Convênio']] },
  { sec: ABR_VINC, k: 'fonte_recurso', r: 'Fonte do recurso', t: 'escolha', ops: cadPares(ABR_FONTE), novo: 'prevfogo' },
  { sec: ABR_VINC, k: 'cnh', r: 'CNH', ph: 'AB', dica: 'Categoria, se for motorista.' },
  { sec: ABR_SAUDE, k: 'tipo_sanguineo', r: 'Tipo sanguíneo', t: 'escolha', vazio: 'Não informado', ops: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(x => [x, x]) },
  { sec: ABR_SAUDE, k: 'alergias', r: 'Alergias e outras condições', ph: 'Ex.: alergia a picada de vespa' },
  { sec: ABR_SAUDE, k: 'contato_emergencia_nome', r: 'Em emergência, chamar' },
  { sec: ABR_SAUDE, k: 'contato_emergencia_telefone', r: 'Telefone de emergência', t: 'tel' },
  { sec: ABR_CONT, k: 'telefone', r: 'Telefone', t: 'tel' },
  { sec: ABR_CONT, k: 'email', r: 'E-mail', t: 'email' },
  { sec: ABR_CONT, k: 'comunidade', r: 'Comunidade ou ramal' },
  { sec: ABR_CONT, k: 'municipio_residencia', r: 'Município' },
  { sec: ABR_CONT, k: 'logradouro', r: 'Rua, ramal ou estrada' },
  { sec: ABR_CONT, k: 'numero', r: 'Número' },
  { sec: ABR_CONT, k: 'bairro', r: 'Bairro' },
  { sec: ABR_CONT, k: 'cep', r: 'CEP', ph: '69900-000' },
  { sec: ABR_CONT, k: 'ponto_referencia', r: 'Ponto de referência', largo: true, ph: 'Ex.: ramal do X, km 12, 2ª casa depois da ponte' },
  { sec: ABR_FORM, k: 'treinamento_basico', r: 'Fez a formação básica', t: 'sim', largo: true },
  { sec: ABR_FORM, k: 'carga_horaria_formacao', r: 'Carga horária', t: 'numero', un: 'h', min: 0, passo: 1 },
  { sec: ABR_FORM, k: 'data_ultima_formacao', r: 'Última formação', t: 'data' },
  { sec: ABR_FORM, k: 'observacoes', r: 'Observações', t: 'area' },
  { sec: 'Acesso ao app', so: 'novo', k: 'acesso', r: 'Criar o acesso ao app ao salvar', t: 'sim', novo: true, largo: true, dica: 'O login é o e-mail ou, sem e-mail, o CPF. A senha provisória aparece na tela e é trocada na primeira entrada.' },
]
const abrOpEquipes = brigada => ABR.equipes.filter(e => e.brigada_id === brigada).map(e => [e.id, 'Equipe ' + e.nome])
const ABR_CAMPOS_EQUIPE = [
  { k: 'nome', r: 'Nome da equipe', obr: true, ph: 'D' },
  { k: 'lider_id', r: 'Líder', t: 'escolha', vazio: 'Sem líder', ops: d => d ? abrDaBrigada(d.brigada_id).map(p => [p.id, p.nome_completo]) : [], atual: d => (abrPessoa(d.lider_id) || {}).nome_completo || 'Pessoa não encontrada' },
]
const ABR_CAMPOS_DIARIO = [
  { k: 'brigada_id', r: 'Brigada', t: 'escolha', obr: true, vazio: 'Escolha…', ops: abrOpBrigadas, ver: false },
  { k: 'tipo', r: 'Tipo de atividade', t: 'escolha', ops: cadPares(ABR_ATIVIDADE), novo: 'patrulha', ver: false },
  { k: 'data_inicio', r: 'Início', t: 'datahora', obr: true },
  { k: 'data_fim', r: 'Fim', t: 'datahora', confere: abrDepois('data_inicio', 'O fim vem antes do início.') },
  { k: 'localidade', r: 'Localidade', ph: 'Ex.: setor norte, trilha 3' },
  { k: 'num_brigadistas', r: 'Brigadistas envolvidos', t: 'numero', min: 1, passo: 1 },
  { k: 'area_afetada_ha', r: 'Área trabalhada (ha)', rf: 'Área trabalhada', t: 'numero', min: 0, un: 'ha', casas: 2 },
  { k: 'descricao', r: 'O que foi feito', t: 'area', obr: true },
  { k: 'resultado', r: 'Resultado e observações', t: 'area' },
]
const ABR_CAMPOS_EQUIP = [
  { k: 'brigada_id', r: 'Brigada', t: 'escolha', obr: true, vazio: 'Escolha…', ops: abrOpBrigadas, ver: false },
  { k: 'descricao', r: 'Equipamento', obr: true, ver: false, ph: 'Ex.: abafador, bomba costal, motosserra' },
  { k: 'quantidade', r: 'Quantidade', t: 'numero', obr: true, min: 1, passo: 1, novo: 1 },
  { k: 'condicao', r: 'Condição', t: 'escolha', ops: ['bom', 'regular', 'ruim', 'inoperante'].map(c => [c, ABR_CONDICAO[c].rotulo]), novo: 'bom', ver: false },
  { k: 'numero_serie', r: 'Nº de série' },
  { k: 'data_aquisicao', r: 'Data da compra', t: 'data' },
  { k: 'valor_aquisicao', r: 'Valor da compra (R$)', rf: 'Valor da compra', t: 'numero', min: 0, ver: e => e.valor_aquisicao ? esc(formatBRL(e.valor_aquisicao)) : '' },
  { k: 'observacoes', r: 'Observações', t: 'area' },
]
const ABR_CAMPOS_ATIV = [
  { k: 'label', r: 'Nome da atividade', obr: true, ver: false, ph: 'Ex.: patrulhamento preventivo', largo: true },
  { k: 'naturezas', r: 'Aparece em', t: 'marcas', obr: true, ops: cadPares(ABR_NATUREZA) },
  { k: 'icone', r: 'Figura', ph: 'Um emoji', dica: 'Aparece antes do nome, no app.' },
  { k: 'ordem', r: 'Posição na lista', t: 'numero', min: 1, max: 99, passo: 1, novo: 99, dica: 'Número menor aparece antes.' },
  { k: 'slug', r: 'Código', obr: true, trava: d => d ? 'Não muda: os registros já feitos usam este código.' : '', dica: 'Preenchido sozinho a partir do nome.', confere: v => /^[a-z0-9_]+$/.test(v) ? '' : 'O código só aceita letra minúscula sem acento, número e _.' },
]

// ── Início ──────────────────────────────────────────────────────────
async function abrIniciar() {
  const eu = ABR.eu = await cadEntrar(['super_admin', 'gestor'])
  if (!eu) return
  ABR.dono = eu.perfil === 'super_admin'
  cadMontar(gerarLayout('Administrar Brigadas', 'admin-brigadas'), imtAbasHTML('abr', 'O que ver', [
    { id: 'brigadas', rotulo: 'Brigadas', icone: 'shield' }, { id: 'pessoas', rotulo: 'Brigadistas', icone: 'users' }, { id: 'diario', rotulo: 'Diário', icone: 'clipboard' }, { id: 'equipamentos', rotulo: 'Equipamentos', icone: 'wrench' }, { id: 'atividades', rotulo: 'Atividades do app', icone: 'list' },
    ...(ABR.dono ? [{ id: 'apagar', rotulo: 'Apagar registros', icone: 'alert-triangle' }] : [])]))
  const T = ABR.T, onde = id => document.getElementById('abr-' + id), comum = { acoes: onde('acoes'), eu: eu.id }
  T.brigadas = cadTela({ ...comum, id: 'abrb', el: onde('brigadas'), chave: 'siguc_brigadas_tela', um: 'brigada', varios: 'brigadas', fem: true, buscar: 'Buscar brigada, UC ou chefe…',
    def: abrDefs.brigadas, lista: () => ABR.brigadas, agrupar: { vez: 'O que fazer', regional: 'Regional' }, novo: { rotulo: 'Nova brigada', abrir: () => abrBrigadaForm() },
    linha: b => { const q = abrVez(b), c = abrPessoa(b.chefe_id); return { titulo: b.nome, meta: esc([abrUC(b).sigla || abrUC(b).nome, ABR_REGIONAL[b.regional]].filter(Boolean).join(' · ')), sit: { chefe: 'Sem chefe', fim: `Terminou em ${formatData(b.temporada_fim)}`, ok: abrEmDia(b), inativa: 'Desativada' }[q], nivel: { chefe: 'erro', fim: 'alerta', ok: 'feito', inativa: 'neutro' }[q], extra: esc(`${abrDaBrigada(b.id).length}${b.vagas_previstas ? ` de ${b.vagas_previstas}` : ''} ${b.vagas_previstas ? 'vagas' : 'pessoas'}${c ? ' · ' + c.nome_completo : ''}`) } },
    titulo: b => b.nome, sub: b => esc([abrUC(b).nome, ABR_REGIONAL[b.regional]].filter(Boolean).join(' · ')),
    sit: b => ({ chefe: ['Sem chefe', 'erro'], fim: [`Temporada terminada em ${formatData(b.temporada_fim)}`, 'alerta'], ok: [abrEmDia(b), 'feito'], inativa: ['Desativada', 'neutro'] })[abrVez(b)], passo: abrBrigadaPasso, corpo: abrBrigadaCorpo, acao: abrBrigadaAcao })
  T.pessoas = cadTela({ ...comum, id: 'abrp', el: onde('pessoas'), chave: 'siguc_brigadas_pessoas_tela', um: 'brigadista', varios: 'brigadistas', buscar: 'Buscar nome, CPF ou brigada…',
    def: abrDefs.pessoas, lista: () => ABR.pessoas, agrupar: { vez: 'O que fazer', brigada: 'Brigada' }, novo: { rotulo: 'Novo brigadista', abrir: abrPessoaNova },
    pe: () => { const n = abrSemAcesso().length; return n ? `<div class="imt-pe-texto"><p>${n === 1 ? '1 pessoa ativa está' : `${n} pessoas ativas estão`} sem acesso ao app.</p><button type="button" class="btn btn-sm btn-secondary" data-abr-todos>${bico('key')} Criar ${n === 1 ? 'o acesso' : 'todos os acessos'}</button></div>` : '' },
    linha: p => { const q = abrVezPessoa(p); return { titulo: p.nome_completo, meta: esc([abrNome(p.brigada_id), abrFuncao(p.funcao)].join(' · ')), sit: { sem: 'Sem acesso ao app', vencido: `Terminou em ${formatData(p.data_fim)}`, ativo: p.data_fim ? `Até ${formatData(p.data_fim)}` : 'Sem data de fim', parado: ABR_SITUACAO[p.status], encerrado: 'Encerrado' }[q], nivel: { sem: 'erro', vencido: 'alerta' }[q] || 'neutro', extra: esc(p.equipe_id ? 'Equipe ' + ((ABR.equipes.find(e => e.id === p.equipe_id) || {}).nome || '—') : '') } },
    completar: async p => { const r = await db.from('brigadistas').select('*,conta:usuarios!brigadistas_usuario_id_fkey(ativo,email)').eq('id', p.id).maybeSingle(); return { data: r.data, error: r.error } },
    titulo: p => p.nome_completo, sub: p => esc([abrFuncao(p.funcao), abrNome(p.brigada_id)].join(' · ')),
    sit: p => ({ sem: ['Sem acesso ao app', 'erro'], vencido: ['Contrato terminado', 'alerta'], ativo: ['Em atividade', 'feito'], parado: [ABR_SITUACAO[p.status], 'alerta'], encerrado: ['Encerrado', 'neutro'] })[abrVezPessoa(p)],
    foto: p => cadFotoHTML({ nome: p.nome_completo }), aoDesenhar: f => { const p = T.pessoas.det; cadFotoLigar(f, { nome: p.nome_completo, url: p.foto_url, certo: p.usuario_id ? '' : 'Foto trocada.' }, x => abrFoto(p, x), () => abrCarregar(p.id)) },
    passo: abrPessoaPasso, corpo: abrPessoaCorpo, acao: abrPessoaAcao, clique: ev => { if (ev.target.closest('[data-abr-todos]')) abrTodosAcessos() } })
  T.diario = cadTela({ ...comum, id: 'abrd', el: onde('diario'), chave: 'siguc_brigadas_diario_tela', um: 'atividade', varios: 'atividades', fem: true, buscar: 'Buscar atividade ou lugar…', vazia: 'Nenhuma atividade lançada. Use para o que não veio pelo app: treinamento, reunião, manutenção.',
    def: abrDefs.diario, lista: () => ABR.diario, agrupar: { brigada: 'Brigada', tipo: 'Tipo' }, novo: { rotulo: 'Lançar atividade', abrir: () => abrDiarioForm() },
    linha: a => ({ titulo: ABR_ATIVIDADE[a.tipo] || a.tipo, meta: esc([abrNome(a.brigada_id), a.localidade].filter(Boolean).join(' · ')), sit: imtDataHora(a.data_inicio), extra: a.num_brigadistas ? imtQtd(a.num_brigadistas, 'pessoa', 'pessoas') : '' }),
    titulo: a => ABR_ATIVIDADE[a.tipo] || a.tipo, sub: a => esc(`${abrNome(a.brigada_id)} · ${imtDataHora(a.data_inicio)}`), corpo: a => cadFicha(ABR_CAMPOS_DIARIO, a, { titulo: 'Atividade', botoes: cadBtn('editar', 'Editar') }), acao: (_, a) => abrDiarioForm(a) })
  T.equipamentos = cadTela({ ...comum, id: 'abre', el: onde('equipamentos'), chave: 'siguc_brigadas_equip_tela', um: 'equipamento', varios: 'equipamentos', buscar: 'Buscar equipamento ou nº de série…', vazia: 'Nenhum equipamento cadastrado. Cadastre o que está com cada brigada.', antigas: (n, a) => a ? 'Esconder os que tiveram baixa' : `Ver os que tiveram baixa (${n})`,
    def: abrDefs.equipamentos, lista: () => ABR.equip, agrupar: { condicao: 'Condição', brigada: 'Brigada' }, novo: { rotulo: 'Novo equipamento', abrir: () => abrEquipForm() },
    linha: e => ({ titulo: e.descricao, meta: esc(abrNome(e.brigada_id)), sit: (ABR_CONDICAO[abrCond(e)] || {}).rotulo || e.condicao, nivel: { inoperante: 'erro', ruim: 'alerta', bom: 'feito' }[abrCond(e)] || 'neutro', extra: imtQtd(e.quantidade, 'unidade', 'unidades') }),
    titulo: e => e.descricao, sub: e => esc(abrNome(e.brigada_id)), sit: e => e.baixado_em ? ['Com baixa no Patrimônio', 'neutro'] : [`Condição: ${((ABR_CONDICAO[e.condicao] || {}).rotulo || e.condicao).toLowerCase()}`, { inoperante: 'erro', ruim: 'alerta', bom: 'feito' }[e.condicao] || 'neutro'],
    corpo: e => cadFicha(ABR_CAMPOS_EQUIP, e, { titulo: 'Equipamento', botoes: cadBtn('editar', 'Editar') }) + pmoSecao(e), acao: (a, e) => pmoAcao(a, e, T.equipamentos, abrCarregar) || abrEquipForm(e) })
  T.atividades = cadTela({ ...comum, id: 'abra', el: onde('atividades'), chave: 'siguc_brigadas_ativ_tela', um: 'atividade', varios: 'atividades', fem: true, buscar: 'Buscar atividade…',
    pe: () => '<div class="imt-pe-texto"><p>É a lista que o brigadista vê no app ao registrar. O aparelho recebe a mudança quando abre com internet.</p></div>',
    def: abrDefs.atividades, lista: () => ABR.ativ, agrupar: { situacao: 'Situação' }, novo: { rotulo: 'Nova atividade', abrir: () => abrAtivForm() },
    linha: a => ({ titulo: `${a.icone || ''} ${a.label}`.trim(), meta: esc(a.naturezas.map(n => ABR_NATUREZA[n] || n).join(', ')), sit: a.ativo ? `Posição ${a.ordem}` : 'Desativada' }),
    titulo: a => `${a.icone || ''} ${a.label}`.trim(), sit: a => a.ativo ? ['Aparece no app', 'feito'] : ['Desativada: não aparece no app', 'neutro'],
    corpo: a => cadFicha(ABR_CAMPOS_ATIV, a, { titulo: 'Atividade', botoes: cadBtn('editar', 'Editar') + cadBtn('ligar', a.ativo ? 'Desativar' : 'Ativar') }), acao: abrAtivAcao })
  ABR.abas = cadAbas(T, { apagar: abrApagar })
  if (ABR.dono) onde('apagar').addEventListener('click', ev => { if (ev.target.closest('[data-abr-apagar]')) abrApagarForm() })
  const { ver, item } = imtLerEndereco()
  await ABR.abas.ir(ver)
  await abrCarregar(item)
  pmoDoEndereco(b => abrEquipForm(null, b))
}
async function abrIr(aba, item) { if (await ABR.abas.ir(aba)) ABR.T[aba].abrir(item) }

async function abrCarregar(item) {
  const [uc, br, pe, eq, di, ep, at] = await Promise.all([
    db.from('unidades_conservacao').select('id,nome,codigo,regional').eq('ativo', true).order('codigo'),
    // a tabela, não o resumo: o formulário grava contrato, contato e observações, que o resumo não traz
    db.from('brigadas').select('*,unidades_conservacao(nome,sigla)').order('nome'),
    // só o que a lista usa; saúde, endereço e contatos vêm quando a ficha abre
    imtTudo(() => db.from('brigadistas').select('id,nome_completo,cpf,brigada_id,funcao,status,usuario_id,data_inicio,data_fim,equipe_id,treinamento_basico').order('nome_completo').order('id')),
    db.from('equipes_brigada').select('id,brigada_id,nome,lider_id').eq('ativa', true).order('nome'),
    imtTudo(() => db.from('atividades_brigada').select('*').order('data_inicio', { ascending: false }).order('id')),
    imtTudo(() => db.from('equipamentos_brigada').select('*').order('descricao').order('id')),
    db.from('atividades_campo_catalogo').select('*').order('ordem'),
    pmoCarregar('brigadas'),
  ])
  pmoEspera(b => abrEquipForm(null, b))
  cadFalhas([[br, 'As brigadas'], [pe, 'Os brigadistas'], [eq, 'As equipes'], [di, 'As atividades do diário'], [ep, 'Os equipamentos'], [at, 'As atividades do app'], [uc, 'As UCs']])
  const d = r => r.data || []
  Object.assign(ABR, { ucs: d(uc), brigadas: d(br), pessoas: d(pe), equipes: d(eq), diario: d(di), equip: d(ep), ativ: d(at) })
  const n = v => ABR.pessoas.filter(p => abrVezPessoa(p) === v).length, ativos = ABR.pessoas.filter(p => p.status === 'ativo').length
  document.getElementById('abr-frase').textContent = [imtQtd(ABR.brigadas.filter(b => b.ativa).length, 'brigada', 'brigadas'), imtQtd(ativos, 'brigadista ativo', 'brigadistas ativos'), n('vencido') && `${n('vencido')} com contrato terminado`, abrSemAcesso().length && `${abrSemAcesso().length} sem acesso ao app`].filter(Boolean).join(' · ')
  imtContar('abr-n-brigadas', ABR.brigadas.filter(b => abrVez(b) === 'chefe').length, 'Sem chefe'); imtContar('abr-n-pessoas', n('sem') + n('vencido'), 'Sem acesso ou com contrato terminado'); imtContar('abr-n-equipamentos', ABR.equip.filter(e => abrCond(e) === 'inoperante').length, 'Inoperantes')
  for (const [k, T] of Object.entries(ABR.T)) T.desenhar(ABR.abas.atual === k ? item : undefined)
}
const abrSemAcesso = () => ABR.pessoas.filter(p => p.status === 'ativo' && !p.usuario_id)
function abrFeito(r, certo, item) { if (r.error) { toast('Não foi salvo: ' + r.error.message, 'error'); return } toast(certo, 'success'); abrCarregar(item) }

// ── Brigadas e equipes ──────────────────────────────────────────────
function abrBrigadaPasso(b) {
  const q = abrVez(b)
  if (q === 'fim') return { texto: 'Se a brigada segue em campo, atualize as datas da temporada. Se não, desative.', acao: 'editar', rotulo: 'Atualizar a temporada' }
  if (q !== 'chefe') return null
  const ops = abrOpChefes(b.id)
  return ops.length ? { texto: 'Falta dizer quem chefia esta brigada.', html: cadEscolha('Chefe', ops), acao: 'chefe', rotulo: 'Definir o chefe' }
    : { texto: 'Falta quem chefia. Primeiro, dê a função Chefe de brigada a alguém desta brigada.', acao: 'pessoas', rotulo: 'Ver os brigadistas' }
}
function abrBrigadaCorpo(b) {
  const g = abrDaBrigada(b.id), eq = ABR.equipes.filter(e => e.brigada_id === b.id)
  return cadFicha(ABR_CAMPOS_BRIGADA, b, { titulo: 'Brigada', botoes: cadBtn('editar', 'Editar') + cadBtn('pessoas', `Ver os brigadistas (${g.length})`) + cadBtn('qr', 'QR para instalar o app') })
    + imtSec('Equipes', cadLinhas(eq.map(e => {
      const n = g.filter(p => p.equipe_id === e.id).length, l = abrPessoa(e.lider_id)
      return [esc('Equipe ' + e.nome), esc([imtQtd(n, 'pessoa', 'pessoas'), l ? 'líder: ' + l.nome_completo : 'sem líder'].join(' · ')), cadBtn('equipe', 'Mudar', ` data-id="${esc(e.id)}" aria-label="Mudar a equipe ${esc(e.nome)}"`) + cadBtn('tirar-equipe', 'Excluir', ` data-id="${esc(e.id)}" aria-label="Excluir a equipe ${esc(e.nome)}"`)]
    }), 'Nenhuma equipe.') + `<div class="imt-docs">${cadBtn('nova-equipe', 'Nova equipe')}</div>`)
}
// Quem chefia precisa da função Chefe de brigada: é por ela que o app mostra a brigada inteira (is_chefe_brigada). Usada também em Primeiros cadastros.
async function abrChefeGravar(b, id) {
  const p = abrPessoa(id)
  if (p.funcao !== 'chefe_brigada') { const r = await cadTabela('brigadistas', p, { funcao: 'chefe_brigada' }); if (r.error) return r }
  return cadTabela('brigadas', b, { chefe_id: id })
}
function abrBrigadaForm(b) {
  cadAbrir({ T: ABR.T.brigadas, titulo: b ? 'Editar a brigada' : 'Nova brigada', campos: ABR_CAMPOS_BRIGADA, d: b, pref: 'br', certo: b ? 'Brigada atualizada.' : 'Brigada criada, com as equipes A, B e C.', janela: 720,
    ligar: el => el.querySelector('#br-uc_id').addEventListener('change', ev => { const u = ABR.ucs.find(x => x.id === ev.target.value); if (u && u.regional) el.querySelector('#br-regional').value = u.regional }),
    gravar: d => cadTabela('brigadas', b, d), fim: abrCarregar })
}
async function abrBrigadaAcao(acao, b, botao) {
  if (acao === 'editar') abrBrigadaForm(b)
  else if (acao === 'qr') abrQR(b)
  else if (acao === 'pessoas') { if (await ABR.abas.ir('pessoas')) ABR.T.pessoas.filtrar({ brigada: b.id }) }
  else if (acao === 'chefe') { const id = cadEscolhido(botao); if (id) abrFeito(await abrChefeGravar(b, id), 'Chefe definido.', b.id) }
  else {
    const e = ABR.equipes.find(x => x.id === botao.dataset.id) || null
    if (acao === 'tirar-equipe') {
      if (!(await sigucConfirmar({ titulo: `Excluir a equipe ${e.nome}?`, texto: 'As pessoas e os registros desta equipe ficam sem equipe.', ok: 'Excluir', perigo: true }))) return
      const { data, error } = await db.from('equipes_brigada').delete().eq('id', e.id).select('id')
      abrFeito({ error: cadErro(error || (data.length ? null : { code: '42501' })) }, 'Equipe excluída.', b.id)
    } else {
      cadAbrir({ T: ABR.T.brigadas, titulo: e ? `Equipe ${e.nome}` : 'Nova equipe', campos: e ? ABR_CAMPOS_EQUIPE : ABR_CAMPOS_EQUIPE.slice(0, 1), d: e, dentro: true, pref: 'eq', certo: e ? 'Equipe atualizada.' : 'Equipe criada.',
        gravar: d => cadTabela('equipes_brigada', e, e ? d : { ...d, brigada_id: b.id }), fim: () => abrCarregar(b.id) })
    }
  }
}
function abrQR(b) {
  const j = imtJanela('Instalar o app', `<div class="cad-qr"><img src="${gerarQRDataURL(ABR_APP)}" alt="Código para instalar o app"><p><b>${esc(b.nome)}</b><br>Aponte a câmera do celular para instalar o app das Brigadas.</p><p class="imt-meta">${ABR_APP}</p></div>`, 'Imprimir', 420, { soConsulta: true })
  j.el.classList.add('cad-imprime')
  j.ok.addEventListener('click', () => window.print())
}

// ── Brigadistas ─────────────────────────────────────────────────────
function abrPessoaPasso(p) {
  const q = abrVezPessoa(p)
  if (q === 'vencido') return { texto: `O contrato terminou em ${formatData(p.data_fim)}, mas a pessoa continua como ativa. Renove ou encerre.`, acao: 'renovar', rotulo: 'Renovar o contrato' }
  if (q === 'sem') return { texto: 'Sem acesso, esta pessoa não registra nada em campo.', acao: 'acesso', rotulo: 'Criar o acesso ao app' }
  if (q === 'encerrado' && p.conta && p.conta.ativo) return { texto: 'O vínculo acabou, mas esta pessoa ainda consegue entrar no app. Quem desativa a conta é o Super Admin.', html: cadConta(p.usuario_id, 'Abrir a conta em Usuários') }
  return null
}
function abrPessoaCorpo(p) {
  const conta = !p.usuario_id ? 'Sem acesso' : p.conta && !p.conta.ativo ? 'Conta desativada' : 'Com acesso'
  const s = p.data_fim && p.status !== 'encerrado' ? cadBtn('renovar', 'Mudar o fim do contrato') : ''
  return cadFicha(ABR_CAMPOS_PESSOA, p, { titulo: ABR_ID, mais: { [ABR_VINC]: [['Acesso ao app', esc(conta)]] },
    botoes: cadBtn('editar', 'Editar') + (abrVezPessoa(p) === 'vencido' ? '' : s) + (p.status !== 'encerrado' ? cadBtn('encerrar', 'Encerrar o vínculo') : '') + (p.usuario_id ? cadConta(p.usuario_id, 'Ver a conta') : p.status === 'ativo' && abrVezPessoa(p) !== 'sem' ? cadBtn('acesso', 'Criar o acesso ao app') : '') + (p.foto_url ? cadBtn('tirar-foto', 'Tirar a foto') : '') })
}
// a lista de equipes é a da brigada escolhida
const abrLigarEquipe = el => el.querySelector('#bg-brigada_id').addEventListener('change', ev => {
  el.querySelector('#bg-equipe_id').innerHTML = `<option value="">Sem equipe</option>${abrOpEquipes(ev.target.value).map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}`
})
function abrPessoaNova() {
  let cred = null
  cadAbrir({ T: ABR.T.pessoas, titulo: 'Novo brigadista', campos: ABR_CAMPOS_PESSOA, pref: 'bg', janela: 760, certo: 'Brigadista cadastrado.', ligar: abrLigarEquipe,
    gravar: async ({ acesso, ...d }) => {
      const r = await cadTabela('brigadistas', null, d)
      if (r.error || !acesso) return r
      cred = await cadServidor('gerar-login-brigadista', { brigadista_id: r.id })
      return cred.error ? { id: r.id, aviso: `Cadastrado, mas o acesso ao app não foi criado: ${cred.error.message}` } : r
    },
    fim: id => { if (cred && !cred.error) cadAcessos([cred]); abrCarregar(id) } })
}
async function abrPessoaAcao(acao, p) {
  const T = ABR.T.pessoas, comum = { T, pref: 'bg', fim: () => abrCarregar(p.id) }
  if (acao === 'editar') cadAbrir({ ...comum, titulo: 'Editar o cadastro', campos: ABR_CAMPOS_PESSOA, d: p, certo: 'Cadastro atualizado.', ligar: abrLigarEquipe, gravar: d => cadTabela('brigadistas', p, d) })
  else if (acao === 'renovar') cadAbrir({ ...comum, dentro: true, titulo: 'Novo fim do contrato', campos: [{ k: 'data_fim', r: 'Vale até', t: 'data', obr: true, confere: v => v < imtDia() ? 'A data já passou.' : '' }], certo: 'Contrato atualizado.', gravar: d => cadTabela('brigadistas', p, d) })
  else if (acao === 'encerrar') {
    cadAbrir({ ...comum, dentro: true, titulo: 'Encerrar o vínculo', rotulo: 'Encerrar', perigo: true, certo: 'Vínculo encerrado.', campos: [{ t: 'nota', r: p.usuario_id ? 'A pessoa sai das listas de ativos. O acesso ao app continua até o Super Admin desativar a conta.' : 'A pessoa sai das listas de ativos.' },
      { k: 'data_fim', r: 'Último dia', t: 'data', obr: true, novo: p.data_fim && p.data_fim < imtDia() ? p.data_fim : imtDia(), confere: v => v < p.data_inicio ? 'O último dia vem antes do início do contrato.' : '' }], gravar: d => cadTabela('brigadistas', p, { ...d, status: 'encerrado' }) })
  } else if (acao === 'acesso') {
    let cred
    cadAbrir({ ...comum, dentro: true, titulo: 'Criar o acesso ao app', rotulo: 'Criar o acesso', certo: 'Acesso criado.', campos: [
      { k: 'email', r: 'E-mail', t: 'email', novo: p.email, dica: 'Sem e-mail, a pessoa entra com o CPF.' },
      { k: 'senha_temp', r: 'Senha provisória', dica: 'Em branco, o sistema cria uma. É trocada na primeira entrada.', confere: v => v && v.length < 6 ? 'A senha provisória precisa de 6 letras ou números.' : '' }],
      gravar: async d => { cred = await cadServidor('gerar-login-brigadista', { brigadista_id: p.id, ...d }); return cred.error ? cred : {} }, fim: () => { cadAcessos([cred]); abrCarregar(p.id) } })
  } else if (acao === 'tirar-foto') {
    if (await sigucConfirmar({ titulo: 'Tirar a foto?', texto: 'No lugar dela aparecem as iniciais do nome.', ok: 'Tirar', perigo: true })) abrFeito(await abrFoto(p, null), 'Foto retirada.', p.id)
  }
}
// Quem tem conta: a foto é a da conta e vale em todos os apps. Sem conta: fica só no cadastro do brigadista.
const abrFoto = (p, foto) => p.usuario_id ? cadFotoDaConta(p.usuario_id, foto, p.foto_url)
  : cadFotoGravar('brigadistas', `${Date.now()}_${Math.random().toString(36).slice(2)}`, foto, url => cadTabela('brigadistas', p, { foto_url: url }), p.foto_url)
async function abrTodosAcessos() {
  const n = abrSemAcesso().length
  if (!(await sigucConfirmar({ titulo: 'Criar acesso ao app', texto: `${n === 1 ? '1 pessoa ativa vai' : `${n} pessoas ativas vão`} receber acesso, com senha provisória criada pelo sistema.`, ok: 'Criar' }))) return
  const r = await cadServidor('gerar-login-brigadista', { lote: true })
  if (r.error) { toast('Os acessos não foram criados: ' + r.error.message, 'error'); return }
  cadAcessos(r.resultados || [], r.erros || [])
  abrCarregar()
}

// ── Diário, equipamentos e atividades do app ────────────────────────
function abrDiarioForm(a) {
  cadAbrir({ T: ABR.T.diario, titulo: a ? 'Editar a atividade' : 'Lançar atividade', campos: ABR_CAMPOS_DIARIO, d: a, pref: 'di', certo: a ? 'Atividade atualizada.' : 'Atividade lançada.', fim: abrCarregar,
    gravar: d => cadTabela('atividades_brigada', a, d.brigada_id ? { ...d, uc_id: (abrBrigada(d.brigada_id) || {}).uc_id || null } : d) })
}
// bem: o que chegou do Patrimônio. Cada bem é uma linha, com uma unidade; o valor da compra fica só lá.
function abrEquipForm(e, bem) {
  const iguais = bem ? pmoIguais(bem).length : 0, so = bem || pmoDe(e)
  const campos = [...pmoCampos(ABR_CAMPOS_EQUIP, bem, e).filter(c => !so || !['quantidade', 'valor_aquisicao'].includes(c.k)).map(c => c.k === 'descricao' && bem ? { ...c, novo: bem.descricao } : c),
    ...(iguais ? [{ k: 'todos', r: `Cadastrar também ${iguais === 1 ? 'o outro igual' : `os outros ${iguais} iguais`}, com os mesmos dados`, t: 'sim', novo: true, largo: true }] : [])]
  if (bem) { cadAbrir({ T: ABR.T.equipamentos, titulo: 'Completar o cadastro nas Brigadas', antes: `<p>${esc(pmoNome(bem))}, ${esc(bem.codigo)}.</p>`, campos, pref: 'ep', certo: iguais ? 'Pronto.' : 'Equipamento cadastrado.', fim: abrCarregar, gravar: ({ todos, ...d }) => pmoGravar(bem, todos, d, x => cadTabela('equipamentos_brigada', null, x)) }); return }
  cadAbrir({ T: ABR.T.equipamentos, titulo: e ? 'Editar o equipamento' : 'Novo equipamento', campos, d: e, pref: 'ep', certo: e ? 'Equipamento atualizado.' : 'Equipamento cadastrado.', gravar: d => cadTabela('equipamentos_brigada', e, d), fim: abrCarregar })
}
function abrAtivForm(a) {
  cadAbrir({ T: ABR.T.atividades, titulo: a ? 'Editar a atividade' : 'Nova atividade do app', campos: ABR_CAMPOS_ATIV, d: a, pref: 'at', certo: a ? 'Atividade atualizada.' : 'Atividade criada.', gravar: d => cadTabela('atividades_campo_catalogo', a, d), fim: abrCarregar,
    ligar: el => { if (!a) el.querySelector('#at-label').addEventListener('input', ev => { el.querySelector('#at-slug').value = imtNorm(ev.target.value).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') }) } })
}
async function abrAtivAcao(acao, a) {
  if (acao === 'editar') { abrAtivForm(a); return }
  if (a.ativo && !(await sigucConfirmar({ titulo: `Desativar "${a.label}"?`, texto: 'Ela deixa de aparecer no app. Os registros já feitos continuam como estão.', ok: 'Desativar', perigo: true }))) return
  abrFeito(await cadTabela('atividades_campo_catalogo', a, { ativo: !a.ativo }), a.ativo ? 'Atividade desativada.' : 'Atividade ativada.', a.id)
}

// ── Apagar registros de campo (só Super Admin) ──────────────────────
async function abrApagar() {
  const el = document.getElementById('abr-apagar')
  el.innerHTML = `<div class="card cad-cartao">${skeletonBlocoHTML(3)}</div>`
  const [re, fa] = await Promise.all(['registros_campo', 'registro_fauna'].map(t => imtTudo(() => db.from(t).select('id,fotos_urls').order('id'))))
  const n = r => r.error ? '—' : r.data.length, fotos = [re, fa].reduce((s, r) => s + (r.data || []).reduce((x, l) => x + (l.fotos_urls || []).length, 0), 0)
  el.innerHTML = `<div class="card cad-cartao"><h3 class="cad-tit imt-erro">Apagar todos os registros de campo</h3>
    <p>Apaga os registros, os animais e as fotos de <b>todas as brigadas</b>, para sempre. Serve só para limpar dados de teste antes da operação de verdade.</p>
    ${imtDl([['Registros de campo', n(re)], ['Registros de animais', n(fa)], ['Fotos', re.error || fa.error ? '—' : fotos]])}
    <button type="button" class="btn btn-danger imt-mt" data-abr-apagar>${bico('trash')} Apagar tudo</button></div>`
}
function abrApagarForm() {
  const j = cadAbrir({ titulo: 'Apagar todos os registros de campo', rotulo: 'Apagar tudo', pref: 'ap', janela: 460, certo: 'Registros apagados.', campos: [
    { t: 'nota', r: 'Isto não pode ser desfeito. Todos os registros, animais e fotos de todas as brigadas somem do Sigabio.' },
    { k: 'senha', r: 'Sua senha do Sigabio', t: 'senha', obr: true, largo: true }],
    gravar: async ({ senha }) => {
      const { error } = await db.auth.signInWithPassword({ email: ABR.eu.email, password: senha })
      if (error) return { error: 'a senha não confere.' }
      const r = await db.rpc('zerar_registros_campo')
      if (r.error) return r
      const marca = '/registros-campo/', nomes = (r.data.fotos_paths || []).filter(u => u.includes(marca)).map(u => u.slice(u.indexOf(marca) + marca.length))
      let ficou = 0
      for (let i = 0; i < nomes.length; i += 100) { const x = await db.storage.from('registros-campo').remove(nomes.slice(i, i + 100)); if (x.error) ficou += Math.min(100, nomes.length - i) }
      return ficou ? { aviso: `Registros apagados, mas ${imtQtd(ficou, 'foto continua guardada', 'fotos continuam guardadas')} no servidor.` } : {}
    }, fim: abrApagar })
  j.ok.classList.replace('btn-primary', 'btn-danger')
}
