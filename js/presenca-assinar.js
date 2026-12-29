// Lista de presença — a página que o QR da reunião abre, sem conta (migrations 451, 457 e 458), com os campos do modelo de papel da SEMA. Prefixo pr. Depois de js/pagina-qr.js.
// Nada fica guardado no aparelho: ele pode ser emprestado para outra pessoa assinar em seguida.

const PR = { token: new URLSearchParams(location.search).get('l') || '', lista: null }
// Os mesmos valores e nomes de TR_PERFIL (js/tarefas-reuniao.js)
const PR_PERFIL = {
  raca: ['Cor ou raça', { branca: 'Branca', preta: 'Preta', parda: 'Parda', indigena: 'Indígena', amarela: 'Amarela', nao_disse: 'Prefiro não dizer' }],
  idade: ['Idade', { menos_18: 'Menos de 18', '18_29': '18 a 29', '30_50': '30 a 50', mais_50: 'Mais de 50', nao_disse: 'Prefiro não dizer' }],
  genero: ['Gênero', { mulher_cis: 'Mulher cis', mulher_trans: 'Mulher trans', homem_cis: 'Homem cis', homem_trans: 'Homem trans', outro: 'Outro', nao_disse: 'Prefiro não dizer' }],
}

async function prAbrir() {
  prEl.innerHTML = '<p class="pr-centro" role="status">Carregando…</p>'
  try { PR.lista = await prApi('rpc/presenca_publica', { p_token: PR.token }) }
  catch (_) { return prFim('Sem conexão', 'Confira a internet do celular e tente de novo.', 'Tentar de novo') }
  const l = PR.lista
  if (l.estado === 'nao_achou') return prFim('Lista não encontrada', 'Aponte a câmera para o QR Code outra vez. Se continuar assim, avise quem está organizando.')
  if (l.estado === 'antes') return prFim('A lista ainda não abriu', `Reunião: ${l.titulo}, ${l.quando}. A lista abre às ${l.abre}, 15 minutos antes.`, 'Ver de novo')
  if (l.estado !== 'aberta') return prFim('A lista já foi encerrada', 'Se você participou, avise quem organizou a reunião: essa pessoa pode incluir o seu nome.')
  prForm()
}

const prCampo = (id, rotulo, mais, opcional) => `<label class="pr-campo"><span>${rotulo}${opcional ? ' (se tiver)' : ''}</span><input id="pr-${id}" maxlength="120" ${mais}></label>`
const prEscolha = (nome, titulo, opcoes, dica = '') => `<fieldset class="pr-grupo"><legend>${titulo}</legend>${dica}<div class="pr-chips">${Object.entries(opcoes).map(([v, n]) => `<label><input type="radio" name="${nome}" value="${v}"><span>${n}</span></label>`).join('')}</div></fieldset>`
const PR_SIM_NAO = { true: 'Sim', false: 'Não' }
const prTermo = (rotulo, t) => `<details><summary>${rotulo}</summary><p>${prEsc(t.texto)}</p></details>`
const prMarcado = nome => (prEl.querySelector(`[name=${nome}]:checked`) || {}).value || ''
const prMenor = () => prMarcado('idade') === 'menos_18'   // menor de idade não autoriza sozinho: o banco grava "não"

