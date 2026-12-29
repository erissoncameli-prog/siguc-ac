// Berçários do Biomonitor: quantos filhotes há em cada um, lotes, medidas, ocorrências e alertas. Prefixo ber.
// Lista e ficha na peça comum (js/cadastro.js). Só consulta e trata alerta: o resto é registrado no app pelos monitores.

const BER = { lista: [], tela: null }
const BER_TIPO = { tanque_fibra: 'Tanque de fibra', piscina_alvenaria: 'Piscina de alvenaria', viveiro: 'Viveiro', outro: 'Outro' }
const BER_LOTE = { ativo: 'No berçário', soltado: 'Solto', cancelado: 'Cancelado' }
const BER_OCORRENCIA = { alimentacao: 'Alimentação', biometria: 'Biometria', mortalidade: 'Mortalidade', doenca: 'Doença', tratamento: 'Tratamento', observacao: 'Observação' }
const BER_GRAVIDADE = { critica: 'crítica', alta: 'alta', media: 'média', baixa: 'baixa' }
const BER_ESPECIE = (typeof bioEspNomes === 'function' ? bioEspNomes : m => m)({ tracaja: 'Tracajá', tartaruga: 'Tartaruga', cabecudo: 'Cabeçudo', pitiU: 'Iaçá', cupido: 'Cupido', jabuti_pe_elefante: 'Jabuti-pé-de-elefante', jabuti_piranga: 'Jabuti-piranga', mucua: 'Muçuã', outro: 'Outro' })
const BER_VEZ = {
  alerta:  { rotulo: 'Com alerta', dica: 'Pedem cuidado agora', urgente: true },
  cheio:   { rotulo: 'Quase cheios', dica: 'A partir de 90% da capacidade', urgente: true },
  uso:     { rotulo: 'Com filhotes' },
  vazio:   { rotulo: 'Sem filhotes agora', curto: 'Vazios' },
  inativo: { rotulo: 'Desativados' },
}

// ── Regras ──────────────────────────────────────────────────────────
const berVivos = b => Number(b.filhotes_vivos_atual || 0)
const berOcupacao = b => b.capacidade_max ? berVivos(b) / b.capacidade_max * 100 : null
function berVez(b) {
  if (!b.status) return 'inativo'
  return b.alertas_abertos ? 'alerta' : berOcupacao(b) >= 90 ? 'cheio' : berVivos(b) || b.lotes_ativos ? 'uso' : 'vazio'
}
const berPct = (parte, todo) => todo ? Math.round(parte / todo * 1000) / 10 : null
const berNum = v => formatNum(v || 0)
const berPctTxt = v => v == null ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const berNivelMorte = p => p >= 30 ? 'erro' : p >= 15 ? 'alerta' : 'neutro'
// Uma média por dia, juntando a medição por amostra e a de cada filhote (o app usa o mesmo critério)
function berCrescimento(ocorrencias, medidas) {
  const dias = {}, por = (d, c, p) => { if (!d) return; const x = dias[d] || (dias[d] = { c: [], p: [] }); if (c != null) x.c.push(Number(c)); if (p != null) x.p.push(Number(p)) }
  ocorrencias.filter(o => o.tipo === 'biometria').forEach(o => por(o.data_ocorrencia, o.comprimento_medio_cm, o.peso_medio_g))
  medidas.forEach(m => por(m.data_medicao, m.comprimento_cm, m.peso_g))
  const media = l => l.length ? Math.round(l.reduce((s, v) => s + v, 0) / l.length * 10) / 10 : null
  return Object.keys(dias).sort().map(d => ({ dia: d, comprimento: media(dias[d].c), peso: media(dias[d].p) }))
}

