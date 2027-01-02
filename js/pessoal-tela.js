// Quadro de pessoal (Administrativo): a lista de todos, a ficha e os formulários. Regras em js/pessoal.js, contratos em js/pessoal-contratos.js,
// planilha e fotos em js/pessoal-planilha.js. Prefixo pes. Tudo por função do banco (migration 481).

const PES = { q: null, contratos: [], T: {}, eu: null }
const pesSetor = id => PES.q.setores.find(s => s.id === id)
const pesNome = s => s ? `${s.sigla} · ${s.nome}` : '—'
const pesSiglas = p => (p.setores || []).map(id => (pesSetor(id) || {}).sigla).filter(Boolean).join(', ') || 'Sem setor'
const pesOpSetores = () => PES.q.setores.filter(s => s.ativo && s.tipo !== 'colegiado').map(s => [s.id, pesNome(s)])   // ninguém é lotado em colegiado
const pesTipo = k => PES.q.tipos.find(t => t.codigo === k)
const pesPessoa = id => PES.q.pessoas.find(p => p.id === id || p.usuario_id === id)

const PES_DEF = {
  campos: {
    situacao: { titulo: 'O que falta', valor: pesSit, opcoes: PES_SIT },
    vinculo: { titulo: 'Vínculo', valor: p => p.tipo || '', nome: p => (pesTipo(p.tipo) || {}).nome || p.tipo, sem: 'Sem vínculo informado', ordem: (a, b) => ((pesTipo(a) || {}).ordem || 0) - ((pesTipo(b) || {}).ordem || 0) },
    setor: { titulo: 'Setor', valor: p => p.setores, nome: (p, id) => (pesSetor(id) || {}).sigla || '—', todos: 'Todos' },
    lugar: { titulo: 'Setor', soAgrupar: true, valor: p => (p.setores || [])[0] || '', nome: p => pesNome(pesSetor(p.setores[0])), sem: 'Sem setor' },
  },
  marcas: { chefe: { rotulo: 'Só quem chefia', vale: p => p.chefias.length > 0 }, sem: { rotulo: 'Só quem não tem conta', vale: p => !p.conta_ativa } },
  antiga: p => pesSit(p) === 'saiu',
  texto: p => [p.nome, p.funcao, pesSiglas(p), ...(p.setores || []).map(id => (pesSetor(id) || {}).nome), (pesTipo(p.tipo) || {}).nome, p.texto].join(' '),
  ordenar: l => [...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
}

// ── Página ──────────────────────────────────────────────────────────
async function pesIniciar() {
  const eu = PES.eu = await cadEntrar()
  if (!eu) return
  const r = await pesRpc('pessoal_quadro')
  if (r.error && /não inclui/.test(r.error.message)) { cadMontar(gerarLayout('Quadro de pessoal', 'quadro-pessoal'), `<p class="alert alert-info">${esc(r.error.message)}</p>`); return }
  if (r.data) PES.q = r.data
  const q = PES.q || { cadastra: false, tudo: false, pessoas: [], setores: [], tipos: [] }
  PES.q = q
  cadMontar(gerarLayout('Quadro de pessoal', 'quadro-pessoal'), imtAbasHTML('pes', 'O que ver', [{ id: 'pessoas', rotulo: 'Pessoas', icone: 'users' }, ...(q.tudo ? [{ id: 'contratos', rotulo: 'Contratos', icone: 'file-text' }] : [])]))
  const comum = { acoes: document.getElementById('pes-acoes'), eu: eu.id }, T = PES.T
  const b = (e, acao, icone, rotulo) => e ? `<button type="button" class="imt-cab-b" data-srv="${acao}" aria-label="${rotulo}">${bico(icone)}</button>` : `<button type="button" class="btn btn-secondary" data-srv="${acao}">${bico(icone)} ${rotulo}</button>`
  T.pessoas = cadTela({ ...comum, id: 'pesl', el: document.getElementById('pes-pessoas'), chave: 'siguc_pessoal_tela', um: 'pessoa', varios: 'pessoas', fem: true, buscar: 'Buscar pessoa, função, setor ou empresa…', antigas: (n, on) => on ? 'Esconder quem saiu' : `Mostrar quem saiu (${n})`,
    vazia: 'Ninguém para mostrar.', def: PES_DEF, lista: () => PES.q.pessoas, agrupar: { situacao: 'O que falta', vinculo: 'Vínculo', lugar: 'Setor' }, agruparDe: q.cadastra ? 'situacao' : 'vinculo',
    novo: q.cadastra ? { rotulo: 'Nova pessoa', abrir: () => pesNova() } : null,
    mais: e => (q.cadastra ? b(e, 'planilha', 'upload', 'Trazer planilha') + b(e, 'fotos', 'camera', 'Várias fotos') : '') + (q.admin ? b(e, 'cuida', 'key', 'Quem cuida') : ''),
    clique: ev => { const x = ev.target.closest('[data-srv]'); if (x) ({ planilha: srvPlanilha, fotos: srvFotos, cuida: pesCuida })[x.dataset.srv]() },
    linha: p => { const k = pesSit(p), t = pesTipo(p.tipo); return { titulo: p.nome, meta: esc([p.funcao, pesSiglas(p)].filter(Boolean).join(' · ')), sit: k === 'ok' ? t.nome : PES_SIT[k].curto || PES_SIT[k].rotulo, nivel: k === 'ok' ? 'neutro' : PES_NIVEL[k], extra: esc([p.chefias.length ? 'Chefia' : '', k !== 'ok' && t ? t.nome : p.texto].filter(Boolean).join(' · ')) } },
    completar: async p => { const r = await pesRpc('pessoal_ficha', { p_id: p.id }); return r.error ? r : { data: r.data && { ...p, ...r.data } } },
    foto: p => pesMudaFoto(p) ? cadFotoHTML({ nome: p.nome }) : `<div class="avatar-foto-wrap pes-rosto" aria-hidden="true"><div class="avatar-foto-anel"></div><div class="avatar-foto">${esc(iniciais(p.nome))}${p.foto ? `<span ${fotoAttr(p.foto)}></span>` : ''}</div></div>`,
    aoDesenhar: f => { const p = T.pessoas.det; if (p && p.nome && pesMudaFoto(p)) cadFotoLigar(f, { nome: p.nome, url: p.foto, certo: 'Foto guardada. Já aparece no organograma.' }, x => pesTrocarFoto(p, x), () => pesCarregar(p.id)) },
    titulo: p => p.nome, sub: p => esc([p.funcao, pesSiglas(p)].filter(Boolean).join(' · ')), sit: p => { const k = pesSit(p); return [PES_SIT[k].um || PES_SIT[k].rotulo, PES_NIVEL[k]] }, passo: pesPasso, corpo: pesCorpo, acao: pesAcao })
  if (q.tudo) T.contratos = pecTela(comum, document.getElementById('pes-contratos'))
  PES.abas = cadAbas(T)
  const { ver, item } = imtLerEndereco()
  await PES.abas.ir(ver)
  await pesCarregar(item, r)
}
async function pesCarregar(item, pronto) {
  const [r, c] = await Promise.all([pronto || pesRpc('pessoal_quadro'), PES.q.tudo ? pesRpc('pessoal_contratos') : { data: [] }])
  cadFalhas([[r, 'As pessoas'], [c, 'Os contratos']])
  if (r.data) PES.q = r.data
  if (c.data) PES.contratos = c.data
  const q = PES.q, vivos = q.pessoas.filter(p => p.ativo), n = k => q.pessoas.filter(p => p.falta.some(f => f.c === k)).length
  document.getElementById('pes-frase').innerHTML = [imtQtd(vivos.length, 'pessoa', 'pessoas'), n('portaria') ? `${n('portaria')} sem portaria` : '', n('vinculo') ? `${n('vinculo')} sem vínculo` : '', q.tudo ? '' : 'Você vê as pessoas da sua diretoria', '<a href="organograma.html">Ver o organograma</a>'].filter(Boolean).join(' · ')
  imtContar('pes-n-pessoas', q.cadastra ? q.pessoas.filter(p => PES_SIT[pesSit(p)].urgente).length : 0, 'Pedem atenção')
  imtContar('pes-n-contratos', q.cadastra ? PES.contratos.filter(x => pecSit(x) === 'vencido').length : 0, 'Vencidos, com gente')
  for (const [k, T] of Object.entries(PES.T)) T.desenhar(PES.abas.atual === k ? (k === 'pessoas' && item ? (pesPessoa(item) || {}).id : item) : undefined)
}
async function pesIr(aba, item) { if (await PES.abas.ir(aba)) PES.T[aba].abrir(item) }

// ── Ficha ───────────────────────────────────────────────────────────
function pesPasso(p) {
  const k = pesSit(p), frase = (p.falta.find(f => f.c === k) || {}).t
  if (!PES.q.cadastra || k === 'ok') return null
  if (k === 'saida') return PES.q.admin ? { texto: 'Saiu da Secretaria e ainda consegue entrar no Sigabio. Desative a conta em Usuários.', html: cadConta(p.usuario_id, 'Abrir a conta') } : { texto: 'Saiu da Secretaria e a conta continua ativa. Só o Super Admin desativa, e ele já foi avisado.' }
  if (k === 'setor') return p.conta_ativa ? { texto: `${frase}. O setor de quem tem conta se registra na Estrutura Organizacional${PES.q.admin ? '' : ', pelo Super Admin'}.`, html: PES.q.admin ? cadLink(`estrutura-organizacional.html?ver=pessoas&item=${encodeURIComponent(p.usuario_id)}`, 'Informar o setor') : '' } : { texto: 'O setor foi desativado e a pessoa sumiu do organograma. Diga onde ela trabalha agora.', acao: 'editar', rotulo: 'Escolher o setor' }
  if (k === 'portaria') { const c = p.chefias.find(x => !(x.ato && x.ato.portaria)); return { texto: `${frase}.`, acao: c ? 'chefia' : 'grat-editar', rotulo: 'Informar a portaria' } }
  if (k === 'prazo') return { texto: `${frase}. ${/empresa/.test(frase) ? 'Mude a equipe de contrato na aba Contratos, ou registre a saída.' : 'Renovou: corrija o prazo. Terminou: registre a saída ou o novo vínculo.'}`, ...(/empresa/.test(frase) ? { acao: 'contrato', rotulo: 'Ver o contrato' } : { acao: 'corrigir', rotulo: 'Corrigir o prazo' }) }
  if (k === 'conta') return { texto: `Existe uma conta ativa com o nome ${p.parecida.nome}. Se for a mesma pessoa, ligue: ela aparece uma vez só.`, acao: 'ligar', rotulo: 'É a mesma pessoa' }
  if (k === 'vinculo') return { texto: 'Diga se é efetivo, comissionado, terceirizado ou outro. O formulário pede só o que aquele vínculo exige.', acao: 'novo-vinculo', rotulo: 'Informar o vínculo' }
  if (k === 'dados') return { texto: `${frase}.`, acao: 'corrigir', rotulo: 'Completar o vínculo' }
  return { texto: 'Esta pessoa não aparece mais no organograma.', acao: 'voltou', rotulo: 'Voltou para a Secretaria' }
}
function pesCorpo(p) {
  const muda = PES.q.cadastra && p.ativo, outras = p.falta.filter(f => f.c !== pesSit(p)).map(f => esc(f.t))
  const botoes = muda ? {
    vinculo: v => v ? cadBtn('corrigir', 'Corrigir') + cadBtn('novo-vinculo', 'Mudou de vínculo') : cadBtn('novo-vinculo', 'Informar o vínculo'),
    chefia: c => cadBtn('chefia', c.ato ? 'Editar' : 'Informar a portaria', ` data-id="${esc(c.unidade_id)}"`), gratificacao: g => cadBtn('grat-editar', 'Editar', ` data-id="${esc(g.id)}"`) + cadBtn('grat-fim', 'Terminou', ` data-id="${esc(g.id)}"`),
  } : {}
  const conta = p.conta_ativa ? `<p class="imt-nota">Tem conta: nome, função, setor e foto vêm dela.</p><div class="imt-docs">${cadConta(p.usuario_id, 'Abrir a conta')}${muda && !p.nasceu_da_conta ? cadBtn('desligar', 'Não é a mesma pessoa') : ''}</div>`
    : `<p class="imt-nota">Não tem, e não precisa: serve para quem não usa o sistema.</p>${muda && PES.q.contas && PES.q.contas.length ? `<div class="imt-docs">${cadBtn('conta', 'Ganhou conta: ligar')}</div>` : ''}`
  return (outras.length ? `<ul class="pes-falta">${outras.map(t => `<li>${t}</li>`).join('')}</ul>` : '')
    + `<div class="pes-parte"><h4>${bico('users')} Todos veem no organograma</h4>${imtDl([['Nome', esc(p.nome)], ['Função', esc(p.funcao || '')], ['Setor', (p.setores || []).map(id => esc(pesNome(pesSetor(id)))).join('<br>')]])}${muda ? `<div class="imt-docs">${p.conta_ativa ? '' : cadBtn('editar', 'Editar')}${!p.conta_ativa && p.foto ? cadBtn('tirar-foto', 'Tirar a foto') : ''}</div>` : ''}</div>`
    + `<div class="pes-parte fechado"><h4>${bico('lock')} Fechado</h4><p class="imt-nota">Só Super Admin, secretário, diretores e quem cuida do pessoal veem daqui para baixo. Cada ficha aberta fica registrada.</p>
      ${p.ativo ? '' : imtSec('Saída', imtDl([['Último dia', esc(pesDia(p.saiu_em))], ['Motivo', esc(p.saiu_motivo || '')]]))}${pesFechadoHTML(p, botoes)}
      ${muda ? `<div class="imt-docs pes-mais">${cadBtn('gratificacao', 'Registrar gratificação')}${cadBtn('cpf', p.cpf ? 'Corrigir o CPF' : 'Informar o CPF')}${cadBtn('saiu', 'Saiu da Secretaria')}</div>` : ''}
      ${imtSec('Portarias e gratificações anteriores', p.terminadas.length ? cadLinhas(p.terminadas.map(f => [esc(f.especie === 'chefia' ? 'Chefia: ' + f.sigla : f.nome), esc([pesPeriodo(f.desde, f.ate), f.portaria, f.motivo_fim].filter(Boolean).join(' · ')), f.arquivo ? `<button type="button" class="btn btn-sm btn-secondary" data-pes-arquivo="${esc(f.id)}">Abrir a portaria</button>` : ''])) : '')}</div>`
    + imtSec('Conta no Sigabio', p.ativo ? conta : '')
    + (p.acessos ? imtSec('Quem abriu esta ficha', p.acessos.length ? cadLinhas(p.acessos.map(a => [esc(a.nome), esc(`${a.o_que === 'arquivo' ? 'Abriu a portaria' : 'Viu a ficha'} em ${imtDataHora(a.ultima)}${a.vezes > 1 ? `, ${a.vezes} vezes no dia` : ''}`)])) : '<p class="imt-nota">Ninguém ainda.</p>') : '')
}

// ── Formulários ─────────────────────────────────────────────────────
const PES_CPF = { k: 'cpf', r: 'CPF', ph: '000.000.000-00', dica: 'Fica guardado e aparece só em parte, até para você.', confere: v => v && !pesCpfOk(v) ? 'O CPF não confere. Veja se os 11 números estão certos.' : '' }
const PES_CAMPOS = [
  { k: 'nome', r: 'Nome completo', obr: true, largo: true, limpa: srvNome, confere: v => v.length < 3 || v.length > 120 ? 'O nome deve ter de 3 a 120 letras.' : '' },
  { k: 'funcao', r: 'Função', ph: 'Copeira', sug: () => PES.q.pessoas.map(s => s.funcao), dica: 'Como deve aparecer no organograma.', confere: v => v && v.length > 120 ? 'Use até 120 letras.' : '' },
  { k: 'unidade_id', r: 'Setor onde trabalha', t: 'escolha', obr: true, ops: pesOpSetores, atual: p => `${(pesSetor(p.unidade_id) || {}).sigla || '—'} (desativado)` },
  { k: 'chefia', r: 'Chefia este setor', t: 'sim', largo: true, dica: 'Para quem não tem conta. Aparece no organograma e não dá acesso a nada. A portaria é pedida em seguida.' },
]
const pesCampoValor = (k, r, v, x = {}) => ({ k, r, ph: '1.650,00', novo: pesDigitado(v), limpa: pesValor, confere: n => Number.isNaN(n) ? `Confira o valor em ${r}.` : '', ...x })
// Os campos de cada vínculo vêm do banco (servidor_vinculo_tipos): tipo novo lá aparece aqui sozinho.
function pesCamposVinculo(v, { depois, desdeObr, dica } = {}) {
  const l = [{ k: 'tipo', r: 'Vínculo', t: 'escolha', obr: !depois, depois, vazio: depois ? 'Informar depois' : 'Escolha…', novo: v ? v.tipo : '', ops: PES.q.tipos.map(t => [t.codigo, t.nome]) },
    { k: 'desde', r: 'Começou em', t: 'data', obr: desdeObr, novo: v ? v.desde : '', se: ['tipo', Boolean], dica: dica || 'Se não souber, deixe em branco.' }]
  const postos = PES.contratos.filter(c => pecVivo(c) || (v && v.posto && v.posto.contrato_id === c.id)).flatMap(c => c.postos.filter(p => p.ativo || (v && v.posto_id === p.id)).map(p => [p.id, `${[p.nome, p.jornada].filter(Boolean).join(', ')} · ${c.empresa}, contrato ${c.numero}`]))
  l.push({ k: 'posto', r: 'Contrato e posto', t: 'escolha', largo: true, depois: true, vazio: postos.length ? 'Informar depois' : 'Nenhum contrato cadastrado ainda', novo: v ? v.posto_id || '' : '', ops: postos, se: ['tipo', x => x === 'terceirizado'], dica: 'Empresa, salário e custo vêm do posto. Cadastre os contratos na aba Contratos.' })
  for (const t of PES.q.tipos) {
    const so = ['tipo', x => x === t.codigo], dados = v && v.tipo === t.codigo ? v.dados : {}
    for (const c of t.campos) {
      const x = { k: `${t.codigo}__${c.k}`, r: c.r, se: so, obr: !!c.obr, depois: !!c.cobra, ph: c.ph || '', dica: c.dica, novo: dados[c.k] || '' }
      l.push(c.t === 'valor' ? pesCampoValor(x.k, x.r, dados[c.k], { se: so, obr: x.obr, depois: x.depois }) : c.t === 'data' ? { ...x, t: 'data' } : c.t === 'escolha' || c.t === 'projeto' ? { ...x, t: 'escolha', vazio: 'Escolha…', ops: c.t === 'projeto' ? PES.q.projetos : c.ops } : { ...x, confere: s => s && s.length > 160 ? `${c.r}: use até 160 letras.` : '' })
    }
    if (t.prazo) l.push({ k: `${t.codigo}__prazo`, r: t.prazo, t: 'data', se: so, depois: t.cobra_prazo, novo: v && v.tipo === t.codigo ? v.previsto_ate : '', confere: (x, d) => x && d.desde && x < d.desde ? `${t.prazo}: é antes do começo.` : '' })
  }
  l.push({ k: 'observacao', r: 'Observação', t: 'area', linhas: 2, novo: v ? v.observacao : '', se: ['tipo', Boolean] })
  return l
}
const pesVinculoDe = (x, servidor, id) => ({ servidor, ...(id ? { id } : {}), tipo: x.tipo, desde: x.desde, previsto_ate: x[`${x.tipo}__prazo`] || null, posto_id: x.posto || null, observacao: x.observacao,
  dados: Object.fromEntries(pesTipo(x.tipo).campos.map(c => [c.k, x[`${x.tipo}__${c.k}`]]).filter(([, v]) => v != null && v !== '')) })

function pesNova() {
  const base = PES_CAMPOS.concat(PES_CPF).map(c => ({ ...c, sec: 'A pessoa' }))
  cadAbrir({ T: PES.T.pessoas, titulo: 'Nova pessoa', campos: base.concat(pesCamposVinculo(null, { depois: true }).map(c => ({ ...c, sec: 'O vínculo' }))), pref: 'pes', janela: 760, certo: 'Pessoa cadastrada. Já aparece no organograma.', fim: pesCarregar,
    antes: '<p class="imt-nota imt-nota-1">Para quem não entra no Sigabio, como copa e limpeza. Quem tem conta já está na lista.</p>',
    gravar: async x => {
      const igual = PES.q.pessoas.find(p => p.ativo && _srvChave(p.nome) === _srvChave(x.nome))
      if (igual && !(await sigucConfirmar({ titulo: 'Já existe alguém com este nome', texto: `${igual.nome}, ${pesSiglas(igual)}, já está no quadro. É outra pessoa?`, ok: 'É outra pessoa' }))) return { desistiu: true }
      const r = await pesRpc('pessoal_salvar', { p: { nome: x.nome, funcao: x.funcao, unidade_id: x.unidade_id, chefia: x.chefia, ...(x.cpf ? { cpf: x.cpf } : {}) } })
      if (r.error || !x.tipo) return { id: r.data, error: r.error }
      const v = await pesRpc('pessoal_vinculo', { p: pesVinculoDe(x, r.data) })
      return { id: r.data, aviso: v.error ? `A pessoa foi cadastrada, mas o vínculo não: ${v.error.message}` : '' }
    } })
}
function pesVincular(p, corrigir) {
  const v = p.vinculo, aberto = corrigir ? v : null
  cadAbrir({ T: PES.T.pessoas, titulo: corrigir ? 'Corrigir o vínculo' : v ? 'Mudou de vínculo' : 'Informar o vínculo', dentro: true, pref: 'vin', certo: corrigir ? 'Vínculo corrigido.' : 'Vínculo registrado.', fim: () => pesCarregar(p.id),
    antes: !corrigir && v ? `<p>Hoje é ${esc(v.nome.toLowerCase())}. Esse vínculo termina na véspera do novo e fica guardado na ficha.</p>` : '',
    campos: pesCamposVinculo(aberto, { desdeObr: !corrigir && !!v, dica: !corrigir && v ? 'O primeiro dia do novo vínculo.' : '' }),
    gravar: x => pesRpc('pessoal_vinculo', { p: pesVinculoDe(x, p.id, aberto && aberto.id) }) })
}
const PES_TIPOS_ARQ = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }
async function pesEnviarPortaria(pessoa, arq) {
  if (!arq) return {}
  if (!PES_TIPOS_ARQ[arq.type]) throw new Error('a portaria precisa ser PDF, JPG ou PNG.')
  if (arq.size > 10485760) throw new Error('o arquivo passa de 10 MB.')
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await arq.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('')
  const arquivo = `${pessoa}/${crypto.randomUUID()}.${PES_TIPOS_ARQ[arq.type]}`, { error } = await db.storage.from('pessoal').upload(arquivo, arq, { contentType: arq.type, upsert: false })
  if (error) throw new Error('o arquivo não chegou. ' + (error.message || ''))
  return { arquivo, sha256 }
}
// c: chefia (setor que a pessoa chefia hoje) ou nula; g: gratificação que já existe ou nula
function pesAto(p, c, g) {
  const f = (c ? c.ato : g) || {}, grat = !c
  cadAbrir({ T: PES.T.pessoas, titulo: c ? `Portaria da chefia: ${c.sigla}` : g ? 'Editar a gratificação' : 'Registrar gratificação', dentro: true, pref: 'ato', certo: c ? 'Portaria guardada.' : 'Gratificação guardada.', fim: () => pesCarregar(p.id),
    campos: [...(grat ? [{ k: 'nome', r: 'Qual gratificação', obr: true, largo: true, novo: f.nome, ph: 'Função gratificada' }] : []), { k: 'portaria', r: 'Portaria', depois: true, novo: f.portaria, ph: 'Portaria nº 12/2026' }, { k: 'portaria_data', r: 'Data da portaria', t: 'data', novo: f.portaria_data }, { k: 'doe', r: 'Diário Oficial', novo: f.doe, ph: 'DOE nº 14.000' },
      { k: 'simbolo', r: 'Símbolo', novo: f.simbolo || (c && !c.ato ? c.simbolo : '') }, ...(grat ? [pesCampoValor('valor', 'Valor por mês', f.valor), { k: 'desde', r: 'Desde', t: 'data', novo: f.desde }] : []), { k: 'observacao', r: 'Observação', t: 'area', linhas: 2, novo: f.observacao }],
    ligar: raiz => raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', `<div class="cad-largo"><label class="imt-rot" for="ato-arq">Arquivo da portaria <span class="imt-opc">(opcional)</span></label><input type="file" class="form-control pes-file" id="ato-arq" accept="application/pdf,image/jpeg,image/png"><p class="imt-nota">${f.arquivo ? 'Já há um arquivo. Escolher outro põe o novo no lugar; o antigo continua guardado.' : 'PDF, JPG ou PNG, até 10 MB.'}</p></div>`),
    gravar: async x => {
      const arq = await pesEnviarPortaria(p.id, document.getElementById('ato-arq').files[0])
      return pesRpc('pessoal_funcao', { p: { ...x, ...arq, servidor: p.id, especie: c ? 'chefia' : 'gratificacao', ...(c ? { unidade_id: c.unidade_id } : {}), ...(g ? { id: g.id } : {}) } })
    } })
}
const pesMudaFoto = p => PES.q.cadastra && p.ativo && (p.conta_ativa ? PES.q.admin : p.ativo)
async function pesTrocarFoto(p, x) {
  if (p.conta_ativa) return cadFotoDaConta(p.usuario_id, x, p.foto)
  return await srvAutorizou() ? srvEnviarFoto(p, x) : { error: 'falta a autorização da pessoa.' }
}