function prForm() {
  const l = PR.lista
  prEl.innerHTML = `<form class="pr-cartao" novalidate><h1 tabindex="-1">${prEsc(l.titulo)}</h1><p>${prEsc(l.quando)}${l.local ? `<br>${prEsc(l.local)}` : ''}</p>
    ${prCampo('nome', 'Seu nome e sobrenome', 'type="text" autocomplete="name" autocapitalize="words"')}${prCampo('de_onde', 'Lotação', 'type="text" autocomplete="organization" list="pr-lugares" placeholder="Setor, instituição ou comunidade"')}
    <datalist id="pr-lugares">${(l.lotacoes || []).map(([v, nome]) => `<option value="${prEsc(v)}">${prEsc(nome)}</option>`).join('')}</datalist>
    ${prCampo('email', 'E-mail', 'type="email" inputmode="email" autocomplete="email"', true)}${prCampo('telefone', 'Telefone', 'type="tel" inputmode="tel" autocomplete="tel" placeholder="Com o DDD"', true)}
    ${l.perfil ? Object.entries(PR_PERFIL).map(([k, [rotulo, nomes]]) => prEscolha(k, rotulo, nomes, k === 'genero' ? '<p class="pr-dica">Cis é quem se identifica com o gênero designado ao nascer.</p>' : '')).join('') : ''}
    <div id="pr-autoriza">${prEscolha('compartilha', 'Autoriza compartilhar os seus dados?', PR_SIM_NAO, prTermo('Ler com quem e para quê', l.autorizacao))}
      <p class="pr-dica pr-nao">Com “Não”, a sua presença vale do mesmo jeito${l.perfil ? ', e a cor, a idade e o gênero não ficam ligados ao seu nome' : ''}.</p>
      ${l.imagem ? prEscolha('imagem', 'Autoriza o uso da sua imagem?', PR_SIM_NAO, prTermo('Ler o termo', l.termo)) : ''}</div>
    ${l.perfil ? '<p class="pr-dica pr-nao" id="pr-menor" hidden>Menor de idade não autoriza sozinho. Sua presença vale, e a cor, a idade e o gênero não ficam ligados ao seu nome.</p>' : ''}
    <p class="pr-erro" role="alert" id="pr-erro"></p><button type="submit" class="btn btn-primary">Assinar presença</button>
    <p class="pr-dica pr-aviso">Seu nome e a lotação ficam no registro da reunião. E-mail e telefone, só quem organiza e a chefia do setor veem. Para fora da SEMA, só vão se você autorizar.</p></form>`
  scrollTo(0, 0)
  prEl.querySelector('h1').focus({ preventScroll: true })
}

async function prAssinar(b) {
  const l = PR.lista, v = id => document.getElementById('pr-' + id).value.trim(), erro = t => { document.getElementById('pr-erro').textContent = t }, menor = prMenor()
  const falta = [[!/\S{2,}\s+\S/.test(v('nome')), 'nome', 'Escreva seu nome e sobrenome.'], [v('de_onde').length < 2, 'de_onde', 'Escreva a sua lotação: setor, instituição ou comunidade.'],
    [v('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email')), 'email', 'Confira o e-mail. Se não tem, deixe em branco.'], [v('telefone') && !/^(\D*\d){8,13}\D*$/.test(v('telefone')), 'telefone', 'Confira o telefone, com o DDD. Se não tem, deixe em branco.'],
    ...(l.perfil ? Object.entries(PR_PERFIL).map(([k, [r]]) => [!prMarcado(k), '=' + k, `Falta responder: ${r.toLowerCase()}. Pode marcar “Prefiro não dizer”.`]) : []),
    [!menor && !prMarcado('compartilha'), '=compartilha', 'Diga se autoriza ou não compartilhar os seus dados.'], [l.imagem && !menor && !prMarcado('imagem'), '=imagem', 'Diga se autoriza ou não o uso da sua imagem.']].find(x => x[0])
  if (falta) { erro(falta[2]); (falta[1][0] === '=' ? prEl.querySelector(`[name=${falta[1].slice(1)}]`) : document.getElementById('pr-' + falta[1])).focus(); return }
  b.disabled = true; b.textContent = 'Enviando…'; erro('')
  try {
    await prApi('rpc/presenca_publica_assinar', { p_token: PR.token, p_dados: { nome: v('nome'), de_onde: v('de_onde'), email: v('email'), telefone: v('telefone'),
      ...(l.perfil ? { raca: prMarcado('raca'), idade: prMarcado('idade'), genero: prMarcado('genero') } : {}),
      ...(menor ? {} : { compartilha: prMarcado('compartilha'), autorizacao: l.autorizacao.versao, ...(l.imagem ? { imagem: prMarcado('imagem'), termo: l.termo.versao } : {}) }) } })
    prFim('Presença registrada', 'Obrigado por participar. Pode fechar esta página ou emprestar o aparelho para outra pessoa assinar.', 'Assinar por outra pessoa')
  } catch (e) {
    if (e.dica === 'fechada') return prAbrir()
    b.disabled = false; b.textContent = 'Assinar presença'
    erro(e.doBanco ? e.message.replace(/^tarefa:\s*/, '') : 'Sem conexão agora. O que você escreveu continua aqui: tente de novo.')
  }
}

prEl.addEventListener('change', ev => { if (ev.target.name === 'idade') { document.getElementById('pr-autoriza').hidden = prMenor(); document.getElementById('pr-menor').hidden = !prMenor() } })
prEl.addEventListener('submit', ev => { ev.preventDefault(); prAssinar(ev.target.querySelector('[type=submit]')) })
prEl.addEventListener('click', ev => { if (ev.target.closest('[data-de-novo]')) prAbrir() })
prAbrir()
