// ── SIGUC-AC · Fundo Amazônia — aba Painel (pages/fundo-amazonia.html) ──
// Duas visões dos mesmos dados: a da gestão (abre primeiro) e a mesa de
// controle (#ver=mesa). Prefixo fap. Contas em js/fundo-amazonia.js.
// Usa da página: _fa, faBRL, faPct, faIr, faFiltroHTML, faAcoesHTML, faEditar*.

const FAP_FILA = ['instrucao', 'seplan_ugp', 'selic', 'pge', 'contratacao']
const FAP_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const _fap = { sit: '', visto: '', cab: null, fotos: new Map(), obs: null }

const fapNum = (v, casas) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v)
const fapQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const fapCurto = (v, mi = 'mi') => Math.abs(v) >= 999500 ? `R$ ${fapNum(v / 1e6, 2)} ${mi}` : Math.abs(v) >= 1000 ? `R$ ${fapNum(v / 1000, 0)} mil` : faBRL(v)
const fapSoma = (l, k) => l.reduce((s, x) => s + Math.round(x[k] * 100), 0) / 100
const fapMes = m => `${FAP_MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`
const fapLargura = v => `width:${Math.min(100, Math.max(0, v))}%`
const fapBarra = (v, cls = '') => `<span class="fam-b ${cls}" aria-hidden="true"><i style="${fapLargura(v)}"></i></span>`
const fapVerProd = p => !_fa.prod || !p || p === _fa.prod

function fapHTML() { return _fa.ver ? fapMesaHTML() : fapGestaoHTML() }
function fapTrocar(ate) {
  _fa.ver = _fa.ver ? '' : 'mesa'
  faIr('painel'); faRender()
  if (ate) document.querySelector(ate)?.scrollIntoView({ block: 'center' })
  else window.scrollTo(0, 0)
}

// ── Visão da gestão ───────────────────────────────────────────────
function fapFrase(prazo, falta) {
  const { saldo } = _fa.c.total, valor = fapCurto(saldo, 'milhões')
  if (!prazo) return `${valor} a executar`
  if (prazo.dias < 0) return `Prazo vencido há ${fapQtd(-prazo.dias, 'dia', 'dias')}`
  const dias = prazo.dias === 0 ? 'Hoje é o último dia' : `${prazo.dias === 1 ? 'Falta' : 'Faltam'} ${fapQtd(prazo.dias, 'dia', 'dias')}`
  // Sem os relatórios, o saldo está errado para mais: não vai para a manchete.
  if (falta || saldo <= 0) return `${dias} para o fim do prazo`
  return /utiliza/i.test(prazo.titulo) ? `${dias} para usar ${valor}` : `${dias} para executar ${valor}`
}

function fapFotoHTML(foto, cls) { return foto ? `<img class="${cls}" data-fap-foto="${esc(foto.url)}" alt="${esc(foto.legenda)}" hidden>` : '' }

