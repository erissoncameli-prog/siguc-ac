// Visão Geral — a tela inicial (pages/dashboard.html). Prefixo vg. Juntou, em 29/12/2026, a antiga Visão Geral e o Dashboard Executivo.
// Uma leitura traz tudo; trocar o filtro só refaz as contas. Consulta que falha NUNCA vira zero: o número sai "—" e a tela diz o que faltou.

const VG_DIAS = 30, VG_MOSTRA = 9
const VG_ESFERA = { estadual: 'Estaduais', federal: 'Federais', municipal: 'Municipais', privada: 'Privadas' }
const VG_ALERTA = { queimada: 'Queimada', desmatamento: 'Desmatamento', degradacao: 'Degradação' }
const VG_CATEGORIA = { APA: 'Proteção Ambiental (APA)', ARIE: 'Interesse Ecológico (ARIE)', PI: 'Parque' }

// ── Contas (puras) ──────────────────────────────────────────────────
const vgQtd = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`
const vgSoma = (l, f) => l.reduce((s, x) => s + f(x), 0)
// d: unidades, ocorrencias (só as abertas: não resolvida nem arquivada), alertas (30 dias), pesquisas, projetos (em análise), prazos (número). null = não carregou.
// esfera '' = todas. hoje e semana: AAAA-MM-DD.
function vgContas(d, esfera, semana) {
  const ucs = d.unidades.filter(u => !esfera || u.esfera === esfera), ids = new Set(ucs.map(u => u.id))
  const dentro = l => l && l.filter(x => ids.has(x.uc_id)), aqui = l => l && (esfera ? dentro(l) : l)   // em "Todas" entra também o que não é de unidade nenhuma
  const alertas = dentro(d.alertas), ocorrencias = aqui(d.ocorrencias), pesquisas = aqui(d.pesquisas), projetos = aqui(d.projetos)
  const andando = pesquisas && pesquisas.filter(p => !['encerrada', 'arquivada'].includes(p.etapa)), de = (l, id) => l ? l.filter(x => x.uc_id === id).length : null
  const recentes = alertas && alertas.filter(a => a.data_referencia.slice(0, 10) >= semana)
  const linhas = ucs.map(u => ({ ...u, alertas: de(alertas, u.id), tipos: alertas ? vgTipos(alertas.filter(a => a.uc_id === u.id)) : {}, ocorrencias: de(ocorrencias, u.id), pesquisas: de(andando, u.id), projetos: de(projetos, u.id) }))
    .sort((a, b) => (b.alertas || 0) - (a.alertas || 0) || a.nome.localeCompare(b.nome, 'pt-BR'))
  return {
    linhas, area: vgSoma(ucs, u => +u.area_ha || 0), protecao: ucs.filter(u => u.grupo === 'protecao_integral').length, uso: ucs.filter(u => u.grupo === 'uso_sustentavel').length,
    alertas: alertas && alertas.length, tipos: alertas ? vgTipos(alertas) : {}, noAcre: d.alertas && d.alertas.length, recentes: recentes && recentes.length, recentesOnde: recentes ? [...new Set(recentes.map(a => a.uc_id))].map(id => ucs.find(u => u.id === id).nome) : [],
    ocorrencias: ocorrencias && ocorrencias.length, criticas: ocorrencias ? ocorrencias.filter(o => o.severidade === 'critica').length : 0, ocorrenciasFora: ocorrencias ? d.ocorrencias.length - ocorrencias.length : 0,
    pesquisas: andando && andando.length, encerradas: pesquisas ? pesquisas.filter(p => p.etapa === 'encerrada').length : 0, arquivadas: pesquisas ? pesquisas.filter(p => p.etapa === 'arquivada').length : 0,
    semPesquisa: !!d.pesquisas && !d.pesquisas.length,   // nenhuma em lugar nenhum: ou não há, ou a pessoa não tem acesso. Nos dois casos, não se mostra um zero
    pendencias: pesquisas && pesquisas.filter(p => p.inadimplente).length, prazos: d.prazos,
    categorias: Object.entries(ucs.reduce((o, u) => ({ ...o, [u.categoria]: (o[u.categoria] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  }
}
const vgTipos = l => Object.fromEntries(Object.keys(VG_ALERTA).map(t => [t, l.filter(a => a.tipo === t).length]))
const vgTiposTexto = t => { const l = Object.entries(VG_ALERTA).filter(([k]) => t[k]).map(([k, r]) => `${t[k]} de ${r.toLowerCase()}`); return l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : l[0] || '' }
function vgArea(ha) {
  const n = (x, casas) => x.toLocaleString('pt-BR', { maximumFractionDigits: casas })
  return ha >= 1e6 ? [n(ha / 1e6, 2), 'milhões de hectares'] : ha >= 1e4 ? [n(ha / 1e3, 0), 'mil hectares'] : [n(ha, 0), 'hectares']
}
// O que pede atenção: [número, frase, endereço, módulo que abre a tela]. E a frase com o que está zerado.
function vgAtencao(c) {
  const onde = c.recentesOnde.length === 1 ? `, em ${c.recentesOnde[0]}` : `, em ${c.recentesOnde.length} unidades`
  const itens = [
    [c.recentes, `${c.recentes === 1 ? 'alerta' : 'alertas'} nos últimos 7 dias${onde}`, 'mapa.html?tema=alertas', 'mapa', 'nenhum alerta nos últimos 7 dias'],
    [c.ocorrencias, `${c.ocorrencias === 1 ? 'ocorrência aberta' : 'ocorrências abertas'}${c.criticas ? `, ${vgQtd(c.criticas, 'crítica', 'críticas')}` : ''}`, 'mapa.html?tema=ocorrencias', 'mapa', 'nenhuma ocorrência aberta'],
    [c.prazos, `${c.prazos === 1 ? 'aviso com prazo vencido' : 'avisos com prazo vencido'}`, 'painel-gestor.html?visao=avisos', 'monitoramento', 'nenhum prazo vencido'],
    ...(c.semPesquisa ? [] : [[c.pendencias, `${c.pendencias === 1 ? 'pesquisa com pendência' : 'pesquisas com pendência'}`, 'pesquisas.html', 'monitoramento', 'nenhuma pesquisa com pendência']]),
  ]
  const zero = itens.filter(i => i[0] === 0).map(i => i[4]), frase = zero.length > 1 ? `${zero.slice(0, -1).join(', ')} e ${zero[zero.length - 1]}` : zero[0] || ''
  return { itens: itens.filter(i => i[0]), zerados: [frase && frase[0].toUpperCase() + frase.slice(1) + '.', c.ocorrenciasFora && `Fora destas unidades há ${c.ocorrenciasFora === 1 ? 'mais 1 ocorrência aberta' : `mais ${c.ocorrenciasFora} ocorrências abertas`}.`].filter(Boolean).join(' ') }
}

if (typeof module !== 'undefined') module.exports = { vgContas, vgAtencao, vgArea, vgTiposTexto }

// ── Tela ────────────────────────────────────────────────────────────
const VG = { d: null, esfera: 'estadual', todas: false }

async function vgIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const cartao = '<div class="kpi-card neutro"><div class="kpi-valor">—</div><div class="kpi-label">&nbsp;</div><div class="kpi-sub">&nbsp;</div></div>'
  document.getElementById('app').innerHTML = `${gerarLayout('Visão Geral', 'dashboard')}<div class="vg"><div id="vg-roteiro"></div>
    ${(appState.permissoes || {}).tarefas === 'sem_acesso' ? '' : '<section class="card vg-voce" id="vg-voce" aria-label="Para você"><h2>Para você</h2><div id="vg-voce-itens"><span class="vg-nota">Procurando tarefas e reuniões…</span></div></section>'}
    <div class="vg-topo"><p class="vg-nota" id="vg-quando">&nbsp;</p><div class="vg-esferas" id="vg-esferas" role="group" aria-label="Quais unidades"></div></div>
    <div id="vg-falhas"></div>
    <div class="vg-kpis" id="vg-kpis">${cartao.repeat(4)}</div>
    <section class="card vg-cx"><h2>Pede atenção</h2><div id="vg-atencao">${skeletonBlocoHTML(2)}</div></section>
    <div class="vg-dois"><section class="card vg-cx"><h2>Alertas por unidade</h2><p class="vg-nota">Últimos ${VG_DIAS} dias, só onde houve</p><div id="vg-alertas">${skeletonBlocoHTML(5)}</div></section>
      <section class="card vg-cx"><h2>Unidades por categoria</h2><p class="vg-nota">Quantas de cada tipo</p><div id="vg-categorias">${skeletonBlocoHTML(5)}</div></section></div>
    <section class="card vg-cx" id="vg-lista"><h2>Unidades</h2><div id="vg-tabela">${skeletonBlocoHTML(8)}</div></section></div></div></div></div>`
  carregarLogosSidebar()
  const pediu = imtLerEndereco().esfera
  if (pediu === 'todas') VG.esfera = ''; else if (pediu in VG_ESFERA) VG.esfera = pediu
  document.querySelector('.vg').addEventListener('click', vgClique)
  document.addEventListener('roteiro', ev => vgRoteiro(ev.detail))
  if (window.SigucRoteiro && SigucRoteiro.atual) vgRoteiro(SigucRoteiro.atual)
  await Promise.all([vgCarregar(), vgVoce(usuario.id)])
  _sigucBarCompleta()
}

const vgDiaAtras = dias => imtDia(new Date(Date.now() - dias * 864e5))
async function vgCarregar() {
  const desde = vgDiaAtras(VG_DIAS), t = (tabela, colunas, filtro = q => q) => imtTudo(() => filtro(db.from(tabela).select(colunas)).order('id'))
  const nomes = ['unidades', 'ocorrencias', 'alertas', 'pesquisas', 'projetos', 'prazos'], falou = { ocorrencias: 'ocorrências', prazos: 'prazos vencidos' }
  const r = await Promise.all([
    t('unidades_conservacao', 'id,nome,categoria,grupo,esfera,area_ha', q => q.eq('ativo', true)),
    t('ocorrencias', 'id,severidade,uc_id', q => q.not('status', 'in', '(resolvida,arquivada)')),
    t('alertas_ambientais', 'id,tipo,uc_id,data_referencia', q => q.eq('ativo', true).gte('data_referencia', desde)),   // pela data em que aconteceu
    t('pesquisas', 'id,etapa,uc_id,inadimplente'),
    t('projetos_analise', 'id,uc_id', q => q.eq('status', 'em_analise')),
    // só avisos do DEUC, contados no servidor (js/avisos-deuc.js)
    db.from('notificacoes').select('id', { count: 'exact', head: true }).or(AVISOS_DEUC).neq('status', 'resolvida').lt('sla_prazo', new Date().toISOString()).then(x => ({ data: x.error ? null : x.count || 0, error: x.error })),
  ])
  VG.d = Object.fromEntries(nomes.map((n, i) => [n, r[i].error ? null : r[i].data]))
  const falhas = nomes.filter((_, i) => r[i].error)
  falhas.forEach(n => console.error('[visao-geral]', n, r[nomes.indexOf(n)].error))
  document.getElementById('vg-falhas').innerHTML = falhas.length ? `<div class="alert alert-danger">Não carregou: ${falhas.map(n => falou[n] || n).join(', ')}. <button type="button" class="btn btn-sm btn-secondary" data-vg="de-novo">Tentar de novo</button></div>` : ''
  document.getElementById('vg-quando').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  if (!VG.d.unidades) VG.d.unidades = []
  if (VG.esfera && !VG.d.unidades.some(u => u.esfera === VG.esfera)) VG.esfera = ''
  vgPintar()
}

function vgClique(ev) {
  const b = ev.target.closest('[data-vg], [data-vg-esfera]')
  if (!b) return
  if (b.dataset.vg === 'de-novo') { const volta = btnEspera(b); vgCarregar().finally(volta); return }
  if (b.dataset.vg === 'todas') { VG.todas = true; vgTabela(vgContasAgora()); const a = document.querySelectorAll('#vg-tabela tbody a')[VG_MOSTRA]; if (a) a.focus(); return }
  VG.esfera = b.dataset.vgEsfera; VG.todas = false
  imtEndereco({ esfera: VG.esfera === 'estadual' ? '' : VG.esfera || 'todas' })
  vgPintar()
  document.getElementById(b.id).focus({ preventScroll: true })
}

// ── Peças ───────────────────────────────────────────────────────────
const vgContasAgora = () => vgContas(VG.d, VG.esfera, vgDiaAtras(7))
const vgKpi = (valor, rotulo, sub) => `<div class="kpi-card neutro"><div class="kpi-valor">${valor}</div><div class="kpi-label">${rotulo}</div><div class="kpi-sub">${sub || '&nbsp;'}</div></div>`
// partes: [classe, n]. O nome e o número dizem tudo; a barra só compara
const vgBarra = (nome, partes, n, max, txt) => `<li><span class="vg-nome">${esc(nome)}</span><span class="vg-trilho" aria-hidden="true">${partes.filter(p => p[1]).map(([c, v]) => `<i class="${c}" style="width:${v / max * 100}%"></i>`).join('')}</span><b>${n}</b>${txt ? `<span class="imt-so-leitor">${txt}</span>` : ''}</li>`
const vgPode = modulo => (appState.permissoes || {})[modulo] !== 'sem_acesso'

function vgPintar() {
  const { d, esfera } = VG, c = vgContasAgora(), el = id => document.getElementById(id), tem = Object.keys(VG_ESFERA).filter(e => d.unidades.some(u => u.esfera === e))
  el('vg-esferas').innerHTML = [...tem.map(e => [e, VG_ESFERA[e], d.unidades.filter(u => u.esfera === e).length]), ['', 'Todas', d.unidades.length]].map(([e, r, n]) => `<button type="button" id="vg-e-${e || 'todas'}" data-vg-esfera="${e}" aria-pressed="${e === esfera}">${r} <span>${n}</span></button>`).join('')
  const [area, un] = vgArea(c.area), cadastro = d.unidades.length > 0, grupos = [c.protecao && `${c.protecao} de proteção integral`, c.uso && `${c.uso} de uso sustentável`].filter(Boolean).join(', ')
  el('vg-kpis').innerHTML = [
    vgKpi(cadastro ? c.linhas.length : '—', c.linhas.length === 1 ? 'unidade' : 'unidades', grupos), vgKpi(cadastro ? area : '—', cadastro ? un : 'hectares', 'área das unidades'),
    vgKpi(c.alertas == null || !cadastro ? '—' : c.alertas, `${c.alertas === 1 ? 'alerta' : 'alertas'} em ${VG_DIAS} dias`, [vgTiposTexto(c.tipos), !esfera && c.noAcre != null && `No Acre todo, ${c.noAcre.toLocaleString('pt-BR')}`].filter(Boolean).join('. ')),
    c.semPesquisa ? '' : vgKpi(c.pesquisas == null ? '—' : c.pesquisas, c.pesquisas === 1 ? 'pesquisa em andamento' : 'pesquisas em andamento', [c.encerradas && vgQtd(c.encerradas, 'encerrada', 'encerradas'), c.arquivadas && vgQtd(c.arquivadas, 'arquivada', 'arquivadas')].filter(Boolean).join(', ')),
  ].join('')
  const a = vgAtencao(c)
  el('vg-atencao').innerHTML = `${a.itens.length ? `<div class="vg-itens">${a.itens.map(([n, frase, href, modulo]) => { const x = `<b>${n.toLocaleString('pt-BR')}</b> <span>${esc(frase)}</span>`; return vgPode(modulo) ? `<a href="${href}">${x}</a>` : `<span class="vg-item">${x}</span>` }).join('')}</div>` : ''}${a.zerados ? `<p class="vg-nota">${a.zerados}</p>` : ''}`
  vgAlertas(c)
  const mc = Math.max(1, ...c.categorias.map(x => x[1]))
  el('vg-categorias').innerHTML = c.categorias.length ? `<ul class="vg-barras">${c.categorias.map(([k, n]) => vgBarra(VG_CATEGORIA[k] || t('categorias.' + k), [['vg-comum', n]], n, mc)).join('')}</ul>` : '<p class="vg-nota">Nenhuma unidade cadastrada.</p>'
  vgTabela(c)
}
function vgAlertas(c) {
  const com = c.linhas.filter(u => u.alertas), max = Math.max(1, ...com.map(u => u.alertas)), mostra = com.length > 9 ? com.slice(0, 8) : com, resto = com.slice(mostra.length)
  const usados = Object.entries(VG_ALERTA).filter(([k]) => c.tipos[k])
  document.getElementById('vg-alertas').innerHTML = c.alertas == null ? '<p class="vg-nota">Os alertas não carregaram.</p>' : !com.length ? '<p class="vg-nota">Nenhum alerta nestas unidades.</p>'
    : `<ul class="vg-legenda" aria-hidden="true">${usados.map(([k, r]) => `<li><i class="vg-${k}"></i>${r}</li>`).join('')}</ul><ul class="vg-barras">${mostra.map(u => vgBarra(u.nome, Object.keys(VG_ALERTA).map(k => ['vg-' + k, u.tipos[k]]), u.alertas, max, vgTiposTexto(u.tipos))).join('')}</ul>
      ${resto.length ? `<p class="vg-nota">Mais ${vgSoma(resto, u => u.alertas)} em outras ${resto.length} unidades.</p>` : ''}`
}
function vgTabela(c) {
  // ocorrência, pesquisa e projeto só ganham coluna quando alguma unidade tem: coluna de traços não diz nada
  const extras = [['ocorrencias', 'Ocorrências'], ['pesquisas', 'Pesquisas'], ['projetos', 'Projetos']].filter(([k]) => c.linhas.some(u => u[k])), num = n => n ? n.toLocaleString('pt-BR') : '—'
  const l = VG.todas ? c.linhas : c.linhas.slice(0, VG_MOSTRA), falta = c.linhas.length - l.length
  document.getElementById('vg-tabela').innerHTML = !c.linhas.length ? '<p class="vg-nota">Nenhuma unidade cadastrada.</p>' : `<p class="vg-nota">${c.alertas ? 'As que tiveram alerta vêm primeiro. ' : ''}O nome abre a ficha da unidade.</p>
    <div class="table-wrap"><table class="vg-tab"><thead><tr><th>Unidade</th><th class="num">Alertas</th>${extras.map(x => `<th class="num">${x[1]}</th>`).join('')}<th class="num">Área (ha)</th></tr></thead>
    <tbody>${l.map(u => `<tr><td><a class="vg-link" href="unidades.html?item=${esc(u.id)}">${esc(u.nome)}</a><span>${esc([t('categorias.' + u.categoria), !VG.esfera && { estadual: 'estadual', federal: 'federal', municipal: 'municipal', privada: 'privada' }[u.esfera]].filter(Boolean).join(', '))}</span></td><td class="num">${num(u.alertas)}</td>${extras.map(([k]) => `<td class="num">${num(u[k])}</td>`).join('')}<td class="num">${u.area_ha ? Math.round(u.area_ha).toLocaleString('pt-BR') : '—'}</td></tr>`).join('')}</tbody></table></div>
    ${falta ? `<button type="button" class="btn btn-secondary vg-mais" data-vg="todas">Mostrar as ${c.linhas.length}</button>` : ''}`
}

// ── Primeiros cadastros: só enquanto falta algum para a pessoa (js/roteiro-aviso.js avisa; js/roteiro.js escreve) ─
function vgRoteiro(r) {
  const el = document.getElementById('vg-roteiro'), f = rotFrase(r)
  if (el) el.innerHTML = f ? `<section class="card vg-rot" aria-label="Primeiros cadastros"><div><h2>${esc(f.titulo)}</h2><p class="vg-nota">${esc(f.texto)}</p></div><a class="btn btn-primary" href="primeiros-cadastros.html">${f.botao}</a></section>` : ''
}

// ── Para você: as tarefas e a próxima reunião, do Painel de Tarefas ─
async function vgVoce(eu) {
  const el = document.getElementById('vg-voce-itens')
  if (!el) return
  const { data, error } = await db.rpc('tarefas_lista')
  if (error) { console.error('[visao-geral] tarefas', error); el.innerHTML = '<a href="tarefas.html">Abrir Tarefas e Reuniões</a><span class="vg-nota">O resumo não carregou.</span>'; return }
  const hoje = imtDia(), l = data || [], r = tarResumo(l, hoje), prox = tarProxima(l, Date.now())
  const itens = [r.sua && ['tarefas.html', `${tarQtd(r.sua, 'tarefa espera', 'tarefas esperam')} por você${r.venceu ? ` (${tarQtd(r.venceu, 'vencida', 'vencidas')})` : ''}`], r.reunioes && ['tarefas.html', `${tarQtd(r.reunioes, 'reunião espera', 'reuniões esperam')} por você`],
    r.aprovar && ['tarefas.html', `${r.aprovar} para você aprovar`], prox && [`tarefas.html?item=${prox.id}`, `Reunião ${tarPrazoTexto(prox, hoje)}: ${prox.titulo}`]].filter(Boolean)
  el.innerHTML = itens.length ? itens.map(([href, txt]) => `<a href="${esc(href)}">${esc(txt)}</a>`).join('') : '<span class="vg-nota">Nenhuma tarefa ou reunião esperando por você agora.</span>'
}
