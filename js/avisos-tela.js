// Avisos do departamento — aba do Painel do Gestor (tabela notificacoes; quais entram: js/avisos-deuc.js).
// Lista, filtros, detalhe e formulário dentro do detalhe são da peça comum (js/lista-detalhe.js).
// Quem pode mudar um aviso é o banco (avancar_notificacao, migration 382); aqui só o próximo passo que a tela oferece.

const AVI = { lista: [], usuarios: [], tela: null }

const AVI_TIPO = {
  alerta_ambiental: { rotulo: 'Alerta ambiental' }, ocorrencia: { rotulo: 'Ocorrência' }, car: { rotulo: 'CAR novo na UC' },
  documento_pendente: { rotulo: 'Documento pendente' }, sla_vencendo: { rotulo: 'Prazo vencendo' }, escalamento: { rotulo: 'Escalamento' }, sistema: { rotulo: 'Sistema' },
}
const AVI_STATUS = { gerada: 'Novo', enviada: 'Novo', visualizada: 'Já visto', em_analise: 'Em análise', encaminhada: 'Com outra pessoa', resolvida: 'Resolvido' }
const AVI_PASSOS = {
  vencido:   { rotulo: 'Prazo vencido',    curto: 'Vencidos',     dica: 'Resolva primeiro', urgente: true },
  decidir:   { rotulo: 'Para decidir',     curto: 'Para decidir', dica: 'Ninguém começou' },
  analise:   { rotulo: 'Em análise',       curto: 'Em análise',   dica: 'Alguém está cuidando' },
  passado:   { rotulo: 'Com outra pessoa', curto: 'Com outros' },
  resolvido: { rotulo: 'Resolvidos',       curto: 'Resolvidos' },
}
const AVI_PROJETO_TIPO = { verificacao_campo: 'Verificação de campo', sobrevoo: 'Sobrevoo', analise_imagem: 'Análise de imagem', fiscalizacao: 'Fiscalização', outro: 'Outro' }
const AVI_PROJETO_STATUS = { rascunho: 'Rascunho', em_analise: 'Em análise', concluido: 'Concluído', arquivado: 'Arquivado' }

// Prazo do aviso em palavras. Resolvido não cobra prazo.
function aviPrazo(n, agora = Date.now()) {
  if (!n.sla_prazo || n.status === 'resolvida') return null
  const h = (Date.parse(n.sla_prazo) - agora) / 36e5, a = Math.abs(h)
  const dias = Math.floor(a / 24), quanto = a < 1 ? 'menos de 1 h' : a < 24 ? `${Math.floor(a)} h` : dias === 1 ? '1 dia' : `${dias} dias`
  if (h < 0) return { texto: `Venceu há ${quanto}`, nivel: 'erro', vencido: true }
  return { texto: `Vence em ${quanto}`, nivel: h < 6 ? 'erro' : h < 24 ? 'alerta' : 'neutro', critico: h < 6 }
}
function aviPasso(n, agora) {
  if (n.status === 'resolvida') return 'resolvido'
  const p = aviPrazo(n, agora)
  if (p && p.vencido) return 'vencido'
  return { em_analise: 'analise', encaminhada: 'passado' }[n.status] || 'decidir'
}
const aviNovo = n => n.status === 'gerada' || n.status === 'enviada'
const aviQuando = iso => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

const aviDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: n => aviPasso(n), opcoes: AVI_PASSOS },
    tipo: { titulo: 'Tipo', valor: n => n.tipo, opcoes: AVI_TIPO },
    uc: { titulo: 'Unidade de conservação', valor: n => n.uc_id, nome: n => (n.uc && n.uc.nome) || 'UC', sem: 'Sem UC' },
  },
  marcas: {
    meus: { rotulo: 'Só os meus', vale: (n, f) => n.destinatario_id === f.eu || n.escalado_para === f.eu },
    hoje: { rotulo: 'Chegaram hoje', vale: n => new Date(n.criado_em).toDateString() === new Date().toDateString() },
    critico: { rotulo: 'Vencem em menos de 6 h', vale: n => !!(aviPrazo(n) || {}).critico },
  },
  texto: n => [n.titulo, n.mensagem, n.uc && n.uc.nome, n.destinatario && n.destinatario.nome_completo, n.projeto && n.projeto.titulo].join(' '),
  antiga: n => n.status === 'resolvida' && Date.now() - Date.parse(n.resolvido_em || n.atualizado_em || n.criado_em) > 30 * 864e5,
  // com prazo, o mais perto primeiro; os demais, o mais recente
  ordenar: l => [...l].sort((a, b) => {
    const p = n => (aviPrazo(n) ? n.sla_prazo : null), pa = p(a), pb = p(b)
    if (pa && pb) return Date.parse(pa) - Date.parse(pb)
    return pa || pb ? (pa ? -1 : 1) : Date.parse(b.criado_em) - Date.parse(a.criado_em)
  }),
}