// ── Início ──────────────────────────────────────────────────────────
async function berIniciar() {
  const eu = await cadEntrar(['super_admin', 'gestor', 'tecnico'])
  if (!eu) return
  if (typeof bioEspCarregar === 'function') await bioEspCarregar(db)
  cadMontar(gerarLayout('Berçários', 'biomonitor-bercarios'), '<div class="imt-alto"><p class="imt-sub" id="ber-frase"></p><div class="imt-acoes" id="ber-acoes"></div></div><div id="ber-lista"></div>')
  BER.tela = cadTela({
    id: 'ber', el: document.getElementById('ber-lista'), acoes: document.getElementById('ber-acoes'), chave: 'siguc_bercarios_tela', eu: eu.id, fichaLarga: true,
    um: 'berçário', varios: 'berçários', buscar: 'Buscar berçário ou UC…', lista: () => BER.lista, agrupar: { vez: 'Situação', uc: 'UC' }, vazia: 'Nenhum berçário. Cadastre em Administrar, no mesmo grupo do menu.',
    def: { campos: { vez: { titulo: 'Situação', valor: berVez, opcoes: BER_VEZ }, uc: { titulo: 'UC', valor: b => b.uc_id, nome: b => b.uc_nome || '—', grupo: b => b.uc_sigla || b.uc_nome, sem: 'Fora de UC', todos: 'Todas' }, tipo: { titulo: 'Tipo', valor: b => b.tipo, nome: b => BER_TIPO[b.tipo] || b.tipo } }, texto: b => [b.nome, b.codigo, b.uc_nome, b.uc_sigla, b.responsavel_nome].join(' ') },
    linha: b => { const o = berOcupacao(b); return { titulo: b.nome, meta: esc([BER_TIPO[b.tipo] || b.tipo, b.uc_sigla].filter(Boolean).join(' · ')), sit: b.alertas_abertos ? imtQtd(b.alertas_abertos, 'alerta aberto', 'alertas abertos') : imtQtd(berVivos(b), 'filhote', 'filhotes'), nivel: b.alertas_abertos || o >= 90 ? 'erro' : o >= 70 ? 'alerta' : 'neutro', extra: b.capacidade_max ? `cabem ${berNum(b.capacidade_max)}` : '' } },
    completar: berCompletar, cabeca: b => b.codigo || 'Berçário', titulo: b => b.nome, sub: b => esc([BER_TIPO[b.tipo] || b.tipo, b.uc_nome || b.localizacao_descricao, b.responsavel_nome && 'responsável: ' + b.responsavel_nome].filter(Boolean).join(' · ')),
    sit: b => ({ alerta: [imtQtd(b.alertas_abertos, 'alerta aberto', 'alertas abertos'), 'erro'], cheio: ['Quase cheio', 'erro'], uso: ['Com filhotes', 'feito'], vazio: ['Sem filhotes agora', 'neutro'], inativo: ['Desativado', 'neutro'] })[berVez(b)],
    passo: b => { const a = b.alertas.find(berAberto); return a ? { texto: `${a.titulo}. ${a.providencia || a.mensagem || ''}`, acao: 'resolvido', rotulo: 'Resolver o alerta' } : null }, corpo: berCorpo, acao: berAcao,
  })
  await berCarregar(imtLerEndereco().item)
}
async function berCarregar(item) {
  const { data, error } = await db.from('vw_bercarios_resumo').select('*').order('nome')
  if (error) { BER.tela.erro(`Os berçários não carregaram. Atualize a página. ${esc(error.message)}`); return }
  BER.lista = data || []
  const soma = k => BER.lista.reduce((s, b) => s + Number(b[k] || 0), 0), uso = BER.lista.filter(b => b.status)
  document.getElementById('ber-frase').textContent = [imtQtd(uso.length, 'berçário em uso', 'berçários em uso'), `${berNum(soma('filhotes_vivos_atual'))} filhotes agora, cabem ${berNum(uso.reduce((s, b) => s + (b.capacidade_max || 0), 0))}`,
    soma('total_entrada_historico') && `${berPctTxt(berPct(soma('total_mortes_historico'), soma('total_entrada_historico')))} morreram até hoje`, soma('alertas_abertos') && imtQtd(soma('alertas_abertos'), 'alerta aberto', 'alertas abertos')].filter(Boolean).join(' · ')
  BER.tela.desenhar(item)
}

