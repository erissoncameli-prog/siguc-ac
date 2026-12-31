// Gestão de Pesquisa: mesa da SEMA (migrations 400 a 400c). Lista por "de quem é a vez" e ficha larga, com os documentos ao lado.
// Lista, filtros, ficha e formulário dentro dela são da peça comum (js/lista-detalhe.js). Rótulos e prazos em js/pesquisa-regras.js.
// O banco diz o que a pessoa pode (`posso`) e de quem é a vez (`vez`).
const PSM = { lista: [], ucs: [], usuarios: [], ficha: null, tela: null }
const PSM_ETAPA = { conferencia: { rotulo: 'Conferência' }, pareceres: { rotulo: 'Pareceres' }, decisao: { rotulo: 'Decisão' }, termos: { rotulo: 'Termo e autorização' }, campo: { rotulo: 'Campo e relatórios' }, fechadas: { rotulo: 'Encerradas e arquivadas' } }
const PSM_VEZ = {
  minha:       { rotulo: 'Sua vez',               curto: 'Sua vez',       dica: 'Esperam por você' },
  vencida:     { rotulo: 'Prazo da SEMA vencido', curto: 'Vencidas',      urgente: true },
  pendencia:   { rotulo: 'Com pendência',         curto: 'Com pendência', dica: 'Suspensa ou relatório vencido', urgente: true },
  sema:        { rotulo: 'Com a equipe da SEMA',  curto: 'Com a SEMA' },
  pesquisador: { rotulo: 'Com o pesquisador',     curto: 'Com o pesquisador' },
  campo:       { rotulo: 'Em campo',              curto: 'Em campo' },
  fechada:     { rotulo: 'Encerradas e arquivadas', curto: 'Encerradas' },
}
const psmColuna = p => (PSQ_ETAPAS[p.etapa] || { coluna: 'conferencia' }).coluna
const psmMinha = p => (p.vez || []).some(v => v.eu)
const psmVencida = p => (psqDias(p.prazo) ?? 1) < 0
// Cada pesquisa fica num grupo só: vale o primeiro que servir.
function psmVez(p) {
  if (psmColuna(p) === 'fechadas') return 'fechada'
  if (psmMinha(p)) return 'minha'
  if (p.suspensa || p.inadimplente) return 'pendencia'
  if (p.com_pesquisador || (p.etapa === 'termos' && !(p.vez || []).length)) return 'pesquisador'
  if (psmVencida(p)) return 'vencida'
  return p.etapa === 'em_campo' ? 'campo' : 'sema'
}
const psmDef = {
  campos: {
    vez: { titulo: 'De quem é a vez', valor: psmVez, opcoes: PSM_VEZ },
    etapa: { titulo: 'Etapa', valor: psmColuna, opcoes: PSM_ETAPA },
    uc: { titulo: 'Unidade de conservação', valor: p => p.uc_id, nome: p => p.uc || 'UC', sem: 'UC não informada' },
  },
  marcas: { vencida: { rotulo: 'Prazo vencido', vale: psmVencida } },
  texto: p => [p.numero, p.titulo, p.pesquisador, p.instituicao, p.aap_numero, p.sei].join(' '),
  antiga: p => psmColuna(p) === 'fechadas',
  ordenar: l => [...l].sort((a, b) => String(a.prazo || '9999').localeCompare(String(b.prazo || '9999'))),   // o prazo mais perto primeiro
}

async function psmIniciar() {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  document.getElementById('app').innerHTML = gerarLayout('Pesquisas', 'pesquisas') + `<div class="fade-in">
    <div class="imt-alto"><p class="imt-sub">Pedidos de pesquisa nas UCs, do envio ao relatório final (IN SEMAPI nº 1/2021). Para conferir credencial na UC, abra no celular o <a href="pesquisa-campo.html">app de campo</a>.</p>
      <div class="ps-alto"><button type="button" class="btn btn-secondary" data-ps="acervo">Estudos publicados</button>${(appState.permissoes || {}).pesquisas === 'editar' ? '<a class="btn btn-secondary" href="primeiros-cadastros.html?rever=prazos-pesquisa">Prazos da norma</a>' : ''}<div id="ps-acoes"></div></div></div>
    <div id="ps-raiz"></div></div></div></div></div>`
  document.addEventListener('click', psmClique)
  PSM.tela = imtCriar({
    id: 'ps', ficha: 'ps-ficha', el: document.getElementById('ps-raiz'), acoes: document.getElementById('ps-acoes'), chave: 'siguc_pesquisas_tela', eu: () => appState.usuario?.id,
    def: psmDef, lista: () => PSM.lista, fichaLarga: true, vaziaInteira: true, agrupar: { vez: 'Vez', etapa: 'Etapa', uc: 'UC' },
    textos: {
      lista: 'Lista de pesquisas', buscar: 'Buscar título, pesquisador, número…', buscarRotulo: 'Buscar pesquisa', detalhe: 'Ficha da pesquisa',
      semFiltro: 'Nenhuma pesquisa com esses filtros.', vazia: () => 'Nenhum pedido de pesquisa ainda.', escolha: 'Escolha uma pesquisa na lista.', detalheVazio: '', naoAchou: 'Pesquisa não encontrada.',
      antigas: (n, aberto) => aberto ? 'Esconder as encerradas e arquivadas' : `Ver as encerradas e arquivadas (${n})`,
    },
    topoAcoes: estreita => !psmPodeNova() ? '' : `<button type="button" class="${estreita ? 'imt-cab-b' : 'btn btn-primary'}" onclick="abrirModalNova()"${estreita ? ' aria-label="Nova pesquisa"' : ''}>${bico('plus')}${estreita ? '' : ' Nova pesquisa'}</button>`,
    linha: psmLinhaLista, buscar: psmBuscar, msg: psqMsg, cabeca: d => d.pesquisa.numero_processo || 'Pesquisa', topo: psmTopoHTML, passo: psmProximo, corpo: psmCorpoHTML, aoDesenhar: imtAssinar,
    aoAbrir: id => history.replaceState(null, '', location.pathname + '?pesquisa=' + encodeURIComponent(id)), aoFechar: () => history.replaceState(null, '', location.pathname),
  })
  const [ucs, us] = await Promise.all([
    db.from('unidades_conservacao').select('id,nome').order('nome'),
    db.from('usuarios').select('id,nome_completo,perfil').eq('ativo', true).order('nome_completo'),
  ])
  PSM.ucs = ucs.data || []; PSM.usuarios = us.data || []
  await psmRecarregar()
  if (typeof _sigucBarCompleta === 'function') _sigucBarCompleta()
  const q = new URLSearchParams(location.search), id = q.get('pesquisa')
  if (id) PSM.tela.abrir(id)
  else if (q.has('autores')) { await psmAcervo(); if (PSM.sit?.edita) pauAbrir() } // aviso do sino
}

