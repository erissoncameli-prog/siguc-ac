// ── Pesquisa em campo: as minhas pesquisas, a situação de cada uma e a equipe ──
// Carregado antes de js/pesquisa-campo.js, de onde vêm o banco do aparelho, a fila e as telas. Regra no banco: migration 455.
// Cada pessoa recebe só as pesquisas de que participa. agoraDe() diz de quem é a vez e o que fazer; a tela só desenha.
// A vez do pesquisador antes e depois do campo vem de psqVezPesquisador (js/pesquisa-regras.js), a mesma do portal.
const primeiroNome = n => String(n || '').trim().split(/\s+/)[0]
// pacote guardado por uma versão anterior do app: só tinha pesquisas em campo, do responsável
function arrumarPacote(k) {
  if (!k) return null
  return { ...k, confere: k.confere ?? !!k.confiro?.length, tem_cpf: k.tem_cpf ?? true, minhas: (k.minhas || []).map(p => ({ papel: 'responsavel', etapa: 'em_campo', equipe: [], ...p })) }
}
const SEMA_FAZ = {
  'Conferir os documentos': 'Está conferindo os documentos.', 'Conferir os documentos novos': 'Está conferindo os documentos novos.',
  'Dar o parecer da UC': 'Falta o parecer da UC.', 'Dar o parecer da biodiversidade': 'Falta o parecer da biodiversidade.',
  'Decidir o pedido': 'A Diretoria vai decidir.', 'Conferir o termo e emitir a autorização': 'Está conferindo o termo para emitir a autorização.',
  'Avaliar o relatório entregue': 'Está avaliando o relatório.', 'Encerrar a pesquisa': 'Os relatórios foram aprovados. Falta encerrar.',
}
const RESP_FAZ = { complemento: 'responder o que a SEMA pediu', manifestar: 'responder à negativa da SEMA', termo: 'enviar o Termo de Compromisso assinado por toda a equipe', relatorios: 'entregar os relatórios' }
const credMinha = p => (p.campo?.credenciais || []).find(c => c.minha && c.situacao !== 'cancelada')
// As idas que interessam a quem abriu: as da pessoa, se ela é da equipe; todas, se é o responsável
function idasDe(p) {
  const c = p.papel === 'equipe' && credMinha(p)
  return (p.campo?.idas || []).filter(i => p.papel !== 'equipe' || (c && i.participantes.includes(c.id))).sort((a, b) => a.inicio.localeCompare(b.inicio))
}
// de: voce | resp | sema | certo | parado | fim. m = entradas e saídas ainda na fila deste aparelho.
function agoraDe(p, { m = {}, corrigir = 0 } = {}) {
  const eq = p.papel === 'equipe', quem = primeiroNome(p.responsavel) || 'o responsável'
  if (p.etapa === 'encerrada' || p.etapa === 'arquivada') return { de: 'fim', titulo: p.etapa === 'encerrada' ? 'Pesquisa encerrada' : PSQ_RESULTADO[p.resultado] || 'Pedido arquivado' }
  const v = psqVezPesquisador({ pesquisa: p, exigidos: p.exigidos, relatorios: p.relatorios })
  if (v && v.acao !== 'campo') return eq ? { de: 'resp', titulo: `A vez é de ${quem}`, texto: `Precisa ${RESP_FAZ[v.acao]}.`, prazo: v.prazo } : { de: 'voce', titulo: v.titulo, texto: v.texto, prazo: v.prazo, portal: true }
  if (p.etapa !== 'em_campo') return { de: 'sema', titulo: 'A vez é da SEMA', texto: (p.sema || []).map(t => SEMA_FAZ[t]).filter(Boolean).join(' ') || 'Não é preciso fazer nada agora.', prazoSema: p.prazo_etapa }
  if (p.suspensa) return { de: 'parado', titulo: 'Autorização suspensa', texto: 'Não vá a campo. Fale com a SEMA.' }
  if (p.validade && psqDias(p.validade) < 0) return { de: 'parado', titulo: 'Autorização vencida', texto: `Venceu em ${psqData(p.validade)}. Não vá a campo.` }
  if (eq && p.equipe.some(e => e.eu && !e.aceita)) return { de: 'sema', titulo: 'Falta a SEMA aceitar você na equipe', texto: 'Depois disso, a sua credencial aparece aqui.' }
  const idas = idasDe(p), abertas = idas.filter(i => i.situacao === 'confirmada' && !i.saida_em && !m[i.id + 'saida'])
  const la = abertas.find(i => i.entrada_em || m[i.id + 'entrada'])
  if (la) return { de: 'voce', na_uc: true, ida: la.id, titulo: 'Vocês estão na UC', texto: `${la.local}. Registre a saída quando forem embora.` }
  const hoje = abertas.find(i => psqDias(i.inicio) <= 0 && psqDias(i.fim) >= 0)
  if (hoje) return { de: 'voce', ida: hoje.id, titulo: 'A ida a campo é hoje', texto: `${hoje.local}. Registre a entrada quando chegar.` }
  if (corrigir) return { de: 'voce', coletas: true, titulo: corrigir === 1 ? 'Corrija 1 coleta' : `Corrija ${corrigir} coletas`, texto: 'O motivo está na lista.' }
  const falta = idas.find(i => i.situacao === 'falta_termo')
  if (falta) return eq ? { de: 'resp', titulo: `A vez é de ${quem}`, texto: 'Precisa enviar o Termo de Assunção de Riscos da próxima ida.' } : { de: 'voce', portal: true, titulo: 'Falta o Termo de Assunção de Riscos', texto: falta.resposta || 'A UC pediu o termo para confirmar a ida.' }
  const rel = (p.relatorios || []).find(r => r.status === 'exigencia' || (r.status === 'pendente' && r.prazo && psqDias(r.prazo) <= 15))
  if (rel) return eq ? { de: 'resp', titulo: `A vez é de ${quem}`, texto: 'Precisa entregar um relatório.', prazo: rel.prazo } : { de: 'voce', portal: true, titulo: 'Entregue o ' + (PSQ_REL[rel.tipo] || 'relatório').toLowerCase(), texto: rel.observacoes || '', prazo: rel.prazo }
  const vem = abertas.find(i => psqDias(i.inicio) > 0)
  if (vem) return { de: 'certo', titulo: `Ida confirmada: ${psqData(vem.inicio)} a ${psqData(vem.fim)}`, texto: `${vem.local}. Atualize o app antes de sair.` }
  if (idas.some(i => i.situacao === 'pedida')) return { de: 'sema', titulo: 'A UC vai responder sobre a ida', texto: 'A resposta aparece aqui.' }
  const pri = p.campo?.primeira_ida
  return eq ? { de: 'resp', titulo: 'Nenhuma ida marcada para você', texto: `${primeiroNome(p.responsavel) || 'O responsável'} avisa a SEMA antes de cada ida.` }
    : { de: 'voce', portal: true, titulo: 'Avise a próxima ida a campo', texto: 'O aviso é feito no portal, antes da viagem.' + (pri && psqDias(pri) >= 0 ? ` A primeira data possível é ${psqData(pri)}.` : '') }
}
const PESO = { voce: 1, parado: 1, resp: 2, certo: 2, sema: 3, fim: 9 }, pesoDe = a => a.ida ? 0 : PESO[a.de]

