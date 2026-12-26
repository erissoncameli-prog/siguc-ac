// Gestão de Pesquisa: mesa da SEMA (migrations 400 a 400c). Quadro por etapa, "é a sua vez", ficha em gaveta.
// Rótulos e prazos em js/pesquisa-regras.js. O banco diz o que a pessoa pode (`posso`) e de quem é a vez (`vez`).
const PSM = { lista: [], ucs: [], usuarios: [], ficha: null, filtro: { uc: '', busca: '', rapido: '', fechadas: false } }
const PSM_COLUNAS = [
  { id: 'conferencia', rotulo: 'Conferência', vazio: 'Nenhum pedido novo.' },
  { id: 'pareceres', rotulo: 'Pareceres', vazio: 'Nenhum parecer em andamento.' },
  { id: 'decisao', rotulo: 'Decisão', vazio: 'Nada para decidir.' },
  { id: 'termos', rotulo: 'Termo e autorização', vazio: 'Nada aguardando o termo.' },
  { id: 'campo', rotulo: 'Campo e relatórios', vazio: 'Nenhuma pesquisa em campo.' },
]
const psmMinha = p => (p.vez || []).some(v => v.eu)
const psmVencida = p => (psqDias(p.prazo) ?? 1) < 0
const PSM_RAPIDOS = {
  minha: { f: psmMinha, t: ['pedido espera por você', 'pedidos esperam por você'], c: 'alerta' },
  vencida: { f: p => psmVencida(p) && !p.com_pesquisador, t: ['com prazo da SEMA vencido', 'com prazo da SEMA vencido'], c: 'erro' },
  pesquisador: { f: p => p.com_pesquisador, t: ['aguarda o pesquisador', 'aguardam o pesquisador'], c: '' },
  problema: { f: p => p.suspensa || p.inadimplente, t: ['suspensa ou com relatório vencido', 'suspensas ou com relatório vencido'], c: 'erro' },
}

async function psmIniciar() {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  document.getElementById('app').innerHTML = gerarLayout('Pesquisas', 'pesquisas') +
    `<div class="fade-in"><div class="imd" id="ps">${skeletonBlocoHTML(8)}</div></div></div></div></div>`
  const g = document.createElement('aside')
  g.className = 'mesa-ov mesa-gaveta imd-ficha ps-ficha'
  g.id = 'ps-ficha'
  g.hidden = true
  g.dataset.pilha = 'propria'
  g.setAttribute('aria-label', 'Ficha da pesquisa')
  document.body.appendChild(g)
  document.addEventListener('click', psmClique)
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && PSM.ficha && !document.querySelector('.modal-overlay.aberto') && !(typeof guiaEstaAberto === 'function' && guiaEstaAberto())) psmFecharFicha()
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('.imd-card[data-ps-abrir]')) { ev.preventDefault(); psmAbrir(ev.target.dataset.psAbrir) }
  })
  const [ucs, us] = await Promise.all([
    db.from('unidades_conservacao').select('id,nome').order('nome'),
    db.from('usuarios').select('id,nome_completo,perfil').eq('ativo', true).order('nome_completo'),
  ])
  PSM.ucs = ucs.data || []; PSM.usuarios = us.data || []
  await psmRecarregar()
  if (typeof _sigucBarCompleta === 'function') _sigucBarCompleta()
  const id = new URLSearchParams(location.search).get('pesquisa')
  if (id) psmAbrir(id)
}

async function psmRecarregar() {
  const { data, error } = await db.rpc('pesq_painel')
  if (error) { document.getElementById('ps').innerHTML = `<p class="imd-erro">Não foi possível carregar as pesquisas: ${esc(psqMsg(error))}</p>`; return }
  PSM.lista = Array.isArray(data) ? data : []
  psmDesenhar()
}

const psmNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
function psmFiltrar() {
  const f = PSM.filtro, b = psmNorm(f.busca)
  return PSM.lista.filter(p => (!f.uc || p.uc_id === f.uc) && (!f.rapido || PSM_RAPIDOS[f.rapido].f(p))
    && (!b || psmNorm([p.numero, p.titulo, p.pesquisador, p.instituicao, p.aap_numero, p.sei].join(' ')).includes(b)))
}

