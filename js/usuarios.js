// Usuários: contas de acesso, perfil e situação de cada pessoa. Prefixo usr. Lista e ficha na peça comum (js/cadastro.js).
// Criar conta, trocar o e-mail e redefinir a senha passam pelo servidor (Edge Functions): mexem no login, não só no cadastro.

const USR = { lista: [], ucs: [], setores: [], tela: null, eu: null }

const USR_PERFIL = {
  super_admin: 'Super Admin', gestor: 'Gestor', tecnico: 'Técnico', financeiro: 'Financeiro', visualizador: 'Visualizador',
  brigadista: 'Brigadista', biologo: 'Biólogo', secretario: 'Secretário', diretor: 'Diretor', chefe_departamento: 'Chefe de departamento', gestor_uc: 'Gestor de UC',
  assistente_admin: 'Assistente administrativo', pesquisador_externo: 'Pesquisador externo', validador_brigada: 'Validador das brigadas', validador_fauna: 'Validador de fauna',
}
const USR_ESCOLHE = ['visualizador', 'tecnico', 'financeiro', 'gestor', 'super_admin']   // os outros nascem no cadastro próprio (brigadista, pesquisador…)
const USR_SIT = {
  bloqueada: { rotulo: 'Bloqueadas agora', curto: 'Bloqueadas', dica: 'Erraram a senha 5 vezes', urgente: true },
  nunca:     { rotulo: 'Ainda não entraram', curto: 'Não entraram', dica: 'Conta criada, nenhuma entrada no site' },
  ativa:     { rotulo: 'Ativas', dica: 'Já entraram no site' },
  app:       { rotulo: 'Usam só o app de campo', curto: 'Só app', dica: 'Brigadistas' },
  desativada:{ rotulo: 'Desativadas', dica: 'Sem acesso' },
}
function usrSituacao(u, agora = Date.now()) {
  if (!u.ativo) return 'desativada'
  if (u.bloqueado_ate && Date.parse(u.bloqueado_ate) > agora) return 'bloqueada'
  if (u.ultimo_login) return 'ativa'
  return u.perfil === 'brigadista' ? 'app' : 'nunca'
}
const usrUC = u => u.unidades_conservacao ? `${u.unidades_conservacao.codigo} — ${u.unidades_conservacao.nome}` : ''
const usrPerfil = p => USR_PERFIL[p] || p
const usrEhSuper = () => USR.eu.perfil === 'super_admin'

const usrDef = {
  campos: {
    situacao: { titulo: 'Situação da conta', valor: u => usrSituacao(u), opcoes: USR_SIT },
    perfil: { titulo: 'Perfil', valor: u => u.perfil, nome: u => usrPerfil(u.perfil), ordem: (a, b) => Object.keys(USR_PERFIL).indexOf(a) - Object.keys(USR_PERFIL).indexOf(b) },
    uc: { titulo: 'UC', valor: u => u.uc_id, nome: usrUC, sem: 'Todas as UCs', todos: 'Todas' },
  },
  marcas: { provisoria: { rotulo: 'Senha provisória', vale: u => u.ativo && u.deve_trocar_senha } },
  texto: u => [u.nome_completo, u.email, u.cargo, usrPerfil(u.perfil), usrUC(u)].join(' '),
}

