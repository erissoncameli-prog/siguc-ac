// ── SIGUC Qualidade da Água — cores e gráfico do IQA por faixa ──
// Definição única das 5 cores de faixa do IQA (Ótima/Boa/Regular/Ruim/
// Péssima) e do gráfico de linha por campanha — reaproveitado por
// pages/agua-mapa.html (mesa) e pages/agua-app.html (campo). Mesma
// lição de js/frota-consumo.js/js/mapa-recorte.js: cálculo/gráfico
// mora em UM lugar, nunca reimplementado numa tela.
//
// PALETA CORRIGIDA NESTA ENTREGA — a de agua-mapa.html (herdada sem
// checagem) falhava no validador de daltonismo do skill de dataviz:
// Ruim (#EA580C) e Regular (#CA8A04) tinham ΔE 2,9 sob deuteranopia
// (limite mínimo é 6) e ΔE 11,7 mesmo para visão normal (piso é 15) —
// literalmente indistinguíveis para quem tem a forma mais comum de
// daltonismo. A escala nova mantém a ordem intuitiva pior→melhor
// (vermelho→laranja→âmbar→verde→azul) com mais separação de matiz e
// luminância; ainda assim NUNCA usar só a cor — sempre rótulo de texto
// junto (regra do projeto, reforçada pelo guia do skill de dataviz
// para paletas de status: "a status color never carries meaning
// alone").

const AGUA_IQA_FAIXA_ORDEM = ['Ótima', 'Boa', 'Regular', 'Ruim', 'Péssima']

// PÉSSIMA CORRIGIDA (painel de relatórios): #9F1239 ↔ Ruim (#C2410C)
// dava ΔE 12,3 para visão NORMAL — abaixo do piso 15 do validador do
// skill de dataviz, ou seja, duas faixas vizinhas da MESMA escala que
// um leitor sem daltonismo custa a separar (o problema só apareceu
// agora porque o painel põe as 5 faixas lado a lado numa barra
// segmentada; no mapa e no app elas nunca se encostavam). #86198F
// mantém a leitura pior→melhor e passa os 5 checks
// (scripts/validate_palette.js do skill, modo light).
const AGUA_IQA_FAIXA_COR = {
  'Ótima':   '#1D4ED8',
  'Boa':     '#059669',
  'Regular': '#CA8A04',
  'Ruim':    '#C2410C',
  'Péssima': '#86198F',
}

// Classes badge-* de css/global.css — só usável em telas de mesa que
// carregam global.css (agua-mapa.html). O app de campo (agua-app.html)
// não carrega global.css e usa a cor direto (ver aguaIqaBadgeInlineHTML).
const AGUA_IQA_FAIXA_BADGE = {
  'Ótima':   'badge-blue',
  'Boa':     'badge-verde',
  'Regular': 'badge-ouro',
  'Ruim':    'badge-erro badge-outline',
  'Péssima': 'badge-roxo', // acompanha a cor nova de AGUA_IQA_FAIXA_COR (badge e marcador nunca podem discordar na mesma tela)
}

const AGUA_SEM_IQA_COR = '#9CA3AF'

// ── Campanha, CONAMA e valor medido em texto: um jeito só, nas telas, no PDF, no PPTX e no Excel ──
// O nome da campanha vem do banco (migration 416): "dez/2026" e "20º período, 2ª campanha".
function aguaCampanhaTexto(c) {
  return [c?.campanha_nome, c?.campanha_rotulo].filter(Boolean).join(' · ') || '—'
}

// Sem violação e com parâmetro faltando é avaliação PARCIAL, nunca "conforme". Violação vale com qualquer número de medidos.
function aguaConama(c) {
  const fora = c?.conama_violacoes, n = c?.conama_avaliados, de = c?.conama_limites
  if (fora == null) return { estado: 'sem_limites', texto: 'Sem limites', cor: '#9CA3AF', nota: '' }
  const parcial = n < de, avaliados = parcial ? `${n} de ${de} avaliados` : ''
  if (fora.length) return { estado: 'violacao', texto: `${fora.length} ${fora.length > 1 ? 'violações' : 'violação'}`, cor: '#C2410C', nota: avaliados }
  if (parcial) return { estado: 'parcial', texto: avaliados, cor: '#A16207', nota: 'Sem violação no que foi medido' }
  return { estado: 'conforme', texto: 'Conforme', cor: '#059669', nota: '' }
}