function fapGestaoHTML() {
  const { c, d } = _fa, t = c.total, prazo = famPrazoFinal(c), falta = famFaltaSicaf(d), fotos = famFotos(d), n = famAlertas(c, d).length
  return `
    <section class="fam-heroi">
      <div class="fam-logos"><img src="../data/logos/fundo-amazonia.png" alt="Fundo Amazônia"><div id="fam-logos-gov"></div></div>
      ${fapFotoHTML(fotos.abertura, 'fam-heroi-foto')}
      <div class="fam-heroi-txt"><h1>${fapFrase(prazo, falta)}</h1>
        <p>A SEMA pagou ${faPct(t.pct)} do orçamento dos ${d.produtos.length} produtos.${prazo ? ` ${esc(prazo.titulo)}: ${famDataBr(prazo.data)}.` : ''}</p>
        ${falta ? `<p class="fam-heroi-aviso">${bico('alert-triangle')}<span>${esc(falta)}</span></p>` : ''}${faAcoesHTML(true)}</div>
      <div class="fam-trilho"><dl><div><dt>Pago${c.corte ? ` até ${famDataBr(c.corte)}` : ''}</dt><dd>${faBRL(t.pago)}</dd></div><div><dt>A executar</dt><dd>${faBRL(t.saldo)}</dd></div><div><dt>Orçamento</dt><dd>${faBRL(t.orcado)}</dd></div></dl>
        <div class="fam-trilho-b" role="img" aria-label="${faPct(t.pct)} do orçamento pago"><i style="${fapLargura(t.pct)}"></i></div></div></section>
    <section class="fam-sec"><h2>Como está cada produto</h2>
      <p>O saldo de um produto não pode cobrir outro: os produtos são independentes no Manual Operacional do Projeto.${t.semItem ? ` Há ${faBRL(t.semItem)} pagos sem item, incluídos só no total.` : ''}</p>
      <div class="fam-prods">${c.produtos.map(p => `<button type="button" class="fam-prod" onclick="fapAbrirProduto('${p.codigo}')">
        <span class="fam-prod-foto">${fapFotoHTML(fotos.produtos[p.codigo], '')}<em>${p.codigo}</em></span>
        <span class="fam-prod-c"><strong>${esc(p.nome)}</strong><span><b class="fam-g">${fapCurto(p.pago)}</b><small>pagos de ${fapCurto(p.valor)}</small></span>
          <span class="fam-med">Financeiro ${fapBarra(p.pct)}<b>${fapNum(p.pct, 0)}%</b></span>
          <span class="fam-med">Físico ${p.fisico_pct == null ? '<small>sem informação</small>' : `${fapBarra(Number(p.fisico_pct), 'f')}<b>${fapNum(Number(p.fisico_pct), 0)}%</b>`}</span></span></button>`).join('')}</div></section>
    <div class="fam-duas">${fapRitmoHTML(prazo)}
      <section class="card fam-card"><h2>Próximas decisões</h2>${fapAgendaHTML(3)}
        ${n ? `<button type="button" class="fam-link" onclick="fapTrocar('.fam-alertas')">${fapQtd(n, 'ponto pede', 'pontos pedem')} atenção na mesa de controle</button>` : ''}</section></div>`
}

function fapRitmoHTML(prazo) {
  const { c, d } = _fa, meses = famMeses(c, d), r = famRitmo(c, meses, prazo)
  if (!meses.length) return '<section class="card fam-card"><h2>Pago por mês</h2><p>Os pagamentos de cada mês aparecem aqui quando os relatórios do SICAF forem importados.</p></section>'
  const maior = Math.max(1, ...meses.map(m => m.valor)), parcial = meses.at(-1).parcial
  const maxR = r && Math.max(r.media, r.preciso)
  return `<section class="card fam-card">${r ? `
      <h2>${r.vezes == null || r.vezes > 1.05 ? `O ritmo precisa ser ${r.vezes == null ? 'maior' : `${fapNum(r.vezes, 1)} vezes o atual`}` : 'O ritmo atual é suficiente'}</h2><p>Para usar todo o saldo até ${famDataBr(prazo.data)}.</p>
      <div class="fam-ritmo"><div><p>Média paga por mês, ${r.de === r.ate ? fapMes(r.de) : `${fapMes(r.de)} a ${fapMes(r.ate)}`} <b>${fapCurto(r.media)}</b></p>${fapBarra(r.media / maxR * 100)}</div>
        <div><p>Necessário por mês <b>${fapCurto(r.preciso)}</b></p>${fapBarra(r.preciso / maxR * 100, 'f')}</div></div>` : ''}
    <h2>Pago por mês</h2><p>Em mil reais.${parcial ? ` ${fapMes(meses.at(-1).mes)} vai até o dia ${Number(c.corte.slice(8, 10))}.` : ''}</p>
    <ol class="fam-meses" style="--n:${meses.length}">${meses.map(m => `<li title="${fapMes(m.mes)}: ${faBRL(m.valor)}"><b>${fapNum(m.valor / 1000, 0)}</b><i style="height:${Math.max(0, m.valor) / maior * 72}%"></i><span>${FAP_MES[Number(m.mes.slice(5, 7)) - 1]}</span></li>`).join('')}</ol></section>`
}

