// Primeiros cadastros (pages/primeiros-cadastros.html): uma pergunta por vez. Prefixo rot. Textos e ordem em js/roteiro.js; o que falta vem do banco.
// Nenhum formulário é daqui: os campos e a gravação são os das telas de cada módulo (js/frota-contratos.js, js/estrutura-organizacional.js…),
// baixados quando o passo abre. Mudou lá, mudou aqui.
//
// ROT_FAZER[passo]: { arq: arquivos, carregar() → x, e um destes jeitos:
//   campos(x) + gravar(dados, x)            um cadastro; curtos = os que aparecem, o resto fica em "Mais campos"; outro: "Salvar e cadastrar outro"
//   linhas(x) → [{ id, nome, meta, d, g }] + campos(linha, x) + pronta(el) + gravar(linha, dados, x)   várias linhas de uma vez; salva só as preenchidas
//     parte: rótulo da lista que separa as linhas por l.g (uma brigada por vez); todos(linha): campos que preenchem todas; nada: aviso se nenhuma foi preenchida
//   corpo(x) + link (ou link(x))            o cadastro é na tela dele; aqui fica o que falta e o caminho (botao + fazer(): a janela é aberta aqui mesmo) }
// gravar devolve { error, aviso, cred }.

const ROT = { d: null, sel: '', x: null, sujo: false, outro: '', ult: '', vez: 0, parte: '', rever: '' }
const rotDe = k => ROT.d.passos.find(p => p.passo === k)
const rotDia = d => formatData(String(d).slice(0, 10))
async function rotRpc(nome, args) {
  const { data, error } = await db.rpc(nome, args)
  return { data, error: error && { message: String(error.message).replace(/^(roteiro|patrimonio|chamado|tarefa|pesquisa|contratos|projetos):\s*/, '') } }
}
// Leitura que falhou interrompe o passo e é dita na tela: lista curta não pode parecer "não há".
const rotLer = async (...q) => (await Promise.all(q)).map(r => { if (r.error) throw r.error; return r.data })

const _rotBaixados = {}
const rotArquivo = nome => _rotBaixados[nome] || (_rotBaixados[nome] = new Promise((ok, erro) => {
  const s = Object.assign(document.createElement('script'), { src: `../js/${nome}.js`, onload: ok, onerror: () => { delete _rotBaixados[nome]; s.remove(); erro(new Error('a página não carregou inteira. Confira a internet.')) } })
  document.head.appendChild(s)
}))

// ── O que cada passo usa ────────────────────────────────────────────
const _rotPessoaOp = () => EST.pessoas.map(p => [p.id, p.nome_completo + (p.perfil === 'visualizador' ? ' (a conta só consulta)' : '')])
const _rotCampo = (lista, k, mais) => ({ ...lista.find(c => c.k === k), ...mais })
// Quem vai cuidar dos contratos: a mesma lista do botão Quem cuida (js/contratos-tela.js), sem a própria pessoa. Conta que só consulta também serve
const _rotCuidaOp = () => EST.pessoas.filter(p => p.id !== EST.eu.id).map(p => [p.id, p.nome_completo])
async function rotPessoas() {
  const [us, un] = await rotLer(imtTudo(() => db.from('usuarios').select('id,nome_completo,email,perfil,cargo').eq('ativo', true).order('nome_completo').order('id')),
    db.from('unidades_organizacionais').select('id,sigla,nome,tipo,ativo').eq('ativo', true).order('sigla'))
  Object.assign(EST, { eu: appState.usuario, setores: un, pessoas: us.filter(p => !['brigadista', 'pesquisador_externo'].includes(p.perfil)) })
}
const _rotVale = (l, dia) => !l.data_fim || l.data_fim >= dia
// Setor dono do módulo e o cargo de chefia dele, se está livre
async function rotCargo(chave) {
  const [donos, cargos, ocup] = await rotLer(db.from('vw_modulo_unidades').select('unidade_org_id,unidade_sigla,unidade_nome').eq('modulo_chave', chave), db.from('cargos').select('id,unidade_org_id,denominacao').eq('ativo', true), db.from('cargo_ocupacoes').select('cargo_id,data_fim'), rotPessoas().then(() => ({ data: 1 })))
  const livre = cargos.find(c => donos.some(d => d.unidade_org_id === c.unidade_org_id) && !ocup.some(o => o.cargo_id === c.id && _rotVale(o, imtDia())))
  return { cargo: livre, setor: livre && donos.find(d => d.unidade_org_id === livre.unidade_org_id) }
}
const _rotChefia = chave => ({
  arq: ['estrutura-organizacional', 'usuarios'], conta: true, carregar: () => rotCargo(chave),
  antes: x => x.setor ? `<p class="imt-nota imt-nota-1">Setor: <b>${esc(x.setor.unidade_nome)} (${esc(x.setor.unidade_sigla)})</b></p>` : '',
  impede: x => x.cargo ? '' : 'O setor dono deste módulo não tem cargo de chefia livre. Veja em <a class="imt-link" href="estrutura-organizacional.html?roteiro=1">Estrutura Organizacional</a>.',
  campos: () => [_rotCampo(EST_CAMPOS_CHEFIA, 'usuario_id', { ops: _rotPessoaOp, dica: 'Só aparece quem tem conta ativa.' }), _rotCampo(EST_CAMPOS_CHEFIA, 'data_inicio')],
  gravar: (v, x) => estChefiarGravar(x.cargo.id, v),
})
async function rotFrota() {
  const [mo, se, ve] = await rotLer(db.from('frota_motoristas').select('id,nome,usuario_id,ativo,status').order('nome'), db.from('unidades_organizacionais').select('id,sigla,nome,ativo').order('sigla'), db.from('frota_veiculos').select('id,placa,marca,modelo,ativo,status').order('placa'))
  Object.assign(FVE, { motoristas: mo, setores: se, veiculos: ve })
}
const ROT_FROTA = ['frota-mesa', 'patrimonio-modulo', 'frota-veiculos', 'frota-motoristas-mesa']
const rotPat = async () => (await rotLer(rotRpc('pat_dados')))[0]

