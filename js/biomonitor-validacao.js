// Biomonitor — Validação de Ninhos em colunas (js/lista-detalhe.js): lista pelo que fazer e a ficha do ninho ao lado. Prefixo bnv.
// O que aconteceu com o ninho vem de js/biomonitor-timeline.js (o mesmo do app de campo) e só é buscado quando a ficha abre.

const BNV = { ninhos: [], alertas: new Map(), contas: new Map(), praias: null, tela: null, chefia: false, edita: false }   // chefia: só ela reaplica a marca d'água; edita: corrige o nascimento (o banco confere de novo)

const BNV_PASSOS = {
  pendente:    { rotulo: 'Para validar',  curto: 'Para validar', dica: 'Confira e decida', urgente: true },
  em_correcao: { rotulo: 'Com o monitor', curto: 'Em correção',  dica: 'Correção pedida' },
  rejeitado:   { rotulo: 'Rejeitados',    curto: 'Rejeitados' },
  validado:    { rotulo: 'Validados',     curto: 'Validados' },
}
const BNV_SIT = { pendente: ['Para validar', 'alerta'], em_correcao: ['Em correção', 'info'], rejeitado: ['Rejeitado', 'erro'], validado: ['Validado', 'feito'] }
const BNV_NINHO = {
  encontrado: { rotulo: 'Encontrado' }, transferido: { rotulo: 'Transferido' }, eclodido: { rotulo: 'Eclodido' }, em_bercario: { rotulo: 'Em berçário' },
  soltado: { rotulo: 'Soltado' }, perdido: { rotulo: 'Perdido' }, encerrado: { rotulo: 'Encerrado sem registro' },
}
const BNV_HIST = { validado: 'Validou', rejeitado: 'Rejeitou', em_correcao: 'Pediu correção', pendente: 'Reenviou para validação' }
const BNV_FOTO = { localizacao: 'Encontro', transf: 'Transferência', visita: 'Visita', eclosao: 'Nascimento', bercario: 'Berçário', soltura: 'Soltura' }
// Cores do desfecho dos ovos: as mesmas dos gráficos de Relatórios do Biomonitor
const BNV_OVOS = [['vivos', 'Nasceram vivos', '#2A9D6F'], ['mortos', 'Mortos ou não nascidos', '#9CA3AF'], ['predados', 'Predados', '#ef4444'], ['natural', 'Perda natural', '#1A6B8C'], ['humana', 'Perda humana', '#7B57B0'], ['viaveis', 'Viáveis, incubando', '#C9A84C']]

// ── Regras (puras) ──────────────────────────────────────────────────
function bnvOvos(n) {
  const nasceu = !!n.data_nascimento
  const q = { vivos: nasceu ? n.filhotes_vivos : 0, mortos: nasceu ? (n.filhotes_mortos || 0) + (n.ovos_nao_nascidos || 0) : 0, predados: n.descartados_predacao, natural: n.descartados_natural, humana: n.descartados_humana, viaveis: nasceu ? 0 : n.ovos_viaveis }
  return n.qtd_ovos == null ? [] : BNV_OVOS.map(([k, rotulo, cor]) => ({ rotulo, cor, n: q[k] || 0 })).filter(x => x.n > 0)
}
const _bnvMeses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const bnvEspecie = n => bioEspecieNome(n.especie) || n.especie || 'Sem espécie'
const bnvMudou = n => !!n.praia_atual_nome && n.praia_atual_nome !== n.praia_nome
const bnvAlertas = n => BNV.alertas.get(n.id) || []
// Ovos da postura sem destino anotado (> 0) ou contados a mais na abertura (< 0). A conta é do banco (vw_ninho_eclosao).
const bnvSemDestino = n => (BNV.contas.get(n.id) || {}).dif || 0
const bnvAConferir = n => !!(BNV.contas.get(n.id) || {}).conferir   // não fecha e ninguém conferiu ainda
const bnvContaTexto = n => { const d = bnvSemDestino(n); return !d ? '' : d > 0 ? `${imtQtd(d, 'ovo', 'ovos')} da postura sem destino anotado` : `${imtQtd(-d, 'ovo contado', 'ovos contados')} a mais que a postura` }

const bnvDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: n => n.status_validacao, opcoes: BNV_PASSOS },
    ninho: { titulo: 'O ninho', valor: n => n.status, opcoes: BNV_NINHO },
    // a praia onde foi encontrado OU a de hoje: o ninho levado para o berçário responde pelas duas
    praia: { titulo: 'Praia', valor: n => [...new Set([n.praia_nome, n.praia_atual_nome].filter(Boolean))], nome: (n, v) => v, todos: 'Todas' },
    especie: { titulo: 'Espécie', valor: n => n.especie, nome: bnvEspecie, todos: 'Todas' },
    mes: { titulo: 'Encontro', valor: n => (n.data_encontro || '').slice(0, 7), nome: n => `${_bnvMeses[+n.data_encontro.slice(5, 7) - 1]} de ${n.data_encontro.slice(0, 4)}`, ordem: (a, b) => a < b ? 1 : -1, todos: 'Todos os meses' },
    monitor: { titulo: 'Monitor', valor: n => n.monitor_id, nome: n => n.monitor_nome || 'Sem nome', sem: 'Sem monitor', todos: 'Todos' },
    grupo: { titulo: 'Grupo', valor: n => n.grupo_id, nome: n => n.grupo_nome || 'Sem nome', todos: 'Todos' },
    temporada: { titulo: 'Temporada', valor: n => n.temporada_id, nome: n => n.temporada_nome || `Temporada ${n.temporada_ano}`, todos: 'Todas' },
    onde: { titulo: 'Praia do encontro', soAgrupar: true, valor: n => n.praia_nome, nome: n => n.praia_nome, sem: 'Sem praia' },
  },
  marcas: {
    alerta: { rotulo: 'Com alerta aberto', vale: n => bnvAlertas(n).length > 0 },
    conta: { rotulo: 'Contagem não fecha', vale: bnvAConferir },
    semlugar: { rotulo: 'Sem posição no mapa', vale: n => n.lat == null },
  },
  texto: n => [n.numero_ninho, n.numero_atual, n.monitor_nome, n.praia_nome, n.praia_atual_nome, bnvEspecie(n)].join(' '),
  antiga: n => n.status_validacao === 'validado' && n.temporada_atual === false,
  // o que espera decisão: o mais antigo primeiro; o que já foi decidido: pelo número
  ordenar: l => [...l].sort((a, b) => a.status_validacao === 'validado' && b.status_validacao === 'validado' ? String(a.numero_ninho).localeCompare(b.numero_ninho, 'pt-BR', { numeric: true }) : Date.parse(a.criado_em) - Date.parse(b.criado_em)),
}