// Muitos códigos num pedido só estouram o endereço: vai de 100 em 100
async function berEm(tabela, colunas, coluna, ids) {
  const partes = []
  for (let i = 0; i < ids.length; i += 100) partes.push(imtTudo(() => db.from(tabela).select(colunas).in(coluna, ids.slice(i, i + 100)).order(coluna).order(tabela.startsWith('vw_lotes') ? 'bercario_id' : 'id')))
  const r = await Promise.all(partes), ruim = r.find(x => x.error)
  if (ruim) throw ruim.error
  return r.flatMap(x => x.data)
}
async function berCompletar(b) {
  try {
    const [lt, al] = await Promise.all([
      imtTudo(() => db.from('lotes_bercario').select('id,data_entrada,qtd_entrada,status,observacoes,ninhos_quelonios(numero_ninho,especie),temporadas_biomonitor(nome)').eq('bercario_id', b.id).order('data_entrada', { ascending: false }).order('id')),
      // a tabela, não a view: a view dos alertas não traz o berçário, e a consulta por ela voltava sempre vazia
      db.from('alertas_quelonios').select('*').eq('bercario_id', b.id).order('criado_em', { ascending: false }),
    ])
    if (lt.error || al.error) return { error: lt.error || al.error }
    const ids = lt.data.map(l => l.id)
    const [mortes, solturas, ocorrencias, filhotes] = await Promise.all([berEm('vw_lotes_bercario_mortalidade', 'lote_id,bercario_id,mortes,vivos_atual', 'lote_id', ids), berEm('solturas_filhotes', 'id,lote_bercario_id,data_soltura,hora_soltura,qtd_soltada,mortalidade,local_descricao,predacao_soltura,observacoes,foto_urls', 'lote_bercario_id', ids), berEm('ocorrencias_bercario', '*', 'lote_id', ids), berEm('vw_filhotes_bercario', '*', 'lote_id', ids)])
    const medidas = await berEm('biometrias_individuais', 'id,individuo_id,data_medicao,comprimento_cm,peso_g', 'individuo_id', filhotes.map(f => f.id))
    const lotes = lt.data.map(l => { const m = mortes.find(x => x.lote_id === l.id) || {}, s = solturas.filter(x => x.lote_bercario_id === l.id); return { ...l, mortes: m.mortes || 0, vivos: m.vivos_atual ?? l.qtd_entrada - (m.mortes || 0), solturas: s, soltos: s.reduce((t, x) => t + (x.qtd_soltada || 0), 0) } })
    return { data: { ...b, lotes, alertas: al.data || [], ocorrencias: ocorrencias.sort((a, c) => String(c.data_ocorrencia).localeCompare(a.data_ocorrencia)), filhotes: filhotes.sort((a, c) => a.numero - c.numero), medidas } }
  } catch (error) { return { error } }
}

