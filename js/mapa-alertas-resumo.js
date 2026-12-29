// ── Resumo dos alertas no Mapa das UCs · painel da direita ──────────
// Prefixo `ars`. Conta e desenha o que está no mapa AGORA: lê _filtrarAlertas()/_filtrarFocos()
// (js/mapa-alertas-tema.js), as mesmas funções que desenham os pontos.
// - Desmatamento, degradação da floresta e focos em blocos separados, cada um com o seu período. O resumo antigo somava
//   alertas com focos num total só, e a soma não quer dizer nada.
// - FIRMS e BDQueimadas lado a lado, nunca somados: veem o mesmo fogo.
// - Dia sem dado não é dia com zero: a série de cada um cobre só o período que ele carregou, e a do DETER para na última
//   imagem publicada.
// Moldura comum da direita (js/mapa-car-painel.js), sem véu: é lido COM o mapa em uso. Clicar no mapa não o fecha. Quando um
// imóvel, um alerta ou o "Neste ponto" toma o lugar, ele volta depois (arsTalvezVoltar).

const ARS_PREF = 'siguc_resumo_alertas'        // '0' = a pessoa dispensou no ✕: não abre mais sozinho
const ARS_COR = { desmatamento: '#166534', degradacao: '#92400E', foco: '#EA580C' }
const ARS_UCS_LISTA = 6
const _ars = { volta: false, todas: false }

const _arsCelular = () => window.matchMedia('(max-width: 768px)').matches
function _resumoAutoAbrir() { try { return !_arsCelular() && localStorage.getItem(ARS_PREF) !== '0' } catch (e) { return true } }

function arsMontar() {
  const el = cpnMoldura('resumo-panel', 'Resumo dos alertas')
  cpnParte('resumo-panel', 'cab').innerHTML = `<div class="cpn-cab-l"><h2>Resumo dos alertas</h2><button type="button" class="wg-btn-ic" data-ars="fechar" title="Fechar" aria-label="Fechar o resumo">${bico('x')}</button></div><p class="cpn-peq">O que está no mapa agora.</p>`
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-ars]'); if (!b) return
    const a = b.dataset.ars
    if (a === 'fechar') fecharResumoAlertas()
    else if (a === 'ligar') toggleAlertasMapa(true)
    else if (a === 'filtros') altLimparFiltros()
    else if (a === 'todas') { _ars.todas = !_ars.todas; renderResumoAlertas(); el.querySelector('[data-ars="todas"]')?.focus() }
    else if (a === 'uc') arsVerUC(b.dataset.v)
  })
}
function abrirResumoAlertas(porEscolha = true) {
  if (porEscolha) { try { localStorage.setItem(ARS_PREF, '1') } catch (e) { } }
  cpnFecharOutros('resumo'); _ars.volta = false
  cpnMostrar('resumo-panel', true)
  renderResumoAlertas(true)
}
// porEscolha = false: saiu da frente ou a camada foi desligada. Não é "não quero mais ver".
function fecharResumoAlertas(porEscolha = true) {
  if (porEscolha) { try { localStorage.setItem(ARS_PREF, '0') } catch (e) { } }
  _ars.volta = false
  cpnMostrar('resumo-panel', false)
}
function arsDarLugar() { if (cpnAberto('resumo-panel')) { fecharResumoAlertas(false); _ars.volta = !_arsCelular() } }
function arsTalvezVoltar() {
  if (!_ars.volta) return
  setTimeout(() => {
    const det = document.getElementById('wg-detalhes')
    if (_ars.volta && _alertasAtivo && !cpnAlgumAberto() && (!det || det.hidden)) abrirResumoAlertas(false)
  }, 0)
}

