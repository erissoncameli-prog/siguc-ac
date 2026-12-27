// ============================================================
// Autorização dos autores (mesa): contato, e-mail pronto, lembrete de 30 dias e resposta. Migration 427.
// O e-mail sai pela caixa do setor, fora do SIGUC. Quem decide a situação do estudo é o banco (_pesq_aut_situacao).
// Depende de js/pesquisa-mesa.js e js/pesquisa-acervo.js (PSM, pacArq, pacSubir, pacAtualizar).
// ============================================================
const PAU_SIT = { nao_pedido: 'Falta pedir', pedido: 'Esperando resposta', cobrar: 'Mais de 30 dias sem resposta', autorizado: 'Autorizado', recusado: 'Recusado' }
const pauDados = () => PSM.aut || {}
const pauReg = id => pauDados().estudos?.[id]
const pauSit = id => pauReg(id)?.situacao || 'nao_pedido'
const pauAutor = id => (pauDados().autores || []).find(a => a.estudos.includes(id))
// Precisa do autor: não tem licença aberta nem é documento da SEMA.
const pauPrecisa = id => !['licenca', 'sema'].includes(pacArq(id)?.motivo) && (!PSM.sit.licencas?.[id] || !!pauReg(id))
const pauEst = id => (PSM.acervo.estudos || []).find(e => e.id === id)
const pauVivos = l => l.filter(id => pauEst(id) && pauPrecisa(id))
const pauUltimo = r => r.cobrado_em || r.enviado_em
const pauDe = s => `<span class="pau-sit pau-${s}">${PAU_SIT[s]}</span>`