const USR_CAMPOS = [
  { k: 'nome_completo', r: 'Nome completo', obr: true, largo: true, ver: false },
  { k: 'email', r: 'E-mail', t: 'email', obr: true, largo: true, ph: 'nome@ac.gov.br', dica: 'É com ele que a pessoa entra.', trava: u => u && !usrEhSuper() ? 'É o login da pessoa. Só o Super Admin troca.' : '' },
  { k: 'perfil', r: 'Perfil', t: 'escolha', obr: true, novo: 'visualizador', ops: USR_ESCOLHE.map(p => [p, USR_PERFIL[p]]), atual: u => usrPerfil(u.perfil), dica: 'O que a pessoa pode fazer. Na dúvida, escolha o menor.' },
  { k: 'uc_id', r: 'UC de atuação', t: 'escolha', vazio: 'Todas as UCs', ops: () => USR.ucs.map(u => [u.id, `${u.codigo} — ${u.nome}`]), atual: usrUC, ver: u => esc(usrUC(u) || 'Todas') },
  { k: 'cargo', r: 'Cargo', ph: 'Analista Ambiental' },
  { k: 'telefone', r: 'Telefone', t: 'tel', ph: '(68) 99999-9999' },
  { k: 'unidade_org_id', r: 'Lotação', t: 'escolha', so: 'novo', largo: true, vazio: 'Definir depois', ops: () => USR.setores.map(s => [s.id, `${s.sigla} — ${s.nome}`]), dica: 'O setor onde a pessoa trabalha. Depois se muda em Estrutura Organizacional, aba Lotações.' },
  { k: 'senha', r: 'Senha inicial', t: 'senha', so: 'novo', obr: true, largo: true, dica: 'Pelo menos 8 letras ou números. A pessoa troca na primeira entrada.', confere: v => v.length < 8 ? 'A senha precisa de pelo menos 8 letras ou números.' : '' },
]

async function usrIniciar() {
  const eu = USR.eu = await cadEntrar(['super_admin', 'gestor'])
  if (!eu) return
  cadMontar(gerarLayout('Usuários', 'usuarios'), `<div class="imt-alto"><p class="imt-sub" id="usr-frase">Contas de acesso à plataforma, perfil e situação de cada pessoa.</p><div id="usr-acoes" class="imt-acoes"><a class="btn btn-secondary" href="historico-acessos.html">${bico('clock')} Histórico de acessos</a></div></div>
    <div id="usr-lista"></div><input type="file" id="usr-foto-arq" accept="image/*" hidden>`)
  document.getElementById('usr-foto-arq').addEventListener('change', usrFotoEscolhida)
  USR.tela = cadTela({
    id: 'usr', el: document.getElementById('usr-lista'), acoes: document.getElementById('usr-acoes'), chave: 'siguc_usuarios_tela', eu: eu.id,
    um: 'usuário', varios: 'usuários', buscar: 'Buscar nome, e-mail ou cargo…', def: usrDef, lista: () => USR.lista, agrupar: { situacao: 'Situação', perfil: 'Perfil' },
    novo: { rotulo: 'Novo usuário', abrir: usrNovo },
    linha: u => ({ titulo: u.nome_completo, meta: esc([u.email, u.cargo].filter(Boolean).join(' · ')), sit: usrPerfil(u.perfil), nivel: u.ativo ? 'info' : 'neutro', extra: esc(u.ultimo_login ? `entrou em ${imtDataHora(u.ultimo_login)}` : '') }),
    titulo: u => u.nome_completo, sub: u => esc([usrPerfil(u.perfil), u.cargo].filter(Boolean).join(' · ')),
    sit: u => ({ bloqueada: ['Bloqueada por senha errada', 'erro'], nunca: ['Ainda não entrou no site', 'alerta'], ativa: ['Conta ativa', 'feito'], app: ['Usa só o app de campo', 'info'], desativada: ['Conta desativada', 'erro'] })[usrSituacao(u)],
    foto: usrFotoHTML, aoDesenhar: usrFotoLigar, passo: usrPasso, corpo: usrCorpo, acao: usrAcao,
  })
  await usrCarregar(imtLerEndereco().item)
}