async function pesAcao(acao, p, botao) {
  const T = PES.T.pessoas, id = botao && botao.dataset.id, fim = (r, certo) => { if (r.error) { toast('Não foi salvo: ' + r.error.message, 'error'); return } toast(certo, 'success'); pesCarregar(p.id) }
  if (acao === 'editar') cadAbrir({ T, titulo: 'Editar cadastro', campos: PES_CAMPOS, d: p, pref: 'pes', certo: 'Cadastro atualizado.', fim: () => pesCarregar(p.id), gravar: x => pesRpc('pessoal_salvar', { p: { ...x, id: p.id } }) })
  else if (acao === 'cpf') cadAbrir({ T, titulo: 'CPF', dentro: true, pref: 'pes', certo: 'CPF guardado.', fim: () => pesCarregar(p.id), campos: [{ ...PES_CPF, obr: !p.cpf, largo: true, dica: p.cpf ? `Hoje: ${p.cpf}. Em branco, tira o CPF da ficha.` : PES_CPF.dica }], gravar: x => pesRpc('pessoal_salvar', { p: { id: p.id, cpf: x.cpf } }) })
  else if (acao === 'novo-vinculo') pesVincular(p)
  else if (acao === 'corrigir') pesVincular(p, true)
  else if (acao === 'contrato') pesIr('contratos', p.vinculo.posto.contrato_id)
  else if (acao === 'chefia') pesAto(p, p.chefias.find(c => id ? c.unidade_id === id : !(c.ato && c.ato.portaria)))
  else if (acao === 'gratificacao') pesAto(p)
  else if (acao === 'grat-editar') pesAto(p, null, p.gratificacoes.find(g => id ? g.id === id : !g.portaria))
  else if (acao === 'grat-fim') {
    const g = p.gratificacoes.find(x => x.id === id)
    cadAbrir({ T, titulo: `Terminou: ${g.nome}`, dentro: true, pref: 'fim', certo: 'Registrado. Fica guardada na ficha.', fim: () => pesCarregar(p.id), campos: [{ k: 'ate', r: 'Último dia', t: 'data', obr: true, novo: imtDia(), confere: v => g.desde && v < g.desde ? 'O último dia é antes do começo.' : '' }, { k: 'motivo', r: 'Motivo' }],
      gravar: x => pesRpc('pessoal_gratificacao_fim', { p_id: g.id, p_ate: x.ate, p_motivo: x.motivo }) })
  } else if (acao === 'saiu') {
    cadAbrir({ T, titulo: `${p.nome} saiu da Secretaria`, dentro: true, perigo: true, pref: 'sai', rotulo: 'Registrar a saída', fim: () => pesCarregar(p.id),
      antes: `<p>O vínculo termina nesse dia e a ficha fica guardada.${p.conta_ativa ? ' A conta no Sigabio <b>não</b> é desativada sozinha: o Super Admin recebe um aviso.' : ' A pessoa sai do organograma e a foto é apagada.'}</p>`,
      campos: [{ k: 'dia', r: 'Último dia de trabalho', t: 'data', obr: true, novo: imtDia(), confere: v => v > imtDia() ? 'Registre a saída no dia ou depois dele.' : p.vinculo && p.vinculo.desde && v < p.vinculo.desde ? `O vínculo começou em ${pesDia(p.vinculo.desde)}, depois desta data.` : '' }, { k: 'motivo', r: 'Motivo', obr: true, ph: 'Exoneração, fim do contrato…', confere: v => v.length < 3 ? 'Escreva o motivo.' : '' }],
      gravar: async x => { const r = await pesRpc('pessoal_saiu', { p_id: p.id, p_dia: x.dia, p_motivo: x.motivo }); if (!r.error && r.data.foto) srvApagarArquivo(r.data.foto); return { error: r.error, aviso: !r.error && r.data.conta_ativa ? 'Saída registrada. Falta desativar a conta, em Usuários.' : '' } }, certo: 'Saída registrada.' })
  } else if (acao === 'voltou') fim(await pesRpc('pessoal_voltou', { p_id: p.id }), 'Pessoa de volta. Confira o setor e informe o vínculo.')
  else if (acao === 'tirar-foto') {
    if (!(await sigucConfirmar({ titulo: 'Tirar a foto?', texto: 'O arquivo é apagado. No lugar, aparecem as iniciais.', ok: 'Tirar', perigo: true }))) return
    const r = await pesRpc('servidor_foto', { p_id: p.id, p_url: null, p_autorizou: null })
    if (!r.error && r.data) srvApagarArquivo(r.data)
    fim(r, 'Foto tirada.')
  } else if (acao === 'ligar') fim(await pesRpc('servidor_conta', { p_id: p.id, p_usuario: p.parecida.id }), 'Ligada à conta.')
  else if (acao === 'desligar') fim(await pesRpc('servidor_conta', { p_id: p.id, p_usuario: null }), 'Conta desligada.')
  else if (acao === 'conta') cadAbrir({ T, titulo: 'Ligar a uma conta', dentro: true, pref: 'srvc', rotulo: 'Ligar', certo: 'Ligada à conta.', fim: () => pesCarregar(p.id),
    campos: [{ k: 'usuario', r: 'Conta desta pessoa', t: 'escolha', obr: true, largo: true, ops: () => PES.q.contas }], gravar: ({ usuario }) => pesRpc('servidor_conta', { p_id: p.id, p_usuario: usuario }) })
}

