// Chamados de TI — a página que o adesivo do equipamento abre no celular, sem conta (migration 469). Prefixo cq. Depois de js/pagina-qr.js e js/chamados.js.
// ?e=<código do adesivo> pede ajuda; ?c=<código do link> acompanha. A página só alcança as funções chamado_publico_*.
// No aparelho fica só o código do link dos últimos pedidos: nem nome, nem telefone, nem o que foi escrito.

const _cqEnd = new URLSearchParams(location.search)
const CQ = { codigo: _cqEnd.get('e') || '', link: _cqEnd.get('c') || '', equip: null, d: null, id: '', novo: false, enviando: false }
const cqErro = t => { document.getElementById('pr-erro').textContent = t }
const cqFrase = e => e.doBanco ? e.message.replace(/^chamado:\s*/, '') : 'Sem conexão agora. O que você escreveu continua aqui: tente de novo.'
const cqEquip = q => q ? `${CHM_TIPO[q.tipo] || 'Equipamento'}${q.numero ? `, ${q.numero}` : ''}` : ''

// ── Pedidos deste aparelho ──
const CQ_CHAVE = 'siguc_ti_pedidos'
const cqPedidos = () => { try { return JSON.parse(localStorage.getItem(CQ_CHAVE) || '[]').filter(p => /^[0-9a-f]{32}$/.test(p.link)) } catch (_) { return [] } }
function cqGuardar(l) { try { localStorage.setItem(CQ_CHAVE, JSON.stringify(l.slice(0, 5))) } catch (_) { /* navegação privada: vale o link copiado */ } }

