// Painel de Tarefas — a reunião por dentro: quem vai, pauta, lista de presença por QR Code, e a agenda do mês. Prefixo tr. Migrations 450, 451, 457 e 458.
// O arquivo da lista (PDF, Excel e a folha em branco) fica em js/tarefas-presenca.js.
// Quando abre, quem assina e quem cuida da lista vêm prontos do banco (d.presenca).

const TR_RESPOSTA = { vou: ['Vai', 'feito'], nao_vou: ['Não vai', 'neutro'] }
const TR_PERFIL = {
  raca: ['Cor ou raça', { branca: 'Branca', preta: 'Preta', parda: 'Parda', indigena: 'Indígena', amarela: 'Amarela', nao_disse: 'Prefiro não dizer' }],
  idade: ['Idade', { menos_18: 'Menos de 18', '18_29': '18 a 29', '30_50': '30 a 50', mais_50: 'Mais de 50', nao_disse: 'Prefiro não dizer' }],
  genero: ['Gênero', { mulher_cis: 'Mulher cis', mulher_trans: 'Mulher trans', homem_cis: 'Homem cis', homem_trans: 'Homem trans', outro: 'Outro', nao_disse: 'Prefiro não dizer' }],
}
const TR_COMPARTILHA = { sim: 'autorizou compartilhar', nao: 'não autorizou compartilhar', retirada: 'retirou a autorização de compartilhar' }
const TR_IMAGEM = { sim: 'autorizou imagem', nao: 'não autorizou imagem', retirada: 'retirou a autorização de imagem' }
const trLink = p => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}presenca.html?l=${p.token}`
// Reunião é sempre na hora do Acre, mesmo que o computador esteja em outra
const trDataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Rio_Branco' })
const trHoraDe = iso => tarHora(new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Rio_Branco' }))

// ── Ficha ───────────────────────────────────────────────────────────
function trDados(d) {
  const x = d.dados, link = x.link ? `<a class="imt-link" href="${esc(x.link)}" target="_blank" rel="noopener">Abrir a chamada</a>` : ''
  return [['Quando', `${tarMaiuscula(tarSemana(x.dia))}, ${tarDia(x.dia, imtDia())}, ${tarHoras(x)}`], ['Local', esc(x.local || '')], ['Chamada', link], ['Projeto', esc(x.projeto || '')], ['De fora', x.de_fora ? `<span class="tf-fala">${esc(x.de_fora)}</span>` : '']]
}
// O que foi decidido vem no alto, e não de novo na conversa
const trDecisao = d => tarReuniao(d) && d.situacao === 'concluida' ? d.conversa.filter(c => c.tipo === 'conclusao').pop() : undefined
function trCorpo(d) {
  const r = d.reuniao, fim = trDecisao(d), falta = r.participantes - r.vao - r.nao_vao, conta = [`${r.vao} ${r.vao === 1 ? 'vai' : 'vão'}`, r.nao_vao && `${r.nao_vao} não`, falta && !tarEncerrada(d) && `${falta} sem resposta`].filter(Boolean).join(', ')
  const pessoas = d.observadores.map(p => { const [t, n] = TR_RESPOSTA[p.resposta] || ['Sem resposta', 'neutro']; return `<li><span>${esc(tarMaiuscula(tarNome(p, TF.eu)))}</span><span class="imt-meta imt-${n}">${t}</span></li>` }).join('')
  return `${fim ? imtSec('O que foi decidido', `<p class="tf-fala">${esc(fim.texto)}</p>`) : ''}${d.dados.pauta ? imtSec('Pauta', `<p class="tf-fala">${esc(d.dados.pauta)}</p>`) : ''}
    ${r.participantes ? imtSec(`Quem foi chamado (${conta})`, `<ul class="tr-pessoas">${pessoas}</ul>`) : ''}${d.situacao === 'cancelada' && !d.presenca.lista.length ? '' : trPresenca(d)}`
}

function trPresenca(d) {
  const p = d.presenca, n = p.lista.length, chamados = p.lista.filter(a => a.convidado).length, b = (acao, icone, rotulo) => `<button type="button" class="btn btn-sm btn-secondary" data-tr="${acao}">${bico(icone)} ${rotulo}</button>`
  const estado = p.estado === 'aberta' ? `Aberta até as ${trHoraDe(p.fecha)}.` : p.estado === 'antes' ? `Abre em ${tarDia(d.dados.dia, imtDia())}, às ${trHoraDe(p.abre)}, 15 minutos antes da reunião.` : 'Encerrada.'
  const resumo = n ? ` ${tarQtd(n, 'pessoa assinou', 'pessoas assinaram')}${chamados < n ? `, ${n - chamados} de fora da lista de chamados` : ''}.` : p.estado === 'antes' ? '' : ' Ninguém assinou ainda.'
  const linha = a => {
    const meta = [a.email, a.telefone, a.origem === 'manual' && 'incluída por quem organiza', TR_COMPARTILHA[a.compartilha], TR_IMAGEM[a.imagem]].filter(Boolean).join(' · ')
    return `<li><span><b>${esc(a.nome)}</b> <span class="imt-meta">${esc(a.de_onde)}${meta ? `<br>${esc(meta)}` : ''}</span></span>${p.gere ? `<button type="button" class="btn btn-sm btn-ghost" data-tr="corrigir" data-id="${esc(a.id)}" aria-label="Corrigir a assinatura de ${esc(a.nome)}">${bico('edit')}</button>` : ''}</li>`
  }
  const perguntas = [p.perfil && 'cor ou raça, idade e gênero', p.imagem && 'uso de imagem'].filter(Boolean).join(' e ')
  const botoes = !p.gere ? '' : [p.estado === 'aberta' && (tarPasso(d, TF.eu) || {}).acao !== 'qr' && b('qr', 'qr', 'Mostrar o QR Code'), p.estado !== 'antes' && d.situacao !== 'cancelada' && b('incluir', 'plus', 'Incluir quem está sem celular'), !n && p.estado !== 'encerrada' && b('perguntas', 'list', 'Escolher as perguntas'), p.estado !== 'encerrada' && b('branco', 'printer', 'Lista em branco para imprimir'),
    n && b('baixar', 'download', 'Baixar a lista'), p.estado === 'aberta' && b('encerrar', 'x', 'Encerrar a lista'), p.estado === 'encerrada' && d.situacao !== 'cancelada' && b('reabrir', 'refresh-cw', 'Abrir por 2 horas')].filter(Boolean).join('')
  return imtSec('Lista de presença', `<p class="imt-nota imt-nota-1">${esc(estado + resumo)}${p.gere && perguntas ? ` Pergunta também ${perguntas}.` : ''}</p>
    ${n ? `<ul class="tr-assinaturas">${p.lista.map(linha).join('')}</ul>` : ''}
    ${p.estado !== 'antes' && n && p.faltaram.length ? `<p class="imt-nota">Chamados que não assinaram: ${esc(p.faltaram.join(', '))}.</p>` : ''}${trPerfil(p)}
    ${botoes ? `<div class="imt-docs">${botoes}</div>` : ''}`)
}
// Na tela, só totais. Cor, idade e gênero ao lado do nome, de quem autorizou, só no arquivo (js/tarefas-presenca.js).
function trPerfilLinhas(p) {
  return Object.entries(TR_PERFIL).map(([k, [rotulo, nomes]]) => [rotulo, Object.entries(nomes).filter(([v]) => p.totais[k][v]).map(([v, nome]) => [v === 'nao_disse' ? 'Não informado' : nome, p.totais[k][v]])])
}
function trPerfilFora(p) {
  const n = p.totais.fora
  return n ? `${tarMaiuscula(tarQtd(n, 'resposta', 'respostas'))} de quem não autorizou ${n > 1 ? 'estão' : 'está'} fora destes totais. Essas respostas entram sem o nome quando a lista fecha, se forem 5 ou mais.` : ''
}
function trPerfil(p) {
  if (!p.totais || !(p.totais.n + p.totais.fora)) return ''
  const total = l => l.reduce((s, k) => s + (p.totais.genero[k] || 0), 0)
  // cis e trans só no arquivo: numa reunião pequena, o número apontaria a pessoa
  const genero = Object.entries({ Mulheres: ['mulher_cis', 'mulher_trans'], Homens: ['homem_cis', 'homem_trans'], Outro: ['outro'], 'Não informado': ['nao_disse'] }).map(([nome, l]) => [nome, total(l)]).filter(x => x[1])
  const linhas = trPerfilLinhas(p).map(([r, l]) => [r, r === TR_PERFIL.genero[0] ? genero : l])
  return `<div class="tr-perfil">${p.totais.n ? imtDl(linhas.map(([r, l]) => [r, esc(l.map(([nome, n]) => `${nome} ${n}`).join(', '))])) : ''}${p.totais.fora ? `<p class="imt-nota">${trPerfilFora(p)}</p>` : ''}</div>`
}

// ── Ações ───────────────────────────────────────────────────────────
const _trResponder = resposta => async (d, b) => { if (await imtGravar(b, () => tfRpc('tarefa_responder', { p_tarefa: d.id, p_resposta: resposta }), resposta === 'vou' ? 'Resposta enviada: você vai.' : `Resposta enviada. ${tarMaiuscula(tarNome(d.criador, TF.eu))} foi avisado.`)) tfReler(d.id) }
const TR_ACAO = {
  vou: _trResponder('vou'), nao_vou: _trResponder('nao_vou'),
  convite: (d, b) => imtCopiar(tarConvite(d), b),
  agenda: d => { arqBaixar(tarIcs(d), arqNome(d.titulo, 'ics'), 'text/calendar;charset=utf-8'); toast('Arquivo baixado. Abra para pôr a reunião no calendário.', 'success') },
  assinar: trAssinar, projeto: trProjeto,
  qr: d => qrProjetar({
    link: trLink(d.presenca), titulo: d.titulo, n: d.presenca.lista.length, passos: ['Aponte a câmera do celular para o código.', 'Toque no endereço que aparecer.', 'Preencha os seus dados e toque em Assinar presença.'],
    frase: n => n === 1 ? 'pessoa já assinou' : 'pessoas já assinaram', contar: () => tfRpc('presenca_contagem', { p_tarefa: d.id }).then(r => r.data), aoFechar: () => tfReler(d.id) }),
}
function trClique(a, d, b) {
  if (TR_ACAO[a]) return TR_ACAO[a](d, b)
  if (a === 'encerrar' || a === 'reabrir') return imtGravar(b, () => tfRpc('presenca_lista', { p_tarefa: d.id, p_acao: a }), a === 'encerrar' ? 'Lista encerrada.' : 'Lista aberta por 2 horas.').then(ok => ok && tfReler(d.id))
  if (a === 'corrigir') return trCorrigir(d, d.presenca.lista.find(x => x.id === b.dataset.id))
  return { incluir: trIncluir, perguntas: trPerguntas, baixar: trBaixar, branco: trBranco }[a](d)
}
const _trEnviar = (d, j, chamada, certo) => j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, chamada, certo)) { j.fechar(); tfReler(d.id) } })

const _trCampos = { email: ['E-mail', 'type="email" inputmode="email"'], telefone: ['Telefone', 'type="tel" inputmode="tel" placeholder="Com o DDD"'] }
const _trCampo = (id, valor = '') => `${imtRot('tr-' + id, _trCampos[id][0], true)}<input id="tr-${id}" class="form-control" maxlength="120" autocomplete="off" ${_trCampos[id][1]} value="${esc(valor || '')}">`
const _trPerfilCampos = (meu, vazio) => Object.entries(TR_PERFIL).map(([k, [rotulo, nomes]]) => `${imtRot('tr-' + k, rotulo, vazio !== 'Escolher…')}<select id="tr-${k}" class="form-control"><option value="">${vazio}</option>${Object.entries(nomes).map(([v, n]) => `<option value="${v}"${meu[k] === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`).join('')
const _trSimNao = (nome, titulo, rotulo, texto) => `<div class="tr-aut"><p class="imt-rot" id="tr-r-${nome}">${titulo}</p><details class="tf-mais"><summary>${bico('chevron-right')}${rotulo}</summary><p class="tf-fala">${esc(texto)}</p></details>
  <div role="radiogroup" aria-labelledby="tr-r-${nome}"><label class="imt-check tr-op"><input type="radio" name="tr-${nome}" value="true"> Sim</label><label class="imt-check tr-op"><input type="radio" name="tr-${nome}" value="false"> Não</label></div></div>`
const _trValores = (j, ids) => Object.fromEntries(ids.map(id => [id, j.el.querySelector('#tr-' + id).value.trim()]))
const TR_PERFIL_IDS = Object.keys(TR_PERFIL)

// Nome e lotação são os da conta. Contato e perfil vêm da última lista em que a pessoa autorizou; a autorização ela escolhe de novo.
function trAssinar(d) {
  const p = d.presenca, meu = p.meu || {}
  const j = TF.tela.formulario('Assinar presença', `${_trCampo('email', meu.email)}${_trCampo('telefone', meu.telefone)}${p.perfil ? _trPerfilCampos(meu, 'Escolher…') : ''}
    <div id="tr-autoriza">${_trSimNao('compartilha', 'Autoriza compartilhar os seus dados?', 'Ler com quem e para quê', p.autorizacao.texto)}
    <p class="imt-nota">Com “Não”, a presença vale do mesmo jeito${p.perfil ? ', e a cor, a idade e o gênero não ficam ligados ao seu nome' : ''}.</p>${p.imagem ? _trSimNao('imagem', 'Autoriza o uso da sua imagem?', 'Ler o termo', p.termo.texto) : ''}</div>
    ${p.perfil ? '<p class="imt-nota" id="tr-menor" hidden>Menor de idade não autoriza sozinho. A presença vale, e a cor, a idade e o gênero não ficam ligados ao nome.</p>' : ''}`, 'Assinar')
  const idade = j.el.querySelector('#tr-idade'), menor = () => !!idade && idade.value === 'menos_18', marcado = n => (j.el.querySelector(`[name=tr-${n}]:checked`) || {}).value
  const mostrar = () => { j.el.querySelector('#tr-autoriza').hidden = menor(); j.el.querySelector('#tr-menor').hidden = !menor() }
  if (idade) { idade.addEventListener('change', mostrar); mostrar() }
  _trEnviar(d, j, () => tfRpc('presenca_assinar', { p_tarefa: d.id, p_dados: { ..._trValores(j, ['email', 'telefone', ...(p.perfil ? TR_PERFIL_IDS : [])]),
    ...(menor() ? {} : { compartilha: marcado('compartilha'), autorizacao: p.autorizacao.versao, ...(p.imagem ? { imagem: marcado('imagem'), termo: p.termo.versao } : {}) }) } }), 'Presença registrada.')
}
function trIncluir(d) {
  const p = d.presenca, j = TF.tela.formulario('Incluir quem está sem celular', `<p class="imt-nota imt-nota-1">Escreva só o que a pessoa disse ou marcou no papel. O que ela não respondeu fica em branco.</p>
    ${imtRot('tr-nome', 'Nome e sobrenome')}<input id="tr-nome" class="form-control" maxlength="120" autocomplete="off">${imtRot('tr-de_onde', 'Lotação')}<input id="tr-de_onde" class="form-control" maxlength="120" placeholder="Setor, instituição ou comunidade" autocomplete="off" list="tr-lugares"><datalist id="tr-lugares"></datalist>
    ${_trCampo('email')}${_trCampo('telefone')}${p.perfil ? _trPerfilCampos({}, 'Não respondeu') : ''}
    ${imtRot('tr-compartilha', 'Autorizou compartilhar os dados?', true)}<select id="tr-compartilha" class="form-control"><option value="">Não foi perguntado</option><option value="true">Sim</option><option value="false">Não</option></select>
    <p class="imt-nota">Sem o “Sim” da pessoa, o contato${p.perfil ? ', a cor, a idade e o gênero não vão' : ' não vai'} para o arquivo.</p>`, 'Incluir')
  // a sugestão é só ajuda: sem ela, escreve-se como sempre
  tfRpc('presenca_lotacoes').then(({ data }) => { j.el.querySelector('#tr-lugares').innerHTML = (data || []).map(([v, nome]) => `<option value="${esc(v)}">${esc(nome)}</option>`).join('') })
  _trEnviar(d, j, () => tfRpc('presenca_incluir', { p_tarefa: d.id, p_dados: _trValores(j, ['nome', 'de_onde', 'email', 'telefone', 'compartilha', ...(p.perfil ? TR_PERFIL_IDS : [])]) }), 'Incluída na lista.')
}
// Reunião encerrada não se edita; o projeto muda sem reabrir e sem avisar ninguém
function trProjeto(d) {
  const c = tfTipo('reuniao').campos.find(x => x.chave === 'projeto'), j = TF.tela.formulario('Projeto da reunião', `${imtRot('tr-projeto', 'Projeto', true)}<select id="tr-projeto" class="form-control"><option value="">Nenhum</option>${c.opcoes.map(o => `<option${o === d.dados.projeto ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>
    <p class="imt-nota">Serve para separar o público e o relatório no painel Reuniões.</p>`, 'Salvar')
  _trEnviar(d, j, () => tfRpc('reuniao_projeto', { p_tarefa: d.id, p_projeto: j.el.querySelector('#tr-projeto').value }), 'Salvo.')
}
function trPerguntas(d) {
  const p = d.presenca, op = (id, on, titulo, texto) => `<label class="imt-check tr-op"><input type="checkbox" id="tr-p-${id}"${on ? ' checked' : ''}> <span><b>${titulo}</b><br>${texto}</span></label>`
  const j = TF.tela.formulario('O que a lista pergunta', `<p class="imt-nota imt-nota-1">Nome, lotação, contato e autorização são sempre perguntados. O resto você escolhe. Depois da primeira assinatura, não muda mais.</p>
    ${op('perfil', p.perfil, 'Perfil do público', 'Cor ou raça, idade e gênero, como no modelo da SEMA. Ao lado do nome, só de quem autorizar. Em reunião interna, pode desligar.')}${op('imagem', p.imagem, 'Uso de imagem', 'Cada pessoa autoriza ou não o uso de fotos e vídeos em que aparece.')}`, 'Salvar'), v = id => j.el.querySelector('#tr-p-' + id).checked
  _trEnviar(d, j, () => tfRpc('presenca_perguntas', { p_tarefa: d.id, p_perfil: v('perfil'), p_imagem: v('imagem') }), 'Salvo.')
}
function trCorrigir(d, a) {
  const op = (v, texto) => `<label class="imt-check tr-op"><input type="radio" name="tr-c" value="${v}"${v === 'tirar' ? ' checked' : ''}> ${texto}</label>`, j = TF.tela.formulario(`Corrigir: ${a.nome}`, `<div role="radiogroup" aria-label="O que fazer">${op('tirar', 'Tirar da lista (nome errado ou repetido)')}${a.compartilha === 'sim' ? op('compartilhar', 'A pessoa retirou a autorização de compartilhar os dados') : ''}${a.imagem === 'sim' ? op('imagem', 'A pessoa retirou a autorização de uso de imagem') : ''}</div>
    ${imtRot('tr-motivo', 'Motivo')}<input id="tr-motivo" class="form-control" maxlength="300">`, 'Salvar', true)
  _trEnviar(d, j, () => tfRpc('presenca_corrigir', { p_assinatura: a.id, p_acao: j.el.querySelector('[name=tr-c]:checked').value, p_motivo: j.el.querySelector('#tr-motivo').value }), 'Salvo.')
}

// ── Agenda: reuniões e prazos do mês, com os filtros da lista ───────
function tfIrMes(n) { TF.mes = n ? tarMesVizinho(TF.mes, n) : imtDia().slice(0, 7); tfAgenda() }
function tfAgenda() {
  const el = document.getElementById('tf-agenda')
  if (!el || el.hidden || !TF.apoio) return
  const hoje = imtDia(), f = { ...TF.tela.filtro, eu: TF.eu, todas: true }, tudo = TF.lista.filter(d => d.prazo && d.situacao !== 'cancelada' && !(tarEncerrada(d) && !tarReuniao(d))), l = imtFiltrar(tarDef(imtDia), tudo, f)
  TF.mes = TF.mes || hoje.slice(0, 7)
  const dias = tarMes(TF.mes, l), item = d => `<button type="button" class="tf-dia-item${tarReuniao(d) ? ' reuniao' : ''}${tarFaixa(d, hoje) === 'venceu' && !tarReuniao(d) ? ' venceu' : ''}" data-tf-abrir="${esc(d.id)}">${tarReuniao(d) ? `<b>${tarHora(d.reuniao.hora)}</b> ` : '<span class="imt-so-leitor">Prazo: </span>'}${esc(d.titulo)}</button>`
  const foco = document.activeElement && document.activeElement.dataset.n
  el.innerHTML = `<div class="tf-quadro-topo"><div class="tf-mes"><button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="-1" aria-label="Mês anterior">${bico('chevron-left')}</button><h3 aria-live="polite">${tarMaiuscula(tarMesNome(TF.mes))}</h3><button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="1" aria-label="Próximo mês">${bico('chevron-right')}</button>
      ${TF.mes === hoje.slice(0, 7) ? '' : '<button type="button" class="btn btn-sm btn-secondary" data-tf="mes" data-n="0">Hoje</button>'}</div>
      ${l.length === tudo.length ? '' : '<button type="button" class="btn btn-sm btn-secondary" data-tf="limpar">Limpar filtros</button>'}${TF.apoio.cria ? `<div class="tf-novos">${tfBotoesNovos()}</div>` : ''}</div>
    <div class="tf-agenda"><div class="tf-semana" aria-hidden="true">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div>
      <ol>${dias.map(x => `<li class="${x.fora ? 'fora' : ''}${x.dia === hoje ? ' hoje' : ''}${x.itens.length ? '' : ' vazio'}"><p class="tf-dia"><span class="tf-dia-sem">${tarSemana(x.dia)}, </span>${+x.dia.slice(8)}${x.dia === hoje ? ' <span>hoje</span>' : ''}</p>${x.itens.map(item).join('')}</li>`).join('')}</ol></div>
    ${dias.some(x => !x.fora && x.itens.length) ? '' : '<p class="imt-nota tf-agenda-vazia">Nenhuma reunião ou prazo neste mês.</p>'}`
  if (foco) { const b = el.querySelector(`[data-n="${foco}"]`); if (b) b.focus() }
}