// ── Ficha ───────────────────────────────────────────────────────────
const berAberto = a => ['aberto', 'ciente'].includes(a.status)
const berBarras = (l, todo) => `<ul class="ber-barras">${l.map(([r, n, txt, nivel]) => `<li><span>${esc(r)}</span><b>${esc(txt)}</b><i class="${nivel || ''}" style="--p:${(n / todo * 100).toFixed(1)}%"></i></li>`).join('')}</ul>`
const berFotos = l => imtFotos((l || []).map((u, i) => [`Foto ${i + 1}`, u]))
const berDobra = (titulo, html) => `<details class="ber-dobra"><summary>${esc(titulo)}</summary>${html}</details>`
function berCorpo(b) {
  const ativos = b.lotes.filter(l => l.status === 'ativo'), antigos = b.lotes.filter(l => l.status !== 'ativo'), valem = b.lotes.filter(l => l.status !== 'cancelado'), tot = k => valem.reduce((s, l) => s + Number(l[k] || 0), 0)
  const entrou = tot('qtd_entrada'), mortos = tot('mortes'), soltos = tot('soltos'), o = berOcupacao(b), cresc = berCrescimento(b.ocorrencias, b.medidas)
  const pior = valem.filter(l => l.mortes).sort((a, c) => c.mortes / c.qtd_entrada - a.mortes / a.qtd_entrada).slice(0, 8), tipos = {}
  b.ocorrencias.forEach(x => { tipos[x.tipo] = (tipos[x.tipo] || 0) + 1 })
  return `<div class="imt-lado">${imtSec('Agora', imtDl([['Filhotes', esc(`${berNum(berVivos(b))}${b.capacidade_max ? ` de ${berNum(b.capacidade_max)} (${berPctTxt(o)})` : ''}`)], ['Lotes', esc(berNum(b.lotes_ativos))], ['Morreram até hoje', esc(berPctTxt(b.taxa_mortalidade_pct))]]) + `<div class="imt-docs">${cadLink(`admin-biomonitor.html?ver=bercarios&item=${b.id}`, 'Abrir o cadastro')}</div>`)}
      ${entrou ? imtSec(`O que aconteceu com os ${berNum(entrou)} filhotes`, berBarras([['Soltos', soltos, berNum(soltos)], ['No berçário', Math.max(entrou - mortos - soltos, 0), berNum(Math.max(entrou - mortos - soltos, 0))], ['Mortos', mortos, `${berNum(mortos)} (${berPctTxt(berPct(mortos, entrou))})`, 'erro']], entrou)) : ''}
      ${berGrafico('Crescimento: comprimento da carapaça', cresc.filter(c => c.comprimento != null).map(c => [c.dia, c.comprimento]), 'cm')}${berGrafico('Crescimento: peso médio', cresc.filter(c => c.peso != null).map(c => [c.dia, c.peso]), 'g')}
      ${pior.length ? imtSec('Lotes com mais mortes', berBarras(pior.map(l => { const p = berPct(l.mortes, l.qtd_entrada); return [berNinho(l), p, `${berPctTxt(p)} (${l.mortes})`, berNivelMorte(p)] }), 100)) : ''}</div>
    <div class="imt-resto">${b.alertas.length ? imtSec('Alertas', berAlertas(b.alertas)) : ''}
      ${imtSec(`Lotes no berçário (${ativos.length})`, berLotes(ativos, 'Nenhum lote no berçário agora.'))}
      ${imtSec(`Ocorrências (${b.ocorrencias.length})`, b.ocorrencias.length ? `<p class="imt-nota imt-nota-1">${esc(cadPares(tipos).map(([t, n]) => `${BER_OCORRENCIA[t] || t}: ${n}`).join(' · '))}</p>${berOcorrencias(b.ocorrencias.slice(0, 5))}${b.ocorrencias.length > 5 ? berDobra(`Ver as outras ${b.ocorrencias.length - 5}`, berOcorrencias(b.ocorrencias.slice(5))) : ''}` : '<p class="imt-nota imt-nota-1">Nenhuma ocorrência registrada.</p>')}
      ${b.filhotes.length ? imtSec(`Filhotes acompanhados um a um (${b.filhotes.length})`, berDobra('Ver as medidas', berFilhotes(b.filhotes))) : ''}
      ${antigos.length ? imtSec(`Lotes que já saíram (${antigos.length})`, berDobra('Ver o histórico', berLotes(antigos, ''))) : ''}</div>`
}
const berNinho = l => l.ninhos_quelonios && l.ninhos_quelonios.numero_ninho ? 'Ninho ' + l.ninhos_quelonios.numero_ninho : 'Sem ninho ligado'
const berEspecieDe = l => { const e = l.ninhos_quelonios && l.ninhos_quelonios.especie; return e ? BER_ESPECIE[e] || e : '' }
const berItem = (titulo, dir, linhas) => `<li><div class="ber-item"><p class="ber-item-t"><b>${titulo}</b><span>${dir}</span></p>${linhas.filter(Boolean).map(l => l.startsWith('<') ? l : `<p class="imt-meta">${l}</p>`).join('')}</div></li>`
const berLotes = (l, vazio) => l.length ? `<ul class="cad-itens">${l.map(x => berItem(esc(berNinho(x)), esc(BER_LOTE[x.status] || x.status), [
  esc([berEspecieDe(x), (x.temporadas_biomonitor || {}).nome].filter(Boolean).join(' · ')),
  `Entrou em ${esc(formatData(x.data_entrada))} com ${esc(imtQtd(x.qtd_entrada, 'filhote', 'filhotes'))}. ${x.status === 'ativo' ? `Vivos: ${esc(berNum(x.vivos))}. ` : ''}Mortes: ${esc(berNum(x.mortes))}.`, x.observacoes && esc(x.observacoes),
  ...x.solturas.flatMap(s => [`Soltura${s.data_soltura ? ` em ${esc(formatData(s.data_soltura))}` : ''}${s.hora_soltura ? ` às ${esc(String(s.hora_soltura).slice(0, 5))}` : ''}: ${esc(imtQtd(s.qtd_soltada || 0, 'filhote', 'filhotes'))}${s.mortalidade ? `, ${esc(imtQtd(s.mortalidade, 'morte', 'mortes'))}` : ''}${s.predacao_soltura ? ', com predação' : ''}${s.local_descricao ? `, em ${esc(s.local_descricao)}` : ''}.${s.observacoes ? ' ' + esc(s.observacoes) : ''}`, berFotos(s.foto_urls)])])).join('')}</ul>` : `<p class="imt-nota imt-nota-1">${esc(vazio)}</p>`