async function psmRecarregar() {
  const { data, error } = await db.rpc('pesq_painel')
  if (error) { PSM.tela.erro(`Não foi possível carregar as pesquisas: ${esc(psqMsg(error))}`); return }
  PSM.lista = Array.isArray(data) ? data : []
  PSM.tela.desenhar()
}
const psmPodeNova = () => ['super_admin', 'gestor', 'tecnico'].includes(appState.perfil)
const psmMaiuscula = s => s.replace(/^./, c => c.toUpperCase())
// { texto, nivel } do prazo, no jeito da peça comum
const psmPrazo = d => { const x = psqPrazo(d); return x && { texto: psmMaiuscula(x.txt), nivel: { vencido: 'erro', breve: 'alerta', ok: 'neutro' }[x.cls] } }

function psmLinhaLista(p) {
  const vez = p.vez || [], eu = vez.find(v => v.eu), z = psmPrazo(p.prazo), fim = psmColuna(p) === 'fechadas'
  const quem = p.com_pesquisador ? 'Com o pesquisador' : [...new Set(vez.map(v => v.tarefa))].map(t => `${t}: ${vez.filter(v => v.tarefa === t).map(v => v.nome).join(' ou ')}`).join('; ')
  const s = fim ? { texto: PSQ_RESULTADO[p.resultado] || psqEtapa(p.etapa), nivel: 'neutro' } : p.suspensa ? { texto: 'Suspensa', nivel: 'erro' } : p.inadimplente ? { texto: 'Relatório vencido', nivel: 'erro' } : z || { texto: psqEtapa(p.etapa), nivel: 'neutro' }
  return { nome: p.titulo, titulo: p.titulo, meta: esc([p.pesquisador, p.uc || 'UC não informada'].filter(Boolean).join(' · ')) + (p.numero ? ` · <span class="imt-prot">${esc(p.numero)}</span>` : ''), sit: s.texto, nivel: s.nivel,
    extra: fim ? '' : [eu ? esc(eu.tarefa) : esc(quem || (z ? psqEtapa(p.etapa) : '')), p.rodada > 1 ? 'parecer definitivo' : ''].filter(Boolean).join(' · ') }
}

// ── Ficha ───────────────────────────────────────────────────
async function psmBuscar(id) {
  const [{ data, error }, campo] = await Promise.all([db.rpc('pesq_detalhe', { p_id: id }), db.rpc('pesq_campo', { p_id: id })])
  if (data) { data.campo = data.pesquisa.aap_numero ? campo.data || {} : null; PSM.ficha = data }
  return { data, error }
}
// Relê a lista e a ficha aberta, na mesma altura. Com algo sendo digitado na ficha, ela fica como está.
async function psmAtualizar() {
  const id = PSM.tela.detId
  await psmRecarregar()
  if (id && !PSM.tela.form) await PSM.tela.abrir(id, { manter: true })
}