async function prAbrir() {
  prEl.innerHTML = '<p class="pr-centro" role="status">Carregando…</p>'
  try { if (CQ.link) await cqLer(); else CQ.equip = CQ.codigo ? await prApi('rpc/chamado_publico_equipamento', { p_codigo: CQ.codigo }) : { estado: 'sem_codigo' } }
  catch (_) { return prFim('Sem conexão', 'Confira a internet do celular e tente de novo.', 'Tentar de novo') }
  if (CQ.link) return cqMostrar()
  const q = CQ.equip
  if (q.estado === 'ok') return cqForm()
  if (q.estado === 'baixado') { prFim('Este equipamento não está mais em uso', 'A Secretaria já deu baixa nele. Se ele ainda está sendo usado, avise a TI.'); cqMeus(); return }
  if (q.estado === 'patrimonio') { prFim('Este bem não é da TI', 'É um bem da Secretaria, mas não é de informática. Quem tem conta no Sigabio pode ver a ficha dele.'); prEl.querySelector('section').insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-primary" data-entrar="bem">Entrar e ver a ficha</button>'); return }
  prFim('Equipamento não encontrado', q.estado === 'sem_codigo' ? 'Aponte a câmera do celular para o adesivo colado no equipamento.' : 'Aponte a câmera para o adesivo outra vez. Se continuar assim, avise a TI.')
  cqMeus()
}
function cqMeus() {
  const l = cqPedidos()
  if (l.length) prEl.insertAdjacentHTML('beforeend', `<nav class="cq-meus" aria-label="Pedidos feitos neste aparelho"><h2>Pedidos feitos neste aparelho</h2>${l.map(p => `<a class="pr-op" href="?c=${prEsc(p.link)}">${prEsc(p.codigo)} <small>${prEsc(chmQuando(p.em))}</small></a>`).join('')}</nav>`)
}

// ── Pedir ──
const cqEscolha = (nome, titulo, l, marcado) => `<fieldset class="pr-grupo"><legend>${titulo}</legend><div class="pr-chips">${l.map(([v, r]) => `<label><input type="radio" name="${nome}" value="${prEsc(v)}"${v === marcado ? ' checked' : ''}><span>${prEsc(r)}</span></label>`).join('')}</div></fieldset>`
const cqCampo = (id, rotulo, mais) => `<label class="pr-campo"><span>${rotulo}</span><input id="cq-${id}" ${mais}></label>`
const cqMarcado = nome => (prEl.querySelector(`[name=${nome}]:checked`) || {}).value
// o assunto mais provável já vem marcado, pelo tipo do aparelho
const CQ_ASSUNTO = { computador: 'computador', notebook: 'computador', monitor: 'computador', impressora: 'impressora', rede: 'rede' }

function cqForm() {
  const q = CQ.equip
  CQ.id = crypto.randomUUID()   // nasce aqui: enviar de novo depois de uma queda da internet não abre outro
  prEl.innerHTML = `<form class="pr-cartao" novalidate><h1 tabindex="-1">Pedir ajuda à TI</h1><p class="cq-equip"><b>${prEsc(CHM_TIPO[q.tipo] || 'Equipamento')}</b>${q.numero ? ` · ${prEsc(q.numero)}` : ''}</p>
    ${q.aberto_em ? `<p class="cq-nota">Já há um pedido aberto para este equipamento, de ${prEsc(chmQuando(q.aberto_em))}. Se o problema é o mesmo, a TI já sabe.</p>` : ''}
    <p class="pr-dica">Tem conta no Sigabio? <button type="button" class="cq-lk" data-entrar="chamado">Entre e peça por lá</button>: a resposta chega no seu sino.</p>
    ${cqEscolha('categoria', 'Sobre o que é?', q.categorias.map(c => [c.codigo, c.nome]), CQ_ASSUNTO[q.tipo])}
    <div class="cq-bloco">${cqCampo('titulo', 'O que está acontecendo?', 'type="text" maxlength="120" autocomplete="off" placeholder="Ex.: não liga"')}
    <label class="pr-campo"><span>Mais detalhes <small>(se quiser)</small></span><textarea id="cq-descricao" rows="3" maxlength="2000" placeholder="O que aparece na tela, desde quando"></textarea></label></div>
    ${cqEscolha('impede', 'Isso impede você de trabalhar?', CHM_IMPEDE.map((r, i) => [String(i), r]))}${cqEscolha('afeta', 'Quem é afetado?', CHM_AFETA.map((r, i) => [String(i), r]))}
    <div class="cq-bloco">${cqCampo('nome', 'Seu nome e sobrenome', 'type="text" maxlength="120" autocomplete="name" autocapitalize="words"')}${cqCampo('contato', 'Telefone ou ramal', 'type="tel" inputmode="tel" maxlength="60" autocomplete="tel"')}
    ${cqCampo('local', 'Onde você está <small>(se quiser)</small>', 'type="text" maxlength="120" autocomplete="off" placeholder="Sala, andar ou unidade"')}</div>
    <p class="pr-erro" role="alert" id="pr-erro"></p><button type="submit" class="btn btn-primary">Pedir ajuda</button>
    <p class="pr-dica pr-aviso">Seu nome e telefone, só a TI e a chefia do setor do equipamento veem.</p></form>`
  cqMeus()
  scrollTo(0, 0)
  prEl.querySelector('h1').focus({ preventScroll: true })
}
async function cqPedir(b) {
  if (CQ.enviando) return
  const v = id => document.getElementById('cq-' + id).value.trim()
  const falta = [[!cqMarcado('categoria'), '=categoria', 'Escolha sobre o que é.'], [v('titulo').length < 3, 'titulo', 'Diga o que está acontecendo.'], [!cqMarcado('impede'), '=impede', 'Responda se isso impede você de trabalhar.'], [!cqMarcado('afeta'), '=afeta', 'Responda quem é afetado.'],
    [!/\S{2,}\s+\S/.test(v('nome')), 'nome', 'Escreva seu nome e sobrenome.'], [!/^(\D*\d){3,13}\D*$/.test(v('contato')), 'contato', 'Escreva um telefone ou ramal, para a TI falar com você.']].find(x => x[0])
  if (falta) { cqErro(falta[2]); (falta[1][0] === '=' ? prEl.querySelector(`[name=${falta[1].slice(1)}]`) : document.getElementById('cq-' + falta[1])).focus(); return }
  CQ.enviando = b.disabled = true; b.textContent = 'Enviando…'; cqErro('')
  try {
    const r = await prApi('rpc/chamado_publico_abrir', { p_codigo: CQ.codigo, p: { id: CQ.id, categoria: cqMarcado('categoria'), titulo: v('titulo'), descricao: v('descricao'), impede: +cqMarcado('impede'), afeta: +cqMarcado('afeta'), nome: v('nome'), contato: v('contato'), local: v('local') } })
    cqGuardar([{ link: r.acompanhar, codigo: r.codigo, em: new Date().toISOString() }, ...cqPedidos()])
    CQ.link = r.acompanhar; CQ.novo = true
    history.replaceState(null, '', `?c=${r.acompanhar}`)   // atualizar a página mostra o pedido, não abre outro
    await prAbrir()
  } catch (e) { b.disabled = false; b.textContent = 'Pedir ajuda'; cqErro(cqFrase(e)) }
  finally { CQ.enviando = false }
}

// ── Acompanhar ──
async function cqLer() { CQ.d = await prApi('rpc/chamado_publico_ver', { p_link: CQ.link }) }
// No formato que as frases da mesa esperam (js/chamados.js): quem lê é quem pediu
const CQ_EU = 'eu'
const cqComoMesa = d => ({ ...d, solicitante: { id: CQ_EU, nome: 'você' }, atendente: d.atendente && { id: 'ti', ...d.atendente }, vez: ['encerrado', 'cancelado'].includes(d.situacao) ? 'encerrada' : d.situacao === 'resolvido' || d.parado === 'pessoa' ? 'sua' : 'ti' })

function cqMostrar(foco = true) {
  const b = CQ.d
  if (b.estado !== 'ok') { cqGuardar(cqPedidos().filter(p => p.link !== CQ.link)); prFim('Este link não vale mais', 'Ele deixa de valer 30 dias depois que o chamado encerra. Se o problema voltou, aponte a câmera para o adesivo e peça de novo.'); return }
  const d = cqComoMesa(b), p = b.pode, passo = chmPasso(d, CQ_EU), fim = d.vez === 'encerrada', fases = chmFases(d)
  const frase = passo ? passo.texto : b.situacao === 'cancelado' ? 'Este pedido foi cancelado.' : `Encerrado ${chmQuando(b.encerrado_em)}.${b.nota ? ` Você deu nota ${b.nota}.` : ''}`
  const conversa = b.mensagens.map(m => `<li class="${m.da_ti ? 'da-ti' : ''}"><b>${m.da_ti ? `${prEsc(m.autor)} (TI)` : 'Você'}</b> <small>${prEsc(chmQuando(m.criado_em))}</small><p>${prEsc(m.texto)}</p></li>`).join('')
  const rot = p.confirmar ? 'Quer dizer algo? Se não resolveu, conte o que falta' : fim ? 'Voltou a acontecer? Conte o que houve' : b.parado === 'pessoa' ? 'Sua resposta' : 'Escreva para a TI'
  prEl.innerHTML = `${CQ.novo ? '<p class="cq-feito" role="status">Pedido enviado. Guarde o link desta página: é por ele que você acompanha.</p>' : ''}
    <section class="pr-cartao"><p class="pr-dica">${prEsc(b.codigo)}${b.equipamento ? ` · ${prEsc(cqEquip(b.equipamento))}` : ''}</p><h1 tabindex="-1">${prEsc(b.titulo)}</h1><p class="cq-passo${d.vez === 'sua' ? ' sua' : ''}">${prEsc(frase)}</p>
    ${fases.length ? `<ol class="cq-fases" aria-label="Fases do pedido">${fases.map(f => `<li class="${f.estado}"${f.estado === 'agora' ? ' aria-current="step"' : ''}><i aria-hidden="true"></i><b>${f.rotulo}</b><span>${f.em ? prEsc(chmQuando(f.em)) : ''}</span></li>`).join('')}</ol>` : ''}</section>
    <section class="pr-cartao"><h2>Conversa</h2>${conversa ? `<ul class="cq-conversa">${conversa}</ul>` : ''}
    <form id="cq-form" novalidate>${p.confirmar ? cqEscolha('nota', 'Que nota você dá ao atendimento? <small>(se quiser)</small>', CHM_NOTA.slice(1).map((r, i) => [String(i + 1), `${i + 1} · ${r}`])) : ''}
      ${p.responder || p.reabrir ? `<label class="pr-texto cq-bloco"><span>${rot}</span><textarea id="cq-texto" rows="3" maxlength="2000"></textarea></label>` : ''}
      <p class="pr-erro" role="alert" id="pr-erro"></p>
      ${p.confirmar ? '<div class="cq-botoes"><button type="button" class="btn btn-primary" data-agir="confirmar">Sim, está resolvido</button><button type="button" class="btn btn-secondary" data-agir="reabrir">Ainda não resolveu</button></div>'
        : fim ? (p.reabrir ? '<button type="button" class="btn btn-primary" data-agir="reabrir">Reabrir o pedido</button>' : '') : '<button type="submit" class="btn btn-primary" data-agir="responder">Enviar</button>'}</form></section>
    <div class="cq-pe"><button type="button" class="btn btn-secondary" data-copiar>Copiar o link deste pedido</button>${p.cancelar ? '<button type="button" class="cq-lk" data-agir="cancelar">Não preciso mais de ajuda</button>' : ''}
    ${fim ? '' : '<p class="pr-dica">Esta página não manda aviso. Abra o link de novo para ver a resposta da TI.</p>'}</div>`
  if (foco) { scrollTo(0, 0); prEl.querySelector('h1').focus({ preventScroll: true }) }
}
async function cqAgir(b, acao) {
  if (CQ.enviando) return
  const campo = document.getElementById('cq-texto'), texto = campo ? campo.value.trim() : ''
  if (acao === 'responder' && !texto) { cqErro('Escreva a mensagem.'); campo.focus(); return }
  if (acao === 'reabrir' && texto.length < 5) { cqErro('Conte o que ainda falta.'); campo.focus(); return }
  if (acao === 'cancelar' && !b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para cancelar o pedido'; return }
  const rotulo = b.textContent
  CQ.enviando = b.disabled = true; b.textContent = 'Enviando…'; cqErro('')
  try {
    await prApi('rpc/chamado_publico_agir', { p_link: CQ.link, p_acao: acao, p: { texto, nota: acao === 'confirmar' ? cqMarcado('nota') || null : null } })
    CQ.novo = false
    await prAbrir()
  } catch (e) {
    if (e.dica) { await prAbrir(); const el = document.getElementById('pr-erro'); if (el) el.textContent = cqFrase(e) }   // o chamado mudou enquanto a pessoa escrevia
    else { b.disabled = false; b.textContent = rotulo; cqErro(cqFrase(e)) }
  } finally { CQ.enviando = false }
}
// Voltou para a página: lê de novo, sem apagar o que está sendo escrito
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !CQ.link || !CQ.d || CQ.d.estado !== 'ok' || CQ.enviando) return
  const mexendo = () => { const c = document.getElementById('cq-texto'); return (c && c.value.trim()) || cqMarcado('nota') }
  if (mexendo()) return
  const antes = JSON.stringify(CQ.d)
  try { await cqLer() } catch (_) { return }
  if (JSON.stringify(CQ.d) !== antes && !mexendo()) cqMostrar(false)
})