const berOcorrencias = l => `<ul class="cad-itens">${l.map(o => berItem(esc(BER_OCORRENCIA[o.tipo] || o.tipo), esc(formatData(o.data_ocorrencia)), [
  esc([o.comprimento_medio_cm != null && `carapaça ${formatNum(o.comprimento_medio_cm, 1)} cm`, o.peso_medio_g != null && `peso ${formatNum(o.peso_medio_g, 1)} g`, o.n_amostrados != null && imtQtd(o.n_amostrados, 'medido', 'medidos'), o.qtd_afetados && imtQtd(o.qtd_afetados, 'afetado', 'afetados'), o.causa && 'causa: ' + o.causa].filter(Boolean).join(' · ')), o.descricao && esc(o.descricao), berFotos(o.foto_urls)])).join('')}</ul>`
const berAlertas = l => `<ul class="cad-itens">${l.map(a => berItem(esc(a.titulo), berAberto(a) ? `<span class="${a.severidade === 'critica' || a.severidade === 'alta' ? 'imt-erro' : 'imt-alerta'}">Gravidade ${BER_GRAVIDADE[a.severidade] || esc(a.severidade)}</span>` : a.status === 'resolvido' ? 'Resolvido' : 'Descartado', [
  a.mensagem && esc(a.mensagem), a.providencia && 'O que fazer: ' + esc(a.providencia), berAberto(a) && `<div class="imt-docs">${a.status === 'aberto' ? cadBtn('ciente', 'Marcar como visto', ` data-id="${esc(a.id)}"`) : ''}${cadBtn('resolvido', 'Resolver', ` data-id="${esc(a.id)}"`)}</div>`])).join('')}</ul>`