function passosHTML(p) {
  const e = PSQ_ETAPAS[p.etapa] || {}, n = e.passo || 0
  return n ? `<div class="pq-passos" role="img" aria-label="Etapa ${n} de ${PSQ_PASSOS.length}: ${PSQ_PASSOS[n - 1]}">${PSQ_PASSOS.map((_, i) => `<i class="${i + 1 < n ? 'feito' : i + 1 === n ? 'atual' : ''}"></i>`).join('')}</div>
    <p class="card-sub"><b>${PSQ_PASSOS[n - 1]}</b>, etapa ${n} de ${PSQ_PASSOS.length}</p>` : ''
}
const linkPortal = p => p.acompanhar ? `<a class="btn" data-portal href="/pages/pesquisa-status.html?token=${encodeURIComponent(p.acompanhar)}" target="_blank" rel="noopener" data-icon="link">Abrir no portal</a>` : ''
function agoraHTML(p, a) {
  if (a.de === 'fim') return ''
  const px = psqPrazo(a.prazo), i = a.ida && p.campo.idas.find(x => x.id === a.ida)
  const bt = i ? (a.na_uc ? btn('saida', i.id, 'Saímos da UC', 'logout') : btn('entrada', i.id, 'Entramos na UC', 'pin')) : a.coletas ? btn('coletas', p.id, 'Ver as coletas', 'list') : a.portal ? linkPortal(p) : ''
  return `<div class="pq-agora ${a.de}"><p class="pq-agora-t">${esc(a.titulo)}</p>${a.texto ? `<p>${esc(a.texto)}</p>` : ''}${px ? `<p><b>Prazo: ${psqData(a.prazo)}, ${px.txt}</b></p>` : ''}${a.prazoSema ? `<p>Prazo da SEMA: ${psqData(a.prazoSema)}</p>` : ''}${bt}</div>`
}
function cartaoHTML({ p, a, col, m }) {
  const campo = ['em_campo', 'relatorios'].includes(p.etapa) && p.campo, eq = p.papel === 'equipe', cred = campo && (p.campo.credenciais || []).some(c => c.token && c.situacao !== 'cancelada')
  const registra = campo && p.coleta && (!eq || p.equipe.some(e => e.eu && e.aceita)), idas = campo ? idasDe(p).filter(i => i.id !== a.ida && i.situacao === 'confirmada' && !i.saida_em && psqDias(i.fim) >= -7) : []
  return `<article class="card" data-pesq="${esc(p.id)}"><p class="pq-tit">${esc(p.titulo)}</p><p class="card-sub">${esc(p.uc)}${eq ? ` · responsável: ${esc(p.responsavel)}` : ''}</p>${passosHTML(p)}${agoraHTML(p, a)}
    <div class="btn-linha">${registra && a.na_uc ? btn('coleta', p.id, 'Nova coleta', 'edit', true) : ''}${cred ? btn('credencial', p.id, eq ? 'Minha credencial' : 'Credencial', 'user', !a.na_uc) : ''}${registra && !a.na_uc ? btn('coleta', p.id, 'Nova coleta', 'edit') : ''}${col.length && !a.coletas ? btn('coletas', p.id, `Ver coletas (${col.length})`, 'list') : ''}${btn('andamento', p.id, 'Andamento', 'clock')}${btn('minha-equipe', p.id, 'Equipe', 'users')}</div>
    ${a.coletas ? '' : coletasAlerta(p, col)}
    ${idas.map(i => { const e = i.entrada_em || m[i.id + 'entrada'], s = m[i.id + 'saida']; return `<div class="pq-ida"><p><b>${psqData(i.inicio)} a ${psqData(i.fim)}</b> · ${esc(i.local)}</p>${s ? `<p>Saída registrada em ${psqDataHora(s)}</p>` : e ? btn('saida', i.id, 'Saímos da UC', 'logout') : psqDias(i.inicio) <= 0 ? btn('entrada', i.id, 'Entramos na UC', 'pin') : '<p class="card-sub">Confirmada pela UC</p>'}</div>` }).join('')}</article>`
}
const VELHO = 'Os dados têm mais de 3 dias. Uma credencial suspensa depois disso ainda aparece como válida.'
const pacoteVelho = k => Date.now() - Date.parse(k.em) > PQ_VELHO_DIAS * 864e5
async function telaHome() {
  const k = App.pacote, m = await marcadas(), l = []
  $('home-ola').textContent = 'Olá, ' + primeiroNome(App.usuario.nome)
  $('home-dados').textContent = k ? 'Dados de ' + psqDataHora(k.em) : 'Ainda sem dados neste aparelho'
  $('home-aviso').innerHTML = !k ? '<p class="faixa faixa-aviso" style="margin-top:12px">Com internet, toque em Atualizar antes de ir a campo.</p>' : pacoteVelho(k) ? `<p class="faixa faixa-aviso" style="margin-top:12px">${VELHO}</p>` : ''
  for (const p of k?.minhas || []) { const col = await coletasDe(p.id), a = agoraDe(p, { m, corrigir: col.filter(c => precisaCorrigir(c) && possoMudar(p, c)).length }); l.push({ p, a, col, m }) }
  l.sort((a, b) => pesoDe(a.a) - pesoDe(b.a))
  const vivas = l.filter(x => x.a.de !== 'fim'), fim = l.filter(x => x.a.de === 'fim')
  $('home-minhas').innerHTML = (vivas.length ? `<h2 class="secao-tit">${vivas.length > 1 ? 'Minhas pesquisas' : 'Minha pesquisa'}</h2>` + vivas.map(cartaoHTML).join('') : k ? '<p class="vazio">Nenhuma pesquisa sua por aqui. Quem é o responsável vê o pedido assim que envia pelo portal. Quem é da equipe entra com o código do responsável.</p>' : '')
    + (fim.length ? `<details class="pq-fechadas"><summary>Encerradas no último ano (${fim.length})</summary>${fim.map(({ p, a }) => `<article class="card"><p class="pq-tit">${esc(p.titulo)}</p><p class="card-sub">${esc(p.uc)} · ${esc(a.titulo)}</p><div class="btn-linha">${btn('andamento', p.id, 'Andamento', 'clock')}</div></article>`).join('')}</details>` : '')
    + (k ? `<div class="btn-linha">${btn('entrar-equipe', '', 'Entrar numa equipe', 'plus')}</div>` : '')
  $('nav-conferir').hidden = !k?.confere
  icones($('tela-home'))
}