// Carrega ao abrir o Painel, mesmo em outra aba: o número de pendentes fica à vista no nome da aba.
async function aviCarregar() {
  const { data, error } = await db.from('notificacoes')
    .select(`*,
      destinatario:usuarios!notificacoes_destinatario_id_fkey(id, nome_completo, perfil),
      remetente:usuarios!notificacoes_remetente_id_fkey(id, nome_completo),
      escalado_para_usr:usuarios!notificacoes_escalado_para_fkey(id, nome_completo),
      uc:unidades_conservacao(id, nome),
      projeto:projetos_analise(id, titulo, status, tipo)`)
    .or(AVISOS_DEUC)   // só os do departamento
    .order('criado_em', { ascending: false })
    .limit(200)
  AVI.erro = error ? error.message : ''
  if (!error) AVI.lista = data || []
  aviContar()
  if (!AVI.tela) return
  if (error) AVI.tela.erro(`Não foi possível carregar os avisos: ${esc(error.message)}`)
  else AVI.tela.desenhar()
}
function aviContar() {
  const n = AVI.lista.filter(x => x.status !== 'resolvida').length, el = document.getElementById('pg-n-avisos')
  if (!el) return
  el.hidden = !n; el.textContent = n; el.title = n === 1 ? '1 aviso para resolver' : `${n} avisos para resolver`
  if (el.parentElement.classList.contains('on')) el.parentElement.scrollIntoView({ block: 'nearest', inline: 'nearest' })   // o número alargou a aba
}

function aviMontar(el, acoes) {
  AVI.tela = imtCriar({
    id: 'avi', ficha: 'avi-ficha', el, acoes, chave: 'siguc_avisos_tela', eu: () => appState.usuario && appState.usuario.id, def: aviDef, lista: () => AVI.lista, vaziaInteira: true,
    agrupar: { passo: 'O que fazer', uc: 'UC', tipo: 'Tipo' },
    textos: {
      lista: 'Lista de avisos', buscar: 'Buscar aviso ou UC…', buscarRotulo: 'Buscar aviso', detalhe: 'Detalhe do aviso', todos: 'Todos',
      semFiltro: 'Nenhum aviso com esses filtros.', vazia: () => 'Nenhum aviso para o departamento.', escolha: 'Escolha um aviso na lista.', detalheVazio: '', naoAchou: 'Aviso não encontrado.',
      antigas: (n, aberto) => aberto ? 'Esconder os resolvidos antigos' : `Ver os resolvidos há mais de 30 dias (${n})`,
    },
    topoAcoes: estreita => estreita ? `<button type="button" class="imt-cab-b" data-avi="novo" aria-label="Novo aviso">${bico('plus')}</button>`
      : `<button type="button" class="btn btn-primary" data-avi="novo">${bico('plus')} Novo aviso</button>`,
    linha: n => {
      const p = aviPrazo(n)
      return { titulo: n.titulo, meta: `${esc((n.uc && n.uc.nome) || 'Sem UC')} · ${esc((AVI_TIPO[n.tipo] || {}).rotulo || n.tipo)} · ${esc(formatData(n.criado_em))}`,
        sit: p ? p.texto : AVI_STATUS[n.status] || n.status, nivel: p ? p.nivel : aviNovo(n) ? 'info' : n.status === 'resolvida' ? 'feito' : 'neutro',
        extra: [p ? esc(AVI_STATUS[n.status] || '') : '', n.escalado_para_usr && n.status === 'encaminhada' ? esc(n.escalado_para_usr.nome_completo) : '', n.projeto ? 'Com projeto no mapa' : ''].filter(Boolean).join(' · ') }
    },
    buscar: aviAbrir, msg: e => String((e && e.message) || e),
    cabeca: n => (AVI_TIPO[n.tipo] || {}).rotulo || 'Aviso', topo: aviTopoHTML, passo: aviProximo, corpo: aviCorpoHTML, acao: aviAcao,
    clique: ev => { if (ev.target.closest('[data-avi="novo"]')) aviNovoForm() },
  })
  if (AVI.erro) AVI.tela.erro(`Não foi possível carregar os avisos: ${esc(AVI.erro)}`)
  else AVI.tela.desenhar()
}

