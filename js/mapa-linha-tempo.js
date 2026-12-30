// ── Mapa das UCs · Linha do Tempo: o que se diz de cada ano e de cada dia ──
// Funções puras (sem Leaflet nem Supabase), testadas em tests/mapa-linha-tempo.test.js. A tela é js/mapa-linha-tempo-tela.js.
//
// Regra: o que o Sigabio não tem sai como "—" com o motivo, nunca como zero; consulta que falhou diz que falhou.
//   anos  focos_resumo_ano (temporada de fogo, 1º/07 a 04/11) e prodes_resumo_ano (ano do INPE, de agosto a julho)
//   dias  mapa_tempo_dias (migration 477): focos do dia e alertas do DETER

const TL_PRODES_DESDE = 2008     // antes disso o INPE só publicou o acumulado até 2007
const TL_VIIRS_DESDE = 2012      // o VIIRS vê muito mais focos pequenos: a contagem de antes não se compara com a de depois
const TL_DETER_DESDE = '2024-08-01', TL_FOCO_DIA_DESDE = '2026-01-01'      // as mesmas datas da migration 477

const _tlN = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas })
const _tlQtd = (n, um, varios) => `${_tlN(n)} ${Number(n) === 1 ? um : varios}`
const _tlDM = iso => String(iso || '').slice(5, 10).split('-').reverse().join('/')
const tlDiaBR = iso => String(iso || '').slice(0, 10).split('-').reverse().join('/')

// Linhas do banco → { ano: linha }
function tlIndexarPorAno(linhas) {
  const idx = {}
  ;(linhas || []).forEach(l => { if (l && l.ano != null) idx[Number(l.ano)] = l })
  return idx
}

// A temporada ainda não fechou: o número vai mudar
const tlAnoAberto = (ano, hoje) => { const h = hoje instanceof Date ? hoje : new Date(); return ano === h.getFullYear() && h < new Date(ano, 10, 5) }

// { desmat, focos: { n, texto, detalhe }, avisos }; n null = sem dado, e `detalhe` diz por quê
function tlDescreverAno(ano, focos, prodes, { hoje, erroFocos, erroProdes } = {}) {
  const avisos = []
  let d, f
  if (prodes) d = { n: Number(prodes.area_ha), texto: _tlN(prodes.area_ha) + ' ha', detalhe: `${_tlQtd(prodes.poligonos, 'área', 'áreas')}, 08/${ano - 1} a 07/${ano}` }
  else d = { n: null, texto: '—', detalhe: erroProdes ? 'Não foi possível consultar' : ano < TL_PRODES_DESDE ? `O INPE conta por ano desde ${TL_PRODES_DESDE}` : 'O INPE ainda não publicou' }
  if (focos) {
    const aberto = tlAnoAberto(ano, hoje)
    f = { n: Number(focos.focos), texto: _tlN(focos.focos), detalhe: aberto ? `Temporada em curso, até ${_tlDM(focos.periodo_fim)}` : 'Temporada de 01/07 a 04/11' }
    if (ano < TL_VIIRS_DESDE) avisos.push(`Até ${TL_VIIRS_DESDE - 1} havia menos satélites: não compare os focos com os de ${TL_VIIRS_DESDE} em diante.`)
  } else f = { n: null, texto: '—', detalhe: erroFocos ? 'Não foi possível consultar' : 'Sem registro neste ano' }
  return { desmat: d, focos: f, avisos }
}