// ── Contas (puras) ──────────────────────────────────────────────────────
// itens → { n, ha, onde: {dentro, outra, fora}, porDia, porUC, maior }. `dia` diz a data de cada um.
function arsContar(itens, visiveis, dia) {
  const r = { n: itens.length, ha: 0, onde: { dentro: { n: 0, ha: 0 }, outra: { n: 0, ha: 0 }, fora: { n: 0, ha: 0 } }, porDia: new Map(), porUC: new Map(), maior: null }
  for (const x of itens) {
    const o = altOnde(x, visiveis), ha = Number(x.area_ha) || 0, d = dia(x)
    r.ha += ha; r.onde[o].n++; r.onde[o].ha += ha
    if (d) { const v = r.porDia.get(d) || { n: 0, ha: 0 }; v.n++; v.ha += ha; r.porDia.set(d, v) }
    if (o !== 'fora') { const u = r.porUC.get(x._ucNome) || { n: 0, ha: 0, escondida: o === 'outra' }; u.n++; u.ha += ha; r.porUC.set(x._ucNome, u) }
    if (ha && (!r.maior || ha > r.maior.ha)) r.maior = { ha, uc: x._ucNome || null, dia: d }
  }
  return r
}
// Dias corridos de `de` a `ate` ('AAAA-MM-DD', inclusive)
function arsDias(de, ate) {
  const l = []; for (let t = Date.parse(de + 'T12:00:00Z'); t <= Date.parse(ate + 'T12:00:00Z'); t += 86400000) l.push(new Date(t).toISOString().slice(0, 10))
  return l
}
function arsResumir() {
  const vis = _ucNomesEmExibicao(), hoje = altDia(Date.now()), alertas = _filtrarAlertas(), focos = _filtrarFocos()
  const tipo = t => arsContar(alertas.filter(a => a.tipo === t), vis, a => String(a.data_referencia || '').slice(0, 10))
  return {
    desmatamento: tipo('desmatamento'), degradacao: tipo('degradacao'),
    // a última imagem vem de TODOS os alertas do período, não dos filtrados: é ela que diz até quando há dado
    ultima: _alertasMapa.reduce((m, a) => a.data_referencia > m ? a.data_referencia : m, '').slice(0, 10),
    desde: altDia(Date.now() - _alertasDias * 86400000), hoje,
    focos: Object.keys(ALT_FOCO).filter(f => _alertaFiltro.focos.has(f)).map(f => ({ fonte: f, erro: _alt.erro[f], ...arsContar(focos.filter(x => x.fonte === f), vis, x => altDia(x.data_hora)) })),
    focosDesde: altDia(Date.now() - _focosNrtDias * 86400000),
  }
}

// ── Desenho ─────────────────────────────────────────────────────────────
const _arsHa = v => (v && v < 1 ? cpnN2(v) : Math.round(v).toLocaleString('pt-BR')) + ' ha'
const _arsDM = d => d.slice(8, 10) + '/' + d.slice(5, 7)
const _arsPeriodo = n => n === 1 ? 'nas últimas 24 horas' : `nos últimos ${n} dias`
// Uma barra por dia, com o maior valor escrito em cima. `ate`: último dia com dado; depois dele não se desenha nada
function arsSerieHTML({ dias, valor, texto, cor, rotulo, ate }) {
  const W = 340, H = 74, T = 18, n = dias.length, passo = W / n, larg = Math.max(2, Math.min(22, passo - 2)), vals = dias.map(valor), max = Math.max(...vals, 0)
  if (!max) return ''
  const iMax = vals.indexOf(max), corpo = dias.map((d, i) => {
    if (ate && d > ate) return ''
    const h = vals[i] ? Math.max(3, vals[i] / max * H) : 1.5, x = i * passo + (passo - larg) / 2
    return `<rect x="${x.toFixed(1)}" y="${(T + H - h).toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" rx="${vals[i] ? 2 : 0}" class="${vals[i] ? '' : 'ars-zero'}"${vals[i] ? ` fill="${cor}"` : ''}><title>${_arsDM(d)} — ${texto(d)}</title></rect>`
  }).join('')
  const xm = iMax * passo + passo / 2, anc = xm < 40 ? 'start' : xm > W - 40 ? 'end' : 'middle'
  const svg = `<svg viewBox="0 0 ${W} ${T + H + 18}" width="100%" role="img" aria-label="${cpnEsc(rotulo)}">
    ${corpo}<line x1="0" x2="${W}" y1="${T + H}" y2="${T + H}" class="ars-eixo"/>
    <text x="${anc === 'start' ? 0 : anc === 'end' ? W : xm}" y="${(T + H - max / max * H - 5).toFixed(1)}" text-anchor="${anc}" class="ars-max">${texto(dias[iMax], true)}</text>
    <text x="0" y="${T + H + 14}">${_arsDM(dias[0])}</text><text x="${W}" y="${T + H + 14}" text-anchor="end">${_arsDM(dias[n - 1])}</text></svg>`
  return `<div class="ars-serie">${typeof graficoTecladoEnvolver === 'function' ? graficoTecladoEnvolver(svg, { rotulo, semTabela: true }) : svg}</div>`
}
// Onde caem: três linhas, cada barra na proporção do total daquele bloco
function arsOndeHTML(c, cor, comHa) {
  const nomes = o => [...c.porUC].filter(([, u]) => u.escondida === (o === 'outra')).sort((a, b) => b[1].n - a[1].n).map(([n]) => n)
  const linha = (o, r) => { const v = c.onde[o]; if (o === 'outra' && !v.n) return ''
    const q = o === 'outra' ? nomes('outra') : []
    return `<li><span>${r}${q.length ? `<small>${cpnEsc(q.slice(0, 3).join(', '))}${q.length > 3 ? ` e mais ${q.length - 3}` : ''}</small>` : ''}</span><b class="cpn-n${o === 'dentro' && v.n ? ' cpn-er' : ''}">${v.n.toLocaleString('pt-BR')}</b>${comHa ? `<span class="cpn-n ars-ha">${v.n ? _arsHa(v.ha) : ''}</span>` : ''}
      <span class="cpn-bar"><i style="width:${c.n ? (v.n / c.n * 100).toFixed(1) : 0}%;background:${cor}"></i></span></li>` }
  return `<ul class="ars-onde${comHa ? ' ars-com-ha' : ''}">${linha('dentro', 'Dentro das UCs do mapa')}${linha('outra', 'Em UC que não está no mapa')}${linha('fora', 'Fora de qualquer UC')}</ul>`
}