function psmDesenhar() {
  const el = document.getElementById('ps'), f = PSM.filtro, vis = psmFiltrar()
  const abertas = PSM.lista.filter(p => (PSQ_ETAPAS[p.etapa] || {}).coluna !== 'fechadas')
  const hoje = Object.entries(PSM_RAPIDOS).map(([id, r]) => {
    const n = abertas.filter(r.f).length
    return n ? `<button type="button" class="imd-hoje-c ${r.c}${f.rapido === id ? ' on' : ''}" data-ps-rapido="${id}" aria-pressed="${f.rapido === id}"><span class="imd-hoje-n">${n}</span><span>${r.t[n === 1 ? 0 : 1]}</span></button>` : ''
  }).join('')
  const fechadas = vis.filter(p => !PSM_COLUNAS.some(c => c.id === (PSQ_ETAPAS[p.etapa] || { coluna: 'conferencia' }).coluna))
  const ucs = [...new Map(PSM.lista.filter(p => p.uc_id).map(p => [p.uc_id, p.uc])).entries()].sort((a, b) => String(a[1]).localeCompare(b[1]))
  el.innerHTML = `
    <div class="imd-topo">
      <div><h2 class="imd-titulo">Pesquisas nas UCs</h2>
        <p class="imd-sub">Do pedido ao relatório final, pela Instrução Normativa SEMAPI nº 1/2021. A Diretoria Técnica decide depois de dois pareceres. Para conferir credencial na UC, abra no celular o <a href="pesquisa-campo.html">app de campo</a>.</p></div>
      <div class="imd-docs"><button type="button" class="btn btn-secondary" data-ps="acervo">Estudos publicados</button>${psmPodeNova() ? `<button type="button" class="btn btn-primary" onclick="abrirModalNova()">${bico('plus')} Nova pesquisa</button>` : ''}</div>
    </div>
    <div class="imd-hoje" id="ps-hoje" aria-label="O que pede ação hoje">${hoje || `<p class="imd-hoje-vazio">${bico('check')} Nada pede ação hoje.</p>`}
      ${f.rapido ? '<button type="button" class="btn btn-xs btn-secondary" data-ps-rapido="">Mostrar tudo</button>' : ''}</div>
    <div class="imd-filtros">
      <select class="form-control imd-sel" id="ps-uc" aria-label="Unidade de conservação"><option value="">Todas as UCs</option>
        ${ucs.map(([id, n]) => `<option value="${esc(id)}"${f.uc === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <input class="form-control imd-busca" id="ps-busca" type="search" placeholder="Buscar título, pesquisador, número…" aria-label="Buscar" value="${esc(f.busca)}">
      <button type="button" class="mesa-chip${f.fechadas ? ' on' : ''}" aria-pressed="${f.fechadas}" data-ps="fechadas">Encerradas e arquivadas (${fechadas.length})</button>
    </div>
    ${f.fechadas ? psmFechadasHTML(fechadas) : `<div class="imd-quadro ps-quadro" id="ps-corpo">${PSM_COLUNAS.map(c => {
      const it = vis.filter(p => (PSQ_ETAPAS[p.etapa] || { coluna: 'conferencia' }).coluna === c.id)
      return `<section class="imd-col" aria-label="${c.rotulo}"><header class="imd-col-cab"><span>${c.rotulo}</span><span class="imd-col-n">${it.length}</span></header>
        <div class="imd-col-lista">${it.length ? it.map(psmCartao).join('') : `<p class="imd-vazio">${c.vazio}</p>`}</div></section>`
    }).join('')}</div>`}`
  el.querySelector('#ps-uc').addEventListener('change', ev => { f.uc = ev.target.value; psmDesenhar() })
  el.querySelector('#ps-busca').addEventListener('input', ev => {
    f.busca = ev.target.value; clearTimeout(PSM._t)
    PSM._t = setTimeout(() => { psmDesenhar(); const b = document.getElementById('ps-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length) }, 250)
  })
}
const psmPodeNova = () => ['super_admin', 'gestor', 'tecnico'].includes(appState.perfil)
const psmPrazoHTML = d => { const x = psqPrazo(d); return x ? `<span class="imd-prazo ${x.cls}">${bico('clock')} ${x.txt}</span>` : '' }

function psmCartao(p) {
  const vez = (p.vez || [])
  const quem = p.com_pesquisador ? 'Com o pesquisador' : vez.length ? [...new Set(vez.map(v => v.tarefa))].map(t => `${t}: ${vez.filter(v => v.tarefa === t).map(v => v.nome).join(' ou ')}`).join('; ') : p.etapa === 'termos' ? 'Aguarda o termo do pesquisador' : p.etapa === 'em_campo' ? 'Em campo' : psqEtapa(p.etapa)
  return `<article class="imd-card" data-ps-abrir="${esc(p.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(p.titulo)}">
    <div class="imd-card-l1"><span class="imd-prot">${esc(p.numero || 'sem número')}</span><span class="imd-chip">${esc(PSQ_TIPOS[p.tipo] || p.tipo)}</span></div>
    <div class="imd-card-tit">${esc(p.titulo)}</div>
    <div class="imd-card-meta">${esc([p.pesquisador, p.uc || 'UC não informada'].filter(Boolean).join(' · '))}</div>
    <div class="imd-card-sit">${psmPrazoHTML(p.prazo)}${p.rodada > 1 ? '<span>parecer definitivo</span>' : ''}${p.suspensa ? '<span class="ps-mal">suspensa</span>' : ''}${p.inadimplente ? '<span class="ps-mal">relatório vencido</span>' : ''}</div>
    <div class="ps-vez${psmMinha(p) ? ' eu' : ''}">${psmMinha(p) ? '<b>Sua vez:</b> ' + esc(vez.find(v => v.eu).tarefa) : esc(quem)}</div>
  </article>`
}
function psmFechadasHTML(l) {
  return `<div class="card table-wrap" id="ps-corpo"><table class="tabela"><thead><tr><th>Processo</th><th>Pesquisa</th><th>UC</th><th>Situação</th></tr></thead><tbody>
    ${l.length ? l.map(p => `<tr><td class="imd-prot">${esc(p.numero || '—')}</td><td><button type="button" class="ps-link" data-ps-abrir="${esc(p.id)}">${esc(p.titulo)}</button><div class="imd-card-meta">${esc(p.pesquisador || '')}</div></td>
      <td>${esc(p.uc || '—')}</td><td>${esc(PSQ_RESULTADO[p.resultado] || psqEtapa(p.etapa))}</td></tr>`).join('') : '<tr><td colspan="4">Nenhuma pesquisa encerrada ou arquivada.</td></tr>'}
  </tbody></table></div>`
}

// ── Ficha ───────────────────────────────────────────────────
async function psmAbrir(id, manter) {
  const el = document.getElementById('ps-ficha')
  if (!manter) {
    PSM._origem = document.activeElement
    el.hidden = false
    el.innerHTML = `<div class="imd-ficha-cab"><span>Carregando…</span><button type="button" class="modal-close" data-ps="fechar" data-fechar aria-label="Fechar">${bico('x')}</button></div>${skeletonBlocoHTML(8)}`
    requestAnimationFrame(() => el.classList.add('aberta'))
  }
  const [{ data, error }, campo] = await Promise.all([db.rpc('pesq_detalhe', { p_id: id }), db.rpc('pesq_campo', { p_id: id })])
  if (error || !data) { const s = el.querySelector('.imd-ficha-cab span'); if (s) s.textContent = error ? psqMsg(error) : 'Pesquisa não encontrada'; return }
  const topo = manter ? el.querySelector('.imd-ficha-corpo')?.scrollTop : 0
  data.campo = data.pesquisa.aap_numero ? campo.data || {} : null
  PSM.ficha = data
  el.innerHTML = psmFichaHTML(data)
  if (topo) el.querySelector('.imd-ficha-corpo').scrollTop = topo
  if (!manter) el.querySelector('.modal-close').focus()
  history.replaceState(null, '', location.pathname + '?pesquisa=' + encodeURIComponent(id))
}
function psmFecharFicha() {
  const el = document.getElementById('ps-ficha')
  el.classList.remove('aberta')
  setTimeout(() => { el.hidden = true }, 220)
  PSM.ficha = null
  history.replaceState(null, '', location.pathname)
  PSM._origem?.focus?.()
}
const psmAtualizar = async () => { const id = PSM.ficha?.pesquisa.id; await Promise.all([psmRecarregar(), id ? psmAbrir(id, true) : null]) }

const psmBtn = (acao, rot, cls) => `<button type="button" class="btn btn-sm ${cls || 'btn-secondary'}" data-ps="${acao}">${rot}</button>`
function psmProximo(d) {
  const p = d.pesquisa, q = d.posso || {}, ex = d.exigidos || [], falta = ex.filter(x => x.situacao !== 'aceito')
  const quem = (d.vez || []).map(v => v.nome).filter((n, i, a) => a.indexOf(n) === i).join(' ou ')
  let t = '', b = ''
  if (p.complementacao_solicitada) {
    t = `Com o pesquisador, que responde até ${psqData(p.complementacao_prazo)}: ${p.complementacao_motivo || ''}`
    if (q.conferir && psqDias(p.complementacao_prazo) < 0) b = psmBtn('arquivar', 'Arquivar por falta de resposta')
  } else if (p.etapa === 'submetida') {
    t = falta.length ? [['enviado', 'Para conferir'], ['falta', 'Falta o pesquisador enviar'], ['recusado', 'Recusado']].map(([k, r]) => { const l = falta.filter(x => x.situacao === k); return l.length ? `${r}: ${l.map(x => x.nome).join(', ')}.` : '' }).filter(Boolean).join(' ') : 'Todos os documentos foram aceitos. Já dá para pedir os pareceres.'
    if (q.conferir) b = (falta.length ? '' : psmBtn('concluir-conferencia', 'Pedir os pareceres', 'btn-primary')) + psmBtn('complemento', 'Pedir correção ao pesquisador', falta.some(x => x.situacao === 'falta' || x.situacao === 'recusado') ? 'btn-primary' : '')
  } else if (p.etapa === 'pareceres') {
    const dado = s => (d.pareceres || []).some(r => r.setor === s && r.rodada === p.rodada && !r.superado)
    t = `${p.rodada > 1 ? 'Parecer definitivo, depois da manifestação. ' : ''}UC: ${dado('uc') ? 'parecer dado' : 'com ' + (d.pareceristas?.uc || 'ninguém definido')}. Biodiversidade: ${dado('biodiversidade') ? 'parecer dado' : 'com ' + (d.pareceristas?.biodiversidade || 'ninguém definido')}.`
    if (falta.length) t += ' Há documento novo para conferir antes.'
    b = (q.parecer_uc && !dado('uc') && !falta.length ? psmBtn('parecer-uc', 'Dar o parecer da UC', 'btn-primary') : '') + (q.parecer_bio && !dado('biodiversidade') && !falta.length ? psmBtn('parecer-bio', 'Dar o parecer da biodiversidade', 'btn-primary') : '')
      + (q.conferir || q.parecer_uc || q.parecer_bio ? psmBtn('complemento', 'Pedir correção ao pesquisador') : '')
  } else if (p.etapa === 'decisao') {
    t = `Os dois pareceres estão prontos. A decisão é da Diretoria Técnica${quem ? ' (' + quem + ')' : ''}.`
    if (q.decidir) b = psmBtn('decidir', 'Decidir', 'btn-primary')
  } else if (p.etapa === 'manifestacao') {
    t = `Negada na primeira decisão. O pesquisador pode se manifestar até ${psqData(p.prazo_etapa)}.`
    if (q.conferir && psqDias(p.prazo_etapa) < 0) b = psmBtn('arquivar', 'Arquivar por falta de resposta')
  } else if (p.etapa === 'termos') {
    t = falta.length ? (falta[0].situacao === 'enviado' ? 'O Termo de Compromisso chegou. Confira as assinaturas da equipe e da instituição.' : `Autorizada. Falta o Termo de Compromisso assinado, até ${psqData(p.prazo_etapa)}.`) : 'Termo aceito. Falta emitir a autorização.'
    b = (q.emitir && !falta.length ? psmBtn('emitir', 'Emitir a autorização', 'btn-primary') : '') + (q.conferir && falta.length ? psmBtn('complemento', 'Pedir correção ao pesquisador') : '')
      + (q.conferir && falta.length && psqDias(p.prazo_etapa) < 0 ? psmBtn('arquivar', 'Arquivar por falta de resposta') : '')
  } else if (p.etapa === 'em_campo') {
    const ida = (d.campo?.idas || []).filter(i => i.situacao === 'pedida').length, ent = (d.campo?.equipe_pendente || []).length
    t = ida ? 'Há ida a campo para responder. Veja abaixo, em Idas a campo.' : ent ? 'Há mudança na equipe para conferir. Veja abaixo, em Equipe e credenciais.' : p.suspensa_em ? `Autorização suspensa em ${psqData(p.suspensa_em)}: ${p.suspensa_motivo}` : `Autorização ${p.aap_numero}, válida até ${psqData(p.aap_validade)}.`
    if (q.conferir) b = psmBtn('campo', 'Registrar o fim do campo')
  } else if (p.etapa === 'relatorios') {
    const r = (d.relatorios || []).filter(x => x.status !== 'aprovado')
    t = r.length ? r.map(x => `${PSQ_REL[x.tipo]}: ${PSQ_SIT_REL[x.status].toLowerCase()}${x.status === 'entregue' ? '' : ' (' + psqData(x.prazo) + ')'}`).join('. ') + '.' : 'Todos os relatórios foram aprovados.'
    if (q.emitir && !r.length) b = psmBtn('encerrar', 'Encerrar a pesquisa', 'btn-primary')
  } else t = PSQ_RESULTADO[p.resultado] || psqEtapa(p.etapa)
  return { t, b }
}
const psmLinha = (r, v) => v ? `<div class="imd-dl-l"><dt>${r}</dt><dd>${v}</dd></div>` : ''
const psmSec = (t, h) => h ? `<section class="imd-sec"><h4>${t}</h4>${h}</section>` : ''

function psmDocsHTML(d) {
  const docs = d.documentos || [], q = d.posso || {}, fechado = ['encerrada', 'arquivada'].includes(d.pesquisa.etapa)
  const faltam = (d.exigidos || []).filter(x => x.situacao === 'falta').map(x => `<li class="ps-doc"><div class="ps-doc-n">${esc(x.nome)}<small>${esc(x.base || '')}</small></div><span class="ps-sit falta">${PSQ_SIT_DOC.falta}</span></li>`).join('')
  const linha = x => `<li class="ps-doc${x.situacao === 'substituido' ? ' velho' : ''}"><div class="ps-doc-n">${esc(x.tipo_nome || x.tipo)}${x.versao > 1 || x.situacao === 'substituido' ? ` · versão ${x.versao}` : ''}
      <small>${esc(x.nome)} · ${psqTam(x.tamanho)} · ${psqData(x.criado_em)}${x.nivel === 'pessoal' ? ' · dado pessoal' : ''}</small>${x.motivo ? `<small class="ps-motivo">${esc(x.motivo)}</small>` : ''}</div>
      <span class="ps-sit ${x.situacao}">${PSQ_SIT_DOC[x.situacao]}</span>
      ${x.caminho ? `<button type="button" class="btn btn-xs ${q.conferir && x.situacao === 'enviado' && !fechado ? 'btn-primary' : 'btn-secondary'}" data-ps-doc="${esc(x.id)}">${q.conferir && x.situacao === 'enviado' && !fechado ? 'Conferir' : 'Abrir'}</button>` : '<small class="ps-doc-res">restrito</small>'}</li>`
  const atuais = docs.filter(x => x.situacao !== 'substituido'), velhos = docs.filter(x => x.situacao === 'substituido')
  return `<ul class="ps-docs">${faltam}${atuais.map(linha).join('')}</ul>
    ${velhos.length ? `<details class="ps-velhos"><summary>Versões anteriores (${velhos.length})</summary><ul class="ps-docs">${velhos.map(linha).join('')}</ul></details>` : ''}
    ${q.conferir && !fechado ? `<div class="imd-docs">${psmBtn('anexar', bico('paperclip') + ' Anexar documento')}</div>` : ''}`
}
// Em campo (migration 403): equipe, credenciais, idas, coletas e o que foi conferido lá
function psmCampoHTML(d) {
  const c = d.campo, conf = d.posso?.conferir && ['em_campo', 'relatorios'].includes(d.pesquisa.etapa)
  if (!c) return ''
  const b = (acao, id, rot, pri) => `<button type="button" class="btn btn-xs ${pri ? 'btn-primary' : 'btn-secondary'}" data-ps-campo="${acao}" data-id="${esc(id)}">${rot}</button>`
  const item = (t, sub, sit, cls, bt) => `<li class="ps-doc"><div class="ps-doc-n">${t}<small>${sub}</small></div>${sit ? `<span class="ps-sit ${cls}">${sit}</span>` : ''}${bt || ''}</li>`
  const idas = (c.idas || []).map(i => item(`${psqData(i.inicio)} a ${psqData(i.fim)} · ${esc(i.local)}`, `${esc((i.quem || []).join(', '))}<br>${esc(i.atividades)}${i.apoio ? '<br>Apoio pedido: ' + esc(i.apoio) : ''}${i.alojamento ? '<br>Pede alojamento' : ''}${i.resposta ? '<br>Resposta: ' + esc(i.resposta) : ''}${i.entrada_em ? '<br>Entrou em ' + psqDataHora(i.entrada_em) + (i.saida_em ? ', saiu em ' + psqDataHora(i.saida_em) : '') : ''}`,
    PSQ_IDA[i.situacao], { confirmada: 'aceito', recusada: 'recusado', pedida: 'enviado', falta_termo: 'falta' }[i.situacao] || '', conf && i.situacao === 'pedida' ? b('ida', i.id, 'Responder', true) : '')).join('')
  const pend = (c.equipe_pendente || []).map(e => item(esc(e.nome), esc(PSQ_FUNCOES[e.funcao] || e.funcao), 'Quer entrar na equipe', 'enviado', conf ? b('equipe', e.id, 'Aceitar', true) : '')).join('')
  const cred = (c.credenciais || []).map(k => item(esc(k.nome), esc(k.numero), PSQ_SIT_CRED[k.situacao], k.situacao === 'valida' ? 'aceito' : 'recusado')).join('')
  const col = (c.coletas || []).map(k => item(esc(k.nome_cientifico || k.nome_comum), `${esc(PSQ_MATERIAL[k.material])}, ${k.quantidade} ${esc(k.unidade)} · ${psqDataHora(k.coletado_em)} · ${esc(k.coletor)}${k.ameacada ? ' · espécie ameaçada' : ''}${k.conferencia_obs ? '<br>' + esc(k.conferencia_obs) : ''}`,
    k.conferida == null ? 'Sem conferir' : k.conferida ? 'Confere' : 'Não confere', k.conferida == null ? 'enviado' : k.conferida ? 'aceito' : 'recusado', conf && k.conferida == null ? b('coleta', k.id, 'Conferir', true) : '')).join('')
  const ab = (c.abordagens || []).map(a => item(`${esc(a.nome || '')}`, `${psqDataHora(a.em)} · ${esc(a.por)}${a.observacao ? '<br>' + esc(a.observacao) : ''}`, a.regular ? 'Regular' : 'Irregular', a.regular ? 'aceito' : 'recusado')).join('')
  const ul = x => x ? `<ul class="ps-docs">${x}</ul>` : ''
  return psmSec('Idas a campo', ul(idas)) + psmSec('Equipe e credenciais', ul(pend + cred) + (conf && (c.credenciais || []).some(k => k.token) ? `<div class="imd-docs">${b('imprimir', '', 'Imprimir credenciais')}</div>` : ''))
    + psmSec('Coletas', ul(col) + (col && conf ? `<div class="imd-docs">${b('csv', '', 'Baixar planilha')}</div>` : '')) + psmSec('Conferências em campo', ul(ab))
}
const PSM_CAMPO = {
  ida: id => { const i = PSM.ficha.campo.idas.find(x => x.id === id)
    return psmJanela({ titulo: `Ida de ${psqData(i.inicio)} a ${psqData(i.fim)}`, ok: 'Responder', corpo: `<p>${esc(i.local)}. ${esc(i.atividades)}</p>
      <fieldset class="ps-escolha ps-col"><legend>Resposta</legend><label><input type="radio" name="a" value="confirmada"> Confirmar</label><label><input type="radio" name="a" value="falta_termo"> Tem risco: pedir o Termo de Assunção de Riscos</label><label><input type="radio" name="a" value="recusada"> Não pode</label></fieldset>
      ${psmArea('t', 'Recado ao pesquisador', 'Obrigatório, menos para confirmar. Diga quem acompanha, o ponto de encontro ou o motivo.', 3)}`,
      fn: v => v.a ? psmRpc('pesq_ida_responder', { p_ida: id, p_resposta: v.a, p_texto: v.t }) : 'Escolha a resposta.' }) },
  equipe: id => psmJanela({ titulo: 'Aceitar na equipe', ok: 'Aceitar e emitir a credencial', corpo: '<p>Confira antes se o Termo de Compromisso assinado por essa pessoa foi aceito, na lista de documentos.</p>', fn: () => psmRpc('pesq_equipe_aceitar', { p_equipe: id }) }),
  coleta: id => { const c = PSM.ficha.campo.coletas.find(x => x.id === id)
    return psmJanela({ titulo: 'Conferir a coleta', ok: 'Registrar', corpo: `<p><b>${esc(c.nome_cientifico || c.nome_comum)}</b>, ${c.quantidade} ${esc(c.unidade)}. Ponto: ${c.lat}, ${c.lng}.</p>
      <fieldset class="ps-escolha"><legend>O material é este?</legend><label><input type="radio" name="a" value="1"> Confere</label><label><input type="radio" name="a" value="0"> Não confere</label></fieldset>${psmArea('t', 'Observação', 'Obrigatória se não confere.', 2)}`,
      fn: v => v.a === undefined ? 'Diga se confere.' : psmRpc('pesq_coleta_conferir', { p_id: id, p_confere: v.a === '1', p_obs: v.t }) }) },
  imprimir: () => { if (!psqImprimirCredenciais(PSM.ficha, PSM.ficha.campo.credenciais)) toast('O navegador bloqueou a janela de impressão', 'warning') },
  csv: () => psqBaixar(`coletas-${PSM.ficha.pesquisa.aap_numero.replace(/\W+/g, '-')}.csv`, psqColetasCSV(PSM.ficha.campo.coletas), 'text/csv'),
}
function psmPareceresHTML(d) {
  return (d.pareceres || []).map(r => {
    const n = `${r.setor === 'uc' ? 'Parecer da UC' : 'Parecer da biodiversidade'}${r.rodada > 1 ? ' (definitivo)' : ''}`
    if (!r.aberto) return `<div class="ps-parecer"><b>${n}</b><p>Já foi dado. O texto abre quando os dois estiverem prontos.</p></div>`
    return `<details class="ps-parecer"${r.superado ? '' : ' open'}><summary><b>${n}</b> <span class="ps-conc ${r.conclusao}">${PSQ_CONCLUSAO[r.conclusao]}</span>${r.superado ? ' · sem efeito, o projeto mudou' : ''}</summary>
      <p class="imd-desc">${esc(r.texto)}</p>${r.condicionantes ? `<p class="imd-desc"><b>Condições:</b> ${esc(r.condicionantes)}</p>` : ''}
      <ul class="ps-crit">${Object.keys(PSQ_CRITERIOS).map(k => `<li><span>${PSQ_CRITERIOS[k]}</span><span class="n-${r.criterios[k]}">${PSQ_NOTAS[r.criterios[k]] || '—'}</span></li>`).join('')}</ul>
      <small>${esc(r.autor)} · ${psqDataHora(r.criado_em)}</small></details>`
  }).join('') + (d.decisoes || []).map(x => `<div class="ps-parecer"><b>Decisão da Diretoria${x.rodada > 1 ? ' (definitiva)' : ''}</b> <span class="ps-conc ${x.autorizada ? 'favoravel' : 'contrario'}">${x.autorizada ? 'Autorizada' : 'Negada'}</span>
      <p class="imd-desc">${esc(x.texto)}</p>${x.condicionantes ? `<p class="imd-desc"><b>Condições:</b> ${esc(x.condicionantes)}</p>` : ''}<small>${esc(x.autor)} · ${psqDataHora(x.criado_em)}</small></div>`).join('')
    + (d.pesquisa.manifestacao_texto ? `<div class="ps-parecer"><b>Manifestação do pesquisador</b><p class="imd-desc">${esc(d.pesquisa.manifestacao_texto)}</p><small>${psqDataHora(d.pesquisa.manifestacao_em)}</small></div>` : '')
}
function psmFichaHTML(d) {
  const p = d.pesquisa, q = d.posso || {}, px = psmProximo(d), fechado = ['encerrada', 'arquivada'].includes(p.etapa)
  const prazo = p.complementacao_solicitada ? p.complementacao_prazo : p.prazo_etapa
  const marcas = [['coleta_biologica', 'coleta de material'], ['pesquisa_humanos', 'pesquisa com pessoas'], ['envolve_animais', 'manejo de animais'], ['usa_imagem', 'uso de imagem'], ['area_particular', 'área particular ou de morador'], ['exploracao_comercial', 'pode ter uso comercial']].filter(m => p[m[0]]).map(m => m[1])
  const outras = [
    q.designar_uc && !fechado ? psmBtn('designar-conferencia', 'Definir quem confere') : '',
    q.designar_uc && ['submetida', 'pareceres'].includes(p.etapa) ? psmBtn('designar-uc', 'Definir parecerista da UC') : '',
    q.designar_bio && ['submetida', 'pareceres'].includes(p.etapa) ? psmBtn('designar-biodiversidade', 'Definir parecerista da biodiversidade') : '',
    q.conferir && p.etapa === 'submetida' ? psmBtn('ajustar', 'Corrigir dados do pedido') : '',
    q.suspender && ['em_campo', 'relatorios'].includes(p.etapa) ? psmBtn(p.suspensa_em ? 'reativar' : 'suspender', p.suspensa_em ? 'Reativar a autorização' : 'Suspender a autorização') + psmBtn('cancelar', 'Cancelar a autorização') : '',
    q.conferir && ['submetida', 'pareceres', 'decisao', 'manifestacao', 'termos'].includes(p.etapa) ? psmBtn('desistencia', 'Registrar desistência') : '',
    p.aap_numero && d.ve_pessoal ? psmBtn('aap', bico('download') + ' Autorização em PDF') : '',
    q.conferir ? psmBtn('dossie', bico('download') + ' Dossiê para o SEI') : '',
  ].join('')
  return `<div class="imd-ficha-cab"><div><span class="imd-prot">${esc(p.numero_processo || '')}</span><h3 class="imd-ficha-tit">${esc(p.titulo)}</h3>
      <span class="imd-ficha-sit">${psqEtapa(p.etapa)}${p.resultado && fechado ? ' · ' + PSQ_RESULTADO[p.resultado] : ''} ${fechado ? '' : psmPrazoHTML(prazo)}</span></div>
      <button type="button" class="modal-close" data-ps="fechar" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <div class="imd-ficha-corpo">
      <div class="imd-prox" id="ps-prox"><span class="imd-prox-rot">${fechado ? 'Situação' : (d.vez || []).some(v => v.eu) ? 'Sua vez' : 'Próximo passo'}</span><p>${esc(px.t)}</p>${px.b ? `<div class="imd-docs">${px.b}</div>` : ''}</div>
      ${psmSec('Documentos', psmDocsHTML(d))}
      ${psmSec('Pareceres e decisão', psmPareceresHTML(d))}
      ${psmSec('Relatórios', (d.relatorios || []).map(r => `<div class="ps-rel"><div><b>${PSQ_REL[r.tipo]}</b><small>${r.status === 'aprovado' ? '' : 'Prazo: ' + psqData(r.prazo) + '. '}${esc(r.observacoes || '')}</small></div><span class="ps-sit ${r.status}">${PSQ_SIT_REL[r.status]}</span>
          ${r.status === 'entregue' && q.conferir ? `<button type="button" class="btn btn-xs btn-primary" data-ps-rel="${esc(r.id)}">Avaliar</button>` : ''}</div>`).join(''))}
      ${psmCampoHTML(d)}
      ${psmSec('Pedido', `<dl class="imd-dl">${psmLinha('Pesquisador', esc(p.pesquisador_nome))}${psmLinha('Instituição', esc(p.pesquisador_instituicao))}${psmLinha('E-mail', esc(p.pesquisador_email))}${psmLinha('CPF', esc(p.pesquisador_cpf))}
          ${psmLinha('UC', esc(d.uc?.nome) || '<span class="ps-mal">não informada</span>')}${psmLinha('Período', `${psqData(p.data_inicio_prevista)} a ${psqData(p.data_fim_prevista)}`)}${psmLinha('SISBIO', esc(p.sisbio_numero))}${psmLinha('SisGen', esc(p.sisgen_numero))}
          ${psmLinha('Envolve', esc(marcas.join(', ')))}${psmLinha('Autorização', p.aap_numero ? esc(p.aap_numero) + ', até ' + psqData(p.aap_validade) : '')}${psmLinha('Quem confere', esc(d.conferente))}</dl><p class="imd-desc">${esc(p.resumo)}</p>`)}
      ${psmSec('Equipe', (d.equipe || []).length ? `<ul class="ps-equipe">${d.equipe.map(e => `<li><b>${esc(e.nome)}</b><small>${esc([PSQ_FUNCOES[e.funcao] || e.funcao, e.instituicao].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : '')}
      ${psmSec('Registro no SEI', `<dl class="imd-dl">${psmLinha('Processo', esc(p.sei_processo) || (q.conferir ? '<span class="ps-mal">não informado</span>' : '—'))}${psmLinha('Documento', esc(p.sei_documento))}</dl>${q.conferir ? `<div class="imd-docs">${psmBtn('sei', p.sei_processo ? 'Corrigir' : 'Informar')}</div>` : ''}`)}
      ${psmSec('Outras ações', outras ? `<div class="imd-docs">${outras}</div>` : '')}
      ${psmSec('Linha do tempo', `<ol class="ps-tempo">${(d.historico || []).map(h => `<li><b>${psqEtapa(h.para)}</b><span>${esc(h.texto || '')}</span><small>${psqDataHora(h.em)}${h.quem ? ' · ' + esc(h.quem) : ''}</small></li>`).join('')}</ol>`)}
    </div>`
}

// ── Janelas ─────────────────────────────────────────────────
// fn devolve texto de erro (a janela continua aberta) ou nada (fecha e atualiza)
function psmJanela({ titulo, corpo, ok, perigo, fn, largo }) {
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto imd-ov'
  ov.innerHTML = `<div class="modal${largo ? ' ps-largo' : ''}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="modal-header"><h3 class="modal-title">${esc(titulo)}</h3><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button></div>
    <form class="modal-body ps-form">${corpo}<p class="ps-erro" role="alert" hidden></p></form>
    <div class="modal-footer"><button type="button" class="btn btn-secondary" data-fechar-x>Cancelar</button>${ok ? `<button type="button" class="btn ${perigo ? 'btn-danger' : 'btn-primary'}" data-ok>${ok}</button>` : ''}</div></div>`
  const fechar = () => ov.remove()
  const enviar = async () => {
    const volta = btnEspera(ov.querySelector('[data-ok]')), er = ov.querySelector('.ps-erro')
    let msg
    try { msg = await fn(Object.fromEntries(new FormData(ov.querySelector('form'))), ov) } catch (e) { msg = psqMsg(e) }
    volta()
    er.hidden = !msg; er.textContent = msg || ''
    if (msg) { er.scrollIntoView({ block: 'nearest' }); return }
    fechar(); await psmAtualizar()
  }
  ov.addEventListener('click', ev => { if (ev.target.closest('[data-fechar],[data-fechar-x]')) fechar(); else if (ev.target.closest('[data-ok]')) enviar() })
  ov.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); if (ok) enviar() })
  document.body.appendChild(ov)
  ov.querySelector('textarea,select,input')?.focus()
  return ov
}
const psmCampo = (nome, rotulo, extra, dica) => `<div class="form-group"><label class="form-label" for="ps-c-${nome}">${rotulo}</label>${extra.replace('@', `id="ps-c-${nome}" name="${nome}" class="form-control"`)}${dica ? `<small class="ps-dica">${dica}</small>` : ''}</div>`
const psmArea = (nome, rot, dica, l) => psmCampo(nome, rot, `<textarea @ rows="${l || 4}"></textarea>`, dica)
const psmSenha = () => psmCampo('senha', 'Sua senha do SIGUC', '<input @ type="password" autocomplete="current-password">', 'A assinatura fica registrada com o seu nome e a hora.')
async function psmRpc(f, a) { const { data, error } = await db.rpc(f, a); if (error) return psqMsg(error); if (data && data.ok === false) return data.erro; PSM._ret = data }

const PSM_ACOES = {
  fechar: () => psmFecharFicha(),
  fechadas: () => { PSM.filtro.fechadas = !PSM.filtro.fechadas; psmDesenhar() },
  'concluir-conferencia': id => psmJanela({ titulo: 'Pedir os pareceres', ok: 'Pedir', corpo: `<p>O pedido vai para o parecer da UC e o da biodiversidade.</p>${psmArea('t', 'Observação (se quiser)', '', 2)}`, fn: v => psmRpc('pesq_conferencia_concluir', { p_id: id, p_texto: v.t }) }),
  complemento: (id, d) => { const f = (d.exigidos || []).filter(x => ['falta', 'recusado'].includes(x.situacao)); return psmJanela({ titulo: 'Pedir correção ao pesquisador', ok: 'Enviar pedido', corpo: `${f.length ? `<p>Vai no pedido: <b>${esc(f.map(x => x.nome).join(', '))}</b>.</p>` : ''}${psmArea('t', f.length ? 'Explicação (se quiser)' : 'O que precisa ser corrigido', 'O pesquisador tem 15 dias. O prazo da SEMA para enquanto isso.')}`, fn: v => psmRpc('pesq_pedir_complemento', { p_id: id, p_texto: v.t }) }) },
  arquivar: id => psmJanela({ titulo: 'Arquivar por falta de resposta', ok: 'Arquivar', perigo: true, corpo: `<p>O pedido é fechado e não volta. O pesquisador terá de enviar outro.</p>${psmArea('t', 'Motivo', '', 3)}`, fn: v => psmRpc('pesq_arquivar', { p_id: id, p_motivo: 'sem_resposta', p_texto: v.t }) }),
  desistencia: id => psmJanela({ titulo: 'Registrar desistência', ok: 'Arquivar o pedido', perigo: true, corpo: psmArea('t', 'Como o pesquisador comunicou a desistência', '', 3), fn: v => psmRpc('pesq_arquivar', { p_id: id, p_motivo: 'desistencia', p_texto: v.t }) }),
  'parecer-uc': id => psmParecer(id, 'uc'),
  'parecer-bio': id => psmParecer(id, 'biodiversidade'),
  decidir: (id, d) => {
    const ov = psmJanela({ titulo: 'Decisão da Diretoria', largo: true, ok: 'Assinar a decisão', corpo: `
      <p>${(d.pareceres || []).filter(r => r.aberto && !r.superado && r.rodada === d.pesquisa.rodada).map(r => `${r.setor === 'uc' ? 'UC' : 'Biodiversidade'}: <b>${PSQ_CONCLUSAO[r.conclusao]}</b>`).join(' · ')}</p>
      <fieldset class="ps-escolha"><legend>Decisão</legend><label><input type="radio" name="a" value="1"> Autorizar</label><label><input type="radio" name="a" value="0"> Negar</label></fieldset>
      ${psmArea('t', 'Justificativa', d.pesquisa.rodada > 1 ? 'Esta decisão é definitiva.' : 'Se negar, o pesquisador tem 15 dias para se manifestar.')}
      <div data-sim hidden>${psmCampo('v', 'Válida até', `<input @ type="date" value="${esc(d.pesquisa.data_fim_prevista || '')}">`)}${psmArea('c', 'Condições (se houver)', '', 3)}</div>${psmSenha()}`,
      fn: v => v.a === undefined ? 'Escolha autorizar ou negar.' : psmRpc('pesq_decidir', { p_id: id, p: { autoriza: v.a === '1', texto: v.t, validade: v.v, condicionantes: v.c }, p_senha: v.senha }) })
    ov.addEventListener('change', ev => { if (ev.target.name === 'a') ov.querySelector('[data-sim]').hidden = ev.target.value !== '1' })
    if (!ov.querySelector('[name=c]').value) ov.querySelector('[name=c]').value = [...new Set((d.pareceres || []).filter(r => r.aberto && !r.superado && r.rodada === d.pesquisa.rodada).map(r => r.condicionantes).filter(Boolean))].join('\n')
  },
  emitir: id => psmJanela({ titulo: 'Emitir a autorização', ok: 'Emitir', corpo: '<p>A autorização ganha número e código QR. A pesquisa passa a contar como em campo e os prazos dos relatórios começam a valer.</p>', fn: async () => { const e = await psmRpc('pesq_emitir', { p_id: id }); if (e) return e; toast('Autorização ' + PSM._ret.aap_numero + ' emitida', 'success'); psmAap(id) } }),
  aap: id => psmAap(id),
  campo: id => psmJanela({ titulo: 'Registrar o fim do campo', ok: 'Registrar', corpo: psmCampo('f', 'Último dia em campo', '<input @ type="date">') + psmArea('t', 'Os equipamentos foram retirados da UC?', 'Se algo ficou, diga o que é e por quê.', 3), fn: v => psmRpc('pesq_campo_concluir', { p_id: id, p_fim: v.f || null, p_retirada: v.t }) }),
  encerrar: id => psmJanela({ titulo: 'Encerrar a pesquisa', ok: 'Encerrar', corpo: psmArea('t', 'Nota de encerramento', '', 3), fn: v => psmRpc('pesq_encerrar', { p_id: id, p_texto: v.t }) }),
  suspender: id => psmSuspender(id, 'suspender', 'Suspender a autorização', 'O código QR passa a mostrar que a autorização está suspensa.'),
  reativar: id => psmSuspender(id, 'reativar', 'Reativar a autorização', ''),
  cancelar: id => psmSuspender(id, 'cancelar', 'Cancelar a autorização', 'O cancelamento é definitivo.'),
  'designar-uc': (id, d) => psmDesignar(id, 'uc', 'Parecerista da UC', d.pareceristas?.uc),
  'designar-biodiversidade': (id, d) => psmDesignar(id, 'biodiversidade', 'Parecerista da biodiversidade', d.pareceristas?.biodiversidade),
  'designar-conferencia': (id, d) => psmDesignar(id, 'conferencia', 'Quem confere o pedido', d.conferente),
  ajustar: (id, d) => { const p = d.pesquisa, m = [['coleta', 'coleta_biologica', 'Coleta de material'], ['humanos', 'pesquisa_humanos', 'Pesquisa com pessoas'], ['animais', 'envolve_animais', 'Manejo de animais'], ['imagem', 'usa_imagem', 'Uso de imagem'], ['area_particular', 'area_particular', 'Área particular ou de morador']]
    psmJanela({ titulo: 'Corrigir dados do pedido', ok: 'Salvar', corpo: `${psmCampo('uc_id', 'UC', `<select @><option value="">Escolha</option>${PSM.ucs.map(u => `<option value="${esc(u.id)}"${u.id === p.uc_id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select>`)}
      <fieldset class="ps-escolha ps-col"><legend>A pesquisa envolve</legend>${m.map(([k, c, r]) => `<label><input type="checkbox" name="${k}"${p[c] ? ' checked' : ''}> ${r}</label>`).join('')}</fieldset><p class="ps-dica">Cada opção marcada pede um documento a mais.</p>${psmArea('motivo', 'Motivo da correção', '', 2)}`,
      fn: v => psmRpc('pesq_dados_ajustar', { p_id: id, p: { uc_id: v.uc_id, motivo: v.motivo, ...Object.fromEntries(m.map(([k]) => [k, !!v[k]])) } }) }) },
  sei: (id, d) => psmJanela({ titulo: 'Registro no SEI', ok: 'Salvar', corpo: psmCampo('p', 'Número do processo', `<input @ value="${esc(d.pesquisa.sei_processo || '')}" placeholder="0000.000000.00000/2026-00">`) + psmCampo('n', 'Número do documento', `<input @ inputmode="numeric" value="${esc(d.pesquisa.sei_documento || '')}">`), fn: v => psmRpc('pesq_sei', { p_id: id, p_processo: v.p, p_documento: v.n }) }),
  anexar: async id => {
    const { data } = await db.from('pesquisa_doc_tipos').select('tipo,nome').order('ordem')
    psmJanela({ titulo: 'Anexar documento', ok: 'Enviar', corpo: psmCampo('tipo', 'Documento', `<select @>${(data || []).map(t => `<option value="${esc(t.tipo)}">${esc(t.nome)}</option>`).join('')}</select>`) + psmCampo('arq', 'Arquivo', '<input @ type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png">', 'Até 20 MB. Se já houver um igual, este vira a versão nova.'), fn: async v => { await psqEnviarDoc(db, id, v.tipo, v.arq) } })
  },
  dossie: (id, d) => psmDossie(d),
  acervo: () => psmAcervo(),
  dwc: () => psmDarwinCore(),
  'estudo-novo': () => psmEstudo(null),
  'acervo-email': () => psmJanela({ titulo: 'E-mail dos pedidos', ok: 'Salvar', corpo: '<p>Quando o texto não está aberto, a consulta pública oferece "Pedir à SEMA/AC" com este e-mail. Vazio, manda pedir ao autor.</p>' + psmCampo('e', 'E-mail da equipe', `<input @ type="email" value="${esc(PSM.acervo.email || '')}">`, 'Este e-mail aparece para qualquer pessoa. Use o do setor, não o seu.'),
    fn: async v => { const er = await psmRpc('pesq_acervo_email', { p_email: v.e }); if (er) return er; PSM.acervo.email = v.e } }),
}
const psmSuspender = (id, acao, titulo, aviso) => psmJanela({ titulo, ok: titulo.split(' ')[0], perigo: acao !== 'reativar', corpo: `${aviso ? `<p>${aviso}</p>` : ''}${psmArea('t', 'Motivo', 'Pelo menos 20 letras.', 3)}`, fn: v => psmRpc('pesq_suspender', { p_id: id, p_acao: acao, p_texto: v.t }) })
const psmDesignar = (id, setor, titulo, atual) => psmJanela({ titulo, ok: 'Definir', corpo: `${atual ? `<p>Hoje: <b>${esc(atual)}</b>.</p>` : ''}${psmCampo('u', 'Servidor', `<select @><option value="">Escolha</option>${PSM.usuarios.filter(u => ['tecnico', 'gestor', 'super_admin', 'biologo', 'gestor_uc', 'chefe_departamento'].includes(u.perfil)).map(u => `<option value="${esc(u.id)}">${esc(u.nome_completo)}</option>`).join('')}</select>`)}`, fn: v => v.u ? psmRpc('pesq_designar', { p_id: id, p_setor: setor, p_usuario: v.u }) : 'Escolha a pessoa.' })
const psmParecer = (id, setor) => psmJanela({ titulo: setor === 'uc' ? 'Parecer da UC' : 'Parecer da biodiversidade', largo: true, ok: 'Assinar o parecer', corpo: `
    <div class="ps-crit-form">${Object.entries(PSQ_CRITERIOS).map(([k, r]) => `<label for="ps-c-k_${k}">${r}</label><select id="ps-c-k_${k}" name="k_${k}" class="form-control"><option value="">Escolha</option>${Object.entries(PSQ_NOTAS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`).join('')}</div>
    ${psmArea('t', 'Parecer', 'Pelo menos 50 letras. O outro parecerista só lê depois que os dois assinarem.', 6)}
    ${psmCampo('c', 'Conclusão', `<select @><option value="">Escolha</option>${Object.entries(PSQ_CONCLUSAO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`)}
    ${psmArea('cond', 'Condições', 'Obrigatório se for favorável com condições.', 2)}${psmSenha()}`,
  fn: v => psmRpc('pesq_parecer', { p_id: id, p: { setor, conclusao: v.c, texto: v.t, condicionantes: v.cond, criterios: Object.fromEntries(Object.keys(PSQ_CRITERIOS).map(k => [k, v['k_' + k]])) }, p_senha: v.senha }) })

// Baixa o arquivo, calcula o código e só então deixa avaliar: prova que se avaliou o que foi enviado.
async function psmDoc(docId, botao) {
  const d = PSM.ficha, x = (d.documentos || []).find(y => y.id === docId)
  if (!x || !x.caminho) return
  const volta = btnEspera(botao)
  const { data: blob, error } = await db.storage.from(PSQ_BUCKET).download(x.caminho)
  volta()
  if (error || !blob) { toast('Não foi possível abrir o documento', 'error'); return }
  const sha = await psqSha256(blob), url = URL.createObjectURL(blob)
  const igual = !x.sha256 || x.sha256 === sha
  const avalia = d.posso?.conferir && x.situacao !== 'substituido' && igual && !['encerrada', 'arquivada'].includes(d.pesquisa.etapa)
  const ov = psmJanela({ titulo: x.tipo_nome || 'Documento', ok: avalia ? 'Registrar' : '', corpo: `
    <p>${esc(x.nome)}</p><p><a class="btn btn-secondary" href="${url}" target="_blank" rel="noopener" data-abrir${/pdf|image/.test(blob.type) ? '' : ` download="${esc(x.nome)}"`}>${bico('eye')} Abrir o arquivo</a></p>
    <p class="${igual ? 'ps-ok' : 'ps-mal'}">${!igual ? 'O arquivo guardado é diferente do que foi enviado. Não avalie e avise o administrador.' : x.sha256 ? 'O arquivo é o mesmo que foi enviado.' : 'Enviado antes de existir a conferência de integridade.'}</p>
    ${avalia ? `<fieldset class="ps-escolha" data-aval disabled><legend>Abra o arquivo antes de avaliar</legend><label><input type="radio" name="a" value="1"> Aceitar</label><label><input type="radio" name="a" value="0"> Recusar</label></fieldset>${psmArea('m', 'Motivo (obrigatório para recusar)', '', 2)}` : ''}`,
    fn: v => v.a === undefined ? 'Abra o arquivo e escolha aceitar ou recusar.' : psmRpc('pesq_documento_avaliar', { p_doc: x.id, p_aceito: v.a === '1', p_motivo: v.m, p_sha256: sha }) })
  ov.querySelector('[data-abrir]').addEventListener('click', () => { const f = ov.querySelector('[data-aval]'); if (f) { f.disabled = false; f.querySelector('legend').textContent = 'Avaliação' } })
}
const psmRel = id => { const r = PSM.ficha.relatorios.find(x => x.id === id)
  psmJanela({ titulo: 'Avaliar ' + PSQ_REL[r.tipo].toLowerCase(), ok: 'Registrar', corpo: `${r.documento_id ? `<p><button type="button" class="btn btn-secondary btn-sm" data-ps-doc="${esc(r.documento_id)}">${bico('eye')} Abrir o relatório</button></p>` : ''}<fieldset class="ps-escolha"><legend>Avaliação</legend><label><input type="radio" name="a" value="1"> Aprovar</label><label><input type="radio" name="a" value="0"> Devolver</label></fieldset>${psmArea('t', 'Observação', 'Para devolver, diga o que corrigir (pelo menos 20 letras).')}`,
    fn: v => v.a === undefined ? 'Escolha aprovar ou devolver.' : psmRpc('pesq_relatorio_avaliar', { p_rel: id, p_aprovado: v.a === '1', p_texto: v.t }) }) }

async function psmAap(id) {
  toast('Preparando o PDF…', 'info')
  const { data, error } = await db.functions.invoke('gerar-aap', { body: { pesquisa_id: id } })
  if (error || !data?.url) { toast('O PDF não foi gerado. Tente de novo pela ficha.', 'error'); return }
  if (!window.open(data.url, '_blank')) location.href = data.url
}

// Dossiê: todos os documentos (inclusive versões antigas) + processo + índice com os códigos, num .zip feito aqui.
async function psmDossie(d) {
  toast('Montando o dossiê…', 'info')
  try {
    await psmZip()
    const z = new JSZip(), p = d.pesquisa, indice = [], falhas = []
    const docs = [...(d.documentos || [])].sort((a, b) => String(a.criado_em).localeCompare(b.criado_em))
    for (const [i, x] of docs.entries()) {
      const { data: b, error } = x.caminho ? await db.storage.from(PSQ_BUCKET).download(x.caminho) : { error: true }
      if (error || !b) { falhas.push(x.tipo_nome + ' (não abriu)'); continue }
      const sha = await psqSha256(b), ext = (x.caminho.match(/\.([a-z0-9]{1,5})$/i) || [, 'bin'])[1]
      if (x.sha256 && x.sha256 !== sha) falhas.push(x.tipo_nome + ' (diferente do enviado)')
      const nome = `${String(i + 1).padStart(2, '0')}-${x.tipo}-v${x.versao}.${ext}`
      z.file('documentos/' + nome, b)
      indice.push(`${nome}\n  ${x.tipo_nome}, ${PSQ_SIT_DOC[x.situacao].toLowerCase()}, enviado em ${psqDataHora(x.criado_em)}\n  SHA-256 ${sha}`)
    }
    if (falhas.length && !await sigucConfirmar({ titulo: 'Dossiê incompleto', texto: 'Com problema: ' + falhas.join(', ') + '.\n\nQuer baixar assim mesmo?', ok: 'Baixar' })) return
    if (p.aap_pdf_path) { const { data: b } = await db.storage.from(PSQ_BUCKET).download(p.aap_pdf_path); if (b) { z.file('autorizacao.pdf', b); indice.push('autorizacao.pdf\n  SHA-256 ' + await psqSha256(b)) } }
    const html = psmProcessoHTML(d)
    z.file('processo.html', html)
    indice.push('processo.html\n  SHA-256 ' + await psqSha256(new Blob([html])))
    const txt = `${p.numero_processo} - ${p.titulo}\nGerado em ${psqDataHora(new Date().toISOString())}\n${falhas.length ? 'Com problema: ' + falhas.join(', ') + '\n' : ''}\n${indice.join('\n\n')}\n`
    z.file('indice.txt', txt)
    const e = await psmRpc('pesq_dossie_registrar', { p_id: p.id, p_arquivos: indice.length, p_sha256: await psqSha256(new Blob([txt])) })
    if (e) throw new Error(e)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await z.generateAsync({ type: 'blob' }))
    a.download = `dossie-${String(p.numero_processo || p.id).replace(/[^\w-]+/g, '-')}.zip`
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    psmAbrir(p.id, true)
  } catch (e) { toast('O dossiê não foi montado: ' + psqMsg(e), 'error') }
}
function psmProcessoHTML(d) {
  const p = d.pesquisa, l = (r, v) => v ? `<tr><th>${r}</th><td>${esc(v)}</td></tr>` : ''
  return `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(p.numero_processo)}</title><style>body{font:14px/1.5 sans-serif;max-width:800px;margin:24px auto;padding:0 16px}th{text-align:left;vertical-align:top;padding:4px 12px 4px 0;white-space:nowrap}td{padding:4px 0}h2{font-size:16px;margin-top:28px;border-bottom:1px solid #999}pre{white-space:pre-wrap;font:inherit}</style>
<h1>${esc(p.titulo)}</h1><table>${l('Processo', p.numero_processo)}${l('Situação', psqEtapa(p.etapa) + (p.resultado ? ' · ' + PSQ_RESULTADO[p.resultado] : ''))}${l('Pesquisador', p.pesquisador_nome)}${l('Instituição', p.pesquisador_instituicao)}${l('UC', d.uc?.nome)}${l('Período', psqData(p.data_inicio_prevista) + ' a ' + psqData(p.data_fim_prevista))}${l('SISBIO', p.sisbio_numero)}${l('Autorização', p.aap_numero)}</table>
<h2>Resumo</h2><pre>${esc(p.resumo)}</pre><h2>Equipe</h2><ul>${(d.equipe || []).map(e => `<li>${esc(e.nome)}${e.instituicao ? ', ' + esc(e.instituicao) : ''}</li>`).join('')}</ul>
${(d.pareceres || []).filter(r => r.aberto).map(r => `<h2>${r.setor === 'uc' ? 'Parecer da UC' : 'Parecer da biodiversidade'}: ${PSQ_CONCLUSAO[r.conclusao]}${r.superado ? ' (sem efeito)' : ''}</h2><ul>${Object.keys(PSQ_CRITERIOS).map(k => `<li>${PSQ_CRITERIOS[k]}: ${PSQ_NOTAS[r.criterios[k]]}</li>`).join('')}</ul><pre>${esc(r.texto)}${r.condicionantes ? '\n\nCondições: ' + esc(r.condicionantes) : ''}</pre><p>${esc(r.autor)}, ${psqDataHora(r.criado_em)}<br>SHA-256 ${r.sha256}</p>`).join('')}
${p.manifestacao_texto ? `<h2>Manifestação do pesquisador</h2><pre>${esc(p.manifestacao_texto)}</pre>` : ''}
${(d.decisoes || []).map(x => `<h2>Decisão da Diretoria: ${x.autorizada ? 'autorizada' : 'negada'}</h2><pre>${esc(x.texto)}${x.condicionantes ? '\n\nCondições: ' + esc(x.condicionantes) : ''}</pre><p>${esc(x.autor)}, ${psqDataHora(x.criado_em)}<br>SHA-256 ${x.sha256}</p>`).join('')}
<h2>Histórico</h2><ul>${[...(d.historico || [])].reverse().map(h => `<li>${psqDataHora(h.em)}: ${psqEtapa(h.para)}. ${esc(h.texto || '')}${h.quem ? ' (' + esc(h.quem) + ')' : ''}</li>`).join('')}</ul></html>`
}

// ── Pedido que chegou por fora ──────────────────────────────
let _psmNova = null
function abrirModalNova() {
  const uc = PSM.ucs.map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')
  const c = (id, r, x) => `<div class="form-group"><label class="form-label" for="${id}">${r}</label>${x}</div>`
  _psmNova = psmJanela({ titulo: 'Nova pesquisa', largo: true, corpo: `<p class="ps-dica">Use quando o pedido chegou em papel ou por e-mail. Quem pede pelo portal já entra aqui sozinho.</p>
    ${c('n-titulo', 'Título', '<input class="form-control" id="n-titulo">')}${c('n-resumo', 'Resumo', '<textarea class="form-control" id="n-resumo" rows="3"></textarea>')}
    <div class="ps-2">${c('n-tipo', 'Tipo', `<select class="form-control" id="n-tipo">${Object.entries(PSQ_TIPOS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`)}${c('n-uc', 'UC', `<select class="form-control" id="n-uc"><option value="">Escolha</option>${uc}</select>`)}
    ${c('n-inicio', 'Início previsto', '<input class="form-control" id="n-inicio" type="date">')}${c('n-fim', 'Fim previsto', '<input class="form-control" id="n-fim" type="date">')}
    ${c('n-pnome', 'Pesquisador', '<input class="form-control" id="n-pnome">')}${c('n-pemail', 'E-mail', '<input class="form-control" id="n-pemail" type="email">')}
    ${c('n-pinst', 'Instituição', '<input class="form-control" id="n-pinst">')}${c('n-sisbio', 'Número do SISBIO', '<input class="form-control" id="n-sisbio">')}</div>
    <fieldset class="ps-escolha ps-col"><legend>A pesquisa envolve</legend><label><input type="checkbox" id="n-coleta"> Coleta de material</label><label><input type="checkbox" id="n-humanos"> Pesquisa com pessoas</label><label><input type="checkbox" id="n-animais"> Manejo de animais</label></fieldset>` })
  _psmNova.id = 'modal-nova'
  _psmNova.querySelector('.modal-footer').insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-primary" onclick="comBotao(this, salvarNova)">Cadastrar pesquisa</button>')
}
const fecharModalNova = () => _psmNova?.remove()
async function comBotao(b, fn) { const v = btnEspera(b); try { await fn() } finally { v() } }
async function salvarNova() {
  const v = id => document.getElementById(id).value.trim(), er = _psmNova.querySelector('.ps-erro')
  const dizer = t => { er.hidden = false; er.textContent = t }
  if (!v('n-titulo') || !v('n-resumo') || !v('n-uc') || !v('n-pnome')) return dizer('Preencha título, resumo, UC e pesquisador.')
  const { data, error } = await db.from('pesquisas').insert({ titulo: v('n-titulo'), resumo: v('n-resumo'), tipo: v('n-tipo'), uc_id: v('n-uc'), data_inicio_prevista: v('n-inicio') || null, data_fim_prevista: v('n-fim') || null,
    pesquisador_nome: v('n-pnome'), pesquisador_email: v('n-pemail') || null, pesquisador_instituicao: v('n-pinst') || null, sisbio_numero: v('n-sisbio') || null, sisbio_status: v('n-sisbio') ? 'pendente' : 'nao_requerido',
    coleta_biologica: document.getElementById('n-coleta').checked, pesquisa_humanos: document.getElementById('n-humanos').checked, envolve_animais: document.getElementById('n-animais').checked, criado_por: appState.usuario?.id, etapa: 'submetida' }).select('id').maybeSingle()
  if (error) return dizer('Não foi possível cadastrar: ' + error.message)
  fecharModalNova(); toast('Pesquisa cadastrada. Agora anexe os documentos.', 'success')
  await psmRecarregar(); if (data?.id) psmAbrir(data.id)
}

// ── Acervo de estudos (migration 404) e ocorrências para o SiBBr ──
const PSM_ACESSO = { aberto: 'Texto completo aberto', resumo: 'Só o resumo', restrito: 'Acesso restrito' }
async function psmAcervo() {
  const [{ data, error }, posso] = await Promise.all([db.rpc('pesquisa_banco_publico'), db.rpc('pesq_acervo_situacao')])
  const sit = posso.data || {}, conf = new Set(sit.confirmados || [])
  if (error || !data) return toast('Não foi possível carregar os estudos', 'error')
  PSM.acervo = data
  const falta = (data.estudos || []).filter(e => !conf.has(e.id)).length
  const nome = id => (data.ucs || []).find(u => u.id === id)?.nome || ''
  const ov = psmJanela({ titulo: 'Estudos publicados', largo: true, corpo: `<p>${(data.estudos || []).length} estudos nas UCs estaduais. É o que o público vê em <a href="pesquisas-publicas.html" target="_blank" rel="noopener">Pesquisas nas UCs do Acre</a>.${sit.edita && falta ? ` <b>${falta} ${falta === 1 ? 'espera' : 'esperam'} a confirmação do DEBIO.</b>` : ''}</p>
    ${sit.edita ? `<div class="imd-docs" style="margin-bottom:12px"><button type="button" class="btn btn-primary btn-sm" data-ps="estudo-novo">${bico('plus')} Incluir estudo</button><button type="button" class="btn btn-secondary btn-sm" data-ps="dwc">${bico('download')} Coletas para o SiBBr</button>${sit.confirma ? `<button type="button" class="btn btn-secondary btn-sm" data-ps="acervo-email">E-mail dos pedidos</button>` : ''}</div>
    <div class="imd-docs" style="margin-bottom:12px"><label class="ps-escolha-uma"><input type="checkbox" data-falta> Só os que faltam confirmar</label></div>` : ''}
    <input class="form-control" type="search" data-busca placeholder="Buscar título, autor, UC ou ano" aria-label="Buscar estudo"><ul class="ps-docs" data-lista></ul>` })
  ov.querySelector('.modal-footer').remove()
  const desenha = () => { const so = ov.querySelector('[data-falta]')?.checked, b = psmNorm(ov.querySelector('[data-busca]').value), l = (data.estudos || []).filter(e => !(so && conf.has(e.id)) && psmNorm([e.titulo, e.autores, e.ano, ...(e.ucs || []).map(nome)].join(' ')).includes(b))
    ov.querySelector('[data-lista]').innerHTML = l.slice(0, 60).map(e => `<li class="ps-doc"><div class="ps-doc-n">${esc(e.titulo)}<small>${esc(e.autores)}, ${e.ano || 's/d'} · ${esc((e.ucs || []).map(nome).join(', '))}</small>${sit.edita ? `<small>${esc(e.referencia || 'Sem referência')}</small><small>${e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${PSM_ACESSO[e.acesso] || 'Endereço sem situação'}</a>` : 'Sem endereço na internet'} · ${conf.has(e.id) ? 'Confirmado' : 'Falta o DEBIO confirmar'}</small>` : ''}</div>${sit.confirma && !conf.has(e.id) ? `<button type="button" class="btn btn-xs btn-primary" data-conf="${esc(e.id)}" title="A referência e o endereço estão certos">Confirmar</button>` : ''}${sit.edita ? `<button type="button" class="btn btn-xs btn-secondary" data-ps-estudo="${esc(e.id)}">Editar</button>` : ''}</li>`).join('') + (l.length > 60 ? `<li class="ps-dica">Mostrando 60 de ${l.length}. Busque para achar os outros.</li>` : l.length ? '' : '<li class="ps-dica">Nenhum estudo com essa busca.</li>') }
  ov.querySelector('[data-busca]').addEventListener('input', desenha); ov.querySelector('[data-falta]')?.addEventListener('change', desenha); desenha()
  ov.querySelector('[data-lista]').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-conf]'); if (!b) return
    const volta = btnEspera(b), er = await psmRpc('pesq_estudo_confirmar', { p_id: b.dataset.conf })
    volta(); if (er) return toast(er, 'error')
    conf.add(b.dataset.conf); desenha()
  })
}
function psmEstudo(id) {
  const e = (PSM.acervo.estudos || []).find(x => x.id === id) || {}
  const ov = psmJanela({ titulo: id ? 'Editar estudo' : 'Incluir estudo', ok: 'Salvar', corpo: psmCampo('titulo', 'Título', `<input @ value="${esc(e.titulo || '')}">`) + psmCampo('autores', 'Autores', `<input @ value="${esc(e.autores || '')}">`) + psmCampo('ano', 'Ano', `<input @ type="number" value="${e.ano || ''}">`) + psmArea('referencia', 'Onde foi publicado', 'Revista, congresso ou universidade, com volume, páginas e ano.', 2) + psmCampo('doi', 'DOI (se houver)', `<input @ value="${esc(e.doi || '')}" placeholder="10.1590/…">`) + psmCampo('link', 'Endereço na internet (se houver)', `<input @ type="url" value="${esc(e.link || '')}">`, 'Use a página da revista ou do repositório, nunca uma cópia sem autorização.')
    + `<fieldset class="ps-escolha ps-col"><legend>O que a pessoa encontra nesse endereço</legend>${Object.entries(PSM_ACESSO).map(([k, r]) => `<label><input type="radio" name="acesso" value="${k}"${e.acesso === k ? ' checked' : ''}> ${r}</label>`).join('')}</fieldset>`
    + `<fieldset class="ps-escolha ps-col"><legend>UCs</legend>${(PSM.acervo.ucs || []).map(u => `<label><input type="checkbox" name="uc_${esc(u.id)}"${(e.ucs || []).includes(u.id) ? ' checked' : ''}> ${esc(u.nome)}</label>`).join('')}</fieldset>${id ? '<fieldset class="ps-escolha"><legend>Consulta pública</legend><label><input type="checkbox" name="fora"> Tirar este estudo da lista</label></fieldset>' : ''}`,
    fn: async v => { const er = await psmRpc('pesq_estudo_salvar', { p: { id, titulo: v.titulo, autores: v.autores, ano: v.ano, link: v.link, referencia: v.referencia, doi: v.doi, acesso: v.link ? v.acesso || '' : '', ativo: !v.fora, ucs: Object.keys(v).filter(k => k.startsWith('uc_')).map(k => k.slice(3)) } }); if (er) return er
      document.querySelectorAll('.modal-overlay').forEach(o => o.remove()); psmAcervo() } })
  ov.querySelector('[name=referencia]').value = e.referencia || ''
}
// Pacote Darwin Core (o que o IPT do SiBBr recebe): tabela, descrição das colunas e metadados
async function psmDarwinCore() {
  const { data, error } = await db.rpc('pesq_ocorrencias')
  if (error) return toast(psqMsg(error), 'error')
  if (!data.length) return toast('Ainda não há coleta conferida com nome científico', 'info')
  await psmZip()
  const col = Object.keys(data.reduce((a, x) => ({ ...a, ...x }), {})), lim = v => v == null ? '' : String(v).replace(/[\t\r\n]+/g, ' ')
  const z = new JSZip(), xml = s => esc(s)
  z.file('occurrence.txt', [col.join('\t'), ...data.map(x => col.map(c => lim(x[c])).join('\t'))].join('\n'))
  z.file('meta.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<archive xmlns="http://rs.tdwg.org/dwc/text/" metadata="eml.xml">\n<core encoding="UTF-8" fieldsTerminatedBy="\\t" linesTerminatedBy="\\n" fieldsEnclosedBy="" ignoreHeaderLines="1" rowType="http://rs.tdwg.org/dwc/terms/Occurrence">\n<files><location>occurrence.txt</location></files>\n<id index="${col.indexOf('occurrenceID')}"/>\n${col.map((c, i) => `<field index="${i}" term="http://rs.tdwg.org/dwc/terms/${c}"/>`).join('\n')}\n</core>\n</archive>`)
  const t = 'Coletas de pesquisas autorizadas nas Unidades de Conservação estaduais do Acre', hoje = new Date().toLocaleDateString('en-CA'), org = 'Secretaria de Estado do Meio Ambiente do Acre'
  z.file('eml.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<eml:eml xmlns:eml="https://eml.ecoinformatics.org/eml-2.2.0" packageId="siguc-ac/${hoje}" system="siguc-ac"><dataset><title>${xml(t)}</title><creator><organizationName>${org}</organizationName></creator><pubDate>${hoje}</pubDate><abstract><para>${xml(t)}. Espécies ameaçadas têm o ponto arredondado para 0,1 grau.</para></abstract><contact><organizationName>${org}</organizationName></contact></dataset></eml:eml>`)
  psqBaixar(`siguc-ac-dwca-${hoje}.zip`, await z.generateAsync({ type: 'blob' }))
}
async function psmZip() { if (!window.JSZip) await new Promise((ok, er) => { const s = document.createElement('script'); s.src = '../js/vendor/jszip-3.10.1.min.js'; s.onload = ok; s.onerror = er; document.head.appendChild(s) }) }

function psmClique(ev) {
  const est = ev.target.closest('[data-ps-estudo]')
  if (est) return psmEstudo(est.dataset.psEstudo)
  const t = ev.target, r = t.closest('[data-ps-rapido]'), a = t.closest('[data-ps]'), doc = t.closest('[data-ps-doc]'), rel = t.closest('[data-ps-rel]'), ab = t.closest('[data-ps-abrir]')
  if (r) { PSM.filtro.rapido = PSM.filtro.rapido === r.dataset.psRapido ? '' : r.dataset.psRapido; PSM.filtro.fechadas = false; return psmDesenhar() }
  if (a) return PSM_ACOES[a.dataset.ps](PSM.ficha?.pesquisa.id, PSM.ficha)
  const cp = t.closest('[data-ps-campo]')
  if (cp) return PSM_CAMPO[cp.dataset.psCampo](cp.dataset.id)
  if (doc) return psmDoc(doc.dataset.psDoc, doc)
  if (rel) return psmRel(rel.dataset.psRel)
  if (ab) psmAbrir(ab.dataset.psAbrir)
}