const psmBtn = (acao, rot, cls) => `<button type="button" class="btn btn-sm ${cls || 'btn-secondary'}" data-ps="${acao}">${rot}</button>`
const psmOuro = (attr, rot) => `<button type="button" class="btn imt-btn-ouro" ${attr}>${rot}</button>`
// Uma frase, UM botão principal (o que falta fazer agora) e, quando couber, os outros caminhos.
function psmProximo(d) {
  const p = d.pesquisa, q = d.posso || {}, ex = d.exigidos || [], falta = ex.filter(x => x.situacao !== 'aceito')
  const quem = (d.vez || []).map(v => v.nome).filter((n, i, a) => a.indexOf(n) === i).join(' ou ')
  const correcao = 'Pedir correção ao pesquisador', arquivar = 'Arquivar por falta de resposta'
  const conferir = falta.filter(x => x.situacao === 'enviado').map(x => (d.documentos || []).find(y => y.tipo === x.tipo && y.situacao === 'enviado' && y.caminho)).find(Boolean)
  const botaoDoc = conferir ? psmOuro(`data-ps-doc="${esc(conferir.id)}"`, 'Conferir: ' + esc(conferir.tipo_nome || 'documento')) : ''
  let t = '', ouro = '', b = ''
  if (p.complementacao_solicitada) {
    t = `Com o pesquisador, que responde até ${psqData(p.complementacao_prazo)}: ${p.complementacao_motivo || ''}`
    if (q.conferir && psqDias(p.complementacao_prazo) < 0) ouro = psmOuro('data-ps="arquivar"', arquivar)
  } else if (p.etapa === 'submetida') {
    t = falta.length ? [['enviado', 'Para conferir'], ['falta', 'Falta o pesquisador enviar'], ['recusado', 'Recusado']].map(([k, r]) => { const l = falta.filter(x => x.situacao === k); return l.length ? `${r}: ${l.map(x => x.nome).join(', ')}.` : '' }).filter(Boolean).join(' ') : 'Todos os documentos foram aceitos. Já dá para pedir os pareceres.'
    if (q.conferir) {
      ouro = !falta.length ? psmOuro('data-ps="concluir-conferencia"', 'Pedir os pareceres') : botaoDoc || psmOuro('data-ps="complemento"', correcao)
      if (!ouro.includes('"complemento"')) b = psmBtn('complemento', correcao)
    }
  } else if (p.etapa === 'pareceres') {
    const dado = s => (d.pareceres || []).some(r => r.setor === s && r.rodada === p.rodada && !r.superado)
    t = `${p.rodada > 1 ? 'Parecer definitivo, depois da manifestação. ' : ''}UC: ${dado('uc') ? 'parecer dado' : 'com ' + (d.pareceristas?.uc || 'ninguém definido')}. Biodiversidade: ${dado('biodiversidade') ? 'parecer dado' : 'com ' + (d.pareceristas?.biodiversidade || 'ninguém definido')}.`
    if (falta.length) t += ' Há documento novo para conferir antes.'
    const meus = falta.length ? [] : [q.parecer_uc && !dado('uc') && ['parecer-uc', 'Dar o parecer da UC'], q.parecer_bio && !dado('biodiversidade') && ['parecer-bio', 'Dar o parecer da biodiversidade']].filter(Boolean)
    ouro = meus.length ? psmOuro(`data-ps="${meus[0][0]}"`, meus[0][1]) : q.conferir ? botaoDoc : ''
    b = (meus[1] ? psmBtn(...meus[1]) : '') + (q.conferir || q.parecer_uc || q.parecer_bio ? psmBtn('complemento', correcao) : '')
  } else if (p.etapa === 'decisao') {
    t = `Os dois pareceres estão prontos. A decisão é da Diretoria Técnica${quem ? ' (' + quem + ')' : ''}.`
    if (q.decidir) ouro = psmOuro('data-ps="decidir"', 'Decidir')
  } else if (p.etapa === 'manifestacao') {
    t = `Negada na primeira decisão. O pesquisador pode se manifestar até ${psqData(p.prazo_etapa)}.`
    if (q.conferir && psqDias(p.prazo_etapa) < 0) ouro = psmOuro('data-ps="arquivar"', arquivar)
  } else if (p.etapa === 'termos') {
    t = falta.length ? (falta[0].situacao === 'enviado' ? 'O Termo de Compromisso chegou. Confira as assinaturas da equipe e da instituição.' : `Autorizada. Falta o Termo de Compromisso assinado, até ${psqData(p.prazo_etapa)}.`) : 'Termo aceito. Falta emitir a autorização.'
    if (q.emitir && !falta.length) ouro = psmOuro('data-ps="emitir"', 'Emitir a autorização')
    else if (q.conferir) ouro = botaoDoc
    b = q.conferir && falta.length ? psmBtn('complemento', correcao) + (psqDias(p.prazo_etapa) < 0 ? psmBtn('arquivar', arquivar) : '') : ''
  } else if (p.etapa === 'em_campo') {
    const ida = (d.campo?.idas || []).find(i => i.situacao === 'pedida'), ent = (d.campo?.equipe_pendente || [])[0]
    t = ida ? 'Há ida a campo para responder. Os detalhes estão em Idas a campo.' : ent ? 'Há mudança na equipe para conferir. Veja em Equipe e credenciais.' : p.suspensa_em ? `Autorização suspensa em ${psqData(p.suspensa_em)}: ${p.suspensa_motivo}` : `Autorização ${p.aap_numero}, válida até ${psqData(p.aap_validade)}.`
    if (q.conferir) {
      if (ida) ouro = psmOuro(`data-ps-campo="ida" data-id="${esc(ida.id)}"`, 'Responder a ida a campo')
      else if (ent) ouro = psmOuro(`data-ps-campo="equipe" data-id="${esc(ent.id)}"`, 'Conferir a equipe')
      b = psmBtn('campo', 'Registrar o fim do campo')
    }
  } else if (p.etapa === 'relatorios') {
    const r = (d.relatorios || []).filter(x => x.status !== 'aprovado'), chegou = r.find(x => x.status === 'entregue')
    t = r.length ? r.map(x => `${PSQ_REL[x.tipo]}: ${PSQ_SIT_REL[x.status].toLowerCase()}${x.status === 'entregue' ? '' : ' (' + psqData(x.prazo) + ')'}`).join('. ') + '.' : 'Todos os relatórios foram aprovados.'
    if (q.emitir && !r.length) ouro = psmOuro('data-ps="encerrar"', 'Encerrar a pesquisa')
    else if (q.conferir && chegou) ouro = psmOuro(`data-ps-rel="${esc(chegou.id)}"`, 'Avaliar: ' + PSQ_REL[chegou.tipo].toLowerCase())
  } else t = PSQ_RESULTADO[p.resultado] || psqEtapa(p.etapa)
  return { texto: t, html: ouro + (b ? `<div class="imt-docs">${b}</div>` : '') }
}

