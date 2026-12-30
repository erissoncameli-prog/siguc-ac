// Primeiros cadastros, etapa 2: o que cada passo usa no DEUC, nas Brigadas, no Biomonitor, na Água, nas estações e no Diagnóstico.
// Completa ROT_FAZER (js/roteiro-tela.js, onde está a explicação de cada chave). As contas são as de _rot_conta (migration 479).

// ── Brigadas ──
async function rotBrigadas() {
  const [br, pe, eq] = await rotLer(db.from('brigadas').select('id,nome,ativa,temporada_inicio,temporada_fim,chefe_id').order('nome'),
    imtTudo(() => db.from('brigadistas').select('id,nome_completo,cpf,email,brigada_id,funcao,usuario_id,data_fim,equipe_id,tipo_sanguineo,contato_emergencia_nome,contato_emergencia_telefone').eq('status', 'ativo').order('nome_completo').order('id')),
    db.from('equipes_brigada').select('id,brigada_id,nome').eq('ativa', true).order('nome'))
  Object.assign(ABR, { brigadas: br, pessoas: pe, equipes: eq })
}
const _rotBrigadistas = vale => ABR.pessoas.filter(vale).map(p => ({ id: p.id, nome: p.nome_completo, meta: abrFuncao(p.funcao), g: abrNome(p.brigada_id), d: p }))
const _rotAtivas = vale => ABR.brigadas.filter(b => b.ativa && vale(b))
const _rotNaTela = (href, rotulo) => `<a class="imt-link" href="${href}">${rotulo}</a>`
// Só o que mudou vai para o banco, como nas telas de origem
const _rotGrava = (tabela, l, v) => cadTabela(tabela, l.d, Object.fromEntries(Object.entries(v).filter(([k, x]) => (l.d[k] ?? null) !== x)))
const _rotEmail = v => v && !/^\S+@\S+\.\S+$/.test(v) ? `Confira o e-mail: ${v}` : ''
const _rotAlgum = el => [...el.querySelectorAll('[data-cad]')].some(i => i.value.trim())
// Quem continua: até o fim da temporada nova da brigada, se ela já tem uma
const _rotAte = b => { const f = (abrBrigada(b) || {}).temporada_fim; return rotAcaba(f, ROT.d.hoje) ? '' : f }
const _rotContrato = b => [{ k: 'fica', r: 'Continua?', t: 'escolha', obr: true, vazio: 'Ainda não sei', valor: () => '', ops: [['sim', 'Continua'], ['nao', 'Saiu da brigada']] },
  { k: 'ate', r: 'Contrato até', t: 'data', obr: true, se: ['fica', v => v === 'sim'], valor: () => _rotAte(b), novo: _rotAte(b), confere: v => v < ROT.d.hoje ? 'A data do contrato já passou.' : '' }]

// ── Estações e água ──
async function rotRios() { [RHE.estacoes] = await rotLer(db.from('vw_rh_estacoes_detalhe').select('*').eq('ativo', true).order('nome')) }
const ROT_RIOS = ['rh-hidro', 'cadastro-mapa', 'rh-estacoes'], _rotTelaRios = _rotNaTela('rh-estacoes.html?roteiro=1', 'Plataformas de Coleta')

// ── Unidades ──
async function rotUnidades() { const [l] = await rotLer(db.from('unidades_conservacao').select('id,codigo,nome,status,telefone_contato,email_contato,tem_plano_manejo,plano_manejo_ano').eq('ativo', true).eq('esfera', 'estadual').order('codigo')); return l }
const _rotUcs = (x, vale) => x.filter(vale).map(u => ({ id: u.id, nome: u.nome, meta: u.codigo, d: u }))
const _rotUnidade = (vale, ks, mais) => ({ arq: ['unidades'], carregar: rotUnidades, linhas: x => _rotUcs(x, vale), campos: () => ks.map(k => _rotCampo(UNI_CAMPOS, k, mais)), pronta: _rotAlgum, gravar: (l, v) => _rotGrava('unidades_conservacao', l, v) })