// ── Textos ──────────────────────────────────────────────────────────────
function arsFrases(r) {
  const d = r.desmatamento, f = _alertaFiltro, l = []
  if (_alt.veio.alertas === null) l.push(_alt.erro.alertas ? 'Os alertas de desmatamento não puderam ser consultados agora.' : '')
  else if (f.tipos.has('desmatamento')) l.push(d.n ? `${cpnPlural(d.n, 'alerta', 'alertas')} de desmatamento ${_arsPeriodo(_alertasDias)}, ${_arsHa(d.ha)}${f.loc === 'todos' ? `, ${d.onde.dentro.n ? cpnPlural(d.onde.dentro.n, 'dentro', 'dentro') + ' das UCs do mapa' : 'nenhum dentro das UCs do mapa'}` : ''}.`
    : `Nenhum alerta de desmatamento com imagem dos últimos ${_alertasDias} dias${altFiltrado() ? ', com estes filtros' : ''}.`)
  const ok = r.focos.filter(x => !x.erro)
  if (_alt.veio.focos !== null && ok.length) {
    const nome = { FIRMS: 'FIRMS', BDQUEIMADAS: 'BDQueimadas' }
    l.push(ok.every(x => !x.n) ? `Nenhum foco de calor ${_arsPeriodo(_focosNrtDias)}${altFiltrado() ? ', com estes filtros' : ''}.` : `Focos de calor ${_arsPeriodo(_focosNrtDias)}: ${ok.map(x => `${x.n.toLocaleString('pt-BR')} pelo ${nome[x.fonte]}`).join(' e ')}.`)
  }
  return l.filter(Boolean)
}
function arsFiltrosTexto() {
  const f = _alertaFiltro, l = [], falta = (lista, c) => lista.filter(([k]) => !c.has(k)).map(([, r]) => r.toLowerCase())
  if (f.loc !== 'todos') l.push(f.loc === 'em_uc' ? 'só dentro das UCs do mapa' : 'só fora de qualquer UC')
  const s = falta(ALT_SEV, f.sev), t = falta(ALT_TIPOS, f.tipos), o = Object.keys(ALT_FOCO).filter(k => !f.focos.has(k)).map(k => ALT_FOCO[k])
  if (s.length) l.push('sem severidade ' + s.join(', ')); if (t.length) l.push('sem ' + t.join(', ')); if (o.length) l.push('sem ' + o.join(', '))
  return l.join('; ')
}
function _arsFocoHTML(x, r) {
  if (x.erro) return `<h4>${ALT_FOCO[x.fonte]}</h4><p class="cpn-er">Não foi possível consultar. Isso não quer dizer que não há fogo.</p><button type="button" class="btn btn-secondary cpn-b" data-alt="repetir">${bico('refresh-cw')}Tentar de novo</button>`
  const dias = arsDias(r.focosDesde, r.hoje)
  return `<h4>${ALT_FOCO[x.fonte]} <b class="cpn-n">${x.n.toLocaleString('pt-BR')}</b></h4>${x.n ? arsOndeHTML(x, ARS_COR.foco) + (_focosNrtDias >= 7 ? arsSerieHTML({ dias, cor: ARS_COR.foco, rotulo: `Focos por dia, ${ALT_FOCO[x.fonte]}`, valor: d => x.porDia.get(d)?.n || 0, texto: d => cpnPlural(x.porDia.get(d)?.n || 0, 'foco', 'focos') }) : '') : ''}`
}
function arsUcsHTML(r, falhou) {      // falhou: sem o DETER, a coluna do desmate não aparece (traço pareceria zero)
  const ucs = new Map(), por = (c, k, v) => c.porUC.forEach((u, n) => { const l = ucs.get(n) || { nome: n, escondida: u.escondida, ha: 0 }; l[k] = (l[k] || 0) + v(u); ucs.set(n, l) })
  por(r.desmatamento, 'ha', u => u.ha); por(r.desmatamento, 'al', u => u.n)
  r.focos.forEach(x => por(x, x.fonte, u => u.n))
  const l = [...ucs.values()].sort((a, b) => b.ha - a.ha || (b.FIRMS || 0) + (b.BDQUEIMADAS || 0) - (a.FIRMS || 0) - (a.BDQUEIMADAS || 0) || a.nome.localeCompare(b.nome))
  const parcial = falhou || r.focos.some(x => x.erro)
  if (!l.length) return `<p class="cpn-peq">${parcial ? 'Nada dentro de UC no que foi possível consultar.' : 'Nenhum desmatamento e nenhum foco dentro de UC.'}</p>`
  const n = v => v ? v.toLocaleString('pt-BR') : '—', cols = r.focos.filter(x => !x.erro).map(x => x.fonte)
  return `<table class="cpn-anos ars-ucs"><thead><tr><th scope="col">UC</th>${falhou ? '' : '<th scope="col">Desmate</th>'}${cols.map(c => `<th scope="col">${c === 'FIRMS' ? 'FIRMS' : 'INPE'}</th>`).join('')}</tr></thead><tbody>
    ${(_ars.todas ? l : l.slice(0, ARS_UCS_LISTA)).map(u => `<tr><th scope="row"><button type="button" class="wg-link" data-ars="uc" data-v="${cpnEsc(u.nome)}" title="Ver no mapa">${cpnEsc(u.nome)}</button>${u.escondida ? '<small>fora do mapa agora</small>' : ''}</th>${falhou ? '' : `<td>${u.ha ? _arsHa(u.ha) : u.al ? 'sem área' : '—'}</td>`}${cols.map(c => `<td>${n(u[c])}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${l.length > ARS_UCS_LISTA ? `<button type="button" class="wg-link" data-ars="todas">${_ars.todas ? 'Mostrar menos' : `Ver as ${l.length}`}</button>` : ''}`
}
function arsCorpoHTML() {
  if (!_alertasAtivo) return `<p class="cpn-passo">Os alertas e os focos estão desligados no mapa.</p><div class="cpn-sec"><button type="button" class="btn btn-secondary" data-ars="ligar">${bico('eye')}Mostrar no mapa</button></div>`
  if (_alt.veio.alertas === null && _alt.veio.focos === null && !_alt.erro.alertas) return `<p class="cpn-peq cpn-carrega" role="status">Buscando os alertas e os focos…</p>${_cpnEspera(3)}${_cpnSec('Desmatamento', _cpnEspera(4))}`
  const r = arsResumir(), d = r.desmatamento, g = r.degradacao, f = _alertaFiltro, filtros = arsFiltrosTexto(), dias = arsDias(r.desde, r.hoje)
  const falhou = _alt.veio.alertas === null
  const desmate = falhou ? `<p class="cpn-er">Não foi possível consultar. Isso não quer dizer que não houve desmatamento.</p><button type="button" class="btn btn-secondary cpn-b" data-alt="repetir">${bico('refresh-cw')}Tentar de novo</button>`
    : (_alt.erro.alertas ? '<p class="cpn-al">A última atualização falhou: estes são os últimos que vieram.</p>' : '')
      + (d.n ? `<div class="cpn-nums ars-nums"><div><b>${_arsHa(d.ha)}</b><span>desmatados</span></div><div><b>${d.n.toLocaleString('pt-BR')}</b><span>${d.n === 1 ? 'alerta' : 'alertas'}</span></div><div><b>${d.maior ? _arsHa(d.maior.ha) : '—'}</b><span>o maior alerta</span></div></div>
        ${arsOndeHTML(d, ARS_COR.desmatamento, true)}
        ${arsSerieHTML({ dias, ate: r.ultima, cor: ARS_COR.desmatamento, rotulo: 'Hectares desmatados por dia da imagem', valor: x => d.porDia.get(x)?.ha || 0, texto: (x, curto) => { const v = d.porDia.get(x); return v ? _arsHa(v.ha) + (curto ? '' : ` em ${cpnPlural(v.n, 'alerta', 'alertas')}`) : 'nenhum alerta' } })}`
        : '')
      + `<p class="cpn-peq">${d.n ? '' : `Nenhum alerta no período${filtros ? ', com estes filtros' : ''}. `}${r.ultima ? `A última imagem publicada é de ${cpnData(r.ultima)}${r.ultima < r.hoje ? '. Depois disso ainda não há dado' : ''}.` : 'O INPE publica com dias de atraso.'}</p>`
  const fora = (_focosResumo?.foraAcre || 0) + (_alertasResumo?.foraAcre || 0)
  return `<p class="cpn-passo">${arsFrases(r).map((t, i) => i ? `<br>${cpnEsc(t)}` : `<b>${cpnEsc(t)}</b>`).join('')}</p>
    ${filtros ? `<p class="cpn-peq ars-filtro">Filtro ligado: ${cpnEsc(filtros)}. <button type="button" class="wg-link" data-ars="filtros">Tirar os filtros</button></p>` : ''}
    ${f.tipos.has('desmatamento') ? _cpnSec(`Desmatamento, ${_alertasDias} dias`, desmate) : ''}
    ${!falhou && f.tipos.has('degradacao') && g.n ? _cpnSec(`Degradação da floresta, ${_alertasDias} dias`, `<p><b>${cpnPlural(g.n, 'alerta', 'alertas')}, ${_arsHa(g.ha)}.</b> A floresta foi alterada, mas não derrubada: não entra na conta do desmatamento.</p>${arsOndeHTML(g, ARS_COR.degradacao, true)}`) : ''}
    ${r.focos.length ? _cpnSec(`Focos de calor, ${_focosNrtDias === 1 ? '24 horas' : _focosNrtDias + ' dias'}`, _alt.veio.focos === null ? _cpnEspera(3) : `<div class="ars-focos">${r.focos.map(x => `<div>${_arsFocoHTML(x, r)}</div>`).join('')}</div>${r.focos.length > 1 ? '<p class="cpn-peq">As duas fontes veem o mesmo fogo. Não some uma com a outra.</p>' : ''}`) : ''}
    ${_cpnSec('Por UC', arsUcsHTML(r, falhou))}
    <details class="cpn-det" id="ars-fontes"><summary>Fontes e precisão${bico('chevron-down')}</summary><div class="cpn-det-c">
      <p>${cpnEsc(altUcsTexto())}</p>
      <p>Desmatamento e degradação: DETER (INPE), pela data da imagem. É aviso rápido, não a medida oficial, que é a do PRODES.</p>
      <p>Focos: cada ponto é uma detecção de calor. Um incêndio grande gera vários pontos, e o mesmo fogo pode ser visto por mais de um satélite.</p>
      ${fora ? `<p>${cpnPlural(fora, 'registro ficou', 'registros ficaram')} de fora por cair além do limite do Acre.</p>` : ''}
      <a class="btn btn-secondary cpn-b" href="painel-fogo-desmatamento.html">${bico('bar-chart')}Ver a série dos anos</a></div></details>`
}
function renderResumoAlertas(topo) {
  const c = cpnParte('resumo-panel', 'corpo'); if (!c) return
  const y = topo ? 0 : c.scrollTop, fontes = c.querySelector('#ars-fontes')?.open, foco = c.contains(document.activeElement) ? document.activeElement.dataset : null
  c.innerHTML = arsCorpoHTML()
  if (fontes) c.querySelector('#ars-fontes').open = true
  c.scrollTop = y
  if (foco?.ars) c.querySelector(`[data-ars="${foco.ars}"]${foco.v ? `[data-v="${CSS.escape(foco.v)}"]` : ''}`)?.focus({ preventScroll: true })
}
function arsVerUC(nome) {
  const f = (_ucGeojson?.features || []).find(x => x.properties?.nome === nome)
  if (f) cpnEnquadrar(L.geoJSON(f).getBounds(), 12)
}