// Próximos n compromissos em aberto; o prazo do projeto entra sempre no fim.
function fapAgendaHTML(n) {
  const l = _fa.c.prazos.filter(z => !z.concluido_em && fapVerProd(_fa.ver ? z.produto : '')).sort((a, b) => a.data.localeCompare(b.data))
  if (!l.length) return '<p>Nenhum prazo em aberto.</p>'
  const mostra = l.slice(0, n), fim = famPrazoFinal(_fa.c)
  if (fim && l.includes(fim) && !mostra.includes(fim)) mostra.push(fim)
  return `<ol class="fam-agenda">${mostra.map(z => `<li><span class="fam-dia"><b>${z.data.slice(8, 10)}</b>${fapMes(z.data)}</span><span><strong>${esc(z.titulo)}</strong>
      <small>${esc(z.responsavel || (z.tipo === 'encaminhamento' ? 'Sem responsável' : 'Prazo do projeto'))}</small>${z.dias < 0 ? `<small class="fam-neg">Venceu há ${fapQtd(-z.dias, 'dia', 'dias')}</small>` : ''}</span></li>`).join('')}</ol>
    <button type="button" class="fam-link" onclick="faIr('prazos', '')">Ver todos os prazos</button>`
}

// ── Mesa de controle ──────────────────────────────────────────────
function fapMesaHTML() {
  const { c, d } = _fa, pr = c.produtos.filter(p => fapVerProd(p.codigo)), itens = c.itens.filter(i => fapVerProd(i.produto))
  const orcado = fapSoma(pr, 'valor'), pago = _fa.prod ? fapSoma(pr, 'pago') : c.total.pago, falta = famFaltaSicaf(d), prazo = famPrazoFinal(c)
  const contr = itens.filter(i => i.situacao === 'em_contratacao'), alertas = famAlertas(c, d).filter(a => fapVerProd(a.produto))
  const kpi = (rot, val, sub) => `<div><span>${rot}</span><b>${val}</b><span>${sub}</span></div>`
  return `${faFiltroHTML()}${falta ? `<p class="mesa-nota">${esc(falta)}</p>` : ''}
    <section class="fam-faixa" aria-label="Resumo">
      ${kpi('Pago', orcado ? faPct(pago / orcado * 100) : '—', faBRL(pago))}
      ${kpi('A executar', fapCurto(orcado - pago), `de ${fapCurto(orcado)}`)}
      ${kpi('Em contratação', fapCurto(fapSoma(contr, 'valor')), fapQtd(contr.length, 'item', 'itens'))}
      ${prazo ? kpi(prazo.dias < 0 ? 'Prazo vencido há' : 'Prazo do projeto', fapQtd(Math.abs(prazo.dias), 'dia', 'dias'), `${esc(prazo.titulo)}, ${famDataBr(prazo.data)}`) : kpi('Prazo do projeto', '—', 'nenhum em aberto')}</section>
    <section class="card fam-card"><h2>Onde está o dinheiro, item por item</h2><p>O tamanho é o valor previsto. A faixa embaixo é a parte já paga. Toque para abrir.</p>
      <div class="fam-mapa" id="fam-mapa" role="group" aria-label="Itens pelo valor previsto. Use as setas para percorrer." onkeydown="fapTeclaMapa(event)"></div>
      <div class="fam-leg" role="group" aria-label="Filtrar por situação">${Object.entries(FAM_SITUACOES).map(([k, r]) => {
        const l = itens.filter(i => i.situacao === k)
        return l.length || k !== 'cancelado' ? `<button type="button" class="fam-s-${k}" data-sit="${k}" aria-pressed="${_fap.sit === k}" onclick="fapSituacao('${k}')">${r}<b>${fapCurto(fapSoma(l, 'valor'))}</b>${fapQtd(l.length, 'item', 'itens')}</button>` : '' }).join('')}</div></section>
    ${fapFilaHTML()}
    <div class="fam-duas"><div class="fam-pilha"><section class="card fam-card">${fapParHTML(pr)}</section>
      <section class="card fam-card"><h2>Pede atenção</h2>${alertas.length
      ? `<ul class="fam-alertas">${alertas.map(a => `<li class="${a.grave ? 'grave' : ''}"><button type="button" onclick="faIr('${a.aba}', '')">${esc(a.texto)}<span>${esc(a.detalhe)}</span></button></li>`).join('')}</ul>`
      : '<p>Nenhuma pendência agora.</p>'}</section></div>
      <section class="card fam-card"><h2>Prazos do projeto</h2>${fapAgendaHTML(6)}</section></div>`
}