// IQA com uma casa e vírgula
function aguaIqaTexto(v) { return v == null ? '—' : Number(v).toFixed(1).replace('.', ',') }

// Valor como está no laudo: "< 1" quando ficou abaixo do limite de detecção; até 4 casas, sem arredondar 0,025 para 0,03.
function aguaValorTexto(c, campo) {
  const limite = c?.censurados?.[campo], v = limite ?? c?.[campo]
  if (v == null) return '—'
  return (limite != null ? '< ' : '') + Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
}

// Chip/badge autocontido (cor direta, sem depender de global.css) —
// para o app de campo. `fb` = texto de fallback quando faixa é nula.
// `provisorio` = coleta ainda em quarentena (mesma cautela do mapa:
// mostra o dado, mas visualmente distinto de um laudo já conferido —
// nunca esconde, nunca finge que é definitivo).
function aguaIqaChipHTML(iqa, faixa, fb, provisorio) {
  if (iqa == null || !faixa) {
    return `<span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:${AGUA_SEM_IQA_COR}">
      <span style="width:9px;height:9px;border-radius:50%;background:${AGUA_SEM_IQA_COR}"></span>${fb || 'Sem índice'}</span>`
  }
  const cor = AGUA_IQA_FAIXA_COR[faixa] || AGUA_SEM_IQA_COR
  return `<span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:${cor};opacity:${provisorio ? .65 : 1}">
    <span style="width:9px;height:9px;border-radius:50%;background:${cor}"></span>${Number(iqa).toFixed(0)} · ${faixa}${provisorio ? ' · em conferência' : ''}</span>`
}

// ── Cor dos gráficos por tema ────────────────────────────────────
// Texto, grade e trilho leem `--agv-*`, que só a mesa define (css/agua-painel-mesa.css); no app, no painel
// público e em papel vale a cor escrita ao lado. Das cinco faixas, só Ótima e Péssima somem no fundo
// escuro (2,6:1 e 2,1:1) e têm outro tom lá. A paleta inteira do escuro passou no validate_palette.js.
const _agvCor = cor => cor === '#1D4ED8' ? 'var(--agv-otima,#1D4ED8)' : cor === '#86198F' ? 'var(--agv-pessima,#86198F)' : cor
// Escala de um tom só: `clara` no atributo, `escura` para o CSS do tema escuro.
const _agvPar = (attr, clara, escura) => `${attr}="${clara}" class="agv-${attr}" style="--agv-e:${escura}"`