// Abrir é o que marca como visto. O que a própria tela escolheu mostrar (auto) não conta: ninguém clicou.
async function aviAbrir(id, { auto }) {
  const n = AVI.lista.find(x => x.id === id)
  if (!n) return { data: null }
  if (!auto && aviNovo(n)) {
    const { error } = await db.rpc('avancar_notificacao', { p_notificacao_id: id, p_novo_status: 'visualizada', p_observacao: null })
    if (!error) { n.status = 'visualizada'; AVI.tela.pintar() }
  }
  const { data } = await db.from('notificacoes_historico').select('*, usuario:usuarios(nome_completo)').eq('notificacao_id', id).order('criado_em', { ascending: false })
  return { data: { ...n, historico: data || [] } }
}

function aviTopoHTML(n) {
  const p = aviPrazo(n)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(n.titulo)}</h4>
      <p class="imt-meta">${esc((n.uc && n.uc.nome) || 'Sem UC')} · chegou em ${esc(aviQuando(n.criado_em))}</p>
      <p class="imt-det-sit imt-${p ? p.nivel : n.status === 'resolvida' ? 'feito' : 'neutro'}">${esc(n.status === 'resolvida' ? `Resolvido em ${aviQuando(n.resolvido_em)}` : [AVI_STATUS[n.status], p && p.texto].filter(Boolean).join(' · '))}</p>
      ${n.mensagem ? `<p class="imt-desc">${esc(n.mensagem)}</p>` : ''}</header>`
}

function aviProximo(n) {
  if (n.status === 'resolvida') return null
  if (n.status === 'em_analise') return { texto: 'Terminou? Resolva o aviso. Ele sai da lista e fica no histórico.', acao: 'resolver', rotulo: 'Resolver' }
  if (n.status === 'encaminhada') return { texto: `Está com ${n.escalado_para_usr ? n.escalado_para_usr.nome_completo : 'outra pessoa'}. Resolva quando o assunto terminar.`, acao: 'resolver', rotulo: 'Resolver' }
  return { texto: 'Comece a análise para a equipe saber que alguém está cuidando.', acao: 'analisar', rotulo: 'Começar a análise' }
}

function aviCorpoHTML(n) {
  const nome = x => (x ? esc(x.nome_completo) : ''), aberto = n.status !== 'resolvida'
  const bt = (a, r) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}">${r}</button>`
  const outras = aberto ? [n.status !== 'encaminhada' ? bt('passar', 'Passar para outra pessoa') : '', !n.projeto ? bt('projeto', 'Criar projeto no mapa') : '', !['em_analise', 'encaminhada'].includes(n.status) ? bt('resolver', 'Resolver') : ''].join('') : ''
  return (n.tipo === 'car' ? aviCarsHTML(n) : '')
    + (n.projeto ? imtSec('Projeto no mapa', `${imtDl([['Título', esc(n.projeto.titulo)], ['Tipo', esc(AVI_PROJETO_TIPO[n.projeto.tipo] || n.projeto.tipo)], ['Situação', esc(AVI_PROJETO_STATUS[n.projeto.status] || n.projeto.status)]])}
        <p class="imt-nota">Concluir ou arquivar o projeto resolve este aviso.</p><div class="imt-docs"><a class="btn btn-sm btn-secondary" href="mapa.html?projeto=${encodeURIComponent(n.projeto.id)}">${bico('map')} Abrir no mapa</a></div>`) : '')
    + imtSec('Dados', imtDl([['Para', nome(n.destinatario)], ['Enviado por', nome(n.remetente) || 'Sistema'], ['Passado para', nome(n.escalado_para_usr)], ['Prazo', n.sla_prazo ? `${esc(aviQuando(n.sla_prazo))}${n.sla_horas ? ` (${n.sla_horas} h)` : ''}` : '']]))
    + imtSec('Outras ações', outras ? `<div class="imd-outras">${outras}</div>` : '')
    + imtSec('Linha do tempo', n.historico.length ? `<ol class="imt-evs">${n.historico.map(h => `<li class="imt-ev"><div class="imt-ev-quando">${esc(aviQuando(h.criado_em))} · ${nome(h.usuario) || 'Sistema'}</div>
        <div class="imt-ev-txt">${esc(AVI_STATUS[h.status_novo] || h.status_novo)}${h.observacao ? `: ${esc(h.observacao)}` : ''}</div></li>`).join('')}</ol>` : '<p class="imt-nota">Ninguém mexeu neste aviso ainda.</p>')
}