function berFilhotes(l) {
  const v = (n, un) => n != null ? `${esc(formatNum(n, 1))} ${un}` : '—'
  return `<div class="table-wrap"><table><thead><tr><th>Nº</th><th>Situação</th><th>Última medição</th><th>Compr. carapaça</th><th>Larg. carapaça</th><th>Compr. plastrão</th><th>Larg. plastrão</th><th>Peso</th><th>Medições</th></tr></thead><tbody>${l.map(f => `<tr><td><b>${esc(f.numero)}</b></td>
    <td>${{ ativo: 'No berçário', soltado: 'Solto', morto: '<span class="imt-erro">Morto</span>' }[f.status] || esc(f.status)}${f.doente ? ' · <span class="imt-alerta">doente</span>' : ''}${f.anomalia ? ' · com anomalia' : ''}</td><td>${f.ultima_data_medicao ? esc(formatData(f.ultima_data_medicao)) : '—'}</td>
    <td>${v(f.ultimo_comprimento_cm, 'cm')}</td><td>${v(f.ultimo_largura_carapaca_cm, 'cm')}</td><td>${v(f.ultimo_comprimento_plastrao_cm, 'cm')}</td><td>${v(f.ultimo_largura_plastrao_cm, 'cm')}</td><td>${v(f.ultimo_peso_g, 'g')}</td><td>${esc(f.total_medicoes || 0)}</td></tr>`).join('')}</tbody></table></div>`
}
// Uma medida por gráfico: cm e g no mesmo quadro teriam dois eixos
function berGrafico(titulo, pts, un) {
  if (pts.length < 2) return pts.length ? imtSec(titulo, `<p class="imt-nota imt-nota-1">Uma medição só: ${esc(formatNum(pts[0][1], 1))} ${un}, em ${esc(formatData(pts[0][0]))}.</p>`) : ''
  const W = 280, H = 118, E = 14, B = 22, T0 = 20, vs = pts.map(p => p[1]), min = Math.min(...vs), max = Math.max(...vs), t = d => Date.parse(d + 'T12:00:00'), x = d => E + (t(d) - t(pts[0][0])) / ((t(pts[pts.length - 1][0]) - t(pts[0][0])) || 1) * (W - 2 * E), y = v => H - B - (v - min) / ((max - min) || 1) * (H - B - T0)
  const fim = pts[pts.length - 1], txt = (p, anc) => `<text x="${x(p[0]).toFixed(1)}" y="${(y(p[1]) - 8).toFixed(1)}" text-anchor="${anc}" class="ber-g-v">${esc(formatNum(p[1], 1))} ${un}</text>`
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="ber-g" role="img" aria-label="${esc(titulo)}"><line x1="${E}" x2="${W - E}" y1="${H - B}" y2="${H - B}" class="ber-g-e"/><polyline points="${pts.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')}" class="ber-g-l"/>${pts.map(p => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="4" class="ber-g-p"><title>${esc(formatData(p[0]))} — ${esc(formatNum(p[1], 1))} ${un}</title></circle>`).join('')}
    ${txt(pts[0], 'start')}${txt(fim, 'end')}<text x="${E}" y="${H - 6}" class="ber-g-d">${esc(formatData(pts[0][0]))}</text><text x="${W - E}" y="${H - 6}" text-anchor="end" class="ber-g-d">${esc(formatData(fim[0]))}</text></svg>`
  return imtSec(titulo, typeof graficoTecladoEnvolver === 'function' ? graficoTecladoEnvolver(svg, { rotulo: titulo }) : svg)
}

async function berAcao(status, b, botao) {
  const a = botao.dataset.id ? b.alertas.find(x => x.id === botao.dataset.id) : b.alertas.find(berAberto)
  const { error } = await db.rpc('quelonio_tratar_alerta', { p_alerta_id: a.id, p_status: status })
  if (error) { toast('Não foi salvo: ' + error.message, 'error'); return }
  toast(status === 'ciente' ? 'Alerta marcado como visto.' : 'Alerta resolvido.', 'success')
  berCarregar(b.id)
}
