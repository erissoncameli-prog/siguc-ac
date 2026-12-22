// ── Painel das UCs estaduais · comparação entre UCs ────────────────
// Página: pages/painel-ucs.html (Gestão › Painel das UCs).
// Dados: RPC painel_ucs_dados() (migration 380) — área, PRODES por ano,
// focos por temporada, anos publicados e o CAR da foto diária.
//
// Regras (fonte única — a página só chama estas funções):
//  • Índice de desmatamento = ha desmatados no ano ÷ área da UC × 1.000
//    (ha por 1.000 ha). "Média de 5 anos" = média dos 5 anos até o ano
//    analisado. É o que permite comparar UCs de tamanhos diferentes.
//  • Ano PRODES publicado sem polígono na UC = 0 ha (não é falta de dado).
//  • Focos: só a série consolidada ('serie_historica') é ano fechado; ano
//    que só tem o FIRMS diário é PRELIMINAR e fica fora da comparação e da
//    tendência. Antes de 2012 o satélite era outro (PFD_FIRMS_VIIRS_DESDE).
//  • Tendência = pfdTendencia (Mann-Kendall + Sen) do Painel de Fogo e
//    Desmatamento — "subindo/caindo" só com p < 0,05. Nunca outra conta.
//  • Fogo e desmatamento nunca somados nem no mesmo gráfico.
//  • CAR: um imóvel que toca duas UCs conta nas duas.
// Cores de dado = as do Painel de Fogo (desmatamento #166534, queimada
// #EA580C); subindo × caindo = laranja × azul (legível em daltonismo),
// sempre com a palavra ao lado.

const PUCS_COR = { desmatamento: '#166534', queimada: '#EA580C', subindo: '#B45309', caindo: '#1D5FA8', neutro: '#6B7280' }
const PUCS_TEND_ANOS = 10
const PUCS_FOCOS_DESDE = 2012
const PUCS_ORDENS = [
  ['indice', 'Índice de desmatamento'], ['area', 'Área desmatada'], ['crescimento', 'Crescimento'], ['focos', 'Focos por área'],
]

function _pucsEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
function pucsNum(v, casas = 0) {
  if (v == null || !isFinite(v)) return '—'
  return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}
function pucsNomeCurto(nome) {
  return String(nome || '').replace(/^Floresta Estadual d[oa]s? /, 'FE ').replace(/^Parque Estadual /, 'PE ').replace(/^APA Igarapé /, 'APA Ig. ')
}

// Anos disponíveis para escolha: PRODES publicados (o desmatamento manda
// no ranking); o padrão é o último ano com PRODES E temporada de fogo fechada.
function pucsAnos(d) {
  const prodes = (d.prodes_anos || []).map(Number).sort((a, b) => a - b)
  const fechados = (d.focos_anos || []).filter(a => a.origem === 'serie_historica').map(a => Number(a.ano))
  const ultFogo = fechados.length ? Math.max(...fechados) : null
  const ultProdes = prodes.length ? prodes[prodes.length - 1] : null
  let padrao = ultProdes
  if (ultProdes != null && ultFogo != null && ultFogo < ultProdes) padrao = ultFogo
  return { prodes, ultProdes, ultFogo, padrao }
}

function _pucsSeries(d) {
  const prodesAnos = new Set((d.prodes_anos || []).map(Number))
  const focosAno = new Map((d.focos_anos || []).map(a => [Number(a.ano), a]))
  const des = new Map(), fog = new Map()
  for (const p of d.prodes || []) {
    if (!des.has(p.uc_id)) des.set(p.uc_id, new Map())
    des.get(p.uc_id).set(Number(p.ano), Number(p.ha) || 0)
  }
  for (const f of d.focos || []) {
    if (!fog.has(f.uc_id)) fog.set(f.uc_id, new Map())
    fog.get(f.uc_id).set(Number(f.ano), Number(f.n) || 0)
  }
  return { prodesAnos, focosAno, des, fog }
}

// Série anual de desmatamento de uma UC: todo ano PRODES publicado, 0 sem polígono.
function pucsSerieDesmat(d, ucId, s) {
  s = s || _pucsSeries(d)
  const m = s.des.get(ucId) || new Map()
  return [...s.prodesAnos].sort((a, b) => a - b).map(ano => ({ ano, valor: m.get(ano) || 0 }))
}