async function usrCarregar(item) {
  const [us, uc, st] = await Promise.all([
    imtTudo(() => db.from('usuarios').select('*,unidades_conservacao!fk_usuarios_uc(nome,codigo)').order('nome_completo').order('id')),
    db.from('unidades_conservacao').select('id,nome,codigo').eq('ativo', true).order('codigo'),
    db.from('unidades_organizacionais').select('id,sigla,nome').eq('ativo', true).order('sigla'),
  ])
  if (us.error) { USR.tela.erro(`Os usuários não carregaram. Atualize a página. ${esc(us.error.message)}`); return }
  USR.lista = us.data; USR.ucs = uc.data || []; USR.setores = st.data || []
  cadFalhas([[uc, 'As UCs'], [st, 'Os setores']])
  const ativas = USR.lista.filter(u => u.ativo), adm = ativas.filter(u => ['super_admin', 'gestor'].includes(u.perfil)).length
  document.getElementById('usr-frase').textContent = [imtQtd(ativas.length, 'conta ativa', 'contas ativas'), imtQtd(USR.lista.length - ativas.length, 'desativada', 'desativadas'), `${adm} ${adm === 1 ? 'administra' : 'administram'} (Super Admin e Gestor)`].join(' · ')
  USR.tela.desenhar(item)
}

function usrPasso(u) {
  const s = usrSituacao(u), senha = usrEhSuper() ? { acao: 'senha', rotulo: 'Redefinir senha' } : {}, quem = usrEhSuper() ? '' : ' Só o Super Admin redefine a senha.'
  if (s === 'bloqueada') return { texto: `Errou a senha 5 vezes. Pode tentar de novo às ${new Date(u.bloqueado_ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Se esqueceu, faça uma senha nova.${quem}`, ...senha }
  if (s === 'nunca') return { texto: `A conta existe, mas a pessoa ainda não entrou no site. Se ela perdeu a senha inicial, faça outra.${quem}`, ...senha }
  if (s === 'desativada') return { texto: 'Sem acesso. O que a pessoa registrou continua guardado.', acao: 'ativar', rotulo: 'Reativar a conta' }
  return null
}
function usrCorpo(u) {
  const botoes = cadBtn('editar', 'Editar') + (usrEhSuper() && !['bloqueada', 'nunca'].includes(usrSituacao(u)) ? cadBtn('senha', 'Redefinir senha') : '') + (u.ativo ? cadBtn('desativar', 'Desativar') : '')
  return cadFicha(USR_CAMPOS, u, { botoes })
    + imtSec('Acesso', imtDl([['Última entrada', u.ultimo_login ? esc(imtDataHora(u.ultimo_login)) : 'Nenhuma no site'], ['Senha', u.deve_trocar_senha ? 'Provisória: vai trocar na próxima entrada' : 'Já trocada pela pessoa'], ['Conta criada em', u.criado_em ? esc(formatData(u.criado_em)) : '']])
      + `<div class="imt-docs">${cadLink(`historico-acessos.html?usuario_id=${encodeURIComponent(u.id)}&nome=${encodeURIComponent(u.nome_completo)}`, 'Histórico de acessos')}</div>`)
}

// ── Foto ── (moldura e menu de js/avatar-foto.js; a RPC leva a foto para todos os apps que a pessoa usa)
const usrFotoHTML = u => `<div class="avatar-foto-wrap" onclick="avatarFotoClicar('usr-foto')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();avatarFotoClicar('usr-foto')}" role="button" tabindex="0" aria-label="Ver ou trocar a foto de ${esc(u.nome_completo)}" title="Ver ou trocar a foto">
  <div class="avatar-foto-anel"></div><div class="avatar-foto" id="usr-foto-img">${esc(iniciais(u.nome_completo))}</div></div>`