// ── Gráfico de linha do IQA por campanha (SVG desenhado à mão — o
// projeto não tem lib de gráfico, mesmo padrão do painel-resumo de
// pages/mapa.html) ──────────────────────────────────────────────
// `pontos`: [{ label, iqa, faixa }] já ordenados no tempo. IQA nulo
// (piso de peso da agua_calcular_iqa — dado insuficiente) quebra a
// linha nesse ponto em vez de interpolar por cima de um vazio.
// Devolve HTML pronto (SVG + legenda) — sem interação de hover/tap
// complexa: a lista de texto que acompanha o gráfico (chamador monta)
// já cobre a leitura acessível ponto a ponto.
function aguaIqaGraficoHTML(pontos, opts) {
  const o = Object.assign({ width: 320, height: 170 }, opts || {})
  const PAD_L = 26, PAD_R = 22, PAD_T = 12, PAD_B = 26
  const n = pontos.length
  // Muitas campanhas em tela estreita: o gráfico rola dentro do cartão em vez de encolher até ninguém ler.
  const w = o.rolar ? Math.max(o.width, n * 16 + PAD_L + PAD_R) : o.width, h = o.height
  const plotW = w - PAD_L - PAD_R, plotH = h - PAD_T - PAD_B
  const raio = Math.max(2.5, Math.min(5, plotW / Math.max(1, n - 1) * .38))

  if (!n) return '<p style="text-align:center;color:var(--agv-txt4,#9CA3AF);font-size:13px;padding:24px 0">Sem coletas com IQA calculado neste ponto ainda</p>'

  const x = i => n === 1 ? PAD_L + plotW / 2 : PAD_L + (plotW * i) / (n - 1)
  const y = v => PAD_T + plotH * (1 - Math.max(0, Math.min(100, v)) / 100)

  // Grade horizontal recessiva (0/25/50/75/100)
  const grade = [0, 25, 50, 75, 100].map(v => `
    <line x1="${PAD_L}" y1="${y(v)}" x2="${w - PAD_R}" y2="${y(v)}" style="stroke:var(--agv-lin,#E5E7EB)" stroke-width="1"/>
    <text x="${PAD_L - 6}" y="${y(v) + 3}" font-size="9" style="fill:var(--agv-txt4,#9CA3AF)" text-anchor="end" font-family="var(--font-mono,monospace)">${v}</text>`).join('')

  // Segmentos de linha, quebrando em pontos sem IQA (nunca interpola
  // por cima de um vazio — mesmo espírito do "ponto vazado" do mapa).
  let segmentos = [], atual = []
  pontos.forEach((p, i) => {
    if (p.iqa == null) { if (atual.length > 1) segmentos.push(atual); atual = []; return }
    atual.push(`${x(i)},${y(p.iqa)}`)
  })
  if (atual.length > 1) segmentos.push(atual)
  const linhas = segmentos.map(seg =>
    `<polyline points="${seg.join(' ')}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>`).join('')

  // `<title>` em TODO ponto: é o tooltip nativo do SVG, mesmo recurso
  // que a rosca (`_aguaRoscaHTML`) e as barras já usavam — só o gráfico
  // de linha tinha ficado sem, então passar o mouse sobre um ponto não
  // revelava o valor e obrigava a abrir o detalhe da coleta.
  const pontosSvg = pontos.map((p, i) => {
    const rotulo = _aguaEsc(p.label == null ? '' : String(p.label))
    if (p.iqa == null) {
      // Vazado — mesmo tratamento visual do mapa para "sem índice"
      return `<circle cx="${x(i)}" cy="${y(50)}" r="${raio * .8}" fill="none" stroke="${AGUA_SEM_IQA_COR}" stroke-width="1.5" stroke-dasharray="2,2"><title>${rotulo} — sem IQA calculado</title></circle>`
    }
    const cor = AGUA_IQA_FAIXA_COR[p.faixa] || AGUA_SEM_IQA_COR
    // Preenchimento fraco = quarentena (ainda em conferência), mesmo
    // limiar 0,5 de agua-mapa.html — nunca esconder o dado, só marcar
    // que não é definitivo.
    const quarentena = p.status === 'quarentena'
    const fillOpacity = quarentena ? .5 : 1
    const iqaTexto = aguaIqaTexto(p.iqa)
    const dica = `${rotulo} — IQA ${iqaTexto}${p.faixa ? ' · ' + _aguaEsc(p.faixa) : ''}${quarentena ? ' · em conferência' : ''}`
    return `<circle cx="${x(i)}" cy="${y(p.iqa)}" r="${raio}" fill-opacity="${fillOpacity}" style="fill:${_agvCor(cor)};stroke:var(--agv-sup,#fff)" stroke-width="1.5"><title>${dica}</title></circle>`
  }).join('')

  // Rótulos do eixo X — só a cada N para não amontoar em telas
  // estreitas (mesmo problema que o eixo temporal de agua-mapa.html
  // evita usando campanha por índice, não data contínua).
  const passo = Math.max(1, Math.ceil(n / Math.max(4, Math.floor(w / 60))))
  const rotulos = pontos.map((p, i) => (i !== n - 1 && (i % passo !== 0 || n - 1 - i < passo)) ? '' : `
    <text x="${x(i)}" y="${h - 8}" font-size="9" style="fill:var(--agv-txt4,#9CA3AF)" text-anchor="middle">${p.label}</text>`).join('')

  // `opts.semLegenda`: série cujos pontos NÃO têm faixa (ex.: IQA médio
  // de uma bacia por campanha, em pages/rh-bacias.html) — mostrar a
  // legenda das 5 faixas ali prometeria uma classificação que não foi
  // feita (classificar uma média seria recalcular o que
  // agua_iqa_faixa() faz no banco).
  const legenda = o.semLegenda ? '' : AGUA_IQA_FAIXA_ORDEM.map(f => `
    <span style="display:inline-flex;align-items:center;gap:4px;font-size:10px;color:var(--agv-txt3,#6B7280)">
      <span style="width:8px;height:8px;border-radius:50%;background:${_agvCor(AGUA_IQA_FAIXA_COR[f])}"></span>${f}</span>`).join('')

  const temQuarentena = pontos.some(p => p.status === 'quarentena')

  const desenho = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Gráfico de IQA por campanha"${o.rolar ? ` style="direction:ltr;display:block;min-width:${w}px"` : ''}>
      ${grade}${linhas}${pontosSvg}${rotulos}
    </svg>`
  // `rtl` só no contêiner: é o que faz a rolagem nascer no fim, na campanha mais recente.
  const svg = o.rolar ? `<div style="overflow-x:auto;direction:rtl">${desenho}</div>` : desenho

  // Acesso por teclado + tabela alternativa (js/grafico-teclado.js).
  // Degrada em silêncio: sem o arquivo carregado, o gráfico sai
  // exatamente como saía antes — nenhuma página quebra por falta dele.
  const corpo = typeof graficoTecladoEnvolver === 'function'
    ? graficoTecladoEnvolver(svg, { rotulo: o.rotuloAcessivel || 'IQA por campanha' })
    : svg

  return `
    ${corpo}
    ${legenda ? `<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:4px">${legenda}</div>` : ''}
    ${temQuarentena ? '<p style="text-align:center;font-size:10px;color:var(--agv-txt4,#9CA3AF);margin-top:4px">Preenchimento fraco = ainda em conferência (dado não verificado)</p>' : ''}`
}

// ── Primitivos do painel (pages/agua-relatorios.html) ────────────
// Mesmos SVGs desenhados à mão do gráfico acima — moram aqui, e não na
// página, pelo mesmo motivo de sempre (js/frota-consumo.js): tela nova
// que precise de barra/medidor/distribuição por faixa usa estes, nunca
// remonta o desenho. Todos devolvem HTML pronto e não dependem de
// global.css (o app de campo não o carrega).
//
// Nenhum deles calcula IQA nem classifica faixa: recebem números e
// faixas JÁ vindos do banco (agua_calcular_iqa/agua_iqa_faixa,
// migration 249). Classificar a MÉDIA de um período numa faixa seria
// recalcular no cliente — por isso as barras de magnitude usam uma
// escala de UM tom só (verde institucional), não a paleta de faixa.

function _aguaHex(h) {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function _aguaMistura(a, b, t) {
  const A = _aguaHex(a), B = _aguaHex(b)
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, t))))
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
}
function _aguaEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]))
}

// Medidor semicircular segmentado (0–100%). Sequencial de UM tom
// (magnitude, não identidade — regra do skill de dataviz): os
// segmentos preenchidos vão de verde-claro a verde-escuro; o restante
// fica cinza. O número no centro é o dado; a cor só reforça.
function aguaIqaGaugeHTML(pct, opts) {
  const o = Object.assign({
    width: 280, segmentos: 34, corDe: '#7FD4A8', corAte: '#1F4E2C', corDeEsc: '#3B7A5C', corAteEsc: '#8FE0B6',
    vazio: 'var(--agv-lin,#E5E7EB)', rotulo: '', vazioTexto: '—',
  }, opts || {})
  const w = o.width, cx = w / 2, cy = w / 2
  const rOut = w / 2 - 6, rIn = rOut - Math.max(14, w * 0.075)
  const h = Math.round(cy + 12)
  const n = o.segmentos
  const temValor = pct != null && isFinite(pct)
  const preenchidos = temValor ? Math.round((Math.max(0, Math.min(100, pct)) / 100) * n) : 0

  let segs = ''
  for (let i = 0; i < n; i++) {
    const ang = Math.PI * ((i + 0.5) / n) + Math.PI // 180° → 360°
    const cos = Math.cos(ang), sin = Math.sin(ang)
    const passo = n === 1 ? 1 : i / (n - 1)
    const cor = i < preenchidos ? _agvPar('stroke', _aguaMistura(o.corDe, o.corAte, passo), _aguaMistura(o.corDeEsc, o.corAteEsc, passo)) : `style="stroke:${o.vazio}"`
    segs += `<line x1="${(cx + rIn * cos).toFixed(1)}" y1="${(cy + rIn * sin).toFixed(1)}" x2="${(cx + rOut * cos).toFixed(1)}" y2="${(cy + rOut * sin).toFixed(1)}" ${cor} stroke-width="6" stroke-linecap="round"/>`
  }

  // O rótulo fica FORA do SVG, em HTML: dentro dele, o texto de 12px
  // encostava no número (que é grande e de largura variável) e ainda
  // era cortado pela viewBox em rótulo longo. Em HTML ele quebra linha
  // e centraliza sozinho.
  // `display:block` + `height:auto` no próprio SVG: sem isso ele é
  // inline (herda line-height) e a caixa fica mais alta que o desenho,
  // empurrando o rótulo para fora do contêiner.
  return `<div style="text-align:center">
    <svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;max-width:${w}px;height:auto;margin:0 auto" role="img"
        aria-label="${_aguaEsc(o.rotulo || 'Medidor')}: ${temValor ? Math.round(pct) + '%' : 'sem dado'}">
      ${segs}
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="'DM Sans',system-ui,sans-serif" font-size="${Math.round(w * 0.145)}" font-weight="700" style="fill:var(--agv-txt,#111827)">${temValor ? Math.round(pct) + '%' : o.vazioTexto}</text>
    </svg>
    ${o.rotulo ? `<p style="font-size:12px;color:var(--agv-txt3,#6B7280);margin:-6px 0 0;line-height:1.35">${_aguaEsc(o.rotulo)}</p>` : ''}
  </div>`
}

// Distribui `n` posições entre categorias proporcionalmente ao peso de
// cada uma (largest remainder — mesmo método de `frota_veiculos_para_
// grupo`, migration 242), em blocos contíguos na ORDEM recebida —
// nunca embaralhado, senão o arco categórico abaixo ficaria com cores
// intercaladas em vez de blocos sólidos. Categoria com `n_item > 0`
// sempre recebe ao menos 1 posição (senão uma fatia pequena
// desapareceria do arco por arredondamento).
function _aguaDistribuirSlots(itens, n) {
  const total = itens.reduce((s, i) => s + i.n, 0)
  if (!total || !n) return []
  const bruto = itens.map(i => (i.n / total) * n)
  const base = bruto.map((v, i) => (itens[i].n > 0 ? Math.max(1, Math.floor(v)) : 0))
  let sobra = n - base.reduce((a, b) => a + b, 0)
  const ordem = bruto.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0])
  for (let k = 0; k < ordem.length && sobra > 0; k++) { base[ordem[k][1]]++; sobra-- }
  // Sobrar posição (arredondamento) ainda não é comum, mas cai na maior
  // categoria em vez de travar com length !== n.
  while (sobra > 0) { base[base.indexOf(Math.max(...base))]++; sobra-- }
  const slots = []
  itens.forEach((it, i) => { for (let k = 0; k < base[i] && slots.length < n; k++) slots.push(it.cor) })
  return slots
}