// Série de focos por temporada (desde 2012); parcial = ano só com o FIRMS diário.
function pucsSerieFocos(d, ucId, s) {
  s = s || _pucsSeries(d)
  const m = s.fog.get(ucId) || new Map()
  return [...s.focosAno.values()].map(a => Number(a.ano)).filter(a => a >= PUCS_FOCOS_DESDE).sort((a, b) => a - b)
    .map(ano => ({ ano, valor: m.get(ano) || 0, parcial: s.focosAno.get(ano).origem !== 'serie_historica' }))
}

function _pucsVar(a, b) {
  if (a == null || b == null) return null
  if (a === 0) return null      // sem base: 0 → 0 é "—", 0 → n é "novo" (a tela diz), nunca %
  return (b - a) / a * 100
}

// Uma linha por UC com tudo o que a tela mostra. f: { ano, comparar, indice: 'ano'|'media5', tendAnos }
function pucsMontar(d, f) {
  const s = _pucsSeries(d)
  const anos = pucsAnos(d)
  const ano = Number(f?.ano) || anos.padrao
  const comp = Number(f?.comparar) || (ano - 1)
  const tendAnos = Number(f?.tendAnos) || PUCS_TEND_ANOS
  const tendTem = typeof pfdTendencia === 'function'
  return (d.ucs || []).map(u => {
    const area = Number(u.area_ha) || 0
    const serie = pucsSerieDesmat(d, u.id, s)
    const valor = a => { const p = serie.find(x => x.ano === a); return p ? p.valor : null }
    const des = valor(ano), desComp = valor(comp)
    const cinco = serie.filter(p => p.ano > ano - 5 && p.ano <= ano)
    const media5 = cinco.length === 5 ? cinco.reduce((t, p) => t + p.valor, 0) / 5 : null
    const indAno = des != null && area ? des / area * 1000 : null
    const indMedia = media5 != null && area ? media5 / area * 1000 : null
    const janela = serie.filter(p => p.ano > ano - tendAnos && p.ano <= ano)
    const tend = tendTem ? pfdTendencia(janela) : null
    const focos = pucsSerieFocos(d, u.id, s)
    const fp = a => focos.find(x => x.ano === a)
    const fo = fp(ano), foComp = fp(comp)
    return {
      id: u.id, codigo: u.codigo, nome: u.nome, curto: pucsNomeCurto(u.nome), categoria: u.categoria, area_ha: area,
      ano, comparar: comp,
      des, desComp, desVar: _pucsVar(desComp, des),
      indice: f?.indice === 'media5' ? indMedia : indAno, indiceAno: indAno, indiceMedia5: indMedia,
      tend, serie, serieRecente: serie.filter(p => p.ano > ano - 10 && p.ano <= ano),
      focos: fo ? fo.valor : null, focosParcial: !!fo?.parcial, focosComp: foComp ? foComp.valor : null,
      focosVar: fo && foComp && !fo.parcial && !foComp.parcial ? _pucsVar(foComp.valor, fo.valor) : null,
      focosArea: fo && area ? fo.valor / area * 10000 : null,  // focos por 100 km²
      serieFocos: focos,
      car: { vigentes: u.car_vigentes || 0, cancelados: u.car_cancelados || 0, novos30: u.car_novos_30d || 0, alta30: u.car_alta_30d || 0, redecl: u.car_redecl || 0, redeclAlta: u.car_redecl_alta || 0 },
    }
  })
}

function pucsOrdenar(linhas, ordem) {
  const v = x => (x == null || !isFinite(x) ? -Infinity : x)
  const chave = {
    indice: l => [v(l.indice), v(l.indiceMedia5)],
    area: l => [v(l.des), v(l.indice)],
    crescimento: l => [v(l.tend && !l.tend.insuficiente ? l.tend.inclinacao : null), v(l.indice)],
    focos: l => [v(l.focosArea), v(l.focos)],
  }[ordem] || (l => [v(l.indice)])
  return linhas.slice().sort((a, b) => {
    const ka = chave(a), kb = chave(b)
    return (kb[0] - ka[0]) || (kb[1] - ka[1]) || a.nome.localeCompare(b.nome, 'pt-BR')
  })
}