function psmDocsHTML(d) {
  const docs = d.documentos || [], q = d.posso || {}, fechado = ['encerrada', 'arquivada'].includes(d.pesquisa.etapa)
  const faltam = (d.exigidos || []).filter(x => x.situacao === 'falta').map(x => `<li class="ps-doc"><div class="ps-doc-n">${esc(x.nome)}<small>${esc(x.base || '')}</small></div><span class="ps-sit falta">${PSQ_SIT_DOC.falta}</span></li>`).join('')
  const linha = x => `<li class="ps-doc${x.situacao === 'substituido' ? ' velho' : ''}"><div class="ps-doc-n">${esc(x.tipo_nome || x.tipo)}${x.versao > 1 || x.situacao === 'substituido' ? ` · versão ${x.versao}` : ''}
      <small>${esc(x.nome)} · ${psqTam(x.tamanho)} · ${psqData(x.criado_em)}${x.nivel === 'pessoal' ? ' · dado pessoal' : ''}</small>${x.motivo ? `<small class="ps-motivo">${esc(x.motivo)}</small>` : ''}</div>
      <span class="ps-sit ${x.situacao}">${PSQ_SIT_DOC[x.situacao]}</span>
      ${x.caminho ? `<button type="button" class="btn btn-xs btn-secondary" data-ps-doc="${esc(x.id)}">${q.conferir && x.situacao === 'enviado' && !fechado ? 'Conferir' : 'Abrir'}</button>` : '<small class="ps-doc-res">restrito</small>'}</li>`
  const atuais = docs.filter(x => x.situacao !== 'substituido'), velhos = docs.filter(x => x.situacao === 'substituido')
  return `<ul class="ps-docs">${faltam}${atuais.map(linha).join('')}</ul>
    ${velhos.length ? `<details class="ps-velhos"><summary>Versões anteriores (${velhos.length})</summary><ul class="ps-docs">${velhos.map(linha).join('')}</ul></details>` : ''}
    ${q.conferir && !fechado ? `<div class="imt-docs">${psmBtn('anexar', bico('paperclip') + ' Anexar documento')}</div>` : ''}`
}
// Em campo (migration 403): equipe, credenciais, idas, coletas e o que foi conferido lá
const PSM_CORRIGIDO = { nome_comum: 'nome comum', nome_cientifico: 'nome científico', taxon: 'grupo', material: 'material', quantidade: 'quantidade', unidade: 'unidade', coletor: 'quem coletou', tombamento: 'tombamento', ameacada: 'espécie ameaçada', coletado_em: 'data', lat: 'ponto', lng: 'ponto', observacao: 'observação', fotos: 'fotos' }
const psmFotosColeta = k => imtFotos((k.fotos || []).map((f, i) => [`Foto ${i + 1}`, `/storage/v1/object/public/${PSQ_BUCKET}/${f.caminho}`]))
const psmCorrecao = k => k.correcao ? `Corrigida ${k.correcao.vezes > 1 ? k.correcao.vezes + ' vezes, a última' : ''} em ${psqDataHora(k.correcao.em)}: ${[...new Set(k.correcao.campos.map(x => PSM_CORRIGIDO[x] || x))].join(', ')}`.replace(/ +/g, ' ') : ''
function psmCampoHTML(d) {
  const c = d.campo, conf = d.posso?.conferir && ['em_campo', 'relatorios'].includes(d.pesquisa.etapa)
  if (!c) return ''
  const b = (acao, id, rot) => `<button type="button" class="btn btn-xs btn-secondary" data-ps-campo="${acao}" data-id="${esc(id)}">${rot}</button>`
  const item = (t, sub, sit, cls, bt) => `<li class="ps-doc"><div class="ps-doc-n">${t}<small>${sub}</small></div>${sit ? `<span class="ps-sit ${cls}">${sit}</span>` : ''}${bt || ''}</li>`
  const idas = (c.idas || []).map(i => item(`${psqData(i.inicio)} a ${psqData(i.fim)} · ${esc(i.local)}`, `${esc((i.quem || []).join(', '))}<br>${esc(i.atividades)}${i.apoio ? '<br>Apoio pedido: ' + esc(i.apoio) : ''}${i.alojamento ? '<br>Pede alojamento' : ''}${i.resposta ? '<br>Resposta: ' + esc(i.resposta) : ''}${i.entrada_em ? '<br>Entrou em ' + psqDataHora(i.entrada_em) + (i.saida_em ? ', saiu em ' + psqDataHora(i.saida_em) : '') : ''}`,
    PSQ_IDA[i.situacao], { confirmada: 'aceito', recusada: 'recusado', pedida: 'enviado', falta_termo: 'falta' }[i.situacao] || '', conf && i.situacao === 'pedida' ? b('ida', i.id, 'Responder') : '')).join('')
  const pend = (c.equipe_pendente || []).map(e => item(esc(e.nome), esc(PSQ_FUNCOES[e.funcao] || e.funcao), 'Quer entrar na equipe', 'enviado', conf ? b('equipe', e.id, 'Aceitar') : '')).join('')
  const cred = (c.credenciais || []).map(k => item(esc(k.nome), esc(k.numero), PSQ_SIT_CRED[k.situacao], k.situacao === 'valida' ? 'aceito' : 'recusado')).join('')
  const col = (c.coletas || []).map(k => item(esc(k.nome_cientifico || k.nome_comum), `${esc(PSQ_MATERIAL[k.material])}, ${k.quantidade} ${esc(k.unidade)} · ${psqDataHora(k.coletado_em)} · ${esc(k.coletor)}${k.ameacada ? ' · espécie ameaçada' : ''}${k.observacao ? '<br>' + esc(k.observacao) : ''}${k.conferencia_obs ? '<br>Conferência: ' + esc(k.conferencia_obs) : ''}${k.correcao ? '<br>' + esc(psmCorrecao(k)) : ''}`,
    k.conferida == null ? 'Sem conferir' : k.conferida ? 'Confere' : 'Não confere', k.conferida == null ? 'enviado' : k.conferida ? 'aceito' : 'recusado', conf && k.conferida == null ? b('coleta', k.id, 'Conferir') : '') + ((k.fotos || []).length ? `<li class="ps-fotos">${psmFotosColeta(k)}</li>` : '')).join('')
  const ab = (c.abordagens || []).map(a => item(`${esc(a.nome || '')}`, `${psqDataHora(a.em)} · ${esc(a.por)}${a.observacao ? '<br>' + esc(a.observacao) : ''}`, a.regular ? 'Regular' : 'Irregular', a.regular ? 'aceito' : 'recusado')).join('')
  const ul = x => x ? `<ul class="ps-docs">${x}</ul>` : ''
  return imtSec('Idas a campo', ul(idas)) + imtSec('Equipe e credenciais', ul(pend + cred) + (conf && (c.credenciais || []).some(k => k.token) ? `<div class="imt-docs">${b('imprimir', '', 'Imprimir credenciais')}</div>` : ''))
    + imtSec('Coletas', ul(col) + (col && conf ? `<div class="imt-docs">${b('csv', '', 'Baixar planilha')}</div>` : '')) + imtSec('Conferências em campo', ul(ab))
}
const PSM_CAMPO = {
  ida: id => { const i = PSM.ficha.campo.idas.find(x => x.id === id)
    return psmForm({ titulo: `Ida de ${psqData(i.inicio)} a ${psqData(i.fim)}`, ok: 'Responder', corpo: `<p>${esc(i.local)}. ${esc(i.atividades)}</p>
      <fieldset class="ps-escolha ps-col"><legend>Resposta</legend><label><input type="radio" name="a" value="confirmada"> Confirmar</label><label><input type="radio" name="a" value="falta_termo"> Tem risco: pedir o Termo de Assunção de Riscos</label><label><input type="radio" name="a" value="recusada"> Não pode</label></fieldset>
      ${psmArea('t', 'Recado ao pesquisador', 'Obrigatório, menos para confirmar. Diga quem acompanha, o ponto de encontro ou o motivo.', 3)}`,
      fn: v => v.a ? psmRpc('pesq_ida_responder', { p_ida: id, p_resposta: v.a, p_texto: v.t }) : 'Escolha a resposta.' }) },
  equipe: id => psmForm({ titulo: 'Aceitar na equipe', ok: 'Aceitar e emitir a credencial', corpo: '<p>Confira antes se o Termo de Compromisso assinado por essa pessoa foi aceito, na lista de documentos.</p>', fn: () => psmRpc('pesq_equipe_aceitar', { p_equipe: id }) }),
  coleta: id => { const c = PSM.ficha.campo.coletas.find(x => x.id === id)
    return psmForm({ titulo: 'Conferir a coleta', ok: 'Registrar', corpo: `<p><b>${esc(c.nome_cientifico || c.nome_comum)}</b>, ${c.quantidade} ${esc(c.unidade)}. Ponto: ${c.lat}, ${c.lng}.</p>${c.correcao ? `<p>${esc(psmCorrecao(c))}.</p>` : ''}${psmFotosColeta(c)}
      <fieldset class="ps-escolha"><legend>O material é este?</legend><label><input type="radio" name="a" value="1"> Confere</label><label><input type="radio" name="a" value="0"> Não confere</label></fieldset>${psmArea('t', 'Observação', 'Obrigatória se não confere. O pesquisador lê e pode corrigir.', 2)}`,
      fn: v => v.a === undefined ? 'Diga se confere.' : psmRpc('pesq_coleta_conferir', { p_id: id, p_confere: v.a === '1', p_obs: v.t }) }) },
  imprimir: () => { if (!psqImprimirCredenciais(PSM.ficha, PSM.ficha.campo.credenciais)) toast('O navegador bloqueou a janela de impressão', 'warning') },
  csv: () => psqBaixar(`coletas-${PSM.ficha.pesquisa.aap_numero.replace(/\W+/g, '-')}.csv`, psqColetasCSV(PSM.ficha.campo.coletas), 'text/csv'),
}
function psmPareceresHTML(d) {
  return (d.pareceres || []).map(r => {
    const n = `${r.setor === 'uc' ? 'Parecer da UC' : 'Parecer da biodiversidade'}${r.rodada > 1 ? ' (definitivo)' : ''}`
    if (!r.aberto) return `<div class="ps-parecer"><b>${n}</b><p>Já foi dado. O texto abre quando os dois estiverem prontos.</p></div>`
    return `<details class="ps-parecer"${r.superado ? '' : ' open'}><summary><b>${n}</b> <span class="ps-conc ${r.conclusao}">${PSQ_CONCLUSAO[r.conclusao]}</span>${r.superado ? ' · sem efeito, o projeto mudou' : ''}</summary>
      <p class="imt-desc">${esc(r.texto)}</p>${r.condicionantes ? `<p class="imt-desc"><b>Condições:</b> ${esc(r.condicionantes)}</p>` : ''}
      <ul class="ps-crit">${Object.keys(PSQ_CRITERIOS).map(k => `<li><span>${PSQ_CRITERIOS[k]}</span><span class="n-${r.criterios[k]}">${PSQ_NOTAS[r.criterios[k]] || '—'}</span></li>`).join('')}</ul>
      <small>${esc(r.autor)} · ${psqDataHora(r.criado_em)}</small></details>`
  }).join('') + (d.decisoes || []).map(x => `<div class="ps-parecer"><b>Decisão da Diretoria${x.rodada > 1 ? ' (definitiva)' : ''}</b> <span class="ps-conc ${x.autorizada ? 'favoravel' : 'contrario'}">${x.autorizada ? 'Autorizada' : 'Negada'}</span>
      <p class="imt-desc">${esc(x.texto)}</p>${x.condicionantes ? `<p class="imt-desc"><b>Condições:</b> ${esc(x.condicionantes)}</p>` : ''}<small>${esc(x.autor)} · ${psqDataHora(x.criado_em)}</small></div>`).join('')
    + (d.pesquisa.manifestacao_texto ? `<div class="ps-parecer"><b>Manifestação do pesquisador</b><p class="imt-desc">${esc(d.pesquisa.manifestacao_texto)}</p><small>${psqDataHora(d.pesquisa.manifestacao_em)}</small></div>` : '')
}
function psmTopoHTML(d) {
  const p = d.pesquisa, fechado = ['encerrada', 'arquivada'].includes(p.etapa), z = fechado ? null : psmPrazo(p.complementacao_solicitada ? p.complementacao_prazo : p.prazo_etapa)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(p.titulo)}</h4>
      <p class="imt-meta">${esc([d.uc?.nome || 'UC não informada', p.pesquisador_nome, p.pesquisador_instituicao].filter(Boolean).join(' · '))}</p>
      <p class="imt-det-sit">${esc(psqEtapa(p.etapa))}${p.resultado && fechado ? ' · ' + esc(PSQ_RESULTADO[p.resultado]) : ''}${z ? ` · <span class="imt-${z.nivel}">${esc(z.texto)}</span>` : ''}</p></header>`
}
// Documentos num lado, o resto no outro. Em tela estreita viram uma coluna só, com os documentos primeiro.
function psmCorpoHTML(d) {
  const p = d.pesquisa, q = d.posso || {}, fechado = ['encerrada', 'arquivada'].includes(p.etapa)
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
  return `<div class="imt-lado">${imtSec('Documentos', psmDocsHTML(d))}
      ${imtSec('Relatórios', (d.relatorios || []).map(r => `<div class="ps-rel"><div><b>${PSQ_REL[r.tipo]}</b><small>${r.status === 'aprovado' ? '' : 'Prazo: ' + psqData(r.prazo) + '. '}${esc(r.observacoes || '')}</small></div><span class="ps-sit ${r.status}">${PSQ_SIT_REL[r.status]}</span>
          ${r.status === 'entregue' && q.conferir ? `<button type="button" class="btn btn-xs btn-secondary" data-ps-rel="${esc(r.id)}">Avaliar</button>` : ''}</div>`).join(''))}
      ${psmCampoHTML(d)}</div>
    <div class="imt-resto">${imtSec('Pareceres e decisão', psmPareceresHTML(d))}
      ${imtSec('Pedido', imtDl([['Pesquisador', esc(p.pesquisador_nome)], ['Instituição', esc(p.pesquisador_instituicao)], ['E-mail', esc(p.pesquisador_email)], ['CPF', esc(p.pesquisador_cpf)],
          ['UC', esc(d.uc?.nome) || '<span class="ps-mal">não informada</span>'], ['Período', `${psqData(p.data_inicio_prevista)} a ${psqData(p.data_fim_prevista)}`], ['SISBIO', esc(p.sisbio_numero)], ['SisGen', esc(p.sisgen_numero)],
          ['Envolve', esc(marcas.join(', '))], ['Autorização', p.aap_numero ? esc(p.aap_numero) + ', até ' + psqData(p.aap_validade) : ''], ['Quem confere', esc(d.conferente)]]) + `<p class="imt-desc">${esc(p.resumo)}</p>`)}
      ${imtSec('Equipe', (d.equipe || []).length ? `<ul class="ps-equipe">${d.equipe.map(e => `<li><b>${esc(e.nome)}</b><small>${esc([PSQ_FUNCOES[e.funcao] || e.funcao, e.instituicao].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : '')}
      ${imtSec('Registro no SEI', imtDl([['Processo', esc(p.sei_processo) || (q.conferir ? '<span class="ps-mal">não informado</span>' : '—')], ['Documento', esc(p.sei_documento)]]) + (q.conferir ? `<div class="imt-docs">${psmBtn('sei', p.sei_processo ? 'Corrigir' : 'Informar')}</div>` : ''))}
      ${imtSec('Outras ações', outras ? `<div class="imt-docs">${outras}</div>` : '')}
      ${imtSec('Linha do tempo', `<ol class="imt-evs">${(d.historico || []).map(h => `<li class="imt-ev"><div class="imt-ev-quando">${psqDataHora(h.em)}${h.quem ? ' · ' + esc(h.quem) : ''}</div><div class="imt-ev-txt"><b>${psqEtapa(h.para)}</b>${h.texto ? '. ' + esc(h.texto) : ''}</div></li>`).join('')}</ol>`)}</div>`
}

// ── Formulário dentro da ficha ──────────────────────────────
// Mesmo combinado da janela: fn devolve texto de erro (o formulário continua aberto) ou nada (fecha e atualiza).
function psmForm({ titulo, corpo, ok, perigo, fn }) {
  const j = PSM.tela.formulario(titulo, corpo + '<p class="ps-erro" role="alert" hidden></p>', ok, perigo), er = j.el.querySelector('.ps-erro')
  j.el.classList.add('ps-form'); imtAssinar(j.el)
  j.ok?.addEventListener('click', async () => {
    const volta = btnEspera(j.ok)
    let msg
    try { msg = await fn(Object.fromEntries(new FormData(j.el)), j.el) } catch (e) { msg = psqMsg(e) }
    volta()
    er.hidden = !msg; er.textContent = msg || ''
    if (msg) { er.scrollIntoView({ block: 'nearest' }); return }
    j.fechar(); await psmAtualizar()
  })
  return j.el
}

// ── Janela (cadastro novo e estudos publicados) ─────────────
function psmJanela({ titulo, corpo, ok, perigo, fn, largo }) {
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto imt-ov'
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
const psmSenha = () => psmCampo('senha', 'Sua senha do Sigabio', '<input @ type="password" autocomplete="current-password">', 'A assinatura fica registrada com o seu nome e a hora.')
async function psmRpc(f, a) { const { data, error } = await db.rpc(f, a); if (error) return psqMsg(error); if (data && data.ok === false) return data.erro; PSM._ret = data }

const PSM_ACOES = {
  'concluir-conferencia': id => psmForm({ titulo: 'Pedir os pareceres', ok: 'Pedir', corpo: `<p>O pedido vai para o parecer da UC e o da biodiversidade.</p>${psmArea('t', 'Observação (se quiser)', '', 2)}`, fn: v => psmRpc('pesq_conferencia_concluir', { p_id: id, p_texto: v.t }) }),
  complemento: (id, d) => { const f = (d.exigidos || []).filter(x => ['falta', 'recusado'].includes(x.situacao)); return psmForm({ titulo: 'Pedir correção ao pesquisador', ok: 'Enviar pedido', corpo: `${f.length ? `<p>Vai no pedido: <b>${esc(f.map(x => x.nome).join(', '))}</b>.</p>` : ''}${psmArea('t', f.length ? 'Explicação (se quiser)' : 'O que precisa ser corrigido', 'O pesquisador tem 15 dias. O prazo da SEMA para enquanto isso.')}`, fn: v => psmRpc('pesq_pedir_complemento', { p_id: id, p_texto: v.t }) }) },
  arquivar: id => psmForm({ titulo: 'Arquivar por falta de resposta', ok: 'Arquivar', perigo: true, corpo: `<p>O pedido é fechado e não volta. O pesquisador terá de enviar outro.</p>${psmArea('t', 'Motivo', '', 3)}`, fn: v => psmRpc('pesq_arquivar', { p_id: id, p_motivo: 'sem_resposta', p_texto: v.t }) }),
  desistencia: id => psmForm({ titulo: 'Registrar desistência', ok: 'Arquivar o pedido', perigo: true, corpo: psmArea('t', 'Como o pesquisador comunicou a desistência', '', 3), fn: v => psmRpc('pesq_arquivar', { p_id: id, p_motivo: 'desistencia', p_texto: v.t }) }),
  'parecer-uc': id => psmParecer(id, 'uc'),
  'parecer-bio': id => psmParecer(id, 'biodiversidade'),
  decidir: (id, d) => {
    const ov = psmForm({ titulo: 'Decisão da Diretoria', largo: true, ok: 'Assinar a decisão', corpo: `
      <p>${(d.pareceres || []).filter(r => r.aberto && !r.superado && r.rodada === d.pesquisa.rodada).map(r => `${r.setor === 'uc' ? 'UC' : 'Biodiversidade'}: <b>${PSQ_CONCLUSAO[r.conclusao]}</b>`).join(' · ')}</p>
      <fieldset class="ps-escolha"><legend>Decisão</legend><label><input type="radio" name="a" value="1"> Autorizar</label><label><input type="radio" name="a" value="0"> Negar</label></fieldset>
      ${psmArea('t', 'Justificativa', d.pesquisa.rodada > 1 ? 'Esta decisão é definitiva.' : 'Se negar, o pesquisador tem 15 dias para se manifestar.')}
      <div data-sim hidden>${psmCampo('v', 'Válida até', `<input @ type="date" value="${esc(d.pesquisa.data_fim_prevista || '')}">`)}${psmArea('c', 'Condições (se houver)', '', 3)}</div>${psmSenha()}`,
      fn: v => v.a === undefined ? 'Escolha autorizar ou negar.' : psmRpc('pesq_decidir', { p_id: id, p: { autoriza: v.a === '1', texto: v.t, validade: v.v, condicionantes: v.c }, p_senha: v.senha }) })
    ov.addEventListener('change', ev => { if (ev.target.name === 'a') ov.querySelector('[data-sim]').hidden = ev.target.value !== '1' })
    if (!ov.querySelector('[name=c]').value) ov.querySelector('[name=c]').value = [...new Set((d.pareceres || []).filter(r => r.aberto && !r.superado && r.rodada === d.pesquisa.rodada).map(r => r.condicionantes).filter(Boolean))].join('\n')
  },
  emitir: id => psmForm({ titulo: 'Emitir a autorização', ok: 'Emitir', corpo: '<p>A autorização ganha número e código QR. A pesquisa passa a contar como em campo e os prazos dos relatórios começam a valer.</p>', fn: async () => { const e = await psmRpc('pesq_emitir', { p_id: id }); if (e) return e; toast('Autorização ' + PSM._ret.aap_numero + ' emitida', 'success'); psmAap(id) } }),
  aap: id => psmAap(id),
  campo: id => psmForm({ titulo: 'Registrar o fim do campo', ok: 'Registrar', corpo: psmCampo('f', 'Último dia em campo', '<input @ type="date">') + psmArea('t', 'Os equipamentos foram retirados da UC?', 'Se algo ficou, diga o que é e por quê.', 3), fn: v => psmRpc('pesq_campo_concluir', { p_id: id, p_fim: v.f || null, p_retirada: v.t }) }),
  encerrar: id => psmForm({ titulo: 'Encerrar a pesquisa', ok: 'Encerrar', corpo: psmArea('t', 'Nota de encerramento', '', 3), fn: v => psmRpc('pesq_encerrar', { p_id: id, p_texto: v.t }) }),
  suspender: id => psmSuspender(id, 'suspender', 'Suspender a autorização', 'O código QR passa a mostrar que a autorização está suspensa.'),
  reativar: id => psmSuspender(id, 'reativar', 'Reativar a autorização', ''),
  cancelar: id => psmSuspender(id, 'cancelar', 'Cancelar a autorização', 'O cancelamento é definitivo.'),
  'designar-uc': (id, d) => psmDesignar(id, 'uc', 'Parecerista da UC', d.pareceristas?.uc),
  'designar-biodiversidade': (id, d) => psmDesignar(id, 'biodiversidade', 'Parecerista da biodiversidade', d.pareceristas?.biodiversidade),
  'designar-conferencia': (id, d) => psmDesignar(id, 'conferencia', 'Quem confere o pedido', d.conferente),
  ajustar: (id, d) => { const p = d.pesquisa, m = [['coleta', 'coleta_biologica', 'Coleta de material'], ['humanos', 'pesquisa_humanos', 'Pesquisa com pessoas'], ['animais', 'envolve_animais', 'Manejo de animais'], ['imagem', 'usa_imagem', 'Uso de imagem'], ['area_particular', 'area_particular', 'Área particular ou de morador']]
    psmForm({ titulo: 'Corrigir dados do pedido', ok: 'Salvar', corpo: `${psmCampo('uc_id', 'UC', `<select @><option value="">Escolha</option>${PSM.ucs.map(u => `<option value="${esc(u.id)}"${u.id === p.uc_id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select>`)}
      <fieldset class="ps-escolha ps-col"><legend>A pesquisa envolve</legend>${m.map(([k, c, r]) => `<label><input type="checkbox" name="${k}"${p[c] ? ' checked' : ''}> ${r}</label>`).join('')}</fieldset><p class="ps-dica">Cada opção marcada pede um documento a mais.</p>${psmArea('motivo', 'Motivo da correção', '', 2)}`,
      fn: v => psmRpc('pesq_dados_ajustar', { p_id: id, p: { uc_id: v.uc_id, motivo: v.motivo, ...Object.fromEntries(m.map(([k]) => [k, !!v[k]])) } }) }) },
  sei: (id, d) => psmForm({ titulo: 'Registro no SEI', ok: 'Salvar', corpo: psmCampo('p', 'Número do processo', `<input @ value="${esc(d.pesquisa.sei_processo || '')}" placeholder="0000.000000.00000/2026-00">`) + psmCampo('n', 'Número do documento', `<input @ inputmode="numeric" value="${esc(d.pesquisa.sei_documento || '')}">`), fn: v => psmRpc('pesq_sei', { p_id: id, p_processo: v.p, p_documento: v.n }) }),
  anexar: async id => {
    const { data } = await db.from('pesquisa_doc_tipos').select('tipo,nome').order('ordem')
    psmForm({ titulo: 'Anexar documento', ok: 'Enviar', corpo: psmCampo('tipo', 'Documento', `<select @>${(data || []).map(t => `<option value="${esc(t.tipo)}">${esc(t.nome)}</option>`).join('')}</select>`) + psmCampo('arq', 'Arquivo', '<input @ type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png">', 'Até 20 MB. Se já houver um igual, este vira a versão nova.'), fn: async v => { await psqEnviarDoc(db, id, v.tipo, v.arq) } })
  },
  dossie: (id, d) => psmDossie(d),
  acervo: () => psmAcervo(),
  dwc: () => psmDarwinCore(),
}
const psmSuspender = (id, acao, titulo, aviso) => psmForm({ titulo, ok: titulo.split(' ')[0], perigo: acao !== 'reativar', corpo: `${aviso ? `<p>${aviso}</p>` : ''}${psmArea('t', 'Motivo', 'Pelo menos 20 letras.', 3)}`, fn: v => psmRpc('pesq_suspender', { p_id: id, p_acao: acao, p_texto: v.t }) })
const psmDesignar = (id, setor, titulo, atual) => psmForm({ titulo, ok: 'Definir', corpo: `${atual ? `<p>Hoje: <b>${esc(atual)}</b>.</p>` : ''}${psmCampo('u', 'Servidor', `<select @><option value="">Escolha</option>${PSM.usuarios.filter(u => ['tecnico', 'gestor', 'super_admin', 'biologo', 'gestor_uc', 'chefe_departamento'].includes(u.perfil)).map(u => `<option value="${esc(u.id)}">${esc(u.nome_completo)}</option>`).join('')}</select>`)}`, fn: v => v.u ? psmRpc('pesq_designar', { p_id: id, p_setor: setor, p_usuario: v.u }) : 'Escolha a pessoa.' })
const psmParecer = (id, setor) => psmForm({ titulo: setor === 'uc' ? 'Parecer da UC' : 'Parecer da biodiversidade', largo: true, ok: 'Assinar o parecer', corpo: `
    <div class="ps-crit-form">${Object.entries(PSQ_CRITERIOS).map(([k, r]) => `<label for="ps-c-k_${k}">${r}</label><select id="ps-c-k_${k}" name="k_${k}" class="form-control"><option value="">Escolha</option>${Object.entries(PSQ_NOTAS).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`).join('')}</div>
    ${psmArea('t', 'Parecer', 'Pelo menos 50 letras. O outro parecerista só lê depois que os dois assinarem.', 6)}
    ${psmCampo('c', 'Conclusão', `<select @><option value="">Escolha</option>${Object.entries(PSQ_CONCLUSAO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`)}
    ${psmArea('cond', 'Condições', 'Obrigatório se for favorável com condições.', 2)}${psmSenha()}`,
  fn: v => psmRpc('pesq_parecer', { p_id: id, p: { setor, conclusao: v.c, texto: v.t, condicionantes: v.cond, criterios: Object.fromEntries(Object.keys(PSQ_CRITERIOS).map(k => [k, v['k_' + k]])) }, p_senha: v.senha }) })

// Baixa o arquivo e calcula o código. Só avalia quem abriu o arquivo, e só se ele for o mesmo que foi enviado.
async function psmBaixar(x, botao) {
  const volta = btnEspera(botao)
  const { data: blob, error } = await db.storage.from(PSQ_BUCKET).download(x.caminho)
  volta()
  if (error || !blob) { toast('Não foi possível abrir o documento', 'error'); return null }
  const sha = await psqSha256(blob), igual = !x.sha256 || x.sha256 === sha
  return { sha, igual, html: `<p>${esc(x.nome)}</p><p><a class="btn btn-secondary" href="${URL.createObjectURL(blob)}" target="_blank" rel="noopener" data-abrir${/pdf|image/.test(blob.type) ? '' : ` download="${esc(x.nome)}"`}>${bico('eye')} Abrir o arquivo</a></p>
    <p class="${igual ? 'ps-ok' : 'ps-mal'}">${!igual ? 'O arquivo guardado é diferente do que foi enviado. Não avalie e avise o administrador.' : x.sha256 ? 'O arquivo é o mesmo que foi enviado.' : 'Enviado antes de existir a conferência de integridade.'}</p>` }
}
async function psmDoc(docId, botao) {
  const d = PSM.ficha, x = (d.documentos || []).find(y => y.id === docId)
  if (!x || !x.caminho) return
  const a = await psmBaixar(x, botao)
  if (!a || PSM.ficha !== d) return   // a pessoa já abriu outra pesquisa
  const avalia = d.posso?.conferir && x.situacao !== 'substituido' && a.igual && !['encerrada', 'arquivada'].includes(d.pesquisa.etapa)
  const f = psmForm({ titulo: x.tipo_nome || 'Documento', ok: avalia ? 'Registrar' : '', corpo: a.html
    + (avalia ? `<fieldset class="ps-escolha" data-aval disabled><legend>Abra o arquivo antes de avaliar</legend><label><input type="radio" name="a" value="1"> Aceitar</label><label><input type="radio" name="a" value="0"> Recusar</label></fieldset>${psmArea('m', 'Motivo (obrigatório para recusar)', '', 2)}` : ''),
    fn: v => v.a === undefined ? 'Abra o arquivo e escolha aceitar ou recusar.' : psmRpc('pesq_documento_avaliar', { p_doc: x.id, p_aceito: v.a === '1', p_motivo: v.m, p_sha256: a.sha }) })
  const abre = f.querySelector('[data-abrir]')
  abre.addEventListener('click', () => { const s = f.querySelector('[data-aval]'); if (s) { s.disabled = false; s.querySelector('legend').textContent = 'Avaliação' } })
  abre.focus({ preventScroll: true })
}
async function psmRel(id, botao) {
  const d = PSM.ficha, r = d.relatorios.find(x => x.id === id), x = (d.documentos || []).find(y => y.id === r.documento_id && y.caminho)
  const a = x ? await psmBaixar(x, botao) : null
  if ((x && !a) || PSM.ficha !== d) return
  psmForm({ titulo: 'Avaliar ' + PSQ_REL[r.tipo].toLowerCase(), ok: 'Registrar', corpo: `${a ? a.html : ''}<fieldset class="ps-escolha"><legend>Avaliação</legend><label><input type="radio" name="a" value="1"> Aprovar</label><label><input type="radio" name="a" value="0"> Devolver</label></fieldset>${psmArea('t', 'Observação', 'Para devolver, diga o que corrigir (pelo menos 20 letras).')}`,
    fn: v => v.a === undefined ? 'Escolha aprovar ou devolver.' : psmRpc('pesq_relatorio_avaliar', { p_rel: id, p_aprovado: v.a === '1', p_texto: v.t }) })
}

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
    PSM.tela.abrir(p.id, { manter: true })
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
  await psmRecarregar(); if (data?.id) PSM.tela.abrir(data.id)
}

// ── Ocorrências para o SiBBr (o acervo de estudos fica em js/pesquisa-acervo.js) ──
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

async function psmClique(ev) {
  const t = ev.target, est = t.closest('[data-ps-estudo]')
  if (est) return psmEstudo(est.dataset.psEstudo)
  const b = t.closest('[data-ps],[data-ps-campo],[data-ps-doc],[data-ps-rel]')
  if (!b || (b.closest('#ps-ficha') && !(await PSM.tela.podeDescartar()))) return
  const s = b.dataset
  if (s.ps) PSM_ACOES[s.ps](PSM.ficha?.pesquisa.id, PSM.ficha)
  else if (s.psCampo) PSM_CAMPO[s.psCampo](s.id)
  else if (s.psDoc) psmDoc(s.psDoc, b)
  else psmRel(s.psRel, b)
}