// ── Andamento ──
function telaAndamento(pid) {
  const p = minha(pid), n = (PSQ_ETAPAS[p.etapa] || {}).passo || 0, a = agoraDe(p), l = (r, v) => v ? `<div><dt>${r}</dt><dd>${esc(v)}</dd></div>` : ''
  detalhe('Andamento', `<div class="card"><p class="pq-tit">${esc(p.titulo)}</p><p class="card-sub">${esc(p.uc)}</p>${n ? `<ol class="pq-tempo">${PSQ_PASSOS.map((t, i) => `<li class="${i + 1 < n ? 'feito' : i + 1 === n ? 'atual' : ''}"${i + 1 === n ? ' aria-current="step"' : ''}><b>${t}</b>${i + 1 === n ? `<span>${esc([a.titulo, a.texto].filter(Boolean).join('. '))}</span>${a.prazoSema ? `<span>Prazo da SEMA: ${psqData(a.prazoSema)}</span>` : ''}` : ''}</li>`).join('')}</ol>` : `<p class="pq-sit nao">${esc(a.titulo)}</p>`}</div>
    <div class="card"><dl class="pq-dl" style="margin:0">${l('Número do pedido', p.numero)}${l('Autorização', p.aap_numero)}${p.validade ? l('Válida até', psqData(p.validade)) : ''}${p.inicio ? l('Período previsto', `${psqData(p.inicio)} a ${psqData(p.fim)}`) : ''}${l('Tipo', PSQ_TIPOS[p.tipo])}${l('Responsável', p.responsavel)}${p.aap_numero ? l('Coleta', p.coleta ? 'Permitida' + (p.sisbio ? ', licença SISBIO ' + p.sisbio : '') : 'Não permitida') : ''}${l('Condições', p.condicoes)}</dl></div>${p.acompanhar ? `<div class="btn-linha">${linkPortal(p)}</div>` : ''}`)
}