const ROT_FAZER = {
  setor: {
    arq: ['estrutura-organizacional'],
    carregar: async () => {
      const [lo, oc] = await rotLer(imtTudo(() => db.from('usuario_lotacoes').select('id,usuario_id,data_fim').order('id')), db.from('cargo_ocupacoes').select('usuario_id,data_fim'), rotPessoas().then(() => ({ data: 1 })))
      const com = new Set([...lo, ...oc].filter(l => _rotVale(l, imtDia())).map(l => l.usuario_id))
      return EST.pessoas.filter(p => !com.has(p.id))
    },
    linhas: x => x.map(p => ({ id: p.id, nome: p.nome_completo, meta: p.cargo || p.email })), uma: true,
    campos: l => [_rotCampo(EST_CAMPOS_LOTACAO, 'unidade_org_id', { r: `Setor de ${l.nome}`, vazio: 'Escolha o setor…' })], pronta: el => !!el.querySelector('select').value,
    gravar: (l, v) => estLotarGravar(l.id, { ...v, principal: true, data_inicio: imtDia() }),
  },
  'chefia-transporte': _rotChefia('frota'),
  'chefia-ti': _rotChefia('chamados'),
  'gestor-patrimonio': {
    arq: ['estrutura-organizacional', 'usuarios'], conta: true,
    carregar: async () => { const [m] = await rotLer(db.from('modulos').select('id').eq('chave', 'patrimonio').single(), rotPessoas().then(() => ({ data: 1 }))); return m },
    campos: () => [_rotCampo(EST_CAMPOS_CRED, 'usuario_id', { ops: _rotPessoaOp, dica: 'Dá para indicar uma segunda pessoa depois, em Estrutura Organizacional.' }), _rotCampo(EST_CAMPOS_CRED, 'prazo', { novo: '180' }),
      _rotCampo(EST_CAMPOS_CRED, 'justificativa', { linhas: 2, novo: 'Cuida do patrimônio da Secretaria: cadastra, entrega e recebe os bens.' }), EST_PORTARIA],
    gravar: (v, x) => estCredGravar({ ...v, modulo_id: x.id, nivel: 'editar' }),
  },
  'cuida-contratos': {
    arq: ['estrutura-organizacional', 'usuarios'], conta: true, pessoas: _rotCuidaOp, carregar: rotPessoas,
    campos: () => [_rotCampo(EST_CAMPOS_CHEFIA, 'usuario_id', { r: 'Quem vai cuidar', ops: _rotCuidaOp, dica: 'Dá para indicar mais uma pessoa depois, em Contratos, no botão Quem cuida.' })],
    gravar: v => rotRpc('ct_cuidador', { p_usuario: v.usuario_id, p_cuida: true }),
  },
  chefias: { link: ['estrutura-organizacional.html?roteiro=1', 'Abrir os setores sem chefia'], corpo: () => '<p>Registre as que você já sabe e volte quando quiser. O passo termina quando não houver cargo vago. Se algum vai ficar sem ninguém, use <b>Não se aplica</b>.</p>' },
  servidores: { link: ['quadro-pessoal.html?roteiro=1', 'Abrir o Quadro de pessoal'], corpo: () => '<p>Lá dá para cadastrar um por um ou enviar uma planilha com nome, setor e vínculo. Há um modelo para baixar. A dos terceirizados traz os contratos e as pessoas de uma vez.</p>' },
  'responsavel-projeto': {
    uma: true, nada: 'Escolha a pessoa em pelo menos um projeto.', antes: () => '<p>Algum já acabou? Encerre em <a class="imt-link" href="projetos.html?roteiro=1">Todos os projetos</a>, e ele sai daqui.</p>',
    carregar: async () => { const [d, c] = await rotLer(rotRpc('prj_dados'), rotRpc('prj_contas')); return { l: d.projetos.filter(p => p.medida !== 'tela' && p.situacao !== 'encerrado' && !p.responsavel), ops: c.map(u => [u.id, u.setor ? `${u.nome}, ${u.setor}` : u.nome]) } },
    linhas: x => x.l.map(p => ({ id: p.id, nome: p.nome, meta: p.financiador || '' })), campos: (l, x) => [{ k: 'responsavel_id', r: `Quem responde por ${l.nome}`, t: 'escolha', vazio: 'Ainda não sei', ops: x.ops }],
    pronta: el => !!el.querySelector('select').value, gravar: (l, v) => rotRpc('prj_salvar', { p_codigo: l.id, p: v }),
  },
  'contratos-vigentes': {
    // x = quantos contratos valendo o portal nacional tem e ainda não estão aqui (ct_dados, migration 488). Zero, leitura que falhou ou banco sem a 488: ficam a planilha e o cadastro à mão.
    carregar: async () => { const { data } = await rotRpc('ct_dados'); return (data && data.portal) || 0 },
    link: x => x ? ['contratos.html?roteiro=1&portal=1', 'Abrir a lista do portal'] : ['contratos.html?roteiro=1', 'Abrir Contratos'],
    corpo: x => x ? `<div class="rot-texto"><p>O Sigabio achou <b>${rotQtd(x, 'contrato', 'contratos')}</b> da Secretaria valendo no portal nacional de contratações. Confira o nome ${x === 1 ? 'dele' : 'de cada um'} e traga com um clique: o passo termina aí.</p>
      <p>Contrato prorrogado aparece lá como vencido: marque e diga até quando vai. O que não estiver na lista entra por <b>Trazer planilha</b> ou <b>Novo contrato</b>.</p>
      <p>O fiscal e quem paga, a ficha pergunta depois. Se algum for de combustível da frota, marque isso nela. Trazer só os de terceirização não termina este passo.</p></div>`
      : '<p>Use <b>Trazer planilha</b> para trazer todos de uma vez, ou <b>Novo contrato</b> para cadastrar um por um. Com o primeiro, o passo termina, e você continua os outros lá. O de combustível da frota e os de terceirização também aparecem nessa lista, mas não terminam este passo.</p>',
  },
  fonte: {
    arq: ['frota-mesa', 'frota-contratos'], outro: true, carregar: async () => { [FCO.fontes] = await rotLer(db.from('frota_fontes_recurso').select('*').order('codigo')) },
    campos: () => FCO_CAMPOS_FONTE, gravar: v => cadTabela('frota_fontes_recurso', null, v),
  },
  contrato: {
    arq: ['frota-mesa', 'frota-contratos'], carregar: async () => { [FCO.fontes] = await rotLer(db.from('frota_fontes_recurso').select('*').order('codigo')) },
    campos: () => FCO_CAMPOS, curtos: ['numero', 'fornecedor', 'fonte_recurso_id', 'vigencia_inicio', 'vigencia_fim', 'valor_global', 'usado_antes'], gravar: v => fcoGravar(null, v),
  },
  veiculo: {
    arq: ROT_FROTA, outro: true, carregar: rotFrota, curtos: ['placa', 'tipo', 'marca', 'modelo', 'capacidade_passageiros', 'medidor', 'hodometro_km', 'horimetro_horas'],
    campos: () => FVE_CAMPOS.map(({ sec, ...c }) => c), ligar: el => fveLigarTipo(el, 'ro'), gravar: v => fveGravar(null, v),
  },
  motorista: {
    arq: ROT_FROTA, outro: true, curtos: ['nome', 'cpf', 'telefone', 'vinculo', 'cnh_categoria', 'cnh_validade', 'usuario_id', 'acesso'],
    carregar: async () => { [FVE.contas] = await rotLer(imtTudo(() => db.from('usuarios').select('id,nome_completo,email').eq('ativo', true).neq('perfil', 'brigadista').order('nome_completo').order('id')), rotFrota().then(() => ({ data: 1 }))) },
    campos: () => FMO_CAMPOS.map(({ sec, ...c }) => c), gravar: v => fmoCriar(v),
  },
  licenciamento: {
    arq: ROT_FROTA, uma: true,
    carregar: async () => { [FVE.docs] = await rotLer(imtTudo(() => db.from('frota_veiculo_documentos').select('id,veiculo_id,tipo,data_vencimento').order('id')), rotFrota().then(() => ({ data: 1 }))) },
    linhas: () => FVE.veiculos.filter(v => v.ativo && v.status !== 'baixado' && fveSemLicenca(v)).map(v => ({ id: v.id, nome: fveNome(v), meta: v.placa })),
    campos: l => [_rotCampo(FVE_CAMPOS_DOC, 'data_vencimento', { r: `Vencimento do licenciamento, ${l.meta}`, dica: '', obr: true })], pronta: el => !!el.querySelector('input').value,
    gravar: (l, v) => cadTabela('frota_veiculo_documentos', null, { ...v, veiculo_id: l.id, tipo: 'crlv' }),
  },
  revisao: { link: ['frota-administrar.html?roteiro=1#manutencao', 'Abrir Manutenção'], corpo: () => '' },
  compras: {
    arq: ['patrimonio'], carregar: rotPat, link: ['patrimonio.html?roteiro=1', 'Abrir Controle de bens'],
    corpo: x => cadLinhas(x.plano.filter(p => patFalta(p) > 0).map(p => [esc(p.nome), esc([p.projeto_nome, `item ${p.item}`, p.quantidade == null ? '' : rotQtd(patFalta(p), 'unidade', 'unidades')].filter(Boolean).join(' · ')),
      `<a class="btn btn-sm btn-secondary" href="patrimonio.html?roteiro=1&cadastrar=${encodeURIComponent(`${p.projeto}:${p.item}`)}" aria-label="Cadastrar: ${esc(p.nome)}">Cadastrar</a>`]), '') + '<p class="imt-nota">Se uma compra não virou bem, abra Controle de bens e diga lá que não há mais nada a cadastrar.</p>',
  },
  donos: {
    arq: ['patrimonio'], carregar: rotPat, linhas: x => x.projetos.filter(p => p.ativo && p.titularidade === 'a_confirmar' && (x.plano.some(c => c.comprado && c.projeto === p.codigo) || x.bens.some(b => b.compra && b.compra.projeto === p.codigo))).map(p => ({ id: p.codigo, nome: p.nome, meta: p.financiador || '', d: p })),
    campos: () => [{ k: 'titularidade', r: 'De quem são', t: 'escolha', vazio: 'Ainda não sei', valor: () => '', ops: Object.entries(PAT_DONO).filter(([k]) => k !== 'a_confirmar') }, { k: 'contrato', r: 'Número do contrato' }],
    pronta: el => !!el.querySelector('select').value, gravar: (l, v) => rotRpc('pat_projeto_salvar', { p_codigo: l.id, p: { ...l.d, ...v } }),
  },
  'vida-util': {
    arq: ['patrimonio'], carregar: rotPat, marcar: 'A contabilidade confirmou todas', linhas: x => x.categorias.filter(c => c.ativo && !c.conferida).map(c => ({ id: c.codigo, nome: c.nome, d: c })),
    campos: () => [{ k: 'vida_util_meses', r: 'Vida útil (meses)', t: 'numero', passo: 1, min: 1, obr: true }, { k: 'residual_pct', r: 'Residual (%)', t: 'numero', passo: '0.01', min: 0, obr: true }, { k: 'conferida', r: 'A contabilidade confirmou', t: 'sim' }],
    pronta: el => el.querySelector('[type="checkbox"]').checked, gravar: (l, v) => rotRpc('pat_categoria_salvar', { p_codigo: l.id, p_vida: v.vida_util_meses, p_residual: v.residual_pct, p_conferida: true }),
  },
  expediente: {
    arq: ['chamados'], carregar: async () => (await rotLer(rotRpc('chamados_lista')))[0].expediente, salvar: 'Está certo', confere: true,
    antes: x => { const f = chmExpediente(x); return `<p class="rot-valor" id="rot-valor">${esc(f[0].toUpperCase() + f.slice(1))}</p>` },
    proprio: x => `<div class="cad-grade" id="rot-horas" hidden>${[['manha_ini', 'Começa'], ['manha_fim', 'Termina'], ['tarde_ini', 'Volta à tarde'], ['tarde_fim', 'Termina à tarde']].map(([k, r]) => `<div>${imtRot('ro-' + k, r)}<input id="ro-${k}" data-hora="${k}" class="form-control" type="time" value="${esc(x[k] || '')}"></div>`).join('')}<p class="imt-nota cad-largo">Expediente corrido: deixe a tarde em branco.</p></div>`,
    ler: el => Object.fromEntries([...el.querySelectorAll('[data-hora]')].map(i => [i.dataset.hora, i.value])), gravar: v => rotRpc('chamado_expediente_salvar', { p: v }),
  },
  computadores: { link: ['chamados.html?ver=equipamentos&roteiro=1', 'Abrir Equipamentos'], corpo: () => '<p>O que já tem ficha no Patrimônio entra sozinho. Do resto, dá para cadastrar um por um ou enviar uma planilha: a tela mostra o que vai entrar antes de gravar.</p>' },
}