Object.assign(ROT_FAZER, {
  temporada: {
    arq: ['admin-brigadas'], carregar: rotBrigadas, antes: () => `<p>Se uma brigada não vai voltar, desative-a em ${_rotNaTela('admin-brigadas.html?roteiro=1', 'Administrar Brigadas')}.</p>`,
    linhas: () => _rotAtivas(b => rotAcaba(b.temporada_fim, ROT.d.hoje)).map(b => ({ id: b.id, nome: b.nome, meta: b.temporada_fim ? `${b.temporada_fim < ROT.d.hoje ? 'Terminou' : 'Termina'} em ${rotDia(b.temporada_fim)}` : 'Sem datas', d: b })),
    campos: l => { const n = rotTemporada(l.d.temporada_inicio, l.d.temporada_fim, ROT.d.hoje); return [_rotCampo(ABR_CAMPOS_BRIGADA, 'temporada_inicio', { r: 'Começa em', obr: true, valor: () => n.inicio }),
      { k: 'temporada_fim', r: 'Termina em', t: 'data', obr: true, valor: () => n.fim, confere: (v, d) => v < d.temporada_inicio ? 'O fim da temporada vem antes do início.' : rotAcaba(v, ROT.d.hoje) ? 'Esta temporada termina em menos de 30 dias. Informe a próxima.' : '' }] },
    pronta: _rotAlgum, gravar: (l, v) => _rotGrava('brigadas', l, v),
  },
  'contratos-brigada': {
    arq: ['admin-brigadas'], carregar: rotBrigadas, parte: 'Brigada', antes: () => '<p>Quem saiu deixa as listas, mas ainda entra no aplicativo até o Super Admin desativar a conta.</p>',
    linhas: () => _rotBrigadistas(p => p.data_fim && p.data_fim < ROT.d.hoje).map(l => ({ ...l, meta: `${l.meta} · terminou em ${rotDia(l.d.data_fim)}` })),
    campos: l => _rotContrato(l.d.brigada_id), todos: l => _rotContrato(l.d.brigada_id), pronta: el => !!el.querySelector('[data-cad="fica"]').value, nada: 'Diga de pelo menos uma pessoa se ela continua.',
    gravar: (l, v) => cadTabela('brigadistas', l.d, v.fica === 'sim' ? { data_fim: v.ate } : { status: 'encerrado' }),
  },
  'chefe-brigada': {
    arq: ['admin-brigadas'], carregar: rotBrigadas, uma: true,
    linhas: () => _rotAtivas(b => !b.chefe_id).map(b => ({ id: b.id, nome: b.nome, meta: imtQtd(abrDaBrigada(b.id).length, 'pessoa ativa', 'pessoas ativas'), d: b })),
    campos: l => [{ k: 'chefe_id', r: `Chefe da ${l.nome}`, t: 'escolha', vazio: 'Ainda não sei', valor: () => '', ops: () => abrDaBrigada(l.id).map(p => [p.id, `${p.nome_completo} (${abrFuncao(p.funcao)})`]) }],
    pronta: _rotAlgum, gravar: (l, v) => abrChefeGravar(l.d, v.chefe_id),
  },
  'equipe-brigada': {
    arq: ['admin-brigadas'], carregar: rotBrigadas, parte: 'Brigada', uma: true,
    linhas: () => _rotBrigadistas(p => !p.equipe_id && p.funcao === 'brigadista' && abrOpEquipes(p.brigada_id).length),
    campos: l => [{ k: 'equipe_id', r: `Equipe de ${l.nome}`, t: 'escolha', vazio: 'Sem equipe', ops: () => abrOpEquipes(l.d.brigada_id) }],
    todos: l => [{ k: 'equipe_id', r: 'Equipe para todos', t: 'escolha', vazio: 'Escolha…', ops: () => abrOpEquipes(l.d.brigada_id) }], pronta: _rotAlgum, gravar: (l, v) => _rotGrava('brigadistas', l, v),
  },
  'contato-emergencia': {
    arq: ['admin-brigadas'], carregar: rotBrigadas, parte: 'Brigada', linhas: () => _rotBrigadistas(p => !String(p.contato_emergencia_telefone || '').trim()),
    campos: () => [_rotCampo(ABR_CAMPOS_PESSOA, 'contato_emergencia_nome', { r: 'Nome' }), _rotCampo(ABR_CAMPOS_PESSOA, 'contato_emergencia_telefone', { r: 'Telefone', obr: true }), _rotCampo(ABR_CAMPOS_PESSOA, 'tipo_sanguineo', { vazio: 'Não sei' })],
    pronta: _rotAlgum, gravar: (l, v) => _rotGrava('brigadistas', l, v),
  },
  'acesso-brigada': {
    arq: ['admin-brigadas'], carregar: rotBrigadas, salvar: 'Criar os acessos', nada: 'Marque quem vai receber o acesso.', linhas: () => _rotBrigadistas(p => !p.usuario_id).map(l => ({ ...l, meta: `${l.meta} · ${l.g}` })),
    campos: () => [{ k: 'criar', r: 'Criar o acesso', t: 'sim', valor: () => true }, { k: 'email', r: 'E-mail', t: 'email', confere: _rotEmail, dica: 'Sem e-mail, a pessoa entra com o CPF.' }], pronta: el => el.querySelector('[data-cad="criar"]').checked,
    gravar: async (l, v) => { const r = await cadServidor('gerar-login-brigadista', { brigadista_id: l.id, email: v.email }); return r.error ? r : { cred: r } },
  },
  'acesso-monitor': {
    arq: ['biomonitor-especies', 'admin-biomonitor'], salvar: 'Criar os acessos', uma: true, nada: 'Escreva o e-mail de pelo menos uma pessoa.', antes: () => `<p>Quem não é mais monitor: encerre o vínculo em ${_rotNaTela('admin-biomonitor.html?roteiro=1', 'Administrar Biomonitor')}.</p>`,
    carregar: async () => { const [m, g] = await rotLer(db.from('monitores_biodiversidade').select('id,nome_completo,email,grupo_id,funcao').eq('status', 'ativo').is('usuario_id', null).order('nome_completo'), db.from('grupos_biomonitor').select('id,nome')); return m.map(x => ({ ...x, grupo: (g.find(y => y.id === x.grupo_id) || {}).nome })) },
    linhas: x => x.map(m => ({ id: m.id, nome: m.nome_completo, meta: [BAM_FUNCAO[m.funcao], m.grupo].filter(Boolean).join(' · '), d: m })), campos: l => [{ k: 'email', r: `E-mail de ${l.nome}`, t: 'email', ph: 'nome@exemplo.com', confere: _rotEmail }], pronta: _rotAlgum,
    gravar: async (l, v) => { const r = await cadServidor('gerar-login-monitor', { monitor_id: l.id, email: v.email }); return r.error ? r : { cred: { ...r, login: r.email } } },
  },
  cotas: {
    arq: ROT_RIOS, carregar: rotRios, linhas: () => RHE.estacoes.filter(e => e.tipo !== 'pluviometrica' && rheSemCota(e)).map(e => ({ id: e.id, nome: e.nome, meta: rheSub(e), d: e })),
    campos: () => RHE_COTAS.filter(c => c.sec === RHE_CHEIA), pronta: _rotAlgum, gravar: (l, v) => _rotGrava('rh_estacoes', l, v), nada: 'Informe a cota de pelo menos uma estação.',
  },
  'lugar-estacao': {
    arq: ROT_RIOS, carregar: rotRios, antes: () => `<p>Prefere clicar no mapa? Abra a estação em ${_rotTelaRios}.</p>`, linhas: () => RHE.estacoes.filter(e => !rheOnde(e)).map(e => ({ id: e.id, nome: e.nome, meta: rheSub(e), d: e })),
    campos: () => cadLugar(rheOnde, { obr: true }), pronta: _rotAlgum, gravar: (l, v) => cadTabela('rh_estacoes', l.d, cadLugarGeom(v)),
  },
  'lugar-ponto': {
    carregar: async () => (await rotLer(db.from('agua_pontos_coleta').select('id,nome,rio,municipio').eq('ativo', true).eq('coordenada_conferida', false).order('nome')))[0], link: ['agua-pontos.html?roteiro=1', 'Abrir os pontos'],
    corpo: x => cadLinhas(x.map(p => [esc(p.nome), esc([p.rio, p.municipio].filter(Boolean).join(' · ')), `<a class="btn btn-sm btn-secondary" href="agua-pontos.html?item=${encodeURIComponent(p.id)}&roteiro=1" aria-label="Abrir ${esc(p.nome)}">Abrir</a>`]), 'Nenhum ponto a conferir.'),
  },
  'campanha-agua': {
    arq: ['agua-campo', 'agua-painel-campanha'],
    carregar: async () => { const [l] = await rotLer(db.from('agua_campanhas').select('ano,ordem,mes,pontos_previstos,observacoes').gte('mes', acpCampanha(ROT.d.hoje).mes)); return acpLista(l, ROT.d.hoje).filter(k => k.mes >= acpCampanha(ROT.d.hoje).mes).reverse() },
    campos: x => { const dentro = (v, d) => { const [de, ate] = acpJanela(x.find(k => k.mes === d.mes)); return v < de || v > ate ? `Para esta campanha, use datas de ${rotDia(de)} a ${rotDia(ate)}.` : '' }
      return [{ k: 'mes', r: 'Campanha', t: 'escolha', obr: true, largo: true, novo: x[0].mes, ops: x.map(k => [k.mes, `${k.titulo} (${k.rotulo})`]) }, { k: 'inicio', r: 'Vai a campo de', t: 'data', obr: true, confere: dentro }, { k: 'fim', r: 'Até', t: 'data', obr: true, confere: (v, d) => v < d.inicio ? 'O fim vem antes do começo.' : dentro(v, d) }] },
    gravar: (v, x) => { const k = x.find(z => z.mes === v.mes); return rotRpc('agua_campanha_salvar', { p_ano: k.ano, p_ordem: k.ordem, p_inicio: v.inicio, p_fim: v.fim, p_pontos: k.pontos_previstos || null, p_observacoes: k.observacoes || null }) },
  },
  // Já vêm todas preenchidas com "Criada": só vale a linha que a pessoa mudou
  'situacao-uc': { ..._rotUnidade(() => true, ['status']), uma: true, campos: l => [_rotCampo(UNI_CAMPOS, 'status', { r: `Situação de ${l.nome}`, vazio: undefined })], pronta: el => el.querySelector('select').value !== 'criada', nada: 'Mude pelo menos uma. Se todas estão mesmo como “Criada”, use “Não se aplica”.' },
  'contato-uc': _rotUnidade(u => !u.telefone_contato && !u.email_contato, ['telefone_contato', 'email_contato'], { dica: '' }),
  'plano-manejo': { ..._rotUnidade(u => u.tem_plano_manejo && !u.plano_manejo_ano, ['plano_manejo_ano'], { dica: '', r: 'Ano do plano' }), uma: true },
  'modelos-imac': {
    carregar: async () => { const [l] = await rotLer(db.from('car_fundamentacao_modelos').select('chave,versao,titulo,situacao').order('chave').order('versao', { ascending: false })); return l.filter((m, i) => !i || l[i - 1].chave !== m.chave) }, link: ['relatorios.html?roteiro=1#sol', 'Abrir os modelos'],
    corpo: x => cadLinhas(x.map(m => [esc(m.titulo), m.situacao === 'validado' ? 'Revisado pelo Jurídico' : `Minuta, versão ${esc(m.versao)}`, '']), 'Nenhum modelo cadastrado.'),
  },
  questionario: { link: ['socio-questionarios.html?roteiro=1', 'Abrir Questionários'], corpo: () => '' },
  'campanha-socio': { link: ['socio-questionarios.html?ver=campanhas&roteiro=1', 'Abrir Campanhas'], corpo: () => '' },
  aplicadores: { link: ['socio-questionarios.html?ver=campanhas&roteiro=1', 'Abrir Campanhas'], corpo: () => '<p>Abra a campanha e escolha a equipe. Quem é de outro setor precisa pedir acesso ao questionário antes.</p>' },
})
