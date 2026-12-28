// Pulso da Equipe — a página que o QR abre, sem conta (migration 447). Prefixo pr.
// Uma pergunta por vez, com o toque já passando para a próxima. As respostas ficam só na memória da página até o envio:
// nada delas é guardado no aparelho. O que fica é um número sorteado, para este aparelho não responder duas vezes.
// Sem supabase-js e sem registro de uso: a página pede ao banco só as duas funções pulso_publico_*.

const PR = { token: new URLSearchParams(location.search).get('c') || '', ciclo: null, passos: [], i: 0, setor: null, resp: {}, passar: 0 }
const PR_ESCALA = ['Discordo totalmente', 'Discordo', 'Nem concordo nem discordo', 'Concordo', 'Concordo totalmente']
const prEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const prEl = document.getElementById('pr')

const PR_APARELHO = (() => {
  const novo = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
  try {
    let a = localStorage.getItem('siguc_pulso_aparelho')
    if (!a) localStorage.setItem('siguc_pulso_aparelho', a = novo())
    return a
  } catch (_) { return novo() }   // navegação privada
})()

async function prApi(caminho, corpo) {
  const { supabaseUrl, supabaseKey } = await loadEnv()
  const r = await fetch(supabaseUrl + '/rest/v1/' + caminho, { method: corpo ? 'POST' : 'GET', headers: { apikey: supabaseKey, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) })
  const d = await r.json()
  if (!r.ok) throw Object.assign(new Error(d.message || 'erro'), { dica: d.hint, doBanco: !!d.code })
  return d
}

async function prAbrir() {
  prEl.innerHTML = '<p class="pr-centro" role="status">Carregando…</p>'
  try { PR.ciclo = await prApi('rpc/pulso_publico_ciclo', { p_token: PR.token, p_aparelho: PR_APARELHO }) }
  catch (_) { return prFim('Sem conexão', 'Confira a internet do celular e tente de novo.', 'Tentar de novo') }
  const c = PR.ciclo
  if (!c.encontrado) return prFim('Questionário não encontrado', 'Aponte a câmera para o QR Code outra vez. Se continuar assim, avise quem está aplicando.')
  if (!c.aberto) return prFim('Este questionário já foi encerrado', 'Não dá mais para responder.')
  if (c.ja_respondeu) return prFim('Este aparelho já respondeu', 'Cada aparelho responde uma vez. Obrigado por participar!')
  PR.passos = [...(c.setores.length ? [{ tipo: 'setor' }] : []), ...c.perguntas]
  prEl.innerHTML = `<section class="pr-cartao"><h1 tabindex="-1">${prEsc(c.titulo)}</h1>
    <p>São ${PR.passos.length} toques, cerca de 2 minutos.</p>
    <ul class="pr-promessas"><li>Ninguém fica sabendo quem respondeu: não guardamos nome, dia nem hora.</li>
      <li>O resultado só aparece com 5 respostas ou mais, com todas juntas.</li>
      <li>Quem vê o resultado: ${c.do_setor ? `o setor que criou o questionário (${prEsc(c.do_setor.nome)}), quem ele convidar` : 'quem criou o questionário, quem essa pessoa convidar'} e a administração do Sigabio.</li><li>Nos comentários, evite escrever nomes.</li></ul>
    <button type="button" class="btn btn-primary" data-ir="0">Começar</button></section>`
}

function prFim(titulo, texto, botao) {
  prEl.innerHTML = `<section class="pr-cartao pr-fim"><h1 tabindex="-1">${prEsc(titulo)}</h1><p>${prEsc(texto)}</p>${botao ? `<button type="button" class="btn btn-primary" data-de-novo>${prEsc(botao)}</button>` : ''}</section>`
  prEl.querySelector('h1').focus()
}

const prOpcao = (valor, rotulo, atual, classe = '') => `<button type="button" class="pr-op ${classe}" data-valor="${prEsc(valor)}" aria-pressed="${String(atual ?? '') === String(valor)}">${rotulo}</button>`