// Totais das UCs (o índice não se soma: fica fora).
function pucsTotais(linhas) {
  const soma = k => linhas.reduce((t, l) => t + (Number(l[k]) || 0), 0)
  const focosFechado = linhas.every(l => l.focos == null || !l.focosParcial)
  const t = {
    des: soma('des'), desComp: soma('desComp'), focos: soma('focos'), focosComp: soma('focosComp'),
    focosParcial: !focosFechado,
    subindo: linhas.filter(l => l.tend?.direcao === 'subindo'),
    caindo: linhas.filter(l => l.tend?.direcao === 'caindo'),
    vigentes: linhas.reduce((x, l) => x + l.car.vigentes, 0),
    cancelados: linhas.reduce((x, l) => x + l.car.cancelados, 0),
    novos30: linhas.reduce((x, l) => x + l.car.novos30, 0),
    alta30: linhas.reduce((x, l) => x + l.car.alta30, 0),
    redecl: linhas.reduce((x, l) => x + l.car.redecl, 0),
    redeclAlta: linhas.reduce((x, l) => x + l.car.redeclAlta, 0),
  }
  t.desVar = _pucsVar(t.desComp, t.des)
  t.focosVar = focosFechado ? _pucsVar(t.focosComp, t.focos) : null
  return t
}

// Texto da tendência (mesmo critério do Painel de Fogo: p < 0,05).
function pucsTendenciaTexto(t, un = 'ha/ano') {
  if (!t || t.insuficiente) return { rotulo: 'Sem dado suficiente', detalhe: '', classe: 'neutro', seta: '' }
  const inc = t.inclinacao
  const v = `${inc > 0 ? '+' : ''}${pucsNum(inc, Math.abs(inc) < 10 && inc !== 0 ? 1 : 0)} ${un}`
  if (t.direcao === 'subindo') return { rotulo: 'Subindo', detalhe: v, classe: 'subindo', seta: '↗' }
  if (t.direcao === 'caindo') return { rotulo: 'Caindo', detalhe: v, classe: 'caindo', seta: '↘' }
  if (inc === 0) return { rotulo: 'Sem tendência', detalhe: '', classe: 'neutro', seta: '' }
  return { rotulo: 'Sem tendência clara', detalhe: `${v} (não confirmada)`, classe: 'neutro', seta: '→' }
}

function pucsVarTexto(v) {
  if (v == null) return { txt: '—', classe: 'neutro' }
  if (v === 0) return { txt: '0%', classe: 'neutro' }
  return { txt: `${v > 0 ? '+' : ''}${pucsNum(v, 0)}%`, classe: v > 0 ? 'subindo' : 'caindo' }
}

// ── CAR por período ────────────────────────────────────────────────
// Meses 'AAAA-MM' de `ate` para trás, `n` meses.
function pucsMesesAte(ate, n) {
  const [a, m] = ate.split('-').map(Number)
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(a, m - 1 - i, 1))
    out.push(d.toISOString().slice(0, 7))
  }
  return out
}

// Inscrições por mês (todas as UCs) e por UC, dentro do período [de, ate] (AAAA-MM-DD).
// Período por mês: conta o mês inteiro de `de` e de `ate` (o SICAR vem agregado por mês aqui).
function pucsCarPeriodo(d, de, ate) {
  const mDe = de ? de.slice(0, 7) : '0000-00', mAte = ate ? ate.slice(0, 7) : '9999-99'
  const porUc = new Map(), porMes = new Map(), porMesUc = new Map()
  for (const r of d.car_mes || []) {
    porMes.set(r.mes, (porMes.get(r.mes) || 0) + Number(r.n))
    if (r.mes < mDe || r.mes > mAte) continue
    porUc.set(r.uc_id, (porUc.get(r.uc_id) || 0) + Number(r.n))
    if (!porMesUc.has(r.mes)) porMesUc.set(r.mes, new Map())
    porMesUc.get(r.mes).set(r.uc_id, Number(r.n))
  }
  const total = [...porUc.values()].reduce((t, n) => t + n, 0)
  let pico = null
  for (const [mes, mapa] of porMesUc) {
    const n = [...mapa.values()].reduce((t, x) => t + x, 0)
    if (!pico || n > pico.n) pico = { mes, n, ucs: [...mapa.entries()].sort((a, b) => b[1] - a[1]) }
  }
  return { total, porUc, porMes, pico, mDe, mAte }
}

const PUCS_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
function pucsMesRotulo(mes) { return `${PUCS_MES[Number(mes.slice(5)) - 1]}/${mes.slice(0, 4)}` }