// Arco/gauge semicircular CATEGÓRICO — mesma geometria de
// `aguaIqaGaugeHTML` (segmentos radiais 180°→360°, "estilo
// velocímetro"), mas cada segmento pertence a uma categoria com cor
// PRÓPRIA (nunca gradiente de magnitude — aqui a cor É a identidade:
// status da coleta), ao contrário do gauge de cima. Usado pelos KPIs
// de status (js/agua-laudo-kpis.js: "Situação da série") — pedido do
// usuário de trazer o estilo de arco colorido de um dashboard de
// referência, no lugar da rosca fechada de 360° que a `_aguaRoscaHTML`
// desenha. `itens`: [{label, n, cor}] já filtrado a n>0.
function _aguaArcoCategoriasHTML(itens, opts) {
  const o = Object.assign({
    largura: 220, segmentos: 40, vazioMsg: 'Sem dado.',
    ariaLabelPrefix: 'Distribuição', unidade: 'coleta', fonteCentro: "'DM Sans',sans-serif",
  }, opts || {})
  const total = itens.reduce((s, i) => s + i.n, 0)
  if (!total) return `<p style="text-align:center;font-size:12px;color:var(--agv-txt4,#9CA3AF);margin:8px 0;padding:20px 0">${_aguaEsc(o.vazioMsg)}</p>`

  const w = o.largura, cx = w / 2, cy = w / 2
  const rOut = w / 2 - 6, rIn = rOut - Math.max(16, w * 0.11)
  const h = Math.round(cy + 14)
  const n = o.segmentos
  const slots = _aguaDistribuirSlots(itens, n)

  let segs = ''
  for (let i = 0; i < slots.length; i++) {
    const ang = Math.PI * ((i + 0.5) / n) + Math.PI // 180° → 360°, mesma fórmula do gauge
    const cos = Math.cos(ang), sin = Math.sin(ang)
    segs += `<line x1="${(cx + rIn * cos).toFixed(1)}" y1="${(cy + rIn * sin).toFixed(1)}" x2="${(cx + rOut * cos).toFixed(1)}" y2="${(cy + rOut * sin).toFixed(1)}" style="stroke:${_agvCor(slots[i])}" stroke-width="7" stroke-linecap="round"/>`
  }

  const legenda = itens.map(i => `
    <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--agv-txt2,#374151)">
      <span style="width:8px;height:8px;border-radius:2px;background:${_agvCor(i.cor)}"></span>${_aguaEsc(i.label)}
      <strong style="color:var(--agv-txt,#111827)">${i.n}</strong></span>`).join('')

  return `<div data-total="${total}" style="display:flex;flex-direction:column;align-items:center;gap:8px">
    <svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;max-width:${w}px;height:auto;margin:0 auto" role="img"
        aria-label="${_aguaEsc(o.ariaLabelPrefix)}: ${_aguaEsc(itens.map(i => `${i.label} ${i.n}`).join(', '))}">
      ${segs}
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="${o.fonteCentro}" font-size="${Math.round(w * 0.155)}" font-weight="700" style="fill:var(--agv-txt,#111827)">${total}</text>
    </svg>
    <p style="font-size:10px;color:var(--agv-txt3,#6B7280);margin:-4px 0 0">${_aguaEsc(o.unidade)}${total !== 1 ? 's' : ''}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px 12px;justify-content:center">${legenda}</div>
  </div>`
}

