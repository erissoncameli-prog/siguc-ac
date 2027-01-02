// Quadro de pessoal › Relatórios: quantos são, por vínculo, setor e contrato, e o que vence. Prefixo prl. Banco: migration 483.
// O banco manda uma linha por pessoa que a conta pode ver, sem nome; as contas são daqui. Peças em js/painel-pecas.js, arquivo em js/pessoal-relatorio-arquivo.js.

// ── Contas ──────────────────────────────────────────────────────────
const PRL_JANELA = 120   // dias à frente; o aviso do contrato no sino começa no mesmo dia (_pes_renova)
const PRL_SEM = 'nenhum'
const prlSoma = (l, f) => l.reduce((t, x) => t + f(x), 0)
const prlTipo = p => p.tipo || PRL_SEM
const prlDias = (dia, hoje) => Math.round((Date.parse(dia + 'T00:00:00Z') - Date.parse(hoje + 'T00:00:00Z')) / 864e5)
const prlQuando = d => d < -1 ? `Venceu há ${-d} dias` : d === -1 ? 'Venceu ontem' : d === 0 ? 'Vence hoje' : d === 1 ? 'Vence amanhã' : `Faltam ${d} dias`
// o setor e tudo abaixo dele
function prlAbaixo(setores, id) {
  const r = new Set([id])
  for (let n = -1; n !== r.size;) { n = r.size; for (const s of setores) if (r.has(s.pai_id)) r.add(s.id) }
  return r
}
function prlFiltrar(r, f, setores) {
  const dentro = f.setor && prlAbaixo(setores, f.setor)
  return r.pessoas.filter(p => (!dentro || dentro.has(p.setor)) && (!f.tipo || prlTipo(p) === f.tipo))
}
// As partes do setor escolhido: o que é dele mesmo e cada setor logo abaixo, com tudo que há dentro. A soma fecha com o total.
// meus: os setores da diretoria de quem olha (vazio = vê todos)
function prlPartes(l, base, setores, meus) {
  const vejo = meus && meus.length ? setores.filter(s => meus.includes(s.id)) : setores, ids = new Set(vejo.map(s => s.id))
  const conta = s => { const d = prlAbaixo(setores, s.id); return { id: s.id, sigla: s.sigla, nome: s.nome, gente: l.filter(p => d.has(p.setor)) } }
  let filhos = base ? [] : vejo.filter(s => !s.pai_id || !ids.has(s.pai_id)).map(conta).filter(x => x.gente.length)
  if (!base && filhos.length === 1) base = filhos[0].id
  if (base) filhos = setores.filter(s => s.pai_id === base).map(conta).filter(x => x.gente.length)
  const eu = setores.find(s => s.id === base), direto = base ? l.filter(p => p.setor === base) : [], sem = l.filter(p => !p.setor)
  return [...(direto.length ? [{ id: '', sigla: eu.sigla, nome: filhos.length ? 'direto no setor' : eu.nome, gente: direto }] : []),
    ...filhos.sort((a, b) => b.gente.length - a.gente.length || a.sigla.localeCompare(b.sigla, 'pt-BR')), ...(sem.length ? [{ id: '', sigla: 'Sem setor', nome: 'não aparece no organograma', gente: sem }] : [])]
}
const prlCusto = l => ({ total: prlSoma(l, p => +p.custo || 0), sem: l.filter(p => p.tipo === 'terceirizado' && p.custo == null).length })
// Um contrato. Vagas e valor mensal só existem para quem vê todos, e só fazem sentido sem filtro de setor.
function prlContratos(r, l, f) {
  return r.contratos.map(c => { const g = l.filter(p => p.contrato === c.id), inteiro = r.tudo && !f.setor && c.vagas != null
    return { ...c, gente: g.length, ...prlCusto(g), inteiro, livres: inteiro ? Math.max(0, c.vagas - g.length) : null,
      // o que os postos somam menos o que o contrato diz pagar por mês: diferença é erro de cadastro ou de planilha
      diferenca: inteiro && c.valor_mensal != null && c.custo_previsto != null && Math.abs(c.custo_previsto - c.valor_mensal) >= 0.05 ? c.custo_previsto - c.valor_mensal : null } })
    .filter(c => c.gente || (!f.setor && r.tudo))
}
// Contratos e prazos já vencidos ou que vencem na janela. Terceirizado conta pelo contrato, uma vez só.
function prlVence(r, l, f) {
  const com = dia => prlDias(dia, r.hoje)
  const tudo = [...(!f.tipo || f.tipo === 'terceirizado' ? prlContratos(r, l, f) : []).filter(c => c.fim && (com(c.fim) >= 0 || c.gente)).map(c => ({ contrato: c, dia: c.fim, n: c.gente })),
    ...l.filter(p => p.prazo && p.tipo !== 'terceirizado').map(p => ({ pessoa: p, dia: p.prazo, n: 1 }))].map(x => ({ ...x, dias: com(x.dia) })).sort((a, b) => a.dias - b.dias)
  return { perto: tudo.filter(x => x.dias <= PRL_JANELA), depois: tudo.find(x => x.dias > PRL_JANELA) || null }
}
function prlContas(r, f, q) {
  const l = prlFiltrar(r, f, q.setores), doSetor = prlFiltrar(r, { setor: f.setor }, q.setores)
  const nomes = [...q.tipos.map(t => [t.codigo, t.nome]), [PRL_SEM, 'Sem vínculo informado']]
  return { l, n: l.length, emDia: l.filter(p => p.em_dia).length, terceirizados: l.filter(p => p.tipo === 'terceirizado').length, custo: prlCusto(l), contratos: !f.tipo || f.tipo === 'terceirizado' ? prlContratos(r, l, f) : [], vence: prlVence(r, l, f),
    partes: prlPartes(l, f.setor, q.setores, r.tudo ? [] : q.meus), tipos: nomes.map(([id, nome]) => ({ id, nome, n: doSetor.filter(p => prlTipo(p) === id).length })).filter(t => t.n || t.id === f.tipo) }
}