// ── Gráficos (SVG; texto neutro por classe, cor de dado por atributo) ──
function _pucsTxt(x, y, t, o = {}) {
  // Com cor de dado, sem classe: o PDF troca classe por fill (um atributo só).
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}"${o.cor ? '' : ` class="${o.cls || 'pucs-t'}"`} text-anchor="${o.anchor || 'start'}"${o.peso ? ` font-weight="${o.peso}"` : ''}${o.tam ? ` font-size="${o.tam}"` : ''}${o.cor ? ` fill="${o.cor}"` : ''}>${_pucsEsc(t)}</text>`
}
function _pucsTeto(m) {
  if (m <= 0) return 10
  const p = Math.pow(10, Math.floor(Math.log10(m)))
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= m) return k * p
  return 10 * p
}
function _pucsEnvolver(svg, rotulo, semTabela) {
  return typeof graficoTecladoEnvolver === 'function' ? graficoTecladoEnvolver(svg, { rotulo, semTabela }) : svg
}

// Linha da série (mini, na tabela) — decorativa: os números estão nas colunas.
function pucsMiniSVG(serie, cor) {
  const v = serie.map(p => p.valor)
  if (!v.length) return ''
  const W = 110, H = 28, m = Math.max(...v) || 1, n = v.length
  const x = i => n > 1 ? 2 + i * (W - 4) / (n - 1) : W / 2
  const y = val => H - 3 - (val / m) * (H - 6)
  const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`).join(' ')
  return `<svg class="pucs-mini" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><polyline points="${pts}" fill="none" stroke="${cor}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${x(n - 1).toFixed(1)}" cy="${y(v[n - 1]).toFixed(1)}" r="2.6" fill="${cor}"/></svg>`
}

// Halteres: ano de comparação (vazio) → ano analisado (cheio), uma linha por UC.
function pucsHalteresSVG(linhas, o) {
  const W = 600, L = 200, R = 44, LH = 30, T = 14
  const H = T + linhas.length * LH + 26
  const max = _pucsTeto(Math.max(1, ...linhas.flatMap(l => [o.a(l) || 0, o.b(l) || 0])))
  const x = v => L + (W - L - R) * v / max
  const g = []
  for (let k = 0; k <= 4; k++) {
    const v = max * k / 4, xx = x(v)
    g.push(`<line x1="${xx.toFixed(1)}" y1="${T - 6}" x2="${xx.toFixed(1)}" y2="${H - 22}" class="pucs-g"/>`)
    g.push(_pucsTxt(xx, H - 6, pucsNum(v), { anchor: 'middle', tam: 11 }))
  }
  linhas.forEach((l, i) => {
    const y = T + i * LH + 6
    const a = o.a(l), b = o.b(l)
    g.push(_pucsTxt(L - 12, y + 4, l.curto, { anchor: 'end', cls: 'pucs-t pucs-t-forte', tam: 12 }))
    if (a == null && b == null) { g.push(_pucsTxt(L, y + 4, 'sem dado', { tam: 11 })); return }
    if (a != null && b != null) g.push(`<line x1="${x(a).toFixed(1)}" y1="${y}" x2="${x(b).toFixed(1)}" y2="${y}" class="pucs-haste"/>`)
    if (a != null) g.push(`<circle data-gt-ponto cx="${x(a).toFixed(1)}" cy="${y}" r="5" class="pucs-vazio" stroke="${o.cor}" stroke-width="2"><title>${_pucsEsc(l.nome)} — ${o.anoA}: ${pucsNum(a)} ${o.un}</title></circle>`)
    if (b != null) g.push(`<circle data-gt-ponto cx="${x(b).toFixed(1)}" cy="${y}" r="5.5" fill="${o.cor}"${o.parcial?.(l) ? ` fill-opacity=".45"` : ''}><title>${_pucsEsc(l.nome)} — ${o.anoB}: ${pucsNum(b)} ${o.un}${o.parcial?.(l) ? ' (preliminar)' : ''}</title></circle>`)
  })
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${_pucsEsc(o.rotulo)}">${g.join('')}</svg>`
  return _pucsEnvolver(svg, o.rotulo)
}