// ── Equipe e convite ──
const comTraco = c => c.slice(0, 4) + '-' + c.slice(4)
// Ação que precisa de resposta na hora: não passa pela fila. O erro já vem pronto para a tela.
async function naHora(fn, args) {
  if (!await temConexao()) throw new Error('Precisa de internet. Tente de novo quando tiver sinal.')
  if (!await sessaoOk()) throw new Error('Saia em Ajustes e entre de novo com a senha.')
  const { data, error } = await chama(() => db.rpc(fn, args), 30000)
  if (error) throw new Error(recusa(error) || 'Não foi possível agora. Tente de novo.')
  return data
}
function telaMinhaEquipe(pid) {
  const p = minha(pid), chefe = p.papel !== 'equipe' && !['encerrada', 'arquivada'].includes(p.etapa), cs = p.campo?.credenciais || [], sit = c => c ? 'credencial ' + PSQ_SIT_CRED[situacao(c, p)].toLowerCase() : ''
  const linha = (nome, sub, bt) => `<div class="card"><p class="pq-tit">${esc(nome)}</p><p class="card-sub" style="margin:0">${sub.filter(Boolean).map(esc).join(' · ')}</p>${bt ? `<div class="btn-linha pq-acoes">${bt}</div>` : ''}</div>`
  detalhe('Equipe', `<div id="eq-lista" data-p="${esc(pid)}"><p class="card-sub">${esc(p.titulo)}</p>${linha(p.responsavel, ['Responsável', sit(cs.find(c => !c.equipe_id))])}
    ${p.equipe.map(e => linha(e.nome + (e.eu ? ' (você)' : ''), [PSQ_FUNCOES[e.funcao] || e.funcao, e.aceita ? sit(cs.find(c => c.equipe_id === e.id && c.situacao !== 'cancelada')) : 'aguarda a SEMA aceitar', chefe ? (e.entrou ? 'já usa o app' : 'ainda não entrou no app') : ''],
      chefe ? (e.entrou ? btn('desligar', e.id, 'Tirar o acesso ao app', 'x') : btn('convidar', e.id, 'Convidar para o app', 'share', true)) : '')).join('')}
    ${chefe ? `<p class="card-sub">${p.equipe.length ? 'Quem entra no app vê a situação desta pesquisa, a própria credencial e as coletas da equipe. Não vê documentos nem pareceres.' : 'Só você nesta pesquisa.'} Para incluir ou tirar alguém da equipe, use o portal.</p>` : ''}</div>`)
}
async function convidar(eid, b) {
  const pid = $('eq-lista').dataset.p, p = minha(pid), volta = btnEspera(b); let c
  try { c = await naHora('pesq_equipe_convidar', { p_equipe: eid }) } catch (e) { return aviso(e.message) } finally { volta() }
  const url = `${location.origin}/pages/pesquisa-campo.html?equipe=${c.codigo}`, cad = location.origin + '/pages/cadastro-pesquisador.html'
  const msg = `Convite para a equipe da pesquisa "${p.titulo}" no app Pesquisa em campo, da SEMA-AC.\n1. Se ainda não tem conta, crie com o seu CPF: ${cad}\n2. Abra ${url} e entre com a conta. Se pedir o código, digite ${comTraco(c.codigo)}.\nO código é só seu e vale até ${psqData(c.expira_em)}.`
  detalhe('Convite', `<div class="card pq-convite"><p class="pq-tit">${esc(c.nome)}</p><div class="pq-qr">${psqQrSvg(url)}</div><p class="pq-cod">${comTraco(c.codigo)}</p><p class="card-sub">Vale uma vez, até ${psqData(c.expira_em)}.</p></div>
    <ol class="pq-lista"><li>${esc(primeiroNome(c.nome))} cria uma conta no portal do pesquisador, com o CPF que está no pedido. Quem já tem conta pula este passo.</li><li>Lê este QR com a câmera do celular, ou abre o app e digita o código em <b>Entrar numa equipe</b>.</li></ol>
    <div class="btn-linha"><button type="button" class="btn btn-prim btn-larg" id="cv-enviar" data-icon="share">${navigator.share ? 'Enviar o convite' : 'Copiar o convite'}</button></div>`, () => telaMinhaEquipe(pid))
  $('cv-enviar').addEventListener('click', async () => {
    if (navigator.share) { try { return await navigator.share({ text: msg }) } catch (e) { if (e.name === 'AbortError') return } }
    try { await navigator.clipboard.writeText(msg); aviso('Convite copiado. Cole na conversa com a pessoa.') } catch (_) { aviso('Não foi possível copiar. Mostre o QR ou dite o código.') }
  })
}
async function desligar(eid, b) {
  if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para tirar'; return }
  const pid = $('eq-lista').dataset.p, volta = btnEspera(b)
  try { await naHora('pesq_equipe_desligar', { p_equipe: eid }) } catch (e) { volta(); return aviso(e.message) }
  aviso('Acesso retirado.'); await baixar(); if ($('eq-lista')) telaMinhaEquipe(pid)
}
async function telaEntrar() {
  const guardado = await cfg('convite') || ''
  detalhe('Entrar numa equipe', `<p>Digite o código que o pesquisador responsável mostrou ou enviou.</p>
    <form id="eq-entrar" novalidate><label class="pq-campo">Código<input name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Ex.: K7PM-2XQA" value="${esc(guardado.length === 8 ? comTraco(guardado) : guardado)}"></label>
      ${App.pacote?.tem_cpf === false ? '<label class="pq-campo">Seu CPF<input name="cpf" inputmode="numeric" autocomplete="off" maxlength="14"><small>Precisa ser o mesmo que está na equipe.</small></label>' : ''}
      <p class="pq-erro" role="alert" hidden></p><div class="btn-linha"><button class="btn btn-prim" type="submit">Entrar na equipe</button>${typeof qrScannerSuportado === 'function' && qrScannerSuportado() ? '<button type="button" class="btn" id="eq-cam" data-icon="camera">Ler o QR</button>' : ''}</div></form>`)
  const f = $('eq-entrar'), er = f.querySelector('.pq-erro'), nao = t => { er.textContent = t; er.hidden = false }
  $('eq-cam')?.addEventListener('click', async () => {
    const lido = await qrScannerAbrir({ titulo: 'Ler convite', dica: 'Aponte para o QR no celular do responsável.' }); if (!lido) return
    let c = ''; try { c = new URL(lido).searchParams.get('equipe') || '' } catch (_) { }
    if (!c) return nao('Este QR não é de um convite de equipe.')
    f.elements.codigo.value = comTraco(c)
  })
  f.addEventListener('submit', async ev => { ev.preventDefault(); er.hidden = true
    const codigo = f.elements.codigo.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), cpf = f.elements.cpf?.value
    if (codigo.length !== 8) return nao('O código tem 8 letras e números.')
    if (f.elements.cpf && cpf.replace(/\D/g, '').length !== 11) return nao('Confira o CPF.')
    const volta = btnEspera(ev.submitter)
    try { await naHora('pesq_equipe_entrar', { p_codigo: codigo, p_cpf: cpf || null }) } catch (e) { volta(); return nao(e.message) }
    await gravaCfg('convite', null); await baixar(); aviso('Você entrou na equipe.'); tela('tela-home')
  })
}
// convite aberto pelo link ou pela câmera do celular: fica guardado até a pessoa entrar com a conta
async function guardarConvite() {
  const c = (new URLSearchParams(location.search).get('equipe') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
  if (c) { await gravaCfg('convite', c); history.replaceState(null, '', location.pathname) }
  $('login-convite').hidden = !await cfg('convite')
}
