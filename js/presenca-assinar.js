// Lista de presença — a página que o QR da reunião abre, sem conta (migration 451). Prefixo pr. Depois de js/pagina-qr.js.
// Nada fica guardado no aparelho: ele pode ser emprestado para outra pessoa assinar em seguida.

const PR = { token: new URLSearchParams(location.search).get('l') || '', lista: null }
// Os mesmos valores e nomes de TR_PERFIL (js/tarefas-reuniao.js)
const PR_PERFIL = {
  sexo: ['Sexo', { mulher: 'Mulher', homem: 'Homem', outro: 'Outro', nao_disse: 'Prefiro não dizer' }],
  raca: ['Cor ou raça', { branca: 'Branca', preta: 'Preta', parda: 'Parda', amarela: 'Amarela', indigena: 'Indígena', nao_disse: 'Prefiro não dizer' }],
  idade: ['Idade', { ate_17: 'Até 17 anos', '18_29': '18 a 29', '30_44': '30 a 44', '45_59': '45 a 59', '60_mais': '60 ou mais', nao_disse: 'Prefiro não dizer' }],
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

const prCampo = (id, rotulo, mais, opcional) => `<label class="pr-campo"><span>${rotulo}${opcional ? ' (opcional)' : ''}</span><input id="pr-${id}" type="text" maxlength="120" ${mais}></label>`
function prForm() {
  const l = PR.lista
  prEl.innerHTML = `<form class="pr-cartao" novalidate><h1 tabindex="-1">${prEsc(l.titulo)}</h1><p>${prEsc(l.quando)}${l.local ? `<br>${prEsc(l.local)}` : ''}</p>
    ${prCampo('nome', 'Seu nome e sobrenome', 'autocomplete="name" autocapitalize="words"')}${prCampo('de_onde', 'De onde você é', 'autocomplete="organization" placeholder="Setor, instituição ou comunidade"')}${prCampo('contato', 'Telefone ou e-mail', 'autocomplete="off"', true)}
    ${l.imagem ? `<fieldset class="pr-grupo"><legend>Uso da sua imagem</legend><details><summary>Ler o termo</summary><p>${prEsc(l.termo.texto)}</p></details>
      <label class="pr-marca"><input type="radio" name="imagem" value="true"> Autorizo o uso da minha imagem</label><label class="pr-marca"><input type="radio" name="imagem" value="false"> Não autorizo</label></fieldset>` : ''}
    ${l.perfil ? `<fieldset class="pr-grupo"><legend>Sobre você</legend><p class="pr-dica">Estas três respostas não ficam ligadas ao seu nome. Só aparecem somadas às das outras pessoas.</p>
      ${Object.entries(PR_PERFIL).map(([k, [rotulo, nomes]]) => `<label class="pr-campo"><span>${rotulo}</span><select id="pr-${k}"><option value="">Escolher…</option>${Object.entries(nomes).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`).join('')}</fieldset>` : ''}
    <p class="pr-erro" role="alert" id="pr-erro"></p><button type="submit" class="btn btn-primary">Assinar presença</button>
    <p class="pr-dica pr-aviso">Seu nome e de onde você é ficam no registro da reunião. O contato, só quem organiza e a chefia do setor veem.</p></form>`
  scrollTo(0, 0)
  prEl.querySelector('h1').focus({ preventScroll: true })
}

async function prAssinar(b) {
  const l = PR.lista, v = id => { const e = document.getElementById('pr-' + id); return e ? e.value.trim() : '' }, erro = t => { document.getElementById('pr-erro').textContent = t }
  const falta = [[!/\S{2,}\s+\S/.test(v('nome')), 'nome', 'Escreva seu nome e sobrenome.'], [v('de_onde').length < 2, 'de_onde', 'Diga de onde você é: setor, instituição ou comunidade.'], [l.imagem && !prEl.querySelector('[name=imagem]:checked'), '', 'Diga se autoriza ou não o uso da sua imagem.'],
    ...(l.perfil ? Object.entries(PR_PERFIL).map(([k, [r]]) => [!v(k), k, `Falta responder: ${r.toLowerCase()}. Pode escolher “Prefiro não dizer”.`]) : [])].find(x => x[0])
  if (falta) { erro(falta[2]); (falta[1] ? document.getElementById('pr-' + falta[1]) : prEl.querySelector('[name=imagem]')).focus(); return }
  b.disabled = true; b.textContent = 'Enviando…'; erro('')
  try {
    await prApi('rpc/presenca_publica_assinar', { p_token: PR.token, p_dados: { nome: v('nome'), de_onde: v('de_onde'), contato: v('contato'),
      ...(l.imagem ? { imagem: prEl.querySelector('[name=imagem]:checked').value, termo: l.termo.versao } : {}), ...(l.perfil ? { sexo: v('sexo'), raca: v('raca'), idade: v('idade') } : {}) } })
    prFim('Presença registrada', 'Obrigado por participar. Pode fechar esta página ou emprestar o aparelho para outra pessoa assinar.', 'Assinar por outra pessoa')
  } catch (e) {
    if (e.dica === 'fechada') return prAbrir()
    b.disabled = false; b.textContent = 'Assinar presença'
    erro(e.doBanco ? e.message.replace(/^tarefa:\s*/, '') : 'Sem conexão agora. O que você escreveu continua aqui: tente de novo.')
  }
}

prEl.addEventListener('submit', ev => { ev.preventDefault(); prAssinar(ev.target.querySelector('[type=submit]')) })
prEl.addEventListener('click', ev => { if (ev.target.closest('[data-de-novo]')) prAbrir() })
prAbrir()