async function usrFotoLigar() {
  const u = USR.tela.det
  avatarFotoRegistrar('usr-foto', { temFoto: () => !!u.foto_url, verFoto: () => fotoUrlAssinada(u.foto_url), trocarFoto: () => document.getElementById('usr-foto-arq').click() })
  const url = u.foto_url ? await fotoUrlAssinada(u.foto_url) : null, img = document.getElementById('usr-foto-img')
  if (url && img && USR.tela.det === u) { img.style.backgroundImage = `url("${url}")`; img.textContent = '' }
}
async function usrFotoEscolhida(ev) {
  const arq = ev.target.files[0], u = USR.tela.det
  ev.target.value = ''
  if (!arq || !u) return
  if (arq.size > 5 * 1024 * 1024 || (arq.type && !/^image\//.test(arq.type))) { toast('Escolha uma imagem de até 5 MB.', 'warning'); return }
  const caminho = `${u.id}/${Date.now()}.jpg`
  const { error } = await db.storage.from('avatares').upload(caminho, await avatarFotoReduzir(arq, 512), { contentType: 'image/jpeg', upsert: false })
  const r = error ? { error } : await db.rpc('admin_atualizar_foto_usuario', { p_usuario_id: u.id, p_url: db.storage.from('avatares').getPublicUrl(caminho).data.publicUrl })
  if (r.error) { toast('A foto não foi salva: ' + r.error.message, 'error'); return }
  toast('Foto trocada. Vale para todos os apps que a pessoa usa.', 'success')
  usrCarregar(u.id)
}

// ── Ações ───────────────────────────────────────────────────────────
// Edge Function com a sessão de quem está logado. Devolve o que o servidor respondeu ou { error }.
async function usrServidor(funcao, corpo) {
  const { data: { session } } = await db.auth.getSession()
  if (!session?.access_token) return { error: { message: 'sua sessão expirou. Entre de novo.' } }
  const r = await fetch(`${SUPABASE_URL}/functions/v1/${funcao}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  return r.ok ? j : { error: { message: j.error || 'o servidor recusou.' } }
}
function usrNovo() {
  cadAbrir({ titulo: 'Novo usuário', campos: USR_CAMPOS, pref: 'us', certo: 'Conta criada. A pessoa troca a senha na primeira entrada.', fim: usrCarregar,
    gravar: async d => { const r = await usrServidor('admin-criar-usuario', d); return r.error ? r : { id: r.id, aviso: r.aviso } } })
}
async function usrAcao(acao, u) {
  const T = USR.tela
  if (acao === 'editar') {
    cadAbrir({ T, titulo: 'Editar usuário', campos: USR_CAMPOS, d: u, pref: 'us', certo: 'Usuário atualizado.', fim: usrCarregar,
      gravar: async ({ email, ...resto }) => {
        if (email) { const r = await usrServidor('admin-editar-email-usuario', { usuario_id: u.id, novo_email: email }); if (r.error) return r }
        return Object.keys(resto).length ? cadTabela('usuarios', u, resto) : { id: u.id }
      } })
  } else if (acao === 'senha') {
    cadAbrir({ T, titulo: 'Redefinir senha', dentro: true, pref: 'us', rotulo: 'Redefinir senha', certo: 'Senha redefinida. A pessoa troca na próxima entrada.', fim: () => usrCarregar(u.id),
      antes: `<p>A senha de ${esc(u.nome_completo)} passa a ser esta. Entregue só a ela.</p>`,
      campos: [
        { k: 'nova', r: 'Nova senha', t: 'senha', obr: true, dica: 'Pelo menos 8 letras ou números.', confere: v => v.length < 8 ? 'A senha precisa de pelo menos 8 letras ou números.' : '' },
        { k: 'outra', r: 'Repita a nova senha', t: 'senha', obr: true, confere: (v, d) => v !== d.nova ? 'As duas senhas estão diferentes.' : '' },
      ],
      gravar: ({ nova }) => usrServidor('admin-reset-senha', { usuario_id: u.id, nova_senha: nova }) })
  } else {
    const sai = acao === 'desativar'
    if (sai && !(await sigucConfirmar({ titulo: 'Desativar a conta', texto: `${u.nome_completo} perde o acesso à plataforma até ser reativado. Nada do que a pessoa registrou é apagado.`, ok: 'Desativar', perigo: true }))) return
    const { error } = await cadTabela('usuarios', u, { ativo: !sai })
    if (error) { toast('Não foi salvo: ' + error.message, 'error'); return }
    toast(sai ? 'Conta desativada.' : 'Conta reativada.', 'success')
    usrCarregar(u.id)
  }
}

