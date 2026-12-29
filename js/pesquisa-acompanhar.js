// Acompanhamento da pesquisa pelo pesquisador (pages/pesquisa-status.html).
// Com o código: só o andamento. Com a conta: o que falta, envio de documento, termo, fim do campo e relatórios.
// Rótulos, envio e a regra de "de quem é a vez" em js/pesquisa-regras.js; `db`, $, esc e o aviso que passa em js/portal.js.
const toastPub = ptAviso
let _pesquisa = null, _ficha = null, _logado = false
const AVISO_LOGIN = '<p class="ac-txt">Para abrir ou enviar documentos, <a href="login-pesquisador.html">entre com a sua conta de pesquisador</a>.</p>'

ptIniciar(() => {
  const token = new URLSearchParams(location.search).get('token')
  if (token) { $('campo-token').value = token; return buscar() }
})

async function buscar() {
  const token = $('campo-token').value.trim()
  if (!token) return mostrarErro('Informe o código de acompanhamento.')
  mostrarErro('')
  _logado = !!(await db.auth.getSession()).data?.session
  if (!_pesquisa) $('resultado').innerHTML = '<p class="ac-txt ac-centro">Consultando…</p>'
  $('resultado').hidden = false
  const { data, error } = await db.rpc('buscar_pesquisa_por_token', { p_token: token })
  if (error || !data) { mostrarErro('Código não encontrado. Confira se ele está completo.'); $('resultado').hidden = true; $('form-busca').hidden = false; return }
  _pesquisa = data; $('form-busca').hidden = true   // achou: a busca sai da frente
  // com a conta, a ficha completa; se a pesquisa não é desta conta, o banco devolve vazio e fica o andamento
  _ficha = _logado ? (await db.rpc('pesq_detalhe', { p_id: data.id })).data || null : null
  if (_ficha && !_ficha.eh_pesquisador) _ficha = null
  if (_ficha?.pesquisa.aap_numero) _ficha.campo = (await db.rpc('pesq_campo', { p_id: data.id })).data || {}
  desenhar()
}
function mostrarErro(t) { $('erro-busca').textContent = t; $('erro-busca').hidden = !t }

function passosHTML(etapa) {
  const n = (PSQ_ETAPAS[etapa] || {}).passo || 0
  if (!n) return ''
  return `<ol class="ac-passos">${PSQ_PASSOS.map((r, i) => `<li class="${i + 1 < n ? 'feito' : i + 1 === n ? 'atual' : ''}"${i + 1 === n ? ' aria-current="step"' : ''}>${r}</li>`).join('')}</ol>`
}
const linha = (r, v) => v ? `<div class="info-item"><div class="info-key">${r}</div><div class="info-val">${v}</div></div>` : ''
const arq = (nome, rot, dica) => `<label class="ac-campo">${rot}<input type="file" name="${nome}" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png">${dica ? `<small>${esc(dica)}</small>` : ''}</label>`