async function pauCarregar() { const { data, error } = await db.rpc('pesq_autores_dados'); PSM.aut = error ? null : data; return !!PSM.aut }
// Linha do estudo na lista principal
function pauLinha(id) {
  if (!PSM.aut || !pauPrecisa(id)) return ''
  const r = pauReg(id), a = pauAutor(id), s = pauSit(id)
  const det = s === 'pedido' || s === 'cobrar' ? `, último e-mail em ${psqData(pauUltimo(r))}` : r?.respondido_em ? ` em ${psqData(r.respondido_em)}` : ''
  return `<small>Autorização: ${s === 'nao_pedido' && !a ? 'falta o contato do autor' : pauDe(s) + det}${a ? ` · ${esc(a.nome)}` : ''}</small>`
}
// "Evandro Silva Souza" é "SOUZA, E. S."? Compara sobrenome e primeira letra. É só sugestão: há homônimos.
function pauMesmo(nome, autores) {
  const lim = s => imtNorm(s).replace(/['’`´]/g, ' ').replace(/[^a-z,;&\s]/g, ' ').replace(/\s+/g, ' ').trim()
  const p = lim(nome).replace(/,/g, ' ').split(' ').filter(x => x.length > 1 && !['junior', 'filho', 'neto', 'de', 'da', 'do', 'dos', 'das'].includes(x))
  if (p.length < 2) return false
  const sob = p[p.length - 1], ini = p[0][0], t = ' ' + lim(autores) + ' '
  return new RegExp(`\\b${sob}(?: (?:junior|filho|neto))?,? ${ini}`).test(t) || new RegExp(`\\b${ini}[a-z]*(?: [a-z]+){0,5} ${sob}\\b`).test(t)
}

// ── Lista de contatos ───────────────────────────────────────
const PAU_FILTRO = { '': ['Todos', () => true], pedir: ['Falta pedir', g => g.nao_pedido.length], espera: ['Esperando resposta', g => g.pedido.length], cobrar: ['Hora de lembrar', g => g.cobrar.length], fim: ['Já responderam', g => g.autorizado.length + g.recusado.length] }
const pauGrupos = a => { const g = Object.fromEntries(Object.keys(PAU_SIT).map(k => [k, []])); pauVivos(a.estudos).forEach(id => g[pauSit(id)].push(id)); return g }
async function pauAbrir() {
  if (!await pauCarregar()) return toast('Não foi possível carregar os contatos', 'error')
  document.getElementById('pau-lista')?.remove()
  const ov = psmJanela({ titulo: 'Autorização dos autores', largo: true, corpo: '<div data-pau></div>' }); ov.id = 'pau-lista'; ov.querySelector('.modal-footer').remove()
  pauDesenhar(ov); return ov
}
function pauDesenhar(ov = document.getElementById('pau-lista')) {
  if (!ov) return
  const d = pauDados(), t = d.texto, prec = pauVivos((PSM.acervo.estudos || []).map(e => e.id)), n = s => prec.filter(id => pauSit(id) === s).length, sem = prec.filter(id => pauSit(id) === 'nao_pedido' && !pauAutor(id)).length
  const el = ov.querySelector('[data-pau]')
  el.innerHTML = `<p>${prec.length} estudos dependem da autorização do autor. <b>${sem}</b> sem contato, <b>${n('nao_pedido') - sem}</b> para pedir, <b>${n('pedido') + n('cobrar')}</b> esperando resposta, <b>${n('autorizado')}</b> autorizados e <b>${n('recusado')}</b> recusados.</p>
    <p class="pac-pub">${t?.validado_em ? `<b>Texto do pedido: aprovado.</b> ${esc(t.parecer)}` : '<b>Texto do pedido: rascunho.</b> Já dá para cadastrar os contatos. Os e-mails só podem ser enviados depois do parecer do Jurídico.'} <button type="button" class="btn btn-xs btn-secondary" data-pau-a="texto">Ver o texto</button></p>
    ${d.email ? '' : '<p class="pac-pub"><b>Falta o e-mail do setor.</b> É para ele que o autor responde. O DEBIO informa em "E-mail dos pedidos", na janela anterior.</p>'}
    <div class="pac-filtros"><button type="button" class="btn btn-primary btn-sm" data-pau-a="novo">${bico('plus')} Incluir contato</button><select class="form-control" data-pau-f aria-label="Mostrar contatos">${Object.entries(PAU_FILTRO).map(([k, [r]]) => `<option value="${k}"${k === (PSM.pauFiltro || '') ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
    <ul class="ps-docs">${pauItens()}</ul>`
  el.querySelector('[data-pau-f]').addEventListener('change', ev => { PSM.pauFiltro = ev.target.value; el.querySelector('ul').innerHTML = pauItens() })
  if (!ov._pau) { ov._pau = true; el.addEventListener('click', ev => { const b = ev.target.closest('[data-pau-a]'); if (b) PAU_ACOES[b.dataset.pauA]((pauDados().autores || []).find(a => a.id === b.dataset.id), b.dataset.pedido) }) }
}
function pauItens() {
  const l = (pauDados().autores || []).map(a => [a, pauGrupos(a)]).filter(([, g]) => PAU_FILTRO[PSM.pauFiltro || ''][1](g))
  if (!l.length) return `<li class="ps-dica">${(pauDados().autores || []).length ? 'Nenhum contato nesta situação.' : 'Nenhum contato ainda. Comece por "Incluir contato".'}</li>`
  return l.map(([a, g]) => {
    const b = (acao, rot, forte, ped) => `<button type="button" class="btn btn-xs ${forte ? 'btn-primary' : 'btn-secondary'}" data-pau-a="${acao}" data-id="${esc(a.id)}"${ped ? ` data-pedido="${esc(ped)}"` : ''} aria-label="${rot}: ${esc(a.nome)}">${rot}</button>`
    const cobrar = [...new Set(g.cobrar.filter(id => pauReg(id).autor === a.id).map(id => pauReg(id).pedido))]
    return `<li class="ps-doc"><div class="ps-doc-n">${esc(a.nome)}<small>${esc(a.email)}</small><small>${Object.entries(g).filter(([, x]) => x.length).map(([s, x]) => `${pauDe(s)}: ${x.length}`).join(' · ') || 'Nenhum estudo que dependa de autorização'}</small></div>
      <div class="pac-acoes">${cobrar.map(p => b('lembrar', 'Lembrar', true, p)).join('')}${g.nao_pedido.length ? b('pedir', 'Montar e-mail', !cobrar.length) : ''}${pauVivos(a.estudos).length ? b('responder', 'Registrar resposta', false) : ''}${b('editar', 'Editar', false)}</div></li>`
  }).join('')
}
// Depois de gravar: relê o que mudou e redesenha as duas janelas abertas.
async function pauDepois() { await pacAtualizar(); pauDesenhar() }

// ── Contato ─────────────────────────────────────────────────
function pauEditar(a, estudo) {
  const marca = new Set(a?.estudos || []); if (estudo) marca.add(estudo)
  const todos = (PSM.acervo.estudos || []).filter(e => marca.has(e.id) || pauPrecisa(e.id))
  const ov = psmJanela({ titulo: a ? 'Editar contato' : 'Incluir contato', largo: true, ok: 'Salvar', corpo: psmCampo('nome', 'Nome do autor', `<input @ value="${esc(a?.nome || '')}" autocomplete="off">`) + psmCampo('email', 'E-mail', `<input @ type="email" value="${esc(a?.email || '')}" autocomplete="off">`, 'Use o e-mail profissional que o próprio autor publicou.')
    + psmCampo('origem', 'Onde o e-mail está publicado', `<input @ value="${esc(a?.origem || '')}" placeholder="Primeira página do artigo, Lattes, página da universidade">`)
    + `<div class="form-group"><label class="form-label" for="pau-b">Estudos deste autor</label><input class="form-control" id="pau-b" type="search" placeholder="Buscar título ou autor" data-b><small class="ps-dica" data-dica></small><div class="pau-est" data-est></div></div>${a ? '<div class="imt-docs"><button type="button" class="btn btn-secondary" data-remover>Remover este contato</button></div>' : ''}`,
    fn: async v => { const er = await psmRpc('pesq_autor_salvar', { p: { id: a?.id || '', nome: v.nome, email: v.email, origem: v.origem, estudos: [...marca] } }); if (er) return er; await pauDepois() } })
  const nome = ov.querySelector('[name=nome]'), busca = ov.querySelector('[data-b]'), el = ov.querySelector('[data-est]')
  const desenha = () => {
    const b = imtNorm(busca.value), sug = e => pauMesmo(nome.value, e.autores)
    const nota = e => marca.has(e.id) ? 2 : sug(e) ? 1 : 0
    const l = todos.filter(e => marca.has(e.id) || (b ? imtNorm(e.titulo + ' ' + e.autores).includes(b) : sug(e))).sort((x, y) => nota(y) - nota(x) || x.titulo.localeCompare(y.titulo))
    ov.querySelector('[data-dica]').textContent = l.some(e => nota(e) === 1) && !b ? 'Os não marcados têm um autor com nome parecido. Marque só os que são da mesma pessoa.' : b ? '' : 'Escreva o nome acima para ver sugestões, ou busque o estudo.'
    el.innerHTML = l.slice(0, 40).map(e => { const o = pauAutor(e.id); return `<label><input type="checkbox" value="${esc(e.id)}"${marca.has(e.id) ? ' checked' : ''}> <span>${esc(e.titulo)}<small>${esc(e.autores)}, ${e.ano || 's/d'}${o && o.id !== a?.id ? `. Hoje com ${esc(o.nome)}` : ''}</small></span></label>` }).join('') + (l.length > 40 ? '<p class="ps-dica">Há mais. Busque para achar os outros.</p>' : '')
  }
  nome.addEventListener('input', desenha); busca.addEventListener('input', desenha); desenha()
  el.addEventListener('change', ev => { if (ev.target.checked) marca.add(ev.target.value); else marca.delete(ev.target.value) })
  ov.querySelector('[data-remover]')?.addEventListener('click', () => psmJanela({ titulo: 'Remover contato', ok: 'Remover', perigo: true, corpo: `<p>O nome e o e-mail de <b>${esc(a.nome)}</b> saem do Sigabio e não voltam. Use quando o autor pedir para sair ou o contato estiver errado.</p><p>As respostas já registradas continuam. A cópia do e-mail só é mantida quando houve autorização, como prova.</p>`,
    fn: async () => { const er = await psmRpc('pesq_autor_remover', { p_id: a.id }); if (er) return er; ov.remove(); await pauDepois() } }))
}

// ── E-mail pronto (pedido e lembrete) ───────────────────────
const pauHoje = () => new Date().toLocaleDateString('en-CA')
const pauData = rot => psmCampo('data', rot, `<input @ type="date" value="${pauHoje()}" max="${pauHoje()}">`)
async function pauCopiar(txt, botao) { try { await navigator.clipboard.writeText(txt); const h = botao.innerHTML; botao.textContent = 'Copiado'; setTimeout(() => { botao.innerHTML = h }, 1500) } catch (_) { toast('Não foi possível copiar. Selecione o texto e copie.', 'error') } }
async function pauEmail(a, pedido) {
  const g = pauGrupos(a), ids = pedido ? g.cobrar.concat(g.pedido).filter(id => pauReg(id).pedido === pedido) : g.nao_pedido
  const pede = async l => { const { data, error } = await db.rpc('pesq_autor_pedido_texto', { p_autor: a.id, p_estudos: l, p_pedido: pedido || null }); if (error) toast(psqMsg(error), 'error'); return data }
  let m = await pede(ids); if (!m) return
  const pode = m.validado && !!m.setor
  const ov = psmJanela({ titulo: pedido ? 'Lembrar o autor' : 'Pedir autorização', largo: true, ok: pode ? 'Já enviei este e-mail' : '', corpo: `${pode ? '<p>Copie o texto, envie pelo e-mail do setor e volte aqui para marcar que enviou. O Sigabio não envia sozinho.</p>' : `<p class="pac-pub"><b>Só para conferir.</b> ${m.validado ? 'Falta o e-mail do setor, que o DEBIO informa em "E-mail dos pedidos".' : 'O texto ainda é rascunho. O envio é liberado quando o parecer do Jurídico for registrado.'}</p>`}
    ${pedido ? '' : `<fieldset class="ps-escolha ps-col" data-est><legend>Estudos deste pedido</legend>${ids.map(id => `<label><input type="checkbox" value="${esc(id)}" checked> ${esc(pauEst(id).titulo)}</label>`).join('')}</fieldset>`}
    <dl class="pau-mail"><dt>Para</dt><dd>${esc(m.para)}</dd><dt>Assunto</dt><dd data-assunto></dd></dl><pre class="pau-texto" data-corpo tabindex="0" aria-label="Texto do e-mail"></pre>
    ${pode ? `<div class="imt-docs"><button type="button" class="btn btn-primary" data-cp="corpo">Copiar o texto</button><button type="button" class="btn btn-secondary" data-cp="assunto">Copiar o assunto</button><button type="button" class="btn btn-secondary" data-cp="para">Copiar o endereço</button><a class="btn btn-secondary" data-abrir>${bico('share')} Abrir no meu e-mail</a></div><p class="ps-dica">"Abrir no meu e-mail" já leva o endereço e o assunto e copia o texto: é só colar.</p>${pauData('Enviado em')}` : ''}`,
    fn: async v => { const er = pedido ? await psmRpc('pesq_autor_cobrar', { p_pedido: pedido, p_data: v.data }) : await psmRpc('pesq_autor_pedido_registrar', { p_autor: a.id, p_estudos: esc_(), p_texto: m.texto_id, p_data: v.data }); if (er) return er; toast('Registrado. Em 30 dias sem resposta, o Sigabio lembra você.', 'success'); await pauDepois() } })
  const esc_ = () => pedido ? ids : [...ov.querySelectorAll('[data-est] input:checked')].map(i => i.value)
  const pinta = () => { ov.querySelector('[data-assunto]').textContent = m.assunto; ov.querySelector('[data-corpo]').textContent = m.corpo; const l = ov.querySelector('[data-abrir]'); if (l) l.href = `mailto:${encodeURIComponent(m.para)}?subject=${encodeURIComponent(m.assunto)}` }
  pinta()
  let vez = 0
  ov.querySelector('[data-est]')?.addEventListener('change', async ev => { const l = esc_(); if (!l.length) { ev.target.checked = true; return toast('Deixe pelo menos um estudo', 'info') } const n = ++vez, r = await pede(l); if (r && n === vez) { m = r; pinta() } })
  ov.querySelectorAll('[data-cp]').forEach(b => b.addEventListener('click', () => pauCopiar(m[b.dataset.cp], b)))
  ov.querySelector('[data-abrir]')?.addEventListener('click', () => { navigator.clipboard?.writeText(m.corpo).catch(() => {}) })
}

// ── Resposta ────────────────────────────────────────────────
function pauResponder(a) {
  const ids = pauVivos(a.estudos), abertos = ids.filter(id => ['pedido', 'cobrar'].includes(pauSit(id)))
  const ov = psmJanela({ titulo: 'Registrar resposta', largo: true, ok: 'Salvar', corpo: `<p><b>${esc(a.nome)}</b></p><fieldset class="ps-escolha ps-col"><legend>O que o autor respondeu</legend><label><input type="radio" name="resposta" value="autorizado"> Autorizou</label><label><input type="radio" name="resposta" value="recusado"> Não autorizou, ou cancelou a autorização</label></fieldset>
    <fieldset class="ps-escolha ps-col" data-est><legend>Para quais estudos</legend>${ids.map(id => `<label><input type="checkbox" value="${esc(id)}"${abertos.includes(id) ? ' checked' : ''}> <span>${esc(pauEst(id).titulo)} ${pauDe(pauSit(id))}</span></label>`).join('')}</fieldset>
    <div class="form-group"><label class="form-label" for="pau-arq">Resposta do autor</label><input class="form-control" id="pau-arq" type="file" accept="application/pdf,image/jpeg,image/png" data-arq><small class="ps-dica" data-dica>Salve o e-mail em PDF ou fotografe a tela. Precisa mostrar quem respondeu e a data.</small></div>
    ${pauData('Respondeu em')}${psmCampo('obs', 'Observação (se houver)', '<textarea @ rows="2"></textarea>', 'Por exemplo: só depois de uma data, ou os direitos são da editora.')}`,
    fn: async v => {
      const l = [...ov.querySelectorAll('[data-est] input:checked')].map(i => i.value), f = ov.querySelector('[data-arq]').files[0]
      if (!v.resposta) return 'Diga o que o autor respondeu.'
      if (!l.length) return 'Marque pelo menos um estudo.'
      if (v.resposta === 'autorizado' && !f) return 'Anexe a resposta do autor.'
      const itens = []; for (const id of l) itens.push({ estudo: id, arquivo: f ? await pacSubirAutorizacao(id, f) : '' }) // cada estudo guarda a sua cópia
      const er = await psmRpc('pesq_autor_responder', { p: { resposta: v.resposta, data: v.data, observacao: v.obs, itens } }); if (er) return er
      toast(v.resposta === 'autorizado' ? 'Autorização registrada. O DEBIO ainda confere cada PDF.' : 'Resposta registrada. Ninguém pedirá de novo.', 'success'); await pauDepois()
    } })
}

// ── Texto do pedido ─────────────────────────────────────────
function pauTexto() {
  const t = pauDados().texto || {}, adm = PSM.sit.admin
  const ov = psmJanela({ titulo: 'Texto do pedido', largo: true, ok: 'Salvar mudanças', corpo: `<p class="pac-pub">${t.validado_em ? `<b>Aprovado.</b> ${esc(t.parecer)}. Registrado por ${esc(t.validado_por || '')} em ${psqDataHora(t.validado_em)}. Se você mudar o texto, ele volta a ser rascunho.` : '<b>Rascunho.</b> Ninguém pode enviar até o parecer do Jurídico ser registrado.'}</p>
    <div class="imt-docs"><button type="button" class="btn btn-secondary" data-word>${bico('download')} Baixar em Word</button>${adm && !t.validado_em ? '<button type="button" class="btn btn-secondary" data-val>Registrar o parecer do Jurídico</button>' : ''}</div>
    <p class="ps-dica">O Sigabio troca as marcas: {{autor}} pelo nome, {{estudos}} pela lista, {{email}} pelo e-mail do setor e {{data}} pelo dia do primeiro pedido.</p>`
    + psmCampo('assunto', 'Assunto', `<input @ value="${esc(t.assunto || '')}">`) + psmArea('corpo', 'Pedido, com o termo', '', 18) + psmArea('cobranca', 'Lembrete depois de 30 dias', '', 9),
    fn: async v => { if (['assunto', 'corpo', 'cobranca'].every(k => v[k].replace(/\r\n/g, '\n').trim() === t[k])) return 'Nada mudou no texto.'; const er = await psmRpc('pesq_autor_texto_salvar', { p: v }); if (er) return er; toast('Texto salvo como rascunho', 'success'); await pauDepois() } })
  ov.querySelector('[name=corpo]').value = t.corpo || ''; ov.querySelector('[name=cobranca]').value = t.cobranca || ''
  ov.querySelector('[data-word]').addEventListener('click', ev => { const b = ev.currentTarget; comBotao(b, () => pauWord(t)).catch(() => toast('Não foi possível gerar o Word', 'error')) })
  ov.querySelector('[data-val]')?.addEventListener('click', () => psmJanela({ titulo: 'Parecer do Jurídico', ok: 'Registrar', corpo: `<p>Isto aprova o texto que está salvo, não o que você estiver digitando. A partir daqui a equipe pode enviar os pedidos.</p>${psmArea('t', 'Número e data do parecer', '', 2)}`,
    fn: async v => { const er = await psmRpc('pesq_autor_texto_validar', { p_id: t.id, p_parecer: v.t }); if (er) return er; ov.remove(); await pauDepois() } }))
}
async function pauWord(t) {
  if (!window.docx) await new Promise((ok, er) => { const s = document.createElement('script'); s.src = '../js/vendor/docx-9.19.0.min.js'; s.onload = ok; s.onerror = er; document.head.appendChild(s) })
  const D = window.docx, p = (x, o = {}) => new D.Paragraph({ spacing: { after: 100 }, ...o, children: [new D.TextRun({ text: x, bold: o.bold })] })
  const h = x => new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, spacing: { before: 300, after: 120 }, children: [new D.TextRun({ text: x, color: '1F4E2C' })] })
  const doc = new D.Document({ styles: { default: { document: { run: { font: 'Arial', size: 22 } } } }, sections: [{ children: [
    p(`Pedido de autorização aos autores: ${t.validado_em ? 'texto aprovado' : 'rascunho para análise do Jurídico'}`, { bold: true }), p(`Versão ${t.id}, de ${psqData(t.criado_em)}. {{autor}}, {{estudos}}, {{email}} e {{data}} são preenchidos pelo sistema.`),
    h('Assunto'), p(t.assunto), h('Pedido, com o termo'), ...t.corpo.split('\n').map(x => p(x)), h('Lembrete depois de 30 dias'), ...t.cobranca.split('\n').map(x => p(x))] }] })
  psqBaixar(`pedido-de-autorizacao-versao-${t.id}.docx`, await D.Packer.toBlob(doc))
}
const PAU_ACOES = { novo: () => pauEditar(null), editar: a => pauEditar(a), pedir: a => pauEmail(a), lembrar: (a, p) => pauEmail(a, p), responder: pauResponder, texto: pauTexto }
PSM_ACOES.autores = pauAbrir