// s = { chave: 'AAAA-MM-DD', focos, alertas, desmat (hectares) }; `erro` = a consulta do período falhou
function tlDescreverDia(s, { hoje, erro } = {}) {
  const dia = s.chave, h = hoje || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' })
  const d = s.alertas == null ? { n: null, texto: '—', detalhe: erro ? 'Não foi possível consultar' : dia < TL_DETER_DESDE ? 'Por dia, só desde 08/2024' : 'O INPE ainda não publicou este dia' }
    : { n: Number(s.desmat || 0), texto: _tlN(s.desmat || 0, 1) + ' ha', detalhe: s.alertas ? _tlQtd(s.alertas, 'alerta do DETER', 'alertas do DETER') : 'Nenhum alerta do DETER' }
  const f = s.focos == null ? { n: null, texto: '—', detalhe: erro ? 'Não foi possível consultar' : dia < TL_FOCO_DIA_DESDE ? 'Antes de 2026, só de 01/07 a 04/11' : 'Sem registro neste dia' }
    : { n: Number(s.focos), texto: _tlN(s.focos), detalhe: dia === h ? 'Até agora, hoje' : s.focos ? 'Neste dia, no Acre' : 'Nenhum neste dia' }
  return { desmat: d, focos: f, avisos: [] }
}

// ── As duas séries, no formato das barras: [{ chave, rotulo, desmat, focos, … }] ──
function tlSerieAnos(min, max, resumo, hoje) {
  return Array.from({ length: max - min + 1 }, (_, i) => {
    const ano = min + i, p = resumo?.prodes?.[ano], f = resumo?.focos?.[ano]
    return { chave: ano, rotulo: String(ano), desmat: p ? Number(p.area_ha) : null, focos: f ? Number(f.focos) : null, aberto: !!f && tlAnoAberto(ano, hoje), antigo: ano < TL_VIIRS_DESDE }
  })
}
// `linhas` = resposta de mapa_tempo_dias; sem ela, os dias do período saem todos sem dado
function tlSerieDias(de, ate, linhas) {
  const v = new Map((linhas || []).map(l => [l[0], l])), out = []
  for (let t = Date.parse(de + 'T12:00:00Z'); t <= Date.parse(ate + 'T12:00:00Z'); t += 864e5) {
    const dia = new Date(t).toISOString().slice(0, 10), l = v.get(dia) || []
    out.push({ chave: dia, rotulo: tlDiaBR(dia), focos: l[1] ?? null, alertas: l[2] ?? null, desmat: l[3] ?? null })
  }
  return out
}

// Escolha dos rótulos da régua: pontas e, no meio, os anos redondos ou quatro divisões do período
function tlMarcas(serie, modo) {
  const n = serie.length, ult = n - 1
  if (n < 2) return serie.map((s, i) => ({ i, texto: s.rotulo }))
  const idx = modo === 'anos' ? serie.map((s, i) => i).filter(i => i === 0 || i === ult || (serie[i].chave % 5 === 0 && i > 2 && ult - i > 2))
    : [...new Set([0, 1, 2, 3, 4].map(k => Math.round(k * ult / 4)))]
  return idx.map(i => ({ i, texto: modo === 'anos' ? serie[i].rotulo : _tlDM(serie[i].chave) }))
}

// Barras de uma série (`campo` = 'desmat' | 'focos'). O centro da barra i fica em i/(n−1), o mesmo lugar da bolinha da régua.
// Trecho sem dado sai sombreado (`tl-nulo`), para não parecer zero. `ler(s)` = o texto de cada barra ao passar o mouse.
function tlBarrasHTML(serie, campo, ler) {
  const n = serie.length, max = Math.max(...serie.map(s => s[campo] || 0), 0), passo = n > 1 ? 100 / (n - 1) : 100
  return serie.map((s, i) => {
    const v = s[campo], cls = ['tl-c', v == null && 'tl-nulo', campo === 'focos' && s.antigo && 'tl-antigo', campo === 'focos' && s.aberto && 'tl-aberto'].filter(Boolean).join(' ')
    const alt = v == null ? 0 : max ? v / max * 100 : 0
    return `<span class="${cls}" style="left:${n > 1 ? +(i * passo).toFixed(3) : 50}%;width:${+passo.toFixed(3)}%" title="${ler(s)}">${v == null ? '' : `<i style="height:${v ? Math.max(alt, 4).toFixed(1) : 0}%"></i>`}</span>`
  }).join('')
}

if (typeof window !== 'undefined') Object.assign(window, { tlIndexarPorAno, tlDescreverAno, tlDescreverDia, tlSerieAnos, tlSerieDias, tlMarcas, tlBarrasHTML, tlDiaBR })