// Barras verticais de magnitude, com o valor rotulado acima de cada
// uma (o "badge" do modelo) e a maior destacada. UMA série → sem
// legenda, por regra do skill; identidade fica no rótulo do eixo X e
// no <title> (tooltip nativo, camada de hover mínima).
// `itens`: [{ label, valor, valorTexto, titulo, fraco }] — `fraco`
// marca dado ainda em conferência (quarentena), nunca escondido.
function aguaIqaBarrasHTML(itens, opts) {
  const o = Object.assign({ max: 100, height: 210, corBase: '#CDE9DA', corTopo: '#2D6A4F', corBaseEsc: '#35694F', corTopoEsc: '#8FE0B6', vazio: 'Sem dado' }, opts || {})
  const lista = itens || []
  if (!lista.length) return `<p style="text-align:center;color:var(--agv-txt4,#9CA3AF);font-size:12px;padding:28px 0">${_aguaEsc(o.vazio)}</p>`

  const larguraBarra = 52, gap = 16
  const w = lista.length * larguraBarra + (lista.length - 1) * gap
  const h = o.height, PAD_T = 34, PAD_B = 34
  const plotH = h - PAD_T - PAD_B
  const maiorValor = Math.max(...lista.map(i => (i.valor == null ? 0 : i.valor)))

  const barras = lista.map((it, i) => {
    const x = i * (larguraBarra + gap)
    const temValor = it.valor != null && isFinite(it.valor)
    const alt = temValor ? Math.max(6, (Math.max(0, Math.min(o.max, it.valor)) / o.max) * plotH) : 6
    const y = PAD_T + plotH - alt
    const destaque = temValor && it.valor === maiorValor
    const yBadge = Math.max(4, y - 26)
    const rx = Math.min(12, larguraBarra / 2)
    return `<g>
      <title>${_aguaEsc(it.titulo || it.label)}${temValor ? ' — ' + _aguaEsc(it.valorTexto) : ''}</title>
      <rect x="${x}" y="${y}" width="${larguraBarra}" height="${alt}" rx="${rx}" ${!temValor ? 'style="fill:var(--agv-trilho,#F3F4F6)"' : destaque ? _agvPar('fill', o.corTopo, o.corTopoEsc) : _agvPar('fill', o.corBase, o.corBaseEsc)} fill-opacity="${it.fraco ? .55 : 1}"/>
      <rect x="${x + 6}" y="${yBadge}" width="${larguraBarra - 12}" height="19" rx="9.5" style="fill:var(--agv-trilho,#F3F4F6)"/>
      <text x="${x + larguraBarra / 2}" y="${yBadge + 13}" text-anchor="middle" font-family="'DM Sans',sans-serif" font-size="11" font-weight="700" style="fill:${temValor ? 'var(--agv-txt2,#374151)' : 'var(--agv-txt4,#9CA3AF)'}">${_aguaEsc(temValor ? it.valorTexto : '—')}</text>
      <text x="${x + larguraBarra / 2}" y="${h - 12}" text-anchor="middle" font-family="'DM Sans',sans-serif" font-size="10.5" style="fill:var(--agv-txt3,#6B7280)">${_aguaEsc(it.label)}</text>
    </g>`
  }).join('')

  const temFraco = lista.some(i => i.fraco)
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="xMidYMax meet"
      role="img" aria-label="Barras: ${_aguaEsc(lista.map(i => `${i.label} ${i.valorTexto || '—'}`).join(', '))}">${barras}</svg>
    ${temFraco ? '<p style="font-size:10px;color:var(--agv-txt4,#9CA3AF);margin-top:2px">Barra esmaecida = inclui coleta ainda em conferência</p>' : ''}`
}

// Primitivo genérico de rosca (donut) — extraído desta função para
// servir também KPIs de status fora do IQA (js/agua-laudo-kpis.js:
// situação da série aguardando_lab/completo/quarentena). Nenhuma tela
// desenha rosca na mão; toda rosca nova do módulo passa por aqui.
// `itens`: [{label, n, cor}] JÁ filtrado a n>0 — quem chama decide o
// que entra (faixa de IQA, status de coleta, o que for).
function _aguaRoscaHTML(itens, opts) {
  // `fonteCentro`: NUNCA Fraunces fora do uso já existente (faixa do
  // IQA) — pedido explícito do usuário, registrado em CLAUDE.md
  // ("Regra do sistema — fonte dos números de KPI"). Chamador novo
  // passa DM Sans; o wrapper de IQA abaixo mantém o padrão antigo.
  const o = Object.assign({ tamanho: 156, espessura: 24, vazioMsg: 'Sem dado.', ariaLabelPrefix: 'Distribuição', unidade: 'coleta', fonteCentro: "'Fraunces',Georgia,serif" }, opts || {})
  const total = itens.reduce((s, i) => s + i.n, 0)
  if (!total) return `<p style="text-align:center;font-size:12px;color:var(--agv-txt4,#9CA3AF);margin:8px 0;padding:20px 0">${_aguaEsc(o.vazioMsg)}</p>`

  const w = o.tamanho, cx = w / 2, cy = w / 2, r = (w - o.espessura) / 2
  const circ = 2 * Math.PI * r
  const respiro = itens.length > 1 ? 1.6 : 0 // gap entre fatias, spec do skill de dataviz
  let acumulado = 0
  const arcos = itens.map(i => {
    const frac = i.n / total
    const comprimento = Math.max(frac * circ - respiro, 0.01)
    const offset = -acumulado * circ
    acumulado += frac
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" style="stroke:${_agvCor(i.cor)}" stroke-width="${o.espessura}" stroke-linecap="butt"
      stroke-dasharray="${comprimento.toFixed(2)} ${(circ - comprimento).toFixed(2)}"
      stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${_aguaEsc(i.label)}: ${i.n} ${o.unidade}${i.n !== 1 ? 's' : ''}</title></circle>`
  }).join('')

  const legenda = itens.map(i => `
    <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--agv-txt2,#374151)">
      <span style="width:8px;height:8px;border-radius:2px;background:${_agvCor(i.cor)}"></span>${_aguaEsc(i.label)}
      <strong style="color:var(--agv-txt,#111827)">${i.n}</strong></span>`).join('')

  // `data-total` no wrapper: o total já está no centro da rosca (SVG),
  // mas texto dentro de <text> é incômodo de asserir em teste — o
  // atributo dá um jeito direto de ler o número sem parsear SVG.
  return `<div data-total="${total}" style="display:flex;flex-direction:column;align-items:center;gap:10px">
    <svg viewBox="0 0 ${w} ${w}" style="display:block;width:${w}px;max-width:100%;height:auto" role="img"
        aria-label="${_aguaEsc(o.ariaLabelPrefix)}: ${_aguaEsc(itens.map(i => `${i.label} ${i.n}`).join(', '))}">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" style="stroke:var(--agv-trilho,#F3F4F6)" stroke-width="${o.espessura}"/>
      ${arcos}
      <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-family="${o.fonteCentro}" font-size="${Math.round(w * 0.155)}" font-weight="700" style="fill:var(--agv-txt,#111827)">${total}</text>
      <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-family="'DM Sans',sans-serif" font-size="10" style="fill:var(--agv-txt3,#6B7280)">${_aguaEsc(o.unidade)}${total !== 1 ? 's' : ''}</text>
    </svg>
    <div style="display:flex;flex-wrap:wrap;gap:8px 12px;justify-content:center">${legenda}</div>
  </div>`
}