// Aviso diário de CAR novo (migration 379). A análise (desenho × CARs anteriores, chance de redeclaração) vem pronta do
// banco em meta.cars; aqui só desenha. Sem nome nem CPF.
const AVI_CAR_CLASSE = { alta: 'Chance alta', media: 'Chance média', baixa: 'Chance baixa' }
const AVI_CAR_RELACAO = { mesmo_desenho: 'Mesmo desenho de outro CAR', desenho_retificado: 'Desenho de outro CAR, com ajustes', parte_de_outro: 'Parte de outro CAR', sobreposicao: 'Sobrepõe outro CAR', sem_relacao: 'Desenho novo' }
function aviCarsHTML(n) {
  const m = n.meta || {}, cars = Array.isArray(m.cars) ? m.cars : [], canc = Array.isArray(m.cancelados) ? m.cancelados : []
  const link = n.uc_id ? `relatorios.html?uc=${encodeURIComponent(n.uc_id)}&novos=1#car` : 'relatorios.html#car'
  return imtSec('CARs novos nesta foto do SICAR', `<p class="imt-nota avi-nota">Chance de ser <strong>redeclaração de CAR cancelado</strong>, pelo desenho, pelo tipo, pelo município e pela data. É sinal a conferir, não conclusão.</p>
    ${cars.length ? `<ul class="avi-cars">${cars.map(c => `<li><span class="imt-cod">${esc(c.cod)}</span>
      <span class="imt-meta">${esc(c.municipio || '—')} · ${esc(c.tipo || '—')}${c.area_na_uc_ha != null ? ` · ${formatNum(c.area_na_uc_ha, 2)} ha na UC` : ''}${c.pct_imovel_na_uc != null ? ` (${formatNum(c.pct_imovel_na_uc, 0)}% do imóvel)` : ''}</span>
      <span><strong class="avi-classe ${esc(c.classe)}">${esc(AVI_CAR_CLASSE[c.classe] || c.classe)}</strong>${AVI_CAR_RELACAO[c.relacao] ? ` · ${esc(AVI_CAR_RELACAO[c.relacao])}` : ''}</span>
      ${c.motivo ? `<span class="imt-meta">${esc(c.motivo)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="imt-nota">Nenhum CAR na lista.</p>'}
    ${canc.length ? `<p class="imt-nota">${canc.length === 1 ? '1 CAR desta UC foi cancelado' : `${canc.length} CARs desta UC foram cancelados`} no mesmo período: ${canc.slice(0, 8).map(c => esc(c.cod)).join(', ')}${canc.length > 8 ? '…' : ''}</p>` : ''}
    <div class="imt-docs"><a class="btn btn-sm btn-secondary" href="${link}">${bico('file-text')} Abrir no relatório CAR na UC</a></div>`)
}

// ── Ações ───────────────────────────────────────────────────────────
const aviRot = (id, r, opc) => `<label class="imt-rot" for="${id}">${r}${opc ? ' <span class="imt-opc">(opcional)</span>' : ''}</label>`
const aviOps = o => Object.entries(o).map(([v, x]) => `<option value="${v}">${esc(x.rotulo || x)}</option>`).join('')
const aviPessoas = l => l.map(u => `<option value="${esc(u.id)}">${esc(u.nome_completo)}</option>`).join('')

// Chama o banco, avisa e relê a lista e o detalhe. Erro não fecha o formulário.
async function aviGravar(n, botao, fn, args, certo, fechar) {
  const volta = btnEspera(botao)
  const { error } = await db.rpc(fn, args)
  volta()
  if (error) { toast('Não foi salvo: ' + String(error.message || error).replace(/^projeto:\s*/, ''), 'error'); return }
  if (fechar) fechar()
  toast(certo, 'success')
  await aviCarregar()
  await AVI.tela.abrir(n.id, { manter: true })
}
const aviStatus = (n, botao, novo, obs, certo, fechar) => aviGravar(n, botao, 'avancar_notificacao', { p_notificacao_id: n.id, p_novo_status: novo, p_observacao: obs || null }, certo, fechar)

async function aviAcao(acao, n, botao) {
  if (acao === 'analisar') { aviStatus(n, botao, 'em_analise', null, 'Análise começada.'); return }
  const T = AVI.tela
  if (acao === 'resolver') {
    const j = T.formulario('Resolver o aviso', aviRot('avi-obs', 'O que foi feito', true) + '<textarea class="form-control" id="avi-obs" rows="3"></textarea>', 'Resolver')
    j.ok.addEventListener('click', () => aviStatus(n, j.ok, 'resolvida', j.el.querySelector('#avi-obs').value.trim(), 'Aviso resolvido.', j.fechar))
  } else if (acao === 'passar') {
    const j = T.formulario('Passar para outra pessoa', `${aviRot('avi-quem', 'Quem vai cuidar')}<select class="form-control" id="avi-quem"><option value="">Escolha…</option>${aviPessoas(AVI.usuarios.filter(u => u.id !== (appState.usuario || {}).id))}</select>
      ${aviRot('avi-obs', 'Recado', true)}<textarea class="form-control" id="avi-obs" rows="3"></textarea>`, 'Passar')
    j.ok.addEventListener('click', () => {
      const quem = j.el.querySelector('#avi-quem')
      if (!quem.value) { toast('Escolha quem vai cuidar.', 'warning'); quem.focus(); return }
      aviGravar(n, j.ok, 'escalar_notificacao', { p_notificacao_id: n.id, p_usuario_destino: quem.value, p_observacao: j.el.querySelector('#avi-obs').value.trim() || null }, 'Aviso passado adiante.', j.fechar)
    })
  } else if (acao === 'projeto') {
    const j = T.formulario('Criar projeto no mapa', `<p class="imt-nota">O projeto fica ligado a este aviso, que passa para Em análise.</p>
      ${aviRot('avi-ptit', 'Título')}<input class="form-control" id="avi-ptit" maxlength="200" value="${esc('Verificação: ' + n.titulo)}">
      ${aviRot('avi-ptipo', 'Tipo')}<select class="form-control" id="avi-ptipo">${aviOps(AVI_PROJETO_TIPO)}</select>
      ${aviRot('avi-obs', 'Observações', true)}<textarea class="form-control" id="avi-obs" rows="3"></textarea>`, 'Criar projeto')
    j.ok.addEventListener('click', () => {
      const tit = j.el.querySelector('#avi-ptit')
      if (!tit.value.trim()) { toast('Escreva o título do projeto.', 'warning'); tit.focus(); return }
      aviGravar(n, j.ok, 'criar_projeto_de_notificacao', { p_notificacao_id: n.id, p_titulo: tit.value.trim(), p_tipo: j.el.querySelector('#avi-ptipo').value, p_observacoes: j.el.querySelector('#avi-obs').value.trim() || null }, 'Projeto criado. Abra no mapa para desenhar e acompanhar.', j.fechar)
    })
  }
}

async function aviNovoForm() {
  const { data: ucs } = await db.from('unidades_conservacao').select('id,nome').order('nome')
  const j = imtJanela('Novo aviso', `${aviRot('avi-n-tit', 'Título')}<input class="form-control" id="avi-n-tit" maxlength="200">
    ${aviRot('avi-n-msg', 'Mensagem')}<textarea class="form-control" id="avi-n-msg" rows="3"></textarea>
    <div class="imt-2col"><div>${aviRot('avi-n-tipo', 'Tipo')}<select class="form-control" id="avi-n-tipo"><option value="">Escolha…</option>${aviOps(AVI_TIPO)}</select></div>
      <div>${aviRot('avi-n-dest', 'Para quem', true)}<select class="form-control" id="avi-n-dest"><option value="">Ninguém em especial</option>${aviPessoas(AVI.usuarios)}</select></div>
      <div>${aviRot('avi-n-uc', 'UC', true)}<select class="form-control" id="avi-n-uc"><option value="">Nenhuma</option>${(ucs || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')}</select></div>
      <div>${aviRot('avi-n-prazo', 'Prazo para resolver (horas)')}<input class="form-control" id="avi-n-prazo" type="number" min="1" value="48"></div></div>`, 'Enviar aviso')
  j.ok.addEventListener('click', async () => {
    const v = s => j.el.querySelector('#avi-n-' + s).value.trim()
    const falta = [['tit', 'o título'], ['msg', 'a mensagem'], ['tipo', 'o tipo']].find(([k]) => !v(k))
    if (falta) { toast(`Preencha ${falta[1]}.`, 'warning'); j.el.querySelector('#avi-n-' + falta[0]).focus(); return }
    const horas = parseInt(v('prazo'), 10) || 48, volta = btnEspera(j.ok)
    const { error } = await db.from('notificacoes').insert({ titulo: v('tit'), tipo: v('tipo'), mensagem: v('msg'), destinatario_id: v('dest') || null, remetente_id: appState.usuario && appState.usuario.id,
      uc_id: v('uc') || null, sla_horas: horas, sla_prazo: new Date(Date.now() + horas * 36e5).toISOString(), status: 'enviada' })
    volta()
    if (error) { toast('O aviso não foi enviado: ' + error.message, 'error'); return }
    j.fechar()
    toast('Aviso enviado.', 'success')
    aviCarregar()
  })
}

if (typeof module !== 'undefined') module.exports = { aviPrazo, aviPasso, aviDef }