// ── Quem cuida (só o Super Admin) ───────────────────────────────────
function pesCuida() {
  const l = PES.q.cadastradores || [], livres = (PES.q.do_setor || []).filter(([id]) => !l.some(c => c.id === id)), dona = PES.q.dona
  const j = imtJanela('Quem cuida do Quadro de pessoal', `<p class="imt-nota imt-nota-1">Até duas pessoas da ${esc(dona)}. Elas cadastram, corrigem e passam a ver a ficha de todos, com salário e custo. Quem sai da ${esc(dona)} perde o acesso sozinho.</p>
    ${cadLinhas(l.map(c => [esc(c.nome), c.vale ? `Desde ${esc(pesDia(c.desde))}` : `<span class="imt-erro">Não trabalha mais na ${esc(dona)}: está sem acesso</span>`, `<button type="button" class="btn btn-sm btn-secondary" data-tirar="${esc(c.id)}" aria-label="Tirar ${esc(c.nome)}">Tirar</button>`]), 'Ninguém ainda: só o Super Admin cadastra.')}
    ${l.length >= 2 ? '' : livres.length ? `<div class="imt-mt">${imtRot('pes-cuida', 'Escolher uma pessoa')}<select class="form-control" id="pes-cuida"><option value="">Escolha…</option>${livres.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}</select></div>` : `<p class="imt-nota imt-mt">Ninguém com conta e lotação na ${esc(dona)}. Registre a lotação em <a href="estrutura-organizacional.html?ver=pessoas">Estrutura Organizacional</a> e volte aqui.</p>`}`, 'Liberar', 560)
  const s = j.el.querySelector('#pes-cuida'), mudar = async (b, id, cuida, certo) => { if (await imtGravar(b, () => pesRpc('pessoal_cadastrador', { p_usuario: id, p_cuida: cuida }), certo)) { j.fechar(); await pesCarregar(); pesCuida() } }
  j.ok.hidden = !s
  j.ok.addEventListener('click', () => { if (!s.value) { toast('Escolha a pessoa.', 'warning'); s.focus(); return } mudar(j.ok, s.value, true, 'Liberado. A pessoa recebeu um aviso.') })
  j.el.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-tirar]'), c = b && l.find(x => x.id === b.dataset.tirar)
    if (c && await sigucConfirmar({ titulo: `Tirar o acesso de ${c.nome}?`, texto: 'Deixa de cadastrar e de ver as fichas agora.', ok: 'Tirar', perigo: true })) mudar(b, c.id, false, 'Acesso tirado.')
  })
}