function fapFilaHTML() {
  const { c } = _fa, item = new Map(c.itens.map(i => [i.codigo, i])), l = c.processos.filter(p => fapVerProd(item.get(p.item)?.produto))
  const fora = ['execucao', 'suspenso', 'concluido'].map(e => [e, l.filter(p => p.etapa === e).length]).filter(x => x[1])
  return `<section class="card fam-card"><h2>Fila das contratações</h2><p>Cada processo na etapa em que está hoje. Em vermelho, há ${FAM_DIAS_PARADO} dias ou mais sem mudar.${fora.length ? ` Fora da fila: ${fora.map(([e, n]) => `${n} ${FAM_ETAPAS[e].toLowerCase()}`).join(', ')}.` : ''}</p>
    <div class="fam-fila" tabindex="0" role="group" aria-label="Processos por etapa">${FAP_FILA.map(e => {
      const seus = l.filter(p => p.etapa === e)
      return `<div><h3>${FAM_ETAPAS[e]}<span>${seus.length}</span></h3>${seus.map(p => `<button type="button" onclick="fapAbrirItem('${p.item}')">${esc(p.assunto)}
        <small>${item.get(p.item)?.produto || ''} · ${fapCurto(item.get(p.item)?.valor || 0)}</small><small class="${p.dias >= FAM_DIAS_PARADO ? 'fam-neg' : ''}">${fapQtd(p.dias, 'dia', 'dias')}</small>${p.proximo_passo ? `<small>${esc(p.proximo_passo)}</small>` : ''}</button>`).join('') || '<p>Nenhum processo</p>'}</div>` }).join('')}</div></section>`
}

function fapParHTML(pr) {
  const lim = v => Math.min(100, Math.max(0, v)), refs = [...new Set(pr.filter(p => p.fisico_pct != null).map(p => `${p.fisico_fonte}, posição de ${famDataBr(p.fisico_data)}`))]
  return `<h2>Dinheiro e entrega andam juntos?</h2><p class="fam-chave"><span>Financeiro</span><span>Físico</span></p>
    <div class="fam-par">${pr.map(p => { const f = lim(p.pct), g = p.fisico_pct == null ? null : lim(Number(p.fisico_pct))
      return `<button type="button" onclick="fapAbrirProduto('${p.codigo}')"><span class="fam-par-t"><b>${p.codigo} · ${esc(p.area || p.nome)}</b><span>${fapNum(p.pct, 0)}% pago, ${g == null ? 'físico sem informação' : `${fapNum(g, 0)}% entregue`}</span></span>
        <span class="fam-eixo" aria-hidden="true">${g == null ? '' : `<i style="left:${Math.min(f, g)}%;width:${Math.abs(f - g)}%"></i>`}<u style="left:${f}%"></u>${g == null ? '' : `<u class="f" style="left:${g}%"></u>`}</span></button>` }).join('')}</div>
    <p>Escala de 0 a 100%.${refs.length ? ` Físico: ${esc(refs.join('; '))}.` : ''}</p>`
}