function prMostrar(i) {
  PR.i = i
  const p = PR.passos[i], n = PR.passos.length, ultimo = i === n - 1, v = p.tipo === 'setor' ? PR.setor : PR.resp[p.chave]
  const livre = p.tipo !== 'setor' && !p.obrigatoria
  let titulo = p.texto, corpo
  if (p.tipo === 'setor') {
    titulo = 'Em qual setor você trabalha?'
    corpo = `<p class="pr-dica">Setor com menos de 5 respostas aparece junto com outros.</p><div class="pr-ops">${PR.ciclo.setores.map(s => prOpcao(s.chave, `${prEsc(s.nome)}${s.chave[0] === '_' || s.chave === s.nome ? '' : ` <small>${prEsc(s.chave)}</small>`}`, v)).join('')}</div>`
  } else if (p.tipo === 'escala') corpo = `<div class="pr-ops">${PR_ESCALA.map((t, k) => prOpcao(k + 1, t, v)).join('')}</div>`
  else if (p.tipo === 'escolha') corpo = `<div class="pr-ops">${p.opcoes.map((t, k) => prOpcao(k, prEsc(t), v)).join('')}</div>`
  else if (p.tipo === 'nps') corpo = `<div class="pr-notas">${Array.from({ length: 11 }, (_, k) => prOpcao(k, k, v, 'nota')).join('')}</div><p class="pr-pontas"><span>0 = de jeito nenhum</span><span>10 = com certeza</span></p>`
  else corpo = `<label class="pr-texto"><span>${livre ? 'Se quiser, escreva aqui' : 'Escreva aqui'}</span><textarea id="pr-texto" rows="5" maxlength="1000">${prEsc(v)}</textarea></label>`
  prEl.innerHTML = `<div class="pr-passo"><span>${i + 1} de ${n}</span><progress max="${n}" value="${i + 1}" aria-label="Andamento"></progress></div>
    <section class="pr-cartao"><h1 tabindex="-1">${prEsc(titulo)}</h1>${corpo}<p class="pr-erro" role="alert" id="pr-erro"></p>
    <div class="pr-pe"><button type="button" class="btn btn-secondary" data-ir="${i - 1}"${i ? '' : ' hidden'}>Voltar</button>
      <button type="button" class="btn btn-primary" ${ultimo ? 'data-enviar' : 'data-seguir'}>${ultimo ? 'Enviar respostas' : livre && v === undefined && p.tipo !== 'texto' ? 'Pular' : 'Seguinte'}</button></div></section>`
  scrollTo(0, 0)
  prEl.querySelector('h1').focus({ preventScroll: true })
}
const prErro = t => { document.getElementById('pr-erro').textContent = t }

function prAnotar() {
  const campo = document.getElementById('pr-texto')
  if (!campo) return
  const k = PR.passos[PR.i].chave, t = campo.value.trim()
  if (t) PR.resp[k] = t; else delete PR.resp[k]
}
function prConferir() {
  const p = PR.passos[PR.i], campo = document.getElementById('pr-texto')
  prAnotar()
  if (p.tipo === 'setor' ? PR.setor : !p.obrigatoria || PR.resp[p.chave] !== undefined) return true
  prErro(campo ? 'Escreva a sua resposta.' : 'Escolha uma opção.')
  return false
}

async function prEnviar(b) {
  b.disabled = true; b.textContent = 'Enviando…'; prErro('')
  try {
    await prApi('rpc/pulso_publico_responder', { p_token: PR.token, p_aparelho: PR_APARELHO, p_setor: PR.setor, p_respostas: PR.resp })
    PR.passos = []; PR.resp = {}; PR.setor = null
    prFim('Resposta enviada', 'Obrigado! O resultado sai quando o questionário terminar, com todas as respostas juntas. Pode fechar esta página.')
  } catch (e) {
    if (e.dica === 'encerrado') return prFim('Este questionário já foi encerrado', 'A sua resposta não chegou a tempo.')
    if (e.dica === 'ja_respondeu') return prFim('Este aparelho já respondeu', 'Cada aparelho responde uma vez. Obrigado por participar!')
    b.disabled = false; b.textContent = 'Enviar respostas'
    prErro(e.doBanco ? e.message.replace(/^pulso:\s*/, '') : 'Sem conexão agora. Suas respostas continuam aqui: tente enviar de novo.')
  }
}

prEl.addEventListener('click', ev => {
  const b = ev.target.closest('button')
  if (!b) return
  clearTimeout(PR.passar)
  if (b.dataset.valor !== undefined) {
    const p = PR.passos[PR.i]
    if (p.tipo === 'setor') PR.setor = b.dataset.valor; else PR.resp[p.chave] = +b.dataset.valor
    prEl.querySelectorAll('.pr-op').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
    prErro('')
    // um instante para a pessoa ver o que marcou
    if (PR.i < PR.passos.length - 1) PR.passar = setTimeout(() => prMostrar(PR.i + 1), 260)
  } else if (b.dataset.ir !== undefined) { prAnotar(); prMostrar(+b.dataset.ir) }
  else if (b.dataset.seguir !== undefined) { if (prConferir()) prMostrar(PR.i + 1) }
  else if (b.dataset.enviar !== undefined) { if (prConferir()) prEnviar(b) }
  else if (b.dataset.deNovo !== undefined) prAbrir()
})

prAbrir()
// Logos de Configurações › Logos. Sem elas a página funciona igual.
prApi('config_sistema?select=dados&id=eq.1').then(d => logosJustas(d[0]?.dados?.logos)).then(l => {
  const e = document.getElementById('pr-logos')
  if (l.length) { e.innerHTML = l.map(x => `<img src="${prEsc(x.src)}" alt="${prEsc(x.nome)}">`).join(''); e.hidden = false }
}).catch(() => {})