// ── Tela ────────────────────────────────────────────────────────────
// velho: o cadastro mudou desde a última leitura
const PRL = { r: null, f: { setor: '', tipo: '' }, velho: true, lido: false }
const prlReais0 = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const prlTipoNome = k => k === PRL_SEM ? 'Sem vínculo informado' : (pesTipo(k) || {}).nome || k

function prlMostrar() {
  const el = document.getElementById('pes-relatorio')
  if (!el.firstChild) {
    el.innerHTML = `<div class="re prl"><div id="prl-topo"></div><div id="prl-corpo" class="re-corpo">${skeletonBlocoHTML(8)}</div></div>`
    el.addEventListener('click', prlClique)
    el.addEventListener('change', ev => { const k = ev.target.dataset.prlF; if (k) prlFiltro({ [k]: ev.target.value }, ev.target.id) })
  }
  if (!PRL.lido) { PRL.lido = true; const e = imtLerEndereco(), s = PES.q.setores.find(x => x.sigla === e.setor); PRL.f = { setor: s ? s.id : '', tipo: e.vinculo === PRL_SEM || pesTipo(e.vinculo) ? e.vinculo : '' } }
  prlEndereco()
  if (PRL.velho) return prlCarregar()
  prlPintar()
}
const prlEndereco = () => imtEndereco({ setor: (pesSetor(PRL.f.setor) || {}).sigla || '', vinculo: PRL.f.tipo })
const prlLimpaEndereco = () => imtEndereco({ setor: '', vinculo: '' })
async function prlCarregar() {
  const { data, error } = await pesRpc('pessoal_relatorio')
  if (error) { document.getElementById('prl-corpo').innerHTML = `<div class="alert alert-danger">O relatório não carregou: ${esc(error.message)} <button type="button" class="btn btn-sm btn-secondary" data-prl="de-novo">Tentar de novo</button></div>`; return }
  PRL.r = data; PRL.velho = false
  if (PRL.f.setor && !prlFiltrar(data, { setor: PRL.f.setor }, PES.q.setores).length) PRL.f.setor = ''   // endereço antigo, ou setor que ficou sem ninguém
  prlPintar()
}
function prlFiltro(muda, foco) {
  Object.assign(PRL.f, muda); prlEndereco(); prlPintar()
  const de = foco && document.getElementById(foco)   // a parte foi refeita: o foco volta ao mesmo lugar
  if (de) de.focus({ preventScroll: true })
}
function prlClique(ev) {
  const t = ev.target.closest('[data-prl], [data-prl-setor], [data-prl-tipo], [data-prl-pessoa], [data-prl-contrato]'), x = t && t.dataset
  if (!t) return
  if (x.prl === 'de-novo') { document.getElementById('prl-corpo').innerHTML = skeletonBlocoHTML(8); prlCarregar() }
  else if (x.prl === 'baixar') prlBaixar()
  else if (x.prl === 'limpar') prlFiltro({ setor: '', tipo: '' }, 'prl-f-setor')
  else if ('prlSetor' in x) prlFiltro({ setor: x.prlSetor }, 'prl-f-setor')
  else if (x.prlTipo) prlFiltro({ tipo: PRL.f.tipo === x.prlTipo ? '' : x.prlTipo }, t.id)
  else if (x.prlPessoa) pesIr('pessoas', x.prlPessoa)
  else if (x.prlContrato) pesIr('contratos', x.prlContrato)
}
const prlVenceRotulo = l => l.some(x => x.dias < 0) ? `${l.length === 1 ? 'vencido' : 'vencidos'} ou a vencer em ${PRL_JANELA} dias` : `${l.length === 1 ? 'vence' : 'vencem'} em até ${PRL_JANELA} dias`
// Os setores com gente, na ordem do organograma, com recuo
function prlSetores() {
  const q = PES.q, r = [], ids = new Set(PRL.r.tudo ? q.setores.map(s => s.id) : q.meus), tem = new Set(PRL.r.pessoas.map(p => p.setor))
  const desce = (s, n) => { if (![...prlAbaixo(q.setores, s.id)].some(id => tem.has(id))) return; r.push([s.id, '\u00a0\u00a0\u00a0'.repeat(n) + pesNome(s)]); q.setores.filter(x => x.pai_id === s.id).forEach(x => desce(x, n + 1)) }
  q.setores.filter(s => ids.has(s.id) && !ids.has(s.pai_id)).forEach(s => desce(s, 0))
  return r
}
const prlTodos = () => PRL.r.tudo ? 'Toda a Secretaria' : 'Toda a diretoria'
function prlPintar() {
  const { r, f } = PRL, q = PES.q, c = prlContas(r, f, q), topo = document.getElementById('prl-topo'), el = document.getElementById('prl-corpo')
  const sel = (k, rotulo, todos, l) => `<label class="re-campo" for="prl-f-${k}"><span>${rotulo}</span><select id="prl-f-${k}" class="form-control" data-prl-f="${k}"><option value="">${todos}</option>${l.map(([v, n]) => `<option value="${esc(v)}"${v === f[k] ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`
  topo.innerHTML = `<div class="re-topo"><div class="re-filtros">${sel('setor', 'Setor', prlTodos(), prlSetores())}${sel('tipo', 'Vínculo', 'Todos', [...q.tipos.map(t => [t.codigo, t.nome]), [PRL_SEM, 'Sem vínculo informado']].filter(([k]) => k === f.tipo || r.pessoas.some(p => prlTipo(p) === k)))}</div>
    <div class="re-acoes"><button type="button" class="btn btn-secondary" data-prl="baixar">${bico('download')} Baixar relatório</button></div></div>`
  if (!c.n) { el.innerHTML = reCaixa('Ninguém com estes filtros', '', '<button type="button" class="btn btn-secondary" data-prl="limpar">Limpar filtros</button>'); return }
  const vencidos = c.vence.perto.filter(x => x.dias < 0).length, max = Math.max(1, ...c.tipos.map(t => t.n))
  el.innerHTML = `${prlTrilha()}<div class="re-kpis">${[
      reKpi(c.n, c.n === 1 ? 'pessoa' : 'pessoas', f.tipo ? esc(prlTipoNome(f.tipo)) : ''),
      reKpi(`${c.emDia} de ${c.n}`, 'com a ficha completa', c.emDia < c.n ? 'o que falta está na aba Pessoas' : ''),
      c.terceirizados ? reKpi(prlReais0(c.custo.total), 'por mês com terceirizados', c.custo.sem ? `${imtQtd(c.custo.sem, 'pessoa ficou', 'pessoas ficaram')} de fora: falta o posto ou o custo` : `${imtQtd(c.terceirizados, 'pessoa', 'pessoas')}`) : '',
      reKpi(c.vence.perto.length, prlVenceRotulo(c.vence.perto), vencidos ? `${imtQtd(vencidos, 'já venceu', 'já venceram')}` : 'contratos e prazos')].join('')}</div>
    <div class="re-dois">${reCaixa('Por vínculo', 'O clique filtra a página', `<ul class="re-barras re-cliques">${c.tipos.map(t => `<li><button type="button" id="prl-t-${t.id}" data-prl-tipo="${t.id}" aria-pressed="${f.tipo === t.id}" class="${f.tipo && f.tipo !== t.id ? 'fraco' : ''}">${reLinha(t.nome, t.n, max)}</button></li>`).join('')}</ul>`)}${prlVenceHTML(c.vence)}</div>
    ${prlSetorHTML(c)}${prlContratoHTML(c)}${prlGenteHTML(c)}${prlBaixaramHTML()}`
}
// Onde estou, com cada nível clicável
function prlTrilha() {
  const { f, r } = PRL, ids = r.tudo ? null : PES.q.meus, l = []
  for (let s = pesSetor(f.setor); s && l.length < 20; s = pesSetor(s.pai_id)) if (!ids || ids.includes(s.id)) l.unshift(s)
  return f.setor ? `<nav class="prl-trilha" aria-label="Setor escolhido"><button type="button" class="imt-link" data-prl-setor="">${prlTodos()}</button>${l.map((s, i) => ` <span aria-hidden="true">›</span> ${i < l.length - 1 ? `<button type="button" class="imt-link" data-prl-setor="${esc(s.id)}">${esc(s.sigla)}</button>` : `<b>${esc(pesNome(s))}</b>`}`).join('')}</nav>` : ''
}
const _prlCel = (rotulo, html, cls = 'num') => `<td data-r="${rotulo}" class="${cls}${html === '—' ? ' re-nada' : ''}">${html}</td>`
function prlSetorHTML(c) {
  const tipos = c.tipos.filter(t => c.l.some(p => prlTipo(p) === t.id)), curto = t => t.id === PRL_SEM ? 'Sem vínculo' : t.nome.replace(/ (por|ou) .*$/, '').replace('Contrato temporário', 'Temporário')
  return reCaixa('Por setor', `Cada linha soma o que há dentro do setor. ${c.partes.some(x => x.id) ? 'O nome abre o setor.' : ''} Quem tem dois setores conta em um.`, `<div class="table-wrap"><table class="re-tab prl-tab"><thead><tr><th>Setor</th><th class="num">Pessoas</th>${tipos.length > 1 ? tipos.map(t => `<th class="num">${esc(curto(t))}</th>`).join('') : ''}</tr></thead><tbody>${c.partes.map(x =>
    `<tr><td class="re-tit">${x.id ? `<button type="button" class="imt-link prl-lk" data-prl-setor="${esc(x.id)}">${esc(x.sigla)}</button>` : `<b>${esc(x.sigla)}</b>`} <span class="imt-meta">${esc(x.nome)}</span></td>${_prlCel('Pessoas', `<b>${x.gente.length}</b>`)}${tipos.length > 1 ? tipos.map(t => _prlCel(esc(curto(t)), String(x.gente.filter(p => prlTipo(p) === t.id).length || '—'))).join('') : ''}</tr>`).join('')}</tbody></table></div>`)
}
const prlConfere = c => c.diferenca == null ? '' : `Os postos somam ${pesReais(Math.abs(c.diferenca))} ${c.diferenca > 0 ? 'a mais' : 'a menos'} que o valor mensal do contrato`
function prlContratoHTML(c) {
  const l = c.contratos, inteiro = l.some(x => x.inteiro), { hoje } = PRL.r
  if (!l.length) return ''
  const fim = x => x.fim ? `${esc(pesDia(x.fim))}${prlDias(x.fim, hoje) < 0 ? ' <span class="re-pede">vencido</span>' : ''}` : 'sem data'
  return reCaixa('Por contrato de terceirização', inteiro ? 'O custo é o das pessoas cadastradas; vagas são as que o contrato prevê, e livres, as que não têm ninguém cadastrado.' : 'Só as pessoas deste recorte.', `<div class="table-wrap"><table class="re-tab prl-tab"><thead><tr><th>Contrato</th><th>Termina em</th><th class="num">Pessoas</th>${inteiro ? '<th class="num">Vagas</th><th class="num">Livres</th>' : ''}<th class="num">Custo por mês</th>${inteiro ? '<th class="num">Valor mensal</th>' : ''}</tr></thead><tbody>${l.map(x =>
    `<tr><td class="re-tit">${PES.q.tudo ? `<button type="button" class="imt-link prl-lk" data-prl-contrato="${esc(x.id)}">${esc(x.numero)}</button>` : `<b>${esc(x.numero)}</b>`} <span class="imt-meta">${esc(x.empresa)}</span>${x.diferenca == null ? '' : `<span class="prl-nota">${prlConfere(x)}</span>`}</td>${_prlCel('Termina em', fim(x), '')}${_prlCel('Pessoas', `<b>${x.gente}</b>`)}
      ${inteiro ? _prlCel('Vagas', String(x.vagas || '—')) + _prlCel('Livres', String(x.livres || '—')) : ''}${_prlCel('Custo por mês', x.sem ? `<span title="Falta o custo de ${imtQtd(x.sem, 'pessoa', 'pessoas')}">${pesReais(x.total)}*</span>` : x.gente ? pesReais(x.total) : '—')}${inteiro ? _prlCel('Valor mensal', x.valor_mensal == null ? '—' : pesReais(x.valor_mensal)) : ''}</tr>`).join('')}</tbody></table></div>${l.some(x => x.sem) ? '<p class="re-sub prl-pe">* Falta o custo de algum posto: a soma está incompleta.</p>' : ''}`)
}
const prlNome = id => (pesPessoa(id) || {}).nome || 'Pessoa'
function prlVenceHTML({ perto, depois }) {
  const o = x => x.contrato ? `contrato ${x.contrato.numero}` : `prazo de ${prlNome(x.pessoa.id)}`
  return reCaixa('O que vence', perto.length ? 'Contratos e prazos, do mais urgente ao mais distante' : `Nada vence nos próximos ${PRL_JANELA} dias.`, (perto.length ? `<ul class="cad-itens prl-vence">${perto.map(x => `<li><span>${x.contrato
      ? `${PES.q.tudo ? `<button type="button" class="imt-link prl-lk" data-prl-contrato="${esc(x.contrato.id)}">Contrato ${esc(x.contrato.numero)}</button>` : `<b>Contrato ${esc(x.contrato.numero)}</b>`}<span class="imt-meta">${esc(x.contrato.empresa)} · ${x.n ? imtQtd(x.n, 'pessoa', 'pessoas') : 'ninguém ligado a ele'}</span>`
      : `<button type="button" class="imt-link prl-lk" data-prl-pessoa="${esc(x.pessoa.id)}">${esc(prlNome(x.pessoa.id))}</button><span class="imt-meta">${esc(prlTipoNome(x.pessoa.tipo))} · ${esc((pesSetor(x.pessoa.setor) || {}).sigla || 'Sem setor')}</span>`}</span><span class="prl-dia"><b class="${x.dias < 0 ? 're-pede' : ''}">${prlQuando(x.dias)}</b><span class="imt-meta">${esc(pesDia(x.dia))}</span></span></li>`).join('')}</ul>` : '')
    + (depois ? `<p class="re-sub prl-pe">Depois: ${esc(o(depois))}, em ${esc(pesDia(depois.dia))}.</p>` : ''))
}
function prlGenteHTML(c) {
  const l = c.l.map(p => pesPessoa(p.id)).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return `<details class="card re-cx prl-gente"><summary>${c.n === 1 ? 'Ver a pessoa' : `Ver as ${c.n} pessoas`}</summary><ul class="cad-itens">${l.map(p => `<li><span><button type="button" class="imt-link prl-lk" data-prl-pessoa="${esc(p.id)}">${esc(p.nome)}</button><span class="imt-meta">${esc([p.funcao, pesSiglas(p), prlTipoNome(p.tipo || PRL_SEM)].filter(Boolean).join(' · '))}</span></span></li>`).join('')}</ul></details>`
}
function prlBaixaramHTML() {
  const l = PRL.r.baixaram
  return l && l.length ? reCaixa('Quem baixou relatórios', 'Só o Super Admin vê', cadLinhas(l.map(x => [esc(x.nome), esc(`${x.formato === 'pdf' ? 'PDF' : 'Excel, com a relação'} · ${imtQtd(x.pessoas, 'pessoa', 'pessoas')}${x.setor ? `, ${x.setor}` : ''} · ${imtDataHora(x.em)}`)]))) : ''
}

if (typeof module !== 'undefined') module.exports = { PRL_JANELA, prlAbaixo, prlFiltrar, prlPartes, prlContratos, prlVence, prlContas, prlDias, prlQuando }