function fapDesenharMapa() {
  const m = document.getElementById('fam-mapa')
  if (!m) return
  const l = _fa.c.itens.filter(i => fapVerProd(i.produto) && (!_fap.sit || i.situacao === _fap.sit)).sort((a, b) => b.valor - a.valor).map(i => ({ ...i, a: i.valor }))
  m.innerHTML = famArranjo(l, m.clientWidth, m.clientHeight).map(({ i, x, y, w, h }, n) => {
    const cabe = w > 106 && h > 74 ? 'cheio' : w > 44 && h > 30 ? 'medio' : 'mini'
    const rot = `${i.codigo} ${i.descricao}, ${FAM_SITUACOES[i.situacao].toLowerCase()}, previsto ${faBRL(i.valor)}, pago ${faBRL(i.pago)}`
    return `<button type="button" class="fam-s-${i.situacao} ${cabe}" tabindex="${n ? -1 : 0}" title="${esc(rot)}" aria-label="${esc(rot)}" onclick="fapAbrirItem('${i.codigo}')"
      style="left:${x}px;top:${y}px;width:${Math.max(3, w - 3)}px;height:${Math.max(3, h - 3)}px">${cabe === 'cheio' ? `<b>${fapCurto(i.valor)}</b><span>${esc(i.descricao)}</span>` : cabe === 'medio' ? `<span>${i.codigo}</span>` : ''}<s style="${fapLargura(i.pago / i.valor * 100)}"></s></button>`
  }).join('') || '<p>Nenhum item nesta situação.</p>'
}
function fapSituacao(k) {
  _fap.sit = _fap.sit === k ? '' : k
  document.querySelectorAll('.fam-leg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sit === _fap.sit))
  fapDesenharMapa()
}
// Uma parada de Tab no mapa inteiro; as setas andam do maior para o menor.
function fapTeclaMapa(ev) {
  const l = [...ev.currentTarget.querySelectorAll('button')], i = l.indexOf(document.activeElement)
  const alvo = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[ev.key]
  if (alvo == null || i < 0) return
  ev.preventDefault()
  const b = l[Math.min(l.length - 1, Math.max(0, alvo))]
  l[i].tabIndex = -1; b.tabIndex = 0; b.focus()
}

// ── Gaveta de detalhe ─────────────────────────────────────────────
function fapGaveta(html) {
  let g = document.getElementById('fam-gaveta')
  if (!g) {
    g = document.createElement('aside')
    g.id = 'fam-gaveta'; g.className = 'mesa-ov mesa-gaveta fam-gaveta'
    g.setAttribute('aria-labelledby', 'fam-gaveta-t')
    document.body.appendChild(g)
    g.getBoundingClientRect()   // sem isto a 1ª abertura não anima
  }
  g.innerHTML = `<button type="button" class="btn btn-secondary" data-fechar onclick="fapFechar()">Fechar</button>${html}`
  g.scrollTop = 0
  g.classList.add('aberto')
}
function fapFechar() { document.getElementById('fam-gaveta')?.classList.remove('aberto') }
const fapQuadro = (valor, pago, saldo) => `<dl><div><dt>Previsto</dt><dd>${faBRL(valor)}</dd></div><div><dt>Pago</dt><dd>${faBRL(pago)}</dd></div><div><dt>Saldo</dt><dd class="${saldo < 0 ? 'fam-neg' : ''}">${faBRL(saldo)}</dd></div><div><dt>Execução</dt><dd>${valor ? faPct(pago / valor * 100) : '—'}</dd></div></dl>`
const fapLinhas = l => `<ul>${l.filter(x => x[1]).map(([r, v]) => `<li><span>${r}</span><b>${esc(v)}</b></li>`).join('')}</ul>`

function fapAbrirItem(cod) {
  const i = _fa.c.itens.find(x => x.codigo === cod), edita = _fa.d.pode_editar
  fapGaveta(`<h2 id="fam-gaveta-t">${cod} ${esc(i.descricao)}</h2><p>${i.produto} · ${FAM_SITUACOES[i.situacao]}</p>${fapQuadro(i.valor, i.pago, i.saldo)}
    ${fapLinhas([['Responsável', i.responsavel || 'Sem responsável'], ['Rubrica', i.rubrica], ['Observação', i.observacao]])}
    ${edita ? `<button type="button" class="btn btn-primary" onclick="fapFechar(); faEditarItem('${cod}')">Editar item</button>` : ''}
    ${_fa.c.processos.filter(p => p.item === cod).map(p => `<h3>${esc(p.assunto)}</h3>${fapLinhas([['Etapa', FAM_ETAPAS[p.etapa]], [famTramitando(p) ? 'Sem mudar há' : 'Nesta etapa há', fapQtd(p.dias, 'dia', 'dias')], ['Com quem está', p.com_quem], ['Próximo passo', p.proximo_passo], ['Número SEI', p.numero_sei]])}
      ${edita ? `<button type="button" class="btn btn-secondary" onclick="fapFechar(); faEditarProcesso('${p.id}')">Editar processo</button>` : ''}`).join('')}<div class="fam-g-bens" id="fam-g-bens" data-item="${cod}"></div>`)
  if (typeof patDoProjeto === 'function') patDoProjeto('fundo-amazonia').then(r => { const e = document.getElementById('fam-g-bens'); if (r && e && e.dataset.item === cod) e.innerHTML = patBensHTML(r, cod) })
}
function fapAbrirProduto(cod) {
  const p = _fa.c.produtos.find(x => x.codigo === cod)
  fapGaveta(`<h2 id="fam-gaveta-t">${cod} ${esc(p.nome)}</h2><p>${esc(p.area || '')}</p>${fapQuadro(p.valor, p.pago, p.saldo)}
    ${fapLinhas([['Avanço físico', p.fisico_pct == null ? 'Sem informação' : faPct(Number(p.fisico_pct))], ['Fonte do físico', p.fisico_pct == null ? '' : `${p.fisico_fonte}, ${famDataBr(p.fisico_data)}`]])}
    ${_fa.d.pode_editar ? `<button type="button" class="btn btn-primary" onclick="fapFechar(); faEditarFisico('${cod}')">Atualizar físico</button>` : ''}
    <h3>Itens</h3><ul>${_fa.c.itens.filter(i => i.produto === cod).sort((a, b) => b.valor - a.valor).map(i => `<li><button type="button" class="fam-link" onclick="fapAbrirItem('${i.codigo}')">${i.codigo} ${esc(i.descricao)}</button><span>${fapCurto(i.valor)}<small>${FAM_SITUACOES[i.situacao]}</small></span></li>`).join('')}</ul>`)
}

// ── Depois de desenhar: mapa, logos e fotos ───────────────────────
function fapPronto() {
  fapFechar()
  _fap.obs?.disconnect()
  const visao = _fa.aba === 'painel' ? _fa.ver || 'gestao' : ''
  // Anima só ao chegar na visão, não a cada filtro ou gravação.
  if (visao && visao !== _fap.visto) document.getElementById('fam-corpo').classList.add('fam-entra')
  _fap.visto = visao
  if (visao === 'mesa') {
    const m = document.getElementById('fam-mapa')
    let larg = 0
    _fap.obs = new ResizeObserver(() => { if (m.clientWidth !== larg) { larg = m.clientWidth; fapDesenharMapa() } })
    _fap.obs.observe(m)
    larg = m.clientWidth; fapDesenharMapa()
  }
  if (visao === 'gestao') { fapLogos(); fapFotos() }
}
async function fapLogos() {
  try {
    const cab = _fap.cab ||= await getCabecalhoRelatorio()
    const alvo = document.getElementById('fam-logos-gov')
    if (alvo) alvo.innerHTML = [[cab.logoGoverno, 'Governo do Acre'], [cab.logoSecr, 'SEMA']].filter(l => l[0]).map(([u, alt]) => `<img src="${esc(u)}" alt="${alt}">`).join('')
  } catch (e) { console.warn('[fundo-amazonia] logos', e) }
}
// Bucket privado: endereço assinado na hora. A foto só aparece depois de
// carregar; se falhar, fica o cartão verde com o código do produto.
function fapFotos() {
  document.querySelectorAll('[data-fap-foto]').forEach(async img => {
    const url = img.dataset.fapFoto
    img.onload = () => { img.hidden = false }
    img.onerror = () => { _fap.fotos.delete(url) }
    const src = _fap.fotos.get(url) || await fotoUrlAssinada(url)
    if (src) { _fap.fotos.set(url, src); img.src = src }
  })
}