// Tendência: barra para a direita = sobe, para a esquerda = desce; cheia = confirmada.
function pucsTendenciaSVG(linhas, o = {}) {
  const ord = linhas.slice().sort((a, b) => (b.tend?.inclinacao ?? -1e9) - (a.tend?.inclinacao ?? -1e9))
  const W = 600, L = 200, LH = 30, T = 14
  const H = T + ord.length * LH + 26
  const incl = ord.map(l => (l.tend && !l.tend.insuficiente ? l.tend.inclinacao : 0))
  const pos = Math.max(1, ...incl), neg = Math.max(0, ...incl.map(v => -v))
  const zona = W - L - 60
  const cx = L + (neg > 0 ? zona * neg / (pos + neg) : 0)
  const esc = (zona) / (pos + neg || 1)
  const g = [`<line x1="${cx.toFixed(1)}" y1="${T - 6}" x2="${cx.toFixed(1)}" y2="${H - 22}" class="pucs-eixo"/>`, _pucsTxt(cx, H - 6, '0', { anchor: 'middle', tam: 11 })]
  ord.forEach((l, i) => {
    const y = T + i * LH + 6
    g.push(_pucsTxt(L - 12, y + 4, l.curto, { anchor: 'end', cls: 'pucs-t pucs-t-forte', tam: 12 }))
    const t = l.tend
    if (!t || t.insuficiente) { g.push(_pucsTxt(cx + 6, y + 4, 'sem dado suficiente', { tam: 11 })); return }
    const v = t.inclinacao
    if (v === 0) { g.push(_pucsTxt(cx + 6, y + 4, '0 · sem desmatamento relevante', { tam: 11 })); return }
    const w = Math.max(2, Math.abs(v) * esc), x0 = v > 0 ? cx : cx - w
    const cor = v > 0 ? PUCS_COR.subindo : PUCS_COR.caindo
    const conf = t.direcao !== 'estavel'
    const tit = `${l.nome}: ${v > 0 ? '+' : ''}${pucsNum(v, 1)} ${o.un || 'ha/ano'}, ${conf ? 'tendência confirmada' : 'não confirmada'} (p = ${pucsNum(t.p, 3)})`
    g.push(conf
      ? `<rect data-gt-ponto x="${x0.toFixed(1)}" y="${y - 8}" width="${w.toFixed(1)}" height="16" rx="3" fill="${cor}"><title>${_pucsEsc(tit)}</title></rect>`
      : `<rect data-gt-ponto x="${x0.toFixed(1)}" y="${y - 8}" width="${w.toFixed(1)}" height="16" rx="3" class="pucs-vazio" stroke="${cor}" stroke-width="1.5" stroke-dasharray="3 2"><title>${_pucsEsc(tit)}</title></rect>`)
    // Valor sempre do lado direito do zero (à esquerda colidiria com o nome da UC).
    const lab = `${v > 0 ? '+' : '−'}${pucsNum(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}`
    g.push(_pucsTxt(v > 0 ? x0 + w + 6 : cx + 6, y + 4, lab, { cls: 'pucs-t pucs-t-forte', tam: 12, peso: 700 }))
  })
  const rot = o.rotulo || 'Tendência do desmatamento por UC'
  return _pucsEnvolver(`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${_pucsEsc(rot)}">${g.join('')}</svg>`, rot)
}

// Colunas mensais de inscrição no CAR; o período escolhido fica destacado.
function pucsCarMesesSVG(meses, porMes, mDe, mAte) {
  const W = 600, H = 210, L = 36, B = 36, T = 16
  const n = meses.length, bw = (W - L - 8) / n
  const max = _pucsTeto(Math.max(1, ...meses.map(m => porMes.get(m) || 0)))
  const y = v => H - B - (H - B - T) * v / max
  const g = []
  for (let k = 0; k <= 4; k++) {
    const v = max * k / 4
    g.push(`<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - 4}" y2="${y(v).toFixed(1)}" class="pucs-g"/>`, _pucsTxt(L - 6, y(v) + 4, pucsNum(v), { anchor: 'end', tam: 11 }))
  }
  const dentro = m => m >= mDe && m <= mAte
  const iIni = meses.findIndex(dentro), iFim = meses.length - 1 - [...meses].reverse().findIndex(dentro)
  if (iIni >= 0) g.push(`<rect x="${(L + iIni * bw).toFixed(1)}" y="${T - 10}" width="${((iFim - iIni + 1) * bw).toFixed(1)}" height="${H - B - T + 10}" class="pucs-faixa"/>`)
  meses.forEach((m, i) => {
    const v = porMes.get(m) || 0, x = L + i * bw + 2, h = (H - B) - y(v)
    g.push(`<rect data-gt-ponto x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${Math.max(h, 0.5).toFixed(1)}" rx="2" fill="#2F6B4A"${dentro(m) ? '' : ' fill-opacity=".38"'}><title>${pucsMesRotulo(m)}: ${pucsNum(v)} CAR(s) inscrito(s)</title></rect>`)
    if (Number(m.slice(5)) % 3 === 1) g.push(_pucsTxt(x + (bw - 4) / 2, H - B + 15, PUCS_MES[Number(m.slice(5)) - 1], { anchor: 'middle', tam: 11 }))
    if (m.endsWith('-01') || i === 0) g.push(_pucsTxt(x, H - 4, m.slice(0, 4), { tam: 11 }))
  })
  return _pucsEnvolver(`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="CARs inscritos por mês nas UCs">${g.join('')}</svg>`, 'CARs inscritos por mês nas UCs')
}