// O login leva de volta para onde a pessoa ia
function cqEntrar(para) {
  const c = encodeURIComponent(CQ.codigo)
  try { localStorage.setItem('siguc_redirect', para === 'bem' ? `pages/patrimonio.html?bem=${c}` : `pages/chamados.html?abrir=1&numero=${c}`) } catch (_) { /* sem isso, entra na tela inicial */ }
  location.href = '../index.html'
}
prEl.addEventListener('submit', ev => { ev.preventDefault(); const b = ev.target.querySelector('[type=submit]'); if (ev.target.id === 'cq-form') { if (b) cqAgir(b, b.dataset.agir) } else cqPedir(b) })
prEl.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-de-novo],[data-entrar],[data-agir]:not([type=submit]),[data-copiar]')
  if (!t) return
  if (t.dataset.deNovo !== undefined) prAbrir()
  else if (t.dataset.entrar) cqEntrar(t.dataset.entrar)
  else if (t.dataset.agir) cqAgir(t, t.dataset.agir)
  else {
    const url = `${location.origin}${location.pathname}?c=${CQ.link}`
    try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: `${CQ.d.codigo} · Ajuda da TI`, url }); else { await navigator.clipboard.writeText(url); t.textContent = 'Link copiado' } }
    catch (e) { if (e.name !== 'AbortError') t.textContent = 'Copie o endereço desta página' }   // o endereço já é o link
  }
})
prAbrir()