// O bloco "o que fazer agora"
function acaoHTML() {
  const d = _ficha, v = d && psqVezPesquisador(d)
  if (!d) return ''
  if (!v) return ['encerrada', 'arquivada'].includes(d.pesquisa.etapa) ? '' : '<div class="status-card" id="ac-acao"><h2 class="ac-h">Está com a SEMA</h2><p class="ac-txt">Você não precisa fazer nada agora. Avisamos por aqui quando for a sua vez.</p></div>'
  const px = psqPrazo(v.prazo), falta = (d.exigidos || []).filter(x => x.situacao === 'falta' || x.situacao === 'recusado')
  let corpo = '', botao = '', extra = ''
  const texto = (r, dica) => `<label class="ac-campo">${r}<textarea name="t" rows="5"></textarea>${dica ? `<small>${dica}</small>` : ''}</label>`
  if (v.acao === 'complemento') { corpo = falta.map(x => arq('doc:' + x.tipo, esc(x.nome), x.ajuda)).join('') + (falta.length ? '' : arq('doc:complementar', 'Documento (se precisar)')) + texto('Resposta (se quiser)'); botao = 'Responder à SEMA' }
  if (v.acao === 'termo') { corpo = arq('doc:termo_compromisso', 'Termo de Compromisso assinado', 'Pode juntar todos os termos num só PDF.'); botao = 'Enviar o termo'; extra = '<p class="ac-txt"><button type="button" class="btn btn-secondary" data-imp="termo">Abrir o termo já preenchido</button></p>' }
  if (v.acao === 'manifestar') { corpo = texto('Sua manifestação', 'Pelo menos 50 letras.') + arq('doc:complementar', 'Documento de apoio (se quiser)'); botao = 'Enviar a manifestação' }
  if (v.acao === 'campo') { corpo = '<label class="ac-campo">Último dia em campo<input type="date" name="f"></label>' + texto('Os equipamentos foram retirados da UC?', 'Se algo ficou, diga o que é e por quê.'); botao = 'Informar o fim do campo' }
  if (v.acao === 'relatorios') {
    const decl = d.pesquisa.coleta_biologica && !(d.documentos || []).some(x => x.tipo === 'declaracao_colecao' && x.situacao !== 'substituido')
    corpo = (d.relatorios || []).filter(r => r.status === 'pendente' || r.status === 'exigencia').map(r => arq('rel:' + r.id, PSQ_REL[r.tipo], 'Prazo: ' + psqData(r.prazo))).join('')
      + (decl ? arq('doc:declaracao_colecao', 'Declaração da coleção científica', 'Diz onde o material coletado ficou guardado. Sem ela, o relatório final não é aceito.') : '')
    botao = 'Enviar'
  }
  return `<form class="status-card ac-vez" id="ac-acao" data-acao="${v.acao}"><h2 class="ac-h">${esc(v.titulo)}</h2>
    ${px ? `<p class="ac-prazo ${px.cls}">Prazo: ${psqData(v.prazo)}, ${px.txt}</p>` : ''}<p class="ac-txt ac-pre">${esc(v.texto)}</p>${extra}${corpo}
    <p class="ac-erro" role="alert" hidden></p><button class="btn btn-primary" type="submit">${botao}</button></form>`
}
// Em campo (migration 403): idas, equipe e credenciais, coletas, relatório público
function campoHTML() {
  const d = _ficha, c = d?.campo, et = d?.pesquisa.etapa
  if (!c) return ''
  const campo = et === 'em_campo', ativas = (c.credenciais || []).filter(k => k.situacao !== 'cancelada')
  const linhaDoc = (t, sub, sit, cls, bt) => `<li class="doc-item"><div class="doc-nome"><b>${t}</b><small>${sub}</small></div><span class="ac-sit ${cls}">${sit}</span>${bt || ''}</li>`
  const b = (a, id, rot) => `<button type="button" class="btn btn-secondary" data-campo="${a}" data-id="${esc(id)}">${rot}</button>`
  const idas = (c.idas || []).map(i => linhaDoc(`${psqData(i.inicio)} a ${psqData(i.fim)}`, `${esc(i.local)} · ${esc((i.quem || []).join(', '))}${i.resposta ? '<br>' + esc(i.resposta) : ''}`, PSQ_IDA[i.situacao], { confirmada: 'aceito', recusada: 'recusado' }[i.situacao] || '',
    campo && ['pedida', 'confirmada', 'falta_termo'].includes(i.situacao) && !i.entrada_em ? b('cancelar', i.id, 'Cancelar') : '')).join('')
  const falta = campo && (c.idas || []).find(i => i.situacao === 'falta_termo')
  const campoF = (r, x, dica) => `<label class="ac-campo">${r}${x}${dica ? `<small>${dica}</small>` : ''}</label>`
  const form = (id, titulo, corpo, bt) => `<details class="ac-extra"><summary>${titulo}</summary><form data-form="${id}">${corpo}<p class="ac-erro" role="alert" hidden></p><button class="btn btn-primary" type="submit">${bt}</button></form></details>`
  const seguro = (d.documentos || []).some(x => x.tipo === 'seguro_vida' && ['enviado', 'aceito'].includes(x.situacao))
  const nc = (c.coletas || []).filter(k => k.conferida === false).length
  const pode = (d.relatorios || []).some(r => r.tipo === 'final' && r.status === 'aprovado'), pub = !!d.pesquisa.relatorio_publico_em
  return `${falta ? `<form class="status-card ac-vez" data-form="riscos" data-id="${esc(falta.id)}"><h2 class="ac-h">Falta o Termo de Assunção de Riscos</h2><p class="ac-txt">${esc(falta.resposta || '')}</p><p class="ac-txt"><button type="button" class="btn btn-secondary" data-imp="riscos">Abrir o termo já preenchido</button></p>
      ${arq('arq', 'Termo assinado')}<p class="ac-erro" role="alert" hidden></p><button class="btn btn-primary" type="submit">Enviar o termo</button></form>` : ''}
    ${campo || idas ? `<div class="status-card" id="ac-idas"><h2 class="ac-h">Idas a campo</h2>${idas ? `<ul class="doc-list">${idas}</ul>` : '<p class="ac-txt">Avise cada ida antes. O gestor da UC responde por aqui.</p>'}
      ${campo && !d.pesquisa.suspensa_em ? form('ida', 'Pedir uma ida a campo', `${campoF('Primeiro dia', `<input type="date" name="inicio" min="${c.primeira_ida}">`, `A partir de ${psqData(c.primeira_ida)} (5 dias úteis). Com alojamento, a partir de ${psqData(c.primeira_ida_alojamento)}.`)}${campoF('Último dia', '<input type="date" name="fim">')}
        ${campoF('Onde', '<input name="local">')}${campoF('O que será feito', '<textarea name="atividades" rows="3"></textarea>')}${campoF('Apoio que precisa da UC (se precisar)', '<input name="apoio">')}
        <label class="ac-marca"><input type="checkbox" name="alojamento"> Preciso de alojamento</label><fieldset class="ac-marcas"><legend>Quem vai</legend>${ativas.map(k => `<label class="ac-marca"><input type="checkbox" name="gente" value="${esc(k.id)}"> ${esc(k.nome)}</label>`).join('')}</fieldset>
        ${arq('seguro', seguro ? 'Seguro de vida (só se mudou)' : 'Seguro de vida de quem vai')}${campoF('Seguro válido até', '<input type="date" name="seguro_ate">')}`, 'Pedir a ida') : ''}</div>` : ''}
    <div class="status-card" id="ac-equipe"><h2 class="ac-h">Equipe e credenciais</h2><p class="ac-txt">Cada pessoa leva a sua credencial na UC. No celular, ela abre no <a href="pesquisa-campo.html">app de campo</a>, até sem internet. Para a equipe entrar no app com a conta dela, abra o app, toque em <b>Equipe</b> e em <b>Convidar para o app</b>.</p>
      <ul class="doc-list">${(c.equipe_pendente || []).map(e => linhaDoc(esc(e.nome), 'Envie o Termo de Compromisso assinado por esta pessoa', 'Aguarda a SEMA', '')).join('')}${(c.credenciais || []).map(k => linhaDoc(esc(k.nome), esc(k.numero), PSQ_SIT_CRED[k.situacao], k.situacao === 'valida' ? 'aceito' : 'recusado', campo && k.equipe_id && k.situacao !== 'cancelada' ? b('retirar', k.equipe_id, 'Tirar') : '')).join('')}</ul>
      ${ativas.length ? '<p class="ac-txt" style="margin-top:12px"><button type="button" class="btn btn-secondary" data-imp="credenciais">Imprimir credenciais</button></p>' : ''}
      ${campo ? form('equipe', 'Incluir pessoa na equipe', `${campoF('Nome completo', '<input name="nome">')}${campoF('CPF', '<input name="cpf" inputmode="numeric">')}${campoF('E-mail', '<input name="email" type="email">')}${campoF('Função', `<select name="funcao">${Object.entries(PSQ_FUNCOES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`)}${arq('arq', 'Termo de Compromisso assinado por essa pessoa')}`, 'Pedir a inclusão') : ''}</div>
    ${d.pesquisa.coleta_biologica ? `<div class="status-card" id="ac-coletas"><h2 class="ac-h">Coletas</h2><p class="ac-txt">${(c.coletas || []).length ? `${c.coletas.length} registrada(s). A planilha traz o que a norma pede no relatório de coleta. Para corrigir uma delas, use o <a href="pesquisa-campo.html">app de campo</a>.${nc ? ` <b>${nc === 1 ? '1 não confere' : nc + ' não conferem'}, segundo a SEMA: corrija.</b>` : ''}` : 'Registre as coletas no <a href="pesquisa-campo.html">app de campo</a>, com foto. Depois, a planilha do relatório sai pronta daqui.'}</p>${(c.coletas || []).length ? '<button type="button" class="btn btn-secondary" data-imp="coletas">Baixar planilha das coletas</button>' : ''}</div>` : ''}
    ${pode ? `<div class="status-card"><h2 class="ac-h">Relatório final na consulta pública</h2><p class="ac-txt">${pub ? 'Qualquer pessoa pode ler o seu relatório final na página de pesquisas nas UCs.' : 'O título e o resumo já são públicos. O relatório só aparece se você liberar.'}</p>${b('publicar', pub ? '0' : '1', pub ? 'Tirar da consulta pública' : 'Liberar o relatório')}</div>` : ''}`
}
function docsHTML() {
  if (!_ficha) return `<div class="status-card"><h2 class="ac-h">Documentos</h2><p class="ac-txt">${(_pesquisa.documentos || []).length} documento(s) no processo.</p>${_logado ? '<p class="ac-txt">Esta pesquisa não está na sua conta.</p>' : AVISO_LOGIN}</div>`
  const aberta = !['encerrada', 'arquivada'].includes(_ficha.pesquisa.etapa)
  const itens = (_ficha.documentos || []).filter(x => x.situacao !== 'substituido').map(x => `<li class="doc-item"><div class="doc-nome"><b>${esc(x.tipo_nome)}</b><small>${esc(x.nome)}, ${psqData(x.criado_em)}</small>${x.motivo ? `<small class="ac-motivo">${esc(x.motivo)}</small>` : ''}</div>
      <span class="ac-sit ${x.situacao}">${PSQ_SIT_DOC[x.situacao]}</span>${x.caminho ? `<button type="button" class="btn btn-secondary" data-doc="${esc(x.caminho)}">Abrir</button>` : ''}</li>`).join('')
  const troca = _ficha.pesquisa.etapa === 'submetida' && !_ficha.pesquisa.complementacao_solicitada
  return `<div class="status-card" id="ac-docs"><h2 class="ac-h">Documentos</h2><ul class="doc-list">${itens || '<li class="ac-txt">Nenhum documento ainda.</li>'}</ul>
    ${troca && aberta ? `<form class="ac-extra" id="ac-extra"><label class="ac-campo">Trocar ou acrescentar um documento<select name="tipo">${(_ficha.exigidos || []).map(x => `<option value="${esc(x.tipo)}">${esc(x.nome)}</option>`).join('')}<option value="outro">Outro documento</option></select></label>${arq('arq', 'Arquivo')}<p class="ac-erro" role="alert" hidden></p><button class="btn btn-secondary" type="submit">Enviar documento</button></form>` : ''}</div>`
}
function desenhar() {
  const p = _pesquisa, d = _ficha, q = d?.pesquisa || p, hist = d ? d.historico : (p.historico || []).map(h => ({ para: h.etapa_nova, texto: h.observacao, em: h.criado_em }))
  const dec = d ? (d.decisoes || []) : []
  $('resultado').innerHTML = `
    <div class="status-card"><div class="status-header"><div><div class="status-numero">${esc(p.numero_processo || '—')}</div><h1 class="status-titulo">${esc(p.titulo)}</h1></div>
        <span class="etapa-badge${p.etapa === 'arquivada' ? ' danger' : ''}">${esc((PSQ_ETAPAS[p.etapa] || {}).portal || psqEtapa(p.etapa))}</span></div>
      ${passosHTML(p.etapa)}
      ${p.inadimplente ? '<p class="ac-erro">Há relatório vencido. Enquanto ele não for entregue, não é possível pedir nova pesquisa.</p>' : ''}
      <div class="info-grid">${linha('Pesquisador', esc(p.pesquisador_nome))}${linha('UC', esc(p.uc_nome || d?.uc?.nome))}${linha('Período', psqData(p.data_inicio_prevista) + ' a ' + psqData(p.data_fim_prevista))}${linha('Enviada em', psqData(p.criado_em))}</div>
      ${p.aap_numero ? `<div class="aap-box"><div><div class="aap-sub">Autorização de Acesso e Pesquisa</div><div class="aap-num">${esc(p.aap_numero)}</div>
        <div class="aap-val">${q.suspensa_em ? 'Suspensa: não vá a campo' : psqDias(p.aap_validade) < 0 ? 'Venceu em ' + psqData(p.aap_validade) : 'Válida até ' + psqData(p.aap_validade)}</div></div>
        ${d && q.aap_pdf_path ? `<button type="button" class="btn btn-secondary" data-doc="${esc(q.aap_pdf_path)}">Baixar PDF</button>` : ''}</div>` : ''}
    </div>
    ${acaoHTML()}
    ${dec.length ? `<div class="status-card"><h2 class="ac-h">Decisão da Diretoria</h2>${dec.map(x => `<p class="ac-txt"><b>${x.autorizada ? 'Autorizada' : 'Negada'}</b> em ${psqData(x.criado_em)}</p><p class="ac-txt ac-pre">${esc(x.texto)}</p>${x.condicionantes ? `<p class="ac-txt ac-pre"><b>Condições:</b> ${esc(x.condicionantes)}</p>` : ''}`).join('')}</div>` : ''}
    ${campoHTML()}
    ${docsHTML()}
    <div class="status-card"><h2 class="ac-h">Histórico</h2><ol class="ac-tempo">${(hist || []).slice().sort((a, b) => String(b.em).localeCompare(a.em)).map(h => `<li><b>${esc(psqEtapa(h.para))}</b><small>${psqDataHora(h.em)}</small>${h.texto ? `<span>${esc(h.texto)}</span>` : ''}</li>`).join('') || '<li>Sem registros.</li>'}</ol></div>`
}