// Rosca (donut) da distribuição por faixa do IQA — a única leitura do
// painel em que as 5 cores de faixa aparecem juntas. Substituiu uma
// barra segmentada horizontal (pedido do usuário: "fica melhor com uma
// rosca"); mesmo dado (aguaRelDistribuicaoFaixas), mesma regra de
// nunca deixar a cor sozinha — legenda sempre junto, com o número.
// `contagem`: { 'Ótima': n, ... }; `semIQA` entra como fatia cinza.
function aguaIqaFaixasRoscaHTML(contagem, semIQA, opts) {
  const o = Object.assign({ tamanho: 156, espessura: 24 }, opts || {})
  const itens = AGUA_IQA_FAIXA_ORDEM
    .map(f => ({ label: f, n: (contagem || {})[f] || 0, cor: AGUA_IQA_FAIXA_COR[f] }))
    .concat(semIQA ? [{ label: 'Sem índice', n: semIQA, cor: AGUA_SEM_IQA_COR }] : [])
    .filter(i => i.n > 0)
  return _aguaRoscaHTML(itens, Object.assign({
    vazioMsg: 'Nenhuma coleta com índice calculado no recorte.',
    ariaLabelPrefix: 'Distribuição por faixa do IQA',
  }, o))
}

// ── Estilo de marcador (mapa) ─────────────────────────────────────
// Preenchimento pela FAIXA do IQA + borda pela conformidade CONAMA —
// os dois canais visuais nunca se substituem (regra do módulo: um rio
// pode ter IQA "Boa" e violar turbidez). Quarentena reduz a opacidade
// do preenchimento (dado em conferência, nunca escondido). Usado por
// pages/agua-mapa.html (coleta da campanha selecionada no eixo
// temporal) e pelo mapa do painel em pages/agua-relatorios.html
// (coleta mais recente do recorte de campanhas filtrado) — o dado que
// entra muda, o desenho não; nunca reimplementar isto numa tela nova.
// `coleta` nula = ponto sem coleta no recorte atual (vazado, nunca some).
function aguaIqaEstiloMarcador(coleta) {
  if (!coleta) return { fillColor: '#fff', fillOpacity: 0, color: AGUA_SEM_IQA_COR, weight: 1.5, dashArray: '4,4' }
  const { estado } = aguaConama(coleta)
  return {
    fillColor: AGUA_IQA_FAIXA_COR[coleta.iqa_faixa] || AGUA_SEM_IQA_COR,
    fillOpacity: coleta.status === 'quarentena' ? .5 : .92,
    color: { sem_limites: AGUA_SEM_IQA_COR, violacao: '#DC2626' }[estado] || '#16A34A',
    weight: estado === 'violacao' ? 3 : 2,
    dashArray: estado === 'sem_limites' || estado === 'parcial' ? '3,3' : null,
  }
}