// ── Carga ───────────────────────────────────────────────────────────
async function bnvIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  if (!['super_admin', 'gestor', 'tecnico'].includes(usuario.perfil)) { location.href = '../pages/dashboard.html'; return }
  await bioEspCarregar(db)   // nomes do catálogo (Administrar › Espécies) antes de desenhar
  BNV.chefia = ['super_admin', 'gestor'].includes(usuario.perfil)
  BNV.edita = !['sem_acesso', 'visualizar'].includes((appState.permissoes || {}).biomonitor)
  document.getElementById('app').innerHTML = `${gerarLayout('Validação de Ninhos', 'biomonitor-validacao')}<div class="fade-in"><div class="imt-alto"><p class="imt-sub" id="bnv-frase"></p></div><div id="bnv-lista"></div></div></div></div></div>`
  carregarLogosSidebar()
  BNV.tela = imtCriar({
    id: 'bnv', ficha: 'bnv-ficha', el: document.getElementById('bnv-lista'), chave: 'siguc_bio_validacao_tela', eu: () => usuario.id,
    def: bnvDef, lista: () => BNV.ninhos, fichaLarga: true, vaziaInteira: true, agrupar: { passo: 'O que fazer', onde: 'Praia', monitor: 'Monitor' },
    textos: {
      lista: 'Lista de ninhos', buscar: 'Número, praia ou monitor…', buscarRotulo: 'Buscar ninho', detalhe: 'Ficha do ninho', todos: 'Todos',
      semFiltro: 'Nenhum ninho com esses filtros.', escolha: 'Escolha um ninho na lista.', detalheVazio: '', naoAchou: 'Ninho não encontrado.',
      vazia: () => 'Nenhum ninho registrado. Eles chegam pelo app dos monitores.',
      antigas: (n, aberto) => aberto ? 'Esconder as outras temporadas' : `Ver os validados de outras temporadas (${n})`,
    },
    linha: bnvLinha, buscar: bnvBuscar, cabeca: n => `Ninho ${n.numero_ninho}`, topo: bnvTopo, passo: bnvProximo, corpo: bnvCorpo, acao: bnvAcao, aoDesenhar: imtAssinar,
    aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
  const end = imtLerEndereco()
  await bnvCarregar(end.item)
  if (end.marca === 'conta') BNV.tela.filtrar({ conta: true })   // link do relatório: "Ver os ninhos a conferir"
}

async function bnvCarregar(item) {
  const [ni, al, ct] = await Promise.all([
    imtTudo(() => db.from('vw_ninhos_validacao').select('*').order('criado_em', { ascending: false }).order('id')),
    imtTudo(() => db.from('vw_alertas_quelonios').select('id,ninho_id,parametro,faixa,severidade,titulo,providencia,status').in('status', ['aberto', 'ciente']).not('ninho_id', 'is', null).order('id')),
    imtTudo(() => db.from('vw_ninho_eclosao').select('ninho_id,sem_destino,a_conferir').neq('sem_destino', 0).order('ninho_id')),
  ])
  if (ni.error) { BNV.tela.erro(`Os ninhos não carregaram: ${esc(ni.error.message)}`); return }
  BNV.ninhos = ni.data
  BNV.contas = new Map((ct.data || []).map(c => [c.ninho_id, { dif: Number(c.sem_destino), conferir: c.a_conferir }]))
  BNV.alertas = new Map()
  for (const a of al.data || []) BNV.alertas.set(a.ninho_id, [...(BNV.alertas.get(a.ninho_id) || []), a])
  const n = s => BNV.ninhos.filter(x => x.status_validacao === s).length, comAlerta = BNV.ninhos.filter(x => bnvAlertas(x).length).length
  document.getElementById('bnv-frase').textContent = [imtQtd(n('pendente'), 'ninho para validar', 'ninhos para validar'), `${n('em_correcao')} em correção`, imtQtd(n('validado'), 'validado', 'validados'),
    al.error ? 'os alertas não carregaram' : comAlerta ? `${imtQtd(comAlerta, 'ninho', 'ninhos')} com alerta aberto` : ''].filter(Boolean).join(' · ')
  BNV.tela.desenhar(item)
}

// ── Lista ───────────────────────────────────────────────────────────
function bnvLinha(n) {
  const al = bnvAlertas(n).length
  return { titulo: n.numero_ninho, meta: esc([bnvEspecie(n), n.praia_nome || 'Sem praia'].join(' · ') + (bnvMudou(n) ? ` → ${n.praia_atual_nome}` : '')), sit: (BNV_NINHO[n.status] || {}).rotulo || n.status || '', nivel: 'neutro',
    extra: al ? `<span class="imt-alerta">${imtQtd(al, 'alerta aberto', 'alertas abertos')}</span>` : bnvAConferir(n) ? '<span class="imt-alerta">Contagem não fecha</span>' : esc(formatData(n.data_encontro)) }
}

// ── Ficha ───────────────────────────────────────────────────────────
async function bnvBuscar(id) {
  const n = BNV.ninhos.find(x => x.id === id)
  if (!n) return { data: null }
  const [mapa, h] = await Promise.all([
    bioBuscarEventosServidor(db, [n]),
    db.from('ninhos_validacao_historico').select('status_de,status_para,motivo,numero_de,numero_para,usuario_nome,perfil,em,mudancas').eq('ninho_id', id).order('em', { ascending: true }),
  ])
  const evs = bioMontarHistoricoNinho(n, mapa[n.uuid_cliente])
  return { data: { ...n, evs, incompleto: !!mapa._falhou, hist: h.error ? null : h.data || [] } }
}

function bnvTopo(n) {
  const [sit, nivel] = BNV_SIT[n.status_validacao] || [n.status_validacao, 'neutro']
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(bnvEspecie(n))} · ${esc(n.praia_nome || 'Sem praia')}</h4>
    <p class="imt-meta">Encontrado em ${esc(formatData(n.data_encontro))} por ${esc(n.monitor_nome || 'monitor não informado')}${n.numero_atual && n.numero_atual !== n.numero_ninho ? ` · hoje é o nº ${esc(n.numero_atual)}` : ''}</p>
    <p class="imt-det-sit imt-${nivel}">${esc(sit)}</p></header>`
}
function bnvProximo(n) {
  if (n.status_validacao === 'pendente') return { texto: 'Confira os ovos, a praia e o que aconteceu. Se estiver certo, valide.', acao: 'validar', rotulo: 'Validar' }
  if (n.status_validacao === 'em_correcao') return { texto: `Esperando o monitor corrigir no app. O que foi pedido: ${n.motivo_rejeicao || 'sem motivo escrito'}` }
  if (n.status_validacao === 'rejeitado') return { texto: `Motivo da rejeição: ${n.motivo_rejeicao || 'sem motivo escrito'}` }
  if (bnvAConferir(n)) return { texto: `A contagem do nascimento não fecha: ${bnvContaTexto(n)}. Confira na ficha de campo.`, ...(BNV.edita ? { acao: 'nascimento', rotulo: 'Corrigir nascimento' } : {}) }
  return null
}

const bnvBtn = (a, r) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}">${r}</button>`
function bnvCorpo(n) {
  const s = n.status_validacao, ovos = bnvOvos(n), total = ovos.reduce((t, o) => t + o.n, 0), al = bnvAlertas(n)
  const naPostura = n.qtd_ovos == null ? '' : `${n.qtd_ovos}${n.contagem_ovos_metodo === 'estimado' ? ' <span class="imt-alerta">estimados, falta confirmar</span>' : n.contagem_ovos_metodo === 'confirmado_eclosao' ? ` (estimados ${n.qtd_ovos_estimado_original ?? '—'}, confirmados na eclosão)` : ''}`
  const lugar = n.lat == null ? '<span class="imt-alerta">Sem posição: não aparece no mapa</span>'
    : `<a class="imt-link" href="https://www.google.com/maps?q=${Number(n.lat)},${Number(n.lng)}" target="_blank" rel="noopener">${Number(n.lat).toFixed(5)}, ${Number(n.lng).toFixed(5)}</a>${n.localizacao_estimada ? ' <span class="imt-alerta">estimada, dentro da praia</span>' : n.precisao_gps_m ? ` (±${esc(String(n.precisao_gps_m))} m)` : ''}`
  const campo = n.alerta_campo && (n.alerta_campo.faixas || []).map(f => f.f).filter(Boolean).join(', ')
  const fotos = n.evs.flatMap(ev => (ev.fotos || []).map(u => [`${BNV_FOTO[ev.tipo] || 'Foto'}, ${formatData(ev.data)}`, u]))
  const botoesFoto = bnvBtn('fotos', (n.foto_urls || []).length ? 'Mudar as fotos do encontro' : 'Pôr fotos do encontro') + (BNV.chefia && (n.foto_urls || []).length ? bnvBtn('marca', 'Reaplicar marca d’água') : '')
  return `<div class="imt-lado">
      ${imtSec('Fotos', (imtFotos(fotos) || '<p class="imt-nota imt-nota-1">Nenhuma foto neste ninho.</p>') + `<div class="imt-docs">${botoesFoto}</div>`)}
      ${imtSec('O que aconteceu', (n.incompleto ? '<p class="imt-erro imt-nota-1">Parte do histórico não carregou. Atualize a página antes de decidir.</p>' : '') + bnvEventosHTML(n.evs))}
    </div>
    <div class="imt-resto">
      ${al.length ? imtSec('Alertas abertos', `<ul class="bnv-alertas">${al.map(a => `<li><b class="imt-${a.severidade === 'critica' ? 'erro' : 'alerta'}">${esc(a.titulo)}</b>${a.providencia ? `<span>${esc(a.providencia)}</span>` : ''}</li>`).join('')}</ul>`) : ''}
      ${imtSec('Ovos', (total ? `<div class="bnv-barra" role="img" aria-label="${esc(ovos.map(o => `${o.rotulo}: ${o.n}`).join(', '))}">${ovos.map(o => `<i style="flex:${o.n};background:${o.cor}"></i>`).join('')}</div><ul class="bnv-legenda">${ovos.map(o => `<li><i style="background:${o.cor}"></i>${esc(o.rotulo)} <b>${o.n}</b></li>`).join('')}</ul>` : '')
        + imtDl([['Na postura', naPostura], ['Íntegros', n.ovos_integros != null ? String(n.ovos_integros) : ''], ['Descartados', n.ovos_descartados != null ? `${n.ovos_descartados} ao registrar` : ''], ['Perdas depois', n.ovos_perdidos_total > 0 ? String(n.ovos_perdidos_total) : ''], ['Viáveis', n.ovos_viaveis != null && n.ovos_perdidos_total > 0 ? String(n.ovos_viaveis) : '']]))}
      ${n.data_nascimento ? imtSec('Nascimento', imtDl([['Data', esc(formatData(n.data_nascimento))], ['Vivos', String(n.filhotes_vivos ?? 0)], ['Mortos', String(n.filhotes_mortos ?? 0)], ['Não nasceram', String(n.ovos_nao_nascidos ?? 0)], ['Predação', n.predacao && n.predacao !== 'nenhuma' ? esc(n.predacao) : ''],
        [bnvAConferir(n) ? 'Conferir' : 'Já conferido', bnvSemDestino(n) ? (bnvAConferir(n) ? `<span class="imt-alerta">${bnvContaTexto(n)}</span>` : bnvContaTexto(n)) : '']])
        + (BNV.edita && (bnvProximo(n) || {}).acao !== 'nascimento' ? `<div class="imt-docs">${bnvBtn('nascimento', 'Corrigir nascimento')}</div>` : '')) : ''}
      ${imtSec('O ninho', imtDl([['Situação', esc((BNV_NINHO[n.status] || {}).rotulo || n.status || '')], ['Praia', esc(n.praia_nome || '')], ['Hoje está em', bnvMudou(n) ? esc(n.praia_atual_nome) : ''], ['Posição', lugar], ['Até o rio', n.dist_rio_m != null ? `${esc(String(n.dist_rio_m))} m (${n.dist_rio_metodo === 'tracker' ? 'medida com GPS' : 'estimada'})` : ''],
        ['Grupo', esc(n.grupo_nome || '')], ['UC', esc(n.uc_nome || '')], ['Temporada', esc(n.temporada_nome || '')], ['Areia', [n.temperatura_c != null ? `${n.temperatura_c} °C` : '', n.umidade_pct != null ? `${n.umidade_pct}% de umidade` : '', n.profundidade_cm != null ? `${n.profundidade_cm} cm de fundo` : ''].filter(Boolean).join(' · ')], ['No app', campo ? `O monitor confirmou o aviso: ${esc(campo)}` : '']])
        + (n.observacoes ? `<p class="imt-desc">${esc(n.observacoes)}</p>` : ''))}
      ${imtSec('Outras ações', `<div class="imt-docs">${(s === 'em_correcao' || s === 'rejeitado' ? bnvBtn('validar', 'Validar') : '') + (s !== 'em_correcao' ? bnvBtn('em_correcao', 'Pedir correção') : '') + (s !== 'rejeitado' ? bnvBtn('rejeitado', 'Rejeitar') : '') + bnvBtn('local', n.lat == null ? 'Informar a posição' : 'Corrigir praia ou posição') + bnvBtn('pdf', bico('download') + ' Ficha em PDF')}</div>`)}
      ${imtSec('Histórico da validação', bnvHistHTML(n.hist))}
    </div>`
}
function bnvEventosHTML(evs) {
  if (!evs.length) return '<p class="imt-nota imt-nota-1">Nada registrado além do encontro.</p>'
  return `<ol class="imt-evs">${evs.map(ev => `<li class="imt-ev"><div class="imt-ev-quando">${esc(formatData(ev.data))}${ev.hora ? ` às ${esc(String(ev.hora).slice(0, 5))}` : ''}</div>
    <div class="imt-ev-txt">${esc(ev.txt)}${ev.delta > 0 ? ` <span class="imt-erro">−${ev.delta} ${ev.delta === 1 ? 'ovo' : 'ovos'}</span>` : ''}${ev.saldo != null ? ` <span class="imt-meta">(${ev.saldo} viáveis)</span>` : ''}</div>${ev.detalhe ? bnvVisitaHTML(ev.detalhe) : ''}</li>`).join('')}</ol>`
}
function bnvVisitaHTML(r) {
  const perda = (rot, v) => v > 0 ? [rot, `${v} ${v === 1 ? 'ovo' : 'ovos'}`] : null
  const dl = imtDl([['Areia', r.temperatura_substrato_c != null ? `${r.temperatura_substrato_c} °C` : ''], ['Ar', r.temperatura_ar_c != null ? `${r.temperatura_ar_c} °C` : ''], ['Umidade', r.umidade ? esc(String(r.umidade)) : ''],
    r.status_ninho === 'destruido' ? ['Destruído por', esc(BIO_VISITA_CAUSA_LBL[r.causa_destruicao] || r.causa_destruicao || 'causa não informada')] : null,
    perda(`Predação${r.predacao_incubacao ? ` ${BIO_VISITA_PREDACAO_LBL[r.predacao_incubacao] || ''}` : ''}`, r.ovos_predados_n), perda('Alagamento', r.ovos_perdidos_alagamento), perda('Erosão ou podres', r.ovos_perdidos_erosao), perda('Dano humano', r.ovos_perdidos_humana),
    ['Alagamento', r.sinal_alagamento ? 'Havia sinal' : ''], ['O que fez', esc(r.intervencao || '')]]) + (r.observacoes ? `<p class="imt-desc">${esc(r.observacoes)}</p>` : '')
  return dl ? `<details class="bnv-visita"><summary>Ver a visita</summary>${dl}</details>` : ''
}
const BNV_MUDA = { postura: 'Postura', vivos: 'Vivos', mortos: 'Mortos', nao_nascidos: 'Não nasceram', data: 'Data', bercario: 'Entraram no berçário', soltos: 'Soltos' }
function bnvHistHTML(h) {
  if (!h) return '<p class="imt-erro imt-nota-1">O histórico não carregou.</p>'
  if (!h.length) return '<p class="imt-nota imt-nota-1">Nenhuma mudança registrada. O registro automático começou em 02/10/2026.</p>'
  return `<ol class="imt-evs">${h.map(x => {
    const muda = x.mudancas && Object.entries(BNV_MUDA).filter(([k]) => x.mudancas[k]).map(([k, r]) => `${r}: ${x.mudancas[k].map(v => k === 'data' ? formatData(v) : v ?? '—').join(' → ')}`)
    const acao = muda ? (muda.length ? 'Corrigiu o nascimento' : 'Conferiu o nascimento e manteve a contagem') : x.status_de == null ? `Situação mais antiga conhecida: ${(BNV_SIT[x.status_para] || [x.status_para])[0]}` : x.status_de !== x.status_para ? BNV_HIST[x.status_para] || `Mudou para ${x.status_para}` : 'Mudou o número'
    return `<li class="imt-ev"><div class="imt-ev-quando">${esc(imtDataHora(x.em))} · ${esc(x.usuario_nome || 'Sem identificação')}</div><div class="imt-ev-txt"><b>${esc(acao)}</b>${x.numero_de || x.numero_para ? `<br>Número: ${esc(x.numero_de || '—')} → ${esc(x.numero_para || '—')}` : ''}${muda && muda.length ? `<br>${esc(muda.join(' · '))}` : ''}${x.motivo ? `<br>${esc(x.motivo)}` : ''}</div></li>`
  }).join('')}</ol>`
}

// ── Ações ───────────────────────────────────────────────────────────
const bnvDecidir = (n, status, motivo) => imtMudar('ninhos_quelonios', n.id, { status_validacao: status, motivo_rejeicao: motivo, validado_por: appState.usuario.id, validado_em: new Date().toISOString() })

async function bnvAcao(acao, n, botao) {
  const T = BNV.tela
  if (acao === 'pdf') { bioAbrirRelatorioNinho(db, n.id); return }
  if (acao === 'local') { bnvLocal(n); return }
  if (acao === 'nascimento') { bnvNascimento(n); return }
  if (acao === 'fotos') { bnvFotos(n); return }
  if (acao === 'marca') {
    const q = n.foto_urls.length
    if (!await sigucConfirmar({ titulo: 'Reaplicar a marca d’água?', texto: `${imtQtd(q, 'foto será gravada', 'fotos serão gravadas')} por cima da original. Não dá para desfazer.`, ok: 'Reaplicar', perigo: true })) return
    const volta = btnEspera(botao)
    try {
      const { ok, falhas, urls } = await bnvReaplicarMarca(n), { error } = ok ? await imtMudar('ninhos_quelonios', n.id, { foto_urls: urls }) : {}
      if (error) toast('Não foi salvo: ' + error.message, 'error')
      else toast(falhas ? `${imtQtd(ok, 'foto pronta', 'fotos prontas')}, ${falhas} com falha.` : 'Marca d’água reaplicada.', falhas ? 'warning' : 'success')
    } finally { volta() }
    bnvCarregar(n.id)
    return
  }
  if (acao === 'validar') {
    const praia = n.praia_atual_nome || n.praia_nome
    if (!await sigucConfirmar({ titulo: `Validar o ninho ${n.numero_ninho}?`, texto: `${[praia && `Praia: ${praia}.`, n.qtd_ovos != null && `Ovos: ${n.qtd_ovos}.`].filter(Boolean).join(' ')}\n\nO registro passa a valer como conferido por você.`.trim(), ok: 'Validar' })) return
    if (await imtGravar(botao, () => bnvDecidir(n, 'validado', null), 'Ninho validado.')) bnvCarregar(imtSeguinte(T, n.id))
    return
  }
  // em_correcao | rejeitado
  const rej = acao === 'rejeitado'
  const j = T.formulario(rej ? 'Rejeitar o ninho' : 'Pedir correção', `${imtRot('bnv-motivo', rej ? 'Por quê' : 'O que precisa mudar')}<textarea class="form-control" id="bnv-motivo" rows="3"></textarea>
    <p class="imt-nota">${rej ? 'Use para registro que não deve ser usado, como teste ou repetido.' : 'O monitor lê este texto no app e corrige lá.'}</p>`, rej ? 'Rejeitar' : 'Pedir correção', rej)
  j.ok.addEventListener('click', async () => {
    const motivo = j.el.querySelector('#bnv-motivo').value.trim()
    if (!motivo) { toast(rej ? 'Escreva o motivo.' : 'Escreva o que precisa mudar.', 'warning'); return }
    if (await imtGravar(j.ok, () => bnvDecidir(n, acao, motivo), rej ? 'Ninho rejeitado.' : 'Correção pedida.')) { j.fechar(); bnvCarregar(imtSeguinte(T, n.id)) }
  })
}

// Praia e posição. Posição sorteada (estimada) não vem escrita: salvar por cima dela sem querer a faria passar por medida em campo.
async function bnvLocal(n) {
  if (!BNV.praias) {
    const { data, error } = await db.from('praias_monitoramento').select('id,nome,codigo,ativa,experimental').order('ativa', { ascending: false }).order('nome')
    if (error) { toast('As praias não carregaram: ' + error.message, 'error'); return }
    BNV.praias = data || []
  }
  if (BNV.tela.detId !== n.id) return   // a pessoa já abriu outro ninho
  const medida = n.lat != null && !n.localizacao_estimada, op = p => `<option value="${esc(p.id)}"${p.id === n.praia_id ? ' selected' : ''}>${esc(p.nome)}${p.ativa ? '' : ' (inativa)'}</option>`
  const comuns = BNV.praias.filter(p => !p.experimental), berc = BNV.praias.filter(p => p.experimental)
  const j = BNV.tela.formulario('Praia e posição', `${imtRot('bnv-praia', 'Praia onde foi encontrado')}<select class="form-control" id="bnv-praia">${BNV.praias.some(p => p.id === n.praia_id) ? '' : '<option value="">Escolha…</option>'}<optgroup label="Praias">${comuns.map(op).join('')}</optgroup>${berc.length ? `<optgroup label="Berçário ou experimental">${berc.map(op).join('')}</optgroup>` : ''}</select>
    <p class="imt-nota imt-alerta" id="bnv-praia-aviso" hidden>O número ${esc(n.numero_ninho)} muda: o ninho entra na sequência da praia nova.</p>
    <div class="bnv-coord"><div>${imtRot('bnv-lat', 'Latitude')}<input class="form-control" id="bnv-lat" type="number" step="0.00001" min="-90" max="90" placeholder="-9.97560" value="${medida ? n.lat : ''}"></div>
      <div>${imtRot('bnv-lng', 'Longitude')}<input class="form-control" id="bnv-lng" type="number" step="0.00001" min="-180" max="180" placeholder="-67.80890" value="${medida ? n.lng : ''}"></div>
      <div>${imtRot('bnv-prec', 'Precisão, em m', true)}<input class="form-control" id="bnv-prec" type="number" step="0.1" min="0" value="${medida ? n.precisao_gps_m ?? '' : ''}"></div></div>
    <p class="imt-nota">${n.localizacao_estimada ? 'A posição de hoje é estimada. Preencha só se tiver a medida em campo; em branco, ela continua como está.' : 'Em graus, com sinal de menos para Sul e Oeste. Em branco, a posição não muda.'}</p>`, 'Salvar')
  const v = s => j.el.querySelector('#bnv-' + s).value.trim()
  j.el.querySelector('#bnv-praia').addEventListener('change', () => { j.el.querySelector('#bnv-praia-aviso').hidden = v('praia') === n.praia_id })
  j.ok.addEventListener('click', async () => {
    const lat = imtNum(v('lat')), lng = imtNum(v('lng')), trocou = v('praia') !== n.praia_id
    if (!v('praia')) { toast('Escolha a praia.', 'warning'); return }
    if ((lat == null) !== (lng == null)) { toast('Preencha a latitude e a longitude, ou deixe as duas em branco.', 'warning'); return }
    if (lat != null && (Math.abs(lat) > 90 || Math.abs(lng) > 180)) { toast('Confira as coordenadas: a latitude vai de −90 a 90 e a longitude de −180 a 180.', 'warning'); return }
    if (lat == null && !trocou) { toast('Nada mudou.', 'warning'); return }
    if (trocou && !await sigucConfirmar({ titulo: 'Trocar a praia do ninho?', texto: `O número ${n.numero_ninho} será trocado pelo próximo da praia nova.`, ok: 'Trocar a praia' })) return
    let novo = ''
    if (!await imtGravar(j.ok, async () => {
      const { data, error } = await db.rpc('biomonitor_corrigir_localizacao_ninho', { p_ninho_id: n.id, p_praia_id: v('praia'), p_lat: lat, p_lng: lng, p_precisao_gps_m: imtNum(v('prec')) })
      novo = data
      return { error }
    }, trocou ? 'Praia corrigida.' : 'Posição salva.')) return
    if (trocou && novo) toast(`Número novo do ninho: ${novo}.`, 'info')
    j.fechar()
    bnvCarregar(n.id)
  })
}

// Nascimento já lançado: contagem, data e postura. O banco leva a mudança dos vivos ao berçário e à soltura e guarda os números antigos.
function bnvNascimento(n) {
  const perdas = (n.qtd_ovos ?? 0) - (n.ovos_viaveis ?? n.qtd_ovos ?? 0)
  const antes = { data: n.data_nascimento, postura: n.qtd_ovos, vivos: n.filhotes_vivos ?? 0, mortos: n.filhotes_mortos ?? 0, nao_nascidos: n.ovos_nao_nascidos ?? 0 }
  const campo = (k, r) => `<div>${imtRot('bnv-n-' + k, r)}<input class="form-control" id="bnv-n-${k}" type="text" inputmode="numeric" autocomplete="off" maxlength="4" value="${antes[k] ?? ''}"></div>`
  const j = BNV.tela.formulario('Corrigir nascimento', `<div class="bnv-coord">${campo('postura', 'Ovos na postura')}${campo('vivos', 'Nasceram vivos')}${campo('mortos', 'Mortos no ninho')}${campo('nao_nascidos', 'Não nasceram')}</div>
    <p class="imt-nota" id="bnv-n-conta" role="status"></p>
    ${imtRot('bnv-n-data', 'Data do nascimento')}<input class="form-control" id="bnv-n-data" type="date" value="${esc(antes.data || '')}">
    ${imtRot('bnv-n-motivo', 'De onde saiu o número certo')}<input class="form-control" id="bnv-n-motivo" type="text" maxlength="200" value="Ficha de campo">
    <p class="imt-nota">Se os vivos mudarem, a entrada no berçário e a soltura deste ninho mudam junto. Os números antigos ficam no histórico.</p>`, 'Salvar')
  const el = k => j.el.querySelector('#bnv-n-' + k), chaves = ['postura', 'vivos', 'mortos', 'nao_nascidos']
  const num = k => /^\d+$/.test(el(k).value.trim()) ? Number(el(k).value) : null
  const ler = () => { const v = Object.fromEntries(chaves.map(k => [k, num(k)])); return chaves.some(k => v[k] == null) ? null : { ...v, dif: v.postura - perdas - v.vivos - v.mortos - v.nao_nascidos } }
  const falta = d => d > 0 ? `${d === 1 ? 'falta' : 'faltam'} ${imtQtd(d, 'ovo', 'ovos')}` : `${d === -1 ? 'sobra' : 'sobram'} ${imtQtd(-d, 'ovo', 'ovos')}`
  const conta = () => {
    const v = ler(), p = el('conta')
    p.classList.toggle('imt-alerta', !v || v.dif !== 0)
    p.textContent = !v ? 'Preencha todos os números, sem vírgula. Se não houve, escreva 0.'
      : `${imtQtd(v.postura, 'ovo', 'ovos')}${perdas > 0 ? ` menos ${perdas === 1 ? '1 perdido' : `${perdas} perdidos`} antes` : ''}, ${v.vivos + v.mortos + v.nao_nascidos} contados: ${v.dif ? falta(v.dif) : 'a conta fecha'}.`
  }
  j.el.addEventListener('input', conta)
  conta()
  j.ok.addEventListener('click', async () => {
    const v = ler(), data = el('data').value, motivo = el('motivo').value.trim()
    if (!v) { toast('Preencha todos os números, sem vírgula.', 'warning'); return }
    if (!data) { toast('Informe a data do nascimento.', 'warning'); return }
    if (motivo.length < 5) { toast('Escreva de onde saiu o número certo.', 'warning'); return }
    const mudou = data !== antes.data || chaves.some(k => v[k] !== antes[k])
    if (!mudou && !bnvAConferir(n)) { toast('Nada mudou.', 'warning'); return }
    if (v.dif && !await sigucConfirmar({ titulo: mudou ? 'Salvar com a conta sem fechar?' : 'Manter a contagem como está?', texto: `Ainda ${falta(v.dif)}. O ninho sai da lista "Contagem não fecha" e fica anotado que você conferiu.`, ok: mudou ? 'Salvar assim' : 'Manter' })) return
    let r = null
    if (!await imtGravar(j.ok, async () => {
      const { data: d, error } = await db.rpc('biomonitor_corrigir_nascimento', { p_ninho_id: n.id, p_data: data, p_postura: v.postura, p_vivos: v.vivos, p_mortos: v.mortos, p_nao_nascidos: v.nao_nascidos, p_motivo: motivo, p_antes: antes })
      r = d
      return { error }
    }, mudou ? 'Nascimento corrigido.' : 'Contagem conferida.')) return
    if (r && r.conferir_bercario) toast('O berçário ou a soltura deste ninho têm outro número e não foram mudados. Confira.', 'warning')
    const seguinte = BNV.tela.filtro.conta ? imtSeguinte(BNV.tela, n.id) : n.id   // conferindo a lista: passa para o próximo
    j.fechar()
    bnvCarregar(seguinte)
  })
}

// Só as fotos do ENCONTRO do ninho. As de transferência, visita e eclosão pertencem ao registro delas.
function bnvFotos(n) {
  const tem = [...(n.foto_urls || [])], novas = []
  const j = BNV.tela.formulario('Fotos do encontro', '<div class="bnv-fotos" id="bnv-fotos"></div><label class="btn btn-sm btn-secondary bnv-por">Escolher fotos<input type="file" id="bnv-arq" accept="image/*" multiple></label><p class="imt-nota">Só muda depois de salvar. Foto posta aqui entra sem a marca d’água.</p>', 'Salvar')
  const onde = j.el.querySelector('#bnv-fotos')
  const desenhar = () => {
    onde.innerHTML = tem.map((u, i) => `<div><img ${_imtFoto(u)} alt="Foto ${i + 1}"><button type="button" class="btn btn-sm btn-secondary" data-tirar="${i}">Tirar</button></div>`).join('')
      + novas.map((x, i) => `<div><img src="${x.previa}" alt="Foto nova ${i + 1}"><button type="button" class="btn btn-sm btn-secondary" data-tirar-nova="${i}">Tirar</button></div>`).join('') || '<p class="imt-nota imt-nota-1">Nenhuma foto.</p>'
    imtAssinar(onde)
  }
  onde.addEventListener('click', ev => {
    const b = ev.target.closest('button')
    if (!b) return
    if (b.dataset.tirar) tem.splice(+b.dataset.tirar, 1); else novas.splice(+b.dataset.tirarNova, 1)
    BNV.tela.form.sujo = true
    desenhar()
  })
  j.el.querySelector('#bnv-arq').addEventListener('change', ev => { for (const f of [...ev.target.files]) novas.push({ f, previa: URL.createObjectURL(f), url: null }); ev.target.value = ''; desenhar() })
  desenhar()
  j.ok.addEventListener('click', async () => {
    if (!await imtGravar(j.ok, async () => {
      for (const [i, x] of novas.entries()) {
        if (x.url) continue   // já enviada numa tentativa anterior
        const f = typeof otimizarFoto === 'function' ? await otimizarFoto(x.f) : x.f, ext = typeof fotoExtDoTipo === 'function' ? fotoExtDoTipo(f) : 'jpg'
        const caminho = `ninhos/${n.uuid_cliente || n.id}_mesa_${Date.now()}_${i}.${ext}`, { error } = await db.storage.from('biomonitor-fotos').upload(caminho, f, { contentType: f.type || 'image/jpeg' })
        if (error) return { error }
        x.url = db.storage.from('biomonitor-fotos').getPublicUrl(caminho).data.publicUrl
      }
      return imtMudar('ninhos_quelonios', n.id, { foto_urls: [...tem, ...novas.map(x => x.url)] })
    }, 'Fotos salvas.')) return
    j.fechar()
    bnvCarregar(n.id)
  })
}

if (typeof module !== 'undefined') module.exports = { bnvOvos }