const _rpc = async (n, a) => { const { data, error } = await db.rpc(n, a); if (error) throw new Error(psqMsg(error)); return data }
const FORMS = {
  ida: async (v, f, id) => {
    const quem = [...f.querySelectorAll('[name=gente]:checked')].map(x => x.value)
    if (!quem.length) throw new Error('Marque quem vai.')
    if (v.seguro?.size) { await psqEnviarDoc(db, id, 'seguro_vida', v.seguro, v.seguro_ate ? { validade: v.seguro_ate } : {}); f.elements.seguro.value = '' }
    await _rpc('pesq_ida_pedir', { p: { pesquisa_id: id, inicio: v.inicio, fim: v.fim, local: v.local, atividades: v.atividades, apoio: v.apoio, alojamento: !!v.alojamento, participantes: quem } })
  },
  equipe: async (v, f, id) => {
    if (!v.arq?.size) throw new Error('Escolha o Termo de Compromisso assinado.')
    if (!f.dataset.incluida) { await _rpc('pesq_equipe_incluir', { p_id: id, m: { nome: v.nome, cpf: v.cpf, email: v.email, funcao: v.funcao } }); f.dataset.incluida = '1' }   // repetir depois de falha não duplica a pessoa
    await psqEnviarDoc(db, id, 'termo_compromisso', v.arq)
  },
  riscos: async (v, f, id) => {
    if (!v.arq?.size) throw new Error('Escolha o termo assinado.')
    await psqEnviarDoc(db, id, 'termo_riscos', v.arq); await _rpc('pesq_ida_termo', { p_ida: f.dataset.id })
  },
}
document.addEventListener('submit', async ev => {
  const f = ev.target
  if (f.dataset.form) {
    ev.preventDefault()
    const b = f.querySelector('[type=submit]'), er = f.querySelector('.ac-erro'), rot = b.textContent
    b.disabled = true; b.textContent = 'Enviando…'; er.hidden = true
    try { await FORMS[f.dataset.form](Object.fromEntries(new FormData(f)), f, _ficha.pesquisa.id); toastPub('Enviado'); await buscar() } catch (e) { er.textContent = psqMsg(e); er.hidden = false; b.disabled = false; b.textContent = rot }
    return
  }
  if (f.id === 'form-busca') { ev.preventDefault(); return buscar() }
  if (!['ac-acao', 'ac-extra'].includes(f.id)) return
  ev.preventDefault()
  const b = f.querySelector('[type=submit]'), er = f.querySelector('.ac-erro'), rot = b.textContent, v = Object.fromEntries(new FormData(f)), id = _ficha.pesquisa.id
  b.disabled = true; b.textContent = 'Enviando…'; er.hidden = true
  const rpc = async (n, a) => { const { error } = await db.rpc(n, a); if (error) throw new Error(psqMsg(error)) }
  let enviou = false
  try {
    const tem = Object.entries(v).filter(([k, x]) => x instanceof File && x.size)
    if (f.id === 'ac-extra') { if (!v.arq?.size) throw new Error('Escolha o arquivo.'); await psqEnviarDoc(db, id, v.tipo, v.arq) }
    else {
      const a = f.dataset.acao
      if (['termo', 'relatorios'].includes(a) && !tem.length) throw new Error('Escolha o arquivo.')
      // documentos soltos primeiro: a declaração da coleção precisa estar lá antes do relatório final
      for (const [k, x] of tem.filter(([k]) => k.startsWith('doc:'))) { await psqEnviarDoc(db, id, k.slice(4), x); enviou = true; f.elements[k].value = '' }
      for (const [k, x] of tem.filter(([k]) => k.startsWith('rel:'))) {
        const r = _ficha.relatorios.find(y => y.id === k.slice(4))
        const doc = await psqEnviarDoc(db, id, 'relatorio_' + (r.tipo === 'complementar' ? 'parcial' : r.tipo), x); enviou = true
        await rpc('pesq_relatorio_entregar', { p_rel: r.id, p_doc: doc })
      }
      if (a === 'complemento') await rpc('pesq_responder_complemento', { p_id: id, p_texto: v.t })
      if (a === 'manifestar') await rpc('pesq_manifestar', { p_id: id, p_texto: v.t })
      if (a === 'campo') await rpc('pesq_campo_concluir', { p_id: id, p_fim: v.f || null, p_retirada: v.t })
    }
    toastPub('Enviado')
    await buscar()
  } catch (e) {
    const msg = psqMsg(e)
    if (enviou) { await buscar(); const x = document.querySelector('#ac-acao .ac-erro'); if (x) { x.textContent = msg; x.hidden = false } else toastPub(msg, true); return }
    er.textContent = msg; er.hidden = false; b.disabled = false; b.textContent = rot
  }
})
document.addEventListener('click', async ev => {
  const imp = ev.target.closest('[data-imp]')?.dataset.imp, ac = ev.target.closest('[data-campo]')
  if (imp) {
    const d = _ficha
    if (imp === 'coletas') return psqBaixar('coletas.csv', psqColetasCSV(d.campo.coletas), 'text/csv')
    const ok = imp === 'termo' ? psqImprimir('Termo de Compromisso', psqTermoHTML(d)) : imp === 'riscos' ? psqImprimir('Termo de Assunção de Riscos', psqRiscosHTML(d, d.campo.idas.find(i => i.situacao === 'falta_termo'))) : psqImprimirCredenciais(d, d.campo.credenciais)
    if (!ok) toastPub('O navegador bloqueou a janela. Permita e tente de novo.', true)
    return
  }
  if (ac) {
    const id = ac.dataset.id, a = ac.dataset.campo
    try {
      if (a === 'publicar') await _rpc('pesq_relatorio_liberar', { p_id: _ficha.pesquisa.id, p_liberar: id === '1' })
      else {
        // segundo toque confirma: sem janela do navegador
        if (ac.dataset.certeza !== '1') { ac.dataset.certeza = '1'; ac.textContent = a === 'retirar' ? 'Tirar mesmo?' : 'Cancelar mesmo?'; setTimeout(() => { ac.dataset.certeza = ''; ac.textContent = a === 'retirar' ? 'Tirar' : 'Cancelar' }, 5000); return }
        if (a === 'retirar') await _rpc('pesq_equipe_retirar', { p_equipe: id }); else await _rpc('pesq_ida_cancelar', { p_ida: id, p_motivo: 'Cancelada pelo pesquisador no portal' })
      }
      toastPub('Pronto'); await buscar()
    } catch (e) { toastPub(psqMsg(e), true) }
    return
  }
  const el = ev.target.closest('[data-doc]')
  if (!el) return
  const w = window.open('', '_blank')        // aberta antes da espera, senão o navegador bloqueia
  const { data, error } = await db.storage.from(PSQ_BUCKET).createSignedUrl(el.dataset.doc, 300)
  if (error || !data?.signedUrl) { w?.close(); return toastPub('Não foi possível abrir o documento', true) }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl
})