// Barras de uma série anual (detalhe da UC). o: { cor, un, rotulo, destaque:[anos], tend, W, H }
function pucsBarrasSVG(serie, o) {
  const W = o.W || 1200, H = o.H || 240, L = 48, B = 30, T = 22
  const n = serie.length, bw = (W - L - 8) / Math.max(n, 1)
  const max = _pucsTeto(Math.max(1, ...serie.map(p => p.valor)) * 1.08)
  const y = v => H - B - (H - B - T) * v / max
  const g = []
  for (let k = 0; k <= 4; k++) {
    const v = max * k / 4
    g.push(`<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${W - 4}" y2="${y(v).toFixed(1)}" class="pucs-g"/>`, _pucsTxt(L - 8, y(v) + 4, pucsNum(v), { anchor: 'end', tam: 11 }))
  }
  serie.forEach((p, i) => {
    const x = L + i * bw + 3, h = (H - B) - y(p.valor), dest = (o.destaque || []).includes(p.ano)
    if (p.parcial) g.push(`<rect data-gt-ponto x="${x.toFixed(1)}" y="${y(p.valor).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${Math.max(h, 1.5).toFixed(1)}" rx="2" class="pucs-vazio" stroke="${o.cor}" stroke-dasharray="3 2"><title>${p.ano}: ${pucsNum(p.valor)} ${o.un} (preliminar)</title></rect>`)
    else g.push(`<rect data-gt-ponto x="${x.toFixed(1)}" y="${y(p.valor).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${Math.max(h, 0.5).toFixed(1)}" rx="2" fill="${o.cor}"${dest ? '' : ' fill-opacity=".55"'}><title>${p.ano}: ${pucsNum(p.valor)} ${o.un}</title></rect>`)
    if (dest || p.parcial) g.push(_pucsTxt(x + (bw - 6) / 2, y(p.valor) - 6, pucsNum(p.valor) + (p.parcial ? '*' : ''), { anchor: 'middle', cls: 'pucs-t pucs-t-forte', tam: 12, peso: 700 }))
    g.push(_pucsTxt(x + (bw - 6) / 2, H - B + 16, String(p.ano).slice(2), { anchor: 'middle', tam: 11 }))
  })
  const t = o.tend
  if (t && !t.insuficiente && t.direcao !== 'estavel') {
    const iA = serie.findIndex(p => p.ano === t.anoIni), iB = serie.findIndex(p => p.ano === t.anoFim)
    if (iA >= 0 && iB >= 0) {
      const xa = L + iA * bw + bw / 2, xb = L + iB * bw + bw / 2
      const ya = y(Math.max(0, t.intercepto + t.inclinacao * t.anoIni)), yb = y(Math.max(0, t.intercepto + t.inclinacao * t.anoFim))
      const cor = t.direcao === 'subindo' ? PUCS_COR.subindo : PUCS_COR.caindo
      g.push(`<line x1="${xa.toFixed(1)}" y1="${ya.toFixed(1)}" x2="${xb.toFixed(1)}" y2="${yb.toFixed(1)}" stroke="${cor}" stroke-width="2.5" stroke-dasharray="7 4"/>`)
      g.push(_pucsTxt((xa + xb) / 2 - 30, (ya + yb) / 2 - 14, `tendência: ${t.inclinacao > 0 ? '+' : ''}${pucsNum(t.inclinacao, 0)} ${o.un}/ano`, { anchor: 'end', tam: 12, peso: 700, cor }))
    }
  }
  return _pucsEnvolver(`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${_pucsEsc(o.rotulo)}">${g.join('')}</svg>`, o.rotulo)
}

if (typeof module !== 'undefined') {
  module.exports = { PUCS_COR, PUCS_ORDENS, pucsNum, pucsNomeCurto, pucsAnos, pucsSerieDesmat, pucsSerieFocos, pucsMontar, pucsOrdenar, pucsTotais,
    pucsTendenciaTexto, pucsVarTexto, pucsMesesAte, pucsCarPeriodo, pucsMesRotulo, pucsMiniSVG, pucsHalteresSVG, pucsTendenciaSVG, pucsCarMesesSVG, pucsBarrasSVG }
}