// ── Página ──────────────────────────────────────────────────────────
async function rotIniciar() {
  const u = await cadEntrar()
  if (!u) return
  cadMontar(gerarLayout('Primeiros cadastros', 'primeiros-cadastros'), `<div class="rot" id="rot">${skeletonBlocoHTML(8)}</div>`)
  const el = document.getElementById('rot')
  el.addEventListener('click', rotClique)
  el.addEventListener('input', ev => { if (!ev.target.matches('[data-rot-parte]')) ROT.sujo = true })
  // voltou pelo botão do navegador depois de cadastrar em outra tela: confere de novo
  addEventListener('pageshow', ev => { if (ev.persisted) rotReler(ROT.sel) })
  const e = imtLerEndereco()
  if (Object.hasOwn(ROT_REVER, e.rever || '')) ROT.rever = e.rever
  document.addEventListener('perfil-fechou', () => { if (ROT.sel === 'perfil') rotReler('perfil', true) })
  await rotReler(e.passo)
}
// Lê o que falta e desenha. `quero`: passo a abrir; sem ele, ou se já está feito, o próximo.
async function rotReler(quero, foco, lido) {
  const { data, error } = lido || await rotRpc('roteiro_passos'), el = document.getElementById('rot')
  if (error || !data || !data.passos) { el.innerHTML = `<p class="alert alert-danger">Não foi possível ver o que falta. Atualize a página. ${esc(error ? error.message : '')}</p>`; return }
  data.passos = data.passos.filter(p => !p.oculto || p.passo === ROT.rever)
  ROT.d = data
  if (window.SigucRoteiro) SigucRoteiro.guardar(data); else window._SIGUC_ROTEIRO_DADOS = data   // js/roteiro-aviso.js ainda está chegando: ele lê daqui
  if (ROT.rever) { await rotRever(); return }
  const q = quero && rotDe(quero), prox = rotProximo(data.passos)
  ROT.outro = q && q.feito && ROT.outro === quero ? quero : ''
  ROT.sel = q && (!q.feito || ROT.outro) ? quero : prox ? prox.passo : ''
  rotDesenhar()
  if (ROT.sel) await rotAbrir(ROT.sel, foco)
  else if (foco) (el.querySelector('#rot-tit') || el).focus({ preventScroll: true })
}
// Uma pergunta só, sem a lista: o que vence todo ano, ou o que se corrige depois de feito
async function rotRever() {
  const p = rotDe(ROT.rever), el = document.getElementById('rot')
  if (!p || p.pode === false) { el.innerHTML = '<section class="card rot-fim"><h3 id="rot-tit" tabindex="-1">Este cadastro é de outra pessoa</h3><p>Quem cuida do assunto recebe o aviso no sino.</p><a class="btn btn-primary" href="dashboard.html">Ir para a Visão Geral</a></section>'; return }
  Object.assign(p, { adiado: null, aviso: null, meu: true })
  el.innerHTML = '<section class="card rot-passo rot-so" id="rot-passo" aria-labelledby="rot-tit"></section>'
  await rotAbrir(ROT.rever)
}
const rotDeNovo = p => `<button type="button" class="btn btn-sm btn-secondary" data-rot="reabrir" data-p="${p.passo}" aria-label="Perguntar de novo: ${esc(rotNome(p))}">Perguntar de novo</button>`
function rotDesenhar() {
  const pausa = ROT.d.passos.filter(p => p.como === 'pausado'), l = ROT.d.passos.filter(p => p.como !== 'pausado'), feitos = l.filter(p => p.feito), pc = l.length ? feitos.length / l.length * 100 : 0
  document.getElementById('rot').innerHTML = `<div class="rot-topo"><p class="rot-frase"><b>${feitos.length} de ${l.length}</b> feitos${ROT.d.super ? ', contando os de todos os setores' : ''}</p><div class="rot-barra" role="img" aria-label="${feitos.length} de ${l.length} feitos"><span style="width:${pc.toFixed(1)}%"></span></div><p class="rot-ult" role="status">${esc(ROT.ult)}</p></div>
      ${feitos.length === l.length && !ROT.outro ? `<section class="card rot-fim"><h3 id="rot-tit" tabindex="-1">Tudo pronto</h3><p>Não há mais nada a perguntar${ROT.d.super ? '' : ' a você'}. Este item sai do menu, e o aviso sai da Visão Geral.</p><a class="btn btn-primary" href="dashboard.html">Ir para a Visão Geral</a></section>`
      : `<div class="rot-cols"><nav class="card rot-lista" aria-label="O que falta">${rotGrupos(l).map(([t, ps]) => `<h3>${t}</h3><ul>${ps.map(rotLinha).join('')}</ul>`).join('')}</nav>
        <section class="card rot-passo" id="rot-passo" aria-labelledby="rot-tit">${ROT.sel ? '' : '<h3 id="rot-tit" tabindex="-1">Por agora é só</h3><p>O que resta está com outras pessoas ou espera outro passo.</p>'}</section></div>`}
      ${feitos.length ? `<details class="card rot-feitos"><summary>Feitos (${feitos.length})</summary>${cadLinhas(feitos.map(p => [esc(rotNome(p)), p.como === 'dado' ? `Cadastrado. Conferido em ${esc(rotDia(p.em))}` : `Não se aplica: ${esc(p.motivo)}${p.por ? ` (${esc(p.por)}, ${esc(rotDia(p.em))})` : ''}`, (ROT.d.super || p.quem === 'todos') && p.como !== 'dado' ? rotDeNovo(p) : '']), '')}</details>` : ''}
      ${pausa.length ? `<details class="card rot-feitos rot-pausados"><summary>Pausados (${pausa.length})</summary>${cadLinhas(pausa.map(p => [esc(rotNome(p)), `${esc(p.motivo)} Pausado em ${esc(rotDia(p.em))}.`, ROT.d.super ? rotDeNovo(p) : '']), '')}</details>` : ''}`
}
function rotLinha(p) {
  const nota = rotNota(p, rotDia)
  return `<li><button type="button" class="rot-item" data-rot="abrir" data-p="${p.passo}" aria-current="${p.passo === ROT.sel}"${p.espera ? ' disabled' : ''}><span>${esc(rotNome(p))}</span><small>${esc([ROT_GRUPO[p.quem], nota].filter(Boolean).join(' · '))}</small></button></li>`
}

// ── O passo aberto ──────────────────────────────────────────────────
async function rotAbrir(k, foco) {
  const p = rotDe(k), f = ROT_FAZER[k], t = ROT_PASSOS[k], el = document.getElementById('rot-passo'), vez = ++ROT.vez
  ROT.sel = k; ROT.sujo = false; ROT.x = null
  if (ROT.parteDe !== k) { ROT.parteDe = k; ROT.parte = '' }
  if (!ROT.rever) imtEndereco({ passo: k })
  for (const b of document.querySelectorAll('.rot-item')) b.setAttribute('aria-current', String(b.dataset.p === k))
  const topo = `<p class="rot-de">${esc(ROT_GRUPO[p.quem])}</p><h3 id="rot-tit" tabindex="-1">${esc(ROT.outro ? 'Quer cadastrar outro?' : t.pergunta)}</h3><p class="rot-porque">${esc(ROT.rever ? ROT_REVER[k] : ROT.outro ? 'O passo já está feito. Pode seguir quando quiser.' : t.porque)}</p>`
  el.innerHTML = topo + skeletonBlocoHTML(4)
  if (foco) { el.querySelector('#rot-tit').focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  let corpo
  try {
    for (const a of p.pode === false ? [] : f.arq || []) await rotArquivo(a)
    const x = f.carregar && p.pode !== false ? await f.carregar() : null
    if (vez !== ROT.vez) return   // a pessoa já abriu outro
    ROT.x = x
    corpo = rotCorpo(p, f, x)
  } catch (e) {
    if (vez !== ROT.vez) return
    corpo = `<p class="alert alert-danger">Este passo não carregou: ${esc(e.message || e)}</p><div class="rot-acoes"><button type="button" class="btn btn-primary" data-rot="abrir" data-p="${k}">Tentar de novo</button></div>`
  }
  const tit = document.activeElement && document.activeElement.id === 'rot-tit'
  el.innerHTML = topo + corpo
  if (tit) el.querySelector('#rot-tit').focus({ preventScroll: true })
  const g = el.querySelector('.cad-grade')
  if (f.linhas) rotLigarLinhas()
  if (f.campos && !f.linhas && g) { cadLigarSe(el, f.campos(ROT.x).filter(c => !f.curtos || f.curtos.includes(c.k))); if (f.ligar) f.ligar(el) }
}
function rotCorpo(p, f, x) {
  const b = (acao, rotulo, classe = 'btn-secondary') => `<button type="button" class="btn ${classe}" data-rot="${acao}">${rotulo}</button>`
  const resto = ROT.rever ? '' : ROT.outro ? b('seguir', 'Seguir para o próximo') : (p.adiado ? '' : b('adiar', 'Deixar para depois')) + b('nao', f.nao || 'Não se aplica') + (p.gente.length && (appState.permissoes || {}).tarefas !== 'sem_acesso' ? b('passar', p.meu ? 'Passar para outra pessoa' : 'Lembrar quem cuida') : '')
  const pe = principal => `<div class="rot-acoes">${principal}${resto}</div>`
  const avisos = (p.adiado ? `<p class="imt-nota imt-nota-1">Você deixou para depois. Volta a ser lembrado em ${esc(rotDia(p.adiado))}.</p>` : '') + (p.meu ? '' : `<p class="imt-nota imt-nota-1">Está com ${esc(p.gente.map(g => g.nome).join(', '))}. ${p.pode === false ? 'Só quem cuida do questionário pode fazer.' : 'Você também pode fazer.'}</p>`)
  if (p.pode === false) return `${avisos}${p.gente.length ? '' : '<p>Ninguém cuida deste levantamento ainda. Em Questionários, diga quem é o gestor: a partir daí o passo é dessa pessoa.</p>'}${pe(p.gente.length ? '' : '<a class="btn btn-primary" href="socio-questionarios.html?roteiro=1">Abrir Questionários</a>')}`
  if (p.aviso) return `${avisos}<p class="alert alert-warning">${esc(p.aviso.nome)} já está na chefia, mas a conta só consulta. Mude o perfil para Gestor ou Técnico, e a pessoa passa a poder cadastrar.</p>${pe(`<a class="btn btn-primary" href="usuarios.html?item=${encodeURIComponent(p.aviso.id)}&roteiro=1">Abrir a conta de ${esc(p.aviso.nome)}</a>`)}`
  if (f.impede && f.impede(x)) return `${avisos}<p class="alert alert-warning">${f.impede(x)}</p>${pe('')}`
  const antes = avisos + (f.antes ? f.antes(x) : ''), salvar = b('salvar', ROT.rever ? 'Salvar' : f.salvar || 'Salvar e seguir', 'btn-primary')
  if (f.botao) return `${antes}${f.corpo(x)}${pe(b('fazer', f.botao, 'btn-primary'))}`
  const link = typeof f.link === 'function' ? f.link(x) : f.link
  if (link) return `${antes}${f.corpo(x)}${pe(`<a class="btn btn-primary" href="${link[0]}">${esc(link[1])}</a>`)}`
  if (f.linhas && ROT.rever && !f.linhas(x).length) return `${antes}<p>Nada para renovar agora.</p>`
  if (f.linhas) return `${antes}${f.marcar ? `<label class="imt-check rot-todas"><input type="checkbox" data-rot-todas> <span>${esc(f.marcar)}</span></label>` : ''}
    <div id="rot-linhas">${rotLinhasHTML(f, x)}</div>${pe(salvar)}`
  if (f.proprio) return `${antes}${f.proprio(x)}${pe(salvar + (f.confere ? b('corrigir', 'Corrigir') : ''))}`
  const campos = f.campos(x), dentro = f.curtos ? campos.filter(c => f.curtos.includes(c.k)) : campos, mais = campos.filter(c => !dentro.includes(c))
  return `${antes}${cadForm(dentro, null, 'ro')}${mais.length ? `<details class="rot-mais"><summary>Mais campos (opcional)</summary>${cadForm(mais, null, 'ro')}</details>` : ''}
    ${f.conta ? `<p class="imt-nota">A pessoa não tem conta? <button type="button" class="imt-link rot-lk" data-rot="conta">Criar a conta agora</button></p>` : ''}${pe(salvar + (f.outro ? b('salvar-outro', 'Salvar e cadastrar outro') : ''))}`
}

// Muitas linhas com `parte`: uma brigada por vez. A primeira linha, "Preencher todos", só copia para as outras o que a pessoa escolher.
function rotLinhasHTML(f, x) {
  const l = f.linhas(x), partes = f.parte ? [...new Set(l.map(i => i.g))] : [], n = g => l.filter(i => i.g === g).length
  if (!l.length) return '<p>Não há mais nada para preencher aqui. Atualize a página.</p>'
  if (partes.length && !partes.includes(ROT.parte)) ROT.parte = partes[0]
  const vis = l.map((i, k) => [i, k]).filter(([i]) => !partes.length || i.g === ROT.parte), todos = f.todos && vis.length > 1 ? f.todos(vis[0][0], x) : []
  const linha = (l2, at, classe, campos, d, pref) => `<div class="rot-l${classe}" role="group" aria-label="${esc(l2.nome)}"${at}><p><b>${esc(l2.nome)}</b>${l2.meta ? `<small>${esc(l2.meta)}</small>` : ''}</p><div class="rot-l-c">${campos.map(c => cadCampo(c, d, pref)).join('')}</div><p class="imt-erro rot-l-erro" role="alert" hidden></p></div>`
  return `${partes.length > 1 ? `<div class="rot-parte">${imtRot('ro-parte', f.parte)}<select class="form-control" id="ro-parte" data-rot-parte>${partes.map(g => `<option value="${esc(g)}"${g === ROT.parte ? ' selected' : ''}>${esc(g)} (${n(g)})</option>`).join('')}</select></div>` : ''}
    <div class="rot-linhas${f.uma ? ' uma' : ''}">${todos.length ? linha({ nome: 'Preencher todos', meta: 'Depois mude só quem for diferente.' }, '', ' rot-todos', todos, null, 'ro-t') : ''}${vis.map(([i, k]) => linha(i, ` data-i="${k}"`, '', f.campos(i, x), i.d, 'ro-' + k)).join('')}</div>`
}
function rotLigarLinhas() {
  const f = ROT_FAZER[ROT.sel], l = f.linhas(ROT.x)
  for (const e of document.querySelectorAll('#rot-linhas .rot-l')) { const i = l[+(e.dataset.i || 0)], c = e.dataset.i ? f.campos(i, ROT.x) : f.todos(i, ROT.x); if (c.some(z => z.se)) cadLigarSe(e, c) }
}

// ── Ações ───────────────────────────────────────────────────────────
document.addEventListener('change', async ev => {
  const a = ev.target
  if (a.matches('[data-rot-todas]')) for (const c of document.querySelectorAll('.rot-l [type="checkbox"]')) c.checked = a.checked
  else if (a.matches('.rot-todos [data-cad]')) for (const c of document.querySelectorAll(`.rot-l[data-i] [data-cad="${a.dataset.cad}"]`)) { c.value = a.value; c.dispatchEvent(new Event('change', { bubbles: true })) }
  else if (a.matches('[data-rot-parte]')) {
    const quer = a.value
    a.value = ROT.parte
    if (ROT.sujo && !(await sigucConfirmar(IMT_DESCARTAR))) return
    ROT.parte = quer; ROT.sujo = false
    document.getElementById('rot-linhas').innerHTML = rotLinhasHTML(ROT_FAZER[ROT.sel], ROT.x)
    rotLigarLinhas()
    document.getElementById('ro-parte').focus()
  }
})
async function rotClique(ev) {
  const b = ev.target.closest('[data-rot]')
  if (!b) return
  const a = b.dataset.rot, k = ROT.sel, p = k && rotDe(k)
  if (a === 'abrir' || a === 'seguir') {
    if (ROT.sujo && !(await sigucConfirmar(IMT_DESCARTAR))) return
    ROT.ult = ''; ROT.outro = ''
    if (a === 'seguir') { rotReler('', true); return }
    if (!document.getElementById('rot-passo')) return
    rotAbrir(b.dataset.p, true)
  } else if (a === 'salvar' || a === 'salvar-outro') rotSalvar(b, a === 'salvar-outro')
  else if (a === 'corrigir') { document.getElementById('rot-horas').hidden = false; document.getElementById('rot-valor').hidden = true; b.hidden = true; b.parentElement.querySelector('[data-rot="salvar"]').textContent = 'Salvar e seguir'; document.querySelector('#rot-horas input').focus() }
  else if (a === 'conta') rotConta()
  else if (a === 'fazer') ROT_FAZER[k].fazer()
  else if (a === 'nao' && k === 'perfil') { if (await imtGravar(b, () => rotRpc('roteiro_nao_se_aplica', { p_passo: k, p_motivo: null }), 'Certo. O Sigabio não pergunta mais.')) { ROT.ult = 'Quando quiser, foto e telefone ficam em Meu perfil, na sua foto no alto da tela.'; rotReler('', true) } }
  else if (a === 'adiar') {
    if (ROT.sujo && !(await sigucConfirmar(IMT_DESCARTAR))) return
    let ate
    if (await imtGravar(b, async () => { const r = await rotRpc('roteiro_adiar', { p_passo: k }); ate = r.data; return r }, 'Ficou para depois.')) { ROT.ult = `${rotNome(p)}: fica para depois. Volta a ser lembrado em ${rotDia(ate)}.`; rotReler('', true) }
  } else if (a === 'nao') cadAbrir({ titulo: 'Não se aplica', pref: 'rn', rotulo: 'Não perguntar mais', janela: 480, certo: 'Registrado.', antes: `<p>${esc(rotNome(p))}: o Sigabio deixa de perguntar, para todos. O motivo fica guardado com o seu nome.</p>`,
    campos: [{ k: 'motivo', r: 'Por quê', t: 'area', obr: true, largo: true, linhas: 2, confere: v => v.length < 5 || v.length > 300 ? 'O motivo vai de 5 a 300 letras.' : '' }],
    gravar: v => rotRpc('roteiro_nao_se_aplica', { p_passo: k, p_motivo: v.motivo }), fim: () => { ROT.ult = `${rotNome(p)}: não se aplica. O Sigabio não pergunta mais.`; rotReler('', true) } })
  else if (a === 'passar') rotPassar(p)
  else if (a === 'reabrir') { if (await imtGravar(b, () => rotRpc('roteiro_reabrir', { p_passo: b.dataset.p }), 'O passo voltou.')) { ROT.ult = ''; rotReler(b.dataset.p, true) } }
}
async function rotSalvar(b, outro) {
  const k = ROT.sel, f = ROT_FAZER[k], x = ROT.x, el = document.getElementById('rot-passo')
  if (f.linhas) { rotSalvarLinhas(b, k, f, x, el); return }
  const v = f.ler ? f.ler(el) : cadLer(el, f.campos(x), null)
  // o campo recusado pode estar em "Mais campos", fechado
  if (!v) { const m = el.querySelector('.rot-mais'); if (m && !el.querySelector('.cad-grade').contains(document.activeElement)) m.open = true; return }
  let r = {}
  if (!(await imtGravar(b, async () => { r = await f.gravar(v, x) || {}; return r }, f.confere ? 'Conferido.' : 'Salvo.'))) return
  if (r.aviso) toast(r.aviso, 'warning')
  if (r.cred) cadAcessos([r.cred])
  ROT.outro = outro ? k : ''
  await rotDepois(k, outro)
}
// Salva só as linhas preenchidas, uma a uma: o que o banco recusar fica na tela com o motivo.
async function rotSalvarLinhas(b, k, f, x, el) {
  const linhas = f.linhas(x), prontas = [...el.querySelectorAll('.rot-l[data-i]')].filter(f.pronta)
  if (!prontas.length) { toast(f.nada || (f.marcar ? 'Marque pelo menos uma linha.' : 'Preencha pelo menos uma linha.'), 'warning'); return }
  const dados = []
  for (const e of prontas) { const l = linhas[+e.dataset.i], v = cadLer(e, f.campos(l, x), null); if (!v) return; dados.push([e, l, v]) }
  const volta = btnEspera(b), acessos = []
  let certo = 0, erros = 0
  for (const [e, l, v] of dados) {
    let r
    try { r = await f.gravar(l, v, x) } catch (er) { r = { error: er } }
    if (r && r.cred) acessos.push(r.cred)   // senha provisória: aparece uma vez, mesmo se outra linha falhar
    const m = e.querySelector('.rot-l-erro')
    m.hidden = !(r && r.error); m.textContent = r && r.error ? 'Não foi salvo: ' + (r.error.message || r.error) : ''
    if (r && r.error) erros++; else { certo++; e.remove() }   // salva sai da tela: um segundo clique não grava de novo
  }
  volta()
  if (erros) toast(`${rotQtd(certo, 'linha salva', 'linhas salvas')} e ${rotQtd(erros, 'recusada', 'recusadas')}. Veja o motivo em cada uma.`, 'error')
  else { toast(certo === 1 ? '1 linha salva.' : `${certo} linhas salvas.`, 'success'); try { await rotDepois(k) } catch (e) { /* a senha abaixo não pode se perder */ } }
  if (acessos.length) cadAcessos(acessos)
}
// Gravou: o banco diz se o passo terminou. Terminou, abre o próximo; não terminou, continua nele com o que ainda falta.
async function rotDepois(k, outro) {
  if (ROT.rever) { await rotReler('', true); return }
  const lido = await rotRpc('roteiro_passos')
  const p = !lido.error && lido.data && lido.data.passos.find(z => z.passo === k), nome = p && rotNome(p)
  ROT.ult = !p ? '' : p.feito ? `${nome}: feito. O Sigabio não pergunta mais.` : p.aviso ? '' : ROT_FAZER[k].linhas ? `Salvo. Ainda falta: ${nome.replace(/^./, c => c.toLowerCase())}.` : 'Salvo, mas a conta escolhida ainda não pode cadastrar. Confira o perfil da pessoa em Usuários.'
  await rotReler(p && p.feito && !outro ? '' : k, true, lido)
}
function rotConta() {
  let novo = null
  const abrir = () => cadAbrir({ titulo: 'Novo usuário', campos: USR_CAMPOS, pref: 'us', certo: 'Conta criada. A pessoa troca a senha na primeira entrada.', gravar: async d => { const r = await usrCriar(d); novo = r.id; return r },
    fim: async () => { await rotPessoas(); const s = document.getElementById('ro-usuario_id'); if (s) { s.innerHTML = `<option value="">Escolha…</option>${(ROT_FAZER[ROT.sel].pessoas || _rotPessoaOp)().map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}`; s.value = novo || ''; s.focus() } } })
  Promise.all([db.from('unidades_conservacao').select('id,nome,codigo').eq('ativo', true).order('codigo')]).then(([uc]) => { USR.ucs = uc.data || []; USR.setores = EST.setores.filter(s => s.tipo !== 'colegiado'); abrir() })
}
// Uma tarefa no painel de sempre. Quem pode passar para outro setor é regra de lá: a recusa aparece com a frase do banco.
function rotPassar(p) {
  cadAbrir({ titulo: p.meu ? 'Passar para outra pessoa' : 'Lembrar quem cuida', pref: 'rp', rotulo: 'Criar a tarefa', janela: 520, certo: 'Tarefa criada. A pessoa recebeu o aviso.', antes: `<p>A pessoa recebe uma tarefa com este cadastro: <b>${esc(rotNome(p))}</b>. Só aparece quem já pode fazer.</p>`,
    campos: [{ k: 'pessoa', r: 'Quem', t: 'escolha', obr: true, largo: true, novo: p.gente.length === 1 ? p.gente[0].id : '', ops: p.gente.map(g => [g.id, g.nome]) }, { k: 'prazo', r: 'Até quando', t: 'data', confere: v => v && v < imtDia() ? 'O prazo já passou.' : '' }, { k: 'recado', r: 'Recado', t: 'area', linhas: 2 }],
    gravar: async v => {
      const r = await rotRpc('tarefa_criar', { p: { titulo: `Cadastro: ${rotNome(p)}`, descricao: `${v.recado ? v.recado + '\n\n' : ''}${ROT_PASSOS[p.passo].porque}\nAbra Principal, Primeiros cadastros.`, tipo: 'administrativa', prioridade: 'normal', prazo: v.prazo, responsaveis: [v.pessoa] } })
      return r.error || !p.meu ? r : rotRpc('roteiro_adiar', { p_passo: p.passo })
    },
    fim: () => { ROT.ult = `${rotNome(p)}: passado adiante.`; rotReler(p.meu ? '' : p.passo, true) } })
}
